import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { libraryTypes } from '@competencyprep/contracts';

// Fixed, locally generated silence and solid black video. Never real recordings.
const samples = JSON.parse(
  readFileSync(new URL('./quiet-media.json', import.meta.url), 'utf8'),
) as Record<string, string>;
export const mediaSamples = (['m4a', 'mp4', 'webm'] as const).map((format, i) => {
  let buffer = inflateSync(Buffer.from(samples[format]!, 'base64'));
  if (format === 'webm') {
    // Add an EBML Void element and adjust the finite segment size. This
    // exercises multipart and range boundaries without storing a large asset.
    const padding = Buffer.alloc(262148);
    padding.writeUInt32BE(0xec240000);
    buffer = Buffer.concat([buffer, padding]);
    buffer.writeUInt32BE(buffer.length - 40, 36);
  }
  return { code: 10 + i, name: 'Lecture.' + format, mimeType: libraryTypes[format], buffer };
});
