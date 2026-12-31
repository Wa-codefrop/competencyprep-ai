import { z } from 'zod';
import {
  libraryFileSchema,
  libraryPartBytes,
  maxTextBytes,
  maxVideoBytes,
  mediaRangeBytes,
  maxLibraryTransferBytes,
  libraryFolderSchema,
  type LibraryFormat,
  type LibraryFolder,
  type LibraryView,
} from '@competencyprep/contracts';
import { ApiError } from '../domain.js';

export type LibraryPolicy = {
  formats: LibraryFormat[];
  maxFileBytes: number;
  maxImageBytes: number;
  maxAudioBytes: number;
  maxVideoBytes: number;
  maxDocumentBytes: number;
  allowanceBytes: number;
  dailyLimit: number;
  scanLimit: number;
};
export const libraryDefaults: LibraryPolicy = {
  formats: ['txt', 'csv'],
  maxFileBytes: maxTextBytes,
  maxImageBytes: 32768,
  maxAudioBytes: maxLibraryTransferBytes,
  maxVideoBytes: maxLibraryTransferBytes,
  maxDocumentBytes: maxLibraryTransferBytes,
  allowanceBytes: 1024 * 1024,
  dailyLimit: 30,
  scanLimit: 60,
};
const part = z
  .object({
    objectId: z.string().uuid(),
    generation: z.string().min(1).max(50),
    hash: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();
const row = z
  .object({
    file: libraryFileSchema,
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
    objectId: z.string().uuid().nullable(),
    generation: z.string().min(1).max(50).nullable(),
    rangeDigests: z
      .array(z.string().regex(/^[a-f0-9]{64}$/))
      .min(2)
      .max(maxVideoBytes / mediaRangeBytes)
      .optional(),
    parts: z
      .array(part)
      .min(1)
      .max(maxVideoBytes / libraryPartBytes)
      .optional(),
    pendingPart: z
      .object({ objectId: z.string().uuid(), until: z.string().datetime() })
      .strict()
      .optional(),
    leaseUntil: z.string().datetime().nullable(),
  })
  .strict()
  .superRefine(
    ({ file, objectId, generation, leaseUntil, parts, pendingPart, rangeDigests }, ctx) => {
      if (
        (file.status === 'available' &&
          file.bytes > mediaRangeBytes &&
          rangeDigests?.length !== Math.ceil(file.bytes / mediaRangeBytes)) ||
        (file.status === 'available' && (!generation || !objectId || file.expiresAt)) ||
        (file.status === 'reserved' && (!file.expiresAt || objectId || generation)) ||
        (file.status === 'uploading' && (!objectId || !leaseUntil || !file.expiresAt)) ||
        (file.status === 'deleting' && !objectId && !parts && !pendingPart) ||
        ((parts || pendingPart) &&
          (file.bytes <= libraryPartBytes ||
            file.status === 'available' ||
            (parts?.length ?? 0) + (pendingPart ? 1 : 0) >
              Math.ceil(file.bytes / libraryPartBytes) ||
            (pendingPart && file.status === 'uploading')))
      )
        ctx.addIssue({ code: 'custom', message: 'Invalid stored lifecycle.' });
    },
  );
const times = z.array(z.number().int().nonnegative()).max(100);
export const libraryState = z
  .object({
    folders: z.array(libraryFolderSchema).max(50),
    rows: z.array(row).max(100),
    intents: times,
    scans: times.default([]),
    edits: times,
    downloads: times,
    mediaReads: times.default([]),
  })
  .strict()
  .superRefine((s, ctx) => {
    const ids = [...s.folders.map((f) => f.id), ...s.rows.map((r) => r.file.id)];
    if (new Set(ids).size !== ids.length)
      ctx.addIssue({ code: 'custom', message: 'Duplicate record.' });
  });
export type State = z.infer<typeof libraryState>;
export type LibraryRow = State['rows'][number];
export const confirmedBytes = (r: LibraryRow) =>
  Math.min(r.file.bytes, (r.parts?.length ?? 0) * libraryPartBytes);
export const missing = () => new ApiError(404, 'NOT_FOUND', 'Library item not found.');
export const conflict = (message: string) => new ApiError(409, 'LIBRARY_CONFLICT', message);
export const rowById = (s: State, id: string) => {
  const row = s.rows.find((item) => item.file.id === id);
  if (!row) throw missing();
  return row;
};
export function checkFolder(s: State, id: string | null) {
  if (id && !s.folders.some((f) => f.id === id)) throw missing();
}
export function validateFolder(s: State, folder: LibraryFolder) {
  const seen = new Set([folder.id]);
  let next = folder.parentId;
  while (next) {
    if (seen.has(next)) throw conflict('Folders cannot contain themselves.');
    seen.add(next);
    const parent = s.folders.find((f) => f.id === next);
    if (!parent) throw missing();
    next = parent.parentId;
  }
  if (
    s.folders.some(
      (f) =>
        f.id !== folder.id &&
        f.parentId === folder.parentId &&
        f.name.toLowerCase() === folder.name.toLowerCase(),
    )
  )
    throw conflict('A folder with this name already exists here.');
}
export function consume(
  s: State,
  kind: 'intents' | 'edits' | 'downloads' | 'scans' | 'mediaReads',
  at: number,
  policy: LibraryPolicy,
) {
  const window = kind === 'intents' || kind === 'scans' ? 86400000 : 60000;
  const limit = {
    intents: policy.dailyLimit,
    scans: policy.scanLimit,
    edits: 30,
    downloads: 5,
    mediaReads: 40,
  }[kind];
  const recent = s[kind].filter((t) => at - t < window);
  if (
    recent.length >= limit ||
    (kind === 'intents' && recent.filter((t) => at - t < 3600000).length >= 10)
  )
    throw new ApiError(429, 'LIBRARY_LIMIT', 'Library rate limit reached. Try again later.');
  s[kind] = [...recent, at];
}
export function view(s: State, at: number, policy: LibraryPolicy): LibraryView {
  const files = s.rows.map((row) =>
    row.file.status === 'reserved' && row.file.bytes > libraryPartBytes
      ? { ...row.file, uploadedBytes: confirmedBytes(row) }
      : row.file,
  );
  let usedBytes = 0,
    reservedBytes = 0;
  for (const file of files) {
    if (file.status === 'available' || file.status === 'deleting') usedBytes += file.bytes;
    else reservedBytes += file.bytes;
  }
  return {
    files,
    folders: s.folders,
    usedBytes,
    reservedBytes,
    allowanceBytes: policy.allowanceBytes,
    maxFileBytes: policy.maxFileBytes,
    maxImageBytes: policy.maxImageBytes,
    maxAudioBytes: policy.maxAudioBytes,
    maxVideoBytes: policy.maxVideoBytes,
    maxDocumentBytes: policy.maxDocumentBytes,
    formats: policy.formats,
    quotaWarning: usedBytes + reservedBytes >= policy.allowanceBytes * 0.8,
    scansRemaining: Math.max(0, policy.scanLimit - s.scans.filter((t) => at - t < 86400000).length),
    dailyRemaining: Math.max(
      0,
      policy.dailyLimit - s.intents.filter((t) => at - t < 86400000).length,
    ),
  };
}
