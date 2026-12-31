import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { randomUUID, createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import request from 'supertest';
import pino from 'pino';
import { getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import {
  initializeTestEnvironment,
  assertFails,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { createApp } from '../../apps/api/src/app.js';
import { firebaseServices } from '../../apps/api/src/firebase.js';
import { loadConfig } from '../../apps/api/src/config.js';
import {
  assessmentBankRepository,
  assessmentResourceId,
} from '../../apps/api/src/assessments/bank-repository.js';
import { assessmentBankService } from '../../apps/api/src/assessments/bank-service.js';
import { assessmentAttemptService } from '../../apps/api/src/assessments/attempt-service.js';
import { attemptRepository } from '../../apps/api/src/assessments/attempt-repository.js';
import { nsctBlueprint } from '../../apps/api/src/assessments/blueprint.js';
import { nsctCurriculum } from '../../apps/api/src/learning/curricula.js';
import { normalizedAssessmentText, type AttemptView } from '../../packages/contracts/src/index.js';
import type { Identity } from '../../apps/api/src/domain.js';
import { attemptFixture } from '../fixtures/assessment-attempts.js';
import {
  objectivePublication,
  rubricPublication,
  subjectivePublication,
  bankPublication,
  assessmentCurriculum,
} from '../fixtures/assessment-publications.js';
import { attemptNow } from '../fixtures/assessment-attempts.js';
import { emulatorAddress } from '../fixtures/emulators.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Use isolated emulators.');
const config = loadConfig({ ...process.env, APP_ENV: 'test' }),
  services = firebaseServices(config);
const db = getFirestore(getApp(config.FIREBASE_PROJECT_ID)),
  auth = getAuth(getApp(config.FIREBASE_PROJECT_ID));
const users: { uid: string; token: string }[] = [],
  cleanup = new Set<string>();
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const catalogue = {
  ...services.catalogue,
  get: async (id: string, version: string) =>
    id === 'synthetic-memory'
      ? { ...assessmentCurriculum(), version }
      : services.catalogue.get(id, version),
};
const banks = assessmentBankRepository(db, () => new Date('2026-12-05T09:00:00Z')),
  publisher = assessmentBankService(banks, catalogue);
let editor: Identity, rules: RulesTestEnvironment;
let basicBank: ReturnType<typeof bankPublication>;
let objective: ReturnType<typeof objectivePublication>,
  multiple: ReturnType<typeof objectivePublication>,
  tf: ReturnType<typeof objectivePublication>;
let subjective: ReturnType<typeof subjectivePublication>;
async function user(verified = true, capabilities: string[] = []) {
  const email = `attempt-${randomUUID()}@example.test`,
    u = await auth.createUser({ email, password: 'Synthetic-only!2026', emailVerified: verified });
  if (capabilities.length) await auth.setCustomUserClaims(u.uid, { capabilities });
  const response = await fetch(
    `http://${config.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'Synthetic-only!2026', returnSecureToken: true }),
    },
  );
  const entry = { uid: u.uid, token: ((await response.json()) as { idToken: string }).idToken };
  users.push(entry);
  return entry;
}
type PublicationBody = Parameters<typeof publisher.publishQuestion>[1];
async function publish(kind: 'question' | 'rubric' | 'bank', body: object) {
  const value = body as ReturnType<typeof objectivePublication> &
    ReturnType<typeof rubricPublication> &
    ReturnType<typeof bankPublication>;
  const reference = kind === 'question' ? value.question : kind === 'rubric' ? value.rubric : value;
  const collection =
    kind === 'question'
      ? 'questionVersions'
      : kind === 'rubric'
        ? 'assessmentRubricVersions'
        : 'assessmentBankVersions';
  cleanup.add(`${collection}/${assessmentResourceId(reference)}`);
  const key = randomUUID();
  cleanup.add(`assessmentPublicationRequests/${hash([editor.uid, key])}`);
  if (kind === 'question') {
    cleanup.add(`answerKeys/${assessmentResourceId(reference)}`);
    cleanup.add(
      `assessmentPromptClaims/${hash([value.curriculum.id, value.curriculum.version, normalizedAssessmentText(value.question.prompt)])}`,
    );
    return publisher.publishQuestion(editor, body as PublicationBody, randomUUID(), key);
  }
  return kind === 'rubric'
    ? publisher.publishRubric(editor, body, randomUUID(), key)
    : publisher.publishBank(editor, body, randomUUID(), key);
}
beforeAll(async () => {
  rules = await initializeTestEnvironment({
    projectId: config.FIREBASE_PROJECT_ID,
    firestore: {
      ...emulatorAddress(config.FIRESTORE_EMULATOR_HOST),
      rules: readFileSync('infra/firebase/firestore.rules', 'utf8'),
    },
  });
  const u = await user(true, ['assessment:publish']);
  editor = {
    uid: u.uid,
    email: 'synthetic-editor@example.test',
    emailVerified: true,
    displayName: 'Synthetic editor',
    authTime: 0,
    capabilities: ['assessment:publish'],
  };
  objective = objectivePublication();
  multiple = objectivePublication();
  tf = objectivePublication();
  multiple = { ...multiple, question: { ...multiple.question, kind: 'multiple' }, key: ['a', 'b'] };
  tf = {
    ...tf,
    question: {
      ...tf.question,
      kind: 'true-false',
      topicId: 'topic-2',
      options: [
        { id: 'a', text: 'True' },
        { id: 'b', text: 'False' },
      ],
    },
  };
  const rubric = rubricPublication();
  await publish('rubric', rubric);
  subjective = subjectivePublication(rubric.rubric);
  for (const q of [objective, multiple, tf, subjective]) await publish('question', q);
  basicBank = bankPublication([
    objective.question,
    multiple.question,
    tf.question,
    subjective.question,
  ]);
  await publish('bank', basicBank);
});
afterAll(async () => {
  for (const u of users) {
    await db.recursiveDelete(db.collection('users').doc(u.uid));
    await auth.deleteUser(u.uid);
  }
  for (const audit of (await db.collection('auditEvents').where('actorId', '==', editor.uid).get())
    .docs)
    cleanup.add(audit.ref.path);
  await Promise.all([...cleanup].map((path) => db.doc(path).delete()));
  await rules.cleanup();
});
async function fixture(verified = true, capabilities: string[] = []) {
  const owner = await user(verified, capabilities);
  let clock = new Date(attemptNow);
  const now = () => clock;
  const repo = attemptRepository(db, now),
    service = assessmentAttemptService(repo, banks, catalogue);
  const app = createApp({
    config,
    ...services,
    assessmentAttempts: service,
    logger: pino({ level: 'silent' }),
  });
  const body = {
    mode: 'practice',
    bank: { id: basicBank.id, version: 'v1' },
    questionCount: 4,
    durationMinutes: 1,
    wrongAnswerPenaltyBps: 2500,
  };
  const post = (path: string, body: object, key: string = randomUUID(), target = app) =>
    request(target)
      .post(`/api/v1${path}`)
      .auth(owner.token, { type: 'bearer' })
      .set('Idempotency-Key', key)
      .send(body);
  const create = (input: object = body, key: string = randomUUID(), target = app) =>
    post('/assessment-attempts', input, key, target);
  const get = (path: string, target = app) =>
    request(target).get(`/api/v1${path}`).auth(owner.token, { type: 'bearer' });
  const save = (id: string, input: object, key: string = randomUUID(), target = app) =>
    request(target)
      .put(`/api/v1/assessment-attempts/${id}/responses`)
      .auth(owner.token, { type: 'bearer' })
      .set('Idempotency-Key', key)
      .send(input);
  const submit = (id: string, input: object, key: string = randomUUID(), target = app) =>
    post(`/assessment-attempts/${id}/submit`, input, key, target);
  const replica = () =>
    createApp({
      config,
      ...services,
      assessmentAttempts: assessmentAttemptService(attemptRepository(db, now), banks, catalogue),
      logger: pino({ level: 'silent' }),
    });
  const record = (id: string) => db.doc(`users/${owner.uid}/assessmentAttempts/${id}`);
  const quota = db.doc(`users/${owner.uid}/private/assessmentAttemptQuota`);
  return {
    app,
    owner,
    body,
    repo,
    service,
    now,
    advance: (ms: number) => {
      clock = new Date(clock.getTime() + ms);
    },
    create,
    post,
    get,
    save,
    submit,
    replica,
    record,
    quota,
  };
}
async function issued(f: Awaited<ReturnType<typeof fixture>>, body: object = f.body) {
  const response = await f.create(body);
  expect(response.status).toBe(201);
  return response.body.data as AttemptView;
}
const path = (id: string) => `/assessment-attempts/${id}`;
async function submittedEvents(f: Awaited<ReturnType<typeof fixture>>, id: string) {
  return (await f.record(id).collection('events').where('action', '==', 'submitted').get()).size;
}

describe('owner-bound timed attempts and immutable submission', () => {
  it('requires authentication/verified creation and rejects privileged creation fields', async () => {
    const f = await fixture(false);
    expect((await request(f.app).get('/api/v1/assessment-attempts')).status).toBe(401);
    expect((await request(f.app).post('/api/v1/assessment-attempts').send(f.body)).status).toBe(
      401,
    );
    expect((await f.create()).status).toBe(403);
    const verified = await fixture();
    for (const patch of [
      { ownerUid: f.owner.uid },
      { score: 100 },
      { deadlineAt: '2099-01-01T00:00:00Z' },
      { seed: 'x' },
    ])
      expect((await verified.create({ ...verified.body, ...patch })).status).toBe(400);
    expect((await verified.create(verified.body, 'invalid')).status).toBe(400);
    expect(
      (
        await request(verified.app)
          .post('/api/v1/assessment-attempts')
          .auth(verified.owner.token, { type: 'bearer' })
          .send(verified.body)
      ).status,
    ).toBe(400);
  });
  it('issues pinned mixed questions/rubrics with separate private keys and no active result leakage', async () => {
    const f = await fixture(),
      state = await issued(f);
    expect(state.questions).toHaveLength(4);
    expect(state.rubrics).toHaveLength(1);
    expect(state.deadlineAt).toBe(new Date(attemptNow.getTime() + 60000).toISOString());
    expect(state.result).toBeNull();
    expect(state.masteryEligible).toBe(false);
    for (const field of [
      '"key"',
      '"explanation"',
      '"reviewerUid"',
      '"seed"',
      '"keysHash"',
      '"paperHash"',
    ])
      expect(JSON.stringify(state)).not.toContain(field);
    const keyDoc = await db.doc(`users/${f.owner.uid}/assessmentAttemptKeys/${state.id}`).get();
    expect(keyDoc.data()!.keys).toHaveLength(3);
    const response = await f.get(path(state.id));
    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.data.questions).toEqual(state.questions);
  });
  it('replays creation without rebuilding/restarting and binds UUID to exact settings', async () => {
    const f = await fixture(),
      id = randomUUID(),
      first = await f.create(f.body, id);
    f.advance(5000);
    const retry = await f.create(f.body, id);
    expect(retry.status).toBe(200);
    expect(retry.body.data.deadlineAt).toBe(first.body.data.deadlineAt);
    expect(retry.body.data.questions).toEqual(first.body.data.questions);
    expect((await f.create({ ...f.body, durationMinutes: 2 }, id)).body.error.code).toBe(
      'IDEMPOTENCY_CONFLICT',
    );
    expect((await f.quota.get()).data()!.count).toBe(1);
  });
  it('keeps one active attempt per owner and isolates the same UUID between owners', async () => {
    const first = await fixture(),
      other = await fixture(),
      id = randomUUID();
    expect((await first.create(first.body, id)).status).toBe(201);
    expect((await first.create()).body.error.code).toBe('ACTIVE_ATTEMPT');
    expect((await other.create(other.body, id)).status).toBe(201);
    expect((await first.quota.get()).data()!.count).toBe(1);
  });
  it('persists response/flag patches and exact retries without resetting deadlines or revision', async () => {
    const f = await fixture(),
      state = await issued(f),
      key = randomUUID();
    const patch = {
      expectedRevision: 0,
      answers: [
        { questionId: objective.question.id, selectedOptionIds: ['b'] },
        { questionId: subjective.question.id, text: '  exact evidence\n' },
      ],
      flaggedQuestionIds: [objective.question.id],
    };
    const first = await f.save(state.id, patch, key);
    expect(first.status).toBe(200);
    expect(first.body.data.revision).toBe(1);
    expect((await f.save(state.id, patch, key)).body.data.revision).toBe(1);
    expect(
      (await f.save(state.id, { ...patch, flaggedQuestionIds: [] }, key)).body.error.code,
    ).toBe('IDEMPOTENCY_CONFLICT');
    const reload = (await f.get(path(state.id))).body.data as AttemptView;
    expect(reload.answers.find((a) => 'text' in a)).toEqual({
      questionId: subjective.question.id,
      text: '  exact evidence\n',
    });
    expect(reload.deadlineAt).toBe(state.deadlineAt);
    expect(reload.flaggedQuestionIds).toEqual([objective.question.id]);
    expect(reload.result).toBeNull();
  });
  it('rejects invalid response/flag IDs, incompatible types and revision/score tampering', async () => {
    const f = await fixture(),
      state = await issued(f);
    const invalid = [
      { answers: [{ questionId: 'unknown', selectedOptionIds: [] }] },
      { answers: [{ questionId: objective.question.id, selectedOptionIds: ['unknown'] }] },
      { answers: [{ questionId: objective.question.id, selectedOptionIds: ['a', 'b'] }] },
      { answers: [{ questionId: objective.question.id, text: 'Wrong type' }] },
      { answers: [{ questionId: subjective.question.id, selectedOptionIds: ['a'] }] },
      { flaggedQuestionIds: ['unknown'] },
      { flaggedQuestionIds: ['x', 'x'] },
      { score: 100 },
      {},
    ];
    for (const patch of invalid)
      expect((await f.save(state.id, { expectedRevision: 0, ...patch })).status).toBe(400);
    expect(
      (await f.save(state.id, { expectedRevision: 1, flaggedQuestionIds: [] })).body.error.code,
    ).toBe('REVISION_CONFLICT');
    expect(
      (await f.save(state.id, { expectedRevision: 0, flaggedQuestionIds: [] }, 'invalid')).status,
    ).toBe(400);
    expect((await f.get(path(state.id))).body.data.revision).toBe(0);
  });
  it('replays old save operations as current state and rejects action/UUID rebinding', async () => {
    const f = await fixture(),
      state = await issued(f),
      key = randomUUID(),
      patch = { expectedRevision: 0, flaggedQuestionIds: [] };
    expect((await f.save(state.id, patch, key)).status).toBe(200);
    expect(
      (await f.save(state.id, { expectedRevision: 1, flaggedQuestionIds: [objective.question.id] }))
        .status,
    ).toBe(200);
    expect((await f.save(state.id, patch, key)).body.data.revision).toBe(2);
    expect((await f.submit(state.id, { expectedRevision: 2 }, key)).body.error.code).toBe(
      'IDEMPOTENCY_CONFLICT',
    );
    f.advance(60000);
    expect((await f.save(state.id, patch, key)).body.data.status).toBe('submitted');
    expect(await submittedEvents(f, state.id)).toBe(1);
  });
  it('submits final answers atomically, grades objectives and leaves subjective marks pending', async () => {
    const f = await fixture(),
      state = await issued(f);
    f.advance(15000);
    const response = await f.submit(state.id, {
      expectedRevision: 0,
      answers: [
        { questionId: objective.question.id, selectedOptionIds: ['b'] },
        { questionId: multiple.question.id, selectedOptionIds: ['a'] },
        { questionId: subjective.question.id, text: 'A practical explanation.' },
      ],
    });
    expect(response.status).toBe(200);
    const result = (response.body.data as AttemptView).result!;
    expect(result.objective).toMatchObject({
      earnedUnits: 7500,
      possibleUnits: 30000,
      percentage: 25,
      correct: 1,
      incorrect: 1,
      unanswered: 1,
    });
    expect(result.objective.byCourse[0]!.percentage).toBe(25);
    expect(result.objective.byTopic).toHaveLength(2);
    expect(result.pendingSubjectiveCount).toBe(1);
    expect(result.elapsedSeconds).toBe(15);
    expect(result.masteryAwarded).toBe(false);
    expect(
      result.questions.find((q) => q.questionId === objective.question.id)!.correctOptionIds,
    ).toEqual(['b']);
    expect(
      result.questions.find((q) => q.questionId === subjective.question.id)!.earnedUnits,
    ).toBeNull();
    expect((await f.quota.get()).data()!.activeId).toBeNull();
    expect(await submittedEvents(f, state.id)).toBe(1);
  });
  it('keeps manual submission/result immutable across retries and competing new operation IDs', async () => {
    const f = await fixture(),
      state = await issued(f),
      key = randomUUID(),
      payload = { expectedRevision: 0 };
    const first = await f.submit(state.id, payload, key);
    expect((await f.submit(state.id, payload, key)).body.data.result).toEqual(
      first.body.data.result,
    );
    expect((await f.submit(state.id, payload)).status).toBe(200);
    expect((await f.submit(state.id, { expectedRevision: 1 }, key)).body.error.code).toBe(
      'IDEMPOTENCY_CONFLICT',
    );
    expect(
      (
        await f.submit(state.id, {
          expectedRevision: 1,
          answers: [{ questionId: objective.question.id, selectedOptionIds: ['b'] }],
        })
      ).status,
    ).toBe(409);
    expect((await f.save(state.id, { expectedRevision: 1, flaggedQuestionIds: [] })).status).toBe(
      409,
    );
    expect(await submittedEvents(f, state.id)).toBe(1);
    expect((await f.create()).status).toBe(201);
    expect((await f.get(path(state.id))).body.data.result).toEqual(first.body.data.result);
  });
  it('materializes expiry exactly at the fixed deadline using only previously accepted responses', async () => {
    const f = await fixture(),
      state = await issued(f);
    await f.save(state.id, {
      expectedRevision: 0,
      answers: [{ questionId: objective.question.id, selectedOptionIds: ['a'] }],
      flaggedQuestionIds: [objective.question.id],
    });
    f.advance(3600000);
    const response = (await f.get(path(state.id))).body.data as AttemptView;
    expect(response.submissionReason).toBe('deadline');
    expect(response.submittedAt).toBe(state.deadlineAt);
    expect(response.result!.elapsedSeconds).toBe(60);
    expect(response.result!.objective.incorrect).toBe(1);
    expect(response.flaggedQuestionIds).toEqual([objective.question.id]);
    expect(await submittedEvents(f, state.id)).toBe(1);
  });
  it('commits deadline submission even when a late save is rejected', async () => {
    const f = await fixture(),
      state = await issued(f);
    f.advance(60000);
    const late = await f.save(state.id, {
      expectedRevision: 0,
      answers: [{ questionId: objective.question.id, selectedOptionIds: ['b'] }],
    });
    expect(late.status).toBe(409);
    const result = (await f.get(path(state.id))).body.data as AttemptView;
    expect(result.status).toBe('submitted');
    expect(result.answers).toEqual([]);
    expect(result.result!.objective.unanswered).toBe(3);
    expect(await submittedEvents(f, state.id)).toBe(1);
  });
  it('converges manual/automatic submission races across independent repository instances', async () => {
    const f = await fixture(),
      state = await issued(f);
    f.advance(60000);
    const replica = f.replica();
    const [first, second] = await Promise.all([
      f.get(path(state.id)),
      f.submit(
        state.id,
        {
          expectedRevision: 0,
          answers: [{ questionId: objective.question.id, selectedOptionIds: ['b'] }],
        },
        randomUUID(),
        replica,
      ),
    ]);
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(first.body.data.result).toEqual(second.body.data.result);
    expect(second.body.data.answers).toEqual([]);
    expect(await submittedEvents(f, state.id)).toBe(1);
  });
  it('uses optimistic revisions for simultaneous saves and save/submit races', async () => {
    const f = await fixture(),
      state = await issued(f),
      replica = f.replica();
    const saved = await Promise.all([
      f.save(state.id, { expectedRevision: 0, flaggedQuestionIds: [] }),
      f.save(
        state.id,
        { expectedRevision: 0, flaggedQuestionIds: [objective.question.id] },
        randomUUID(),
        replica,
      ),
    ]);
    expect(saved.map((r) => r.status).sort()).toEqual([200, 409]);
    const raced = await Promise.all([
      f.save(state.id, { expectedRevision: 1, flaggedQuestionIds: [] }),
      f.submit(state.id, { expectedRevision: 1 }, randomUUID(), replica),
    ]);
    expect(raced.map((r) => r.status).sort()).toEqual([200, 409]);
    let current = (await f.get(path(state.id))).body.data as AttemptView;
    if (current.status === 'active')
      current = (await f.submit(state.id, { expectedRevision: current.revision })).body.data;
    expect(current.status).toBe('submitted');
    expect(await submittedEvents(f, state.id)).toBe(1);
  });
  it('issues one attempt/quota/event under simultaneous creation retries', async () => {
    const f = await fixture(),
      id = randomUUID(),
      replica = f.replica();
    const results = await Promise.all([f.create(f.body, id), f.create(f.body, id, replica)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 201]);
    expect((await f.quota.get()).data()!.count).toBe(1);
    expect((await f.record(id).collection('events').get()).size).toBe(1);
  });
  it('recognizes a creation winner that commits between the first lookup and active-pointer read', async () => {
    const f = await fixture(),
      id = randomUUID();
    let firstLookup = true;
    const interleaved = {
      ...f.repo,
      created: async (uid: string, attemptId: string, hash: string) => {
        const existing = await f.repo.created(uid, attemptId, hash);
        if (firstLookup && !existing) {
          firstLookup = false;
          expect((await f.create(f.body, id)).status).toBe(201);
        }
        return existing;
      },
    };
    const replica = createApp({
      config,
      ...services,
      assessmentAttempts: assessmentAttemptService(interleaved, banks, catalogue),
      logger: pino({ level: 'silent' }),
    });
    expect((await f.create(f.body, id, replica)).status).toBe(200);
    expect((await f.quota.get()).data()!.count).toBe(1);
  });
  it('rejects invalid or mismatched immutable curriculum data before issuing any attempt', async () => {
    const f = await fixture();
    const missingTopic = assessmentCurriculum().courses.map((course) => ({
      ...course,
      topics: course.topics.filter((topic) => topic.id !== 'topic-1'),
    }));
    for (const patch of [
      { id: 'wrong-source' },
      { version: 'wrong-version' },
      { courses: [] },
      { courses: missingTopic },
    ]) {
      const broken = { ...catalogue, get: async () => ({ ...assessmentCurriculum(), ...patch }) };
      const target = createApp({
        config,
        ...services,
        assessmentAttempts: assessmentAttemptService(f.repo, banks, broken),
        logger: pino({ level: 'silent' }),
      });
      const response = await f.create(f.body, randomUUID(), target);
      expect(response.status).toBe(503);
      expect(response.body.error.code).toBe('ASSESSMENT_DATA_INVALID');
    }
    expect((await f.quota.get()).exists).toBe(false);
  });
  it('permits only one winner when different creation UUIDs race', async () => {
    const f = await fixture(),
      replica = f.replica();
    const responses = await Promise.all([f.create(), f.create(f.body, randomUUID(), replica)]);
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await f.quota.get()).data()!.count).toBe(1);
  });
  it('expires the previous attempt before starting another and preserves old results', async () => {
    const f = await fixture(),
      old = await issued(f);
    f.advance(60001);
    const next = await issued(f);
    expect(next.id).not.toBe(old.id);
    const history = (await f.get(path(old.id))).body.data as AttemptView;
    expect(history.submissionReason).toBe('deadline');
    expect((await f.quota.get()).data()!.activeId).toBe(next.id);
    expect((await f.quota.get()).data()!.count).toBe(2);
  });
  it('scopes history and cursors to the owner and returns summaries without question material', async () => {
    const f = await fixture();
    for (let index = 0; index < 2; index++) {
      const state = await issued(f);
      await f.submit(state.id, { expectedRevision: 0 });
    }
    const page = (await f.get('/assessment-attempts?limit=1')).body.data;
    expect(page.items).toHaveLength(1);
    expect(page.nextCursor).toBeTypeOf('string');
    expect(JSON.stringify(page)).not.toContain('"questions"');
    expect(JSON.stringify(page)).not.toContain('"answers"');
    const second = (await f.get(`/assessment-attempts?limit=1&cursor=${page.nextCursor}`)).body
      .data;
    expect(second.items[0].id).not.toBe(page.items[0].id);
    expect(second.nextCursor).toBeNull();
    const other = await fixture();
    expect((await other.get(`/assessment-attempts?cursor=${page.nextCursor}`)).status).toBe(400);
    for (const query of ['limit=0', 'limit=21', 'ownerUid=other', 'cursor=garbage'])
      expect((await f.get(`/assessment-attempts?${query}`)).status).toBe(400);
    const active = await issued(f);
    f.advance(60000);
    const listed = (await f.get('/assessment-attempts')).body.data.items.find(
      (item: { id: string }) => item.id === active.id,
    );
    expect(listed.status).toBe('submitted');
  });
  it('returns 404 across owners, including privileged identities, for private read/save/submit', async () => {
    const f = await fixture(),
      state = await issued(f),
      other = await fixture(true, ['assessment:publish']);
    expect((await other.get(path(state.id))).status).toBe(404);
    expect(
      (await other.save(state.id, { expectedRevision: 0, flaggedQuestionIds: [] })).status,
    ).toBe(404);
    expect((await other.submit(state.id, { expectedRevision: 0 })).status).toBe(404);
    expect((await f.get(path('invalid'))).status).toBe(400);
  });
  it('enforces saved/update limits while allowing immutable replay and final submission', async () => {
    const f = await fixture();
    await f.quota.set({ count: 100, activeId: null });
    expect((await f.create()).body.error.code).toBe('ATTEMPT_LIMIT');
    await f.quota.delete();
    const id = randomUUID(),
      response = await f.create(f.body, id);
    expect(response.status).toBe(201);
    await f.record(id).update({ 'state.revision': 1000 });
    expect(
      (await f.save(id, { expectedRevision: 1000, flaggedQuestionIds: [] })).body.error.code,
    ).toBe('ATTEMPT_UPDATE_LIMIT');
    expect((await f.submit(id, { expectedRevision: 1000 })).body.data.revision).toBe(1001);
    await f.quota.update({ count: 100 });
    expect((await f.create(f.body, id)).status).toBe(200);
  });
  it('fails closed on corrupt quota/pointers and mismatched immutable snapshot content', async () => {
    const f = await fixture();
    await f.quota.set({ count: -1, activeId: null });
    expect((await f.create()).status).toBe(503);
    await f.quota.set({ count: 1, activeId: randomUUID() });
    expect((await f.create()).status).toBe(503);
    await f.quota.delete();
    const state = await issued(f);
    await f.record(state.id).update({ 'state.deadlineAt': '2099-01-01T00:00:00Z' });
    expect((await f.get(path(state.id))).status).toBe(503);
  });
  it('rejects changed private keys, corrupted results and orphaned private records', async () => {
    const f = await fixture(),
      state = await issued(f),
      keyRef = db.doc(`users/${f.owner.uid}/assessmentAttemptKeys/${state.id}`);
    const original = (await keyRef.get()).data()!;
    await keyRef.update({ seed: '9'.repeat(64) });
    expect((await f.get(path(state.id))).status).toBe(503);
    await keyRef.set(original);
    expect((await f.submit(state.id, { expectedRevision: 0 })).status).toBe(200);
    const resultRef = db.doc(`users/${f.owner.uid}/assessmentAttemptResults/${state.id}`);
    await resultRef.update({ 'result.objective.earnedUnits': 99999 });
    expect((await f.get(path(state.id))).status).toBe(503);
    const other = await fixture(),
      id = randomUUID();
    await db.doc(`users/${other.owner.uid}/assessmentAttemptKeys/${id}`).set({ malformed: true });
    expect((await other.create(other.body, id)).status).toBe(503);
  });
  it('keeps issued snapshots/retries usable after published source records disappear', async () => {
    const q = objectivePublication();
    await publish('question', q);
    const bank = bankPublication([q.question]);
    await publish('bank', bank);
    const f = await fixture(),
      body = { ...f.body, bank: { id: bank.id, version: 'v1' }, questionCount: 1 },
      id = randomUUID();
    expect((await f.create(body, id)).status).toBe(201);
    await db.doc(`assessmentBankVersions/${assessmentResourceId(bank)}`).delete();
    await db.doc(`questionVersions/${assessmentResourceId(q.question)}`).delete();
    await db.doc(`answerKeys/${assessmentResourceId(q.question)}`).delete();
    expect((await f.create(body, id)).status).toBe(200);
    const result = await f.submit(id, {
      expectedRevision: 0,
      answers: [{ questionId: q.question.id, selectedOptionIds: ['b'] }],
    });
    expect(result.body.data.result.objective.percentage).toBe(100);
  });
  it('keeps subjective-only submissions pending without inventing an objective score', async () => {
    const bank = bankPublication([subjective.question]);
    await publish('bank', bank);
    const f = await fixture(),
      state = await issued(f, {
        ...f.body,
        bank: { id: bank.id, version: 'v1' },
        questionCount: 1,
      });
    const result = (await f.submit(state.id, { expectedRevision: 0 })).body.data.result;
    expect(result.objective.percentage).toBeNull();
    expect(result.pendingSubjectiveCount).toBe(1);
  });
  it('assembles actual source-bound NSCT Part A practice with a fixed 120-minute/no-penalty policy', async () => {
    const blueprint = nsctBlueprint({ programme: 'CS', questionCount: 60 }),
      remaining = blueprint.jointCognitiveGa.map((cell) => ({ ...cell }));
    const references = [];
    for (const course of blueprint.courses)
      for (let index = 0; index < course.count; index++) {
        const cell = remaining.find((entry) => entry.count > 0)!;
        cell.count--;
        const source = nsctCurriculum.courses.find((entry) => entry.id === course.id)!;
        const q = objectivePublication();
        q.curriculum = { id: nsctCurriculum.id, version: nsctCurriculum.version };
        q.question = {
          ...q.question,
          courseId: course.id,
          topicId: source.topics[0]!.id,
          cognitiveLevel: cell.level,
          graduateAttribute: cell.ga,
          options: [
            { id: 'a', text: 'One' },
            { id: 'b', text: 'Two' },
            { id: 'c', text: 'Three' },
            { id: 'd', text: 'Four' },
          ],
        };
        await publish('question', q);
        references.push(q.question);
      }
    const bank = {
      ...bankPublication(references),
      curriculum: { id: nsctCurriculum.id, version: nsctCurriculum.version },
    };
    await publish('bank', bank);
    const f = await fixture(),
      body = {
        mode: 'nsct-part-a-practice',
        programme: 'CS',
        questionCount: 60,
        bank: { id: bank.id, version: 'v1' },
      };
    const state = await issued(f, body);
    expect(state.durationSeconds).toBe(7200);
    expect(state.wrongAnswerPenaltyBps).toBe(0);
    expect(state.blueprint!.partBIncluded).toBe(false);
    expect(state.questions).toHaveLength(60);
    for (const course of state.blueprint!.courses)
      expect(state.questions.filter((q) => q.courseId === course.id)).toHaveLength(course.count);
    await f.submit(state.id, { expectedRevision: 0 });
    expect((await f.create({ ...body, programme: 'AI' })).body.error.code).toBe(
      'ASSESSMENT_COVERAGE_INSUFFICIENT',
    );
    expect((await f.create({ ...body, bank: f.body.bank })).body.error.code).toBe(
      'NSCT_SOURCE_REQUIRED',
    );
    expect((await f.create({ ...body, wrongAnswerPenaltyBps: 2500 })).status).toBe(400);
  });
  it('rejects bank shortages, missing sources and oversized issue snapshots without consuming quota', async () => {
    const f = await fixture();
    expect((await f.create({ ...f.body, questionCount: 5 })).status).toBe(422);
    expect((await f.create({ ...f.body, bank: { id: 'missing', version: 'v1' } })).status).toBe(
      404,
    );
    expect((await f.quota.get()).exists).toBe(false);
    const prepared = attemptFixture().prepared,
      original = prepared.keys[0]!;
    const large = Array.from({ length: 70 }, (_, index) => ({
      ...original.question,
      id: `large-${index}`,
      prompt: `Distinct large prompt ${index} `.padEnd(6000, 'x'),
      options: [
        { id: 'a', text: 'a'.repeat(2000) },
        { id: 'b', text: 'b'.repeat(2000) },
      ],
    }));
    await expect(
      f.repo.create(f.owner.uid, randomUUID(), '1'.repeat(64), {
        ...prepared,
        paper: { ...prepared.paper, questions: large, rubrics: [] },
        keys: large.map((question) => ({ ...original, question })),
      }),
    ).rejects.toMatchObject({ status: 413 });
    const compact = large.map((q) => ({
      ...q,
      prompt: `Compact question ${q.id}?`,
      options: original.question.options,
    }));
    await expect(
      f.repo.create(f.owner.uid, randomUUID(), '1'.repeat(64), {
        ...prepared,
        paper: { ...prepared.paper, questions: compact, rubrics: [] },
        keys: compact.map((question) => ({ ...original, question, explanation: 'x'.repeat(6000) })),
      }),
    ).rejects.toMatchObject({ status: 413 });
    expect((await f.quota.get()).exists).toBe(false);
  });
  it('denies direct client reads/writes of owned attempts, key/result snapshots, operations and quota', async () => {
    const f = await fixture(),
      state = await issued(f);
    const paths = [
      `users/${f.owner.uid}/assessmentAttempts/${state.id}`,
      `users/${f.owner.uid}/assessmentAttemptKeys/${state.id}`,
      `users/${f.owner.uid}/assessmentAttemptResults/${state.id}`,
      `users/${f.owner.uid}/assessmentAttempts/${state.id}/operations/any`,
      `users/${f.owner.uid}/private/assessmentAttemptQuota`,
    ];
    for (const context of [
      rules.unauthenticatedContext(),
      rules.authenticatedContext(f.owner.uid),
      rules.authenticatedContext(editor.uid, { capabilities: ['assessment:publish'] }),
    ])
      for (const path of paths) {
        await assertFails(getDoc(doc(context.firestore(), path)));
        await assertFails(setDoc(doc(context.firestore(), path), { score: 100 }));
      }
  });
});

describe('fresh MCQ attempts', () => {
  const path = '/practice-sets',
    mock = { programme: 'CS', scope: 'mock' };
  const section = { programme: 'CS', scope: 'course', courseId: 'data-structures' };
  it('issues without a connection, keeps keys private and rotates across practice and mocks after submission', async () => {
    const f = await fixture(),
      other = await fixture();
    const catalogueResponse = await f.get(path).expect(200);
    expect(catalogueResponse.body.data).toHaveLength(40);
    const id = randomUUID();
    const first = (await f.post(path, mock, id).expect(201)).body.data as AttemptView;
    expect(first.questions).toHaveLength(50);
    expect(first.result).toBeNull();
    expect(JSON.stringify(first)).not.toMatch(
      /correctOptionIds|explanation|reviewerUid|rotationHash/,
    );
    const replay = await f.post(path, mock, id, f.replica()).expect(200);
    expect(replay.body.data.questions).toEqual(first.questions);
    expect(replay.body.data.deadlineAt).toBe(first.deadlineAt);
    await f.post(path, section, id).expect(409);
    await f.post(path, section).expect(409);
    await other.get('/assessment-attempts/' + id).expect(404);
    const keyData = (
      await db.doc('users/' + f.owner.uid + '/assessmentAttemptKeys/' + id).get()
    ).data()!.keys;
    const result = (
      await f
        .submit(id, {
          expectedRevision: 0,
          answers: [{ questionId: first.questions[0]!.id, selectedOptionIds: keyData[0].key }],
        })
        .expect(200)
    ).body.data.result;
    expect(result.objective).toMatchObject({ correct: 1, unanswered: 49, percentage: 2 });
    expect(
      result.questions.every(
        (q: { explanation: string }) => q.explanation.split('\n\n').length === 4,
      ),
    ).toBe(true);
    const second = (await f.post(path, section, randomUUID(), f.replica()).expect(201)).body
      .data as AttemptView;
    expect(second.questions).toHaveLength(10);
    expect(second.questions.every((q) => q.courseId === 'data-structures')).toBe(true);
    await f.submit(second.id, { expectedRevision: 0 }).expect(200);
    const third = (await f.post(path, mock).expect(201)).body.data as AttemptView;
    expect(
      new Set([...first.questions, ...second.questions, ...third.questions].map((q) => q.id)).size,
    ).toBe(110);
    expect(
      (await db.doc('users/' + f.owner.uid + '/private/practiceRotation').get()).data()!.seen,
    ).toHaveLength(110);
  });
  it('serializes concurrent starts and refuses to silently reset a corrupted rotation', async () => {
    const f = await fixture();
    const attempts = await Promise.all([
      f.post(path, section),
      f.post(path, section, randomUUID(), f.replica()),
    ]);
    expect(attempts.map((a) => a.status).sort()).toEqual([201, 409]);
    const id = attempts.find((a) => a.status === 201)!.body.data.id;
    await f.submit(id, { expectedRevision: 0 }).expect(200);
    const rotation = db.doc('users/' + f.owner.uid + '/private/practiceRotation');
    expect((await rotation.get()).data()!.seen).toHaveLength(10);
    await rotation.set({ seen: [] });
    await f.post(path, mock).expect(503);
  });
  it('requires verified ownership and explicit AI consent, and can still start after AI is unavailable', async () => {
    const unverified = await fixture(false),
      f = await fixture();
    await unverified.post(path, mock).expect(403);
    await unverified
      .post(path + '/plan', { ...mock, goal: 'Fundamentals', aiConsent: true })
      .expect(403);
    await f.post(path + '/plan', { ...mock, goal: 'Fundamentals' }).expect(400);
    await f.post(path + '/plan', { ...mock, goal: 'Fundamentals', aiConsent: true }).expect(409);
    await f.post(path, { ...mock, ownerUid: f.owner.uid }).expect(400);
    await f.post(path, { ...mock, priorities: ['other'] }).expect(400);
    await f.post(path, { ...mock, scope: 'domain' }).expect(201);
  });
});
