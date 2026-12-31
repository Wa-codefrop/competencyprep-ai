import { randomUUID } from 'node:crypto';
import { libraryPartBytes, type LibraryPart } from '@competencyprep/contracts';
import { ApiError } from '../domain.js';
import { digest } from './inspection.js';
import { quarantine, storageError, type LibraryObjects } from './objects.js';
import { confirmedBytes, conflict, rowById, type LibraryRow } from './policy.js';
import type { libraryRepository } from './repository.js';

export function decode(base64: string) {
  const bytes = Buffer.from(base64, 'base64');
  if (!bytes.length || bytes.length > libraryPartBytes || bytes.toString('base64') !== base64)
    throw new ApiError(400, 'INVALID_INPUT', 'Invalid document encoding or part size.');
  return bytes;
}

export function transfers(
  repo: ReturnType<typeof libraryRepository>,
  objects: LibraryObjects,
  allowed: (file: LibraryRow['file']) => void,
) {
  async function discard(uid: string, id: string, objectId: string) {
    try {
      await objects.remove(uid, id, objectId, true);
    } catch {
      throw storageError();
    }
  }
  async function abandon(uid: string, id: string, objectId: string) {
    await discard(uid, id, objectId);
    await repo.change(uid, (s) => {
      const row = s.rows.find((r) => r.file.id === id);
      if (row?.file.status === 'reserved' && row.pendingPart?.objectId === objectId)
        delete row.pendingPart;
    });
  }
  async function purge(uid: string, row: LibraryRow) {
    for (const part of row.parts ?? []) await discard(uid, row.file.id, part.objectId);
    if (row.pendingPart) await discard(uid, row.file.id, row.pendingPart.objectId);
  }
  async function append(uid: string, id: string, input: LibraryPart) {
    const bytes = decode(input.base64),
      hash = digest(bytes),
      objectId = randomUUID();
    const { offset, sha256 } = input;
    const replay = await repo.change(uid, (s, at) => {
      const row = rowById(s, id);
      if (
        row.file.status !== 'reserved' ||
        row.file.bytes <= libraryPartBytes ||
        row.sha256 !== sha256
      )
        throw conflict('Select the original file for an active resumable upload.');
      allowed(row.file);
      const next = confirmedBytes(row);
      if (row.parts?.[offset / libraryPartBytes]?.hash === hash) return { uploadedBytes: next };
      if (
        row.pendingPart ||
        offset !== next ||
        bytes.length !== Math.min(libraryPartBytes, row.file.bytes - next)
      )
        throw conflict('Refresh the library and resume from the last confirmed part.');
      row.pendingPart = { objectId, until: new Date(at + 120000).toISOString() };
      return null;
    });
    if (replay) return replay;
    let generation: string;
    try {
      generation = await objects.put(uid, id, objectId, bytes, quarantine);
      await objects.read(uid, id, objectId, generation, bytes.length, hash, quarantine);
    } catch {
      await abandon(uid, id, objectId);
      throw storageError();
    }
    // An unknown commit outcome must leave the object intact. Refresh or replay
    // will recover a committed acknowledgement. An expired lease cleans the rest.
    const progress = await repo.change(uid, (s, at) => {
      const row = s.rows.find((r) => r.file.id === id);
      if (
        !row ||
        row.file.status !== 'reserved' ||
        row.pendingPart?.objectId !== objectId ||
        Date.parse(row.pendingPart.until) <= at
      )
        return null;
      (row.parts ??= []).push({ objectId, generation, hash });
      delete row.pendingPart;
      return { uploadedBytes: confirmedBytes(row) };
    });
    if (!progress) {
      await abandon(uid, id, objectId);
      throw conflict('The part expired. Refresh the library before resuming.');
    }
    return progress;
  }
  async function assemble(uid: string, row: LibraryRow) {
    const pieces: Buffer[] = [];
    for (const [i, p] of row.parts!.entries()) {
      const length = Math.min(libraryPartBytes, row.file.bytes - i * libraryPartBytes);
      pieces.push(
        await objects.read(uid, row.file.id, p.objectId, p.generation, length, p.hash, quarantine),
      );
    }
    const bytes = Buffer.concat(pieces);
    if (bytes.length !== row.file.bytes || digest(bytes) !== row.sha256)
      throw new ApiError(
        422,
        'INVALID_DOCUMENT',
        'The assembled bytes did not match. Start a new upload.',
      );
    return bytes;
  }
  return { append, abandon, purge, assemble };
}
