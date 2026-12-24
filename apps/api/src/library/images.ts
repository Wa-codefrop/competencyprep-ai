import { fileWorker } from './worker.js';
import type { ImageMime } from '@competencyprep/contracts';
import { ApiError } from '../domain.js';

const codes: Record<ImageMime, number> = { 'image/png': 1, 'image/jpeg': 2, 'image/webp': 3 };
const unavailable = () =>
  new ApiError(
    503,
    'IMAGE_INSPECTION_UNAVAILABLE',
    'Image inspection is unavailable. Retry later.',
  );
const invalid = () =>
  new ApiError(
    422,
    'INVALID_IMAGE',
    'Use a supported static image up to 4 megapixels and 4,096 pixels per side.',
  );

export function checkSignature(mime: ImageMime, bytes: Buffer) {
  if (mime === 'image/png' && bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return;
  if (mime === 'image/jpeg' && bytes.subarray(0, 3).toString('hex') === 'ffd8ff') return;
  if (
    mime === 'image/webp' &&
    bytes.subarray(0, 4).equals(Buffer.from('RIFF')) &&
    bytes.subarray(8, 12).equals(Buffer.from('WEBP'))
  )
    return;
  throw invalid();
}

export function imageInspector(path: string) {
  return async (mime: ImageMime, bytes: Buffer) => {
    const response = await fileWorker(path, codes[mime], bytes, 6, unavailable);
    if (response.equals(Buffer.from('REJECT'))) throw invalid();
    if (!response.equals(Buffer.from('OK'))) throw unavailable();
  };
}
