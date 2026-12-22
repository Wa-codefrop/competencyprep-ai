import type { LibraryMime } from '@competencyprep/contracts';
import type { Storage } from 'firebase-admin/storage';
import { ApiError } from '../domain.js';
import { digest } from './inspection.js';

export interface LibraryObjects {
  put(uid: string, id: string, objectId: string, bytes: Buffer, mime: LibraryMime): Promise<string>;
  read(
    uid: string,
    id: string,
    objectId: string,
    generation: string,
    size: number,
    sha256: string,
    mime: LibraryMime,
  ): Promise<Buffer>;
  remove(uid: string, id: string, objectId: string): Promise<void>;
}
export const storageError = () =>
  new ApiError(503, 'STORAGE_UNAVAILABLE', 'Private storage is unavailable. Retry later.');

export function privateObjects(bucket: ReturnType<Storage['bucket']>): LibraryObjects {
  const ref = (uid: string, id: string, objectId: string) =>
    bucket.file('users/' + encodeURIComponent(uid) + '/originals/' + id + '/' + objectId);
  return {
    async put(uid, id, objectId, bytes, mime) {
      const file = ref(uid, id, objectId);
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
    async read(uid, id, objectId, generation, size, sha256, mime) {
      const file = ref(uid, id, objectId);
      const [meta] = await file.getMetadata();
      if (
        String(meta.generation) !== generation ||
        Number(meta.size) !== size ||
        meta.contentType !== mime
      )
        throw storageError();
      const [bytes] = await file.download({ start: 0, end: size });
      if (bytes.length !== size || digest(bytes) !== sha256) throw storageError();
      return bytes;
    },
    async remove(uid, id, objectId) {
      await ref(uid, id, objectId).delete({ ignoreNotFound: true });
    },
  };
}
