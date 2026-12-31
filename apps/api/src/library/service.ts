import type { localRecognition } from './recognition.js';
import { checkVideoHeader, type videoInspector } from './video.js';
import { mediaReader, rangeDigests } from './media.js';
import { checkAudioHeader, type audioInspector } from './audio.js';
import { checkDocumentHeader, type documentExtractor } from './documents.js';
import { decode, transfers } from './transfers.js';
import { checkSignature, type imageInspector } from './images.js';
import {
  libraryFormat,
  maxLibraryBytes,
  libraryPartBytes,
  isLibraryImage,
  isLibraryAudio,
  isLibraryVideo,
  isLibraryDocument,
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
  type LibraryRow,
  confirmedBytes,
} from './policy.js';

export function libraryService(
  repo: ReturnType<typeof libraryRepository>,
  objects: LibraryObjects,
  scan: (bytes: Buffer) => Promise<void>,
  policy = libraryDefaults,
  inspectImage?: ReturnType<typeof imageInspector>,
  extract?: ReturnType<typeof documentExtractor>,
  inspectAudio?: ReturnType<typeof audioInspector>,
  inspectVideo?: ReturnType<typeof videoInspector>,
  recognition?: ReturnType<typeof localRecognition>,
) {
  function allowed({ mime, bytes }: Pick<UploadIntent, 'mime' | 'bytes'>) {
    if (bytes > maxLibraryBytes(mime, policy))
      throw new ApiError(413, 'BODY_TOO_LARGE', 'Document too large.');
    if (
      (isLibraryImage(mime) && !inspectImage) ||
      (isLibraryAudio(mime) && !inspectAudio) ||
      (isLibraryVideo(mime) && !inspectVideo) ||
      (isLibraryDocument(mime) && !extract) ||
      !policy.formats.some((format) => libraryTypes[format] === mime)
    )
      throw new ApiError(415, 'UNSUPPORTED_FORMAT', 'Uploads of this file type are disabled.');
  }
  const stages = transfers(repo, objects, allowed);
  const limit = () =>
    new ApiError(429, 'LIBRARY_CAPACITY', 'The library item or storage allowance is full.');
  const expired = () => conflict('This reservation expired or was removed. Start a new upload.');
  async function erase(uid: string, row: LibraryRow) {
    const {
      file: { id },
      objectId,
    } = row;
    try {
      if (objectId) await objects.remove(uid, id, objectId);
      await stages.purge(uid, row);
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
        const work: LibraryRow[] = [];
        for (const r of s.rows) {
          if (r.file.status === 'uploading' && Date.parse(r.leaseUntil!) <= at)
            r.file.status = 'deleting';
          if (
            r.file.status === 'deleting' ||
            (r.file.status === 'reserved' && r.pendingPart && Date.parse(r.pendingPart.until) <= at)
          )
            work.push(r);
          if (work.length === 3) break;
        }
        return { work, result: view(s, at, policy) };
      },
      maintenance,
    );
    if (!stale.work.length) return stale.result;
    const results = await Promise.allSettled(
      stale.work.map((r) =>
        r.file.status === 'deleting'
          ? erase(uid, r)
          : stages.abandon(uid, r.file.id, r.pendingPart!.objectId),
      ),
    );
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
  function validate(mime: LibraryMime, bytes: Buffer) {
    if (isLibraryImage(mime)) checkSignature(mime, bytes);
    else if (isLibraryVideo(mime)) checkVideoHeader(mime, bytes);
    else if (isLibraryAudio(mime)) checkAudioHeader(mime, bytes);
    else if (isLibraryDocument(mime)) checkDocumentHeader(mime, bytes);
    else {
      const text = inspectText(bytes);
      if (mime === 'text/csv' && !parseLibraryCsv(text))
        throw new ApiError(
          422,
          'INVALID_CSV',
          'Use comma-separated rows with matching column counts, balanced quotes and no spreadsheet formulas.',
        );
    }
  }
  async function publish(uid: string, id: string, hash: string, direct?: Buffer) {
    const objectId = randomUUID();
    const current = await repo.change(uid, (s, at) => {
      const row = rowById(s, id);
      if (
        hash !== row.sha256 ||
        (direct ? direct.length !== row.file.bytes : row.file.bytes <= libraryPartBytes)
      )
        throw conflict('Select the original document with the same bytes.');
      if (row.file.status === 'available') return row;
      if (
        row.file.status !== 'reserved' ||
        row.pendingPart ||
        (!direct && confirmedBytes(row) !== row.file.bytes)
      )
        throw conflict('Finish uploading all parts before completing this file.');
      allowed(row.file);
      if (direct) validate(row.file.mime, direct);
      consume(s, 'scans', at, policy);
      row.file.status = 'uploading';
      row.objectId = objectId;
      row.leaseUntil = new Date(at + 120000).toISOString();
      return row;
    });
    if (current.file.status === 'available') return current.file;
    const { mime } = current.file;
    let generation: string;
    let ranges: string[] | undefined;
    let attemptedWrite = false,
      purging = false;
    try {
      const bytes = direct ?? (await stages.assemble(uid, current));
      if (!direct) validate(mime, bytes);
      await scan(bytes);
      if (isLibraryImage(mime)) await inspectImage!(mime, bytes);
      if (isLibraryAudio(mime)) await inspectAudio!(mime, bytes);
      if (isLibraryVideo(mime)) {
        await inspectVideo!(mime, bytes);
        ranges = rangeDigests(bytes);
      }
      if (mime === libraryTypes.pdf && recognition?.supports(mime))
        await recognition.checkPdf(bytes);
      else if (isLibraryDocument(mime)) await extract!(mime, bytes);
      attemptedWrite = true;
      generation = await objects.put(uid, id, objectId, bytes, mime);
      await objects.read(uid, id, objectId, generation, bytes.length, hash, mime);
      purging = true;
      await stages.purge(uid, current);
    } catch (error) {
      // An uncertain object write is never made visible. Hold quota until cleanup succeeds.
      const retire = purging || (error instanceof ApiError && error.status === 422);
      let removed = true;
      try {
        if (attemptedWrite) await objects.remove(uid, id, objectId);
        if (retire) await stages.purge(uid, current);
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
        if (Date.parse(row.file.expiresAt!) <= at || retire) {
          if (!retire && row.parts) row.file.status = 'deleting';
          else s.rows = s.rows.filter((r) => r !== row);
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
      delete row.parts;
      row.file.status = 'available';
      row.file.expiresAt = null;
      row.generation = generation;
      if (ranges) row.rangeDigests = ranges;
      row.leaseUntil = null;
      row.file.revision++;
      return row.file;
    });
    if (!saved) {
      await erase(uid, current);
      throw expired();
    }
    return saved;
  }
  async function read(uid: string, id: string, expected?: number, recognize = false) {
    const r = await repo.change(uid, (s, at) => {
      const row = rowById(s, id);
      if (row.file.status !== 'available') throw conflict('The document is unavailable.');
      if (expected !== undefined) {
        checkRevision(row.file.revision, expected);
        if (recognize ? !recognition?.supports(row.file.mime) : !isLibraryDocument(row.file.mime))
          throw new ApiError(415, 'UNSUPPORTED_FORMAT', 'Choose a document for extraction.');
        allowed(row.file);
        consume(s, 'scans', at, policy);
      }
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
    const preview = recognize
      ? await recognition!.recognize(r.file.mime, bytes)
      : expected !== undefined && isLibraryDocument(r.file.mime)
        ? await extract!(r.file.mime, bytes)
        : undefined;
    await repo.change(uid, (s) => {
      const current = rowById(s, id);
      if (expected !== undefined) checkRevision(current.file.revision, expected);
      if (
        current.file.status !== 'available' ||
        current.objectId !== r.objectId ||
        current.generation !== r.generation
      )
        throw missing();
    });
    return { name: r.file.name, bytes, preview };
  }
  return {
    list: async (uid: string, maintenance = false) => {
      const result = await list(uid, maintenance);
      const formats = policy.formats.filter((f) => recognition?.supports(libraryTypes[f]));
      return formats.length ? { ...result, recognitionFormats: formats } : result;
    },
    recognize: async (uid: string, id: string, expected: number) =>
      (await read(uid, id, expected, true)).preview!,
    media: mediaReader(repo, objects, policy, allowed),
    append: stages.append,
    finish: (uid: string, id: string, sha256: string) => publish(uid, id, sha256),
    complete: async (uid: string, id: string, base64: string) => {
      const bytes = decode(base64);
      return publish(uid, id, digest(bytes), bytes);
    },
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
        allowed(input);
        const { sha256, ...details } = input;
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
      const { name, bytes } = await read(uid, id);
      return { name, base64: bytes.toString('base64') };
    },
    preview: async (uid: string, id: string, expected: number) =>
      (await read(uid, id, expected)).preview!,
    remove: async (uid: string, id: string) => {
      const deleting = await repo.change(uid, (s, at) => {
        const r = s.rows.find((r) => r.file.id === id);
        if (!r) return null;
        if (r.file.status === 'uploading' && Date.parse(r.leaseUntil!) > at)
          throw conflict('Wait for the upload to finish.');
        consume(s, 'edits', at, policy);
        if (!r.objectId && !r.pendingPart && !r.parts) {
          s.rows = s.rows.filter((item) => item !== r);
          return null;
        }
        r.file.status = 'deleting';
        return r;
      });
      if (deleting) await erase(uid, deleting);
      return { id };
    },
  };
}
