import {
  libraryFormat,
  libraryPartBytes,
  libraryTypes,
  type LibraryFormat,
} from '@competencyprep/contracts';
import type { localRecognition } from '../../apps/api/src/library/recognition.js';
import type { videoInspector } from '../../apps/api/src/library/video.js';
import { mediaSamples } from '../fixtures/library-media.js';
import { audioSamples } from '../fixtures/library-audio.js';
import type { audioInspector } from '../../apps/api/src/library/audio.js';
import { documentSamples } from '../fixtures/library-documents.js';
import type { documentExtractor } from '../../apps/api/src/library/documents.js';
import { libraryInventory } from '../../apps/api/src/library/inventory.js';
import { imageSamples, largePng } from '../fixtures/library-images.js';
import type { imageInspector } from '../../apps/api/src/library/images.js';
import { libraryMaintenance } from '../../apps/api/src/library/maintenance.js';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails } from '@firebase/rules-unit-testing';
import { getMetadata, deleteObject, ref } from 'firebase/storage';
import { getDoc, doc } from 'firebase/firestore';
import { emulatorAddress } from '../fixtures/emulators.js';
import { afterAll, describe, expect, it } from 'vitest';
import { studyReminderRepository } from '../../apps/api/src/reminders/repository.js';
import { randomUUID } from 'node:crypto';
import { getApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import request from 'supertest';
import pino from 'pino';
import { loadConfig } from '../../apps/api/src/config.js';
import { firebaseServices } from '../../apps/api/src/firebase.js';
import { createApp } from '../../apps/api/src/app.js';
import { ApiError } from '../../apps/api/src/domain.js';
import { libraryRepository } from '../../apps/api/src/library/repository.js';
import { libraryService } from '../../apps/api/src/library/service.js';
import { privateObjects } from '../../apps/api/src/library/objects.js';
import { libraryDefaults } from '../../apps/api/src/library/policy.js';
import { digest, localTextScan } from '../../apps/api/src/library/inspection.js';
import type { UploadIntent } from '@competencyprep/contracts';

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_STORAGE_EMULATOR_HOST)
  throw new Error('Isolated emulators required.');
const config = loadConfig({ ...process.env, APP_ENV: 'test' }),
  services = firebaseServices(config),
  app = getApp(config.FIREBASE_PROJECT_ID),
  db = getFirestore(app),
  bucket = getStorage(app).bucket(config.FIREBASE_PROJECT_ID + '.appspot.com');
const users: string[] = [];
const sample = Buffer.from('A private course note about queues.\n');
const metadata = {
  name: 'Study notes.txt',
  description: '',
  subject: '',
  topic: '',
  roadmapId: null,
  folderId: null,
  tags: [],
  bookmarked: false,
};
const intent = (bytes: Buffer = sample): UploadIntent => ({
  ...metadata,
  mime: 'text/plain',
  bytes: bytes.length,
  sha256: digest(bytes),
});
const content = (bytes: Buffer = sample) => ({ base64: bytes.toString('base64') });
function fixture(
  options: {
    formats?: LibraryFormat[];
    allowanceBytes?: number;
    scan?: (bytes: Buffer) => Promise<void>;
    verified?: boolean;
    withoutAI?: boolean;
    imageCheck?: ReturnType<typeof imageInspector>;
    maxImageBytes?: number;
    audioCheck?: ReturnType<typeof audioInspector>;
    maxAudioBytes?: number;
    videoCheck?: ReturnType<typeof videoInspector>;
    maxVideoBytes?: number;
    recognition?: ReturnType<typeof localRecognition>;
    documents?: ReturnType<typeof documentExtractor>;
    maxDocumentBytes?: number;
  } = {},
) {
  const uid = randomUUID();
  users.push(uid);
  const doc = db.collection('users').doc(uid);
  const clock = { at: new Date('2028-04-01T12:00:00Z') };
  const repo = libraryRepository(db, () => clock.at);
  const objects = privateObjects(bucket);
  const s = libraryService(
    repo,
    objects,
    options.scan ?? (async () => {}),
    {
      ...libraryDefaults,
      allowanceBytes: options.allowanceBytes ?? libraryDefaults.allowanceBytes,
      maxDocumentBytes: options.maxDocumentBytes ?? libraryDefaults.maxDocumentBytes,
      maxAudioBytes: options.maxAudioBytes ?? libraryDefaults.maxAudioBytes,
      maxVideoBytes: options.maxVideoBytes ?? libraryDefaults.maxVideoBytes,
      formats:
        options.formats ??
        (options.videoCheck
          ? ['txt', 'mp4', 'webm', 'm4a']
          : options.audioCheck
            ? ['txt', 'wav', 'mp3', 'm4a']
            : options.documents
              ? ['pdf', 'docx', 'pptx', 'xlsx', 'txt']
              : options.imageCheck
                ? ['txt', 'csv', 'png', 'jpeg', 'webp']
                : libraryDefaults.formats),
      maxImageBytes: options.maxImageBytes ?? libraryDefaults.maxImageBytes,
    },
    options.imageCheck,
    options.documents,
    options.audioCheck,
    options.videoCheck,
    options.recognition,
  );
  const client = request(
    createApp({
      ...services,
      config,
      library: s,
      libraryJobs: options.withoutAI ? undefined : services.libraryJobs,
      identities: {
        ...services.identities,
        verify: async () => ({
          uid,
          email: null,
          emailVerified: options.verified ?? true,
          displayName: 'Test',
          authTime: 1,
          capabilities: [],
        }),
      },
      logger: pino({ level: 'silent' }),
    }),
  );
  function call(
    method: 'post' | 'get' | 'patch' | 'delete',
    path: string,
    body?: object,
    key: string = randomUUID(),
  ) {
    const http = client[method]('/api/v1' + path);
    const r = http.auth('synthetic', { type: 'bearer' }).set('Idempotency-Key', key);
    return body ? r.send(body) : r;
  }
  return { uid, doc, clock, s, client, call, repo, objects };
}
afterAll(async () => {
  for (const uid of users) {
    await db.recursiveDelete(db.collection('users').doc(uid));
    await bucket.deleteFiles({ prefix: 'users/' + uid + '/' });
  }
});
describe('private text library', () => {
  it('omits assistance routes when AI jobs are unavailable', async () => {
    const f = fixture({ withoutAI: true });
    await f.call('get', '/files').expect(200);
    await f.call('post', '/files/' + randomUUID() + '/questions', {}).expect(404);
  });
  it('binds verified upload to the owner and immutable bytes, checks real Storage and erases originals', async () => {
    const owner = fixture(),
      other = fixture(),
      unverified = fixture({ verified: false });
    const id = randomUUID(),
      path = '/files/' + id,
      upload = '/files/upload-intents';
    await owner.client.get('/api/v1/files').expect(401);
    await owner.call('get', '/files?uid=untrusted').expect(400);
    await owner.call('post', upload, intent(), 'invalid-key').expect(400);
    await owner.call('delete', '/files/not-a-uuid').expect(400);
    await owner.call('post', path + '/download', { uid: other.uid }).expect(400);
    await unverified.call('post', upload, intent()).expect(403);
    await unverified.call('post', path + '/complete', content()).expect(403);
    await owner.call('post', upload, { ...intent(), uid: other.uid }).expect(400);
    await owner.call('post', upload, { ...intent(), name: 'payload.exe.txt' }).expect(400);
    await owner.call('post', upload, { ...intent(), mime: 'application/pdf' }).expect(400);
    await owner.call('post', upload, { ...intent(), bytes: 262145 }).expect(400);
    await owner.call('post', upload, intent(), id).expect(200);
    await owner.call('post', upload, intent(), id).expect(200);
    await owner.call('post', upload, { ...intent(), name: 'Alternate.txt' }, id).expect(409);
    await owner.call('post', path + '/download', {}).expect(409);
    await other.call('post', path + '/complete', content()).expect(404);
    await owner.call('post', path + '/complete', content(Buffer.from('wrong'))).expect(409);
    const uploaded = (await owner.call('post', path + '/complete', content()).expect(200)).body
      .data;
    expect(uploaded.status).toBe('available');
    expect((await owner.call('post', path + '/complete', content()).expect(200)).body.data).toEqual(
      uploaded,
    );
    expect((await owner.call('get', '/files')).body.data).toMatchObject({
      usedBytes: sample.length,
      reservedBytes: 0,
    });
    const state = await owner.doc.collection('private').doc('library').get();
    expect(JSON.stringify(state.data())).not.toContain(sample.toString().trim());
    expect((await other.call('get', '/files')).body.data.files).toEqual([]);
    await other.call('post', path + '/download', {}).expect(404);
    await other.call('patch', path, { ...metadata, expectedRevision: 1 }).expect(404);
    await other.call('delete', path).expect(200);
    const [stored] = await bucket.getFiles({ prefix: 'users/' + owner.uid + '/' });
    expect(stored).toHaveLength(1);
    expect(stored[0]!.name).not.toContain(metadata.name);
    expect((await owner.call('post', path + '/download', {})).body.data).toEqual({
      name: metadata.name,
      ...content(),
    });
    await owner.call('patch', path, { ...metadata, expectedRevision: 0 }).expect(409);
    await owner
      .call('patch', path, { ...metadata, expectedRevision: 1, roadmapId: randomUUID() })
      .expect(404);
    await owner
      .call('patch', path, {
        ...metadata,
        name: 'Updated.txt',
        tags: ['practice'],
        bookmarked: true,
        expectedRevision: 1,
      })
      .expect(200);
    expect((await owner.call('get', '/files')).body.data.files[0].bookmarked).toBe(true);
    await owner.call('delete', path).expect(200);
    await owner.call('delete', path).expect(200);
    await owner.call('post', path + '/download', {}).expect(404);
    await owner.call('post', upload, intent(), id).expect(409);
    expect((await bucket.getFiles({ prefix: 'users/' + owner.uid + '/' }))[0]).toHaveLength(0);
  });
  it('holds quota against competing transfers, warns at 80%, releases expired reservations and enforces rolling rates', async () => {
    const f = fixture({ allowanceBytes: sample.length + 1 });
    const pending = await Promise.allSettled(
      [randomUUID(), randomUUID()].map((id) => f.s.reserve(f.uid, id, intent())),
    );
    expect(pending.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const before = await f.s.list(f.uid);
    expect(before.quotaWarning).toBe(true);
    expect(before.reservedBytes).toBe(sample.length);
    f.clock.at = new Date(f.clock.at.getTime() + 86400001);
    expect((await f.s.list(f.uid)).files).toEqual([]);
    expect((await f.s.list(f.uid)).quotaWarning).toBe(false);
    for (let i = 0; i < 10; i++) {
      const id = randomUUID();
      await f.s.reserve(f.uid, id, intent());
      await f.s.remove(f.uid, id);
    }
    await expect(f.s.reserve(f.uid, randomUUID(), intent())).rejects.toMatchObject({ status: 429 });
  });
  it('enforces acyclic private folders, same-parent names and deletion of empty folders only', async () => {
    const f = fixture(),
      g = fixture(),
      id = randomUUID(),
      sub = randomUUID(),
      folder = '/library/folders';
    const top = { name: 'Algorithms', parentId: null },
      child = { name: 'Queues', parentId: id };
    await f.call('post', folder, top, id).expect(200);
    await f.call('post', folder, top, id).expect(200);
    await f.call('post', folder, top).expect(409);
    await g.call('post', folder, child).expect(404);
    await g.call('post', '/files/upload-intents', { ...intent(), folderId: id }).expect(404);
    await f.call('post', folder, child, sub).expect(200);
    await f
      .call('patch', folder + '/' + id, { ...top, parentId: sub, expectedRevision: 0 })
      .expect(409);
    await f.call('delete', folder + '/' + id).expect(409);
    await f
      .call('patch', folder + '/' + sub, { ...child, parentId: null, expectedRevision: 0 })
      .expect(200);
    await f.call('delete', folder + '/' + id).expect(200);
    await f.call('post', folder, top, id).expect(409);
    await f.call('post', '/files/upload-intents', { ...intent(), folderId: sub }).expect(200);
    await f.call('delete', folder + '/' + sub).expect(409);
  });
  it('rejects invalid UTF-8, binary signatures and active markup before scanning', async () => {
    let calls = 0;
    const f = fixture({
      scan: async () => {
        calls++;
      },
    });
    for (const bytes of [
      Buffer.from([255, 0]),
      Buffer.from('MZheader'),
      Buffer.from('%PDF-1.4'),
      Buffer.from('abc\0'),
      Buffer.from('<script>synthetic</script>'),
      Buffer.from('   '),
    ]) {
      const item = await f.s.reserve(f.uid, randomUUID(), intent(bytes));
      await expect(f.s.complete(f.uid, item.id, bytes.toString('base64'))).rejects.toMatchObject({
        status: 422,
      });
      await f.s.remove(f.uid, item.id);
    }
    expect(calls).toBe(0);
  });
  it('fails closed when scanning is unavailable and never publishes a rejected document', async () => {
    let online = false;
    const f = fixture({
      scan: async () => {
        if (!online) return localTextScan(sample, '/tmp/absent-library-' + randomUUID() + '.sock');
        throw new ApiError(422, 'FILE_REJECTED', 'Rejected');
      },
    });
    const file = await f.s.reserve(f.uid, randomUUID(), intent());
    await expect(f.s.complete(f.uid, file.id, content().base64)).rejects.toMatchObject({
      status: 503,
    });
    expect((await f.s.list(f.uid)).files[0]?.status).toBe('reserved');
    online = true;
    await expect(f.s.complete(f.uid, file.id, content().base64)).rejects.toMatchObject({
      status: 422,
    });
    expect((await f.s.list(f.uid)).files).toEqual([]);
  });
  it('handles an interrupted transfer and prevents a delayed upload from becoming available', async () => {
    const f = fixture();
    const reservation = await f.s.reserve(f.uid, randomUUID(), intent());
    const save = f.objects.put;
    f.objects.put = async () => {
      throw new Error('Storage interrupted');
    };
    await expect(f.s.complete(f.uid, reservation.id, content().base64)).rejects.toMatchObject({
      status: 503,
    });
    expect((await f.s.list(f.uid)).files[0]?.status).toBe('reserved');
    f.objects.put = async (...args) => {
      await expect(f.s.remove(f.uid, reservation.id)).rejects.toMatchObject({ status: 409 });
      await expect(f.s.complete(f.uid, reservation.id, content().base64)).rejects.toMatchObject({
        status: 409,
      });
      f.clock.at = new Date(f.clock.at.getTime() + 121000);
      return save(...args);
    };
    await expect(f.s.complete(f.uid, reservation.id, content().base64)).rejects.toMatchObject({
      status: 409,
    });
    expect((await f.s.list(f.uid)).files).toEqual([]);
    expect((await bucket.getFiles({ prefix: 'users/' + f.uid + '/' }))[0]).toHaveLength(0);
  });
  it('blocks changed object bytes, holds quota until removal and retries cleanup on access', async () => {
    const f = fixture(),
      id = randomUUID();
    await f.s.reserve(f.uid, id, intent());
    await f.s.complete(f.uid, id, content().base64);
    const [objects] = await bucket.getFiles({ prefix: 'users/' + f.uid + '/' });
    await objects[0]!.save('Changed bytes', { resumable: false });
    await expect(f.s.download(f.uid, id)).rejects.toMatchObject({ status: 503 });
    const remove = f.objects.remove;
    f.objects.remove = async () => {
      throw new Error('Unavailable');
    };
    await expect(f.s.remove(f.uid, id)).rejects.toMatchObject({ status: 503 });
    expect((await f.s.list(f.uid)).usedBytes).toBe(sample.length);
    await expect(f.s.download(f.uid, id)).rejects.toMatchObject({ status: 409 });
    f.objects.remove = remove;
    expect((await f.s.list(f.uid)).usedBytes).toBe(0);
  });
});

it('delivers an opted-in quota warning only for active reservations and conceals file details', async () => {
  const f = fixture(),
    other = fixture();
  const policy = { ...libraryDefaults, allowanceBytes: sample.length };
  const alerts = studyReminderRepository(
    db,
    () => f.clock.at,
    (tx, uid, at) => f.repo.quotaWarning(tx, uid, at, policy),
  );
  await f.s.reserve(f.uid, randomUUID(), intent());
  expect(await alerts.check(f.uid)).toEqual({ created: 0 });
  for (const uid of [f.uid, other.uid])
    await alerts.preferences(uid, { expectedRevision: 0, enabled: ['storage-quota'] });
  expect(await alerts.check(other.uid)).toEqual({ created: 0 });
  expect(await alerts.check(f.uid)).toEqual({ created: 1 });
  expect(JSON.stringify((await alerts.view(f.uid)).notices)).not.toContain(metadata.name);
  f.clock.at = new Date(f.clock.at.getTime() + 21 * 3600000);
  expect(await alerts.check(f.uid)).toEqual({ created: 0 });
  f.clock.at = new Date(f.clock.at.getTime() + 15 * 86400000);
  expect(await alerts.check(f.uid)).toEqual({ created: 0 });
});

it('rejects invalid persisted quotas and malformed or unexpected stored file metadata', async () => {
  const f = fixture();
  const ref = f.doc.collection('private').doc('library');
  await ref.set({ unexpected: true });
  await expect(f.s.list(f.uid)).rejects.toMatchObject({ status: 503 });
  await expect(f.repo.change(f.uid, () => null)).rejects.toMatchObject({ status: 503 });
  const g = fixture();
  await g.s.reserve(g.uid, randomUUID(), intent());
  const state = g.doc.collection('private').doc('library');
  const doc = (await state.get()).data()!;
  const row = doc.rows[0];
  row.file.status = 'available';
  await state.update({ rows: [row] });
  await expect(g.s.list(g.uid)).rejects.toMatchObject({ status: 503 });
});

it('applies tighter limits on both upload steps and refuses malformed retry data', async () => {
  const f = fixture(),
    id = randomUUID();
  const tight = libraryService(f.repo, f.objects, async () => {}, {
    ...libraryDefaults,
    maxFileBytes: 2,
  });
  await expect(tight.reserve(f.uid, id, intent())).rejects.toMatchObject({ status: 413 });
  const roadmapId = randomUUID();
  await f.doc.collection('roadmaps').doc(roadmapId).set({ fixture: true });
  await f.s.reserve(f.uid, id, { ...intent(), roadmapId });
  await expect(tight.complete(f.uid, id, content().base64)).rejects.toMatchObject({ status: 413 });
  await expect(tight.complete(f.uid, id, 'invalid')).rejects.toMatchObject({ status: 400 });
  await expect(f.s.edit(f.uid, id, metadata, 0)).rejects.toMatchObject({ status: 409 });
  await expect(
    f.s.updateFolder(f.uid, randomUUID(), { name: 'Folder', parentId: null }, 0),
  ).rejects.toMatchObject({ status: 404 });
  const folderId = randomUUID();
  await f.s.removeFolder(f.uid, folderId);
  await f.repo.change(f.uid, (s) => {
    s.folders = Array.from({ length: 50 }, (_, i) => ({
      id: randomUUID(),
      name: 'Topic ' + i,
      parentId: null,
      revision: 0,
    }));
  });
  await expect(
    f.s.createFolder(f.uid, folderId, { name: 'More', parentId: null }),
  ).rejects.toMatchObject({ status: 429 });
});
it('recovers uncertain Storage writes and blocks reads with a stale digest, size or type', async () => {
  const f = fixture(),
    id = randomUUID(),
    key = randomUUID();
  const generation = await f.objects.put(f.uid, id, key, sample, 'text/plain');
  for (const [size, hash] of [
    [sample.length - 1, digest(sample)],
    [sample.length, digest('wrong')],
  ] as const)
    await expect(
      f.objects.read(f.uid, id, key, generation, size, hash, 'text/plain'),
    ).rejects.toMatchObject({
      status: 503,
    });
  await f.objects.remove(f.uid, id, key);
  const remove = f.objects.remove;
  f.objects.put = async () => {
    throw new Error('Write unavailable');
  };
  f.objects.remove = async () => {
    throw new Error('Removal unavailable');
  };
  await f.s.reserve(f.uid, id, intent());
  await expect(f.s.complete(f.uid, id, content().base64)).rejects.toMatchObject({ status: 503 });
  expect((await f.s.list(f.uid)).files[0]?.status).toBe('deleting');
  f.objects.remove = remove;
  expect((await f.s.list(f.uid)).files).toHaveLength(0);
});

it('fails closed on corrupt storage reports and oversized metadata transactions', async () => {
  const f = fixture();
  await expect(
    f.repo.change(f.uid, (s) => {
      s.folders.push({ id: randomUUID(), revision: 0, name: 'A'.repeat(650001), parentId: null });
    }),
  ).rejects.toMatchObject({ status: 409 });
  expect((await f.s.list(f.uid)).folders).toEqual([]);
  await f.doc.collection('private').doc('library').set({ files: [] });
  await expect(
    db.runTransaction((tx) => f.repo.quotaWarning(tx, f.uid, f.clock.at, libraryDefaults)),
  ).rejects.toMatchObject({ status: 503 });
});

it('denies direct Storage and Firestore access even to an owner or an account with admin claims', async () => {
  const f = fixture(),
    id = randomUUID();
  await f.s.reserve(f.uid, id, intent());
  await f.s.complete(f.uid, id, content().base64);
  const [files] = await bucket.getFiles({ prefix: 'users/' + f.uid + '/' });
  expect(files).toHaveLength(1);
  const temporary = randomUUID(),
    big = Buffer.alloc(32769, 98);
  await f.s.reserve(f.uid, temporary, intent(big));
  await f.s.append(f.uid, temporary, {
    offset: 0,
    sha256: digest(big),
    ...content(big.subarray(0, 32768)),
  });
  const [parts] = await bucket.getFiles({ prefix: 'users/' + f.uid + '/quarantine/' });
  expect(parts).toHaveLength(1);
  const rules = await initializeTestEnvironment({
    projectId: config.FIREBASE_PROJECT_ID,
    firestore: {
      ...emulatorAddress(config.FIRESTORE_EMULATOR_HOST),
      rules: readFileSync('infra/firebase/firestore.rules', 'utf8'),
    },
    storage: {
      ...emulatorAddress(config.FIREBASE_STORAGE_EMULATOR_HOST),
      rules: readFileSync('infra/firebase/storage.rules', 'utf8'),
    },
  });
  try {
    for (const access of [
      rules.unauthenticatedContext(),
      rules.authenticatedContext(f.uid),
      rules.authenticatedContext(randomUUID(), { admin: true }),
    ]) {
      for (const saved of [files[0]!, parts[0]!]) {
        const object = ref(access.storage('gs://' + bucket.name), saved.name);
        await expect(getMetadata(object)).rejects.toMatchObject({ code: 'storage/unauthorized' });
        await expect(deleteObject(object)).rejects.toMatchObject({ code: 'storage/unauthorized' });
      }
      await assertFails(getDoc(doc(access.firestore(), 'users', f.uid, 'private', 'library')));
    }
    expect((await f.s.download(f.uid, id)).base64).toBe(content().base64);
  } finally {
    await f.s.remove(f.uid, temporary);
    await rules.cleanup();
  }
});

describe('private CSV documents', () => {
  const csv = Buffer.from('\uFEFFLesson,Topic\r\n1,"Queues, FIFO"\r\n');
  const input: UploadIntent = { ...intent(csv), name: 'Summary.CSV', mime: 'text/csv' };
  const upload = '/files/upload-intents';
  it('binds extension to MIME, checks object type, preserves bytes and denies format-changing renames', async () => {
    const f = fixture(),
      id = randomUUID(),
      path = '/files/' + id;
    expect((await f.call('get', '/files')).body.data.formats).toEqual(['txt', 'csv']);
    await f.call('post', upload, { ...input, mime: 'text/plain' }).expect(400);
    await f.call('post', upload, { ...input, name: 'Disguised.txt' }).expect(400);
    await f.call('post', upload, input, id).expect(200);
    await f.call('post', path + '/complete', content(csv)).expect(200);
    await f.call('patch', path, { ...metadata, expectedRevision: 1 }).expect(409);
    await f
      .call('patch', path, { ...metadata, name: 'Study.csv', expectedRevision: 1 })
      .expect(200);
    expect((await f.call('post', path + '/download', {})).body.data).toEqual({
      name: 'Study.csv',
      ...content(csv),
    });
    const [files] = await bucket.getFiles({ prefix: 'users/' + f.uid + '/' });
    const file = files[0]!;
    const [meta] = await file.getMetadata();
    expect(meta.contentType).toBe('text/csv');
    await file.setMetadata({ contentType: 'text/plain' });
    await f.call('post', path + '/download', {}).expect(503);
    await f.call('delete', path).expect(200);
  });
  it('enforces changed format policy for both steps without trapping existing files', async () => {
    const f = fixture(),
      id = randomUUID();
    const restricted = libraryService(f.repo, f.objects, async () => {}, {
      ...libraryDefaults,
      formats: ['txt'],
    });
    await f.s.reserve(f.uid, id, input);
    await expect(restricted.reserve(f.uid, randomUUID(), input)).rejects.toMatchObject({
      status: 415,
    });
    await expect(restricted.complete(f.uid, id, content(csv).base64)).rejects.toMatchObject({
      status: 415,
    });
    await f.s.complete(f.uid, id, content(csv).base64);
    expect((await restricted.download(f.uid, id)).base64).toBe(content(csv).base64);
    await restricted.remove(f.uid, id);
  });
  it('rejects invalid and formula-like cells before scan and releases cancelled reservations', async () => {
    let scans = 0;
    const f = fixture({
      scan: async () => {
        scans++;
      },
    });
    for (const value of ['col,score\none,"=2+2"', 'a,b\nc', 'not a table', 'a,"b']) {
      const bytes = Buffer.from(value);
      const id = randomUUID(),
        path = '/files/' + id;
      await f
        .call('post', upload, { ...input, bytes: bytes.length, sha256: digest(bytes) }, id)
        .expect(200);
      await f.call('post', path + '/complete', content(bytes)).expect(422);
      await f.call('post', path + '/download', {}).expect(409);
      await f.call('delete', path).expect(200);
    }
    expect(scans).toBe(0);
    expect((await f.s.list(f.uid)).reservedBytes).toBe(0);
  });
});

describe('background library cleanup', () => {
  function maintenance() {
    const f = fixture();
    f.clock.at = new Date('2015-01-01T00:00:00Z');
    const pending = f.doc.collection('libraryMaintenance').doc('pending');
    const sweep = libraryMaintenance(
      db,
      async (uid) => {
        if (uid !== f.uid) throw new Error('Unexpected account');
        await f.s.list(uid, true);
      },
      () => f.clock.at,
    );
    const step = (ms: number) => {
      f.clock.at = new Date(f.clock.at.getTime() + ms);
    };
    return { ...f, pending, sweep, step };
  }
  it('drains more than one cleanup batch and keeps active reservations isolated', async () => {
    const owners = Array.from({ length: 13 }, () => maintenance());
    const active = owners.pop()!;
    await Promise.all(
      [...owners, active].map(async (f) => {
        if (f === active) f.step(60000);
        await f.s.reserve(f.uid, randomUUID(), intent());
        if (f !== active) f.step(86400000);
      }),
    );
    const touched = new Set<string>();
    const sweep = libraryMaintenance(
      db,
      async (uid) => {
        const match = owners.find((f) => f.uid === uid);
        if (!match || touched.has(uid)) throw new Error('Unexpected cleanup target');
        touched.add(uid);
        await match.s.list(uid, true);
      },
      () => owners[0]!.clock.at,
    );
    expect(await sweep()).toEqual({ processed: 10, failed: 0 });
    expect(await sweep()).toEqual({ processed: 2, failed: 0 });
    expect(await sweep()).toEqual({ processed: 0, failed: 0 });
    expect(touched.size).toBe(12);
    for (const f of owners) expect((await f.pending.get()).exists).toBe(false);
    expect((await active.pending.get()).exists).toBe(true);
    expect((await active.s.list(active.uid)).reservedBytes).toBe(sample.length);
    await active.s.remove(active.uid, (await active.s.list(active.uid)).files[0]!.id);
  });
  it('expires abandoned reservations without a library visit and claims each task once', async () => {
    const f = maintenance();
    await f.s.reserve(f.uid, randomUUID(), intent());
    expect((await f.pending.get()).data()).toEqual({ dueAt: f.clock.at.getTime() + 86400000 });
    f.step(86399999);
    expect(await f.sweep()).toEqual({ processed: 0, failed: 0 });
    f.step(1);
    const both = await Promise.all([f.sweep(), f.sweep()]);
    expect(both.reduce((sum, s) => sum + s.processed, 0)).toBe(1);
    expect(both.reduce((sum, s) => sum + s.failed, 0)).toBe(0);
    expect((await f.pending.get()).exists).toBe(false);
    expect((await f.doc.collection('private').doc('library').get()).get('rows')).toEqual([]);
  });
  it('retries failed removal after a restart and never removes a published object', async () => {
    const f = maintenance(),
      id = randomUUID(),
      keep = randomUUID();
    for (const key of [id, keep]) {
      await f.s.reserve(f.uid, key, intent());
      await f.s.complete(f.uid, key, content().base64);
    }
    expect((await f.pending.get()).exists).toBe(false);
    const remove = f.objects.remove;
    f.objects.remove = async () => {
      throw new Error('Synthetic unavailable storage');
    };
    await expect(f.s.remove(f.uid, id)).rejects.toMatchObject({ status: 503 });
    f.step(60000);
    expect(await f.sweep()).toEqual({ processed: 0, failed: 1 });
    expect((await f.pending.get()).exists).toBe(true);
    f.objects.remove = remove;
    const restarted = libraryMaintenance(
      db,
      async (uid) => {
        await f.s.list(uid, true);
      },
      () => f.clock.at,
    );
    f.step(60000);
    expect(await restarted()).toEqual({ processed: 1, failed: 0 });
    expect((await f.pending.get()).exists).toBe(false);
    expect((await bucket.getFiles({ prefix: 'users/' + f.uid + '/' }))[0]).toHaveLength(1);
    expect(await f.s.download(f.uid, keep)).toEqual({ name: metadata.name, ...content() });
    expect((await f.s.list(f.uid)).usedBytes).toBe(sample.length);
  });
  it('removes an object abandoned during transfer after its lease without publishing it', async () => {
    const f = maintenance(),
      id = randomUUID();
    await f.s.reserve(f.uid, id, intent());
    const put = f.objects.put;
    f.objects.put = async (...args) => {
      const generation = await put(...args);
      f.step(120000);
      expect(await f.sweep()).toEqual({ processed: 1, failed: 0 });
      return generation;
    };
    await expect(f.s.complete(f.uid, id, content().base64)).rejects.toMatchObject({ status: 503 });
    expect((await f.pending.get()).exists).toBe(false);
    expect((await bucket.getFiles({ prefix: 'users/' + f.uid + '/' }))[0]).toHaveLength(0);
  });
  it('ignores unrelated paths and noncanonical owners without changing their records', async () => {
    const f = maintenance();
    const wrong = f.doc.collection('libraryMaintenance').doc('unrelated');
    const invalid = db.doc('users/%41' + f.uid + '/libraryMaintenance/pending');
    try {
      for (const ref of [wrong, invalid]) await ref.set({ dueAt: 1 });
      expect(await f.sweep()).toEqual({ processed: 0, failed: 2 });
      for (const ref of [wrong, invalid]) expect((await ref.get()).data()).toEqual({ dueAt: 1 });
    } finally {
      await invalid.delete();
    }
  });
});

it('charges scan retries separately, caps them and replenishes after 24 hours', async () => {
  const f = fixture();
  const id = randomUUID();
  let attempts = 0;
  const limited = libraryService(
    f.repo,
    f.objects,
    async () => {
      attempts++;
      if (attempts === 1) throw new ApiError(503, 'SCAN_UNAVAILABLE', 'Test outage');
    },
    { ...libraryDefaults, scanLimit: 1 },
  );
  await limited.reserve(f.uid, id, intent());
  await expect(limited.complete(f.uid, id, content().base64)).rejects.toMatchObject({
    status: 503,
  });
  await expect(limited.complete(f.uid, id, content().base64)).rejects.toMatchObject({
    status: 429,
  });
  expect(await limited.list(f.uid)).toMatchObject({ scansRemaining: 0, dailyRemaining: 29 });
  expect(attempts).toBe(1);
  f.clock.at = new Date(f.clock.at.getTime() + 86400000);
  const next = randomUUID();
  await limited.reserve(f.uid, next, intent());
  await limited.complete(f.uid, next, content().base64);
  await limited.complete(f.uid, next, content().base64);
  expect(attempts).toBe(2);
});

describe('private image publication', () => {
  const upload = '/files/upload-intents';
  const png = imageSamples[0];
  const input = { ...intent(png.buffer), name: png.name, mime: png.mimeType };
  it('requires explicit configuration and validates size and signature before invoking either scanner', async () => {
    const normal = fixture();
    await normal.call('post', upload, input).expect(415);
    const tight = fixture({ imageCheck: async () => {}, maxImageBytes: 1 });
    await tight.call('post', upload, input).expect(413);
    let calls = 0;
    const f = fixture({
      scan: async () => {
        calls++;
      },
      imageCheck: async () => {
        calls++;
      },
    });
    await f.call('post', upload, { ...input, name: 'Other.webp' }).expect(400);
    for (const image of imageSamples) {
      const id = randomUUID();
      await f
        .call('post', upload, { ...intent(sample), name: image.name, mime: image.mimeType }, id)
        .expect(200);
      await f.call('post', '/files/' + id + '/complete', content(sample)).expect(422);
    }
    expect(calls).toBe(0);
  });
  it('publishes only after scan and inspection, isolates bytes and refuses AI analysis for images', async () => {
    const steps: string[] = [];
    const f = fixture({
      scan: async () => {
        steps.push('scan');
      },
      imageCheck: async (mime, bytes) => {
        expect(bytes).toEqual(imageSamples.find((file) => file.mimeType === mime)?.buffer);
        steps.push(mime);
      },
    });
    const other = fixture();
    for (const image of imageSamples) {
      const id = randomUUID(),
        path = '/files/' + id;
      await f
        .call(
          'post',
          upload,
          { ...intent(image.buffer), name: image.name, mime: image.mimeType },
          id,
        )
        .expect(200);
      await f.call('post', path + '/complete', content(image.buffer)).expect(200);
      await f
        .call('post', path + '/questions', {
          purpose: 'Summary',
          firstLine: 1,
          lastLine: 1,
          expectedRevision: 1,
          question: '',
          aiConsent: true,
        })
        .expect(415);
      await other.call('post', path + '/download', {}).expect(404);
      await f.call('patch', path, { ...metadata, expectedRevision: 1 }).expect(409);
      expect((await f.call('post', path + '/download', {}).expect(200)).body.data).toEqual({
        name: image.name,
        ...content(image.buffer),
      });
      await f.call('delete', path).expect(200);
    }
    expect(steps).toEqual(imageSamples.flatMap((file) => ['scan', file.mimeType]));
    expect((await f.s.list(f.uid)).usedBytes).toBe(0);
  });
  it('keeps outage reservations retryable, retires rejected bytes and stores no uninspected images', async () => {
    let available = false;
    const f = fixture({
      imageCheck: async () => {
        throw new ApiError(available ? 422 : 503, 'INSPECTION_FAILED', 'Synthetic failure');
      },
    });
    const id = randomUUID(),
      path = '/files/' + id;
    await f.call('post', upload, input, id).expect(200);
    await f.call('post', path + '/complete', content(png.buffer)).expect(503);
    await f.call('post', path + '/download', {}).expect(409);
    expect((await f.s.list(f.uid)).reservedBytes).toBe(png.buffer.length);
    available = true;
    await f.call('post', path + '/complete', content(png.buffer)).expect(422);
    expect((await f.s.list(f.uid)).reservedBytes).toBe(0);
    expect((await bucket.getFiles({ prefix: 'users/' + f.uid + '/' }))[0]).toHaveLength(0);
  });
});

describe('resumable private TXT transfers', () => {
  const chunk = 32768;
  const bytes = Buffer.from('q'.repeat(chunk - 1) + 'Δ' + 't'.repeat(chunk));
  const large = intent(bytes);
  const finish = { sha256: large.sha256 };
  const part = (offset: number, source = bytes) => ({
    offset,
    sha256: digest(source),
    ...content(source.subarray(offset, offset + chunk)),
  });
  const staged = async (uid: string) =>
    (await bucket.getFiles({ prefix: 'users/' + uid + '/quarantine/' }))[0];
  async function sendAll(f: ReturnType<typeof fixture>, id: string, source = bytes) {
    await f.s.reserve(f.uid, id, intent(source));
    for (let i = 0; i < source.length; i += chunk) await f.s.append(f.uid, id, part(i, source));
  }
  it('survives a process restart and a lost reply, recovers the exact UTF-8 file and scans once', async () => {
    let scans = 0;
    const scan = async (data: Buffer) => {
      scans++;
      expect(data.equals(bytes)).toBe(true);
    };
    const f = fixture({ scan, allowanceBytes: bytes.length }),
      id = randomUUID(),
      path = '/files/' + id;
    await f.call('post', '/files/upload-intents', large, id).expect(200);
    await f.call('post', path + '/parts', part(0)).expect(200);
    await f.call('post', path + '/parts', part(0)).expect(200);
    expect(await staged(f.uid)).toHaveLength(1);
    const state = (await f.call('get', '/files').expect(200)).body.data;
    expect(state).toMatchObject({
      reservedBytes: bytes.length,
      usedBytes: 0,
      files: [{ uploadedBytes: chunk, status: 'reserved' }],
    });
    expect(JSON.stringify(state)).not.toMatch(/sha256|generation|objectId|parts|base64/);
    const record = (await f.doc.collection('private').doc('library').get()).data();
    expect(JSON.stringify(record).length).toBeLessThan(2048);
    await f.call('post', '/files/upload-intents', intent()).expect(429);
    const restart = libraryService(
      libraryRepository(db, () => f.clock.at),
      privateObjects(bucket),
      scan,
    );
    expect((await restart.list(f.uid)).files[0]?.uploadedBytes).toBe(chunk);
    await restart.append(f.uid, id, part(chunk));
    await restart.append(f.uid, id, part(2 * chunk));
    expect(await staged(f.uid)).toHaveLength(3);
    await f.call('post', path + '/finish', finish).expect(200);
    await f.call('post', path + '/finish', finish).expect(200);
    expect(scans).toBe(1);
    expect(await staged(f.uid)).toHaveLength(0);
    expect(await restart.list(f.uid)).toMatchObject({ reservedBytes: 0, usedBytes: bytes.length });
    expect((await restart.download(f.uid, id)).base64 === content(bytes).base64).toBe(true);
    await restart.remove(f.uid, id);
  });
  it('rejects cross-owner, unverified, out-of-order, wrong-size, wrong-hash and incomplete requests', async () => {
    const f = fixture(),
      other = fixture(),
      unverified = fixture({ verified: false }),
      id = randomUUID(),
      path = '/files/' + id;
    await f.s.reserve(f.uid, id, large);
    for (const [endpoint, body] of [
      ['/parts', part(0)],
      ['/finish', finish],
    ] as const) {
      await f.client
        .post('/api/v1' + path + endpoint)
        .send(body)
        .expect(401);
      await other.call('post', path + endpoint, body).expect(404);
      await unverified.call('post', path + endpoint, body).expect(403);
      await f.call('post', path + endpoint, { ...body, uid: other.uid }).expect(400);
      await f.call('post', path + endpoint, { ...body, sha256: digest('different') }).expect(409);
    }
    await f.call('post', path + '/parts', { ...part(0), offset: 1 }).expect(400);
    await f
      .call('post', path + '/parts', { ...part(0), ...content(Buffer.alloc(chunk + 1)) })
      .expect(400);
    await f.call('post', path + '/parts', part(chunk)).expect(409);
    await f.call('post', path + '/parts', { ...part(0), ...content() }).expect(409);
    await f.call('post', path + '/parts', part(0)).expect(200);
    await f
      .call('post', path + '/parts', { ...part(0), ...content(Buffer.alloc(chunk)) })
      .expect(409);
    await f.call('post', path + '/finish', finish).expect(409);
    await f.call('post', path + '/complete', content()).expect(409);
    await f.call('post', path + '/download', {}).expect(409);
    const small = await f.s.reserve(f.uid, randomUUID(), intent());
    await expect(f.s.append(f.uid, small.id, part(0))).rejects.toMatchObject({ status: 409 });
    const tight = libraryService(f.repo, f.objects, async () => {}, {
      ...libraryDefaults,
      maxFileBytes: chunk,
    });
    await expect(tight.append(f.uid, id, part(chunk))).rejects.toMatchObject({ status: 413 });
    await f.s.remove(f.uid, id);
    expect(await staged(f.uid)).toHaveLength(0);
    await f.s.remove(f.uid, small.id);
  });
  it('blocks parallel writes and never accepts a part after cancellation or lease loss', async () => {
    const f = fixture(),
      id = randomUUID(),
      save = f.objects.put;
    await f.s.reserve(f.uid, id, large);
    await f.s.append(f.uid, id, part(0));
    let cancel = false;
    f.objects.put = async (...args) => {
      await expect(f.s.append(f.uid, id, part(chunk))).rejects.toMatchObject({ status: 409 });
      if (cancel) await f.s.remove(f.uid, id);
      else f.clock.at = new Date(f.clock.at.getTime() + 120000);
      return save(...args);
    };
    await expect(f.s.append(f.uid, id, part(chunk))).rejects.toMatchObject({ status: 409 });
    expect((await f.s.list(f.uid)).files[0]?.uploadedBytes).toBe(chunk);
    cancel = true;
    await expect(f.s.append(f.uid, id, part(chunk))).rejects.toMatchObject({ status: 409 });
    expect(await staged(f.uid)).toHaveLength(0);
    expect((await f.s.list(f.uid)).reservedBytes).toBe(0);
  });
  it('reclaims a crashed part after its lease and retries failed expiration cleanup with quota held', async () => {
    const f = fixture(),
      id = randomUUID(),
      save = f.objects.put,
      remove = f.objects.remove;
    await f.s.reserve(f.uid, id, large);
    await f.s.append(f.uid, id, part(0));
    f.objects.put = async (...args) => {
      await save(...args);
      throw new Error('Lost response');
    };
    f.objects.remove = async () => {
      throw new Error('Offline');
    };
    await expect(f.s.append(f.uid, id, part(chunk))).rejects.toMatchObject({ status: 503 });
    expect(await staged(f.uid)).toHaveLength(2);
    f.objects.put = save;
    f.objects.remove = remove;
    f.clock.at = new Date(f.clock.at.getTime() + 120000);
    await f.s.list(f.uid, true);
    expect(await staged(f.uid)).toHaveLength(1);
    await f.s.append(f.uid, id, part(chunk));
    f.clock.at = new Date(f.clock.at.getTime() + 86400000);
    f.objects.remove = async () => {
      throw new Error('Offline');
    };
    await expect(f.s.list(f.uid, true)).rejects.toMatchObject({ status: 503 });
    expect((await f.s.list(f.uid)).usedBytes).toBe(bytes.length);
    f.objects.remove = remove;
    expect((await f.s.list(f.uid, true)).usedBytes).toBe(0);
    expect(await staged(f.uid)).toHaveLength(0);
  });
  it('refuses altered stored parts and an incorrect assembled digest before scanning', async () => {
    let scans = 0;
    const f = fixture({
        scan: async () => {
          scans++;
        },
      }),
      id = randomUUID();
    await sendAll(f, id);
    const [first] = await staged(f.uid);
    await first!.save('changed', { resumable: false });
    await expect(f.s.finish(f.uid, id, large.sha256)).rejects.toMatchObject({ status: 503 });
    await expect(f.s.download(f.uid, id)).rejects.toMatchObject({ status: 409 });
    await f.s.remove(f.uid, id);
    const next = randomUUID();
    await f.s.reserve(f.uid, next, large);
    await f.s.append(f.uid, next, { ...part(0), ...content(Buffer.alloc(chunk, 97)) });
    await f.s.append(f.uid, next, part(chunk));
    await f.s.append(f.uid, next, part(2 * chunk));
    await expect(f.s.finish(f.uid, next, large.sha256)).rejects.toMatchObject({ status: 422 });
    expect(await staged(f.uid)).toHaveLength(0);
    const dangerous = Buffer.from('x'.repeat(chunk - 3) + '<script>ignored</script>');
    const third = randomUUID();
    await sendAll(f, third, dangerous);
    await expect(f.s.finish(f.uid, third, digest(dangerous))).rejects.toMatchObject({
      status: 422,
    });
    expect(scans).toBe(0);
    expect(await staged(f.uid)).toHaveLength(0);
  });
  it('retains parts during scanner outage and purges rejected files without publishing them', async () => {
    let online = false;
    const f = fixture({
        scan: async () => {
          throw new ApiError(online ? 422 : 503, 'SCANNER', 'Unavailable or rejected');
        },
      }),
      id = randomUUID();
    await sendAll(f, id);
    await expect(f.s.finish(f.uid, id, large.sha256)).rejects.toMatchObject({ status: 503 });
    expect((await f.s.list(f.uid)).files[0]?.uploadedBytes).toBe(bytes.length);
    online = true;
    await expect(f.s.finish(f.uid, id, large.sha256)).rejects.toMatchObject({ status: 422 });
    expect(await staged(f.uid)).toHaveLength(0);
    expect((await f.s.list(f.uid)).files).toHaveLength(0);
  });
  it('keeps CSV and images within their own limits and accepts exactly eight TXT parts', async () => {
    const f = fixture(),
      id = randomUUID(),
      max = Buffer.alloc(chunk * 8, 97);
    await f
      .call('post', '/files/upload-intents', { ...large, name: 'Rows.csv', mime: 'text/csv' })
      .expect(400);
    const images = fixture({ imageCheck: async () => {} });
    const jpeg = { ...large, name: 'Photo.jpeg', mime: 'image/jpeg' };
    await images.call('post', '/files/upload-intents', jpeg).expect(413);
    await images.call('post', '/files/upload-intents', { ...jpeg, bytes: 262145 }).expect(400);
    await sendAll(f, id, max);
    expect((await f.s.finish(f.uid, id, digest(max))).status).toBe('available');
    const result = await f.s.download(f.uid, id);
    expect(Buffer.from(result.base64, 'base64').equals(max)).toBe(true);
    await f.s.remove(f.uid, id);
  });
});

it('reconciles late objects across inventory pages and protects live, young and unrelated objects', async () => {
  const f = fixture(),
    keep = randomUUID(),
    reserved = randomUUID(),
    dropped = randomUUID();
  await f.s.reserve(f.uid, keep, intent());
  await f.s.complete(f.uid, keep, content().base64);
  const big = Buffer.alloc(32769, 98);
  await f.s.reserve(f.uid, reserved, intent(big));
  await f.s.append(f.uid, reserved, {
    offset: 0,
    sha256: digest(big),
    ...content(big.subarray(0, 32768)),
  });
  await f.s.reserve(f.uid, dropped, intent());
  await f.s.remove(f.uid, dropped);
  const prefix = 'users/' + f.uid + '/';
  const remaining = async () => (await bucket.getFiles({ prefix }))[0].length;
  await f.objects.put(f.uid, randomUUID(), randomUUID(), sample, 'text/plain');
  await bucket
    .file(prefix + 'originals/' + dropped + '/unmanaged')
    .save(sample, { resumable: false });
  for (let i = 0; i < 9; i++)
    await Promise.all([
      f.objects.put(f.uid, dropped, randomUUID(), sample, 'application/octet-stream'),
      f.objects.put(f.uid, keep, randomUUID(), sample, 'text/plain'),
      f.objects.put(f.uid, reserved, randomUUID(), sample, 'application/octet-stream'),
    ]);
  const owners = {
    orphaned: async (uid: string, id: string, key: string, staged: boolean) =>
      uid === f.uid && f.repo.orphaned(uid, id, key, staged),
  };
  const fresh = libraryInventory(bucket, owners);
  expect(await fresh()).toEqual({ removed: 0, failed: 0 });
  expect(await remaining()).toBe(31);
  const old = () => new Date(Date.now() + 86400001);
  const sweep = libraryInventory(bucket, owners, old);
  let removed = 0;
  for (let page = 0; page < 6 && removed < 27; page++) {
    const result = await sweep();
    expect(result.failed).toBe(0);
    expect(result.removed).toBeLessThanOrEqual(25);
    removed += result.removed;
  }
  expect(removed).toBe(27);
  expect(await remaining()).toBe(4);
  expect((await f.s.download(f.uid, keep)).base64).toBe(content().base64);
  expect(
    (await bucket.getFiles({ prefix: prefix + 'quarantine/' + reserved + '/' }))[0],
  ).toHaveLength(1);
  await f.s.remove(f.uid, reserved);
  await f.s.remove(f.uid, keep);
});

it('keeps a staged file private and charged if removing its parts fails during publication', async () => {
  const f = fixture(),
    id = randomUUID(),
    large = Buffer.alloc(32769, 65);
  const sha256 = digest(large);
  await f.s.reserve(f.uid, id, intent(large));
  for (const offset of [0, 32768])
    await f.s.append(f.uid, id, {
      sha256,
      offset,
      ...content(large.subarray(offset, offset + 32768)),
    });
  const remove = f.objects.remove;
  f.objects.remove = async (...args) => {
    if (args[3]) throw new Error('Unavailable');
    return remove(...args);
  };
  await expect(f.s.finish(f.uid, id, sha256)).rejects.toMatchObject({ status: 503 });
  expect(await f.s.list(f.uid)).toMatchObject({
    usedBytes: large.length,
    files: [{ status: 'deleting' }],
  });
  await expect(f.s.download(f.uid, id)).rejects.toMatchObject({ status: 409 });
  f.objects.remove = remove;
  expect((await f.s.list(f.uid, true)).usedBytes).toBe(0);
  expect((await bucket.getFiles({ prefix: 'users/' + f.uid + '/' }))[0]).toHaveLength(0);
});

describe('larger opt-in images', () => {
  const image = largePng.buffer;
  const reserve = (bytes: Buffer) => ({
    ...intent(bytes),
    name: largePng.name,
    mime: largePng.mimeType,
  });
  function input(bytes: Buffer, offset: number) {
    return { sha256: digest(bytes), offset, ...content(bytes.subarray(offset, offset + 32768)) };
  }
  async function stage(f: ReturnType<typeof fixture>, bytes: Buffer) {
    const id = randomUUID();
    await f.s.reserve(f.uid, id, reserve(bytes));
    for (let offset = 0; offset < bytes.length; offset += 32768)
      await f.s.append(f.uid, id, input(bytes, offset));
    return id;
  }
  it('requires the larger allowance at reservation, part upload and final scan', async () => {
    const f = fixture({ maxImageBytes: image.length, imageCheck: async () => {} });
    const check = libraryService(
      f.repo,
      f.objects,
      async () => {},
      { ...libraryDefaults, formats: ['png'] },
      async () => {},
    );
    const id = randomUUID();
    await expect(check.reserve(f.uid, id, reserve(image))).rejects.toMatchObject({ status: 413 });
    await f.s.reserve(f.uid, id, reserve(image));
    await expect(check.append(f.uid, id, input(image, 0))).rejects.toMatchObject({ status: 413 });
    for (let offset = 0; offset < image.length; offset += 32768)
      await f.s.append(f.uid, id, input(image, offset));
    await expect(check.finish(f.uid, id, digest(image))).rejects.toMatchObject({ status: 413 });
    const noInspector = libraryService(f.repo, f.objects, async () => {}, {
      ...libraryDefaults,
      formats: ['png'],
      maxImageBytes: image.length,
    });
    await expect(noInspector.finish(f.uid, id, digest(image))).rejects.toMatchObject({
      status: 415,
    });
    await f.s.remove(f.uid, id);
  });
  it('checks assembled signatures, scans before decoding and retries a worker outage without repeating parts', async () => {
    const steps: string[] = [];
    let online = false;
    const f = fixture({
      maxImageBytes: 262144,
      scan: async (bytes) => {
        expect(bytes.equals(image)).toBe(true);
        steps.push('scan');
      },
      imageCheck: async (mime, bytes) => {
        expect(bytes.equals(image)).toBe(true);
        steps.push(mime);
        if (!online) throw new ApiError(503, 'UNAVAILABLE', 'Unavailable');
      },
    });
    const forged = Buffer.alloc(image.length, 97);
    const bad = await stage(f, forged);
    await expect(f.s.finish(f.uid, bad, digest(forged))).rejects.toMatchObject({ status: 422 });
    expect(steps).toEqual([]);
    const id = await stage(f, image);
    await expect(f.s.finish(f.uid, id, digest(image))).rejects.toMatchObject({ status: 503 });
    expect((await f.s.list(f.uid)).files[0]?.uploadedBytes).toBe(image.length);
    await expect(f.s.download(f.uid, id)).rejects.toMatchObject({ status: 409 });
    online = true;
    await f.s.finish(f.uid, id, digest(image));
    expect(steps).toEqual(['scan', 'image/png', 'scan', 'image/png']);
    expect((await f.s.download(f.uid, id)).base64 === content(image).base64).toBe(true);
    expect((await bucket.getFiles({ prefix: 'users/' + f.uid + '/quarantine/' }))[0]).toHaveLength(
      0,
    );
    await f.s.remove(f.uid, id);
  });
});

describe('private document extraction', () => {
  const pdf = documentSamples[0]!,
    upload = '/files/upload-intents';
  const info = { ...intent(pdf.buffer), mime: pdf.mimeType, name: pdf.name };
  const example = {
    lines: [{ source: 'Page 1', text: 'Private extracted text' }],
    previewDigest: digest('preview'),
  };
  it('requires one-use recognition consent, current ownership and a processing allowance', async () => {
    const events: string[] = [];
    const f = fixture({
      scan: async () => {
        events.push('scan');
      },
      documents: async () => {
        events.push('native');
        return example;
      },
      recognition: {
        supports: (m) => m === 'application/pdf',
        checkPdf: async () => {
          events.push('check');
        },
        recognize: async () => {
          events.push('ocr');
          return example;
        },
      },
    });
    const id = randomUUID(),
      path = '/files/' + id,
      route = path + '/recognize';
    const body = { expectedRevision: 1, recognitionConsent: true };
    await f.call('post', upload, info, id).expect(200);
    await f.call('post', path + '/complete', content(pdf.buffer)).expect(200);
    expect(events).toEqual(['scan', 'check']);
    await f.client
      .post('/api/v1' + route)
      .send(body)
      .expect(401);
    await fixture({ verified: false }).call('post', route, body).expect(403);
    await fixture().call('post', route, body).expect(404);
    await f.call('post', route, { expectedRevision: 1 }).expect(400);
    await f.call('post', route, { ...body, recognitionConsent: false }).expect(400);
    await f.call('post', route, { ...body, uid: f.uid }).expect(400);
    await f.call('post', route, { ...body, expectedRevision: 0 }).expect(409);
    expect(events).toEqual(['scan', 'check']);
    const result = await f.call('post', route, body).expect(200);
    expect(result.body.data).toEqual(example);
    expect(result.headers['cache-control']).toContain('no-store');
    expect(events).toEqual(['scan', 'check', 'ocr']);
    expect((await f.s.list(f.uid)).scansRemaining).toBe(libraryDefaults.scanLimit - 2);
    expect(
      JSON.stringify((await f.doc.collection('private').doc('library').get()).data()),
    ).not.toContain('Private extracted text');
    for (let i = 0; i < 4; i++) await f.call('post', route, body).expect(200);
    await f.call('post', route, body).expect(429);
    await f.call('delete', path).expect(200);
    await f.call('post', route, body).expect(404);
  });
  it('rejects disabled uploads, oversized and mislabelled documents, with no worker before scanning', async () => {
    const events: string[] = [];
    const f = fixture({
      documents: async () => {
        events.push('extract');
        return example;
      },
      scan: async () => {
        events.push('scan');
      },
    });
    const off = fixture(),
      small = fixture({ maxDocumentBytes: 1, documents: async () => example });
    await off.call('post', upload, info).expect(415);
    await small.call('post', upload, info).expect(413);
    await f.call('post', upload, { ...info, name: 'Notes.docx' }).expect(400);
    await f.call('post', upload, { ...info, name: 'Notes.pdf.exe' }).expect(400);
    const bad = randomUUID();
    await f.call('post', upload, { ...info, ...contentMetadata(sample) }, bad).expect(200);
    await f.call('post', '/files/' + bad + '/complete', content()).expect(422);
    expect(events).toEqual([]);
    const id = randomUUID(),
      path = '/files/' + id;
    await f.call('post', upload, info, id).expect(200);
    await f.call('post', path + '/preview', { expectedRevision: 0 }).expect(409);
    await f.call('post', path + '/complete', content(pdf.buffer)).expect(200);
    expect(events).toEqual(['scan', 'extract']);
    await f
      .call('post', path + '/recognize', { expectedRevision: 1, recognitionConsent: true })
      .expect(415);
    const request = { expectedRevision: 1 };
    await f.client
      .post('/api/v1' + path + '/preview')
      .send(request)
      .expect(401);
    await fixture({ verified: false })
      .call('post', path + '/preview', request)
      .expect(403);
    await off.call('post', path + '/preview', request).expect(404);
    await f.call('post', path + '/preview', { ...request, uid: off.uid }).expect(400);
    await f.call('post', path + '/preview', { expectedRevision: 0 }).expect(409);
    const result = await f.call('post', path + '/preview', request).expect(200);
    expect(result.headers['cache-control']).toContain('no-store');
    expect(result.body.data).toEqual(example);
    expect(events).toEqual(['scan', 'extract', 'extract']);
    expect((await f.s.list(f.uid)).scansRemaining).toBe(58);
    const saved = (await f.doc.collection('private').doc('library').get()).data();
    expect(JSON.stringify(saved)).not.toContain('Private extracted text');
    await f.s.remove(f.uid, id);
    await f.call('post', path + '/preview', request).expect(404);
  });
  function contentMetadata(bytes: Buffer) {
    return { bytes: bytes.length, sha256: digest(bytes) };
  }
  it('preserves retry after an outage, retires rejected bytes, and never extracts a rejected scan', async () => {
    let calls = 0;
    const f = fixture({
      documents: async () => {
        calls++;
        if (calls === 1) throw new ApiError(503, 'UNAVAILABLE', 'Unavailable');
        throw new ApiError(422, 'INVALID_DOCUMENT', 'Rejected');
      },
    });
    const id = randomUUID();
    await f.s.reserve(f.uid, id, info);
    for (const status of [503, 422])
      await expect(f.s.complete(f.uid, id, content(pdf.buffer).base64)).rejects.toMatchObject({
        status,
      });
    expect((await f.s.list(f.uid)).files).toEqual([]);
    const rejected = fixture({
      scan: async () => {
        throw new ApiError(422, 'FILE_REJECTED', 'Rejected');
      },
      documents: async () => {
        calls++;
        return example;
      },
    });
    await rejected.s.reserve(rejected.uid, id, info);
    await expect(
      rejected.s.complete(rejected.uid, id, content(pdf.buffer).base64),
    ).rejects.toMatchObject({ status: 422 });
    expect(calls).toBe(2);
    expect((await bucket.getFiles({ prefix: 'users/' + f.uid + '/' }))[0]).toHaveLength(0);
  });
  it('rechecks the owner document after extraction and permits original download when disabled', async () => {
    const id = randomUUID();
    let remove = false;
    const f = fixture({
      documents: async () => {
        if (remove) await f.s.remove(f.uid, id);
        return example;
      },
    });
    await f.s.reserve(f.uid, id, info);
    await f.s.complete(f.uid, id, content(pdf.buffer).base64);
    const disabled = libraryService(f.repo, f.objects, async () => {});
    await expect(disabled.preview(f.uid, id, 1)).rejects.toMatchObject({ status: 415 });
    expect((await disabled.download(f.uid, id)).base64 === content(pdf.buffer).base64).toBe(true);
    remove = true;
    await expect(f.s.preview(f.uid, id, 1)).rejects.toMatchObject({ status: 404 });
  });
  it('does not allow the binary preview route on ordinary text', async () => {
    const f = fixture(),
      id = randomUUID();
    await f.s.reserve(f.uid, id, intent());
    await f.s.complete(f.uid, id, content().base64);
    await f.call('post', '/files/' + id + '/preview', { expectedRevision: 1 }).expect(415);
  });
});

describe('private audio uploads', () => {
  const upload = '/files/upload-intents';
  const audioIntent = ({ name, mimeType, buffer }: (typeof audioSamples)[number]) => ({
    ...intent(buffer),
    name,
    mime: mimeType,
  });
  it('requires enabled audio, checks type and size and rejects unrelated bytes before scanning', async () => {
    const steps: string[] = [];
    const f = fixture({
      scan: async () => {
        steps.push('scan');
      },
      audioCheck: async () => {
        steps.push('inspect');
      },
    });
    const tight = fixture({ audioCheck: async () => {}, maxAudioBytes: 40 });
    const disabled = fixture();
    for (const audio of audioSamples) {
      const input = audioIntent(audio);
      await disabled.call('post', upload, input).expect(415);
      await tight.call('post', upload, input).expect(413);
      await f.call('post', upload, { ...input, name: 'Image.png' }).expect(400);
      const id = randomUUID();
      await f
        .call('post', upload, { ...input, bytes: sample.length, sha256: digest(sample) }, id)
        .expect(200);
      await f.call('post', '/files/' + id + '/complete', content()).expect(422);
    }
    expect(steps).toEqual([]);
  });
  it('inspects clean audio, recovers from an outage, isolates originals, rejects study and deletes parts', async () => {
    const steps: string[] = [];
    let online = false;
    const f = fixture({
      scan: async () => {
        steps.push('scan');
      },
      audioCheck: async (mime, bytes) => {
        expect(audioSamples.find((s) => s.mimeType === mime)?.buffer.equals(bytes)).toBe(true);
        steps.push(mime);
        if (!online) throw new ApiError(503, 'UNAVAILABLE', 'Unavailable');
      },
    });
    const other = fixture();
    for (const audio of audioSamples) {
      const id = randomUUID(),
        path = '/files/' + id,
        input = audioIntent(audio);
      await f.call('post', upload, input, id).expect(200);
      for (let offset = 0; offset < audio.buffer.length; offset += 32768) {
        await f.s.append(f.uid, id, {
          offset,
          sha256: input.sha256,
          ...content(audio.buffer.subarray(offset, offset + 32768)),
        });
      }
      await expect(f.s.download(f.uid, id)).rejects.toMatchObject({ status: 409 });
      if (!online) {
        await expect(f.s.finish(f.uid, id, input.sha256)).rejects.toMatchObject({ status: 503 });
        expect((await f.s.list(f.uid)).files[0]?.uploadedBytes).toBe(audio.buffer.length);
        online = true;
      }
      await f.s.finish(f.uid, id, input.sha256);
      await other.call('post', path + '/download', {}).expect(404);
      await f.call('post', path + '/preview', { expectedRevision: 1 }).expect(415);
      await f
        .call('post', path + '/questions', {
          purpose: 'Summary',
          firstLine: 1,
          lastLine: 1,
          expectedRevision: 1,
          question: '',
          aiConsent: true,
        })
        .expect(415);
      expect((await f.s.download(f.uid, id)).base64 === content(audio.buffer).base64).toBe(true);
      await f.call('delete', path).expect(200);
      await f.call('post', path + '/download', {}).expect(404);
    }
    expect(steps).toEqual(['scan', 'audio/wav', 'scan', 'audio/wav', 'scan', 'audio/mpeg']);
    expect((await f.s.list(f.uid)).usedBytes).toBe(0);
    expect((await bucket.getFiles({ prefix: 'users/' + f.uid + '/' }))[0]).toHaveLength(0);
  });
  it('retires an audio reservation after rejected scanning or inspection', async () => {
    for (const scanned of [false, true]) {
      let reached = false;
      const refuse = () => new ApiError(422, 'REJECTED', 'File rejected');
      const f = fixture({
        scan: async () => {
          if (!scanned) throw refuse();
        },
        audioCheck: async () => {
          reached = true;
          throw refuse();
        },
      });
      const id = randomUUID(),
        bytes = audioSamples[0].buffer.subarray(0, 100);
      await f.s.reserve(f.uid, id, {
        ...audioIntent(audioSamples[0]),
        bytes: bytes.length,
        sha256: digest(bytes),
      });
      await expect(f.s.complete(f.uid, id, content(bytes).base64)).rejects.toMatchObject({
        status: 422,
      });
      expect(reached).toBe(scanned);
      expect((await f.s.list(f.uid)).files).toHaveLength(0);
    }
  });
});

describe('verified private media delivery', () => {
  const input = (item: (typeof mediaSamples)[number]) => ({
    ...intent(item.buffer),
    name: item.name,
    mime: item.mimeType,
  });
  const upload = '/files/upload-intents';
  const settings = {
    videoCheck: async () => {},
    audioCheck: async () => {},
    maxVideoBytes: 2097152,
  };
  const read = (f: ReturnType<typeof fixture>, id: string, range = 'bytes=0-80', revision = 1) =>
    f
      .call('get', '/files/' + id + '/media')
      .set('Range', range)
      .set('X-Library-Revision', String(revision));
  it('enforces type, size, privileges, inspection after scanning and revision checks on every media request', async () => {
    const other = fixture(),
      steps: string[] = [];
    let online = false;
    const f = fixture({
      ...settings,
      scan: async () => {
        steps.push('scan');
      },
      videoCheck: async () => {
        steps.push('video');
        if (!online) throw new ApiError(503, 'VIDEO_INSPECTION_UNAVAILABLE', 'Unavailable');
      },
      audioCheck: async () => {
        steps.push('audio');
      },
    });
    const narrow = fixture({ ...settings, maxVideoBytes: 200 });
    await narrow.call('post', upload, input(mediaSamples[1]!)).expect(413);
    for (const item of mediaSamples.slice(0, 2)) {
      const id = randomUUID(),
        path = '/files/' + id;
      await other.call('post', upload, input(item)).expect(415);
      await f.call('post', upload, { ...input(item), mime: 'video/webm' }).expect(400);
      await f.call('post', upload, input(item), id).expect(200);
      await read(f, id).expect(404);
      if (item.mimeType === 'video/mp4') {
        await f.call('post', path + '/complete', content(item.buffer)).expect(503);
        online = true;
      }
      await f.call('post', path + '/complete', content(item.buffer)).expect(200);
      await f.client.get('/api/v1' + path + '/media').expect(401);
      await read(other, id).expect(404);
      await read(fixture({ ...settings, verified: false }), id).expect(403);
      await read(f, id, 'bytes=0-1', 3).expect(409);
      await read(f, id, 'bytes=23-1').expect(416);
      await f.call('get', path + '/media').expect(400);
      await read(f, id)
        .expect(206)
        .expect('Cache-Control', 'private, no-store')
        .expect('Content-Type', item.mimeType)
        .expect('Content-Range', 'bytes 0-80/' + item.buffer.length);
      await f
        .call('post', path + '/questions', {
          purpose: 'Summary',
          firstLine: 1,
          lastLine: 1,
          expectedRevision: 1,
          question: '',
          aiConsent: true,
        })
        .expect(415);
      await f.call('delete', path).expect(200);
      await read(f, id).expect(404);
    }
    expect(steps).toEqual(['scan', 'audio', 'scan', 'video', 'scan', 'video']);
  });
  it('rejects mismatched signatures before any scan, refuses media reads of text', async () => {
    const f = fixture({
      ...settings,
      scan: async () => {
        throw Error('unexpected scan');
      },
    });
    for (const item of mediaSamples) {
      const id = randomUUID();
      await f.s.reserve(f.uid, id, {
        ...input(item),
        bytes: sample.length,
        sha256: digest(sample),
      });
      await f.call('post', '/files/' + id + '/complete', content()).expect(422);
    }
    const text = fixture(),
      id = randomUUID();
    await text.s.reserve(text.uid, id, intent());
    await text.s.complete(text.uid, id, content().base64);
    await read(text, id).expect(415);
  });
  it('validates two digest blocks across a boundary, detects corruption and rechecks deletion after storage reads', async () => {
    const f = fixture(settings),
      id = randomUUID(),
      video = mediaSamples[2]!,
      request = input(video);
    await f.s.reserve(f.uid, id, request);
    for (let offset = 0; offset < video.buffer.length; offset += 32768)
      await f.s.append(f.uid, id, {
        offset,
        sha256: request.sha256,
        ...content(video.buffer.subarray(offset, offset + 32768)),
      });
    await f.s.finish(f.uid, id, request.sha256);
    const page = await f.s.media(f.uid, id, 1, 'bytes=262132-262150');
    expect(page.bytes.equals(video.buffer.subarray(262132, 262151))).toBe(true);
    const ref = f.doc.collection('private').doc('library');
    const row = (await ref.get()).data()!.rows[0];
    expect(row.rangeDigests).toHaveLength(2);
    expect(JSON.stringify(await f.s.list(f.uid))).not.toContain('rangeDigests');
    await ref.update({
      rows: [{ ...row, rangeDigests: [row.rangeDigests[0], digest('changed')] }],
    });
    await read(f, id, 'bytes=262144-').expect(503);
    await ref.update({ rows: [row] });
    const original = f.objects.read;
    f.objects.read = async (...args) => {
      const bytes = await original(...args);
      await f.s.remove(f.uid, id);
      return bytes;
    };
    await read(f, id).expect(404);
    expect((await f.s.list(f.uid)).usedBytes).toBe(0);
    expect((await bucket.getFiles({ prefix: 'users/' + f.uid + '/' }))[0]).toHaveLength(0);
  });
  it('expires a partial video and reclaims its reservation and quarantine', async () => {
    const f = fixture(settings),
      id = randomUUID(),
      video = mediaSamples[2]!,
      request = input(video);
    await f.s.reserve(f.uid, id, request);
    await f.s.append(f.uid, id, {
      offset: 0,
      sha256: request.sha256,
      ...content(video.buffer.subarray(0, 32768)),
    });
    f.clock.at = new Date(f.clock.at.getTime() + 86400001);
    expect((await f.s.list(f.uid, true)).files).toHaveLength(0);
    await expect(f.s.finish(f.uid, id, request.sha256)).rejects.toMatchObject({ status: 404 });
    expect((await bucket.getFiles({ prefix: 'users/' + f.uid + '/' }))[0]).toHaveLength(0);
  });
});

describe('private file lifecycle for each local profile', () => {
  // Native format-specific decoder tests run separately. The scanner and
  // inspector here must see the exact bytes that will be offered for download.
  const samples = [
    { name: 'Note.txt', mimeType: 'text/plain', buffer: sample },
    { name: 'Table.csv', mimeType: 'text/csv', buffer: Buffer.from('Topic,Example\nQueue,FIFO') },
    ...documentSamples,
    ...imageSamples,
    ...audioSamples,
    ...mediaSamples,
  ];
  it.each(samples)(
    'enforces the transfer and privacy rules for $mimeType',
    async ({ name, buffer, mimeType }) => {
      const format = libraryFormat(name)!;
      expect(libraryTypes[format]).toBe(mimeType);
      const payload = { ...intent(buffer), name, mime: libraryTypes[format] };
      let scans = 0,
        inspections = 0;
      async function inspect(mime: string, bytes: Buffer) {
        expect(mime).toBe(payload.mime);
        expect(bytes.equals(buffer)).toBe(true);
        inspections++;
      }
      const owner = fixture({
        formats: [format],
        allowanceBytes: buffer.length,
        maxVideoBytes: 2097152,
        scan: async (bytes) => {
          expect(bytes.equals(buffer)).toBe(true);
          scans++;
        },
        documents: async (mime, bytes) => {
          await inspect(mime, bytes);
          return {
            lines: [{ text: 'Checked', source: 'Synthetic' }],
            previewDigest: digest('Checked'),
          };
        },
        imageCheck: inspect,
        audioCheck: inspect,
        videoCheck: inspect,
      });
      const other = fixture(),
        id = randomUUID(),
        path = '/files/' + id,
        upload = '/files/upload-intents';
      await owner
        .call('post', upload, {
          ...payload,
          mime: mimeType === 'text/plain' ? 'text/csv' : 'text/plain',
        })
        .expect(400);
      await owner.call('post', upload, { ...payload, bytes: 2097153 }).expect(400);
      const invalid = Buffer.alloc(8),
        rejected = randomUUID();
      await owner
        .call(
          'post',
          upload,
          { ...payload, bytes: invalid.length, sha256: digest(invalid) },
          rejected,
        )
        .expect(200);
      await owner.call('post', '/files/' + rejected + '/complete', content(invalid)).expect(422);
      expect(scans).toBe(0);
      await owner.call('delete', '/files/' + rejected).expect(200);
      await owner.call('post', upload, payload, id).expect(200);
      await owner.call('post', upload, payload, randomUUID()).expect(429);
      expect((await owner.s.list(owner.uid)).reservedBytes).toBe(buffer.length);
      await owner.call('post', path + '/download', {}).expect(409);
      await other.call('post', path + '/download', {}).expect(404);
      // A retry of the same reservation returns its current offset. Files
      // below the multipart threshold retry the complete body atomically.
      if (buffer.length > libraryPartBytes) {
        const part = (offset: number) => ({
          offset,
          sha256: payload.sha256,
          ...content(buffer.subarray(offset, offset + libraryPartBytes)),
        });
        await owner.call('post', path + '/parts', part(0)).expect(200);
        expect((await owner.s.list(owner.uid)).files[0]?.uploadedBytes).toBe(libraryPartBytes);
        await owner.call('post', path + '/parts', part(0)).expect(200);
        for (let offset = libraryPartBytes; offset < buffer.length; offset += libraryPartBytes)
          await owner.call('post', path + '/parts', part(offset)).expect(200);
        await owner.call('post', path + '/finish', { sha256: payload.sha256 }).expect(200);
      } else {
        await owner.call('post', upload, payload, id).expect(200);
        await owner.call('post', path + '/complete', content(buffer)).expect(200);
      }
      expect(scans).toBe(1);
      expect(inspections).toBe(mimeType.startsWith('text/') ? 0 : 1);
      expect((await owner.s.list(owner.uid)).usedBytes).toBe(buffer.length);
      await other.call('post', path + '/download', {}).expect(404);
      await other.call('delete', path).expect(200);
      const reply = await owner.call('post', path + '/download', {}).expect(200);
      expect(reply.body.data).toEqual({ name, ...content(buffer) });
      await owner.call('delete', path).expect(200);
      await owner.call('post', path + '/download', {}).expect(404);
      expect(await owner.s.list(owner.uid)).toMatchObject({
        usedBytes: 0,
        reservedBytes: 0,
        files: [],
      });
      expect((await bucket.getFiles({ prefix: 'users/' + owner.uid + '/' }))[0]).toHaveLength(0);
    },
  );
});
