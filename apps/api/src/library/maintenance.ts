import type { Firestore } from 'firebase-admin/firestore';
import type { State } from './policy.js';

const retryDelay = 5 * 60000;

export function nextCleanup(s: State, at: number) {
  let next = Infinity;
  for (const row of s.rows) {
    switch (row.file.status) {
      case 'reserved':
        if (row.pendingPart) next = Math.min(next, Date.parse(row.pendingPart.until));
        next = Math.min(next, Date.parse(row.file.expiresAt!));
        break;
      case 'uploading':
        next = Math.min(next, Date.parse(row.leaseUntil!));
        break;
      case 'deleting':
        next = Math.min(next, at + 60000);
        break;
    }
  }
  return Number.isFinite(next) ? next : null;
}

// Each transaction updates the same owner state as interactive cleanup. Duplicate
// deliveries are safe even when a process exits between blob and ledger removal.
export function libraryMaintenance(
  db: Firestore,
  clean: (uid: string) => Promise<void>,
  now = () => new Date(),
) {
  return async () => {
    const at = now().getTime();
    const batch = await db
      .collectionGroup('libraryMaintenance')
      .where('dueAt', '<=', at)
      .orderBy('dueAt')
      .limit(10)
      .get();
    let processed = 0,
      failed = 0;
    for (const task of batch.docs) {
      try {
        const ref = task.ref;
        const match = /^users\/([^/]+)\/libraryMaintenance\/pending$/.exec(ref.path);
        if (!match) throw new Error('Invalid maintenance path.');
        const uid = decodeURIComponent(match[1]!);
        if (encodeURIComponent(uid) !== match[1]) throw new Error('Invalid maintenance scope.');
        const claimed = await db.runTransaction(async (tx) => {
          const current = await tx.get(ref);
          const due = current.get('dueAt');
          if (!current.exists || !Number.isSafeInteger(due) || due > at) return false;
          tx.update(ref, { dueAt: at + retryDelay });
          return true;
        });
        if (!claimed) continue;
        await clean(uid);
        processed++;
      } catch {
        failed++;
      }
    }
    return { processed, failed };
  };
}

export function scheduleLibraryMaintenance(
  sweep: () => Promise<{ failed: number }>,
  warn: () => void,
) {
  let running = false;
  async function tick() {
    if (running) return;
    running = true;
    try {
      if ((await sweep()).failed) warn();
    } catch {
      warn();
    } finally {
      running = false;
    }
  }
  const timer = setInterval(() => void tick(), 60000);
  timer.unref();
  void tick();
  return () => clearInterval(timer);
}
