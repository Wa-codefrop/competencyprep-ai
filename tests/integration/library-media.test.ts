import { chmod, mkdtemp, rmdir } from 'node:fs/promises';
import { createServer } from 'node:net';
import { expect, it } from 'vitest';
import { audioInspector } from '../../apps/api/src/library/audio.js';
import { videoInspector } from '../../apps/api/src/library/video.js';

it('accepts only complete private worker verdicts and distinguishes invalid media from unavailable inspection', async () => {
  const parent = await mkdtemp('/tmp/media-');
  const path = parent + '/worker.sock';
  const payload = Buffer.alloc(16);
  const audio = audioInspector(path),
    video = videoInspector(path);
  const calls = [
    () => audio('audio/mp4', payload),
    () => video('video/mp4', payload),
    () => video('video/webm', payload),
  ];
  const codes: number[] = [];
  let reply = 'OK';
  const server = createServer((socket) => {
    socket.on('error', () => socket.destroy());
    const parts: Buffer[] = [];
    socket.on('data', (chunk) => {
      parts.push(chunk);
      const data = Buffer.concat(parts);
      if (data.length >= 21) {
        codes.push(data[0]!);
        socket.end(reply);
      }
    });
  });
  await new Promise<void>((resolve, reject) => server.once('error', reject).listen(path, resolve));
  try {
    await chmod(path, 0o600);
    for (const [verdict, status] of [
      ['OK', 200],
      ['REJECT', 422],
      ['ERROR', 503],
      ['OKmore', 503],
      ['', 503],
    ] as const) {
      reply = verdict;
      for (const call of calls) {
        if (status === 200) await expect(call()).resolves.toBeUndefined();
        else await expect(call()).rejects.toMatchObject({ status });
      }
      expect(codes.splice(0)).toEqual([10, 11, 12]);
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rmdir(parent);
  }
});
