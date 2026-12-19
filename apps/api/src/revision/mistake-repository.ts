import { FieldPath, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { z } from 'zod';
import {
  importedMistakeSchema,
  mistakePracticeSchema,
  type ImportedMistake,
  type MistakeSnapshot,
  type MistakeSourceRef,
  type MistakePractice,
} from '@competencyprep/contracts';
import { ApiError } from '../domain.js';
import { assessmentRecordDigest as digest } from '../assessments/record-digest.js';
import { mistakeId, validateMistakeSnapshot, objectiveSelection } from './mistake-policy.js';

const counterSchema = z
  .object({
    count: z.number().int().min(0).max(1000),
    attempts: z.number().int().min(0).max(5000),
    operations: z.number().int().min(0).max(20000),
    activeId: z.string().uuid().nullable(),
  })
  .strict();
type Counter = z.infer<typeof counterSchema>;
const unavailable = () =>
  new ApiError(503, 'MISTAKE_DATA_INVALID', 'The mistake notebook is temporarily unavailable.');
function stored<T>(parse: () => T): T {
  try {
    return parse();
  } catch {
    throw unavailable();
  }
}
export function mistakeRepository(db: Firestore, now = () => new Date()) {
  const owner = (uid: string) => db.collection('users').doc(encodeURIComponent(uid)),
    mistakes = (uid: string) => owner(uid).collection('assessmentMistakes'),
    attempts = (uid: string) => owner(uid).collection('mistakePractice'),
    control = (uid: string) => owner(uid).collection('private').doc('mistakeWorkspace');
  const counter = (data: unknown) =>
    stored(() =>
      counterSchema.parse(data ?? { count: 0, attempts: 0, operations: 0, activeId: null }),
    );
  function readMistake(data: unknown, id: string): { value: ImportedMistake; sourceHash: string } {
    if (!data) throw new ApiError(404, 'NOT_FOUND', 'Imported mistake not found.');
    return stored(() => {
      const row = z
        .object({ value: importedMistakeSchema, sourceHash: z.string().regex(/^[a-f0-9]{64}$/) })
        .strict()
        .parse(data);
      validateMistakeSnapshot(row.value.snapshot);
      if (
        row.value.id !== id ||
        mistakeId(row.value.snapshot) !== id ||
        digest(row.value.snapshot) !== row.sourceHash ||
        row.value.practice.correct > row.value.practice.attempts
      )
        throw unavailable();
      return row;
    });
  }
  async function readPractice(tx: Transaction, uid: string, id: string) {
    const doc = await tx.get(attempts(uid).doc(id));
    if (!doc.exists) throw new ApiError(404, 'NOT_FOUND', 'Practice retry not found.');
    const row = stored(() =>
        z
          .object({ value: mistakePracticeSchema, sourceHash: z.string().regex(/^[a-f0-9]{64}$/) })
          .strict()
          .parse(doc.data()),
      ),
      mistake = readMistake(
        (await tx.get(mistakes(uid).doc(row.value.mistakeId))).data(),
        row.value.mistakeId,
      );
    if (
      row.value.id !== id ||
      row.sourceHash !== mistake.sourceHash ||
      digest(row.value.question) !== digest(mistake.value.snapshot.question)
    )
      throw unavailable();
    const result = row.value.result;
    if (
      result &&
      (digest(result.correctOptionIds) !==
        digest(mistake.value.snapshot.original.correctOptionIds) ||
        result.explanation !== mistake.value.snapshot.original.explanation ||
        result.outcome !==
          objectiveSelection(row.value.question, result.correctOptionIds, result.selectedOptionIds))
    )
      throw unavailable();
    return { row, mistake };
  }
  async function mutate<T>(
    uid: string,
    key: string,
    request: unknown,
    action: (tx: Transaction, state: Counter, at: string) => Promise<T>,
  ): Promise<T> {
    return db.runTransaction(async (tx) => {
      const receipt = owner(uid).collection('mistakeOperations').doc(key),
        previous = await tx.get(receipt),
        hash = digest(request);
      if (previous.exists) {
        if (previous.data()!.hash !== hash)
          throw new ApiError(
            409,
            'IDEMPOTENCY_CONFLICT',
            'This request identifier belongs to a different notebook operation.',
          );
        return previous.data()!.result as T;
      }
      const state = counter((await tx.get(control(uid))).data());
      if (state.operations >= 20000)
        throw new ApiError(
          429,
          'MISTAKE_OPERATION_LIMIT',
          'The retained notebook-operation limit has been reached.',
        );
      const result = await action(tx, state, now().toISOString());
      state.operations++;
      tx.set(control(uid), counterSchema.parse(state));
      tx.create(receipt, { hash, result });
      return result;
    });
  }
  return {
    async import(uid: string, key: string, source: MistakeSourceRef, input: MistakeSnapshot[]) {
      const rows = z.array(z.unknown()).max(100).parse(input).map(validateMistakeSnapshot);
      if (
        new Set(rows.map(mistakeId)).size !== rows.length ||
        rows.some((r) => r.source.kind !== source.kind || r.source.id !== source.id)
      )
        throw unavailable();
      return mutate(uid, key, { action: 'import', source }, async (tx, state, at) => {
        const refs = rows.map((r) => mistakes(uid).doc(mistakeId(r))),
          existing = refs.length ? await tx.getAll(...refs) : [],
          fresh = rows.filter((_r, i) => !existing[i]!.exists);
        rows.forEach((row, i) => {
          if (
            existing[i]!.exists &&
            readMistake(existing[i]!.data(), refs[i]!.id).sourceHash !== digest(row)
          )
            throw unavailable();
        });
        if (state.count + fresh.length > 1000)
          throw new ApiError(
            429,
            'MISTAKE_LIMIT',
            'An account may retain 1,000 imported objective mistakes.',
          );
        for (const snapshot of fresh) {
          const id = mistakeId(snapshot),
            value = importedMistakeSchema.parse({
              id,
              revision: 0,
              importedAt: at,
              snapshot,
              annotation: { note: '', bookmarked: false },
              practice: { attempts: 0, correct: 0, lastAt: null, lastOutcome: null },
            });
          tx.create(mistakes(uid).doc(id), { value, sourceHash: digest(snapshot) });
        }
        state.count += fresh.length;
        return { imported: fresh.length, existing: rows.length - fresh.length, source };
      });
    },
    async all(uid: string) {
      const docs = await mistakes(uid).orderBy(FieldPath.documentId()).limit(1001).get();
      if (docs.size > 1000) throw unavailable();
      return docs.docs.map((doc) => readMistake(doc.data(), doc.id).value);
    },
    async get(uid: string, id: string) {
      return readMistake((await mistakes(uid).doc(id).get()).data(), id).value;
    },
    annotate(
      uid: string,
      id: string,
      key: string,
      expectedRevision: number,
      annotation: ImportedMistake['annotation'],
    ) {
      return mutate(
        uid,
        key,
        { action: 'annotate', id, expectedRevision, annotation },
        async (tx) => {
          const ref = mistakes(uid).doc(id),
            row = readMistake((await tx.get(ref)).data(), id);
          if (row.value.revision !== expectedRevision)
            throw new ApiError(
              409,
              'REVISION_CONFLICT',
              'The notebook entry changed. Reload before saving.',
            );
          row.value = importedMistakeSchema.parse({
            ...row.value,
            annotation,
            revision: row.value.revision + 1,
          });
          tx.set(ref, row);
          return { id, revision: row.value.revision };
        },
      );
    },
    start(uid: string, key: string, id: string) {
      return mutate(uid, key, { action: 'start', id }, async (tx, state, at) => {
        const source = readMistake((await tx.get(mistakes(uid).doc(id))).data(), id);
        if (state.activeId)
          throw new ApiError(
            409,
            'MISTAKE_PRACTICE_ACTIVE',
            'Resume or cancel the active retry before starting another.',
          );
        if (state.attempts >= 5000)
          throw new ApiError(
            429,
            'MISTAKE_PRACTICE_LIMIT',
            'The limit is 5,000 retained practice retries.',
          );
        const value = mistakePracticeSchema.parse({
          id: key,
          mistakeId: id,
          question: source.value.snapshot.question,
          startedAt: at,
          status: 'active',
          revision: 0,
          result: null,
        });
        tx.create(attempts(uid).doc(key), { value, sourceHash: source.sourceHash });
        state.activeId = key;
        state.attempts++;
        return { id: key };
      });
    },
    getPractice(uid: string, id: string): Promise<MistakePractice> {
      return db.runTransaction(async (tx) => (await readPractice(tx, uid, id)).row.value);
    },
    active(uid: string): Promise<MistakePractice | null> {
      return db.runTransaction(async (tx) => {
        const state = counter((await tx.get(control(uid))).data());
        if (!state.activeId) return null;
        const value = (await readPractice(tx, uid, state.activeId)).row.value;
        if (value.status !== 'active') throw unavailable();
        return value;
      });
    },
    finish(
      uid: string,
      id: string,
      key: string,
      action: 'submit' | 'cancel',
      expectedRevision: number,
      selection: string[],
    ) {
      return mutate(
        uid,
        key,
        { action, id, expectedRevision, selection: [...selection].sort() },
        async (tx, state, at) => {
          const loaded = await readPractice(tx, uid, id),
            value = loaded.row.value,
            mistake = loaded.mistake.value;
          if (
            value.revision !== expectedRevision ||
            value.status !== 'active' ||
            state.activeId !== id
          )
            throw new ApiError(
              409,
              'PRACTICE_CLOSED',
              'This retry is already closed. Review its saved result.',
            );
          value.revision = 1;
          if (action === 'cancel') value.status = 'cancelled';
          else {
            const outcome = objectiveSelection(
              value.question,
              mistake.snapshot.original.correctOptionIds,
              selection,
            );
            value.status = 'submitted';
            value.result = {
              submittedAt: at,
              outcome,
              selectedOptionIds: [...selection].sort(),
              correctOptionIds: mistake.snapshot.original.correctOptionIds,
              explanation: mistake.snapshot.original.explanation,
              practiceOnly: true,
              masteryAwarded: false,
            };
            mistake.practice = {
              attempts: mistake.practice.attempts + 1,
              correct: mistake.practice.correct + (outcome === 'correct' ? 1 : 0),
              lastAt: at,
              lastOutcome: outcome,
            };
            mistake.revision++;
            tx.set(mistakes(uid).doc(mistake.id), {
              value: importedMistakeSchema.parse(mistake),
              sourceHash: loaded.mistake.sourceHash,
            });
          }
          tx.set(attempts(uid).doc(id), {
            ...loaded.row,
            value: mistakePracticeSchema.parse(value),
          });
          state.activeId = null;
          return { id, status: value.status };
        },
      );
    },
    async history(uid: string, cursor?: string) {
      let query = attempts(uid).orderBy(FieldPath.documentId()).limit(31);
      if (cursor) query = query.startAfter(cursor);
      const docs = (await query.get()).docs,
        items = docs.slice(0, 30).map((doc) => {
          const value = stored(() => mistakePracticeSchema.parse(doc.data().value));
          return {
            id: value.id,
            mistakeId: value.mistakeId,
            startedAt: value.startedAt,
            status: value.status,
            outcome: value.result?.outcome ?? null,
          };
        });
      return { items, nextCursor: docs.length > 30 ? items[29]!.id : null };
    },
  };
}
