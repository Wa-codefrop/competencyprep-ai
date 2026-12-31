import type { Storage } from 'firebase-admin/storage';
import { z } from 'zod';
import type { libraryRepository } from './repository.js';

const uuid = z.string().uuid().lowercase();
const grace = 24 * 60 * 60 * 1000;

// No reads of document content. A fresh object id is committed to the owner's
// ledger before every write and is never reused, including after cancellation.
export function libraryInventory(
  bucket: ReturnType<Storage['bucket']>,
  repo: Pick<ReturnType<typeof libraryRepository>, 'orphaned'>,
  now = () => new Date(),
) {
  let pageToken: string | undefined;
  return async () => {
    const [page, next] = await bucket.getFiles({
      prefix: 'users/',
      autoPaginate: false,
      maxResults: 25,
      ...(pageToken ? { pageToken } : {}),
    });
    pageToken = next?.pageToken;
    const before = now().getTime() - grace;
    let removed = 0,
      failed = 0;
    for (const file of page) {
      const match = /^users\/([^/]+)\/(originals|quarantine)\/([^/]+)\/([^/]+)$/.exec(file.name);
      if (!match) continue;
      const [, owner, area, id, objectId] = match;
      const { generation, timeCreated } = file.metadata;
      if (
        !generation ||
        !timeCreated ||
        !(Date.parse(timeCreated) <= before) ||
        !uuid.safeParse(id).success ||
        !uuid.safeParse(objectId).success
      )
        continue;
      try {
        const uid = decodeURIComponent(owner!);
        if (encodeURIComponent(uid) !== owner || uid === '.' || uid === '..') continue;
        if (!(await repo.orphaned(uid, id!, objectId!, area === 'quarantine'))) continue;
        await bucket.file(file.name, { generation }).delete({ ignoreNotFound: true });
        removed++;
      } catch {
        failed++;
      }
    }
    return { removed, failed };
  };
}
