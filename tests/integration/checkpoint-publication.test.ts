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
import { firebaseServices } from '../../apps/api/src/firebase.js';
import { loadConfig } from '../../apps/api/src/config.js';
import { createApp } from '../../apps/api/src/app.js';
import { ApiError, type Identity } from '../../apps/api/src/domain.js';
import {
  assessmentBankRepository,
  assessmentResourceId,
} from '../../apps/api/src/assessments/bank-repository.js';
import { assessmentBankService } from '../../apps/api/src/assessments/bank-service.js';
import {
  checkpointRepository,
  checkpointResourceId,
} from '../../apps/api/src/assessments/checkpoint-repository.js';
import { checkpointService } from '../../apps/api/src/assessments/checkpoint-service.js';
import { normalizedAssessmentText } from '../../packages/contracts/src/index.js';
import { checkpointFixture } from '../fixtures/checkpoint.js';
import { assessmentCurriculum } from '../fixtures/assessment-publications.js';
import { emulatorAddress } from '../fixtures/emulators.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Use isolated emulators.');
const config = loadConfig({ ...process.env, APP_ENV: 'test' }),
  services = firebaseServices(config),
  db = getFirestore(getApp(config.FIREBASE_PROJECT_ID)),
  auth = getAuth(getApp(config.FIREBASE_PROJECT_ID));
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const clean = new Set<string>(),
  users: { token: string; identity: Identity }[] = [];
const catalogue = {
  ...services.catalogue,
  get: async (id: string, version: string) => {
    if (id !== 'synthetic-memory' || version !== 'v1')
      throw new ApiError(404, 'NOT_FOUND', 'Curriculum not found.');
    return assessmentCurriculum();
  },
};
const banks = assessmentBankRepository(db),
  publisher = assessmentBankService(banks, catalogue),
  repo = checkpointRepository(db),
  service = checkpointService(repo, banks, catalogue);
const build = (checkpoints = service) =>
  createApp({ config, ...services, checkpoints, logger: pino({ level: 'silent' }) });
const app = build(),
  base = checkpointFixture();
let rules: RulesTestEnvironment;
async function user(capabilities: string[] = [], emailVerified = true) {
  const email = `checkpoint-admin-${randomUUID()}@example.test`,
    u = await auth.createUser({ email, password: 'Synthetic-only!2026', emailVerified });
  await auth.setCustomUserClaims(u.uid, { capabilities });
  const response = await fetch(
    `http://${config.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'Synthetic-only!2026', returnSecureToken: true }),
    },
  );
  const entry = {
    token: ((await response.json()) as { idToken: string }).idToken,
    identity: {
      uid: u.uid,
      email,
      emailVerified,
      displayName: 'Synthetic publisher',
      authTime: 0,
      capabilities,
    },
  };
  users.push(entry);
  return entry;
}
beforeAll(async () => {
  rules = await initializeTestEnvironment({
    projectId: config.FIREBASE_PROJECT_ID,
    firestore: {
      ...emulatorAddress(config.FIRESTORE_EMULATOR_HOST),
      rules: readFileSync('infra/firebase/firestore.rules', 'utf8'),
    },
  });
  await user(['curriculum:publish']);
  await user(['curriculum:publish']);
  await user();
  await user(['assessment:publish']);
  await user(['curriculum:publish'], false);
  await user(['operations:read']);
  const editor = users[3]!.identity;
  for (const rubric of base.snapshot.rubrics) {
    clean.add(`assessmentRubricVersions/${assessmentResourceId(rubric.rubric)}`);
    const key = randomUUID();
    clean.add(`assessmentPublicationRequests/${hash([editor.uid, key])}`);
    await publisher.publishRubric(editor, rubric, randomUUID(), key);
  }
  for (const { publication: value } of base.snapshot.entries) {
    const key = randomUUID();
    clean.add(`assessmentPublicationRequests/${hash([editor.uid, key])}`);
    clean.add(`questionVersions/${assessmentResourceId(value.question)}`);
    clean.add(`answerKeys/${assessmentResourceId(value.question)}`);
    clean.add(
      `assessmentPromptClaims/${hash([value.curriculum.id, value.curriculum.version, normalizedAssessmentText(value.question.prompt)])}`,
    );
    await publisher.publishQuestion(editor, value, randomUUID(), key);
  }
  clean.add(`assessmentBankVersions/${assessmentResourceId(base.snapshot.bank)}`);
  const key = randomUUID();
  clean.add(`assessmentPublicationRequests/${hash([editor.uid, key])}`);
  await publisher.publishBank(editor, base.snapshot.bank, randomUUID(), key);
});
afterAll(async () => {
  for (const u of users) {
    for (const d of (
      await db.collection('auditEvents').where('actorId', '==', u.identity.uid).get()
    ).docs)
      clean.add(d.ref.path);
    await db.recursiveDelete(db.collection('users').doc(u.identity.uid));
    await auth.deleteUser(u.identity.uid);
  }
  await Promise.all([...clean].map((p) => db.doc(p).delete()));
  await rules.cleanup();
});
const definition = () => ({
  ...structuredClone(base.definition),
  id: `checkpoint-${randomUUID()}`,
});
function root(ref: { id: string; version: string }) {
  const path = `checkpointDefinitionVersions/${checkpointResourceId(ref)}`;
  clean.add(path);
  return db.doc(path);
}
function binding(actor: number, key: string) {
  const path = `checkpointDefinitionRequests/${hash([users[actor]!.identity.uid, key.toLowerCase()])}`;
  clean.add(path);
  return db.doc(path);
}
function post(
  body: Record<string, unknown> = definition(),
  actor = 0,
  key: string = randomUUID(),
  target = app,
) {
  if (typeof body.id === 'string' && typeof body.version === 'string')
    root({ id: body.id, version: body.version });
  binding(actor, key);
  return request(target)
    .post('/api/v1/admin/assessment/checkpoint-versions')
    .auth(users[actor]!.token, { type: 'bearer' })
    .set('Idempotency-Key', key)
    .send(body);
}
const path = (ref: { id: string; version: string }) =>
  `/checkpoint-versions/${ref.id}/${ref.version}`;
const adminPath = (ref: { id: string; version: string }) =>
  `/admin/assessment/checkpoint-versions/${ref.id}/${ref.version}`;
const get = (url: string, actor = 2, target = app) =>
  request(target).get(`/api/v1${url}`).auth(users[actor]!.token, { type: 'bearer' });
const auditCount = async (id: string) =>
  (await db.collection('auditEvents').where('resourceId', '==', id).get()).size;

describe('approved immutable checkpoint publication', () => {
  it('requires authentication and verified curriculum capability, including protected inspection', async () => {
    expect((await request(app).get('/api/v1/checkpoint-versions')).status).toBe(401);
    expect(
      (await request(app).post('/api/v1/admin/assessment/checkpoint-versions').send(definition()))
        .status,
    ).toBe(401);
    for (const actor of [2, 3, 4, 5]) {
      expect((await post(definition(), actor)).status).toBe(403);
      expect((await get(adminPath(base.definition), actor)).status).toBe(403);
    }
    expect((await get('/checkpoint-versions')).body.data).toEqual({ items: [], nextCursor: null });
  });
  it('atomically approves requirements with one content-free audit and safe metadata', async () => {
    const value = definition(),
      key = randomUUID(),
      response = await post(value, 0, key);
    expect(response.status).toBe(201);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.data).toMatchObject({
      id: value.id,
      objectiveCount: 5,
      practicalCount: 1,
      minimumObjectivePercentage: 80,
      minimumPracticalPercentage: 80,
      durationMinutes: 30,
    });
    expect(await auditCount(value.id)).toBe(1);
    const stored = (await root(value).get()).data()!;
    expect(stored.approval.actorUid).toBe(users[0]!.identity.uid);
    expect(stored.approval.requestId).toBe(response.body.requestId);
    expect((await binding(0, key).get()).exists).toBe(true);
    const event = (await db.doc(`auditEvents/${stored.approval.auditId}`).get()).data()!;
    expect(event.action).toBe('assessment.checkpoint.publish');
    for (const object of [response.body, event]) {
      const text = JSON.stringify(object);
      for (const field of [
        'objectiveQuestions',
        'practicalQuestions',
        'reviewerUid',
        'explanation',
        'prompt',
        'options',
        'digest',
        'approval',
        'key',
      ])
        expect(text).not.toContain(`"${field}"`);
    }
  });
  it('replays canonical reference ordering/defaults and new UUIDs without reapproval', async () => {
    const value = definition(),
      key = randomUUID(),
      first = await post(value, 0, key);
    const explicit = {
      ...value,
      objectiveQuestions: [...value.objectiveQuestions].reverse(),
      minimumObjectivePercentage: 80,
      minimumPracticalPercentage: 80,
      durationMinutes: 30,
    };
    for (const retry of [key, key.toUpperCase(), randomUUID()]) {
      const r = await post(explicit, 0, retry);
      expect(r.status).toBe(200);
      expect(r.body.data).toEqual(first.body.data);
    }
    expect(await auditCount(value.id)).toBe(1);
  });
  it('keeps published versions immutable and requires a new version for changed requirements', async () => {
    const value = definition(),
      key = randomUUID();
    await post(value, 0, key);
    const changed = { ...value, minimumObjectivePercentage: 90 };
    expect((await post(changed, 0, key)).body.error.code).toBe('IDEMPOTENCY_CONFLICT');
    expect((await post(changed)).body.error.code).toBe('VERSION_EXISTS');
    expect((await post({ ...changed, version: 'v2' })).status).toBe(201);
    expect((await get(path(value))).body.data.minimumObjectivePercentage).toBe(80);
    expect(
      (await get(path({ ...value, version: 'v2' }))).body.data.minimumObjectivePercentage,
    ).toBe(90);
  });
  it('binds UUIDs to actor/resource/content while allowing another authorized actor an exact replay', async () => {
    const value = definition(),
      key = randomUUID();
    await post(value, 0, key);
    const other = definition();
    expect((await post(other, 0, key)).status).toBe(409);
    expect((await root(other).get()).exists).toBe(false);
    expect((await post(value, 1, key)).status).toBe(200);
    expect((await root(value).get()).data()!.approval.actorUid).toBe(users[0]!.identity.uid);
    expect((await post(other, 1, randomUUID())).status).toBe(201);
    expect(await auditCount(value.id)).toBe(1);
  });
  it('converges simultaneous approval across independent services to one version/audit', async () => {
    const value = definition(),
      replica = build(
        checkpointService(checkpointRepository(db), assessmentBankRepository(db), catalogue),
      ),
      key = randomUUID();
    const responses = await Promise.all([
      post(value, 0, key),
      post(value, 0, key, replica),
      post(value, 1, randomUUID(), replica),
    ]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 200, 201]);
    expect(await auditCount(value.id)).toBe(1);
  });
  it('allows one winner when different definitions race for the same immutable version', async () => {
    const value = definition(),
      replica = build(checkpointService(checkpointRepository(db), banks, catalogue));
    const responses = await Promise.all([
      post(value),
      post({ ...value, durationMinutes: 60 }, 1, randomUUID(), replica),
    ]);
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await auditCount(value.id)).toBe(1);
  });
  it('rejects missing banks and invalid source membership without partial approval writes', async () => {
    for (const value of [
      { ...definition(), bank: { id: 'missing-bank', version: 'v1' } },
      { ...definition(), topicId: 'missing-topic' },
      { ...definition(), objectiveQuestions: [{ id: 'missing-question', version: 'v1' }] },
      {
        ...definition(),
        objectiveQuestions: base.definition.objectiveQuestions.slice(1),
        practicalQuestions: [{ id: base.objective.question.id, version: 'v1' }],
      },
    ]) {
      const key = randomUUID(),
        r = await post(value, 0, key);
      expect([404, 422]).toContain(r.status);
      expect((await root(value).get()).exists).toBe(false);
      expect((await binding(0, key).get()).exists).toBe(false);
      expect(await auditCount(value.id)).toBe(0);
    }
    const broken = build(
      checkpointService(repo, banks, {
        ...catalogue,
        get: async () => ({ ...assessmentCurriculum(), id: 'wrong-source' }),
      }),
    );
    expect((await post(definition(), 0, randomUUID(), broken)).status).toBe(422);
  });
  it('rejects unreviewed/privileged fields, missing UUIDs and unbounded payloads', async () => {
    for (const patch of [
      { reviewed: false },
      { score: 100 },
      { approvedAt: '2099-01-01T00:00:00Z' },
      { reviewerUid: 'another' },
      { ownerUid: 'student' },
      { minimumObjectivePercentage: 0 },
    ])
      expect((await post({ ...definition(), ...patch })).status).toBe(400);
    expect(
      (
        await request(app)
          .post('/api/v1/admin/assessment/checkpoint-versions')
          .auth(users[0]!.token, { type: 'bearer' })
          .send(definition())
      ).status,
    ).toBe(400);
    expect(
      (await post({ ...definition(), payload: 'x'.repeat(70000) } as ReturnType<typeof definition>))
        .status,
    ).toBe(413);
  });
  it('shares only safe metadata across students while admins inspect exact references', async () => {
    const value = definition();
    await post(value);
    const student = await get(path(value)),
      other = await get(path(value), 5),
      admin = await get(adminPath(value), 0);
    expect(other.body.data).toEqual(student.body.data);
    expect(admin.status).toBe(200);
    expect(admin.body.data.definition.objectiveQuestions).toHaveLength(5);
    expect(admin.body.data.publication).toEqual(student.body.data);
    expect(JSON.stringify(student.body.data)).not.toContain('objectiveQuestions');
    for (const field of ['key', 'prompt', 'options', 'reviewerUid', 'approval', 'digest'])
      expect(JSON.stringify(admin.body.data)).not.toContain(`"${field}"`);
  });
  it('paginates metadata without duplicates and rejects cursor/filter injection', async () => {
    const first = await get('/checkpoint-versions?limit=1');
    expect(first.status).toBe(200);
    const cursor = first.body.data.nextCursor;
    expect(cursor).toMatch(/^[a-f0-9]{64}$/);
    const second = await get(`/checkpoint-versions?limit=1&cursor=${cursor}`);
    expect(second.status).toBe(200);
    expect(first.body.data.items).toHaveLength(1);
    expect(second.body.data.items).toHaveLength(1);
    // Each published version is a separate row, even when checkpoint IDs match.
    const firstKey = checkpointResourceId(first.body.data.items[0]);
    const secondKey = checkpointResourceId(second.body.data.items[0]);
    expect(cursor).toBe(firstKey);
    expect(secondKey > firstKey).toBe(true);
    expect((await get('/checkpoint-versions?limit=20&cursor=' + 'f'.repeat(64))).body.data).toEqual(
      { items: [], nextCursor: null },
    );
    expect((await get('/checkpoint-versions')).status).toBe(200);
    for (const query of ['limit=0', 'limit=21', 'cursor=bad', 'ownerUid=another', 'approved=true'])
      expect((await get(`/checkpoint-versions?${query}`)).status).toBe(400);
  });
  it('preserves approved versions and retries when original bank records disappear', async () => {
    const value = definition(),
      key = randomUUID();
    await post(value, 0, key);
    const source = db.doc(`assessmentBankVersions/${assessmentResourceId(value.bank)}`),
      saved = (await source.get()).data()!;
    await source.delete();
    try {
      expect((await post(value, 0, key)).status).toBe(200);
      expect((await post(value, 1)).status).toBe(200);
      expect((await get(adminPath(value), 0)).status).toBe(200);
      expect((await post(definition())).status).toBe(404);
    } finally {
      await source.set(saved);
    }
  });
  it.each([
    'definition',
    'digest',
    'metadata',
    'metadataDigest',
    'approval-time',
    'approval-shape',
  ])('fails closed on corrupt stored %s during read, listing and replay', async (fault) => {
    const value = definition(),
      key = randomUUID();
    await post(value, 0, key);
    const target = root(value),
      saved = (await target.get()).data()!;
    const patch =
      fault === 'definition'
        ? { 'definition.durationMinutes': 42 }
        : fault === 'digest'
          ? { digest: '0'.repeat(64) }
          : fault === 'metadata'
            ? { 'metadata.objectiveCount': 49 }
            : fault === 'metadataDigest'
              ? { metadataDigest: '0'.repeat(64) }
              : fault === 'approval-time'
                ? { 'approval.approvedAt': '2099-01-01T00:00:00Z' }
                : { approval: { actorUid: 'bad' } };
    await target.update(patch);
    try {
      expect((await get(path(value))).status).toBe(503);
      expect((await post(value, 0, key)).status).toBe(503);
      await expect(repo.list(1000)).rejects.toMatchObject({ code: 'CHECKPOINT_DATA_INVALID' });
    } finally {
      await target.set(saved);
    }
  });
  it('rejects malformed UUID bindings and orphan request/audit records without creating approval', async () => {
    const value = definition(),
      key = randomUUID(),
      ref = binding(0, key);
    await ref.set({ malformed: true });
    expect((await post(value, 0, key)).status).toBe(503);
    await ref.delete();
    await post(value, 0, key);
    const saved = (await root(value).get()).data()!;
    await root(value).delete();
    expect((await post(value, 0, key)).status).toBe(503);
    await root(value).set(saved);
    const other = definition(),
      otherKey = randomUUID(),
      auditPath = `auditEvents/${hash(['checkpoint.publish', users[0]!.identity.uid, otherKey])}`;
    clean.add(auditPath);
    await db.doc(auditPath).set({ orphan: true });
    expect((await post(other, 0, otherKey)).status).toBe(503);
    expect((await root(other).get()).exists).toBe(false);
  });
  it('checks capability inside the repository even if called without the HTTP service', async () => {
    await expect(
      repo.publish(users[2]!.identity, definition(), randomUUID(), randomUUID()),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      repo.existing(users[4]!.identity, definition(), randomUUID(), randomUUID()),
    ).rejects.toMatchObject({ status: 403 });
  });
  it('returns safe missing/invalid-resource responses and documents all four runtime operations', async () => {
    expect((await get(path(definition()))).status).toBe(404);
    expect((await get('/checkpoint-versions/bad!/v1')).status).toBe(400);
    expect((await get(adminPath(definition()), 0)).status).toBe(404);
    const spec = (await request(app).get('/api/v1/openapi.json')).body;
    for (const path of [
      '/admin/assessment/checkpoint-versions',
      '/admin/assessment/checkpoint-versions/{id}/{version}',
      '/checkpoint-versions',
      '/checkpoint-versions/{id}/{version}',
    ])
      expect(spec.paths[path]).toBeDefined();
  });
  it('denies direct client access to definitions, UUID bindings and audit, including publishers', async () => {
    const value = definition(),
      key = randomUUID();
    await post(value, 0, key);
    const record = (await root(value).get()).data()!;
    const paths = [
      root(value).path,
      binding(0, key).path,
      `auditEvents/${record.approval.auditId}`,
    ];
    for (const context of [
      rules.unauthenticatedContext(),
      rules.authenticatedContext(users[2]!.identity.uid),
      rules.authenticatedContext(users[0]!.identity.uid, { capabilities: ['curriculum:publish'] }),
    ])
      for (const path of paths) {
        await assertFails(getDoc(doc(context.firestore(), path)));
        await assertFails(setDoc(doc(context.firestore(), path), { approved: true }));
      }
  });
});
