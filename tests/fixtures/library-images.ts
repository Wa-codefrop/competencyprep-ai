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
