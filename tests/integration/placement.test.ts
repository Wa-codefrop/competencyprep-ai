import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import pino from 'pino';
import { getApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { placementFeedbackDimensions, type PlacementSession } from '@competencyprep/contracts';
import { loadConfig } from '../../apps/api/src/config.js';
import { firebaseServices } from '../../apps/api/src/firebase.js';
import { createApp } from '../../apps/api/src/app.js';
import { aiJobs } from '../../apps/api/src/ai/jobs.js';
import { aiAccess } from '../../apps/api/src/ai/access.js';
import { integrationRepository } from '../../apps/api/src/ai/repository.js';
import { aiIntegrationService } from '../../apps/api/src/ai/service.js';
import { credentialVault } from '../../apps/api/src/ai/vault.js';
import { placementRepository } from '../../apps/api/src/placement/repository.js';
import { placementService } from '../../apps/api/src/placement/service.js';
import type { Identity } from '../../apps/api/src/domain.js';
import type { AiProvider } from '@competencyprep/contracts';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Use isolated emulators.');
const config = loadConfig({ ...process.env, APP_ENV: 'test' }),
  services = firebaseServices(config),
  db = getFirestore(getApp(config.FIREBASE_PROJECT_ID)),
  users: string[] = [];
const provider: AiProvider = {
  id: 'placement-test',
  label: 'Local protocol fixture',
  protocol: 'openai-chat',
  baseUrl: 'https://synthetic.example.test/v1',
};
const now = () => new Date('2028-04-28T10:00:00Z');
afterAll(async () => {
  for (const uid of users) await db.recursiveDelete(db.collection('users').doc(uid));
  await db.collection('assessmentAiUsage').doc('2028-04-28').delete();
});
const settings = {
  role: 'Data Analyst',
  experience: 'Student / entry level',
  stack: 'Data',
  language: 'SQL',
  difficulty: 'Intermediate',
  category: 'SQL',
};
const validFeedback = {
  observations: placementFeedbackDimensions.map((dimension) => ({
    dimension,
    comment: 'Explain the join grain and include a zero-order customer.',
  })),
  improvements: ['Test the query against one customer without orders.'],
};
async function fixture(configured = true) {
  const uid = `placement-${randomUUID()}`;
  users.push(uid);
  const identity: Identity = {
      uid,
      email: 'synthetic@example.test',
      emailVerified: true,
      displayName: 'Synthetic Learner',
      authTime: 0,
      capabilities: [],
    },
    access = aiAccess(db, now),
    credentials = integrationRepository(db),
    vault = credentialVault(Buffer.alloc(32, 6).toString('base64')),
    integrations = aiIntegrationService({
      providers: [provider],
      repository: credentials,
      vault,
      access,
      now,
      transport: async () => ({ text: 'OK', inputTokens: 1, outputTokens: 1 }),
    });
  if (configured)
    await integrations.save(identity, {
      providerId: provider.id,
      model: 'synthetic/interview',
      apiKey: 'synthetic-provider-credential',
      consent: true,
    });
  let calls = 0,
    reply: unknown = validFeedback;
  const jobs = aiJobs({
    db,
    providers: [provider],
    credentials,
    vault,
    access,
    now,
    transport: async (_provider, _key, model, prompt) => {
      calls++;
      expect(model).toBe('synthetic/interview');
      const data = JSON.parse(prompt.split('DATA_JSON\n')[1]!.split('\nEND_DATA_JSON')[0]!);
      expect(Object.keys(data)).toEqual(['settings', 'responses']);
      expect(data.settings.role).toBe(settings.role);
      expect(
        data.responses.every(
          (item: Record<string, unknown>) =>
            Object.keys(item).join(',') === 'question,criteria,answer',
        ),
      ).toBe(true);
      expect(prompt).not.toContain(identity.email);
      return { text: JSON.stringify(reply), inputTokens: 1, outputTokens: 1 };
    },
  });
  const repo = placementRepository(db),
    service = placementService(repo, jobs, now);
  const app = createApp({
    ...services,
    config,
    placement: service,
    identities: { ...services.identities, verify: async () => identity },
    logger: pino({ level: 'silent' }),
  });
  const auth = { type: 'bearer' as const },
    base = '/api/v1/placement-sessions';
  const create = (body: object = settings, key: string = randomUUID()) =>
    request(app).post(base).auth('synthetic-token', auth).set('Idempotency-Key', key).send(body);
  const get = (suffix = '') =>
    request(app)
      .get(base + suffix)
      .auth('synthetic-token', auth);
  const change = (id: string, body: object, submit = false) =>
    (submit ? request(app).post(`${base}/${id}/submit`) : request(app).patch(`${base}/${id}`))
      .auth('synthetic-token', auth)
      .send(body);
  const evaluate = (id: string, body: object = { aiConsent: true }) =>
    request(app).post(`${base}/${id}/feedback`).auth('synthetic-token', auth).send(body);
  return {
    app,
    uid,
    identity,
    create,
    get,
    change,
    evaluate,
    calls: () => calls,
    reply: (value: unknown) => {
      reply = value;
    },
    docs: db.collection('users').doc(uid),
    repo,
  };
}
const answers = (session: PlacementSession) =>
  session.questions.map((q) => ({
    questionId: q.id,
    text: 'Use a left join and count non-null child rows.',
  }));

describe('private placement practice and assisted feedback', () => {
  it('authenticates, filters a reviewed bank, replays creation and restricts list and detail to the owner', async () => {
    const a = await fixture(),
      b = await fixture(),
      key = randomUUID();
    const [one, two] = await Promise.all([a.create(settings, key), a.create(settings, key)]);
    expect(one.status).toBe(201);
    expect(two.body.data).toEqual(one.body.data);
    const session = one.body.data as PlacementSession;
    expect(session.questions).toHaveLength(2);
    expect(session.questions.every((q) => q.category === 'SQL')).toBe(true);
    expect(session.questions[0]).not.toHaveProperty('criteria');
    expect(await a.repo.get(a.uid, key)).toEqual(session);
    expect((await request(a.app).get('/api/v1/placement-sessions')).status).toBe(401);
    expect((await b.get(`/${key}`)).status).toBe(404);
    expect((await b.get()).body.data.items).toEqual([]);
    expect((await a.get()).body.data.items[0]).not.toHaveProperty('answers');
    expect((await a.create({ ...settings, difficulty: 'Advanced' }, key)).status).toBe(409);
    expect((await a.create({ ...settings, language: 'Python' })).status).toBe(422);
    expect((await a.create({ ...settings, score: 100 })).status).toBe(400);
    expect((await a.get('?cursor=bad')).status).toBe(400);
    expect((await a.get('/invalid')).status).toBe(400);
    const specification = await request(a.app).get('/api/v1/openapi.json');
    expect(specification.body.paths['/placement-sessions/{id}/feedback'].post).toBeTruthy();
  });

  it('version-fences draft saves, fails closed on unissued answers and supports retrying immutable submission', async () => {
    const a = await fixture(),
      saved = (await a.create()).body.data as PlacementSession;
    const response = answers(saved);
    expect((await a.evaluate(saved.id)).status).toBe(409);
    expect(
      (await a.change(saved.id, { expectedRevision: 0, answers: response.slice(0, 1) }, true))
        .status,
    ).toBe(422);
    expect(
      (
        await a.change(saved.id, {
          expectedRevision: 0,
          answers: [{ questionId: 'other', text: 'Other' }],
        })
      ).status,
    ).toBe(422);
    const patch = { expectedRevision: 0, answers: response.slice(0, 1) };
    expect((await a.change(saved.id, patch)).body.data.revision).toBe(1);
    expect((await a.change(saved.id, patch)).body.data.revision).toBe(1);
    expect(
      (await a.change(saved.id, { expectedRevision: 1, answers: patch.answers })).body.data
        .revision,
    ).toBe(1);
    expect((await a.change(saved.id, { expectedRevision: 0, answers: response })).status).toBe(409);
    const submission = { expectedRevision: 1, answers: response };
    const [one, two] = await Promise.all([
      a.change(saved.id, submission, true),
      a.change(saved.id, submission, true),
    ]);
    expect(one.body.data.status).toBe('submitted');
    expect(two.body.data).toEqual(one.body.data);
    expect((await a.change(saved.id, submission)).status).toBe(409);
    expect(
      (
        await a.change(
          saved.id,
          { ...submission, answers: response.map((r) => ({ ...r, text: 'Different' })) },
          true,
        )
      ).status,
    ).toBe(409);
  });

  it('uses only verified consented outbound feedback and retains server provider provenance and original answers', async () => {
    const a = await fixture(),
      session = (await a.create()).body.data as PlacementSession;
    const submission = { expectedRevision: 0, answers: answers(session) };
    expect((await a.change(session.id, submission, true)).status).toBe(200);
    expect((await a.evaluate(session.id, { aiConsent: false })).status).toBe(400);
    await a.docs
      .collection('private')
      .doc('aiAccess')
      .set({ writing: { id: randomUUID(), deadline: now().getTime() + 10000 }, leases: [] });
    expect((await a.evaluate(session.id)).status).toBe(423);
    await a.docs.collection('private').doc('aiAccess').delete();
    a.identity.emailVerified = false;
    expect((await a.evaluate(session.id)).status).toBe(403);
    a.identity.emailVerified = true;
    expect(a.calls()).toBe(0);
    a.reply({ ...validFeedback, score: 100 });
    expect((await a.evaluate(session.id)).status).toBe(502);
    expect((await a.get(`/${session.id}`)).body.data.feedback).toBeNull();
    a.reply(validFeedback);
    const graded = (await a.evaluate(session.id)).body.data;
    expect(graded.feedback).toMatchObject({
      providerId: provider.id,
      model: 'synthetic/interview',
      promptVersion: 'placement-feedback-v1',
      ...validFeedback,
    });
    expect(graded.answers).toEqual(submission.answers);
    expect((await a.evaluate(session.id)).body.data).toEqual(graded);
    expect(a.calls()).toBe(2);
  });

  it('keeps manual work available without keys and enforces bounded workspace and draft saves', async () => {
    const a = await fixture(false),
      session = (await a.create()).body.data as PlacementSession;
    const target = a.docs.collection('placementSessions').doc(session.id);
    await target.update({ revision: 99 });
    expect(
      (await a.change(session.id, { expectedRevision: 99, answers: answers(session) })).status,
    ).toBe(429);
    expect(
      (await a.change(session.id, { expectedRevision: 99, answers: answers(session) }, true))
        .status,
    ).toBe(200);
    expect((await a.evaluate(session.id)).status).toBe(409);
    expect(a.calls()).toBe(0);
    const counter = a.docs.collection('private').doc('placementWorkspace');
    await counter.update({ count: 100 });
    expect((await a.create()).status).toBe(429);
    await counter.update({ count: -1 });
    expect((await a.create()).status).toBe(503);
    await target.update({ submittedAt: null });
    expect((await a.get(`/${session.id}`)).status).toBe(503);
  });

  it('paginates owner interview summaries without copying answers into the list', async () => {
    const a = await fixture(),
      session = (await a.create()).body.data as PlacementSession,
      batch = db.batch();
    for (let i = 0; i < 20; i++) {
      const id = randomUUID();
      batch.create(a.docs.collection('placementSessions').doc(id), { ...session, id });
    }
    await batch.commit();
    const list = (await a.get()).body.data;
    expect(list.items).toHaveLength(20);
    expect(list.nextCursor).toBeTruthy();
    const next = (await a.get(`?cursor=${list.nextCursor}`)).body.data;
    expect(next.items).toHaveLength(1);
    expect(next.nextCursor).toBeNull();
    expect(JSON.stringify(list)).not.toContain('questions');
  });
});
