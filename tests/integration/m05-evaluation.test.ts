import { performanceService } from '../../apps/api/src/analytics/service.js';
import { performanceSources } from '../../apps/api/src/analytics/source.js';
import { revisionRepository } from '../../apps/api/src/revision/repository.js';
import { revisionService } from '../../apps/api/src/revision/service.js';
import { assessmentRecordDigest } from '../../apps/api/src/assessments/record-digest.js';
import { roadmapService } from '../../apps/api/src/roadmaps/service.js';
import { roadmapRepository } from '../../apps/api/src/roadmaps/repository.js';
import { assessmentRemediationService } from '../../apps/api/src/assessments/remediation.js';
import { plan } from '../fixtures/roadmap.js';
import { afterAll, describe, it, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { getApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import request from 'supertest';
import pino from 'pino';
import { loadConfig } from '../../apps/api/src/config.js';
import { firebaseServices } from '../../apps/api/src/firebase.js';
import { createApp } from '../../apps/api/src/app.js';
import { aiAccess } from '../../apps/api/src/ai/access.js';
import { aiJobs } from '../../apps/api/src/ai/jobs.js';
import { aiIntegrationService } from '../../apps/api/src/ai/service.js';
import { integrationRepository } from '../../apps/api/src/ai/repository.js';
import { credentialVault } from '../../apps/api/src/ai/vault.js';
import { checkpointSessionRepository } from '../../apps/api/src/assessments/checkpoint-session-repository.js';
import { prepareCheckpointSession } from '../../apps/api/src/assessments/checkpoint-session-policy.js';
import { checkpointEvaluationService } from '../../apps/api/src/assessments/checkpoint-evaluation.js';
import { promptExamService } from '../../apps/api/src/assessments/prompt-exam.js';
import { assessmentContentService } from '../../apps/api/src/assessments/content-service.js';
import { practiceEvaluationService } from '../../apps/api/src/assessments/practice-evaluation.js';
import { attemptRepository } from '../../apps/api/src/assessments/attempt-repository.js';
import { assessmentAttemptService } from '../../apps/api/src/assessments/attempt-service.js';
import { memoryRepository } from '../../apps/api/src/memory/repository.js';
import { memoryService } from '../../apps/api/src/memory/service.js';
import { preferencesRepository } from '../../apps/api/src/learning/preferences.js';
import { proposedPolicy } from '../../apps/api/src/memory/progress.js';
import { emptyMemory } from '../../apps/api/src/memory/progress.js';
import { stageCheckpointEvidence } from '../../apps/api/src/memory/checkpoint-evidence.js';
import { gradeCheckpoint } from '../../apps/api/src/assessments/checkpoint-grading.js';
import { attemptDigest } from '../../apps/api/src/assessments/attempt-policy.js';
import { checkpointFixture } from '../fixtures/checkpoint.js';
import { promptFixture } from '../fixtures/prompt-exam.js';
import type { AiProvider } from '../../packages/contracts/src/index.js';
import type { Identity } from '../../apps/api/src/domain.js';
if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Use isolated emulators.');
const config = loadConfig({ ...process.env, APP_ENV: 'test' }),
  services = firebaseServices(config),
  db = getFirestore(getApp(config.FIREBASE_PROJECT_ID)),
  clean = new Set<string>(),
  users = new Set<string>();
const provider: AiProvider = {
  id: 'synthetic-evaluation',
  label: 'Synthetic evaluation only',
  protocol: 'openai-chat',
  baseUrl: 'https://synthetic.example.test/v1',
};
afterAll(async () => {
  for (const uid of users)
    await db.recursiveDelete(db.collection('users').doc(encodeURIComponent(uid)));
  for (const path of clean) await db.doc(path).delete();
});
async function fixture() {
  const f = checkpointFixture(),
    uid = `m05-evaluation-${randomUUID()}`,
    identity: Identity = {
      uid,
      email: 'synthetic@example.test',
      emailVerified: true,
      displayName: 'Synthetic evaluator',
      authTime: 0,
      capabilities: [],
    };
  users.add(uid);
  let clock = new Date('2026-12-06T10:00:00Z'),
    calls = 0,
    replyOverride: string | undefined,
    onCall: (() => Promise<void>) | undefined;
  const now = () => clock,
    credentials = integrationRepository(db),
    vault = credentialVault(Buffer.alloc(32, 3).toString('base64')),
    access = aiAccess(db, now),
    integrations = aiIntegrationService({
      providers: [provider],
      repository: credentials,
      vault,
      access,
      now,
      transport: async () => ({ text: 'OK', inputTokens: 1, outputTokens: 1 }),
    });
  await integrations.save(identity, {
    providerId: provider.id,
    model: 'synthetic/model',
    apiKey: 'synthetic-provider-credential',
    consent: true,
  });
  const jobs = aiJobs({
      db,
      providers: [provider],
      credentials,
      vault,
      access,
      now,
      transport: async (_p, _key, _m, prompt, options) => {
        calls++;
        expect(options?.temperature).toBe(0);
        await onCall?.();
        if (replyOverride !== undefined)
          return { text: replyOverride, inputTokens: 10, outputTokens: 10 };
        const data = JSON.parse(prompt.split('DATA_JSON\n')[1]!.split('\nEND_DATA_JSON')[0]!) as {
          response?: string;
          rubric?: { criteria: { id: string }[] };
        };
        let value: unknown;
        if (prompt.startsWith('NSCT_PROMPT')) {
          const pf = promptFixture();
          value = pf.rating;
          if (!data.response?.trim()) pf.rating.criteria.forEach((c) => (c.indicators = []));
        } else if (prompt.startsWith('ASSESSMENT_DRAFT'))
          value = {
            questions: [
              {
                ...f.material.objective[0],
                question: {
                  ...f.material.objective[0]!.question,
                  provenance: 'ai-assisted-practice',
                },
                review: { status: 'draft' },
              },
            ],
          };
        else
          value = {
            ratings: data.rubric!.criteria.map((c) => ({
              criterionId: c.id,
              level: data.response?.trim() ? 4 : 0,
              explanation: 'Synthetic rubric evidence, not vendor quality verification.',
              evidence: data.response?.trim()
                ? [{ start: 0, end: data.response.length, quote: data.response }]
                : [],
            })),
          };
        return { text: JSON.stringify(value), inputTokens: 10, outputTokens: 10 };
      },
    }),
    catalogue = { ...services.catalogue, get: async () => f.source },
    memory = memoryService(memoryRepository(db, now), catalogue, now),
    mapId = randomUUID(),
    sessions = checkpointSessionRepository(db, now),
    evaluator = checkpointEvaluationService(db, sessions, catalogue, jobs, now),
    bankStore = {
      ...(
        await import('../../apps/api/src/assessments/bank-repository.js')
      ).assessmentBankRepository(db),
      loadForAttempt: async () => f.snapshot,
    },
    attempts = assessmentAttemptService(attemptRepository(db, now), bankStore, catalogue),
    prompt = promptExamService(db, access, jobs, attempts, now),
    content = assessmentContentService(
      db,
      attempts,
      services.checkpointSessions,
      catalogue,
      jobs,
      now,
    ),
    practice = practiceEvaluationService(db, attempts, jobs, now);
  await memory.create(uid, mapId, {
    title: 'Synthetic trusted evaluation map',
    curriculum: { id: f.source.id, version: f.source.version },
    programme: null,
    timeZone: 'Asia/Karachi',
  });
  async function session(answers = f.answers) {
    const id = randomUUID();
    await sessions.create(
      uid,
      id,
      attemptDigest(id),
      prepareCheckpointSession(f.material, mapId, clock.toISOString(), 'a'.repeat(64)),
    );
    await sessions.change(uid, id, 'submit', { expectedRevision: 0, answers }, randomUUID());
    return id;
  }
  async function task() {
    const t = promptFixture().task,
      key = randomUUID();
    clean.add(`promptTaskVersions/${attemptDigest([t.id, t.version])}`);
    clean.add(`promptTaskRequests/${attemptDigest([uid, key])}`);
    await prompt.publish({ ...identity, capabilities: ['assessment:publish'] }, t, key);
    return t;
  }
  async function writing() {
    const t = await task();
    return prompt.start(identity, { task: { id: t.id, version: t.version } }, randomUUID());
  }
  const api = createApp({
    config,
    ...services,
    identities: { ...services.identities, verify: async () => identity },
    aiAccess: access,
    promptExams: prompt,
    checkpointEvaluations: evaluator,
    practiceEvaluations: practice,
    assessmentContent: content,
    assessmentAttempts: attempts,
    logger: pino({ level: 'silent' }),
  });
  clean.add('assessmentAiUsage/2026-12-06');
  return {
    f,
    uid,
    identity,
    now,
    access,
    jobs,
    credentials,
    integrations,
    memory,
    mapId,
    sessions,
    evaluator,
    attempts,
    prompt,
    content,
    practice,
    api,
    session,
    task,
    writing,
    get calls() {
      return calls;
    },
    setClock: (v: Date) => {
      clock = v;
    },
    setReply: (v: string | undefined) => {
      replyOverride = v;
    },
    onCall: (fn: () => Promise<void>) => {
      onCall = fn;
    },
  };
}
describe('trusted checkpoint evaluations and atomic M03 evidence', () => {
  it('commits computed objective/practical receipts once; only a subsequent completed checkpoint supplies scored revision', async () => {
    const t = await fixture(),
      id = await t.session(),
      key = randomUUID(),
      value = await t.evaluator.evaluate(t.identity, id, { aiConsent: true }, key);
    expect(value.grade.outcome).toBe('passed');
    expect(value.receiptIds).toHaveLength(2);
    expect(value.progress.state).not.toBe('mastered');
    expect(t.calls).toBe(1);
    expect(await t.evaluator.evaluate(t.identity, id, { aiConsent: true }, key)).toEqual(value);
    expect(t.calls).toBe(1);
    const next = await t.session();
    const repeated = await t.evaluator.evaluate(
      t.identity,
      next,
      { aiConsent: true },
      randomUUID(),
    );
    expect(repeated.receiptIds).toHaveLength(3);
    const detail = await t.memory.detail(t.uid, t.mapId, 'topic-1');
    expect(detail.state.attempts).toBe(2);
    expect(detail.state.evidence).toHaveLength(5);
    expect(detail.state.evidence.filter((e) => e.kind === 'revision')).toHaveLength(1);
    expect(detail.state.evidence.every((e) => e.score === 100)).toBe(true);
  });
  it('rejects client score injection, absent consent, active work and another owner', async () => {
    const t = await fixture(),
      id = await t.session();
    await expect(
      t.evaluator.evaluate(t.identity, id, { aiConsent: true, score: 100 }, randomUUID()),
    ).rejects.toThrow();
    await expect(
      t.evaluator.evaluate(t.identity, id, { aiConsent: false }, randomUUID()),
    ).rejects.toThrow();
    await expect(t.evaluator.get('another-owner', id)).rejects.toMatchObject({ status: 404 });
    const active = randomUUID();
    await t.sessions.create(
      t.uid,
      active,
      'b'.repeat(64),
      prepareCheckpointSession(t.f.material, t.mapId, t.now().toISOString(), 'b'.repeat(64)),
    );
    await expect(
      t.evaluator.evaluate(t.identity, active, { aiConsent: true }, randomUUID()),
    ).rejects.toMatchObject({ status: 409 });
    expect(t.calls).toBe(0);
  });
  it('does not persist a grade or memory receipts for malformed or mismatched quote evidence', async () => {
    const t = await fixture(),
      id = await t.session();
    t.setReply(
      JSON.stringify({
        ratings: t.f.evaluation.ratings.map((r) => ({
          ...r,
          evidence: [{ start: 0, end: 3, quote: 'bad' }],
        })),
      }),
    );
    await expect(
      t.evaluator.evaluate(t.identity, id, { aiConsent: true }, randomUUID()),
    ).rejects.toMatchObject({ status: 422 });
    expect(await t.evaluator.get(t.uid, id)).toBeNull();
    expect((await t.memory.detail(t.uid, t.mapId, 'topic-1')).state.evidence).toHaveLength(0);
  });
  it('records corrective failure for blank work, cannot self-review, and accepts a separately authorized human evaluation', async () => {
    const t = await fixture(),
      id = await t.session(t.f.answers.filter((a) => !('text' in a))),
      value = await t.evaluator.evaluate(t.identity, id, { aiConsent: true }, randomUUID());
    expect(value.grade.outcome).toBe('needs-corrective-practice');
    expect(value.grade.practical[0]!.grade!.percentage).toBe(0);
    const otherId = await t.session();
    await expect(
      t.evaluator.review({ ...t.identity, capabilities: ['assessment:grade'] }, otherId, {
        ownerUid: t.uid,
        evaluations: [t.f.evaluationEntry],
      }),
    ).rejects.toMatchObject({ status: 403 });
    const human = {
      ...t.identity,
      uid: `reviewer-${randomUUID()}`,
      capabilities: ['assessment:grade'],
    };
    users.add(human.uid);
    const result = await t.evaluator.review(human, otherId, {
      ownerUid: t.uid,
      evaluations: [t.f.evaluationEntry],
    });
    expect(result.assistance).toBe('human-reviewed');
    const material = await t.evaluator.reviewMaterial(human, otherId, t.uid);
    expect(material.answers).toEqual(expect.arrayContaining(t.f.answers));
    await expect(t.evaluator.reviewMaterial(t.identity, otherId, t.uid)).rejects.toMatchObject({
      status: 403,
    });
    expect(result.grade.objective.percentage).toBe(100);
  });
  it('rolls back final result and every receipt when the memory map is missing', async () => {
    const t = await fixture(),
      id = await t.session();
    await db.recursiveDelete(
      db.collection('users').doc(t.uid).collection('memoryMaps').doc(t.mapId),
    );
    await expect(
      t.evaluator.evaluate(t.identity, id, { aiConsent: true }, randomUUID()),
    ).rejects.toMatchObject({ status: 404 });
    expect(await t.evaluator.get(t.uid, id)).toBeNull();
  });
});
describe('prompt writing, AI fences, evaluation and moderation', () => {
  it('pins a reviewed task, hides its scenario from shared metadata, blocks candidate AI, and preserves deadline across replay/reload', async () => {
    const t = await fixture(),
      task = await t.task(),
      key = randomUUID(),
      s = await t.prompt.start(t.identity, { task: { id: task.id, version: task.version } }, key);
    expect(JSON.stringify(await t.prompt.tasks())).not.toContain(task.scenario);
    expect(
      (await t.prompt.start(t.identity, { task: { id: task.id, version: task.version } }, key))
        .deadlineAt,
    ).toBe(s.deadlineAt);
    await expect(t.access.run(t.uid, async () => true)).rejects.toMatchObject({ status: 423 });
    await expect(t.integrations.probe(t.identity)).rejects.toMatchObject({ status: 423 });
    await request(t.api)
      .get('/api/v1/mentor/sessions')
      .auth('synthetic', { type: 'bearer' })
      .expect(423);
    await expect(
      t.prompt.start(t.identity, { task: { id: task.id, version: task.version } }, randomUUID()),
    ).rejects.toMatchObject({ status: 423 });
  });
  it('fences writing issuance against an already active outbound request and releases the fence after completion', async () => {
    const t = await fixture();
    let release!: () => void, started!: () => void;
    const start = new Promise<void>((r) => {
        started = r;
      }),
      wait = new Promise<void>((r) => {
        release = r;
      });
    const running = t.access.run(t.uid, async () => {
      started();
      await wait;
    });
    await start;
    const task = await t.task();
    await expect(
      t.prompt.start(t.identity, { task: { id: task.id, version: task.version } }, randomUUID()),
    ).rejects.toMatchObject({ code: 'AI_REQUEST_ACTIVE' });
    release();
    await running;
    expect(
      (
        await t.prompt.start(
          t.identity,
          { task: { id: task.id, version: task.version } },
          randomUUID(),
        )
      ).status,
    ).toBe('writing');
  });
  it('converges saved UUID retries, rejects changed content and stale revisions, and excludes late text at authoritative expiry', async () => {
    const t = await fixture(),
      s = await t.writing(),
      key = randomUUID(),
      body = { expectedRevision: 0, text: 'Saved server response' };
    const saved = await t.prompt.change(t.uid, s.id, 'save', body, key);
    expect(saved.revision).toBe(1);
    expect((await t.prompt.change(t.uid, s.id, 'save', body, key)).revision).toBe(1);
    await expect(
      t.prompt.change(t.uid, s.id, 'save', { ...body, text: 'changed' }, key),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
    await expect(t.prompt.change(t.uid, s.id, 'save', body, randomUUID())).rejects.toMatchObject({
      code: 'REVISION_CONFLICT',
    });
    t.setClock(new Date(s.deadlineAt));
    await expect(
      t.prompt.change(
        t.uid,
        s.id,
        'save',
        { expectedRevision: 1, text: 'Late text' },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ code: 'PROMPT_SUBMITTED' });
    const expired = await t.prompt.get(t.uid, s.id);
    expect(expired.text).toBe(body.text);
    expect(expired.submissionReason).toBe('deadline');
    expect(await t.access.run(t.uid, async () => true)).toBe(true);
  });
  it('runs two independent evaluations after writing ends and enforces separate authorized human moderation', async () => {
    const t = await fixture(),
      s = await t.writing(),
      text = promptFixture().text;
    await t.prompt.change(t.uid, s.id, 'submit', { expectedRevision: 0, text }, randomUUID());
    const result = await t.prompt.evaluate(t.identity, s.id, { aiConsent: true }, randomUUID());
    expect(result.totalMarks).toBe(100);
    expect(result.runs).toHaveLength(2);
    expect(result.runs[0]!.id).not.toBe(result.runs[1]!.id);
    expect(t.calls).toBe(2);
    expect(await t.prompt.evaluate(t.identity, s.id, { aiConsent: true }, randomUUID())).toEqual(
      result,
    );
    const body = {
      ownerUid: t.uid,
      rating: promptFixture().rating,
      note: 'Synthetic authorized moderation confirms these indicator observations.',
    };
    await expect(
      t.prompt.moderate({ ...t.identity, capabilities: ['assessment:grade'] }, s.id, body),
    ).rejects.toMatchObject({ status: 403 });
    const reviewer = {
      ...t.identity,
      uid: `reviewer-${randomUUID()}`,
      capabilities: ['assessment:grade'],
    };
    users.add(reviewer.uid);
    const reviewed = await t.prompt.moderate(reviewer, s.id, body);
    expect(reviewed.totalMarks).toBe(100);
    expect(reviewed.status).toBe('moderated');
    expect((await t.prompt.reviewMaterial(reviewer, s.id, t.uid)).state.text).toBe(text);
    expect(Array.isArray(await t.prompt.reviewQueue(reviewer))).toBe(true);
    await expect(
      t.prompt.moderate(reviewer, s.id, {
        ...body,
        note: 'Changed adjudication cannot rewrite immutable moderation.',
      }),
    ).rejects.toMatchObject({ code: 'MODERATION_IMMUTABLE' });
    expect((await t.prompt.moderation(t.uid, s.id))!.totalMarks).toBe(100);
  });
  it('prevents task replacement, missing descriptors, unverified starting, score injection and cross-owner reads', async () => {
    const t = await fixture(),
      task = await t.task();
    await expect(
      t.prompt.publish(
        { ...t.identity, capabilities: ['assessment:publish'] },
        { ...task, title: 'Changed immutable task' },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ code: 'VERSION_EXISTS' });
    await expect(
      t.prompt.publish(
        { ...t.identity, capabilities: ['assessment:publish'] },
        { ...task, id: `task-${randomUUID()}`, indicatorDescriptors: {} },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ status: 422 });
    await expect(
      t.prompt.start(
        { ...t.identity, emailVerified: false },
        { task: { id: task.id, version: task.version } },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ status: 403 });
    const s = await t.writing();
    await expect(t.prompt.get('another-owner', s.id)).rejects.toMatchObject({ status: 404 });
    await expect(
      t.prompt.change(
        t.uid,
        s.id,
        'submit',
        { expectedRevision: 0, text: 'test', marks: 100 },
        randomUUID(),
      ),
    ).rejects.toThrow();
    expect((await t.prompt.get(t.uid, s.id)).status).toBe('writing');
  });
});
describe('assessment AI budgets, provenance, reporting and diagnostics', () => {
  it('fails closed without a connection, rejects provider changes during a request, and consumes bounded attempts even on invalid output', async () => {
    const t = await fixture(),
      id = await t.session();
    await t.integrations.remove(t.identity);
    await expect(
      t.evaluator.evaluate(t.identity, id, { aiConsent: true }, randomUUID()),
    ).rejects.toMatchObject({ code: 'AI_NOT_CONFIGURED' });
    await t.integrations.save(t.identity, {
      providerId: provider.id,
      model: 'synthetic/model',
      apiKey: 'synthetic-credential',
      consent: true,
    });
    t.onCall(async () => {
      await t.integrations.remove(t.identity);
    });
    await expect(
      t.evaluator.evaluate(t.identity, id, { aiConsent: true }, randomUUID()),
    ).rejects.toMatchObject({ code: 'AI_CONFIGURATION_CHANGED' });
    expect(await t.evaluator.get(t.uid, id)).toBeNull();
  });
  it('enforces owner request budgets and does not send work after consent denial', async () => {
    const t = await fixture(),
      id = await t.session();
    await db
      .collection('users')
      .doc(t.uid)
      .collection('private')
      .doc('assessmentAiUsage')
      .set({ day: '2026-12-06', count: 10 });
    await expect(
      t.evaluator.evaluate(t.identity, id, { aiConsent: true }, randomUUID()),
    ).rejects.toMatchObject({ code: 'AI_EVALUATION_LIMIT' });
    expect(t.calls).toBe(0);
  });
  it('keeps generated proposals unreviewed and reports scoped to owner-issued question versions', async () => {
    const t = await fixture(),
      editor = { ...t.identity, capabilities: ['assessment:publish'] },
      draft = await t.content
        .draft(
          editor,
          {
            curriculum: { id: t.f.source.id, version: t.f.source.version },
            courseId: 'foundations',
            topicId: 'topic-1',
            count: 1,
            aiConsent: true,
          },
          randomUUID(),
        )
        .catch((e) => {
          throw e;
        });
    expect(draft.status).toBe('unreviewed');
    expect(draft.questions[0]!.review.status).toBe('draft');
    const paper = await t.attempts.create(
        t.identity,
        { ...t.f.input, mode: 'practice' },
        randomUUID(),
      ),
      body = {
        kind: 'practice',
        attemptId: paper.attempt.id,
        questionId: paper.attempt.questions[0]!.id,
        category: 'unclear',
        description: 'Synthetic ambiguity report for publisher review.',
      },
      key = randomUUID(),
      report = await t.content.report(t.identity, body, key);
    clean.add(`assessmentReports/${report.id}`);
    expect(await t.content.report(t.identity, body, key)).toEqual(report);
    await expect(
      t.content.report(t.identity, { ...body, questionId: 'foreign-question' }, randomUUID()),
    ).rejects.toMatchObject({ status: 404 });
    await expect(t.content.queue(t.identity)).rejects.toMatchObject({ status: 403 });
    await t.content.resolve(editor, report.id, {
      expectedRevision: 0,
      status: 'reviewed',
      note: 'Publish a corrected future version; do not rewrite issued grades.',
    });
    await expect(
      t.content.resolve(editor, report.id, {
        expectedRevision: 0,
        status: 'dismissed',
        note: 'Stale review must be rejected.',
      }),
    ).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
  });
  it('grades written practice without mastery and saves only trusted diagnostic summaries while preserving editable preferences', async () => {
    const t = await fixture(),
      p = await t.attempts.create(t.identity, { ...t.f.input, questionCount: 6 }, randomUUID());
    await t.attempts.change(
      t.uid,
      p.attempt.id,
      'submit',
      {
        expectedRevision: 0,
        answers: t.f.answers.filter((a) => p.attempt.questions.some((q) => q.id === a.questionId)),
      },
      randomUUID(),
    );
    const result = await t.practice.evaluate(
      t.identity,
      p.attempt.id,
      { aiConsent: true },
      randomUUID(),
    );
    expect(result.masteryAwarded).toBe(false);
    expect(result.grade.practical).toHaveLength(1);
    await expect(t.practice.diagnostic(t.identity, p.attempt.id, {})).rejects.toMatchObject({
      code: 'DIAGNOSTIC_REQUIRED',
    });
    const d = await t.attempts.create(
      t.identity,
      { ...t.f.input, mode: 'diagnostic', wrongAnswerPenaltyBps: 0 },
      randomUUID(),
    );
    await t.attempts.change(t.uid, d.attempt.id, 'submit', { expectedRevision: 0 }, randomUUID());
    const summary = await t.practice.diagnostic(t.identity, d.attempt.id, {}),
      prefs = preferencesRepository(db);
    const old = await prefs.get(t.uid);
    expect(old.diagnostic).toEqual(summary);
    const updated = await prefs.replace(t.uid, { expectedRevision: old.revision, preferences: {} });
    expect(updated.diagnostic).toEqual(summary);
    expect(await t.practice.diagnostic(t.identity, d.attempt.id, {})).toEqual(summary);
  });
});

describe('M05 HTTP and failure-path regression', () => {
  it('copies only owned saved rubric explanations through the revision API and preserves results on replay', async () => {
    const t = await fixture(),
      other = await fixture(),
      id = await t.session();
    const auth = { type: 'bearer' as const },
      key = randomUUID();
    const item = t.f.material.practical[0]!.question.id;
    const source = { kind: 'checkpoint', id, item };
    const save = (app: typeof t.api, body: object, operation: string = key) =>
      request(app)
        .post('/api/v1/revision-feedback')
        .auth('synthetic', auth)
        .set('Idempotency-Key', operation)
        .send(body);
    await save(t.api, source).expect(404);
    await request(t.api)
      .post(`/api/v1/checkpoint-sessions/${id}/evaluate`)
      .auth('synthetic', auth)
      .set('Idempotency-Key', randomUUID())
      .send({ aiConsent: true })
      .expect(200);
    const good = await save(t.api, source).expect(201);
    const replay = await save(t.api, source).expect(201);
    expect(replay.body.data).toEqual(good.body.data);
    await save(t.api, { ...source, providerId: 'forged' }).expect(400);
    await save(other.api, source, randomUUID()).expect(404);
    const note = (
      await request(t.api)
        .get(`/api/v1/study-materials/${good.body.data.id}`)
        .auth('synthetic', auth)
        .expect(200)
    ).body.data;
    expect(note).toMatchObject({
      origin: 'assessment-feedback',
      kind: 'note',
      feedback: { assistance: 'ai-assisted', source },
    });
    expect(note.body).toContain('Synthetic rubric evidence');
    expect(note.body).not.toContain('score');
    expect((await t.evaluator.get(t.uid, id)).evaluations[0].evaluation.evaluationId).toBe(
      note.feedback.evaluationId,
    );
    const receipt = await db
      .collection('users')
      .doc(t.uid)
      .collection('revisionOperations')
      .doc(key)
      .get();
    expect(JSON.stringify(receipt.data())).not.toContain('Synthetic rubric evidence');
  });

  it('exposes protected evaluation, writing, reports and diagnostic routes without granting a score setter', async () => {
    const t = await fixture(),
      auth = { type: 'bearer' as const },
      id = await t.session();
    await request(t.api)
      .get(`/api/v1/checkpoint-sessions/${id}/evaluation`)
      .auth('synthetic', auth)
      .expect(200);
    await request(t.api)
      .post(`/api/v1/checkpoint-sessions/${id}/evaluate`)
      .auth('synthetic', auth)
      .set('Idempotency-Key', randomUUID())
      .send({ aiConsent: true })
      .expect(200);
    await request(t.api)
      .post(`/api/v1/admin/checkpoint-sessions/${id}/review`)
      .auth('synthetic', auth)
      .send({})
      .expect(403);
    const p = await t.attempts.create(
      t.identity,
      { ...t.f.input, mode: 'diagnostic', wrongAnswerPenaltyBps: 0 },
      randomUUID(),
    );
    await t.attempts.change(t.uid, p.attempt.id, 'submit', { expectedRevision: 0 }, randomUUID());
    await request(t.api)
      .get(`/api/v1/assessment-attempts/${p.attempt.id}/comparison`)
      .auth('synthetic', auth)
      .expect(200);
    await request(t.api)
      .get(`/api/v1/assessment-attempts/${p.attempt.id}/evaluation`)
      .auth('synthetic', auth)
      .expect(200);
    await request(t.api)
      .post(`/api/v1/assessment-attempts/${p.attempt.id}/evaluate`)
      .auth('synthetic', auth)
      .set('Idempotency-Key', randomUUID())
      .send({ aiConsent: true })
      .expect(409);
    await request(t.api)
      .post(`/api/v1/assessment-attempts/${p.attempt.id}/diagnostic`)
      .auth('synthetic', auth)
      .send({})
      .expect(200);
    const report = await request(t.api)
      .post('/api/v1/assessment-reports')
      .auth('synthetic', auth)
      .set('Idempotency-Key', randomUUID())
      .send({
        kind: 'practice',
        attemptId: p.attempt.id,
        questionId: p.attempt.questions[0]!.id,
        category: 'unclear',
        description: 'Synthetic HTTP report for curriculum publisher review.',
      })
      .expect(201);
    clean.add(`assessmentReports/${report.body.data.id}`);
    await request(t.api).get('/api/v1/assessment-reports').auth('synthetic', auth).expect(200);
    await request(t.api)
      .get('/api/v1/admin/assessment/reports')
      .auth('synthetic', auth)
      .expect(403);
    await request(t.api)
      .put(`/api/v1/admin/assessment/reports/${report.body.data.id}`)
      .auth('synthetic', auth)
      .send({})
      .expect(403);
    await request(t.api)
      .post('/api/v1/admin/assessment/question-drafts')
      .auth('synthetic', auth)
      .send({})
      .expect(403);
    await request(t.api).get('/api/v1/prompt-tasks').auth('synthetic', auth).expect(200);
    await request(t.api)
      .post('/api/v1/admin/prompt-tasks')
      .auth('synthetic', auth)
      .send({})
      .expect(403);
    const task = await t.task(),
      writing = await request(t.api)
        .post('/api/v1/prompt-attempts')
        .auth('synthetic', auth)
        .set('Idempotency-Key', randomUUID())
        .send({ task: { id: task.id, version: task.version } })
        .expect(201),
      wid = writing.body.data.id;
    await request(t.api).get('/api/v1/prompt-attempts').auth('synthetic', auth).expect(200);
    await request(t.api).get(`/api/v1/prompt-attempts/${wid}`).auth('synthetic', auth).expect(200);
    await request(t.api)
      .put(`/api/v1/prompt-attempts/${wid}/responses`)
      .auth('synthetic', auth)
      .set('Idempotency-Key', randomUUID())
      .send({ expectedRevision: 0, text: promptFixture().text })
      .expect(200);
    await request(t.api)
      .post(`/api/v1/prompt-attempts/${wid}/submit`)
      .auth('synthetic', auth)
      .set('Idempotency-Key', randomUUID())
      .send({ expectedRevision: 1, text: promptFixture().text })
      .expect(200);
    await request(t.api)
      .get(`/api/v1/prompt-attempts/${wid}/evaluation`)
      .auth('synthetic', auth)
      .expect(200);
    await request(t.api)
      .post(`/api/v1/prompt-attempts/${wid}/evaluate`)
      .auth('synthetic', auth)
      .set('Idempotency-Key', randomUUID())
      .send({ aiConsent: true })
      .expect(200);
    await request(t.api)
      .get(`/api/v1/prompt-attempts/${wid}/moderation`)
      .auth('synthetic', auth)
      .expect(200);
    await request(t.api)
      .post(`/api/v1/admin/prompt-attempts/${wid}/moderation`)
      .auth('synthetic', auth)
      .send({})
      .expect(403);
  });
  it('compares only previous equivalent paper settings and reports a computed score change', async () => {
    const t = await fixture(),
      input = { ...t.f.input, mode: 'diagnostic', wrongAnswerPenaltyBps: 0, questionCount: 5 },
      first = await t.attempts.create(t.identity, input, randomUUID());
    await expect(t.attempts.compare(t.uid, first.attempt.id)).rejects.toMatchObject({
      code: 'ATTEMPT_ACTIVE',
    });
    await t.attempts.change(
      t.uid,
      first.attempt.id,
      'submit',
      { expectedRevision: 0 },
      randomUUID(),
    );
    expect((await t.attempts.compare(t.uid, first.attempt.id)).previousId).toBeNull();
    t.setClock(new Date(t.now().getTime() + 1000));
    const next = await t.attempts.create(t.identity, input, randomUUID());
    await t.attempts.change(
      t.uid,
      next.attempt.id,
      'submit',
      { expectedRevision: 0, answers: t.f.answers.filter((a) => 'selectedOptionIds' in a) },
      randomUUID(),
    );
    expect(await t.attempts.compare(t.uid, next.attempt.id)).toMatchObject({
      previousId: first.attempt.id,
      percentagePointChange: 100,
    });
    t.setClock(new Date(t.now().getTime() + 1000));
    const different = await t.attempts.create(
      t.identity,
      { ...input, questionCount: 4 },
      randomUUID(),
    );
    await t.attempts.change(
      t.uid,
      different.attempt.id,
      'submit',
      { expectedRevision: 0 },
      randomUUID(),
    );
    expect((await t.attempts.compare(t.uid, different.attempt.id)).previousId).toBeNull();
  });
  it('fences UUID reuse, in-flight jobs, failed retry budgets, malformed replies, token ceilings and stale configurations', async () => {
    const t = await fixture(),
      id = randomUUID(),
      parse = (v: unknown) => z.string().parse(v),
      run = (input: unknown = {}, fn: () => Promise<string> = async () => 'cached') =>
        t.jobs.run(t.identity, 'job-test', id, input, parse, fn);
    expect(await run()).toBe('cached');
    expect(await run()).toBe('cached');
    await expect(run({ different: true })).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
    await expect(
      t.jobs.run(
        { ...t.identity, emailVerified: false },
        'test',
        randomUUID(),
        {},
        parse,
        async () => 'x',
      ),
    ).rejects.toMatchObject({ status: 403 });
    const activeId = randomUUID();
    let start!: () => void, release!: () => void;
    const started = new Promise<void>((r) => {
        start = r;
      }),
      wait = new Promise<void>((r) => {
        release = r;
      });
    const active = t.jobs.run(t.identity, 'active', activeId, {}, parse, async () => {
      start();
      await wait;
      return 'done';
    });
    await started;
    await expect(
      t.jobs.run(t.identity, 'active', activeId, {}, parse, async () => 'bad'),
    ).rejects.toMatchObject({ code: 'AI_EVALUATION_ACTIVE' });
    release();
    await active;
    const failureId = randomUUID();
    for (let n = 0; n < 3; n++)
      await expect(
        t.jobs.run(t.identity, 'failed', failureId, {}, parse, async () => {
          throw new Error('Private provider failure should not leak.');
        }),
      ).rejects.toMatchObject({ code: 'AI_EVALUATION_INVALID' });
    await expect(
      t.jobs.run(t.identity, 'failed', failureId, {}, parse, async () => 'bad'),
    ).rejects.toMatchObject({ code: 'AI_EVALUATION_LIMIT' });
    await db
      .collection('users')
      .doc(t.uid)
      .collection('private')
      .doc('assessmentAiUsage')
      .set({ day: '2026-12-06', count: 0, reservedTokens: 200000 });
    const session = await t.session();
    await expect(
      t.evaluator.evaluate(t.identity, session, { aiConsent: true }, randomUUID()),
    ).rejects.toMatchObject({ code: 'AI_EVALUATION_TOKEN_LIMIT' });
    expect(t.calls).toBe(0);
  });
  it('rejects corrupted AI gate state, limits parallel leases and releases leases after failure', async () => {
    const t = await fixture(),
      ref = db.collection('users').doc(t.uid).collection('private').doc('aiAccess');
    await ref.set({ writing: 'invalid', leases: [] });
    await expect(t.access.assertAllowed(t.uid)).rejects.toMatchObject({
      code: 'AI_GATE_UNAVAILABLE',
    });
    await ref.delete();
    const holds: Promise<void>[] = [],
      releases: (() => void)[] = [];
    for (let n = 0; n < 8; n++) {
      let started!: () => void;
      const start = new Promise<void>((r) => {
        started = r;
      });
      holds.push(
        t.access.run(t.uid, async () => {
          started();
          await new Promise<void>((r) => releases.push(r));
        }),
      );
      await start;
    }
    await expect(t.access.run(t.uid, async () => true)).rejects.toMatchObject({
      code: 'AI_REQUEST_LIMIT',
    });
    releases.forEach((r) => r());
    await Promise.all(holds);
    await expect(
      t.access.run(t.uid, async () => {
        throw new Error('synthetic failure');
      }),
    ).rejects.toThrow('synthetic failure');
    expect(await t.access.run(t.uid, async () => true)).toBe(true);
  });
  it('rejects expired job commits, oversized prompts/results and invalid provider data before caching', async () => {
    const t = await fixture(),
      parse = (v: unknown) => z.string().parse(v);
    await expect(
      t.jobs.run(t.identity, 'stale', randomUUID(), {}, parse, async () => {
        t.setClock(new Date(t.now().getTime() + 1200001));
        return 'stale';
      }),
    ).rejects.toMatchObject({ code: 'AI_EVALUATION_STALE' });
    await expect(
      t.jobs.run(t.identity, 'large-input', randomUUID(), {}, parse, async (call) =>
        call('x'.repeat(100001)),
      ),
    ).rejects.toMatchObject({ code: 'AI_EVALUATION_TOO_LARGE' });
    await expect(
      t.jobs.run(t.identity, 'large-result', randomUUID(), {}, parse, async () =>
        'x'.repeat(600001),
      ),
    ).rejects.toMatchObject({ code: 'AI_EVALUATION_TOO_LARGE' });
    t.setReply('x'.repeat(100001));
    await expect(
      t.jobs.run(t.identity, 'large-output', randomUUID(), {}, parse, async (call) => call('test')),
    ).rejects.toMatchObject({ code: 'AI_EVALUATION_INVALID' });
  });
});

describe('checkpoint gate preservation and prompt phase integrity', () => {
  it('unlocks only under approved memory policy and revokes mastery when a stricter objective or criterion gate fails', async () => {
    const active = db.collection('masteryPolicySettings').doc('active'),
      original = await active.get();
    try {
      await active.set({ policy: { ...proposedPolicy, version: 'synthetic-m05-policy' } });
      const t = await fixture(),
        first = await t.session();
      await t.evaluator.evaluate(t.identity, first, { aiConsent: true }, randomUUID());
      const second = await t.session(),
        passed = await t.evaluator.evaluate(t.identity, second, { aiConsent: true }, randomUUID());
      expect(passed.progress.state).toBe('mastered');
      t.f.material.definition.minimumObjectivePercentage = 100;
      const wrong = t.f.answers.map((a, i) => (i === 0 ? { ...a, selectedOptionIds: ['a'] } : a)),
        third = await t.session(wrong),
        failed = await t.evaluator.evaluate(t.identity, third, { aiConsent: true }, randomUUID());
      expect(failed.grade.objective.percentage).toBe(80);
      expect(failed.grade.objective.passed).toBe(false);
      expect(failed.progress.state).not.toBe('mastered');
      expect(failed.progress.score).toBeLessThan(80);
      t.f.material.definition.minimumObjectivePercentage = 80;
      const fourth = await t.session(),
        reviewer = {
          ...t.identity,
          uid: `reviewer-${randomUUID()}`,
          capabilities: ['assessment:grade'],
        };
      users.add(reviewer.uid);
      const entry = structuredClone(t.f.evaluationEntry);
      entry.evaluation.ratings[1]!.level = 0;
      entry.evaluation.ratings[1]!.evidence = [];
      const rubricFailed = await t.evaluator.review(reviewer, fourth, {
        ownerUid: t.uid,
        evaluations: [entry],
      });
      expect(rubricFailed.grade.practical[0]!.grade!.percentage).toBe(90);
      expect(rubricFailed.grade.practical[0]!.grade!.passed).toBe(false);
      expect(rubricFailed.progress.score).toBeLessThan(80);
      expect(rubricFailed.progress.state).not.toBe('mastered');
    } finally {
      if (original.exists) await active.set(original.data()!);
      else await active.delete();
    }
  });
  it('does not reset full mock time, reuse a Part A claim, or accept unsubmitted Part A work', async () => {
    const t = await fixture(),
      parentId = randomUUID(),
      parent = {
        ...t.f.state,
        id: parentId,
        mode: 'nsct-part-a-practice' as const,
        result: null,
        serverTime: t.now().toISOString(),
        status: 'submitted' as const,
        startedAt: new Date(t.now().getTime() - 130 * 60000).toISOString(),
      },
      linked = promptExamService(
        db,
        t.access,
        t.jobs,
        { ...t.attempts, get: async () => parent },
        t.now,
      ),
      task = await t.task(),
      body = { task: { id: task.id, version: task.version }, partAAttemptId: parentId },
      id = randomUUID(),
      s = await linked.start(t.identity, body, id);
    expect(Date.parse(s.deadlineAt) - t.now().getTime()).toBe(20 * 60000);
    expect((await linked.start(t.identity, body, id)).deadlineAt).toBe(s.deadlineAt);
    await linked.change(t.uid, s.id, 'submit', { expectedRevision: 0, text: '' }, randomUUID());
    await expect(linked.start(t.identity, body, randomUUID())).rejects.toMatchObject({
      code: 'PART_A_ALREADY_LINKED',
    });
    const late = promptExamService(
      db,
      t.access,
      t.jobs,
      {
        ...t.attempts,
        get: async () => ({
          ...parent,
          startedAt: new Date(t.now().getTime() - 151 * 60000).toISOString(),
        }),
      },
      t.now,
    );
    await expect(
      late.start(t.identity, { ...body, partAAttemptId: randomUUID() }, randomUUID()),
    ).rejects.toMatchObject({ code: 'MOCK_DEADLINE' });
    const active = promptExamService(
      db,
      t.access,
      t.jobs,
      { ...t.attempts, get: async () => ({ ...parent, status: 'active' as const }) },
      t.now,
    );
    await expect(active.start(t.identity, body, randomUUID())).rejects.toMatchObject({
      code: 'PART_A_REQUIRED',
    });
  });
  it('materializes prompt expiry on GET, keeps UUID/content conflicts immutable and exposes owner history', async () => {
    const t = await fixture(),
      s = await t.writing();
    expect((await t.prompt.list(t.uid)).some((p) => p.id === s.id)).toBe(true);
    await expect(
      t.prompt.evaluate(t.identity, s.id, { aiConsent: true }, randomUUID()),
    ).rejects.toMatchObject({ code: 'PROMPT_WRITING_ACTIVE' });
    t.setClock(new Date(s.deadlineAt));
    expect((await t.prompt.get(t.uid, s.id)).submissionReason).toBe('deadline');
    expect(await t.access.run(t.uid, async () => true)).toBe(true);
    await expect(
      t.prompt.start(t.identity, { task: { id: 'different-task', version: 'v1' } }, s.id),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
    await expect(
      t.prompt.change(t.uid, s.id, 'save', { expectedRevision: 1, text: 'late' }, randomUUID()),
    ).rejects.toMatchObject({ code: 'PROMPT_SUBMITTED' });
  });
});

describe('trusted failed-checkpoint roadmap adaptation', () => {
  it('proposes targeted corrective work from actual evidence and preserves completed history until explicit approval', async () => {
    const t = await fixture(),
      catalogue = { ...services.catalogue, get: async () => t.f.source },
      roadmaps = roadmapService(roadmapRepository(db, t.now), catalogue, undefined, t.now),
      remediation = assessmentRemediationService(
        t.evaluator,
        { ...services.checkpointSessions, get: (uid, id) => t.sessions.get(uid, String(id)) },
        roadmaps,
      ),
      input = plan({
        mode: 'deterministic',
        curriculum: { id: t.f.source.id, version: t.f.source.version },
        customTasks: [],
      }),
      roadmap = await roadmaps.create(t.identity, input, randomUUID()),
      id = await t.session(t.f.answers.filter((a) => !('text' in a)));
    await t.evaluator.evaluate(t.identity, id, { aiConsent: true }, randomUUID());
    const proposalRequest = {
        roadmapId: roadmap.id,
        expectedRevision: roadmap.revision,
        fromDate: input.settings.startDate,
      },
      key = randomUUID(),
      result = await remediation.propose(t.identity, id, proposalRequest, key);
    expect(result.proposal.reason).toBe('assessment');
    expect(result.proposal.state).toBe('pending');
    expect(result.proposal.candidate.input.weakCourseIds).toContain('foundations');
    expect(result.proposal.candidate.input.customTasks).toHaveLength(1);
    expect((await roadmaps.get(t.uid, roadmap.id)).revision).toBe(roadmap.revision);
    expect(await remediation.propose(t.identity, id, proposalRequest, key)).toEqual(result);
    await expect(
      remediation.propose(
        { ...t.identity, uid: 'foreign-owner' },
        id,
        proposalRequest,
        randomUUID(),
      ),
    ).rejects.toMatchObject({ status: 404 });
    const passing = await t.session();
    await t.evaluator.evaluate(t.identity, passing, { aiConsent: true }, randomUUID());
    await expect(
      remediation.propose(t.identity, passing, proposalRequest, randomUUID()),
    ).rejects.toMatchObject({ code: 'CORRECTIVE_CHECKPOINT_REQUIRED' });
    const applied = await roadmaps.approve(t.uid, roadmap.id, result.proposal.id, roadmap.revision);
    expect(applied.input.customTasks).toHaveLength(1);
    const manual = await roadmaps.create(t.identity, plan(), randomUUID());
    await expect(
      remediation.propose(
        t.identity,
        id,
        { ...proposalRequest, roadmapId: manual.id, expectedRevision: manual.revision },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ code: 'REMEDIATION_ROADMAP_MISMATCH' });
    const app = createApp({
      config,
      ...services,
      assessmentRemediation: remediation,
      identities: { ...services.identities, verify: async () => t.identity },
      logger: pino({ level: 'silent' }),
    });
    const response = await request(app)
      .post(`/api/v1/checkpoint-sessions/${id}/roadmap-proposal`)
      .auth('synthetic', { type: 'bearer' })
      .set('Idempotency-Key', randomUUID())
      .send({ ...proposalRequest, expectedRevision: applied.revision })
      .expect(200);
    expect(response.body.data.proposal.candidate.input.customTasks).toHaveLength(1);
  });
});

describe('M05 private-state and abuse limits', () => {
  it('converges concurrent prompt issuance/submit retries, enforces the save cap and keeps moderation sampling private', async () => {
    const t = await fixture(),
      task = await t.task(),
      body = { task: { id: task.id, version: task.version } },
      id = randomUUID(),
      [a, b] = await Promise.all([
        t.prompt.start(t.identity, body, id),
        t.prompt.start(t.identity, body, id),
      ]);
    expect(a.id).toBe(b.id);
    expect(a.deadlineAt).toBe(b.deadlineAt);
    expect(a).not.toHaveProperty('moderationSample');
    const ref = db.collection('users').doc(t.uid).collection('promptAttempts').doc(id),
      root = (await ref.get()).data()!,
      state = { ...root.state, revision: 1000 };
    await ref.update({ state, hash: assessmentRecordDigest([state, root.moderationSample]) });
    await expect(
      t.prompt.change(t.uid, id, 'save', { expectedRevision: 1000, text: 'bounded' }, randomUUID()),
    ).rejects.toMatchObject({ code: 'PROMPT_UPDATE_LIMIT' });
    const patch = { expectedRevision: 1000, text: promptFixture().text },
      key = randomUUID(),
      results = await Promise.all([
        t.prompt.change(t.uid, id, 'submit', patch, key),
        t.prompt.change(t.uid, id, 'submit', patch, key),
      ]);
    expect(results.every((s) => s.revision === 1001 && s.status === 'submitted')).toBe(true);
    await expect(
      t.prompt.change(
        t.uid,
        id,
        'submit',
        { expectedRevision: 1000, text: 'Changed final response' },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ code: 'PROMPT_SUBMITTED' });
  });
  it('fails closed for altered writing/task state, missing sources and exhausted retained-paper quota', async () => {
    const t = await fixture();
    await expect(
      t.prompt.start(t.identity, { task: { id: 'missing-task', version: 'v1' } }, randomUUID()),
    ).rejects.toMatchObject({ status: 404 });
    const task = await t.task(),
      quota = db.collection('users').doc(t.uid).collection('private').doc('promptQuota');
    await quota.set({ count: 100 });
    await expect(
      t.prompt.start(t.identity, { task: { id: task.id, version: task.version } }, randomUUID()),
    ).rejects.toMatchObject({ code: 'PROMPT_LIMIT' });
    await quota.delete();
    const state = await t.prompt.start(
        t.identity,
        { task: { id: task.id, version: task.version } },
        randomUUID(),
      ),
      ref = db.collection('users').doc(t.uid).collection('promptAttempts').doc(state.id);
    await ref.update({ 'state.text': 'Altered outside the accepted save operation' });
    await expect(t.prompt.get(t.uid, state.id)).rejects.toMatchObject({
      code: 'PROMPT_RECORD_INVALID',
    });
  });
  it('keeps concurrent human checkpoint finalization atomic and exposes only assigned submitted work to authorized assessors', async () => {
    const t = await fixture(),
      id = await t.session(),
      reviewer = {
        ...t.identity,
        uid: `reviewer-${randomUUID()}`,
        capabilities: ['assessment:grade'],
      };
    users.add(reviewer.uid);
    const body = { ownerUid: t.uid, evaluations: [t.f.evaluationEntry] },
      [a, b] = await Promise.all([
        t.evaluator.review(reviewer, id, body),
        t.evaluator.review(reviewer, id, body),
      ]);
    expect(a.receiptIds).toEqual(b.receiptIds);
    expect((await t.memory.detail(t.uid, t.mapId, 'topic-1')).state.attempts).toBe(1);
    const changed = structuredClone(body);
    changed.evaluations[0]!.evaluation.ratings[0]!.level = 3;
    await expect(t.evaluator.review(reviewer, id, changed)).rejects.toMatchObject({
      code: 'CHECKPOINT_ALREADY_EVALUATED',
    });
    const material = await t.evaluator.reviewMaterial(reviewer, id, t.uid);
    expect(material).not.toHaveProperty('personal');
    expect(material).not.toHaveProperty('credential');
    expect(material.responseDigests[0]!.digest).toBe(t.f.evaluationEntry.responseDigest);
    await expect(
      t.evaluator.reviewMaterial({ ...t.identity, capabilities: ['assessment:grade'] }, id, t.uid),
    ).rejects.toMatchObject({ code: 'SELF_REVIEW_FORBIDDEN' });
    const app = createApp({
      config,
      ...services,
      checkpointEvaluations: t.evaluator,
      promptExams: t.prompt,
      identities: { ...services.identities, verify: async () => reviewer },
      logger: pino({ level: 'silent' }),
    });
    await request(app)
      .get(
        `/api/v1/admin/checkpoint-sessions/${id}/review-material?ownerUid=${encodeURIComponent(t.uid)}`,
      )
      .auth('synthetic', { type: 'bearer' })
      .expect(200);
    await request(app)
      .get('/api/v1/admin/prompt-moderation-queue')
      .auth('synthetic', { type: 'bearer' })
      .expect(200);
  });
  it('does not expose corrupt or altered final grades and never accepts forged student ratings', async () => {
    const t = await fixture(),
      id = await t.session();
    await t.evaluator.evaluate(t.identity, id, { aiConsent: true }, randomUUID());
    const ref = db.collection('users').doc(t.uid).collection('checkpointEvaluations').doc(id);
    await ref.update({ 'value.grade.outcome': 'passed-without-proof' });
    await expect(t.evaluator.get(t.uid, id)).rejects.toMatchObject({
      code: 'CHECKPOINT_RESULT_INVALID',
    });
    await expect(
      t.evaluator.review(
        { ...t.identity, uid: 'separate-reviewer', capabilities: ['assessment:grade'] },
        id,
        {
          ownerUid: t.uid,
          evaluations: [
            {
              ...t.f.evaluationEntry,
              evaluation: {
                ...t.f.evaluation,
                assistance: 'ai-assisted',
                providerId: 'forged',
                model: 'forged',
              },
            },
          ],
        },
      ),
    ).rejects.toMatchObject({ code: 'REVIEW_INVALID' });
  });
  it('enforces report ownership, immutable UUIDs, bounded counts and revisioned authorized dispositions', async () => {
    const t = await fixture(),
      p = await t.attempts.create(t.identity, t.f.input, randomUUID()),
      body = {
        kind: 'practice',
        attemptId: p.attempt.id,
        questionId: p.attempt.questions[0]!.id,
        category: 'other',
        description: 'Synthetic issued-question report with reproducible details.',
      },
      key = randomUUID(),
      report = await t.content.report(t.identity, body, key);
    clean.add(`assessmentReports/${report.id}`);
    await expect(
      t.content.report(
        t.identity,
        { ...body, description: 'Different content under the same report UUID.' },
        key,
      ),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
    expect(await t.content.own({ ...t.identity, uid: 'foreign-owner' })).toHaveLength(0);
    const editor = { ...t.identity, capabilities: ['assessment:publish'] };
    expect((await t.content.queue(editor)).some((r) => r.id === report.id)).toBe(true);
    await expect(
      t.content.resolve(editor, 'a'.repeat(64), {
        expectedRevision: 0,
        status: 'reviewed',
        note: 'A missing report cannot be resolved.',
      }),
    ).rejects.toMatchObject({ status: 404 });
    const quota = db
      .collection('users')
      .doc(t.uid)
      .collection('private')
      .doc('assessmentReportQuota');
    await quota.set({ count: 100 });
    await expect(t.content.report(t.identity, body, randomUUID())).rejects.toMatchObject({
      code: 'REPORT_LIMIT',
    });
    await quota.set({ count: -1 });
    await expect(t.content.report(t.identity, body, randomUUID())).rejects.toMatchObject({
      code: 'REPORT_LIMIT_UNAVAILABLE',
    });
  });
  it('rejects wrong-source or falsely reviewed generated drafts before publication', async () => {
    const t = await fixture(),
      editor = { ...t.identity, capabilities: ['assessment:publish'] },
      body = {
        curriculum: { id: t.f.source.id, version: t.f.source.version },
        courseId: 'foundations',
        topicId: 'topic-1',
        count: 1,
        aiConsent: true,
      };
    await expect(
      t.content.draft(editor, { ...body, topicId: 'outside-topic' }, randomUUID()),
    ).rejects.toMatchObject({ code: 'DRAFT_SOURCE_INVALID' });
    t.setReply(
      JSON.stringify({
        questions: [{ ...t.f.material.objective[0], review: { status: 'draft' } }],
      }),
    );
    await expect(t.content.draft(editor, body, randomUUID())).rejects.toMatchObject({
      code: 'DRAFT_INVALID',
    });
    t.setReply('not valid JSON');
    await expect(t.content.draft(editor, body, randomUUID())).rejects.toMatchObject({
      code: 'AI_EVALUATION_INVALID',
    });
  });
  it('fails closed for corrupt job budgets and provider endpoint changes', async () => {
    const t = await fixture(),
      id = await t.session(),
      ref = db.collection('users').doc(t.uid).collection('private').doc('assessmentAiUsage');
    await ref.set({ day: '2026-12-06', count: -1 });
    await expect(
      t.evaluator.evaluate(t.identity, id, { aiConsent: true }, randomUUID()),
    ).rejects.toMatchObject({ code: 'AI_USAGE_UNAVAILABLE' });
    await ref.set({ day: '2026-12-06', count: 0, reservedTokens: -1 });
    await expect(
      t.evaluator.evaluate(t.identity, id, { aiConsent: true }, randomUUID()),
    ).rejects.toMatchObject({ code: 'AI_USAGE_UNAVAILABLE' });
    expect(t.calls).toBe(0);
    const connection = await t.credentials.read(t.uid);
    await t.credentials.save(t.uid, () => ({
      ...connection!,
      baseUrl: 'https://changed.example.test/v1',
    }));
    await expect(
      t.evaluator.evaluate(t.identity, id, { aiConsent: true }, randomUUID()),
    ).rejects.toMatchObject({ code: 'AI_ENDPOINT_CHANGED' });
  });
});

describe('remaining assessment failure boundaries', () => {
  it('keeps a newly active writing lock when an older expired writing record is read', async () => {
    const t = await fixture(),
      old = await t.writing();
    t.setClock(new Date(Date.parse(old.deadlineAt) + 1));
    const current = await t.writing();
    expect((await t.prompt.get(t.uid, old.id)).status).toBe('submitted');
    await expect(t.access.assertAllowed(t.uid)).rejects.toMatchObject({
      code: 'WRITING_AI_LOCKED',
    });
    expect((await t.prompt.get(t.uid, current.id)).status).toBe('writing');
  });
  it('recovers a completed job raced during credential loading without another provider request or reservation', async () => {
    const t = await fixture(),
      id = randomUUID(),
      parse = (v: unknown) => z.string().parse(v);
    let started!: () => void, release!: () => void;
    const start = new Promise<void>((r) => {
        started = r;
      }),
      wait = new Promise<void>((r) => {
        release = r;
      });
    const jobs = aiJobs({
      db,
      providers: [provider],
      credentials: {
        ...t.credentials,
        read: async (uid) => {
          const value = await t.credentials.read(uid);
          started();
          await wait;
          return value;
        },
      },
      vault: credentialVault(Buffer.alloc(32, 3).toString('base64')),
      access: t.access,
      transport: async () => {
        throw new Error('No egress should occur.');
      },
      now: t.now,
    });
    const racing = jobs.run(t.identity, 'raced-cache', id, {}, parse, async () => 'wrong');
    await start;
    await t.jobs.run(t.identity, 'raced-cache', id, {}, parse, async () => 'completed');
    release();
    expect(await racing).toBe('completed');
    expect(t.calls).toBe(0);
  });
  it('rejects a UUID conflict created while credentials were loading and rejects a missing encryption vault', async () => {
    const t = await fixture(),
      id = randomUUID(),
      parse = (v: unknown) => z.string().parse(v);
    let started!: () => void, release!: () => void;
    const start = new Promise<void>((r) => {
        started = r;
      }),
      wait = new Promise<void>((r) => {
        release = r;
      });
    const deps = {
      db,
      providers: [provider],
      credentials: t.credentials,
      access: t.access,
      transport: async () => ({ text: 'unused', inputTokens: 0, outputTokens: 0 }),
      now: t.now,
    };
    await expect(
      aiJobs(deps).run(t.identity, 'no-vault', randomUUID(), {}, parse, async () => 'bad'),
    ).rejects.toMatchObject({ code: 'AI_NOT_CONFIGURED' });
    const jobs = aiJobs({
        ...deps,
        credentials: {
          ...t.credentials,
          read: async (uid) => {
            const c = await t.credentials.read(uid);
            started();
            await wait;
            return c;
          },
        },
        vault: credentialVault(Buffer.alloc(32, 3).toString('base64')),
      }),
      racing = jobs.run(
        t.identity,
        'raced-conflict',
        id,
        { first: true },
        parse,
        async () => 'wrong',
      );
    await start;
    await t.jobs.run(
      t.identity,
      'raced-conflict',
      id,
      { different: true },
      parse,
      async () => 'saved',
    );
    release();
    await expect(racing).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
  });
  it('reserves new-day tokens before egress and caps the number of calls in a single job', async () => {
    const t = await fixture(),
      parse = (v: unknown) => z.string().parse(v);
    t.setClock(new Date('2026-12-06T23:59:59Z'));
    t.setReply('synthetic result');
    clean.add('assessmentAiUsage/2026-12-07');
    expect(
      await t.jobs.run(t.identity, 'midnight', randomUUID(), {}, parse, async (call) => {
        t.setClock(new Date('2026-12-07T00:00:01Z'));
        return call('bounded synthetic prompt');
      }),
    ).toBe('synthetic result');
    const quota = (
      await db.collection('users').doc(t.uid).collection('private').doc('assessmentAiUsage').get()
    ).data()!;
    expect(quota.day).toBe('2026-12-07');
    expect(quota.reservedTokens).toBeGreaterThan(6000);
    await expect(
      t.jobs.run(t.identity, 'too-many-calls', randomUUID(), {}, parse, async (call) => {
        for (let n = 0; n < 11; n++) await call('bounded synthetic prompt');
        return 'bad';
      }),
    ).rejects.toMatchObject({ code: 'AI_EVALUATION_TOO_LARGE' });
    expect(t.calls).toBe(11);
  });
  it('handles missing written work, multiple rubric versions, retries and a concurrent practical result without awarding memory', async () => {
    const t = await fixture(),
      rubric = structuredClone(t.f.rubric);
    rubric.rubric.version = 'v2';
    t.f.snapshot.rubrics.push(rubric);
    const second = structuredClone(t.f.snapshot.entries.find((e) => !('key' in e.publication))!);
    second.publication.question.id = `second-written-${randomUUID()}`;
    if (!('rubric' in second.publication.question)) throw new Error('Expected a written fixture.');
    second.publication.question.rubric.version = 'v2';
    t.f.snapshot.entries.push(second);
    t.f.snapshot.bank.questions.push({ id: second.publication.question.id, version: 'v1' });
    const p = await t.attempts.create(t.identity, { ...t.f.input, questionCount: 7 }, randomUUID());
    await expect(t.practice.get(t.uid, p.attempt.id)).rejects.toMatchObject({
      code: 'ATTEMPT_ACTIVE',
    });
    await t.attempts.change(
      t.uid,
      p.attempt.id,
      'submit',
      { expectedRevision: 0, answers: [] },
      randomUUID(),
    );
    let starts = 0,
      release!: () => void;
    const wait = new Promise<void>((r) => {
      release = r;
    });
    t.onCall(async () => {
      if (++starts === 2) release();
      await wait;
    });
    const results = await Promise.all([
      t.practice.evaluate(t.identity, p.attempt.id, { aiConsent: true }, randomUUID()),
      t.practice.evaluate(t.identity, p.attempt.id, { aiConsent: true }, randomUUID()),
    ]);
    expect(results[0]).toEqual(results[1]);
    expect(results[0].grade.practical).toHaveLength(2);
    expect(
      results[0].grade.practical.every(
        (p: { grade: { percentage: number } }) => p.grade.percentage === 0,
      ),
    ).toBe(true);
    expect((await t.memory.detail(t.uid, t.mapId, 'topic-1')).state.evidence).toHaveLength(0);
    expect(
      await t.practice.evaluate(t.identity, p.attempt.id, { aiConsent: true }, randomUUID()),
    ).toEqual(results[0]);
    const ref = db
      .collection('users')
      .doc(t.uid)
      .collection('practiceEvaluations')
      .doc(p.attempt.id);
    await ref.update({ 'value.masteryAwarded': true });
    await expect(t.practice.get(t.uid, p.attempt.id)).rejects.toMatchObject({
      code: 'ASSESSMENT_RESULT_INVALID',
    });
  });
  it.each(['id', 'version'] as const)(
    'does not finalize evidence into a memory map with a changed curriculum %s',
    async (field) => {
      const t = await fixture(),
        id = await t.session(),
        ref = db.collection('users').doc(t.uid).collection('memoryMaps').doc(t.mapId);
      await ref.update({ [`value.curriculum.${field}`]: 'different-version' });
      await expect(
        t.evaluator.evaluate(t.identity, id, { aiConsent: true }, randomUUID()),
      ).rejects.toMatchObject({ code: 'CHECKPOINT_MAP_MISMATCH' });
      expect(await t.evaluator.get(t.uid, id)).toBeNull();
    },
  );
  it('rejects incomplete practical evidence and orphaned receipt conflicts before any final write', async () => {
    const t = await fixture(),
      grade = gradeCheckpoint(t.f.material, t.f.answers, []),
      sessionId = randomUUID();
    await expect(
      db.runTransaction((tx) =>
        stageCheckpointEvidence(
          db,
          tx,
          t.uid,
          t.mapId,
          'topic-1',
          sessionId,
          t.f.source,
          grade,
          t.now(),
        ),
      ),
    ).rejects.toMatchObject({ code: 'CHECKPOINT_PENDING' });
    const complete = gradeCheckpoint(t.f.material, t.f.answers, [t.f.evaluationEntry]),
      id = await t.session(),
      prepared = await db.runTransaction((tx) =>
        stageCheckpointEvidence(
          db,
          tx,
          t.uid,
          t.mapId,
          'topic-1',
          id,
          t.f.source,
          complete,
          t.now(),
        ),
      );
    await db
      .collection('users')
      .doc(t.uid)
      .collection('memoryMaps')
      .doc(t.mapId)
      .collection('topics')
      .doc('topic-1')
      .collection('evidence')
      .doc(prepared.receiptIds[0]!)
      .set({ unexpected: 'orphan receipt' });
    await expect(
      t.evaluator.evaluate(t.identity, id, { aiConsent: true }, randomUUID()),
    ).rejects.toMatchObject({ code: 'CHECKPOINT_RECEIPT_INVALID' });
    expect(await t.evaluator.get(t.uid, id)).toBeNull();
  });
  it('bounds evidence storage without leaving a partial checkpoint result or receipt', async () => {
    const t = await fixture(),
      id = await t.session(),
      state = emptyMemory();
    state.personal.notes = '测'.repeat(8000);
    state.evidence = Array.from({ length: 50 }, () => ({
      sourceId: randomUUID(),
      kind: 'objective' as const,
      score: 100,
      misconceptions: Array(10).fill('测'.repeat(200)),
      mistakes: Array(10).fill('测'.repeat(200)),
      gradingPolicyVersion: 'synthetic-size-fixture',
      recordedAt: t.now().toISOString(),
    }));
    await db
      .collection('users')
      .doc(t.uid)
      .collection('memoryMaps')
      .doc(t.mapId)
      .collection('topics')
      .doc('topic-1')
      .set(state);
    await expect(
      t.evaluator.evaluate(t.identity, id, { aiConsent: true }, randomUUID()),
    ).rejects.toMatchObject({ code: 'MEMORY_TOO_LARGE' });
    expect(await t.evaluator.get(t.uid, id)).toBeNull();
  });
  it('queues a privately sampled script, restricts human access, preserves adjudication and detects altered results', async () => {
    const t = await fixture(),
      s = await t.writing(),
      ref = db.collection('users').doc(t.uid).collection('promptAttempts').doc(s.id),
      root = (await ref.get()).data()!;
    await ref.update({ moderationSample: true, hash: assessmentRecordDigest([root.state, true]) });
    const reviewer = {
      ...t.identity,
      uid: `reviewer-${randomUUID()}`,
      capabilities: ['assessment:grade'],
    };
    users.add(reviewer.uid);
    await expect(t.prompt.reviewMaterial(reviewer, s.id, t.uid)).rejects.toMatchObject({
      code: 'PROMPT_WRITING_ACTIVE',
    });
    await t.prompt.change(
      t.uid,
      s.id,
      'submit',
      { expectedRevision: 0, text: promptFixture().text },
      randomUUID(),
    );
    await expect(
      t.prompt.moderate(reviewer, s.id, {
        ownerUid: t.uid,
        rating: promptFixture().rating,
        note: 'Evaluation must precede human moderation.',
      }),
    ).rejects.toMatchObject({ code: 'PROMPT_EVALUATION_REQUIRED' });
    const result = await t.prompt.evaluate(t.identity, s.id, { aiConsent: true }, randomUUID());
    expect(result.flags).toContain('random_moderation_sample');
    const queue = await t.prompt.reviewQueue(reviewer);
    expect(queue.some((q) => 'attemptId' in q && q.attemptId === s.id)).toBe(true);
    clean.add(`promptModerationQueue/${attemptDigest([t.uid, s.id])}`);
    await expect(t.prompt.reviewQueue(t.identity)).rejects.toMatchObject({ status: 403 });
    await expect(
      t.prompt.reviewMaterial({ ...t.identity, capabilities: ['assessment:grade'] }, s.id, t.uid),
    ).rejects.toMatchObject({ code: 'SELF_REVIEW_FORBIDDEN' });
    await expect(t.prompt.reviewMaterial(t.identity, s.id, t.uid)).rejects.toMatchObject({
      status: 403,
    });
    const app = createApp({
      config,
      ...services,
      promptExams: t.prompt,
      identities: { ...services.identities, verify: async () => reviewer },
      logger: pino({ level: 'silent' }),
    });
    await request(app)
      .get(
        `/api/v1/admin/prompt-attempts/${s.id}/review-material?ownerUid=${encodeURIComponent(t.uid)}`,
      )
      .auth('synthetic', { type: 'bearer' })
      .expect(200);
    const body = {
        ownerUid: t.uid,
        rating: promptFixture().rating,
        note: 'Synthetic independent human indicator review.',
      },
      human = await t.prompt.moderate(reviewer, s.id, body);
    expect(await t.prompt.moderate(reviewer, s.id, body)).toEqual(human);
    expect(
      (await t.prompt.reviewQueue(reviewer)).some((q) => 'attemptId' in q && q.attemptId === s.id),
    ).toBe(false);
    await ref.collection('results').doc('moderation').update({ 'value.totalMarks': 0 });
    await expect(t.prompt.moderation(t.uid, s.id)).rejects.toMatchObject({
      code: 'PROMPT_RECORD_INVALID',
    });
    await ref.collection('results').doc('evaluation').update({ 'value.totalMarks': 0 });
    await expect(t.prompt.result(t.uid, s.id)).rejects.toMatchObject({
      code: 'PROMPT_RECORD_INVALID',
    });
  });
});

describe('authoritative personal performance records', () => {
  it('returns an owner-only projection of saved assessments, feedback and recall without private response content', async () => {
    const t = await fixture();
    const checkpointId = await t.session();
    await t.evaluator.evaluate(t.identity, checkpointId, { aiConsent: true }, randomUUID());
    const paper = await t.attempts.create(
      t.identity,
      { ...t.f.input, questionCount: 6 },
      randomUUID(),
    );
    await t.attempts.change(
      t.uid,
      paper.attempt.id,
      'submit',
      {
        expectedRevision: 0,
        answers: t.f.answers.filter((answer) =>
          paper.attempt.questions.some((q) => q.id === answer.questionId),
        ),
      },
      randomUUID(),
    );
    await t.practice.evaluate(t.identity, paper.attempt.id, { aiConsent: true }, randomUUID());
    const writing = await t.writing();
    await t.prompt.change(
      t.uid,
      writing.id,
      'submit',
      { expectedRevision: 0, text: promptFixture().text },
      randomUUID(),
    );
    await t.prompt.evaluate(t.identity, writing.id, { aiConsent: true }, randomUUID());
    const repo = revisionRepository(db, t.now);
    const card = await repo.create(t.uid, randomUUID(), {
      kind: 'flashcard',
      title: 'Private fixture flashcard',
      body: 'Private fixture answer',
      subject: '',
      folder: '',
      bookmarked: false,
    });
    await repo.review(t.uid, card.id, randomUUID(), 0, 'good');
    const performance = performanceService({
      memory: t.memory,
      roadmaps: services.roadmaps,
      revision: revisionService(repo, t.now),
      source: performanceSources(db, {
        attempts: t.attempts,
        checkpoints: services.checkpointSessions,
        practice: t.practice,
        approved: t.evaluator,
        writing: t.prompt,
      }),
      now: t.now,
    });
    const app = createApp({
      ...services,
      config,
      performance,
      identities: { ...services.identities, verify: async () => t.identity },
      logger: pino({ level: 'silent' }),
    });
    const url = '/api/v1/personal-performance';
    await request(app).get(url).expect(401);
    const read = (query: string) =>
      request(app)
        .get(url + query)
        .auth('synthetic', { type: 'bearer' });
    await read('?days=365').expect(400);
    await read(`?roadmapId=${randomUUID()}`).expect(404);
    await read(`?mapId=${randomUUID()}`).expect(404);
    const value = (await read(`?mapId=${t.mapId}&days=7`).expect(200)).body.data;
    expect(value.map.id).toBe(t.mapId);
    expect(value.history).toHaveLength(3);
    expect(value.history.find((row: { id: string }) => row.id === writing.id)).toMatchObject({
      objectiveScore: null,
      writingScore: 100,
    });
    expect(value.practical.evaluated).toBe(2);
    expect(value.objective.questions).toBeGreaterThan(5);
    expect(value.revision).toEqual({ due: 0, reviewedToday: 1, completionToday: 100 });
    const projection = JSON.stringify(value);
    expect(projection).not.toContain(promptFixture().text);
    expect(projection).not.toContain('Private fixture answer');
    expect(projection).not.toContain('correctOptionIds');
    expect(projection).not.toContain('Synthetic rubric evidence');
    expect((await read('').expect(200)).body.data.map).toBeNull();
  });
});
