import { randomUUID } from 'node:crypto';
import { getApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import request from 'supertest';
import pino from 'pino';
import { afterAll, describe, expect, it } from 'vitest';
import { studyReminderKinds, type Roadmap } from '@competencyprep/contracts';
import { loadConfig } from '../../apps/api/src/config.js';
import { firebaseServices } from '../../apps/api/src/firebase.js';
import { createApp } from '../../apps/api/src/app.js';
import { studyReminderRepository } from '../../apps/api/src/reminders/repository.js';
import { studyCandidates } from '../../apps/api/src/reminders/policy.js';
import { task, plan } from '../fixtures/roadmap.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Isolated emulators required');
const config = loadConfig({ ...process.env, APP_ENV: 'test' }),
  services = firebaseServices(config),
  db = getFirestore(getApp(config.FIREBASE_PROJECT_ID)),
  users: string[] = [];
const url = '/api/v1/study-reminders';
function fixture() {
  const uid = randomUUID();
  users.push(uid);
  const clock = { at: new Date('2028-02-29T20:00:00Z') };
  const repo = studyReminderRepository(db, () => clock.at);
  const doc = db.collection('users').doc(uid);
  const app = createApp({
    ...services,
    config,
    studyReminders: repo,
    logger: pino({ level: 'silent' }),
    identities: {
      ...services.identities,
      verify: async () => ({
        uid,
        email: null,
        emailVerified: true,
        displayName: 'Fixture',
        authTime: 1,
        capabilities: [],
      }),
    },
  });
  const client = request(app);
  const call = (verb: 'get' | 'post' | 'put' | 'patch' | 'delete', path = '') => {
    const r = client[verb](url + path);
    return r.auth('synthetic', { type: 'bearer' });
  };
  return { uid, clock, repo, doc, app, call };
}
afterAll(async () => {
  for (const uid of users) await db.recursiveDelete(db.collection('users').doc(uid));
});

describe('private study reminders', () => {
  it('requires authorization, validates civil dates, protects preferences and supports replay and cancellation', async () => {
    const f = fixture(),
      g = fixture(),
      id = randomUUID(),
      event = { title: 'Private mock', kind: 'mock-schedule', date: '2028-03-01' };
    await request(f.app).get(url).expect(401);
    const save = (value: object, key: string = id) =>
      f.call('post', '/events').set('Idempotency-Key', key).send(value);
    await f.call('post', '/events').send(event).expect(400);
    await save({ ...event, uid: g.uid }).expect(400);
    await save({ ...event, date: '2028-02-30' }).expect(400);
    await save({ ...event, date: '2028-02-28' }).expect(422);
    await save(event).expect(200);
    await save(event).expect(200);
    await save(event, randomUUID()).expect(409);
    await save({ ...event, title: 'Other' }).expect(409);
    expect((await f.call('post', '/check').send({}).expect(200)).body.data.created).toBe(0);
    const settings = { expectedRevision: 0, enabled: ['mock-schedule'] };
    const prefs = (value: object) => f.call('put', '/preferences').send(value);
    await prefs({ ...settings, enabled: ['mock-schedule', 'mock-schedule'] }).expect(400);
    await prefs(settings).expect(200);
    await prefs(settings).expect(200);
    await prefs({ ...settings, enabled: [] }).expect(409);
    const checks = await Promise.all(
      [1, 2].map(() => f.call('post', '/check').send({}).expect(200)),
    );
    expect(checks.map((r) => r.body.data.created).sort()).toEqual([0, 1]);
    const state = (await f.call('get').expect(200)).body.data;
    expect(state.events).toHaveLength(1);
    expect(state.notices).toHaveLength(1);
    expect(state).not.toHaveProperty('sent');
    const notice = '/notices/' + state.notices[0].id;
    await g.call('patch', notice).send({ read: true }).expect(404);
    await g.call('delete', '/events/' + id).expect(404);
    expect((await g.call('get')).body.data.events).toEqual([]);
    await f.call('patch', notice).send({ read: false }).expect(400);
    const read = () => f.call('patch', notice).send({ read: true }).expect(200);
    const first = await read();
    f.clock.at = new Date('2028-03-01T20:00:00Z');
    expect((await read()).body.data).toEqual(first.body.data);
    expect(await f.repo.check(f.uid)).toEqual({ created: 0 });
    await f
      .call('delete', '/events/' + id)
      .send({})
      .expect(200);
    await f.call('delete', '/events/' + id).expect(200);
    await save(event).expect(409);
    const data = (await f.call('get')).body.data;
    expect(data.notices).toEqual([]);
    expect(data.events).toEqual([]);
    expect(
      JSON.stringify((await f.doc.collection('private').doc('studyReminders').get()).data()),
    ).not.toContain(event.title);
  });
  it('uses the revision zone across leap day, bounds delivery by category and elapsed time and enforces capacity', async () => {
    const f = fixture();
    await f.doc
      .collection('private')
      .doc('revisionWorkspace')
      .set({ settings: { timeZone: 'Asia/Karachi', remindersEnabled: false, revision: 1 } });
    const event = {
      id: randomUUID(),
      title: 'Exam',
      kind: 'upcoming-exam' as const,
      date: '2028-03-08',
    };
    await expect(f.repo.create(f.uid, { ...event, date: '2028-02-29' })).rejects.toMatchObject({
      status: 422,
    });
    await f.repo.preferences(f.uid, {
      expectedRevision: 0,
      enabled: ['upcoming-exam', 'assessment-schedule'],
    });
    await f.repo.create(f.uid, {
      ...event,
      id: randomUUID(),
      date: '2028-03-01',
      kind: 'mock-schedule',
    });
    await f.repo.create(f.uid, {
      ...event,
      id: randomUUID(),
      date: '2028-03-03',
      kind: 'assessment-schedule',
    });
    for (let i = 0; i < 6; i++)
      await f.repo.create(f.uid, { ...event, id: randomUUID(), title: 'Exam ' + i });
    expect(await f.repo.check(f.uid)).toEqual({ created: 5 });
    expect(
      (await f.repo.view(f.uid)).notices.every(
        (n) => n.kind === 'upcoming-exam' && n.timeZone === 'Asia/Karachi',
      ),
    ).toBe(true);
    await f.doc
      .collection('private')
      .doc('revisionWorkspace')
      .update({ 'settings.timeZone': 'Pacific/Kiritimati' });
    f.clock.at = new Date('2028-03-01T11:00:00Z');
    expect(await f.repo.check(f.uid)).toEqual({ created: 0 });
    f.clock.at = new Date('2028-03-01T20:00:00Z');
    expect(await f.repo.check(f.uid)).toEqual({ created: 2 });
    const state = await f.repo.view(f.uid);
    expect(state.notices).toHaveLength(7);
    await f.doc
      .collection('private')
      .doc('studyReminders')
      .update({ retired: Array.from({ length: 492 }, () => randomUUID()) });
    await expect(f.repo.create(f.uid, event)).rejects.toMatchObject({ status: 429 });
  });
  it('checks the selected owner roadmap in the same transaction and skips paused or completed sessions', async () => {
    const f = fixture(),
      g = fixture(),
      input = plan();
    input.settings.commitments.push({
      id: randomUUID(),
      kind: 'examination',
      date: '2028-03-02',
      minutes: 30,
      title: 'Course final',
    });
    const allocation = (date: string) => ({ minutes: 30, date, sequence: 0 });
    const roadmap: Roadmap = {
      id: randomUUID(),
      input,
      status: 'active',
      revision: 1,
      createdAt: f.clock.at.toISOString(),
      updatedAt: f.clock.at.toISOString(),
      aiAdvice: null,
      tasks: [
        task('one', { allocations: [allocation('2028-02-29'), allocation('2028-03-01')] }),
        task('two', {
          status: 'completed',
          completedAt: f.clock.at.toISOString(),
          allocations: [allocation('2028-02-29')],
        }),
        task('excluded', { status: 'excluded', allocations: [allocation('2028-03-02')] }),
      ],
      result: {
        feasible: true,
        requiredMinutes: 60,
        availableMinutes: 120,
        scheduledMinutes: 60,
        remainingMinutes: 0,
        unscheduled: [],
        warnings: [],
        alternatives: [],
      },
    };
    const ref = f.doc.collection('roadmaps').doc(roadmap.id);
    await ref.set({ value: { ...roadmap, status: 'paused' } });
    await f.repo.preferences(f.uid, { expectedRevision: 0, enabled: [...studyReminderKinds] });
    const body = { roadmapId: roadmap.id };
    await g.call('post', '/check').send(body).expect(404);
    await f
      .call('post', '/check')
      .send({ ...body, uid: g.uid })
      .expect(400);
    expect((await f.call('post', '/check').send(body)).body.data.created).toBe(0);
    await ref.set({ value: roadmap });
    expect((await f.call('post', '/check').send(body).expect(200)).body.data.created).toBe(5);
    const report = await f.repo.view(f.uid);
    expect(report.notices.map((n) => n.kind).sort()).toEqual([
      'learning-milestone',
      'missed-study',
      'roadmap-deadline',
      'upcoming-exam',
      'upcoming-study',
    ]);
    expect(report.notices.find((n) => n.kind === 'missed-study')?.title).toContain('30 minutes');
    f.clock.at = new Date('2028-03-01T20:00:00Z');
    expect(await f.repo.check(f.uid, roadmap.id)).toEqual({ created: 1 });
    const rows = studyCandidates(f.clock.at, 'UTC', [], {
      ...roadmap,
      tasks: [
        task('mock', {
          kind: 'mock',
          allocations: [
            allocation('2028-03-02'),
            allocation('2028-03-05'),
            allocation('2028-02-25'),
          ],
        }),
      ],
    });
    expect(rows.filter((r) => r.kind === 'mock-schedule')).toHaveLength(1);
    expect(rows.some((r) => r.kind === 'missed-study')).toBe(false);
  });
});
