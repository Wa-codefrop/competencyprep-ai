import { z } from 'zod';

export const libraryPartBytes = 32768;
export const maxLibraryTransferBytes = 8 * libraryPartBytes;
export const maxVideoBytes = 64 * libraryPartBytes;
export const mediaRangeBytes = 8 * libraryPartBytes;
export const maxTextBytes = maxLibraryTransferBytes;
export const maxLibraryBytes = (
  mime: LibraryMime,
  policy: Pick<
    LibraryView,
    'maxFileBytes' | 'maxImageBytes' | 'maxDocumentBytes' | 'maxAudioBytes' | 'maxVideoBytes'
  >,
) => {
  if (isLibraryVideo(mime)) return Math.min(maxVideoBytes, policy.maxVideoBytes);
  if (isLibraryAudio(mime)) return Math.min(maxLibraryTransferBytes, policy.maxAudioBytes);
  if (isLibraryDocument(mime)) return Math.min(maxLibraryTransferBytes, policy.maxDocumentBytes);
  if (isLibraryImage(mime)) return Math.min(maxLibraryTransferBytes, policy.maxImageBytes);
  return Math.min(mime === 'text/csv' ? libraryPartBytes : maxTextBytes, policy.maxFileBytes);
};
export const libraryTypes = {
  wav: 'audio/wav',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  mp4: 'video/mp4',
  webm: 'video/webm',
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  txt: 'text/plain',
  csv: 'text/csv',
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
} as const;
export type LibraryFormat = keyof typeof libraryTypes;
export type LibraryMime = (typeof libraryTypes)[LibraryFormat];
export const libraryFormatSchema = z.enum(['txt', 'csv']);
export const audioFormatSchema = z.enum(['wav', 'mp3', 'm4a']);
export type AudioMime = (typeof libraryTypes)[z.infer<typeof audioFormatSchema>];
export function isLibraryAudio(value: LibraryMime): value is AudioMime {
  return value.startsWith('audio/');
}
export const videoFormatSchema = z.enum(['mp4', 'webm']);
export type VideoMime = (typeof libraryTypes)[z.infer<typeof videoFormatSchema>];
export function isLibraryVideo(value: LibraryMime): value is VideoMime {
  return value.startsWith('video/');
}
export const isLibraryMedia = (value: LibraryMime): value is VideoMime | AudioMime =>
  isLibraryVideo(value) || isLibraryAudio(value);
export const imageFormatSchema = z.enum(['png', 'jpeg', 'webp']);
export type ImageMime = (typeof libraryTypes)[z.infer<typeof imageFormatSchema>];
export function isLibraryImage(value: LibraryMime): value is ImageMime {
  return value.startsWith('image/');
}
export const documentFormatSchema = z.enum(['pdf', 'docx', 'pptx', 'xlsx']);
export type DocumentMime = (typeof libraryTypes)[z.infer<typeof documentFormatSchema>];
export function isLibraryDocument(value: LibraryMime): value is DocumentMime {
  return documentFormatSchema.options.some((format) => libraryTypes[format] === value);
}
export const documentPreviewSchema = z
  .object({ expectedRevision: z.number().int().nonnegative() })
  .strict();
export const recognitionSchema = documentPreviewSchema.extend({
  recognitionConsent: z.literal(true),
});
export type DocumentPreview = { previewDigest: string; lines: { source: string; text: string }[] };
const mime = z.enum(libraryTypes);
export function libraryFormat(name: string) {
  const extension = name.toLowerCase().split('.').at(-1);
  if (extension === 'jpg') return 'jpeg';
  return extension && Object.hasOwn(libraryTypes, extension)
    ? (extension as LibraryFormat)
    : undefined;
}
function matchesName(file: { name: string; mime: LibraryMime }) {
  return libraryTypes[libraryFormat(file.name)!] === file.mime;
}
const id = z
  .string()
  .uuid()
  .transform((s) => s.toLowerCase());
const name = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine(
    (value) =>
      !/[\\/<>:"|?*\p{Cc}\p{Cf}]/u.test(value) && !value.startsWith('.') && !value.endsWith('.'),
    'Choose a file or folder name without hidden or path characters.',
  );
const fileName = name.refine(
  (s) => /^[^.]+\.(?:txt|csv|png|jpe?g|webp|pdf|docx|pptx|xlsx|wav|mp3|m4a|mp4|webm)$/i.test(s),
  'Use a single supported extension.',
);
const fileHash = z.string().regex(/^[a-f0-9]{64}$/);
const revision = z.number().int().nonnegative();
export const folderInputSchema = z.object({ name, parentId: id.nullable() }).strict();
export const folderEditSchema = folderInputSchema.extend({ expectedRevision: revision });
export const libraryFolderSchema = folderInputSchema.extend({ id, revision });
export const libraryFileDetailsSchema = z
  .object({
    name: fileName,
    folderId: id.nullable(),
    description: z.string().trim().max(500),
    tags: z
      .array(z.string().trim().min(1).max(40))
      .max(8)
      .refine((tags) => new Set(tags.map((t) => t.toLowerCase())).size === tags.length),
    subject: z.string().trim().max(100),
    topic: z.string().trim().max(120),
    roadmapId: id.nullable(),
    bookmarked: z.boolean(),
  })
  .strict();
export const libraryEditSchema = libraryFileDetailsSchema.extend({ expectedRevision: revision });
export const uploadIntentSchema = libraryFileDetailsSchema
  .extend({
    mime,
    bytes: z.number().int().positive().max(maxVideoBytes),
    sha256: fileHash,
  })
  .refine(matchesName, 'File extension and MIME type must match.')
  .refine(
    (f) =>
      isLibraryVideo(f.mime) ||
      f.bytes <= (f.mime === 'text/csv' ? libraryPartBytes : maxLibraryTransferBytes),
    'File exceeds the format limit.',
  );
export const textUploadSchema = z
  .object({
    base64: z
      .string()
      .min(4)
      .max(Math.ceil(libraryPartBytes / 3) * 4)
      .base64(),
  })
  .strict();
export const libraryPartSchema = textUploadSchema.extend({
  offset: z
    .number()
    .int()
    .min(0)
    .max(maxVideoBytes - libraryPartBytes)
    .multipleOf(libraryPartBytes),
  sha256: fileHash,
});
export const finishUploadSchema = z.object({ sha256: fileHash }).strict();
export type LibraryPart = z.infer<typeof libraryPartSchema>;
export const libraryFileSchema = libraryFileDetailsSchema
  .extend({
    id,
    revision,
    mime,
    bytes: z.number().int().positive().max(maxVideoBytes),
    createdAt: z.string().datetime(),
    expiresAt: z.string().datetime().nullable(),
    status: z.enum(['reserved', 'uploading', 'available', 'deleting']),
  })
  .refine(matchesName, 'File extension and MIME type must match.')
  .refine(
    (f) =>
      isLibraryVideo(f.mime) ||
      f.bytes <= (f.mime === 'text/csv' ? libraryPartBytes : maxLibraryTransferBytes),
    'File exceeds the format limit.',
  );
export type LibraryFile = z.infer<typeof libraryFileSchema> & { uploadedBytes?: number };
export type LibraryFolder = z.infer<typeof libraryFolderSchema>;
export type LibraryDetails = z.infer<typeof libraryFileDetailsSchema>;
export type UploadIntent = z.infer<typeof uploadIntentSchema>;
export type LibraryView = {
  folders: LibraryFolder[];
  files: LibraryFile[];
  usedBytes: number;
  reservedBytes: number;
  allowanceBytes: number;
  maxFileBytes: number;
  maxImageBytes: number;
  maxAudioBytes: number;
  maxVideoBytes: number;
  maxDocumentBytes: number;
  formats: LibraryFormat[];
  recognitionFormats?: LibraryFormat[];
  quotaWarning: boolean;
  dailyRemaining: number;
  scansRemaining: number;
};
