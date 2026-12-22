import { nextCleanup } from './maintenance.js';
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { ApiError } from '../domain.js';
import { libraryState, missing, conflict, view, type LibraryPolicy, type State } from './policy.js';
import { digest } from './inspection.js';

export function libraryRepository(db: Firestore, now = () => new Date()) {
  const owner = (uid: string) => db.collection('users').doc(encodeURIComponent(uid));
  const target = (uid: string) => owner(uid).collection('private').doc('library');
  async function change<T>(
    uid: string,
    action: (s: State, at: number, tx: Transaction) => Promise<T> | T,
    refreshCleanup = false,
  ) {
    return db.runTransaction(async (tx) => {
      const ref = target(uid),
        record = await tx.get(ref);
      const parsed = libraryState.safeParse(
        record.exists
          ? record.data()
          : { folders: [], rows: [], intents: [], edits: [], downloads: [] },
      );
      if (!parsed.success)
        throw new ApiError(503, 'LIBRARY_UNAVAILABLE', 'The private library is unavailable.');
      const s = parsed.data,
        at = now().getTime(),
        before = JSON.stringify(s),
        priorDue = nextCleanup(s, at);
      s.rows = s.rows.filter(
        (row) => row.file.status !== 'reserved' || Date.parse(row.file.expiresAt!) > at,
      );
      const result = await action(s, at, tx);
      if (JSON.stringify(s) !== before) {
        if (Buffer.byteLength(JSON.stringify(s)) > 650000)
          throw conflict('The library metadata limit is reached.');
        tx.set(ref, libraryState.parse(s));
      }
      const dueAt = nextCleanup(s, at);
      if (refreshCleanup || dueAt !== priorDue) {
        const task = owner(uid).collection('libraryMaintenance').doc('pending');
        if (dueAt === null) tx.delete(task);
        else tx.set(task, { dueAt });
      }
      return result;
    });
  }
  async function identifier(uid: string, id: string, tx: Transaction, request: unknown) {
    const ref = owner(uid).collection('libraryOperations').doc(id);
    const doc = await tx.get(ref),
      hash = digest(JSON.stringify(request));
    if (doc.exists) {
      if (doc.get('hash') !== hash) throw conflict('This identifier has already been used.');
      return false;
    }
    tx.create(ref, { hash });
    return true;
  }
  async function roadmap(uid: string, id: string | null, tx: Transaction) {
    if (id && !(await tx.get(owner(uid).collection('roadmaps').doc(id))).exists) throw missing();
  }
  async function quotaWarning(tx: Transaction, uid: string, at: Date, policy: LibraryPolicy) {
    const record = await tx.get(target(uid));
    if (!record.exists) return false;
    const parsed = libraryState.safeParse(record.data());
    if (!parsed.success)
      throw new ApiError(503, 'LIBRARY_UNAVAILABLE', 'The private library is unavailable.');
    const s = parsed.data;
    s.rows = s.rows.filter(
      (row) => row.file.status !== 'reserved' || Date.parse(row.file.expiresAt!) > at.getTime(),
    );
    return view(s, at.getTime(), policy).quotaWarning;
  }
  return { change, identifier, roadmap, quotaWarning };
}
