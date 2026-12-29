import { fileWorker } from './worker.js';
import type { AudioMime } from '@competencyprep/contracts';
import { ApiError } from '../domain.js';

const codes: Record<AudioMime, number> = { 'audio/wav': 8, 'audio/mpeg': 9 };
const unavailable = () =>
  new ApiError(
    503,
    'AUDIO_INSPECTION_UNAVAILABLE',
    'Audio inspection is unavailable. Retry later.',
  );
const invalid = () =>
  new ApiError(
    422,
    'INVALID_AUDIO',
    'Use a 16-bit PCM WAV or plain MP3 clip without tags, artwork or extra metadata.',
  );

export function checkAudioHeader(mime: AudioMime, bytes: Buffer) {
  const wave =
    bytes.subarray(0, 4).equals(Buffer.from('RIFF')) &&
    bytes.subarray(8, 12).equals(Buffer.from('WAVE'));
  const mp3 = bytes[0] === 0xff && (bytes[1] === 0xfb || bytes[1] === 0xf3);
  if (mime === 'audio/wav' ? !wave : !mp3) throw invalid();
}

export function audioInspector(path: string) {
  return async (mime: AudioMime, bytes: Buffer) => {
    const response = await fileWorker(path, codes[mime], bytes, 6, unavailable);
    if (response.equals(Buffer.from('REJECT'))) throw invalid();
    if (!response.equals(Buffer.from('OK'))) throw unavailable();
  };
}
