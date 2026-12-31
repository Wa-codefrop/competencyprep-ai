import { transcript } from '../../apps/api/src/library/recognition.js';
import { byteRange } from '../../apps/api/src/library/media.js';
import { scheduleLibraryMaintenance } from '../../apps/api/src/library/maintenance.js';
import { parseLibraryCsv } from '../../packages/contracts/src/library-csv.js';
import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  libraryState,
  consume,
  view,
  libraryDefaults,
  validateFolder,
} from '../../apps/api/src/library/policy.js';
import {
  uploadIntentSchema,
  libraryEditSchema,
  libraryFileSchema,
  libraryFormat,
  isLibraryImage,
} from '../../packages/contracts/src/library.js';
import { digest } from '../../apps/api/src/library/inspection.js';
import { loadConfig } from '../../apps/api/src/config.js';
const newState = () =>
  libraryState.parse({ folders: [], rows: [], intents: [], edits: [], downloads: [] });
const file = {
  id: randomUUID(),
  name: 'Library.txt',
  subject: '',
  topic: '',
  folderId: null,
  roadmapId: null,
  bookmarked: true,
  description: '',
  tags: [],
  bytes: 20,
  mime: 'text/plain' as const,
  revision: 0,
  status: 'reserved' as const,
  createdAt: '2028-02-29T00:00:00Z',
  expiresAt: '2028-03-01T00:00:00Z',
};
const row = { file, leaseUntil: null, generation: null, objectId: null, sha256: digest('a') };
describe('library policy and stored state', () => {
  it('requires the declared type to match the file name in storage and at intake', () => {
    const details = {
      name: 'Lecture.CsV',
      mime: 'text/csv',
      bytes: 10,
      sha256: digest('test'),
      folderId: randomUUID().toUpperCase(),
      roadmapId: null,
      bookmarked: false,
      description: '',
      tags: ['lecture'],
      subject: '',
      topic: '',
    };
    expect(libraryFormat(details.name)).toBe('csv');
    expect(libraryFormat('file.PDF')).toBe('pdf');
    expect(uploadIntentSchema.safeParse({ ...details, name: 'file.pdf' }).success).toBe(false);
    expect(libraryFormat('other.bin')).toBeUndefined();
    expect(uploadIntentSchema.parse(details).folderId).toBe(details.folderId.toLowerCase());
    expect(uploadIntentSchema.safeParse({ ...details, name: 'Lecture.txt' }).success).toBe(false);
    expect(libraryFileSchema.parse(file)).toEqual(file);
    expect(libraryFileSchema.safeParse({ ...file, mime: 'text/csv' }).success).toBe(false);
  });
  it('fails closed on forged status, mismatched storage metadata, duplicate IDs and bad leases', () => {
    const s = newState();
    s.rows = [row];
    expect(libraryState.safeParse(s).success).toBe(true);
    expect(libraryState.safeParse({ ...s, rows: [row, row] }).success).toBe(false);
    for (const status of ['available', 'uploading', 'deleting', 'unknown'])
      expect(
        libraryState.safeParse({ ...s, rows: [{ ...row, file: { ...file, status } }] }).success,
      ).toBe(false);
    expect(
      libraryState.safeParse({ ...s, rows: [{ ...row, objectId: randomUUID() }] }).success,
    ).toBe(false);
    expect(
      libraryState.safeParse({ ...s, rows: [{ ...row, file: { ...file, expiresAt: null } }] })
        .success,
    ).toBe(false);
    expect(
      libraryState.safeParse({
        ...s,
        rows: [
          {
            ...row,
            file: { ...file, status: 'available', expiresAt: null },
            objectId: randomUUID(),
            generation: '8',
          },
        ],
      }).success,
    ).toBe(true);
  });
  it('rejects invalid folder chains, handles nested moves and protects sibling uniqueness', () => {
    const s = newState();
    const root = { name: 'Root', id: randomUUID(), parentId: null, revision: 0 };
    const child = { ...root, id: randomUUID(), parentId: root.id };
    s.folders.push(root, child);
    expect(() => validateFolder(s, { ...child, parentId: randomUUID() })).toThrow();
    expect(() => validateFolder(s, { ...root, parentId: child.id })).toThrow();
    expect(() => validateFolder(s, { ...child, name: 'Lesson', parentId: null })).not.toThrow();
  });
  it('checks rolling hourly, daily and minute limits at exact boundaries', () => {
    const s = newState();
    const settings = { ...libraryDefaults, dailyLimit: 2, allowanceBytes: 25 };
    consume(s, 'intents', 0, settings);
    consume(s, 'intents', 1, settings);
    expect(() => consume(s, 'intents', 80000000, settings)).toThrow();
    consume(s, 'intents', 86400000, settings);
    for (let i = 0; i < 5; i++) consume(s, 'downloads', i, settings);
    expect(() => consume(s, 'downloads', 59999, settings)).toThrow();
    consume(s, 'downloads', 60000, settings);
    s.rows.push(row);
    expect(view(s, 86400000, settings)).toMatchObject({
      dailyRemaining: 0,
      quotaWarning: true,
      reservedBytes: 20,
      usedBytes: 0,
    });
  });
  it('rejects hidden paths, duplicate tags, forged size and incompatible operator limits', () => {
    const details = {
      name: 'Notes.txt',
      tags: ['notes', 'NOTES'],
      folderId: null,
      description: '',
      subject: '',
      topic: '',
      roadmapId: null,
      bookmarked: false,
      expectedRevision: 1,
    };
    expect(libraryEditSchema.safeParse(details).success).toBe(false);
    expect(libraryEditSchema.safeParse({ ...details, tags: [], bytes: 9 }).success).toBe(false);
    for (const name of [
      '../lecture.txt',
      '.secret.txt',
      'a/b.txt',
      'a\\b.txt',
      'a\u202etxt.txt',
      'q.exe.txt',
      'file.docm',
      'file.exe.pdf',
    ]) {
      expect(uploadIntentSchema.shape.name.safeParse(name).success).toBe(false);
    }
    expect(() => loadConfig({ LIBRARY_MAX_TEXT_BYTES: '262145' })).toThrow();
    expect(() => loadConfig({ LIBRARY_DAILY_UPLOADS: '0' })).toThrow();
    expect(() => loadConfig({ LIBRARY_DAILY_SCANS: '101' })).toThrow();
    expect(() => loadConfig({ LIBRARY_ALLOWANCE_BYTES: '-1' })).toThrow();
  });
});

describe('CSV intake and preview', () => {
  it('keeps exact text in escaped quotes, multiline cells, trailing empty cells and signed numbers', () => {
    expect(
      parseLibraryCsv('lesson,score,comment\r\n"Intro, ""A""",-7.5,"one\r\ntwo"\r\nExams,+8,\r\n'),
    ).toEqual([
      ['lesson', 'score', 'comment'],
      ['Intro, "A"', '-7.5', 'one\r\ntwo'],
      ['Exams', '+8', ''],
    ]);
    expect(parseLibraryCsv('a,b\n,2')).toEqual([
      ['a', 'b'],
      ['', '2'],
    ]);
  });
  it('rejects malformed or unbounded tables', () => {
    for (const value of [
      '',
      'only text',
      'a,b\na,b,c',
      'a,b"',
      '"a"b,c',
      '"a,b',
      'a,b\rc,d',
      'a,b\n\n',
      'x'.repeat(32769),
      'a,'.repeat(64) + 'b',
      'a,b\n'.repeat(1001),
      'a,' + 'b'.repeat(4097),
    ])
      expect(parseLibraryCsv(value)).toBeNull();
    expect(parseLibraryCsv('a,b\n'.repeat(1000))).toHaveLength(1000);
    expect(parseLibraryCsv('a,'.repeat(63) + 'b')![0]).toHaveLength(64);
  });
  it('rejects formula prefixes, quoted formulas and disguised or alternate delimiters', () => {
    for (const cell of [
      '=2+2',
      '+SUM(1)',
      '-SUM(1)',
      '@SUM(1)',
      '"=1"',
      '\t =1',
      '\ufeff＝1',
      '\u200b@1',
      'x;=1',
      '"x,=1"',
      '"x\n=1"',
      '"x\t-abc"',
    ])
      expect(parseLibraryCsv('test,' + cell)).toBeNull();
  });
  it('parses an explicit operator allowlist and rejects unknown, duplicate or empty entries', () => {
    expect(loadConfig({}).LIBRARY_TEXT_FORMATS).toEqual(['txt', 'csv']);
    expect(loadConfig({ LIBRARY_TEXT_FORMATS: ' CSV ' }).LIBRARY_TEXT_FORMATS).toEqual(['csv']);
    for (const value of ['', 'txt,', 'txt,txt', 'exe', 'pdf,txt', 'csv,txt,exe'])
      expect(() => loadConfig({ LIBRARY_TEXT_FORMATS: value })).toThrow();
  });
});

it('runs cleanup on startup, skips overlapping ticks and continues after failures until stopped', async () => {
  vi.useFakeTimers();
  let resolve!: (value: { failed: number }) => void;
  const pending = new Promise<{ failed: number }>((done) => {
    resolve = done;
  });
  const sweep = vi
    .fn<() => Promise<{ failed: number }>>()
    .mockReturnValueOnce(pending)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({ failed: 0 });
  const warn = vi.fn();
  const stop = scheduleLibraryMaintenance(sweep, warn);
  try {
    await vi.advanceTimersByTimeAsync(60000);
    expect(sweep).toHaveBeenCalledTimes(1);
    resolve({ failed: 1 });
    await vi.advanceTimersByTimeAsync(120000);
    expect(warn).toHaveBeenCalledTimes(2);
    stop();
    await vi.advanceTimersByTimeAsync(60000);
    expect(sweep).toHaveBeenCalledTimes(3);
  } finally {
    stop();
    vi.useRealTimers();
  }
});

it('allows only explicit local image formats with a configured inspector and matching names', () => {
  const socket = '/tmp/synthetic/inspect.sock';
  expect(libraryFormat('Lesson.JPG')).toBe('jpeg');
  expect(libraryFormat('Lesson.JPEG')).toBe('jpeg');
  expect(libraryFormat('Lesson.svg')).toBeUndefined();
  expect(isLibraryImage('image/png')).toBe(true);
  expect(isLibraryImage('text/plain')).toBe(false);
  const options = { LIBRARY_IMAGE_FORMATS: ' PNG,webp ', LIBRARY_IMAGE_SOCKET: socket };
  expect(loadConfig(options).LIBRARY_MAX_IMAGE_BYTES).toBe(32768);
  expect(
    loadConfig({ ...options, LIBRARY_MAX_IMAGE_BYTES: '262144' }).LIBRARY_MAX_IMAGE_BYTES,
  ).toBe(262144);
  expect(loadConfig(options).LIBRARY_IMAGE_FORMATS).toEqual(['png', 'webp']);
  for (const item of [
    { LIBRARY_IMAGE_SOCKET: socket },
    { LIBRARY_IMAGE_FORMATS: 'jpeg' },
    { ...options, LIBRARY_IMAGE_FORMATS: 'png,png' },
    { ...options, LIBRARY_IMAGE_FORMATS: 'svg' },
    { ...options, LIBRARY_MAX_IMAGE_BYTES: '262145' },
    { ...options, LIBRARY_IMAGE_SOCKET: 'http://localhost' },
    { ...options, APP_ENV: 'production' },
  ])
    expect(() => loadConfig(item)).toThrow();
});

it('requires a private local socket and explicit document allowlist and enforces the hard ceiling', () => {
  const settings = {
    LIBRARY_DOCUMENT_FORMATS: 'PDF, docx,pptx,xlsx',
    LIBRARY_DOCUMENT_SOCKET: '/tmp/synthetic/inspect.sock',
  };
  expect(loadConfig(settings).LIBRARY_DOCUMENT_FORMATS).toEqual(['pdf', 'docx', 'pptx', 'xlsx']);
  expect(loadConfig({}).LIBRARY_DOCUMENT_FORMATS).toBeUndefined();
  for (const options of [
    { LIBRARY_DOCUMENT_FORMATS: 'pdf' },
    { LIBRARY_DOCUMENT_SOCKET: settings.LIBRARY_DOCUMENT_SOCKET },
    { ...settings, LIBRARY_DOCUMENT_FORMATS: 'docm' },
    { ...settings, LIBRARY_DOCUMENT_FORMATS: 'PDF,pdf' },
    { ...settings, LIBRARY_MAX_DOCUMENT_BYTES: '262145' },
    { ...settings, LIBRARY_DOCUMENT_SOCKET: 'https://example.invalid/' },
    { ...settings, APP_ENV: 'production' },
  ])
    expect(() => loadConfig(options)).toThrow();
});

it('keeps audio opt-in, local and size-limited', () => {
  const socket = '/tmp/synthetic/inspect.sock';
  const settings = { LIBRARY_AUDIO_SOCKET: socket, LIBRARY_AUDIO_FORMATS: ' WAV,mp3 ' };
  expect(loadConfig({}).LIBRARY_AUDIO_FORMATS).toBeUndefined();
  expect(loadConfig(settings).LIBRARY_AUDIO_FORMATS).toEqual(['wav', 'mp3']);
  expect(loadConfig(settings).LIBRARY_MAX_AUDIO_BYTES).toBe(262144);
  for (const input of [
    { LIBRARY_AUDIO_SOCKET: socket },
    { LIBRARY_AUDIO_FORMATS: 'wav' },
    { ...settings, LIBRARY_AUDIO_FORMATS: 'wav,WAV' },
    { ...settings, LIBRARY_AUDIO_FORMATS: 'wav,aac' },
    { ...settings, LIBRARY_AUDIO_SOCKET: 'http://localhost' },
    { ...settings, LIBRARY_MAX_AUDIO_BYTES: '262145' },
    { ...settings, LIBRARY_MAX_AUDIO_BYTES: '0' },
    { ...settings, APP_ENV: 'production' },
  ])
    expect(() => loadConfig(input)).toThrow();
});

describe('private media profiles and byte ranges', () => {
  it('enables only selected formats with the matching private worker and local project', () => {
    const settings = {
      LIBRARY_VIDEO_SOCKET: '/tmp/test/inspect.sock',
      LIBRARY_VIDEO_FORMATS: 'mp4, WEBM',
    };
    expect(loadConfig(settings).LIBRARY_VIDEO_FORMATS).toEqual(['mp4', 'webm']);
    expect(
      loadConfig({ ...settings, LIBRARY_MAX_VIDEO_BYTES: '2097152' }).LIBRARY_MAX_VIDEO_BYTES,
    ).toBe(2097152);
    expect(
      loadConfig({
        LIBRARY_AUDIO_FORMATS: 'm4a',
        LIBRARY_AUDIO_SOCKET: settings.LIBRARY_VIDEO_SOCKET,
      }).LIBRARY_AUDIO_FORMATS,
    ).toEqual(['m4a']);
    for (const input of [
      { LIBRARY_VIDEO_FORMATS: 'mp4' },
      { LIBRARY_VIDEO_SOCKET: settings.LIBRARY_VIDEO_SOCKET },
      { ...settings, APP_ENV: 'production' },
      { ...settings, LIBRARY_VIDEO_FORMATS: 'avi' },
      { ...settings, LIBRARY_VIDEO_FORMATS: 'WEBM,webm' },
      { ...settings, LIBRARY_MAX_VIDEO_BYTES: '2097153' },
      { ...settings, LIBRARY_MAX_VIDEO_BYTES: '0' },
    ])
      expect(() => loadConfig(input)).toThrow();
  });
  it('only accepts single bounded ranges including suffix and last page', () => {
    expect(byteRange('bytes=0-15', 200)).toEqual({ start: 0, end: 15 });
    expect(byteRange('bytes=-9', 200)).toEqual({ start: 191, end: 199 });
    expect(byteRange('bytes=191-', 200)).toEqual({ start: 191, end: 199 });
    expect(byteRange('bytes=190-500', 200)).toEqual({ start: 190, end: 199 });
    for (const bad of [
      undefined,
      'bytes=-',
      'bytes=-0',
      'invalid=1-8',
      'bytes=5-3',
      'bytes=500000-',
      'bytes=0-262144',
      'bytes=0-1,2-3',
      'bytes=3-a',
    ])
      expect(() => byteRange(bad, 500000)).toThrow();
  });
  it('counts private playback requests independently and recovers after one minute', () => {
    const s = newState();
    for (let i = 0; i < 40; i++) consume(s, 'mediaReads', 0, libraryDefaults);
    expect(() => consume(s, 'mediaReads', 1000, libraryDefaults)).toThrow();
    consume(s, 'downloads', 1000, libraryDefaults);
    consume(s, 'mediaReads', 60000, libraryDefaults);
    expect(s.mediaReads).toEqual([60000]);
  });
});

it('requires local, explicitly enabled worker formats for recognition', () => {
  const socket = '/tmp/test/inspect.sock';
  expect(loadConfig({}).LIBRARY_OCR_ENABLED).toBeUndefined();
  expect(() => loadConfig({ LIBRARY_OCR_ENABLED: 'true' })).toThrow();
  expect(() => loadConfig({ LIBRARY_TRANSCRIPTION_ENABLED: 'true' })).toThrow();
  expect(() => loadConfig({ LIBRARY_TRANSCRIPTION_ENABLED: 'yes' })).toThrow();
  expect(
    loadConfig({
      LIBRARY_OCR_ENABLED: 'true',
      LIBRARY_DOCUMENT_FORMATS: 'pdf',
      LIBRARY_DOCUMENT_SOCKET: socket,
    }).LIBRARY_OCR_ENABLED,
  ).toBe('true');
  expect(
    loadConfig({
      LIBRARY_TRANSCRIPTION_ENABLED: 'true',
      LIBRARY_VIDEO_FORMATS: 'mp4',
      LIBRARY_VIDEO_SOCKET: socket,
    }).LIBRARY_TRANSCRIPTION_ENABLED,
  ).toBe('true');
});
it('denies fabricated, ambiguous, overlapping or unsupported time anchors', () => {
  const row = { text: 'Valid speech', startMs: 250, endMs: 1720 };
  const encode = (data: unknown) => Buffer.from('TEXT\0' + JSON.stringify(data));
  const data = transcript(encode([row]));
  expect(data.lines).toEqual([{ text: row.text, source: '00:00.250–00:01.720' }]);
  expect(transcript(encode([{ ...row, startMs: 200 }])).previewDigest).not.toBe(data.previewDigest);
  for (const bad of [
    [],
    [row, row],
    [{ ...row, startMs: -1 }],
    [{ ...row, endMs: 15001 }],
    [{ ...row, endMs: 250 }],
    [{ ...row, source: 'Page 1' }],
    [{ ...row, text: ' ' }],
    [{ ...row, text: 'first\nsecond' }],
  ])
    expect(() => transcript(encode(bad))).toThrow();
  for (const raw of ['ERROR', 'REJECT', 'TEXT\0{'])
    expect(() => transcript(Buffer.from(raw))).toThrow();
});
