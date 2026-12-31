import {
  maxLibraryTransferBytes,
  maxTextBytes,
  libraryFormatSchema,
  imageFormatSchema,
  documentFormatSchema,
  videoFormatSchema,
  maxVideoBytes,
  audioFormatSchema,
} from '@competencyprep/contracts';
import { z } from 'zod';

function optionalFormats<T extends z.ZodType<string, string>>(format: T) {
  return z
    .string()
    .max(32)
    .transform((s) => s.split(',').map((v) => v.trim().toLowerCase()))
    .pipe(
      z
        .array(format)
        .min(1)
        .refine((items) => new Set(items).size === items.length),
    )
    .optional();
}
const privateSocket = z
  .string()
  .max(100)
  .regex(/^\/[\w./-]+\.sock$/)
  .optional();
const workerBytes = z.coerce.number().int().min(1).max(maxLibraryTransferBytes);

const schema = z.object({
  APP_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  WEB_ORIGIN: z.string().url().default('http://127.0.0.1:5173'),
  FIREBASE_PROJECT_ID: z.string().min(1).default('demo-competencyprep'),
  FIREBASE_AUTH_EMULATOR_HOST: z.string().optional(),
  FIRESTORE_EMULATOR_HOST: z.string().optional(),
  FIREBASE_STORAGE_EMULATOR_HOST: z.string().optional(),
  LIBRARY_OCR_ENABLED: z.enum(['true', 'false']).optional(),
  LIBRARY_TRANSCRIPTION_ENABLED: z.enum(['true', 'false']).optional(),
  LIBRARY_VIDEO_FORMATS: optionalFormats(videoFormatSchema),
  LIBRARY_VIDEO_SOCKET: privateSocket,
  LIBRARY_MAX_VIDEO_BYTES: z.coerce
    .number()
    .int()
    .min(1)
    .max(maxVideoBytes)
    .default(maxLibraryTransferBytes),
  LIBRARY_AUDIO_FORMATS: optionalFormats(audioFormatSchema),
  LIBRARY_AUDIO_SOCKET: privateSocket,
  LIBRARY_MAX_AUDIO_BYTES: workerBytes.default(maxLibraryTransferBytes),
  LIBRARY_DOCUMENT_FORMATS: optionalFormats(documentFormatSchema),
  LIBRARY_DOCUMENT_SOCKET: privateSocket,
  LIBRARY_MAX_DOCUMENT_BYTES: workerBytes.default(maxLibraryTransferBytes),
  LIBRARY_IMAGE_FORMATS: optionalFormats(imageFormatSchema),
  LIBRARY_IMAGE_SOCKET: privateSocket,
  LIBRARY_MAX_IMAGE_BYTES: workerBytes.default(32768),
  LIBRARY_TEXT_FORMATS: z
    .string()
    .max(30)
    .default('txt,csv')
    .transform((s) => s.split(',').map((v) => v.trim().toLowerCase()))
    .pipe(
      z
        .array(libraryFormatSchema)
        .min(1)
        .max(2)
        .refine((items) => new Set(items).size === items.length),
    ),
  LIBRARY_ALLOWANCE_BYTES: z.coerce.number().int().min(1).max(524288000).default(1048576),
  LIBRARY_MAX_TEXT_BYTES: z.coerce.number().int().min(1).max(maxTextBytes).default(maxTextBytes),
  LIBRARY_DAILY_SCANS: z.coerce.number().int().min(1).max(100).default(60),
  LIBRARY_DAILY_UPLOADS: z.coerce.number().int().min(1).max(100).default(30),
  API_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).max(1000).default(120),
  AI_CREDENTIAL_ENCRYPTION_KEY: z.string().optional(),
  AI_MENTOR_ENABLED: z.enum(['true', 'false']).optional(),
  MENTOR_DAILY_REQUESTS: z.coerce.number().int().min(1).max(100).default(10),
  MENTOR_DAILY_TOKENS: z.coerce.number().int().min(10240).max(1000000).default(100000),
  MENTOR_GLOBAL_REQUESTS: z.coerce.number().int().min(1).max(100000).default(1000),
  MENTOR_GLOBAL_TOKENS: z.coerce.number().int().min(10240).max(100000000).default(10000000),
  AI_CUSTOM_PROVIDERS: z.string().max(16000).optional(),
});

export function loadConfig(environment: NodeJS.ProcessEnv = process.env) {
  const config = schema.parse(environment);
  const local = config.APP_ENV === 'development' || config.APP_ENV === 'test';
  for (const [formats, socket, kind] of [
    [config.LIBRARY_DOCUMENT_FORMATS, config.LIBRARY_DOCUMENT_SOCKET, 'Document'],
    [config.LIBRARY_IMAGE_FORMATS, config.LIBRARY_IMAGE_SOCKET, 'Image'],
    [config.LIBRARY_VIDEO_FORMATS, config.LIBRARY_VIDEO_SOCKET, 'Video'],
    [config.LIBRARY_AUDIO_FORMATS, config.LIBRARY_AUDIO_SOCKET, 'Audio'],
  ] as const) {
    if (Boolean(formats) !== Boolean(socket) || (!local && socket))
      throw new Error(
        kind + ' uploads require a local inspection socket and explicit format selection.',
      );
  }
  if (config.LIBRARY_OCR_ENABLED === 'true' && !config.LIBRARY_DOCUMENT_FORMATS?.includes('pdf'))
    throw new Error('OCR requires the local PDF worker.');
  if (
    config.LIBRARY_TRANSCRIPTION_ENABLED === 'true' &&
    !config.LIBRARY_AUDIO_SOCKET &&
    !config.LIBRARY_VIDEO_SOCKET
  )
    throw new Error('Transcription requires a local audio or video worker.');
  if (local) {
    if (!config.FIREBASE_PROJECT_ID.startsWith('demo-')) {
      throw new Error('Local development/tests require a demo- project.');
    }
    config.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9099';
    config.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
    config.FIREBASE_STORAGE_EMULATOR_HOST ??= '127.0.0.1:9199';
    for (const host of [
      config.FIREBASE_AUTH_EMULATOR_HOST,
      config.FIRESTORE_EMULATOR_HOST,
      config.FIREBASE_STORAGE_EMULATOR_HOST,
    ]) {
      if (!/^(127\.0\.0\.1|localhost):\d+$/.test(host))
        throw new Error('Emulators must use a loopback host.');
    }
  } else {
    if (
      config.FIREBASE_PROJECT_ID.startsWith('demo-') ||
      config.FIREBASE_AUTH_EMULATOR_HOST ||
      config.FIRESTORE_EMULATOR_HOST ||
      config.FIREBASE_STORAGE_EMULATOR_HOST ||
      new URL(config.WEB_ORIGIN).protocol !== 'https:'
    ) {
      throw new Error(
        'Cloud environments require a real project, HTTPS and no emulator overrides.',
      );
    }
  }
  return { ...config, local };
}
export type AppConfig = ReturnType<typeof loadConfig>;
