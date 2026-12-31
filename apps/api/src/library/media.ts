import { isLibraryMedia, mediaRangeBytes, type LibraryFile } from '@competencyprep/contracts';
import { ApiError } from '../domain.js';
import { digest } from './inspection.js';
import { storageError, type LibraryObjects } from './objects.js';
import { consume, conflict, rowById, missing, type LibraryPolicy } from './policy.js';
import type { libraryRepository } from './repository.js';

export function rangeDigests(bytes: Buffer) {
  if (bytes.length <= mediaRangeBytes) return undefined;
  const hashes: string[] = [];
  for (let start = 0; start < bytes.length; start += mediaRangeBytes)
    hashes.push(digest(bytes.subarray(start, start + mediaRangeBytes)));
  return hashes;
}

export function byteRange(header: string | undefined, size: number) {
  const invalid = () =>
    new ApiError(416, 'INVALID_RANGE', 'Request one valid byte range up to 256 KiB.');
  const match = /^bytes=(\d{0,9})-(\d{0,9})$/.exec(header ?? '');
  if (!match || (!match[1] && !match[2])) throw invalid();
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (start > end || end - start >= mediaRangeBytes) throw invalid();
  return { start, end };
}

export function mediaReader(
  repo: ReturnType<typeof libraryRepository>,
  objects: LibraryObjects,
  policy: LibraryPolicy,
  allowed: (file: LibraryFile) => void,
) {
  return async (uid: string, id: string, revision: number, range: string | undefined) => {
    const { row, start, end } = await repo.change(uid, (s, at) => {
      const row = rowById(s, id);
      if (row.file.status !== 'available') throw missing();
      if (row.file.revision !== revision) throw conflict('File changed. Reopen the preview.');
      if (!isLibraryMedia(row.file.mime))
        throw new ApiError(415, 'UNSUPPORTED_FORMAT', 'Choose a media file.');
      allowed(row.file);
      const request = byteRange(range, row.file.bytes);
      consume(s, 'mediaReads', at, policy);
      return { row, ...request };
    });
    const { bytes: size, mime } = row.file;
    // Verify the complete digest block before returning any subrange. No
    // client-supplied offsets reach the storage adapter unchecked.
    const parts: Buffer[] = [];
    for (let i = Math.floor(start / mediaRangeBytes); i <= Math.floor(end / mediaRangeBytes); i++) {
      const from = i * mediaRangeBytes,
        to = Math.min(size, from + mediaRangeBytes) - 1;
      const hash = size <= mediaRangeBytes ? row.sha256 : row.rangeDigests?.[i];
      if (!hash) throw storageError();
      try {
        const data = await objects.read(uid, id, row.objectId!, row.generation!, size, hash, mime, {
          start: from,
          end: to,
        });
        parts.push(data.subarray(Math.max(start - from, 0), end - from + 1));
      } catch {
        throw storageError();
      }
    }
    await repo.change(uid, (s) => {
      const current = rowById(s, id);
      if (
        current.file.status !== 'available' ||
        current.objectId !== row.objectId ||
        current.generation !== row.generation
      )
        throw missing();
      if (current.file.revision !== revision) throw conflict('File changed. Reopen the preview.');
    });
    return { start, end, size, mime, bytes: Buffer.concat(parts) };
  };
}
