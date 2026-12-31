import { libraryPartBytes, type LibraryMime } from '@competencyprep/contracts';
import type { Storage } from 'firebase-admin/storage';
import { ApiError } from '../domain.js';
import { digest } from './inspection.js';

export const quarantine = 'application/octet-stream';
type StoredMime = LibraryMime | typeof quarantine;
export interface LibraryObjects {
  put(uid: string, id: string, objectId: string, bytes: Buffer, mime: StoredMime): Promise<string>;
  read(
    uid: string,
    id: string,
    objectId: string,
    generation: string,
    size: number,
    sha256: string,
    mime: StoredMime,
    range?: { start: number; end: number },
  ): Promise<Buffer>;
  remove(uid: string, id: string, objectId: string, staged?: boolean): Promise<void>;
}
export const storageError = () =>
  new ApiError(503, 'STORAGE_UNAVAILABLE', 'Private storage is unavailable. Retry later.');

export function privateObjects(bucket: ReturnType<Storage['bucket']>): LibraryObjects {
  const ref = (uid: string, id: string, objectId: string, staged: boolean) =>
    bucket.file(
      'users/' +
        encodeURIComponent(uid) +
        (staged ? '/quarantine/' : '/originals/') +
        id +
        '/' +
        objectId,
    );
  return {
    async put(uid, id, objectId, bytes, mime) {
      const file = ref(uid, id, objectId, mime === quarantine);
      await file.save(bytes, {
        resumable: false,
        preconditionOpts: { ifGenerationMatch: 0 },
        metadata: { contentType: mime, cacheControl: 'private, no-store' },
      });
      const [meta] = await file.getMetadata();
      if (Number(meta.size) !== bytes.length || meta.contentType !== mime || !meta.generation)
        throw storageError();
      return String(meta.generation);
    },
    async read(uid, id, objectId, generation, size, sha256, mime, range) {
      const file = ref(uid, id, objectId, mime === quarantine);
      const [meta] = await file.getMetadata();
      if (
        String(meta.generation) !== generation ||
        Number(meta.size) !== size ||
        meta.contentType !== mime
      )
        throw storageError();
      // Pin each range to the verified generation and bound the SDK stream.
      const snapshot = bucket.file(file.name, { generation });
      const pieces: Buffer[] = [];
      const first = range?.start ?? 0,
        exclusive = (range?.end ?? size - 1) + 1;
      if (first < 0 || exclusive > size || first >= exclusive) throw storageError();
      for (let start = first; start < exclusive; start += libraryPartBytes) {
        const end = Math.min(exclusive, start + libraryPartBytes) - 1;
        const [piece] = await snapshot.download({ start, end, decompress: false });
        if (piece.length !== end - start + 1) throw storageError();
        pieces.push(piece);
      }
      const bytes = Buffer.concat(pieces);
      if (bytes.length !== exclusive - first || digest(bytes) !== sha256) throw storageError();
      return bytes;
    },
    async remove(uid, id, objectId, staged = false) {
      await ref(uid, id, objectId, staged).delete({ ignoreNotFound: true });
    },
  };
}
