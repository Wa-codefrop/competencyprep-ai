import type { Firestore } from 'firebase-admin/firestore';
import { FieldPath } from 'firebase-admin/firestore';
import { placementSessionSchema, type PlacementSession } from '@competencyprep/contracts';
import { ApiError } from '../domain.js';
import { assessmentRecordDigest } from '../assessments/record-digest.js';

export function placementRepository(db: Firestore) {
  const owner = (uid: string) => db.collection('users').doc(encodeURIComponent(uid));
  const sessions = (uid: string) => owner(uid).collection('placementSessions');
  const read = (value: unknown) => {
    if (!value) throw new ApiError(404, 'NOT_FOUND', 'Interview session not found.');
    const parsed = placementSessionSchema.safeParse(value);
    if (!parsed.success)
      throw new ApiError(
        503,
        'PLACEMENT_UNAVAILABLE',
        'The interview session is temporarily unavailable.',
      );
    return parsed.data;
  };
  return {
    async list(uid: string, cursor?: string) {
      let query = sessions(uid).orderBy(FieldPath.documentId()).limit(21);
      if (cursor) query = query.startAfter(cursor);
      const docs = (await query.get()).docs;
      const items = docs.slice(0, 20).map((doc) => {
        const { id, settings, createdAt, status, feedback } = read(doc.data());
        return { id, settings, createdAt, status, feedbackAvailable: feedback !== null };
      });
      return { items, nextCursor: docs.length > 20 ? items[19]!.id : null };
    },
    async get(uid: string, id: string) {
      return read((await sessions(uid).doc(id).get()).data());
    },
    create(uid: string, value: PlacementSession) {
      const target = sessions(uid).doc(value.id),
        counter = owner(uid).collection('private').doc('placementWorkspace');
      return db.runTransaction(async (tx) => {
        const [doc, workspace] = await tx.getAll(target, counter);
        if (doc!.exists) {
          const prior = read(doc!.data());
          if (assessmentRecordDigest(prior.settings) !== assessmentRecordDigest(value.settings))
            throw new ApiError(
              409,
              'IDEMPOTENCY_CONFLICT',
              'This session identifier belongs to different settings.',
            );
          return prior;
        }
        const count = workspace!.data()?.count ?? 0;
        if (!Number.isSafeInteger(count) || count < 0)
          throw new ApiError(
            503,
            'PLACEMENT_UNAVAILABLE',
            'Interview limits are temporarily unavailable.',
          );
        if (count >= 100)
          throw new ApiError(
            429,
            'PLACEMENT_LIMIT',
            'An account may retain 100 interview sessions.',
          );
        tx.create(target, placementSessionSchema.parse(value));
        tx.set(counter, { count: count + 1 });
        return value;
      });
    },
    change(uid: string, id: string, mutate: (current: PlacementSession) => PlacementSession) {
      const target = sessions(uid).doc(id);
      return db.runTransaction(async (tx) => {
        const current = read((await tx.get(target)).data());
        const next = mutate(current);
        if (next !== current) tx.set(target, placementSessionSchema.parse(next));
        return next;
      });
    },
  };
}
