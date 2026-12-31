import { z } from 'zod';
import {
  isLibraryAudio,
  isLibraryVideo,
  libraryTypes,
  type LibraryMime,
  type AudioMime,
  type VideoMime,
  type DocumentPreview,
} from '@competencyprep/contracts';
import { ApiError } from '../domain.js';
import { checkDocumentHeader, documentExtractor } from './documents.js';
import { digest } from './inspection.js';
import { fileWorker } from './worker.js';

const speechCodes: Record<AudioMime | VideoMime, number> = {
  [libraryTypes.wav]: 15,
  [libraryTypes.mp3]: 16,
  [libraryTypes.m4a]: 17,
  [libraryTypes.mp4]: 18,
  [libraryTypes.webm]: 19,
};
const unavailable = () =>
  new ApiError(503, 'RECOGNITION_UNAVAILABLE', 'Local recognition is unavailable. Retry later.');
const segment = z
  .object({
    text: z
      .string()
      .min(1)
      .max(512)
      .refine(
        (s) =>
          s.trim().length > 0 && !/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(s),
      ),
    startMs: z.number().int().nonnegative(),
    endMs: z.number().int().positive().max(15000),
  })
  .strict();
function time(ms: number) {
  return '00:' + (ms / 1000).toFixed(3).padStart(6, '0');
}

export function transcript(response: Buffer): DocumentPreview {
  if (response.equals(Buffer.from('REJECT')))
    throw new ApiError(
      422,
      'NO_SPEECH',
      'No usable speech. Try a continuous English clip between 0.5 and 15 seconds with one clear audio track.',
    );
  if (!response.subarray(0, 5).equals(Buffer.from('TEXT\0'))) throw unavailable();
  try {
    const json = new TextDecoder('utf-8', { fatal: true }).decode(response.subarray(5));
    const parts = z.array(segment).min(1).max(256).parse(JSON.parse(json));
    let last = 0;
    const lines = parts.map(({ text, startMs, endMs }) => {
      if (startMs < last || startMs >= endMs) throw unavailable();
      last = endMs;
      return { text, source: time(startMs) + '–' + time(endMs) };
    });
    return { lines, previewDigest: digest(JSON.stringify(lines)) };
  } catch {
    throw unavailable();
  }
}

export function localRecognition(sockets: {
  pdf?: string | undefined;
  audio?: string | undefined;
  video?: string | undefined;
}) {
  function path(mime: LibraryMime) {
    if (mime === libraryTypes.pdf) return sockets.pdf;
    if (isLibraryAudio(mime)) return sockets.audio;
    if (isLibraryVideo(mime)) return sockets.video;
    return undefined;
  }
  return {
    supports: (mime: LibraryMime) => Boolean(path(mime)),
    async checkPdf(bytes: Buffer) {
      checkDocumentHeader(libraryTypes.pdf, bytes);
      if (!sockets.pdf) throw unavailable();
      const reply = await fileWorker(sockets.pdf, 13, bytes, 6, unavailable);
      if (reply.equals(Buffer.from('REJECT')))
        throw new ApiError(
          422,
          'UNSUPPORTED_DOCUMENT',
          'Use a supported PDF with readable text or up to three scanned pages.',
        );
      if (!reply.equals(Buffer.from('OK'))) throw unavailable();
    },
    async recognize(mime: LibraryMime, bytes: Buffer): Promise<DocumentPreview> {
      const socket = path(mime);
      if (!socket) throw unavailable();
      if (mime === libraryTypes.pdf) return documentExtractor(socket, true)(mime, bytes);
      if (!isLibraryAudio(mime) && !isLibraryVideo(mime)) throw unavailable();
      return transcript(await fileWorker(socket, speechCodes[mime], bytes, 65536, unavailable));
    },
  };
}
