import { connect } from 'node:net';
import { dirname } from 'node:path';
import { lstat, realpath } from 'node:fs/promises';
import type { ApiError } from '../domain.js';

// Both profiles use a private, same-user Unix socket and one bounded reply.
export async function fileWorker(
  path: string,
  code: number,
  bytes: Buffer,
  limit: number,
  unavailable: () => ApiError,
) {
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
  return new Promise<Buffer>((resolve, reject) => {
    const socket = connect(path);
    const timer = setTimeout(fail, 7000);
    const chunks: Buffer[] = [];
    let length = 0;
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
      header[0] = code;
      header.writeUInt32BE(bytes.length, 1);
      socket.write(Buffer.concat([header, bytes]));
    });
    socket.on('data', (chunk: Buffer) => {
      length += chunk.length;
      if (length > limit) return fail();
      chunks.push(chunk);
    });
    socket.once('end', () => resolve(Buffer.concat(chunks)));
  });
}
