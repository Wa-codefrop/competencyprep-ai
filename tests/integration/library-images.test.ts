import { mkdtemp, chmod, rmdir, writeFile, unlink } from 'node:fs/promises';
import { createServer } from 'node:net';
import { expect, it } from 'vitest';
import { imageInspector } from '../../apps/api/src/library/images.js';
import { imageSamples } from '../fixtures/library-images.js';

it('checks the private image inspection endpoint, framing and complete verdict', async () => {
  const parent = await mkdtemp('/tmp/inspect-image-');
  const path = parent + '/worker.sock';
  const inspect = imageInspector(path);
  const sample = imageSamples[0];
  const invoke = () => inspect(sample.mimeType, sample.buffer);
  const fail = { status: 503 };
  await expect(invoke()).rejects.toMatchObject(fail);
  await writeFile(path, 'synthetic');
  await expect(invoke()).rejects.toMatchObject(fail);
  await unlink(path);
  let reply = 'OK';
  const seen: Buffer[] = [];
  const server = createServer((socket) => {
    socket.on('error', () => socket.destroy());
    let data = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      data = Buffer.concat([data, chunk]);
      if (data.length >= sample.buffer.length + 5) {
        seen.push(data);
        socket.end(reply);
      }
    });
  });
  await new Promise<void>((resolve, reject) => server.once('error', reject).listen(path, resolve));
  try {
    await chmod(path, 0o660);
    await expect(invoke()).rejects.toMatchObject(fail);
    await chmod(path, 0o600);
    await chmod(parent, 0o750);
    await expect(invoke()).rejects.toMatchObject(fail);
    await chmod(parent, 0o700);
    await expect(
      imageInspector(parent + '/./worker.sock')(sample.mimeType, sample.buffer),
    ).rejects.toMatchObject(fail);
    expect(seen).toHaveLength(0);
    await expect(invoke()).resolves.toBeUndefined();
    const frame = seen[0]!;
    expect(frame[0]).toBe(1);
    expect(frame.readUInt32BE(1)).toBe(sample.buffer.length);
    expect(frame.subarray(5)).toEqual(sample.buffer);
    reply = 'REJECT';
    await expect(invoke()).rejects.toMatchObject({ status: 422 });
    for (reply of ['', 'ERROR', 'OKmore', 'x'.repeat(30)])
      await expect(invoke()).rejects.toMatchObject(fail);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rmdir(parent);
  }
});
