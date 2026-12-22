import { createServer } from 'node:net';

// Exercise the actual socket protocol in CI. Only the two fixed sample documents can be accepted.
export function startLibraryScanner(path: string) {
  if (
    process.env.APP_ENV !== 'test' ||
    !/^\/tmp\/competencyprep-qa-[a-f0-9-]{36}\.sock$/.test(path)
  )
    throw new Error('A test-only socket is required.');
  const allowed = [
    'Queue example\nFirst-in first-out. <b>Plain text</b>',
    'Topic,Example\r\nQueues,"FIFO, first out"\r\n',
  ].map((sample) => {
    const bytes = Buffer.from(sample);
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
      if (data.length >= 14 && (data.length >= 18 + data.readUInt32BE(10) || data.length > 256))
        socket.end(
          allowed.some((expected) => expected.equals(data))
            ? 'stream: OK\0'
            : 'stream: Test fixture rejected FOUND\0',
        );
    });
  }).listen(path);
}
