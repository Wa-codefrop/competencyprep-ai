import { Buffer } from 'node:buffer';
import { FieldPath, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { z } from 'zod';
import {
  attemptStateSchema,
  attemptResultSchema,
  attemptViewSchema,
  attemptSummarySchema,
  type AttemptState,
  type AttemptPatch,
} from '@competencyprep/contracts';
import { ApiError } from '../domain.js';
import { bankQuestionSchema } from './questions.js';
import { attemptDigest, gradeAttempt, immutableAttempt, patchAttempt } from './attempt-policy.js';
import type { PreparedAttempt } from './attempt-paper.js';

const hash = z.string().regex(/^[a-f0-9]{64}$/);
const rootSchema = z
  .object({
    ownerUid: z.string().min(1).max(128),
    state: attemptStateSchema,
    createHash: hash,
    paperHash: hash,
    keysHash: hash,
    resultHash: hash.nullable(),
  })
  .strict();
const keysSchema = z
  .object({ seed: hash, paperHash: hash, keys: z.array(bankQuestionSchema).max(100) })
  .strict();
const resultSchema = z
  .object({ result: attemptResultSchema, submitHash: hash.nullable() })
  .strict();
const quotaSchema = z
  .object({
    rotationHash: hash.optional(),
    count: z.number().int().min(0).max(100),
    activeId: z.string().uuid().nullable(),
  })
  .strict();
const operationSchema = z.object({ action: z.enum(['save', 'submit']), hash }).strict();
type Root = z.infer<typeof rootSchema>;
type Keys = z.infer<typeof keysSchema>;
type Result = z.infer<typeof resultSchema>;
type Bundle = {
  record: Root;
  keys: Keys;
  result: Result | null;
  quota: z.infer<typeof quotaSchema>;
};
const invalid = () =>
  new ApiError(503, 'ATTEMPT_DATA_INVALID', 'This assessment attempt is temporarily unavailable.');
function stored<T>(read: () => T): T {
  try {
    return read();
  } catch {
    throw invalid();
  }
}
function bounded(value: unknown, limit: number) {
  if (Buffer.byteLength(JSON.stringify(value), 'utf8') > limit)
    throw new ApiError(
      413,
      'ATTEMPT_TOO_LARGE',
      'This attempt exceeds its saved-content limit. Use a smaller paper or shorter responses.',
    );
}
export function attemptRepository(db: Firestore, now = () => new Date()) {
  const owner = (uid: string) => db.collection('users').doc(encodeURIComponent(uid));
  const attempts = (uid: string) => owner(uid).collection('assessmentAttempts');
  const target = (uid: string, id: string) => attempts(uid).doc(id);
  const secret = (uid: string, id: string) =>
    owner(uid).collection('assessmentAttemptKeys').doc(id);
  const resultRef = (uid: string, id: string) =>
    owner(uid).collection('assessmentAttemptResults').doc(id);
  const quotaRef = (uid: string) => owner(uid).collection('private').doc('assessmentAttemptQuota');
  async function read(tx: Transaction, uid: string, id: string): Promise<Bundle> {
    const [doc, keyDoc, resultDoc, quotaDoc] = await tx.getAll(
      target(uid, id),
      secret(uid, id),
      resultRef(uid, id),
      quotaRef(uid),
    );
    if (!doc!.exists) throw new ApiError(404, 'NOT_FOUND', 'Assessment attempt not found.');
    return stored(() => {
      const record = rootSchema.parse(doc!.data()),
        keys = keysSchema.parse(keyDoc!.data()),
        quota = quotaSchema.parse(quotaDoc!.data());
      const s = record.state,
        start = Date.parse(s.startedAt),
        end = Date.parse(s.deadlineAt);
      if (
        record.ownerUid !== uid ||
        s.id !== id ||
        !quota.count ||
        end !== start + s.durationSeconds * 1000 ||
        record.paperHash !== attemptDigest([uid, immutableAttempt(s)]) ||
        keys.paperHash !== record.paperHash ||
        record.keysHash !== attemptDigest(keys)
      )
        throw invalid();
      const ids = new Set(s.questions.map((q) => q.id));
      if (
        ids.size !== s.questions.length ||
        new Set(s.answers.map((a) => a.questionId)).size !== s.answers.length ||
        new Set(s.flaggedQuestionIds).size !== s.flaggedQuestionIds.length
      )
        throw invalid();
      patchAttempt(
        { ...s, answers: [], flaggedQuestionIds: [] },
        {
          expectedRevision: s.revision,
          answers: s.answers,
          flaggedQuestionIds: s.flaggedQuestionIds,
        },
      );
      const objective = s.questions.filter((q) => 'options' in q);
      if (
        keys.keys.length !== objective.length ||
        new Set(keys.keys.map((q) => q.question.id)).size !== objective.length ||
        keys.keys.some(
          (k) =>
            k.review.status !== (s.practiceSource ? 'generated' : 'published') ||
            !objective.some((q) => attemptDigest(q) === attemptDigest(k.question)),
        )
      )
        throw invalid();
      for (const q of s.questions)
        if (
          'rubric' in q &&
          !s.rubrics.some(
            (r) => r.id === q.rubric.id && r.version === q.rubric.version && r.kind === q.kind,
          )
        )
          throw invalid();
      if (
        s.mode === 'nsct-part-a-practice' &&
        (!s.blueprint ||
          !s.programme ||
          s.durationSeconds !== 7200 ||
          s.wrongAnswerPenaltyBps !== 0)
      )
        throw invalid();
      if (s.mode === 'practice' && (s.blueprint || s.programme)) throw invalid();
      if (s.status === 'active') {
        if (
          s.submittedAt ||
          s.submissionReason ||
          record.resultHash ||
          resultDoc!.exists ||
          quota.activeId !== id
        )
          throw invalid();
        return { record, keys, quota, result: null };
      }
      const result = resultSchema.parse(resultDoc!.data());
      if (
        !s.submittedAt ||
        !s.submissionReason ||
        quota.activeId === id ||
        record.resultHash !== attemptDigest(result) ||
        result.result.submittedAt !== s.submittedAt ||
        Date.parse(s.submittedAt) < start ||
        Date.parse(s.submittedAt) > end ||
        (s.submissionReason === 'deadline' && s.submittedAt !== s.deadlineAt)
      )
        throw invalid();
      return { record, keys, quota, result };
    });
  }
  function view(bundle: Bundle, at: Date) {
    return attemptViewSchema.parse({
      ...bundle.record.state,
      result: bundle.result?.result ?? null,
      serverTime: at.toISOString(),
    });
  }
  function event(tx: Transaction, uid: string, state: AttemptState, action: string, at: string) {
    tx.create(
      target(uid, state.id).collection('events').doc(String(state.revision).padStart(6, '0')),
      { action, revision: state.revision, at },
    );
  }
  function finish(
    tx: Transaction,
    uid: string,
    bundle: Bundle,
    reason: 'manual' | 'deadline',
    at: Date,
    submitHash: string | null,
  ) {
    const s = bundle.record.state;
    const state = attemptStateSchema.parse({
      ...s,
      status: 'submitted',
      revision: s.revision + 1,
      submittedAt:
        reason === 'deadline'
          ? s.deadlineAt
          : new Date(Math.max(Date.parse(s.startedAt), at.getTime())).toISOString(),
      submissionReason: reason,
    });
    const result = resultSchema.parse({
      result: gradeAttempt(state, bundle.keys.keys),
      submitHash,
    });
    bounded(result, 500000);
    const record = { ...bundle.record, state, resultHash: attemptDigest(result) };
    tx.set(target(uid, s.id), record);
    tx.create(resultRef(uid, s.id), result);
    tx.set(quotaRef(uid), { ...bundle.quota, activeId: null });
    event(tx, uid, state, 'submitted', state.submittedAt!);
    return { ...bundle, record, result, quota: { ...bundle.quota, activeId: null } };
  }
  async function get(uid: string, id: string) {
    return db.runTransaction(async (tx) => {
      let bundle = await read(tx, uid, id);
      const at = now();
      if (
        bundle.record.state.status === 'active' &&
        at.getTime() >= Date.parse(bundle.record.state.deadlineAt)
      )
        bundle = finish(tx, uid, bundle, 'deadline', at, null);
      return view(bundle, at);
    });
  }
  return {
    get,
    async created(uid: string, id: string, createHash: string) {
      const doc = await target(uid, id).get();
      if (!doc.exists) return null;
      const record = stored(() => rootSchema.parse(doc.data()));
      if (record.createHash !== createHash)
        throw new ApiError(
          409,
          'IDEMPOTENCY_CONFLICT',
          'This attempt identifier was used with different settings.',
        );
      return get(uid, id);
    },
    async active(uid: string) {
      const doc = await quotaRef(uid).get();
      const quota = stored(() =>
        quotaSchema.parse(doc.exists ? doc.data() : { count: 0, activeId: null }),
      );
      if (!quota.activeId) return null;
      try {
        return await get(uid, quota.activeId);
      } catch {
        throw invalid();
      }
    },
    async create(
      uid: string,
      id: string,
      createHash: string,
      source: PreparedAttempt | ((seen: Set<string>) => PreparedAttempt),
    ) {
      return db.runTransaction(async (tx) => {
        const [previous, quotaDoc, oldKeys, oldResult] = await tx.getAll(
          target(uid, id),
          quotaRef(uid),
          secret(uid, id),
          resultRef(uid, id),
        );
        if (previous!.exists) {
          const existing = await read(tx, uid, id);
          if (existing.record.createHash !== createHash)
            throw new ApiError(
              409,
              'IDEMPOTENCY_CONFLICT',
              'This attempt identifier was used with different settings.',
            );
          const at = now();
          return {
            created: false,
            attempt: view(
              existing.record.state.status === 'active' &&
                at.getTime() >= Date.parse(existing.record.state.deadlineAt)
                ? finish(tx, uid, existing, 'deadline', at, null)
                : existing,
              at,
            ),
          };
        }
        if (oldKeys!.exists || oldResult!.exists) throw invalid();
        const quota = stored(() =>
          quotaSchema.parse(quotaDoc!.exists ? quotaDoc!.data() : { count: 0, activeId: null }),
        );
        if (quota.activeId)
          throw new ApiError(
            409,
            'ACTIVE_ATTEMPT',
            'Resume or submit your active assessment attempt first.',
          );
        if (quota.count >= 100)
          throw new ApiError(
            429,
            'ATTEMPT_LIMIT',
            'The limit is 100 saved assessment attempts per account.',
          );
        let prepared: PreparedAttempt;
        if (typeof source === 'function') {
          const ref = owner(uid).collection('private').doc('practiceRotation');
          const doc = await tx.get(ref);
          const previousHashes = stored(() =>
            z
              .array(hash)
              .max(5000)
              .parse(doc.exists ? doc.data()!.seen : []),
          );
          const seen = new Set(previousHashes);
          if (
            doc.exists !== Boolean(quota.rotationHash) ||
            seen.size !== previousHashes.length ||
            (doc.exists && quota.rotationHash !== attemptDigest([uid, previousHashes]))
          )
            throw invalid();
          prepared = source(seen);
          if (
            !prepared.paper.practiceSource ||
            seen.size !== previousHashes.length + prepared.paper.questions.length ||
            seen.size > 5000
          )
            throw invalid();
          const next = [...seen];
          quota.rotationHash = attemptDigest([uid, next]);
          tx.set(ref, { seen: next });
        } else prepared = source;
        bounded(prepared.paper, 450000);
        const at = now(),
          state = attemptStateSchema.parse({
            ...prepared.paper,
            id,
            startedAt: at.toISOString(),
            deadlineAt: new Date(
              at.getTime() + prepared.paper.durationSeconds * 1000,
            ).toISOString(),
            status: 'active',
            submittedAt: null,
            submissionReason: null,
            revision: 0,
            answers: [],
            flaggedQuestionIds: [],
          });
        const paperHash = attemptDigest([uid, immutableAttempt(state)]),
          keys = keysSchema.parse({ seed: prepared.seed, paperHash, keys: prepared.keys });
        bounded(keys, 300000);
        const record = rootSchema.parse({
          ownerUid: uid,
          state,
          createHash,
          paperHash,
          keysHash: attemptDigest(keys),
          resultHash: null,
        });
        tx.create(target(uid, id), record);
        tx.create(secret(uid, id), keys);
        tx.set(quotaRef(uid), { ...quota, count: quota.count + 1, activeId: id });
        event(tx, uid, state, 'created', state.startedAt);
        return {
          created: true,
          attempt: view(
            {
              record,
              keys,
              quota: { ...quota, count: quota.count + 1, activeId: id },
              result: null,
            },
            at,
          ),
        };
      });
    },
    async change(
      uid: string,
      id: string,
      action: 'save' | 'submit',
      input: AttemptPatch,
      operationId: string,
    ) {
      const operation = target(uid, id).collection('operations').doc(operationId),
        hash = attemptDigest([action, input]);
      return db.runTransaction(async (tx) => {
        let bundle = await read(tx, uid, id);
        const previous = await tx.get(operation),
          at = now();
        if (previous.exists) {
          const entry = stored(() => operationSchema.parse(previous.data()));
          if (entry.action !== action || entry.hash !== hash)
            throw new ApiError(
              409,
              'IDEMPOTENCY_CONFLICT',
              'This operation identifier was used with different content.',
            );
          if (
            bundle.record.state.status === 'active' &&
            at.getTime() >= Date.parse(bundle.record.state.deadlineAt)
          )
            bundle = finish(tx, uid, bundle, 'deadline', at, null);
          return { closed: false, view: view(bundle, at) };
        }
        if (
          bundle.record.state.status === 'active' &&
          at.getTime() >= Date.parse(bundle.record.state.deadlineAt)
        )
          bundle = finish(tx, uid, bundle, 'deadline', at, null);
        if (bundle.record.state.status === 'submitted') {
          if (
            action === 'submit' &&
            (bundle.record.state.submissionReason === 'deadline' ||
              bundle.result!.submitHash === hash)
          )
            return { closed: false, view: view(bundle, at) };
          return { closed: true, view: view(bundle, at) };
        }
        if (bundle.record.state.revision !== input.expectedRevision)
          throw new ApiError(
            409,
            'REVISION_CONFLICT',
            'This attempt changed elsewhere. Reload before updating it.',
          );
        if (action === 'save' && bundle.record.state.revision >= 1000)
          throw new ApiError(
            429,
            'ATTEMPT_UPDATE_LIMIT',
            'This attempt has reached its saved-update limit. Submit it to preserve your responses.',
          );
        const state = patchAttempt(bundle.record.state, input);
        bounded(state, 800000);
        bundle = { ...bundle, record: { ...bundle.record, state } };
        if (action === 'submit') bundle = finish(tx, uid, bundle, 'manual', at, hash);
        else {
          bundle.record.state = { ...state, revision: state.revision + 1 };
          tx.set(target(uid, id), bundle.record);
          event(tx, uid, bundle.record.state, 'saved', at.toISOString());
        }
        tx.create(operation, { action, hash });
        return { closed: false, view: view(bundle, at) };
      });
    },
    async list(uid: string, limit: number, cursor?: string) {
      let query = attempts(uid)
        .orderBy(FieldPath.documentId())
        .limit(limit + 1)
        .select();
      if (cursor) query = query.startAfter(cursor);
      const docs = (await query.get()).docs,
        page = docs.slice(0, limit);
      const items = await Promise.all(
        page.map(async (doc) => {
          const state = await get(uid, doc.id);
          const { id, bank, title, mode, status, revision, startedAt, deadlineAt, submittedAt } =
            state;
          return attemptSummarySchema.parse({
            id,
            bank,
            title,
            mode,
            status,
            revision,
            startedAt,
            deadlineAt,
            submittedAt,
            objectivePercentage: state.result?.objective.percentage ?? null,
            pendingSubjectiveCount: state.result?.pendingSubjectiveCount ?? 0,
          });
        }),
      );
      return { items, nextId: docs.length > limit ? page.at(-1)!.id : null };
    },
  };
}
export type AttemptRepository = ReturnType<typeof attemptRepository>;
