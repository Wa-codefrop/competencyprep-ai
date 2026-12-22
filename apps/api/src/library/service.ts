import { checkSignature, type imageInspector } from './images.js';
import {
  libraryFormat,
  isLibraryImage,
  libraryTypes,
  parseLibraryCsv,
  type LibraryMime,
} from '@competencyprep/contracts';
import { randomUUID } from 'node:crypto';
import type { LibraryDetails, LibraryFolder, UploadIntent } from '@competencyprep/contracts';
import { ApiError } from '../domain.js';
import type { libraryRepository } from './repository.js';
import { type LibraryObjects, storageError } from './objects.js';
import { inspectText, digest } from './inspection.js';
import {
  missing,
  conflict,
  checkFolder,
  validateFolder,
  consume,
  libraryDefaults,
  rowById,
  view,
  type State,
} from './policy.js';

export function libraryService(
  repo: ReturnType<typeof libraryRepository>,
  objects: LibraryObjects,
  scan: (bytes: Buffer) => Promise<void>,
  policy = libraryDefaults,
  inspectImage?: ReturnType<typeof imageInspector>,
) {
  function allowed(mime: LibraryMime) {
    if (
      (isLibraryImage(mime) && !inspectImage) ||
      !policy.formats.some((format) => libraryTypes[format] === mime)
    )
      throw new ApiError(415, 'UNSUPPORTED_FORMAT', 'Uploads of this file type are disabled.');
  }
  const limit = () =>
    new ApiError(429, 'LIBRARY_CAPACITY', 'The library item or storage allowance is full.');
  const expired = () => conflict('This reservation expired or was removed. Start a new upload.');
  async function erase(uid: string, id: string, objectId: string) {
    try {
      await objects.remove(uid, id, objectId);
    } catch {
      throw storageError();
    }
    await repo.change(uid, (s) => {
      s.rows = s.rows.filter(
        (r) => !(r.file.id === id && r.file.status === 'deleting' && r.objectId === objectId),
      );
    });
  }
  async function list(uid: string, maintenance = false) {
    const stale = await repo.change(
      uid,
      (s, at) => {
        const work: { id: string; objectId: string }[] = [];
        for (const r of s.rows) {
          if (r.file.status === 'uploading' && Date.parse(r.leaseUntil!) <= at)
            r.file.status = 'deleting';
          if (r.file.status === 'deleting' && work.length < 3)
            work.push({ id: r.file.id, objectId: r.objectId! });
        }
        return { work, result: view(s, at, policy) };
      },
      maintenance,
    );
    if (!stale.work.length) return stale.result;
    const results = await Promise.allSettled(stale.work.map((r) => erase(uid, r.id, r.objectId)));
    if (maintenance && results.some((result) => result.status === 'rejected')) throw storageError();
    return repo.change(uid, (s, at) => view(s, at, policy));
  }
  function checkRevision(actual: number, expected: number) {
    if (actual !== expected) throw conflict('Library metadata changed. Refresh and try again.');
  }
  function setFolder(s: State, folder: LibraryFolder) {
    validateFolder(s, folder);
    s.folders = s.folders.filter((item) => item.id !== folder.id);
    s.folders.push(folder);
    return folder;
  }
  async function complete(uid: string, id: string, base64: string) {
    const bytes = Buffer.from(base64, 'base64');
    if (bytes.toString('base64') !== base64)
      throw new ApiError(400, 'INVALID_INPUT', 'Invalid document encoding.');
    const hash = digest(bytes),
      objectId = randomUUID();
    const current = await repo.change(uid, (s, at) => {
      const row = rowById(s, id);
      if (hash !== row.sha256 || bytes.length !== row.file.bytes)
        throw conflict('Select the original document with the same bytes.');
      if (row.file.status === 'available') return { file: row.file };
      if (row.file.status !== 'reserved') throw conflict('Another operation is in progress.');
      if (
        bytes.length > (isLibraryImage(row.file.mime) ? policy.maxImageBytes : policy.maxFileBytes)
      )
        throw new ApiError(413, 'BODY_TOO_LARGE', 'Document too large.');
      allowed(row.file.mime);
      if (isLibraryImage(row.file.mime)) checkSignature(row.file.mime, bytes);
      else {
        const text = inspectText(bytes);
        if (row.file.mime === 'text/csv' && !parseLibraryCsv(text))
          throw new ApiError(
            422,
            'INVALID_CSV',
            'Use comma-separated rows with matching column counts, balanced quotes and no spreadsheet formulas.',
          );
      }
      consume(s, 'scans', at, policy);
      row.file.status = 'uploading';
      row.objectId = objectId;
      row.leaseUntil = new Date(at + 120000).toISOString();
      return { mime: row.file.mime };
    });
    if (current.file) return current.file;
    const { mime } = current;
    let generation: string;
    let attemptedWrite = false;
    try {
      await scan(bytes);
      if (isLibraryImage(mime)) await inspectImage!(mime, bytes);
      attemptedWrite = true;
      generation = await objects.put(uid, id, objectId, bytes, mime);
      await objects.read(uid, id, objectId, generation, bytes.length, hash, mime);
    } catch (error) {
      // An uncertain object write is never made visible. Hold quota until cleanup succeeds.
      let removed = true;
      try {
        if (attemptedWrite) await objects.remove(uid, id, objectId);
      } catch {
        removed = false;
      }
      await repo.change(uid, (s, at) => {
        const row = s.rows.find(
          (r) => r.file.id === id && r.objectId === objectId && r.file.status === 'uploading',
        );
        if (!row) return;
        if (!removed) {
          row.file.status = 'deleting';
          return;
        }
        if (
          Date.parse(row.file.expiresAt!) <= at ||
          (error instanceof ApiError && error.status === 422)
        ) {
          s.rows = s.rows.filter((r) => r !== row);
          return;
        }
        row.file.status = 'reserved';
        row.objectId = null;
        row.leaseUntil = null;
      });
      throw error instanceof ApiError ? error : storageError();
    }
    // Recheck the lease after scanning and transfer. A timeout never grants access.
    const saved = await repo.change(uid, (s, at) => {
      const row = s.rows.find((r) => r.file.id === id && r.objectId === objectId);
      if (!row || row.file.status !== 'uploading') return null;
      if (Date.parse(row.leaseUntil!) <= at || Date.parse(row.file.expiresAt!) <= at) {
        row.file.status = 'deleting';
        return null;
      }
      row.file.status = 'available';
      row.file.expiresAt = null;
      row.generation = generation;
      row.leaseUntil = null;
      row.file.revision++;
      return row.file;
    });
    if (!saved) {
      await erase(uid, id, objectId);
      throw expired();
    }
    return saved;
  }
  return {
    list,
    complete,
    createFolder: (uid: string, id: string, input: Pick<LibraryFolder, 'name' | 'parentId'>) =>
      repo.change(uid, async (s, at, tx) => {
        const fresh = await repo.identifier(uid, id, tx, ['folder', input]);
        if (!fresh) {
          const folder = s.folders.find((f) => f.id === id);
          if (!folder) throw conflict('This folder was removed.');
          return folder;
        }
        if (s.folders.length >= 50) throw limit();
        consume(s, 'edits', at, policy);
        return setFolder(s, { ...input, id, revision: 0 });
      }),
    updateFolder: (
      uid: string,
      id: string,
      input: Pick<LibraryFolder, 'name' | 'parentId'>,
      expected: number,
    ) =>
      repo.change(uid, (s, at) => {
        const folder = s.folders.find((f) => f.id === id);
        if (!folder) throw missing();
        checkRevision(folder.revision, expected);
        consume(s, 'edits', at, policy);
        return setFolder(s, { ...input, id, revision: expected + 1 });
      }),
    removeFolder: (uid: string, id: string) =>
      repo.change(uid, (s, at) => {
        if (s.folders.some((f) => f.parentId === id) || s.rows.some((r) => r.file.folderId === id))
          throw conflict('Move the contents out of this folder first.');
        if (s.folders.some((f) => f.id === id)) {
          consume(s, 'edits', at, policy);
          s.folders = s.folders.filter((f) => f.id !== id);
        }
        return { id };
      }),
    reserve: (uid: string, id: string, input: UploadIntent) =>
      repo.change(uid, async (s, at, tx) => {
        allowed(input.mime);
        const { sha256, ...details } = input;
        if (input.bytes > (isLibraryImage(input.mime) ? policy.maxImageBytes : policy.maxFileBytes))
          throw new ApiError(413, 'BODY_TOO_LARGE', 'Document too large.');
        await repo.roadmap(uid, input.roadmapId, tx);
        if (!(await repo.identifier(uid, id, tx, ['file', input]))) {
          const item = s.rows.find((r) => r.file.id === id);
          if (!item) throw expired();
          return item.file;
        }
        checkFolder(s, input.folderId);
        const v = view(s, at, policy);
        if (
          s.rows.length >= 100 ||
          v.usedBytes + v.reservedBytes + input.bytes > policy.allowanceBytes
        )
          throw limit();
        consume(s, 'intents', at, policy);
        const file = {
          ...details,
          id,
          revision: 0,
          status: 'reserved' as const,
          createdAt: new Date(at).toISOString(),
          expiresAt: new Date(at + 86400000).toISOString(),
        };
        s.rows.push({ file, sha256, objectId: null, generation: null, leaseUntil: null });
        return file;
      }),
    edit: (uid: string, id: string, input: LibraryDetails, expected: number) =>
      repo.change(uid, async (s, at, tx) => {
        const row = rowById(s, id);
        if (row.file.status !== 'available') throw conflict('Only available files can be edited.');
        checkRevision(row.file.revision, expected);
        if (libraryFormat(input.name) !== libraryFormat(row.file.name))
          throw conflict('Keep the original file extension.');
        checkFolder(s, input.folderId);
        await repo.roadmap(uid, input.roadmapId, tx);
        consume(s, 'edits', at, policy);
        row.file = { ...row.file, ...input, revision: expected + 1 };
        return row.file;
      }),
    download: async (uid: string, id: string) => {
      const r = await repo.change(uid, (s, at) => {
        const row = rowById(s, id);
        if (row.file.status !== 'available') throw conflict('The document is unavailable.');
        consume(s, 'downloads', at, policy);
        return row;
      });
      let bytes: Buffer;
      try {
        bytes = await objects.read(
          uid,
          id,
          r.objectId!,
          r.generation!,
          r.file.bytes,
          r.sha256,
          r.file.mime,
        );
      } catch {
        throw storageError();
      }
      await repo.change(uid, (s) => {
        const current = rowById(s, id);
        if (current.file.status !== 'available' || current.objectId !== r.objectId) throw missing();
      });
      return { name: r.file.name, base64: bytes.toString('base64') };
    },
    remove: async (uid: string, id: string) => {
      const objectId = await repo.change(uid, (s, at) => {
        const r = s.rows.find((r) => r.file.id === id);
        if (!r) return null;
        if (r.file.status === 'uploading' && Date.parse(r.leaseUntil!) > at)
          throw conflict('Wait for the upload to finish.');
        consume(s, 'edits', at, policy);
        if (!r.objectId) s.rows = s.rows.filter((item) => item !== r);
        else r.file.status = 'deleting';
        return r.objectId;
      });
      if (objectId) await erase(uid, id, objectId);
      return { id };
    },
  };
}
