import { nextCleanup } from './maintenance.js';
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { ApiError } from '../domain.js';
import { libraryState, missing, conflict, view, type LibraryPolicy, type State } from './policy.js';
import { digest } from './inspection.js';

function expire(s: State, at: number) {
  s.rows = s.rows.filter((row) => {
    if (row.file.status !== 'reserved' || Date.parse(row.file.expiresAt!) > at) return true;
    if (!row.parts && !row.pendingPart) return false;
    row.file.status = 'deleting';
    return true;
  });
}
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
      expire(s, at);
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
    expire(s, at.getTime());
    return view(s, at.getTime(), policy).quotaWarning;
  }
  async function orphaned(uid: string, id: string, objectId: string, staged: boolean) {
    return db.runTransaction(async (tx) => {
      const [state, receipt] = await tx.getAll(
        target(uid),
        owner(uid).collection('libraryOperations').doc(id),
      );
      // Missing or unreadable ledgers cannot prove safe removal.
      if (!state?.exists || !receipt?.exists || !/^[a-f0-9]{64}$/.test(receipt.get('hash')))
        return false;
      const row = libraryState.parse(state.data()).rows.find((r) => r.file.id === id);
      if (!row) return true;
      if (!staged) return row.objectId !== objectId;
      return (
        row.pendingPart?.objectId !== objectId && !row.parts?.some((p) => p.objectId === objectId)
      );
    });
  }
  return { change, identifier, roadmap, quotaWarning, orphaned };
}
