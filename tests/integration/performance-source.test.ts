import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { getApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { loadConfig } from '../../apps/api/src/config.js';
import { firebaseServices } from '../../apps/api/src/firebase.js';
import { performanceSources } from '../../apps/api/src/analytics/source.js';
import { submittedMistakeFixture } from '../fixtures/mistakes.js';
import { checkpointSessionFixture } from '../fixtures/checkpoint-session.js';
import { gradeCheckpointSubmission } from '../../apps/api/src/assessments/checkpoint-session-policy.js';
import { attemptNow } from '../fixtures/assessment-attempts.js';
import { promptFixture } from '../fixtures/prompt-exam.js';
import { promptStateSchema } from '@competencyprep/contracts';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Use isolated emulators.');
const config = loadConfig({ ...process.env, APP_ENV: 'test' });
firebaseServices(config);
const db = getFirestore(getApp(config.FIREBASE_PROJECT_ID)),
  users: string[] = [];
afterAll(async () => {
  for (const uid of users) await db.recursiveDelete(db.collection('users').doc(uid));
});
const owner = () => {
  const uid = `performance-${randomUUID()}`;
  users.push(uid);
  return { uid, doc: db.collection('users').doc(uid) };
};
const start = '2026-12-01T00:00:00.000Z';
const readTime = attemptNow.toISOString();

describe('personal performance source bounds', () => {
  const source = submittedMistakeFixture();
  const f = checkpointSessionFixture();
  const writing = promptStateSchema.parse({
    id: randomUUID(),
    task: promptFixture().task,
    partAAttemptId: null,
    status: 'submitted',
    startedAt: new Date(attemptNow.getTime() - 30000).toISOString(),
    deadlineAt: new Date(attemptNow.getTime() + 1770000).toISOString(),
    submittedAt: readTime,
    revision: 1,
    text: 'Synthetic response',
    rubricVersion: 'framework-v1',
    submissionReason: 'manual',
  });
  const submitted = {
    ...f.state,
    status: 'submitted' as const,
    submittedAt: readTime,
    submissionReason: 'manual' as const,
  };
  const checkpoint = {
    ...submitted,
    result: gradeCheckpointSubmission(submitted, f.prepared.material),
    serverTime: readTime,
  };
  const input = {
    attempts: { get: async () => source.view },
    checkpoints: { get: async () => checkpoint },
    practice: { get: async (): Promise<unknown> => null },
    approved: { get: async (): Promise<unknown> => ({ grade: { practical: [{ grade: null }] } }) },
    writing: {
      get: async () => ({
        ...writing,
        serverTime: readTime,
        candidateAiAccess: false as const,
        candidateInternetAccess: false as const,
        lockedClientVerified: false as const,
      }),
      result: async (): Promise<unknown> => {
        throw new Error('Moderation already supplies the score');
      },
      moderation: async (): Promise<unknown> => ({ totalMarks: 83, status: 'moderated' }),
    },
  };
  it('uses moderated writing, tolerates feedback records removed between reads, and selects only submitted dates', async () => {
    const { uid, doc } = owner(),
      outsider = owner();
    const records = [
      ['assessmentAttempts', source.view.id],
      ['checkpointSessions', f.state.id],
      ['promptAttempts', writing.id],
    ] as const;
    for (const [name, id] of records) {
      await doc
        .collection(name)
        .doc(id)
        .set({ state: { submittedAt: readTime } });
      await doc
        .collection(name)
        .doc(randomUUID())
        .set({ state: { submittedAt: null } });
      await doc
        .collection(name)
        .doc(randomUUID())
        .set({ state: { submittedAt: '2026-11-10T00:00:00.000Z' } });
    }
    await doc.collection('practiceEvaluations').doc(source.view.id).set({ fixture: true });
    await doc.collection('checkpointEvaluations').doc(f.state.id).set({ fixture: true });
    const old = db.batch();
    for (let i = 0; i < 101; i++)
      old.create(doc.collection('practiceEvaluations').doc(randomUUID()), { fixture: true });
    await old.commit();
    const reader = performanceSources(db, input);
    const report = await reader.assessments(uid, start);
    expect(report).toHaveLength(3);
    expect(report.find((r) => r.kind === 'checkpoint')?.practical).toEqual([]);
    expect(report.find((r) => r.kind === 'prompt')).toMatchObject({
      writingScore: 83,
      writingStatus: 'moderated',
    });
    expect(await reader.assessments(outsider.uid, start)).toEqual([]);
    const active = performanceSources(db, {
      ...input,
      attempts: { get: async () => ({ ...source.view, status: 'active', result: null }) },
      checkpoints: { get: async () => ({ ...checkpoint, result: null, status: 'active' }) },
      writing: {
        ...input.writing,
        get: async () => ({ ...(await input.writing.get()), status: 'writing', submittedAt: null }),
      },
    });
    expect(await active.assessments(uid, start)).toEqual([]);
    const unevaluated = performanceSources(db, {
      ...input,
      writing: { ...input.writing, moderation: async () => null, result: async () => null },
    });
    expect(
      (await unevaluated.assessments(uid, start)).find((r) => r.kind === 'prompt'),
    ).toMatchObject({ writingScore: null, writingStatus: null });
  });
  it('rejects an out-of-policy stored assessment count before reading or projecting any content', async () => {
    const { uid, doc } = owner(),
      batch = db.batch();
    for (let i = 0; i < 101; i++)
      batch.create(doc.collection('assessmentAttempts').doc(randomUUID()), {
        state: { submittedAt: readTime },
      });
    await batch.commit();
    const reader = performanceSources(db, input);
    await expect(reader.assessments(uid, start)).rejects.toMatchObject({ status: 503 });
  });
});
