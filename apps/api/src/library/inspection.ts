import { connect } from 'node:net';
import { createHash } from 'node:crypto';
import { ApiError } from '../domain.js';

export function digest(bytes: Buffer | string) {
  return createHash('sha256').update(bytes).digest('hex');
}

export function inspectText(data: Buffer) {
  const invalid = () =>
    new ApiError(422, 'INVALID_DOCUMENT', 'Choose a nonempty plain UTF-8 text document.');
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    throw invalid();
  }
  if (
    !text.trim() ||
    /[\p{Cc}]/u.test(text.replace(/[\n\t\r]/g, '')) ||
    /^(?:MZ|#!|%PDF-|GIF8[79]a|Rar!|RIFF|(?:<\?xml|<!doctype|<html|<svg)\b)/i.test(
      text.trimStart(),
    ) ||
    /<\s*(?:script|object|iframe|embed)\b/i.test(text)
  )
    throw invalid();
  return text;
}

export function localTextScan(bytes: Buffer, socketPath = '/run/clamav/clamd.ctl'): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = connect(socketPath);
    const timer = setTimeout(unavailable, 5000);
    function stop() {
      clearTimeout(timer);
      socket.destroy();
    }
    function unavailable() {
      stop();
      reject(
        new ApiError(
          503,
          'SCAN_UNAVAILABLE',
          'File scanning is unavailable. Retry when the local scanner is available.',
        ),
      );
    }
    socket.on('error', unavailable);
    socket.on('end', unavailable);
    socket.once('connect', () => {
      const length = Buffer.alloc(4);
      length.writeUInt32BE(bytes.length);
      socket.write(Buffer.concat([Buffer.from('zINSTREAM\0'), length, bytes, Buffer.alloc(4)]));
    });
    let reply = '';
    socket.on('data', (chunk: Buffer) => {
      reply += chunk.toString('utf8');
      if (reply.length > 512) return unavailable();
      if (!reply.includes('\0')) return;
      stop();
      if (reply === 'stream: OK\0') resolve();
      else if (reply.endsWith(' FOUND\0'))
        reject(new ApiError(422, 'FILE_REJECTED', 'The scanner rejected this file.'));
      else unavailable();
    });
  });
}
