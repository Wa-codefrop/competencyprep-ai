import { localRecognition } from '../../apps/api/src/library/recognition.js';
import { mkdtemp, chmod, rmdir } from 'node:fs/promises';
import { createServer } from 'node:net';
import { expect, it } from 'vitest';
import { documentExtractor } from '../../apps/api/src/library/documents.js';
import { documentSamples } from '../fixtures/library-documents.js';

it('checks format codes and bounds every document worker response before deriving source locations', async () => {
  const dir = await mkdtemp('/tmp/extract-document-'),
    path = dir + '/worker.sock';
  const extract = documentExtractor(path);
  let response = Buffer.from('REJECT');
  let received = Buffer.alloc(0);
  const server = createServer((socket) => {
    socket.on('error', () => socket.destroy());
    let frame = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      frame = Buffer.concat([frame, chunk]);
      if (frame.length >= 5 && frame.length === frame.readUInt32BE(1) + 5) {
        received = frame;
        socket.write(response.subarray(0, 3));
        socket.end(response.subarray(3));
      }
    });
  });
  await new Promise<void>((resolve, reject) => server.once('error', reject).listen(path, resolve));
  try {
    await chmod(path, 0o600);
    const envelope = (data: unknown) => Buffer.from('TEXT\0' + JSON.stringify(data));
    const recognizer = localRecognition({ pdf: path, audio: path, video: path });
    const pdf = documentSamples[0]!;
    await expect(recognizer.checkPdf(pdf.buffer)).rejects.toMatchObject({ status: 422 });
    await expect(recognizer.recognize('application/pdf', pdf.buffer)).rejects.toMatchObject({
      status: 422,
    });
    response = Buffer.from('OK');
    await recognizer.checkPdf(pdf.buffer);
    expect(received[0]).toBe(13);
    response = envelope([{ text: 'Scanned data' }]);
    expect((await recognizer.recognize('application/pdf', pdf.buffer)).lines[0]?.source).toBe(
      'Page 1',
    );
    expect(received[0]).toBe(14);
    response = envelope([{ text: 'Speech', startMs: 500, endMs: 1300 }]);
    for (const [i, mime] of (
      ['audio/wav', 'audio/mpeg', 'audio/mp4', 'video/mp4', 'video/webm'] as const
    ).entries()) {
      const preview = await recognizer.recognize(mime, Buffer.from('synthetic socket input'));
      expect(received[0]).toBe(15 + i);
      expect(preview.lines[0]?.source).toBe('00:00.500–00:01.300');
    }
    await expect(recognizer.recognize('text/plain', pdf.buffer)).rejects.toMatchObject({
      status: 503,
    });
    for (const file of documentSamples) {
      response = envelope(file.units);
      const preview = await extract(file.mimeType, file.buffer);
      expect(received[0]).toBe(file.code);
      expect(received.subarray(5).equals(file.buffer)).toBe(true);
      expect(preview.lines.at(-1)?.source).toBe(file.anchor);
      expect(preview.previewDigest).toMatch(/^[a-f0-9]{64}$/);
      await expect(extract(file.mimeType, Buffer.from('wrong type'))).rejects.toMatchObject({
        status: 422,
      });
    }
    const invoke = async (i = 0) =>
      extract(documentSamples[i]!.mimeType, documentSamples[i]!.buffer);
    response = Buffer.from('REJECT');
    await expect(invoke()).rejects.toMatchObject({ status: 422 });
    for (const data of [
      Buffer.alloc(0),
      Buffer.from('ERROR'),
      Buffer.from('TEXT\0{'),
      Buffer.alloc(65537),
      Buffer.from([84, 69, 88, 84, 0, 255]),
      envelope([{ text: '\u0000' }]),
      envelope([{ text: '  ' }]),
      envelope([{ text: 'a', cell: 'B7' }]),
      envelope([{ text: 'a', line: 40 }]),
      envelope([{ text: 'x'.repeat(8193) }]),
      envelope(Array.from({ length: 31 }, () => ({ text: 'A' }))),
      envelope([{ text: 'q\n'.repeat(2049) }]),
    ]) {
      response = data;
      await expect(invoke()).rejects.toMatchObject({ status: 503 });
    }
    for (const data of [
      [{ text: 'item' }],
      [{ text: 'a\nb', cell: 'C4' }],
      [{ text: 'item', cell: 'A0' }],
      [
        { cell: 'B7', text: '1' },
        { cell: 'A1', text: '2' },
      ],
    ]) {
      response = envelope(data);
      await expect(invoke(3)).rejects.toMatchObject({ status: 503 });
    }
    response = envelope([{ text: 'first\nsecond' }, { text: '' }, { text: 'fourth' }]);
    expect((await invoke()).lines.map((line) => line.source)).toEqual([
      'Page 1',
      'Page 1',
      'Page 2',
      'Page 3',
    ]);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rmdir(dir);
  }
  await expect(
    extract(documentSamples[0]!.mimeType, documentSamples[0]!.buffer),
  ).rejects.toMatchObject({ status: 503 });
});
