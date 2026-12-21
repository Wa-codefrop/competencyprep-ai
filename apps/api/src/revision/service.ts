import { z } from 'zod';
import {
  studyMaterialInputSchema,
  revisionFeedbackInputSchema,
  materialPatchSchema,
  revisionReviewInputSchema,
  revisionSettingsPatchSchema,
  materialQuerySchema,
} from '@competencyprep/contracts';
import type { revisionRepository } from './repository.js';
import type { feedbackSource } from './feedback-source.js';
import { ApiError } from '../domain.js';
import { revisionDay } from './policy.js';

const uuid = z
  .string()
  .uuid()
  .transform((s) => s.toLowerCase());
const revision = z.object({ expectedRevision: z.number().int().min(0) }).strict();
export function revisionService(
  repo: ReturnType<typeof revisionRepository>,
  now = () => new Date(),
  feedback?: ReturnType<typeof feedbackSource>,
) {
  return {
    async saveFeedback(uid: string, key: unknown, body: unknown) {
      const source = revisionFeedbackInputSchema.parse(body),
        operation = uuid.parse(key);
      if (!feedback)
        throw new ApiError(
          503,
          'FEEDBACK_UNAVAILABLE',
          'Revision feedback copying is unavailable.',
        );
      const saved = await feedback(uid, source);
      return repo.create(uid, operation, saved.content, saved.feedback);
    },
    settings: (uid: string) => repo.settings(uid),
    updateSettings(uid: string, key: unknown, input: unknown) {
      const p = revisionSettingsPatchSchema.parse(input);
      return repo.settingsUpdate(uid, uuid.parse(key), p.expectedRevision, p.settings);
    },
    async list(uid: string, query: unknown) {
      const q = materialQuerySchema.parse(query),
        cursor = q.cursor?.toLowerCase(),
        items = (await repo.all(uid)).filter(
          (m) =>
            (!q.kind || m.kind === q.kind) &&
            (q.subject === undefined || m.subject === q.subject) &&
            (q.folder === undefined || m.folder === q.folder) &&
            (!q.bookmarked || m.bookmarked === (q.bookmarked === 'true')) &&
            (!q.q ||
              `${m.title}\n${m.body}`
                .toLocaleLowerCase('en')
                .includes(q.q.toLocaleLowerCase('en'))) &&
            (!cursor || m.id > cursor),
        );
      return { items: items.slice(0, 30), nextCursor: items.length > 30 ? items[29]!.id : null };
    },
    get: (uid: string, id: unknown) => repo.get(uid, uuid.parse(id)),
    create: (uid: string, key: unknown, input: unknown) =>
      repo.create(uid, uuid.parse(key), studyMaterialInputSchema.parse(input)),
    update(uid: string, id: unknown, key: unknown, input: unknown) {
      const p = materialPatchSchema.parse(input);
      return repo.update(uid, uuid.parse(id), uuid.parse(key), p.expectedRevision, p.content);
    },
    remove(uid: string, id: unknown, key: unknown, input: unknown) {
      return repo.remove(
        uid,
        uuid.parse(id),
        uuid.parse(key),
        revision.parse(input).expectedRevision,
      );
    },
    review(uid: string, id: unknown, key: unknown, input: unknown) {
      const p = revisionReviewInputSchema.parse(input);
      return repo.review(uid, uuid.parse(id), uuid.parse(key), p.expectedRevision, p.rating);
    },
    async queue(uid: string) {
      const [settings, all] = await Promise.all([repo.settings(uid), repo.all(uid)]),
        today = revisionDay(now(), settings.timeZone),
        due = all
          .filter((m) => m.kind === 'flashcard' && m.schedule && m.schedule.dueOn <= today)
          .sort(
            (a, b) =>
              a.schedule!.dueOn.localeCompare(b.schedule!.dueOn) || a.id.localeCompare(b.id),
          );
      return {
        today,
        timeZone: settings.timeZone,
        dueCount: due.length,
        items: due.slice(0, 50),
        limit: 50,
        evidenceType: 'self-reported-practice' as const,
      };
    },
    history(uid: string, query: unknown) {
      const { cursor } = z.object({ cursor: uuid.optional() }).strict().parse(query);
      return repo.history(uid, cursor);
    },
    materializeReminder: (uid: string, input: unknown) => {
      z.object({}).strict().parse(input);
      return repo.materializeReminder(uid);
    },
    notifications: (uid: string) => repo.notifications(uid),
    markRead: (uid: string, id: unknown, input: unknown) => {
      z.object({ read: z.literal(true) })
        .strict()
        .parse(input);
      return repo.markRead(uid, uuid.parse(id));
    },
  };
}
