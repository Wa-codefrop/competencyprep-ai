import { freshSetSchema } from '@competencyprep/contracts';
import { prepareFreshSet } from './practice/generator.js';
import { practicePlan } from './practice/plan.js';
import type { AiJobs } from '../ai/jobs.js';
import { Buffer } from 'node:buffer';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import {
  attemptCreateSchema,
  attemptSaveSchema,
  attemptSubmitSchema,
  curriculumSchema,
} from '@competencyprep/contracts';
import { ApiError, type Identity } from '../domain.js';
import type { CurriculumCatalogue } from '../learning/catalogue.js';
import type { AssessmentBankRepository } from './bank-repository.js';
import type { AttemptRepository } from './attempt-repository.js';
import { prepareAttemptPaper } from './attempt-paper.js';
import { attemptDigest, canonicalAttemptPatch } from './attempt-policy.js';

export function assessmentAttemptService(
  repository: AttemptRepository,
  banks: AssessmentBankRepository,
  catalogue: CurriculumCatalogue,
  jobs?: AiJobs,
) {
  return {
    async plan(identity: Identity, body: unknown, key: unknown) {
      return practicePlan(identity, body, key, jobs);
    },
    async fresh(identity: Identity, body: unknown, key: unknown) {
      if (!identity.emailVerified)
        throw new ApiError(403, 'EMAIL_UNVERIFIED', 'Verify your email before starting practice.');
      const input = freshSetSchema.parse(body),
        id = z.string().uuid().parse(key).toLowerCase();
      const hash = attemptDigest(['fresh-v1', input]);
      const prior = await repository.created(identity.uid, id, hash);
      if (prior) return { created: false, attempt: prior };
      // Reading an expired active paper finalizes it before the issuance transaction.
      await repository.active(identity.uid);
      const seed = randomBytes(32).toString('hex');
      return repository.create(identity.uid, id, hash, (seen) =>
        prepareFreshSet(input, seed, seen),
      );
    },
    async create(identity: Identity, body: unknown, key: unknown) {
      if (!identity.emailVerified)
        throw new ApiError(
          403,
          'EMAIL_UNVERIFIED',
          'Verify your email before starting an assessment attempt.',
        );
      const input = attemptCreateSchema.parse(body),
        id = z.string().uuid().parse(key),
        hash = attemptDigest(input);
      const existing = await repository.created(identity.uid, id, hash);
      if (existing) return { created: false, attempt: existing };
      const active = await repository.active(identity.uid);
      if (active?.status === 'active' && active.id === id) {
        const replay = await repository.created(identity.uid, id, hash);
        if (replay) return { created: false, attempt: replay };
      }
      if (active?.status === 'active')
        throw new ApiError(
          409,
          'ACTIVE_ATTEMPT',
          'Resume or submit your active assessment attempt first.',
        );
      const snapshot = await banks.loadForAttempt(input.bank);
      const curriculum = curriculumSchema.safeParse(
        await catalogue.get(snapshot.bank.curriculum.id, snapshot.bank.curriculum.version),
      );
      if (
        !curriculum.success ||
        curriculum.data.id !== snapshot.bank.curriculum.id ||
        curriculum.data.version !== snapshot.bank.curriculum.version ||
        snapshot.entries.some(
          ({ publication }) =>
            !curriculum.data.courses.some(
              (course) =>
                course.id === publication.question.courseId &&
                course.topics.some((topic) => topic.id === publication.question.topicId),
            ),
        )
      )
        throw new ApiError(
          503,
          'ASSESSMENT_DATA_INVALID',
          'The selected assessment curriculum is unavailable.',
        );
      const prepared = prepareAttemptPaper(input, snapshot, randomBytes(32).toString('hex'));
      return repository.create(identity.uid, id, hash, prepared);
    },
    async get(uid: string, id: unknown) {
      return repository.get(uid, z.string().uuid().parse(id));
    },
    async change(uid: string, id: unknown, action: 'save' | 'submit', body: unknown, key: unknown) {
      const input = canonicalAttemptPatch(
        (action === 'save' ? attemptSaveSchema : attemptSubmitSchema).parse(body),
      );
      const result = await repository.change(
        uid,
        z.string().uuid().parse(id),
        action,
        input,
        z.string().uuid().parse(key),
      );
      if (result.closed)
        throw new ApiError(
          409,
          'ATTEMPT_SUBMITTED',
          'This attempt is already submitted. Late changes were not saved.',
        );
      return result.view;
    },
    async list(uid: string, query: unknown) {
      const input = z
        .object({
          limit: z.coerce.number().int().min(1).max(20).default(10),
          cursor: z
            .string()
            .max(1000)
            .regex(/^[A-Za-z0-9_-]+$/)
            .optional(),
        })
        .strict()
        .parse(query);
      let after: string | undefined;
      if (input.cursor) {
        try {
          const decoded = z
            .object({ uid: z.string().min(1).max(128), id: z.string().uuid() })
            .strict()
            .parse(JSON.parse(Buffer.from(input.cursor, 'base64url').toString('utf8')));
          if (decoded.uid !== uid) throw new Error('Wrong owner');
          after = decoded.id;
        } catch {
          throw new ApiError(400, 'INVALID_CURSOR', 'Use an attempt cursor from your own history.');
        }
      }
      const result = await repository.list(uid, input.limit, after);
      return {
        items: result.items,
        nextCursor: result.nextId
          ? Buffer.from(JSON.stringify({ uid, id: result.nextId })).toString('base64url')
          : null,
      };
    },
    async compare(uid: string, id: unknown) {
      const current = await repository.get(uid, z.string().uuid().parse(id));
      if (!current.result)
        throw new ApiError(409, 'ATTEMPT_ACTIVE', 'Submit the paper before comparing results.');
      const page = await repository.list(uid, 100),
        candidates = [];
      for (const item of page.items) {
        if (
          item.id === current.id ||
          item.status !== 'submitted' ||
          item.startedAt >= current.startedAt
        )
          continue;
        const previous = await repository.get(uid, item.id);
        if (
          previous.bank.id === current.bank.id &&
          previous.bank.version === current.bank.version &&
          previous.mode === current.mode &&
          previous.programme === current.programme &&
          previous.questions.length === current.questions.length &&
          previous.durationSeconds === current.durationSeconds &&
          previous.wrongAnswerPenaltyBps === current.wrongAnswerPenaltyBps
        )
          candidates.push(previous);
      }
      candidates.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
      const previous = candidates[0],
        a = current.result.objective.percentage,
        b = previous?.result?.objective.percentage;
      return {
        currentId: current.id,
        previousId: previous?.id ?? null,
        percentagePointChange:
          a !== null && b !== null && b !== undefined ? Math.round((a - b) * 100) / 100 : null,
        notice:
          'Practice comparison requires the same bank/version, mode, programme, count, duration and penalty; randomized questions can still differ. A score change is not a measured change in mastery.',
      };
    },
  };
}
export type AssessmentAttemptService = ReturnType<typeof assessmentAttemptService>;
