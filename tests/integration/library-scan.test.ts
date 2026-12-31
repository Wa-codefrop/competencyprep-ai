import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { afterAll, describe, expect, it } from 'vitest';
import { localTextScan } from '../../apps/api/src/library/inspection.js';

const servers: ReturnType<typeof createServer>[] = [];
afterAll(async () => {
  for (const s of servers) await new Promise<void>((resolve) => s.close(() => resolve()));
});
async function scan(reply: string) {
  const path = '/tmp/library-protocol-' + randomUUID() + '.sock';
  const server = createServer((socket) => {
    socket.on('error', () => socket.destroy());
    socket.once('data', () => socket.end(reply));
  });
  servers.push(server);
  await new Promise<void>((resolve, reject) => server.on('error', reject).listen(path, resolve));
  return localTextScan(Buffer.from('Synthetic lecture notes'), path);
}
describe('ClamAV local stream response validation', () => {
  it('accepts only a complete clean response', async () => {
    await expect(scan('stream: OK\0')).resolves.toBeUndefined();
    await expect(scan('stream: Synthetic flag FOUND\0')).rejects.toMatchObject({ status: 422 });
  });
  it.each(['', 'stream: OK', 'stream: ERROR\0', 'x'.repeat(513) + '\0', 'stream: OK\0extra'])(
    'fails closed on incomplete, oversized or invalid scanner replies',
    async (reply) => {
      await expect(scan(reply)).rejects.toMatchObject({ status: 503, code: 'SCAN_UNAVAILABLE' });
    },
  );
});
