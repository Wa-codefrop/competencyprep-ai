import type { VideoMime } from '@competencyprep/contracts';
import { ApiError } from '../domain.js';
import { fileWorker } from './worker.js';

const unavailable = () =>
  new ApiError(
    503,
    'VIDEO_INSPECTION_UNAVAILABLE',
    'Video inspection is unavailable. Retry later.',
  );
const invalid = () =>
  new ApiError(
    422,
    'INVALID_VIDEO',
    'Use a complete MP4 (H.264) or WebM (VP8 or VP9) up to 60 seconds and 1280 × 720 with at most one audio track.',
  );
export function checkVideoHeader(mime: VideoMime, bytes: Buffer) {
  const match =
    mime === 'video/mp4'
      ? bytes.subarray(4, 8).equals(Buffer.from('ftyp'))
      : bytes.subarray(0, 4).toString('hex') === '1a45dfa3';
  if (bytes.length < 16 || !match) throw invalid();
}
export function videoInspector(path: string) {
  return async (mime: VideoMime, bytes: Buffer) => {
    const reply = await fileWorker(path, mime === 'video/mp4' ? 11 : 12, bytes, 6, unavailable);
    if (reply.equals(Buffer.from('REJECT'))) throw invalid();
    if (!reply.equals(Buffer.from('OK'))) throw unavailable();
  };
}
