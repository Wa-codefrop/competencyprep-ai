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
import { mistakeSnapshot } from '../fixtures/mistakes.js';
import { attemptFixture } from '../fixtures/assessment-attempts.js';
import { checkpointSessionFixture } from '../fixtures/checkpoint-session.js';
import { memoryCurriculum } from '../fixtures/memory.js';
import { loadConfig } from '../../apps/api/src/config.js';
import { firebaseServices } from '../../apps/api/src/firebase.js';
import { createApp } from '../../apps/api/src/app.js';
import { attemptRepository } from '../../apps/api/src/assessments/attempt-repository.js';
import { checkpointSessionRepository } from '../../apps/api/src/assessments/checkpoint-session-repository.js';
import { attemptDigest } from '../../apps/api/src/assessments/attempt-policy.js';
import { assessmentRecordDigest as digest } from '../../apps/api/src/assessments/record-digest.js';
import { mistakeRepository } from '../../apps/api/src/revision/mistake-repository.js';
import { mistakeService } from '../../apps/api/src/revision/mistake-service.js';
import { mistakeSources } from '../../apps/api/src/revision/mistake-sources.js';
import { mistakeId } from '../../apps/api/src/revision/mistake-policy.js';
import type { ImportedMistake, MistakeSourceRef } from '@competencyprep/contracts';

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST)
  throw new Error('Use isolated local emulators.');
const config = loadConfig({ ...process.env, APP_ENV: 'test' }),
  services = firebaseServices(config),
  auth = getAuth(getApp(config.FIREBASE_PROJECT_ID)),
  db = getFirestore(getApp(config.FIREBASE_PROJECT_ID));
let clock = new Date('2028-01-01T10:00:00Z');
const attempts = attemptRepository(db, () => clock),
  sessions = checkpointSessionRepository(db, () => clock),
  repo = mistakeRepository(db, () => clock),
  loader = mistakeSources(attempts, sessions, { get: async () => memoryCurriculum() }),
  notebook = mistakeService(repo, loader),
  app = createApp({ config, ...services, mistakes: notebook, logger: pino({ level: 'silent' }) });
const users: { uid: string; token: string }[] = [];
const control = (index = 0) => db.doc(`users/${users[index]!.uid}/private/mistakeWorkspace`),
  target = (id: string, index = 0) => db.doc(`users/${users[index]!.uid}/assessmentMistakes/${id}`);
const get = (url: string, user = 0) =>
  request(app)
    .get('/api/v1' + url)
    .auth(users[user]!.token, { type: 'bearer' });
const post = (url: string, body: object, key: string = randomUUID(), user = 0) =>
  request(app)
    .post('/api/v1' + url)
    .auth(users[user]!.token, { type: 'bearer' })
    .set('Idempotency-Key', key)
    .send(body);
beforeAll(async () => {
  for (let i = 0; i < 3; i++) {
    const email = `mistake-${randomUUID()}@example.test`,
      created = await auth.createUser({ email, password: 'Synthetic-only!2026' }),
      signed = await fetch(
        `http://${config.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password: 'Synthetic-only!2026', returnSecureToken: true }),
        },
      );
    users.push({ uid: created.uid, token: ((await signed.json()) as { idToken: string }).idToken });
  }
});
afterAll(async () => {
  for (const user of users) {
    await auth.deleteUser(user.uid);
    await db.recursiveDelete(db.collection('users').doc(user.uid));
  }
});
async function paper(
  kind: MistakeSourceRef['kind'] = 'practice',
  selected: string[] | null = ['a'],
  uppercase = false,
) {
  const uid = users[0]!.uid,
    id = uppercase ? randomUUID().toUpperCase() : randomUUID();
  if (kind === 'practice') {
    const f = attemptFixture();
    await attempts.create(uid, id, attemptDigest(f.input), f.prepared);
    if (selected)
      await attempts.change(
        uid,
        id,
        'submit',
        {
          expectedRevision: 0,
          answers: [{ questionId: f.objective.question.id, selectedOptionIds: selected }],
        },
        randomUUID(),
      );
  } else {
    const f = checkpointSessionFixture();
    await sessions.create(uid, id, attemptDigest(f.input), f.prepared);
    if (selected)
      await sessions.change(
        uid,
        id,
        'submit',
        {
          expectedRevision: 0,
          answers: f.material.objective.map((q) => ({
            questionId: q.question.id,
            selectedOptionIds: selected,
          })),
        },
        randomUUID(),
      );
  }
  return { kind, id };
}
async function imported(): Promise<ImportedMistake> {
  const s = mistakeSnapshot();
  await repo.import(users[0]!.uid, randomUUID(), { kind: s.source.kind, id: s.source.id }, [s]);
  return repo.get(users[0]!.uid, mistakeId(s));
}
async function start(mistake: ImportedMistake) {
  const response = await post('/mistake-practice', { mistakeId: mistake.id });
  expect(response.status).toBe(201);
  return response.body.data.id as string;
}
describe('assessment-recorded mistake notebook and isolated objective retries', () => {
  it('requires authentication and strict identifiers/input without permitting source/key/grade assignment', async () => {
    for (const url of [
      '/mistakes',
      '/mistake-priorities',
      '/mistake-practice/active',
      '/mistake-practice/history',
    ])
      expect((await request(app).get('/api/v1' + url)).status).toBe(401);
    const source = await paper();
    for (const extra of [
      { uid: users[1]!.uid },
      { score: 100 },
      { snapshot: mistakeSnapshot() },
      { key: ['a'] },
    ])
      expect((await post('/mistake-imports', { source, ...extra })).status).toBe(400);
    expect((await post('/mistake-imports', { source }, 'invalid')).status).toBe(400);
    expect((await get('/mistakes?owner=foreign')).status).toBe(400);
    expect((await get('/mistake-practice/history?cursor=invalid')).status).toBe(400);
    const api = (await request(app).get('/api/v1/openapi.json')).body.paths;
    expect(api['/mistake-practice/{id}/submit'].post).toBeTruthy();
  });
  it('refuses active sources and cross-owner import, but materializes the original server deadline safely', async () => {
    const source = await paper('practice', null);
    const denied = await post('/mistake-imports', { source });
    expect(denied.status).toBe(409);
    expect(JSON.stringify(denied.body)).not.toContain('correctOptionIds');
    expect((await post('/mistake-imports', { source }, randomUUID(), 1)).status).toBe(404);
    clock = new Date(clock.getTime() + 61000);
    const result = await post('/mistake-imports', { source });
    expect(result.status).toBe(200);
    expect(result.body.data.imported).toBe(1);
    expect((await attempts.get(users[0]!.uid, source.id)).submissionReason).toBe('deadline');
  });
  it('imports wrong/unanswered objective entries once across UUIDs/races, preserves source bytes and excludes written questions', async () => {
    const source = await paper('practice', ['a'], true),
      key = randomUUID(),
      original = (
        await db.doc(`users/${users[0]!.uid}/assessmentAttemptResults/${source.id}`).get()
      ).data();
    const [a, b] = await Promise.all([
      post('/mistake-imports', { source }, key),
      post('/mistake-imports', { source }, randomUUID()),
    ]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(a.body.data.imported + b.body.data.imported).toBe(1);
    expect((await post('/mistake-imports', { source }, key)).body.data).toEqual(a.body.data);
    const record = (await notebook.list(users[0]!.uid, {})).items.find(
      (m) => m.snapshot.source.id === source.id,
    )!;
    expect(record.snapshot.original).toMatchObject({
      outcome: 'incorrect',
      selectedOptionIds: ['a'],
      correctOptionIds: ['b'],
    });
    expect(record.snapshot.source.id).toBe(source.id);
    expect(
      (await db.doc(`users/${users[0]!.uid}/assessmentAttemptResults/${source.id}`).get()).data(),
    ).toEqual(original);
    const receipt = (await db.doc(`users/${users[0]!.uid}/mistakeOperations/${key}`).get()).data();
    expect(JSON.stringify(receipt)).not.toContain('explanation');
    expect(JSON.stringify(receipt)).not.toContain(record.snapshot.question.prompt);
    const other = await paper();
    expect((await post('/mistake-imports', { source: other }, key)).status).toBe(409);
    const clean = await paper('practice', ['b']);
    expect((await post('/mistake-imports', { source: clean })).body.data).toMatchObject({
      imported: 0,
      existing: 0,
    });
  });
  it('imports approved checkpoint misses while leaving original result, evaluation and memory untouched', async () => {
    const source = await paper('checkpoint', []),
      before = (
        await db.doc(`users/${users[0]!.uid}/checkpointSessionSubmissions/${source.id}`).get()
      ).data();
    expect((await post('/mistake-imports', { source })).body.data.imported).toBe(5);
    expect(
      (
        await db.doc(`users/${users[0]!.uid}/checkpointSessionSubmissions/${source.id}`).get()
      ).data(),
    ).toEqual(before);
    expect((await db.collection(`users/${users[0]!.uid}/checkpointEvaluations`).get()).empty).toBe(
      true,
    );
    expect((await db.collection(`users/${users[0]!.uid}/memoryMaps`).get()).empty).toBe(true);
    const active = await paper('checkpoint', null);
    expect((await post('/mistake-imports', { source: active })).status).toBe(409);
    await sessions.change(
      users[0]!.uid,
      active.id,
      'submit',
      { expectedRevision: 0 },
      randomUUID(),
    );
  });
  it('fences annotations, searches private correction text and cannot overwrite original provenance or outcomes', async () => {
    const m = await imported(),
      patch = (body: object, key = randomUUID(), user = 0) =>
        request(app)
          .patch('/api/v1/mistakes/' + m.id)
          .auth(users[user]!.token, { type: 'bearer' })
          .set('Idempotency-Key', key)
          .send(body),
      body = {
        expectedRevision: 0,
        annotation: { note: 'PRIVATE_PERSONAL_CORRECTION: queue versus stack', bookmarked: true },
      },
      key = randomUUID();
    expect((await patch(body, key)).status).toBe(200);
    expect((await patch(body, key)).status).toBe(200);
    expect((await patch(body)).status).toBe(409);
    expect((await patch({ ...body, snapshot: {} })).status).toBe(400);
    expect((await patch({ ...body, expectedRevision: 1 }, randomUUID(), 1)).status).toBe(404);
    expect(
      (await get('/mistakes?q=private_personal_correction&bookmarked=true')).body.data.items.map(
        (x: ImportedMistake) => x.id,
      ),
    ).toContain(m.id);
    expect((await get('/mistakes?q=private_personal_correction', 1)).body.data.items).toEqual([]);
    expect((await repo.get(users[0]!.uid, m.id)).snapshot).toEqual(m.snapshot);
    expect(
      JSON.stringify(
        (await db.doc(`users/${users[0]!.uid}/mistakeOperations/${key}`).get()).data(),
      ),
    ).not.toContain('PRIVATE_PERSONAL_CORRECTION');
    expect(
      (await get('/mistakes?bookmarked=false')).body.data.items.some(
        (x: ImportedMistake) => x.id === m.id,
      ),
    ).toBe(false);
  });
  it('keeps keys hidden for an issued retry, validates selections and records a separate immutable result', async () => {
    const m = await imported(),
      startKey = randomUUID(),
      issued = await post('/mistake-practice', { mistakeId: m.id }, startKey),
      id = issued.body.data.id;
    expect((await post('/mistake-practice', { mistakeId: m.id }, startKey)).body.data).toEqual(
      issued.body.data,
    );
    const active = await get(`/mistake-practice/${id}`);
    expect(active.body.data.status).toBe('active');
    expect(JSON.stringify(active.body)).not.toContain('correctOptionIds');
    expect(JSON.stringify(active.body)).not.toContain('PRIVATE_MISTAKE_EXPLANATION');
    expect((await get('/mistake-practice/active')).body.data.id).toBe(id);
    expect((await get(`/mistake-practice/${id}`, 1)).status).toBe(404);
    expect(
      (
        await post(`/mistake-practice/${id}/submit`, {
          expectedRevision: 0,
          selectedOptionIds: ['foreign'],
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await post(`/mistake-practice/${id}/submit`, {
          expectedRevision: 0,
          selectedOptionIds: ['b', 'b'],
        })
      ).status,
    ).toBe(400);
    const key = randomUUID(),
      body = { expectedRevision: 0, selectedOptionIds: ['b'] };
    expect((await post(`/mistake-practice/${id}/submit`, body, key)).status).toBe(200);
    expect((await post(`/mistake-practice/${id}/submit`, body, key)).status).toBe(200);
    expect((await get(`/mistake-practice/${id}`)).body.data.result).toMatchObject({
      outcome: 'correct',
      selectedOptionIds: ['b'],
      correctOptionIds: ['b'],
      practiceOnly: true,
      masteryAwarded: false,
    });
    expect(
      (
        await post(
          `/mistake-practice/${id}/submit`,
          { expectedRevision: 0, selectedOptionIds: ['a'] },
          key,
        )
      ).status,
    ).toBe(409);
    expect((await post(`/mistake-practice/${id}/submit`, body)).status).toBe(409);
    expect((await get('/mistake-practice/active')).body.data).toBeNull();
    const saved = await repo.get(users[0]!.uid, m.id);
    expect(saved.practice).toMatchObject({ attempts: 1, correct: 1, lastOutcome: 'correct' });
    expect(saved.snapshot).toEqual(m.snapshot);
    expect((await db.collection(`users/${users[0]!.uid}/memoryMaps`).get()).empty).toBe(true);
  });
  it('converges start and submit races, supports cancellation/resumption and never increments statistics twice', async () => {
    const m = await imported(),
      starts = await Promise.all([
        post('/mistake-practice', { mistakeId: m.id }),
        post('/mistake-practice', { mistakeId: m.id }),
      ]);
    expect(starts.map((x) => x.status).sort()).toEqual([201, 409]);
    const id = starts.find((x) => x.status === 201)!.body.data.id,
      body = { expectedRevision: 0, selectedOptionIds: ['a'] };
    const submitted = await Promise.all([
      post(`/mistake-practice/${id}/submit`, body),
      post(`/mistake-practice/${id}/submit`, body),
    ]);
    expect(submitted.map((x) => x.status).sort()).toEqual([200, 409]);
    expect((await repo.get(users[0]!.uid, m.id)).practice).toMatchObject({
      attempts: 1,
      correct: 0,
      lastOutcome: 'incorrect',
    });
    const retry = await start(m),
      key = randomUUID();
    expect(
      (await post(`/mistake-practice/${retry}/cancel`, { expectedRevision: 0 }, key)).status,
    ).toBe(200);
    expect(
      (await post(`/mistake-practice/${retry}/cancel`, { expectedRevision: 0 }, key)).status,
    ).toBe(200);
    expect((await get(`/mistake-practice/${retry}`)).body.data).toMatchObject({
      status: 'cancelled',
      result: null,
    });
    expect((await repo.get(users[0]!.uid, m.id)).practice.attempts).toBe(1);
    const blank = await start(m);
    expect(
      (
        await post(`/mistake-practice/${blank}/submit`, {
          expectedRevision: 0,
          selectedOptionIds: [],
        })
      ).status,
    ).toBe(200);
    expect((await repo.get(users[0]!.uid, m.id)).practice.lastOutcome).toBe('unanswered');
  });
  it('reports recorded-miss priorities without inventing all-question accuracy and applies all list filters', async () => {
    const m = await imported();
    expect(
      (
        await get(
          `/mistakes?courseId=${m.snapshot.question.courseId}&topicId=${m.snapshot.question.topicId}&sourceKind=practice&practiceStatus=unpracticed`,
        )
      ).body.data.items.some((x: ImportedMistake) => x.id === m.id),
    ).toBe(true);
    for (const filter of ['courseId=missing', 'topicId=missing', 'q=missing-sentinel'])
      expect((await get('/mistakes?' + filter)).body.data.items).toEqual([]);
    expect(
      (await get('/mistakes?sourceKind=checkpoint')).body.data.items.every(
        (x: ImportedMistake) => x.snapshot.source.kind === 'checkpoint',
      ),
    ).toBe(true);
    expect(
      (await get('/mistakes?practiceStatus=answered-correctly')).body.data.items.every(
        (x: ImportedMistake) => x.practice.lastOutcome === 'correct',
      ),
    ).toBe(true);
    expect(
      (await get('/mistakes?practiceStatus=needs-practice')).body.data.items.every(
        (x: ImportedMistake) => x.practice.lastOutcome !== 'correct',
      ),
    ).toBe(true);
    const priorities = (await get('/mistake-priorities')).body.data;
    expect(priorities.items[0].recordedMisses).toBeGreaterThan(0);
    expect(priorities.basis).toContain('not all assessment questions');
    expect((await get('/mistake-priorities', 1)).body.data.items).toEqual([]);
  });
  it('fails closed on snapshot, retry, source-result and counter corruption without modifying original evidence', async () => {
    const m = await imported(),
      ref = target(m.id),
      before = (await ref.get()).data()!;
    await ref.update({ sourceHash: 'f'.repeat(64) });
    expect((await get(`/mistakes/${m.id}`)).status).toBe(503);
    await ref.set(before);
    const id = await start(m),
      practice = db.doc(`users/${users[0]!.uid}/mistakePractice/${id}`),
      original = (await practice.get()).data()!;
    await practice.update({ sourceHash: 'f'.repeat(64) });
    expect((await get(`/mistake-practice/${id}`)).status).toBe(503);
    await practice.set(original);
    await post(`/mistake-practice/${id}/submit`, { expectedRevision: 0, selectedOptionIds: ['b'] });
    const closed = (await practice.get()).data()!;
    await practice.update({ 'value.result.outcome': 'incorrect' });
    expect((await get(`/mistake-practice/${id}`)).status).toBe(503);
    await practice.set(closed);
    const s = await paper(),
      result = db.doc(`users/${users[0]!.uid}/assessmentAttemptResults/${s.id}`),
      saved = (await result.get()).data()!;
    await result.update({ 'result.objective.correct': 99 });
    expect((await post('/mistake-imports', { source: s })).status).toBe(503);
    await result.set(saved);
    const quota = (await control().get()).data()!;
    await control().update({ activeId: id });
    expect((await get('/mistake-practice/active')).status).toBe(503);
    await control().set(quota);
    await control().update({ count: -1 });
    expect((await post('/mistake-practice', { mistakeId: m.id })).status).toBe(503);
    await control().set(quota);
  });
  it('bounds imports atomically, rejects duplicate/conflicting source rows, and enforces operation/practice capacity', async () => {
    const uid = users[2]!.uid,
      s = mistakeSnapshot(),
      source = { kind: s.source.kind, id: s.source.id };
    await repo.import(uid, randomUUID(), source, [s]);
    await expect(repo.import(uid, randomUUID(), source, [s, s])).rejects.toMatchObject({
      status: 503,
    });
    await expect(
      repo.import(uid, randomUUID(), { ...source, id: randomUUID() }, [s]),
    ).rejects.toMatchObject({ status: 503 });
    await expect(
      repo.import(uid, randomUUID(), source, [
        { ...s, original: { ...s.original, explanation: 'Changed pinned source text' } },
      ]),
    ).rejects.toMatchObject({ status: 503 });
    await control(2).update({ count: 1000 });
    const other = mistakeSnapshot();
    await expect(
      repo.import(uid, randomUUID(), { kind: other.source.kind, id: other.source.id }, [other]),
    ).rejects.toMatchObject({ status: 429 });
    expect((await repo.import(uid, randomUUID(), source, [s])).existing).toBe(1);
    await control(2).update({ count: 1, attempts: 5000 });
    await expect(repo.start(uid, randomUUID(), mistakeId(s))).rejects.toMatchObject({
      status: 429,
    });
    await control(2).update({ attempts: 0, operations: 20000 });
    await expect(repo.start(uid, randomUUID(), mistakeId(s))).rejects.toMatchObject({
      status: 429,
    });
  });
  it('paginates notebook/history with fixed limits and rejects over-bound stored collections', async () => {
    const uid = users[1]!.uid,
      snapshot = mistakeSnapshot(),
      ref = { kind: snapshot.source.kind, id: snapshot.source.id },
      rows = Array.from({ length: 32 }, () => ({
        ...snapshot,
        question: { ...snapshot.question, id: `question-${randomUUID()}` },
      }));
    await repo.import(uid, randomUUID(), ref, rows);
    const first = (await get('/mistakes', 1)).body.data,
      second = (await get('/mistakes?cursor=' + first.nextCursor, 1)).body.data;
    expect(first.items).toHaveLength(30);
    expect(second.items).toHaveLength(2);
    expect(second.nextCursor).toBeNull();
    for (const row of rows) {
      const id = randomUUID();
      await repo.start(uid, id, mistakeId(row));
      await repo.finish(uid, id, randomUUID(), 'cancel', 0, []);
    }
    const history = (await get('/mistake-practice/history', 1)).body.data;
    expect(history.items).toHaveLength(30);
    expect(
      (await get('/mistake-practice/history?cursor=' + history.nextCursor, 1)).body.data.items,
    ).toHaveLength(2);
    const template = await repo.get(uid, mistakeId(rows[0]!));
    for (let offset = 0; offset < 969; offset += 400) {
      const batch = db.batch();
      for (let i = offset; i < Math.min(969, offset + 400); i++) {
        const s = {
            ...template.snapshot,
            question: { ...template.snapshot.question, id: `extra-${i}` },
          },
          id = mistakeId(s);
        batch.set(db.doc(`users/${uid}/assessmentMistakes/${id}`), {
          value: { ...template, id, snapshot: s },
          sourceHash: digest(s),
        });
      }
      await batch.commit();
    }
    expect((await get('/mistakes', 1)).status).toBe(503);
  });
  it('denies direct client notebook/retry/receipt/counter access even to the owner', async () => {
    const env = await initializeTestEnvironment({
      projectId: config.FIREBASE_PROJECT_ID,
      firestore: {
        ...emulatorAddress(config.FIRESTORE_EMULATOR_HOST),
        rules: readFileSync('infra/firebase/firestore.rules', 'utf8'),
      },
    });
    try {
      const client = env.authenticatedContext(users[0]!.uid).firestore();
      for (const name of [
        'assessmentMistakes',
        'mistakePractice',
        'mistakeOperations',
        'private',
      ]) {
        const ref = doc(client, `users/${users[0]!.uid}/${name}/synthetic`);
        await assertFails(getDoc(ref));
        await assertFails(setDoc(ref, { outcome: 'correct' }));
      }
    } finally {
      await env.cleanup();
    }
  });
  it('keeps curriculum versions separate and orders/caps priorities across diverse topic histories', async () => {
    const uid = users[2]!.uid,
      batch = db.batch(),
      template = mistakeSnapshot();
    for (let group = 0; group < 26; group++) {
      const count = group === 0 || group === 2 || group === 3 ? 3 : group === 1 ? 4 : 1,
        correct = group === 1 ? 2 : group === 2 || group === 3 ? 1 : 0;
      for (let n = 0; n < count; n++) {
        const snapshot = {
            ...template,
            source: {
              ...template.source,
              id: randomUUID(),
              curriculum: { ...template.source.curriculum, version: `v-priority-${group}` },
            },
          },
          id = mistakeId(snapshot),
          value = {
            id,
            revision: 0,
            importedAt: clock.toISOString(),
            snapshot,
            annotation: { note: '', bookmarked: false },
            practice:
              n < correct
                ? { attempts: 1, correct: 1, lastAt: clock.toISOString(), lastOutcome: 'correct' }
                : { attempts: 0, correct: 0, lastAt: null, lastOutcome: null },
          };
        batch.set(db.doc(`users/${uid}/assessmentMistakes/${id}`), {
          value,
          sourceHash: digest(snapshot),
        });
      }
    }
    await batch.commit();
    const priorities = await notebook.priorities(uid);
    expect(priorities.items).toHaveLength(20);
    expect(priorities.topicCount).toBe(27);
    expect(priorities.items[0]).toMatchObject({
      curriculum: { version: 'v-priority-0' },
      awaitingCorrectRetry: 3,
    });
    expect(priorities.items[1]).toMatchObject({
      curriculum: { version: 'v-priority-1' },
      recordedMisses: 4,
      awaitingCorrectRetry: 2,
    });
    expect(priorities.items.slice(2, 4).map((x) => x.curriculum.version)).toEqual([
      'v-priority-2',
      'v-priority-3',
    ]);
    expect((await notebook.priorities(uid)).items).toEqual(priorities.items);
  });
});
