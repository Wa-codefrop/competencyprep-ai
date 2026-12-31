import { scannedPage } from './library-recognition.js';
import { mediaSamples } from './library-media.js';
import { audioSamples } from './library-audio.js';
import { documentSamples } from './library-documents.js';
import { imageSamples, largePng } from './library-images.js';
import { mkdirSync, chmodSync, rmdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { createServer } from 'node:net';

// Exercise the actual socket protocol in CI. Only the fixed synthetic files can be accepted.
export function startLibraryScanner(path: string) {
  if (
    process.env.APP_ENV !== 'test' ||
    !/^\/tmp\/competencyprep-qa-[a-f0-9-]{36}\.sock$/.test(path)
  )
    throw new Error('A test-only socket is required.');
  const allowed = [
    'Queue example\nFirst-in first-out. <b>Plain text</b>',
    'Topic,Example\r\nQueues,"FIFO, first out"\r\n',
    'Private synthetic study note.\n'.repeat(2500),
    largePng.buffer,
    scannedPage.buffer,
    ...mediaSamples.map((a) => a.buffer),
    ...audioSamples.map((a) => a.buffer),
    ...documentSamples.map((d) => d.buffer),
    ...imageSamples.map((sample) => sample.buffer),
  ].map((sample) => {
    const bytes = typeof sample === 'string' ? Buffer.from(sample) : sample;
    const length = Buffer.alloc(4);
    length.writeUInt32BE(bytes.length);
    return Buffer.concat([Buffer.from('zINSTREAM\0'), length, bytes, Buffer.alloc(4)]);
  });
  return createServer((socket) => {
    let data = Buffer.alloc(0);
    socket.setTimeout(2000, () => socket.destroy());
    socket.on('error', () => socket.destroy());
    socket.on('data', (chunk) => {
      data = Buffer.concat([data, chunk]);
      if (data.length >= 14 && (data.length >= 18 + data.readUInt32BE(10) || data.length > 2097170))
        socket.end(
          allowed.some((expected) => expected.equals(data))
            ? 'stream: OK\0'
            : 'stream: Test fixture rejected FOUND\0',
        );
    });
  }).listen(path);
}

export function startImageFixture(path: string) {
  if (
    process.env.APP_ENV !== 'test' ||
    !/^\/tmp\/competencyprep-img-[a-f0-9-]{36}\/inspect\.sock$/.test(path)
  )
    throw new Error('Expected a test-only image socket.');
  const folder = dirname(path);
  mkdirSync(folder, { mode: 0o700 });
  const server = createServer((socket) => {
    let data = Buffer.alloc(0);
    socket.setTimeout(2000, () => socket.destroy());
    socket.on('error', () => socket.destroy());
    socket.on('data', (chunk) => {
      data = Buffer.concat([data, chunk]);
      if (data.length < 5) return;
      const length = data.readUInt32BE(1);
      if (data.length >= length + 5 || data.length > 2097157) {
        const bytes = data.subarray(5);
        if (
          data[0] === 13 &&
          length === bytes.length &&
          (scannedPage.buffer.equals(bytes) || documentSamples[0]!.buffer.equals(bytes))
        ) {
          socket.end('OK');
          return;
        }
        if (data[0] === 14 && length === bytes.length && scannedPage.buffer.equals(bytes)) {
          socket.end('TEXT\0' + JSON.stringify([{ text: 'Queue stores data in order' }]));
          return;
        }
        const doc = documentSamples.find(
          (file) =>
            file.code === data[0] &&
            file.buffer.length === length &&
            file.buffer.equals(data.subarray(5)),
        );
        if (doc) {
          socket.end('TEXT\0' + JSON.stringify(doc.units));
          return;
        }
        socket.end(
          [largePng, ...imageSamples, ...audioSamples, ...mediaSamples].some(
            (file) =>
              file.code === data[0] &&
              file.buffer.length === length &&
              file.buffer.equals(data.subarray(5)),
          )
            ? 'OK'
            : 'REJECT',
        );
      }
    });
  });
  server.on('close', () => rmdirSync(folder));
  server.listen(path, () => chmodSync(path, 0o600));
  return server;
}
