import { crc32, deflateSync } from 'node:zlib';
// Three opaque 3x2 test swatches with no source files or personal metadata.
export const imageSamples = [
  {
    code: 1,
    name: 'Lesson.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAFUlEQVR42mPkNs9nYGBgYGBgYoABAAxKALXKxuh6AAAAAElFTkSuQmCC',
      'base64',
    ),
  },
  {
    code: 2,
    name: 'Lesson.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from(
      '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAMDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAABf/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJeAfDv/2Q==',
      'base64',
    ),
  },
  {
    code: 3,
    name: 'Lesson.webp',
    mimeType: 'image/webp',
    buffer: Buffer.from(
      'UklGRjYAAABXRUJQVlA4ICoAAACQAQCdASoDAAIAAUAmJaACdLoAA5gA/vlPP/8bx4FeS7K//2Ka+LZfAAA=',
      'base64',
    ),
  },
] as const;

// A deterministic 192 by 144 RGB gradient. Stored DEFLATE blocks make the
// valid PNG cross two upload boundaries without adding metadata or padding.
function gradient() {
  const chunk = (type: string, data: Buffer) => {
    const fields = Buffer.alloc(8);
    const body = Buffer.concat([Buffer.from(type), data]);
    fields.writeUInt32BE(data.length);
    fields.writeUInt32BE(crc32(body), 4);
    return Buffer.concat([fields.subarray(0, 4), body, fields.subarray(4)]);
  };
  const width = 192,
    height = 144;
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  const stride = width * 3 + 1;
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const start = y * stride + 1 + x * 3;
      pixels[start] = x;
      pixels[start + 1] = y;
      pixels[start + 2] = 180;
    }
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels, { level: 0 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
export const largePng = {
  code: 1,
  name: 'Gradient.png',
  mimeType: 'image/png',
  buffer: gradient(),
} as const;
