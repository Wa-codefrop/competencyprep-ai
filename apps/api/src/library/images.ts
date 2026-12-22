import { connect } from 'node:net';
import { dirname } from 'node:path';
import { lstat, realpath } from 'node:fs/promises';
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
    const parent = dirname(path);
    try {
      const [folder, endpoint, canonical] = await Promise.all([
        lstat(parent),
        lstat(path),
        realpath(path),
      ]);
      const uid = process.getuid?.();
      if (
        canonical !== path ||
        folder.uid !== uid ||
        (folder.mode & 0o777) !== 0o700 ||
        !endpoint.isSocket() ||
        endpoint.uid !== uid ||
        (endpoint.mode & 0o077) !== 0
      )
        throw unavailable();
    } catch {
      throw unavailable();
    }
    return new Promise<void>((resolve, reject) => {
      const socket = connect(path);
      const timer = setTimeout(fail, 7000);
      let response = Buffer.alloc(0);
      function fail() {
        socket.destroy();
        reject(unavailable());
      }
      socket.once('error', fail);
      socket.once('close', () => {
        clearTimeout(timer);
        reject(unavailable());
      });
      socket.once('connect', () => {
        const header = Buffer.alloc(5);
        header[0] = codes[mime];
        header.writeUInt32BE(bytes.length, 1);
        socket.write(Buffer.concat([header, bytes]));
      });
      socket.on('data', (chunk: Buffer) => {
        response = Buffer.concat([response, chunk]);
        if (response.length > 6) fail();
      });
      socket.once('end', () => {
        if (response.equals(Buffer.from('OK'))) resolve();
        else if (response.equals(Buffer.from('REJECT'))) reject(invalid());
        else fail();
      });
    });
  };
}
