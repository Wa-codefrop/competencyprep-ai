import { randomUUID } from 'node:crypto';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import request from 'supertest';
import pino from 'pino';
import { getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { initializeTestEnvironment, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { emulatorAddress } from '../fixtures/emulators.js';
import type { StudyMaterial } from '@competencyprep/contracts';
import { loadConfig } from '../../apps/api/src/config.js';
import { firebaseServices } from '../../apps/api/src/firebase.js';
import { createApp } from '../../apps/api/src/app.js';
import { revisionRepository } from '../../apps/api/src/revision/repository.js';
import { revisionService } from '../../apps/api/src/revision/service.js';

if (!process.env.FIREBASE_AUTH_EMULATOR_HOST || !process.env.FIRESTORE_EMULATOR_HOST)
  throw new Error('Use isolated Firebase emulators.');
const config = loadConfig({ ...process.env, APP_ENV: 'test' }),
  services = firebaseServices(config),
  auth = getAuth(getApp(config.FIREBASE_PROJECT_ID)),
  db = getFirestore(getApp(config.FIREBASE_PROJECT_ID));
let at = new Date('2028-02-28T20:00:00Z');
const repo = revisionRepository(db, () => at),
  service = revisionService(repo, () => at),
  app = createApp({ config, ...services, revision: service, logger: pino({ level: 'silent' }) });
const users: { uid: string; token: string }[] = [];
const input = (kind = 'flashcard') => ({
  kind,
  title: 'Queue recall',
  body: 'PRIVATE_REVISION_BODY: first in, first out',
  subject: 'Data structures',
  folder: 'Foundations',
  bookmarked: false,
});
const control = (uid: string) =>
  db.collection('users').doc(uid).collection('private').doc('revisionWorkspace');
const path = '/api/v1';
beforeAll(async () => {
  for (let i = 0; i < 2; i++) {
    const email = `revision-${randomUUID()}@example.test`,
      user = await auth.createUser({ email, password: 'Synthetic-only!2026' });
    const r = await fetch(
      `http://${config.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'Synthetic-only!2026', returnSecureToken: true }),
      },
    );
    users.push({ uid: user.uid, token: ((await r.json()) as { idToken: string }).idToken });
  }
});
afterAll(async () => {
  await Promise.all(users.map((u) => auth.deleteUser(u.uid)));
});
const get = (url: string, user = 0) =>
  request(app)
    .get(path + url)
    .auth(users[user]!.token, { type: 'bearer' });
const post = (url: string, body: object, key: string = randomUUID(), user = 0) =>
  request(app)
    .post(path + url)
    .auth(users[user]!.token, { type: 'bearer' })
    .set('Idempotency-Key', key)
    .send(body);
async function create(kind = 'flashcard', user = 0): Promise<StudyMaterial> {
  const r = await post('/study-materials', input(kind), randomUUID(), user);
  expect(r.status).toBe(201);
  return (await get(`/study-materials/${r.body.data.id}`, user)).body.data as StudyMaterial;
}
async function settings(timeZone: string, remindersEnabled: boolean) {
  const current = (await get('/me/revision-settings')).body.data;
  const r = await request(app)
    .put(path + '/me/revision-settings')
    .auth(users[0]!.token, { type: 'bearer' })
    .set('Idempotency-Key', randomUUID())
    .send({ expectedRevision: current.revision, settings: { timeZone, remindersEnabled } });
  expect(r.status).toBe(200);
  return r.body.data;
}
describe('persistent owner revision workspace', () => {
  it('requires valid authentication and documents actual runtime routes', async () => {
    for (const url of [
      '/study-materials',
      '/revision',
      '/notifications',
      '/revision-history',
      '/me/revision-settings',
    ])
      expect((await request(app).get(path + url)).status).toBe(401);
    const api = (await request(app).get(path + '/openapi.json')).body.paths;
    expect(api['/study-materials'].post).toBeTruthy();
    expect(api['/revision/{id}/review'].post).toBeTruthy();
    expect((await get('/me/revision-settings')).body.data).toEqual({
      timeZone: 'UTC',
      remindersEnabled: false,
      revision: 0,
    });
  });
  it('creates/replays content-bound operations without duplicating records or persisting private text in receipts', async () => {
    const key = randomUUID(),
      [a, b] = await Promise.all([
        post('/study-materials', input(), key),
        post('/study-materials', input(), key),
      ]);
    expect(a.status).toBe(201);
    expect(b.body.data).toEqual(a.body.data);
    const material = (await get(`/study-materials/${key}`)).body.data;
    expect(material).toMatchObject({
      origin: 'student-authored',
      body: input().body,
      schedule: { dueOn: '2028-02-28', reviews: 0 },
    });
    expect((await post('/study-materials', { ...input(), title: 'Changed' }, key)).status).toBe(
      409,
    );
    const receipt = (await db.doc(`users/${users[0]!.uid}/revisionOperations/${key}`).get()).data();
    expect(JSON.stringify(receipt)).not.toContain('PRIVATE_REVISION_BODY');
    expect((await get(`/study-materials/${key}`, 1)).status).toBe(404);
  });
  it('rejects forged server fields, invalid identifiers and unknown query parameters', async () => {
    for (const field of ['origin', 'schedule', 'uid', 'score', 'createdAt'])
      expect((await post('/study-materials', { ...input(), [field]: 'forged' })).status).toBe(400);
    expect((await post('/study-materials', input(), 'bad-key')).status).toBe(400);
    expect((await get('/study-materials?uid=other')).status).toBe(400);
    expect((await get('/study-materials?bookmarked=yes')).status).toBe(400);
    expect((await get('/study-materials/not-a-uuid')).status).toBe(400);
    expect((await get('/revision-history?cursor=bad')).status).toBe(400);
  });
  it('isolates notes, mistakes, bookmarks/folders and search across accounts', async () => {
    await create('note');
    await create('mistake');
    const note = (
      await get(
        '/study-materials?kind=note&subject=Data%20structures&folder=Foundations&q=private_revision',
      )
    ).body.data.items;
    expect(note).toHaveLength(1);
    expect(note[0].schedule).toBeNull();
    expect((await get('/study-materials?kind=note', 1)).body.data.items).toEqual([]);
    expect((await get('/study-materials?folder=absent')).body.data.items).toEqual([]);
    expect((await get('/study-materials?subject=absent')).body.data.items).toEqual([]);
    expect((await get('/study-materials?q=absent')).body.data.items).toEqual([]);
  });
  it('fences stale edits, immutable material kinds and preserves scheduling', async () => {
    const m = await create(),
      key = randomUUID();
    const edit = () =>
      request(app)
        .patch(path + `/study-materials/${m.id}`)
        .auth(users[0]!.token, { type: 'bearer' })
        .set('Idempotency-Key', key)
        .send({
          expectedRevision: 0,
          content: { ...input(), title: 'Edited title', bookmarked: true },
        });
    expect((await edit()).status).toBe(200);
    expect((await edit()).status).toBe(200);
    const updated = (await get(`/study-materials/${m.id}`)).body.data;
    expect(updated.schedule).toEqual(m.schedule);
    expect(updated.revision).toBe(1);
    expect(
      (await get('/study-materials?bookmarked=true')).body.data.items.some(
        (x: StudyMaterial) => x.id === m.id,
      ),
    ).toBe(true);
    expect(
      (await get('/study-materials?bookmarked=false')).body.data.items.some(
        (x: StudyMaterial) => x.id === m.id,
      ),
    ).toBe(false);
    const patch = (expectedRevision: number, kind = 'flashcard', user = 0) =>
      request(app)
        .patch(path + `/study-materials/${m.id}`)
        .auth(users[user]!.token, { type: 'bearer' })
        .set('Idempotency-Key', randomUUID())
        .send({ expectedRevision, content: input(kind) });
    expect((await patch(0)).status).toBe(409);
    expect((await patch(1, 'note')).status).toBe(422);
    expect((await patch(1, 'flashcard', 1)).status).toBe(404);
    expect(
      (
        await request(app)
          .patch(path + `/study-materials/${randomUUID()}`)
          .auth(users[0]!.token, { type: 'bearer' })
          .set('Idempotency-Key', randomUUID())
          .send({ expectedRevision: 0, content: input() })
      ).status,
    ).toBe(404);
  });
  it('uses server time/local timezone, idempotent review and immutable content-free history without M03 mastery', async () => {
    await settings('Asia/Karachi', false);
    const m = await create(),
      key = randomUUID();
    expect(m.schedule!.dueOn).toBe('2028-02-29');
    const endpoint = `/revision/${m.id}/review`,
      body = { expectedRevision: 0, rating: 'good' };
    const a = await post(endpoint, body, key),
      b = await post(endpoint, body, key);
    expect(a.status).toBe(200);
    expect(b.body.data).toEqual(a.body.data);
    expect(a.body.data.review).toMatchObject({
      reviewedOn: '2028-02-29',
      timeZone: 'Asia/Karachi',
      dueOn: '2028-03-01',
      intervalDays: 1,
      evidenceType: 'self-reported-practice',
    });
    expect(JSON.stringify(a.body.data)).not.toContain('PRIVATE_REVISION_BODY');
    expect((await post(endpoint, { ...body, rating: 'easy' }, key)).status).toBe(409);
    expect((await post(endpoint, body)).status).toBe(409);
    expect((await post(endpoint, { expectedRevision: 1, rating: 'good' })).status).toBe(409);
    expect((await get('/revision')).body.data).toMatchObject({
      today: '2028-02-29',
      timeZone: 'Asia/Karachi',
    });
    expect(
      (await get('/revision-history')).body.data.items.some((x: { id: string }) => x.id === key),
    ).toBe(true);
    expect((await get('/revision-history', 1)).body.data.items).toEqual([]);
    expect((await db.collection(`users/${users[0]!.uid}/memoryMaps`).get()).empty).toBe(true);
    expect((await post(endpoint, body, randomUUID(), 1)).status).toBe(404);
    const note = await create('note');
    expect((await post(`/revision/${note.id}/review`, body)).status).toBe(422);
    expect((await post(endpoint, { ...body, score: 100 })).status).toBe(400);
  });
  it('fences settings conflicts and keeps old civil dates on timezone changes', async () => {
    const before = await create();
    const value = await settings('America/Los_Angeles', true);
    expect((await get(`/study-materials/${before.id}`)).body.data.schedule).toEqual(
      before.schedule,
    );
    const stale = await request(app)
      .put(path + '/me/revision-settings')
      .auth(users[0]!.token, { type: 'bearer' })
      .set('Idempotency-Key', randomUUID())
      .send({
        expectedRevision: value.revision - 1,
        settings: { timeZone: 'UTC', remindersEnabled: false },
      });
    expect(stale.status).toBe(409);
    expect((await get('/revision')).body.data.today).toBe('2028-02-28');
  });
  it('converges competing review keys to one history entry and refuses exhausted card history', async () => {
    const m = await create(),
      keys = [randomUUID(), randomUUID()],
      before = await db.collection(`users/${users[0]!.uid}/revisionHistory`).count().get(),
      attempts = await Promise.all(
        keys.map((key) =>
          post(`/revision/${m.id}/review`, { expectedRevision: 0, rating: 'good' }, key),
        ),
      );
    expect(attempts.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(
      (await db.collection(`users/${users[0]!.uid}/revisionHistory`).count().get()).data().count,
    ).toBe(before.data().count + 1);
    const latest = (await get(`/study-materials/${m.id}`)).body.data as StudyMaterial;
    expect(latest.revision).toBe(1);
    await db.doc(`users/${users[0]!.uid}/studyMaterials/${m.id}`).update({
      schedule: {
        ...latest.schedule,
        reviews: 1000,
        dueOn: '2028-01-01',
        lastReviewedOn: '2028-01-01',
      },
    });
    expect(
      (await post(`/revision/${m.id}/review`, { expectedRevision: 1, rating: 'good' })).status,
    ).toBe(429);
  });
  it('denies direct client reads/writes of materials, schedules, receipts, history and reminders', async () => {
    const env = await initializeTestEnvironment({
      projectId: config.FIREBASE_PROJECT_ID,
      firestore: {
        ...emulatorAddress(config.FIRESTORE_EMULATOR_HOST),
        rules: readFileSync('infra/firebase/firestore.rules', 'utf8'),
      },
    });
    try {
      const client = env.authenticatedContext(users[0]!.uid).firestore();
      for (const collection of [
        'studyMaterials',
        'revisionOperations',
        'revisionHistory',
        'revisionNotifications',
        'private',
      ]) {
        const target = doc(client, `users/${users[0]!.uid}/${collection}/synthetic`);
        await assertFails(getDoc(target));
        await assertFails(setDoc(target, { score: 100, dueOn: '2000-01-01' }));
      }
    } finally {
      await env.cleanup();
    }
  });
  it('materializes opt-in reminders once under races and supports idempotent owner-only read state', async () => {
    await settings('UTC', false);
    expect((await post('/revision-reminders', {})).body.data.reason).toBe('disabled');
    expect((await post('/revision-reminders', { uid: 'other' })).status).toBe(400);
    await settings('UTC', true);
    const results = await Promise.all([
      post('/revision-reminders', {}),
      post('/revision-reminders', {}),
    ]);
    expect(results.filter((r) => r.body.data.created)).toHaveLength(1);
    const n = results.find((r) => r.body.data.created)!.body.data.notification;
    expect((await get('/notifications')).body.data).toHaveLength(1);
    expect((await get('/notifications', 1)).body.data).toEqual([]);
    const read = (user = 0, body: object = { read: true }) =>
      request(app)
        .patch(path + `/notifications/${n.id}`)
        .auth(users[user]!.token, { type: 'bearer' })
        .send(body);
    const first = await read();
    expect(first.status).toBe(200);
    expect((await read()).body.data.readAt).toBe(first.body.data.readAt);
    expect((await read(1)).status).toBe(404);
    expect((await read(0, { read: false })).status).toBe(400);
    at = new Date('2028-02-29T01:00:00Z');
    expect((await post('/revision-reminders', {})).body.data.reason).toBe('frequency-limit');
    at = new Date('2028-03-01T20:00:00Z');
    expect((await post('/revision-reminders', {})).body.data.created).toBe(true);
  });
  it('does not send empty reminders and caps notification retention without deleting review history', async () => {
    const other = revisionRepository(db, () => at);
    await other.settingsUpdate(users[1]!.uid, randomUUID(), 0, {
      timeZone: 'UTC',
      remindersEnabled: true,
    });
    expect(await other.materializeReminder(users[1]!.uid)).toEqual({
      created: false,
      reason: 'no-due-cards',
    });
    for (let i = 0; i < 31; i++) {
      at = new Date(at.getTime() + 86400000);
      await repo.materializeReminder(users[0]!.uid);
    }
    expect(await repo.notifications(users[0]!.uid)).toHaveLength(30);
    expect((await service.history(users[0]!.uid, {})).items.length).toBeGreaterThan(0);
  });
  it('deletes content with revision/ownership fences, safe retries and preserved content-free review metadata', async () => {
    const m = await create(),
      key = randomUUID(),
      del = (expectedRevision = 0, user = 0, k: string = key) =>
        request(app)
          .delete(path + `/study-materials/${m.id}`)
          .auth(users[user]!.token, { type: 'bearer' })
          .set('Idempotency-Key', k)
          .send({ expectedRevision });
    expect((await del(1)).status).toBe(409);
    expect((await del(0, 1)).status).toBe(404);
    expect((await del()).body.data.deleted).toBe(true);
    expect((await del()).status).toBe(200);
    expect((await get(`/study-materials/${m.id}`)).status).toBe(404);
    expect((await del(0, 0, randomUUID())).status).toBe(404);
    expect((await post('/study-materials', input(), m.id)).status).toBe(201);
    expect((await get(`/study-materials/${m.id}`)).status).toBe(404);
  });
  it('paginates bounded materials/history without cross-owner data and fails closed at storage limits', async () => {
    const uid = users[1]!.uid;
    const example = await create('flashcard', 1),
      batch = db.batch();
    for (let i = 0; i < 32; i++) {
      const id = randomUUID();
      batch.set(db.doc(`users/${uid}/studyMaterials/${id}`), { ...example, id });
      batch.set(db.doc(`users/${uid}/revisionHistory/${id}`), {
        id,
        materialId: example.id,
        reviewedAt: at.toISOString(),
        reviewedOn: '2028-01-01',
        timeZone: 'UTC',
        rating: 'good',
        intervalDays: 1,
        dueOn: '2028-01-02',
        materialRevision: 1,
        policyVersion: 'self-review-v1',
        evidenceType: 'self-reported-practice',
      });
    }
    await batch.commit();
    const page = (await get('/study-materials', 1)).body.data,
      next = (await get(`/study-materials?cursor=${page.nextCursor}`, 1)).body.data;
    expect(page.items).toHaveLength(30);
    expect(next.items).toHaveLength(3);
    expect(next.nextCursor).toBeNull();
    expect(new Set([...page.items, ...next.items].map((x: StudyMaterial) => x.id)).size).toBe(33);
    const history = (await get('/revision-history', 1)).body.data;
    expect(history.items).toHaveLength(30);
    expect(
      (await get(`/revision-history?cursor=${history.nextCursor}`, 1)).body.data.items,
    ).toHaveLength(2);
    await control(uid).update({ count: 300 });
    expect((await post('/study-materials', input(), randomUUID(), 1)).status).toBe(429);
    await control(uid).update({ count: 33, operations: 20000 });
    expect((await post('/study-materials', input(), randomUUID(), 1)).status).toBe(429);
    await control(uid).update({ operations: 0 });
    const overflow = db.batch();
    for (let i = 0; i < 268; i++) {
      const id = randomUUID();
      overflow.set(db.doc(`users/${uid}/studyMaterials/${id}`), { ...example, id });
    }
    await overflow.commit();
    expect((await get('/study-materials', 1)).status).toBe(503);
    await expect(service.materializeReminder(uid, {})).rejects.toMatchObject({
      code: 'REVISION_UNAVAILABLE',
    });
  });
});
