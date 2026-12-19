import { mistakeQuestionSchema } from '../../packages/contracts/src/mistakes.js';
import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { formativeSource } from '../../apps/api/src/revision/formative-source.js';
import { feedbackSource } from '../../apps/api/src/revision/feedback-source.js';
import { buildMemoryView } from '../../apps/api/src/memory/topology.js';
import { gradePractice } from '../../apps/api/src/mentor/policy.js';
import { proposedPolicy } from '../../apps/api/src/memory/progress.js';
import { ApiError } from '../../apps/api/src/domain.js';
import { prepareAttemptPaper } from '../../apps/api/src/assessments/attempt-paper.js';
import { lessonSession, lessonReply } from '../fixtures/mentor.js';
import { memoryCurriculum, memoryMap, memoryNow } from '../fixtures/memory.js';
import { attemptFixture, attemptSeed } from '../fixtures/assessment-attempts.js';
import { promptFixture } from '../fixtures/prompt-exam.js';
import {
  attemptCreateSchema,
  revisionFeedbackInputSchema,
} from '../../packages/contracts/src/index.js';

describe('mentor formative results as mistake sources', () => {
  const map = memoryMap();
  const view = buildMemoryView(
    map,
    memoryCurriculum(),
    new Map(),
    { approved: false, policy: proposedPolicy },
    memoryNow,
  );
  const questions = lessonReply(5).questions!;
  const result = gradePractice(
    questions,
    {
      expectedRevision: 1,
      answers: [1, 0, 3],
      practicalAnswer: 'Private synthetic written answer',
    },
    memoryNow.toISOString(),
  );
  const checkpoint = {
    questions: questions.map(({ question, options }) => ({ question, options })),
    practical: 'Describe another example.',
    result,
  };
  const lesson = { ...lessonSession(map.id), stage: 5, checkpoint };
  it('imports only misses with pinned topic and formative provenance, and preserves IDs after reteaching', async () => {
    const get = vi
      .fn()
      .mockResolvedValueOnce(lesson)
      .mockResolvedValueOnce({ ...lesson, practiceHistory: [checkpoint], checkpoint: null });
    const load = formativeSource({ get }, { get: async () => view });
    const rows = await load('student-a', lesson.id);
    expect(get).toHaveBeenCalledWith('student-a', lesson.id);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      source: { kind: 'mentor', id: lesson.id, curriculum: map.curriculum },
      question: { topicId: 'topic-1', courseId: 'foundations', provenance: 'mentor-formative' },
      original: { selectedOptionIds: ['option-2'], correctOptionIds: ['option-1'] },
    });
    expect(rows[0]?.question).not.toHaveProperty('graduateAttribute');
    const formative = rows[0]!.question;
    expect(mistakeQuestionSchema.safeParse(formative).success).toBe(true);
    expect(
      mistakeQuestionSchema.safeParse({
        ...formative,
        options: formative.options.map((o) => ({ ...o, id: 'repeated' })),
      }).success,
    ).toBe(false);
    expect(
      mistakeQuestionSchema.safeParse({
        ...formative,
        options: formative.options.map((o) => ({ ...o, text: 'Repeated' })),
      }).success,
    ).toBe(false);
    expect(JSON.stringify(rows)).not.toContain(result.practicalAnswer);
    expect(await load('student-a', lesson.id)).toEqual(rows);
  });
  it('requires an owned submitted result and its pinned topic', async () => {
    const empty = formativeSource(
      { get: async () => ({ ...lesson, checkpoint: { ...checkpoint, result: null } }) },
      { get: async () => view },
    );
    await expect(empty('student-a', lesson.id)).rejects.toMatchObject({ status: 409 });
    const missingTopic = formativeSource(
      { get: async () => lesson },
      { get: async () => ({ ...view, nodes: [] }) },
    );
    await expect(missingTopic('student-a', lesson.id)).rejects.toMatchObject({ status: 503 });
    const corrupt = formativeSource(
      {
        get: async () => ({
          ...lesson,
          checkpoint: { ...checkpoint, result: { ...result, feedback: [] } },
        }),
      },
      { get: async () => view },
    );
    await expect(corrupt('student-a', lesson.id)).rejects.toMatchObject({ status: 503 });
    const denied = formativeSource(
      {
        get: async () => {
          throw new ApiError(404, 'NOT_FOUND', 'Lesson not found.');
        },
      },
      { get: async () => view },
    );
    await expect(denied('student-b', lesson.id)).rejects.toMatchObject({ status: 404 });
  });
});

describe('saved written feedback sources', () => {
  const id = randomUUID(),
    evaluationId = randomUUID(),
    item = 'practical-1',
    rating = promptFixture().rating,
    entry = {
      question: { id: item, version: 'v1' },
      rubric: { id: 'rubric-1', version: 'v1' },
      responseDigest: 'a'.repeat(64),
      evaluation: {
        evaluationId,
        assistance: 'human-reviewed',
        ratings: [
          {
            criterionId: 'reasoning',
            level: 0,
            explanation: 'Explain why the approach works.',
            evidence: [],
          },
        ],
      },
    };
  const run = {
    id: evaluationId,
    assistance: 'ai-assisted',
    providerId: 'synthetic',
    model: 'synthetic/v1',
    rating,
  };
  const read = () => ({
    practice: vi.fn(async () => ({
      evaluations: [
        {
          ...entry,
          evaluation: {
            ...entry.evaluation,
            assistance: 'ai-assisted',
            providerId: 'synthetic',
            model: 'synthetic/v1',
          },
        },
      ],
    })),
    checkpoint: vi.fn(async () => ({ evaluations: [entry] })),
    moderation: vi.fn(async () => ({ rating, note: 'Private assessor note' })),
    prompt: vi.fn(async () => ({ runs: [run, { ...run, id: randomUUID() }] })),
  });
  it('copies criterion explanations with server origin and omits submitted text, rubric scores and review notes', async () => {
    const readers = read(),
      load = feedbackSource(readers);
    const practical = await load('student-a', { kind: 'checkpoint', id, item });
    expect(readers.checkpoint).toHaveBeenCalledWith('student-a', id);
    expect(practical.feedback).toMatchObject({
      assistance: 'human-reviewed',
      evaluationId,
      model: null,
    });
    expect(practical.content.body).toBe('reasoning: Explain why the approach works.');
    expect((await load('student-a', { kind: 'practice', id, item })).feedback.model).toBe(
      'synthetic/v1',
    );
    expect(
      (await load('student-a', { kind: 'prompt', id, item: evaluationId })).feedback.model,
    ).toBe('synthetic/v1');
    const reviewed = await load('student-a', { kind: 'prompt', id, item: 'moderation' });
    expect(reviewed.feedback.assistance).toBe('human-reviewed');
    expect(reviewed.content.body).toContain(rating.criteria[0]!.explanation);
    expect(reviewed.content.body).not.toContain('Private assessor note');
  });
  it('rejects missing evaluations, unissued items and forged review content', async () => {
    const readers = read();
    const load = feedbackSource({
      ...readers,
      practice: async () => null,
      moderation: async () => null,
    });
    for (const source of [
      { kind: 'practice', id, item },
      { kind: 'checkpoint', id, item: 'other' },
      { kind: 'prompt', id, item: 'moderation' },
      { kind: 'prompt', id, item: randomUUID() },
    ] as const)
      await expect(load('student-b', source)).rejects.toMatchObject({ status: 404 });
    expect(
      revisionFeedbackInputSchema.safeParse({ kind: 'checkpoint', id, item, explanation: 'forged' })
        .success,
    ).toBe(false);
  });
  it('caps long feedback and links the original for the remainder', async () => {
    const many = Array.from({ length: 10 }, (_, i) => ({
      criterionId: `reasoning-${i}`,
      level: 0,
      explanation: 'a'.repeat(1200),
      evidence: [],
    }));
    const load = feedbackSource({
      ...read(),
      checkpoint: async () => ({
        evaluations: [{ ...entry, evaluation: { ...entry.evaluation, ratings: many } }],
      }),
    });
    const note = await load('student-a', { kind: 'checkpoint', id, item });
    expect(note.content.body.length).toBeLessThanOrEqual(8000);
    expect(note.content.body).toContain('original result for the rest');
  });
});

describe('rapid-fire examination practice', () => {
  it('issues objective items from the pinned topic with one minute per item and zero penalty', () => {
    const { snapshot, objective, input } = attemptFixture(),
      q = objective.question;
    const rapid = attemptCreateSchema.parse({
      mode: 'rapid-fire',
      bank: input.bank,
      questionCount: 1,
      topic: { curriculum: snapshot.bank.curriculum, courseId: q.courseId, topicId: q.topicId },
    });
    const issued = prepareAttemptPaper(rapid, snapshot, attemptSeed);
    expect(issued.paper).toMatchObject({
      mode: 'rapid-fire',
      durationSeconds: 60,
      wrongAnswerPenaltyBps: 0,
      masteryEligible: false,
    });
    expect(issued.paper.questions.map((question) => question.id)).toEqual([q.id]);
    expect(issued.paper.questions[0]).not.toHaveProperty('correctOptionIds');
    expect(
      prepareAttemptPaper(
        { mode: 'rapid-fire', bank: input.bank, questionCount: 1 },
        snapshot,
        attemptSeed,
      ).paper.questions,
    ).toHaveLength(1);
  });
  it('rejects version mismatches, insufficient objective inventory and forged scoring parameters', () => {
    const { snapshot, objective, input } = attemptFixture(),
      q = objective.question;
    const rapid = { mode: 'rapid-fire' as const, bank: input.bank, questionCount: 2 };
    expect(() => prepareAttemptPaper(rapid, snapshot, attemptSeed)).toThrow(/too few objective/);
    expect(() =>
      prepareAttemptPaper(
        {
          ...rapid,
          topic: {
            curriculum: { ...snapshot.bank.curriculum, version: 'v2' },
            courseId: q.courseId,
            topicId: q.topicId,
          },
        },
        snapshot,
        attemptSeed,
      ),
    ).toThrow(/same curriculum version/);
    expect(() =>
      prepareAttemptPaper(
        {
          ...rapid,
          topic: { curriculum: snapshot.bank.curriculum, courseId: q.courseId, topicId: 'other' },
        },
        snapshot,
        attemptSeed,
      ),
    ).toThrow(/too few objective/);
    expect(attemptCreateSchema.safeParse({ ...rapid, questionCount: 11 }).success).toBe(false);
    expect(attemptCreateSchema.safeParse({ ...rapid, wrongAnswerPenaltyBps: 9999 }).success).toBe(
      false,
    );
  });
});
