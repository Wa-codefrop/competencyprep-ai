import { randomUUID } from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { mistakeSnapshot, submittedMistakeFixture } from '../fixtures/mistakes.js';
import { checkpointSessionFixture } from '../fixtures/checkpoint-session.js';
import { memoryCurriculum } from '../fixtures/memory.js';
import { gradeCheckpointSubmission } from '../../apps/api/src/assessments/checkpoint-session-policy.js';
import {
  objectiveSelection,
  mistakeId,
  validateMistakeSnapshot,
} from '../../apps/api/src/revision/mistake-policy.js';
import { mistakeSources } from '../../apps/api/src/revision/mistake-sources.js';
import {
  mistakeImportSchema,
  mistakePracticeSubmitSchema,
  mistakeAnnotationPatchSchema,
  mistakePracticeSchema,
} from '../../packages/contracts/src/mistakes.js';
describe('trusted objective mistake policy and source adapters', () => {
  it('validates public retry lifecycle so active/cancelled questions cannot carry a saved key or result', () => {
    const s = mistakeSnapshot(),
      active = {
        id: randomUUID(),
        mistakeId: randomUUID(),
        question: s.question,
        startedAt: '2028-01-01T10:00:00Z',
        status: 'active',
        revision: 0,
        result: null,
      },
      result = {
        submittedAt: active.startedAt,
        outcome: 'correct',
        selectedOptionIds: ['b'],
        correctOptionIds: ['b'],
        explanation: 'Saved source explanation',
        practiceOnly: true,
        masteryAwarded: false,
      };
    for (const value of [
      active,
      { ...active, status: 'submitted', revision: 1, result },
      { ...active, status: 'cancelled', revision: 1 },
    ])
      expect(mistakePracticeSchema.safeParse(value).success).toBe(true);
    for (const value of [
      { ...active, result },
      { ...active, revision: 1 },
      { ...active, status: 'submitted', revision: 1 },
      { ...active, status: 'submitted', result },
      { ...active, status: 'cancelled' },
      { ...active, status: 'cancelled', revision: 1, result },
    ])
      expect(mistakePracticeSchema.safeParse(value).success).toBe(false);
  });
  it('grades exact sets for each objective format without a client mark/key', () => {
    const s = mistakeSnapshot();
    for (const kind of [
      'single',
      'multiple',
      'scenario',
      'debugging',
      'code-output',
      'true-false',
    ] as const) {
      const q = { ...s.question, kind };
      expect(objectiveSelection(q, ['b'], ['b'])).toBe('correct');
      expect(objectiveSelection(q, ['b'], ['a'])).toBe('incorrect');
      expect(objectiveSelection(q, ['b'], [])).toBe('unanswered');
    }
    const q = { ...s.question, kind: 'multiple' as const };
    expect(objectiveSelection(q, ['b', 'a'], ['a', 'b'])).toBe('correct');
    expect(objectiveSelection(q, ['a', 'b'], ['a'])).toBe('incorrect');
    for (const selected of [['a', 'a'], ['foreign'], ['a', 'b']])
      expect(() => objectiveSelection(s.question, ['b'], selected)).toThrow();
  });
  it('binds stable identities to the actual source and question version, not mutable note/result fields', () => {
    const s = mistakeSnapshot(),
      id = mistakeId(s);
    expect(mistakeId({ ...s, original: { ...s.original, explanation: 'Different text' } })).toBe(
      id,
    );
    expect(mistakeId({ ...s, question: { ...s.question, version: 'v2' } })).not.toBe(id);
    expect(mistakeId({ ...s, source: { ...s.source, id: randomUUID() } })).not.toBe(id);
    expect(mistakeId({ ...s, source: { ...s.source, kind: 'checkpoint' } })).not.toBe(id);
  });
  it('rejects inconsistent original outcomes, keys, duplicate selections and foreign options', () => {
    const s = mistakeSnapshot();
    expect(validateMistakeSnapshot(s)).toEqual(s);
    for (const original of [
      { ...s.original, outcome: 'unanswered' },
      { ...s.original, correctOptionIds: ['a'] },
      { ...s.original, correctOptionIds: ['b', 'b'] },
      { ...s.original, correctOptionIds: ['foreign'] },
      { ...s.original, correctOptionIds: ['a', 'b'] },
      { ...s.original, selectedOptionIds: ['a', 'a'] },
      { ...s.original, selectedOptionIds: ['foreign'] },
      { ...s.original, selectedOptionIds: [] },
    ])
      expect(() => validateMistakeSnapshot({ ...s, original })).toThrow(/source result/);
    expect(() => validateMistakeSnapshot({ ...s, uid: 'forged' })).toThrow();
  });
  it('rejects every client attempt to import questions/grades or alter trusted source history', () => {
    const source = { kind: 'practice', id: randomUUID() };
    for (const extra of [
      { snapshot: mistakeSnapshot() },
      { ownerUid: 'foreign' },
      { score: 100 },
      { correctOptionIds: ['a'] },
    ])
      expect(mistakeImportSchema.safeParse({ source, ...extra }).success).toBe(false);
    expect(
      mistakeImportSchema.safeParse({ source: { ...source, kind: 'unrecognized-source' } }).success,
    ).toBe(false);
    expect(
      mistakePracticeSubmitSchema.safeParse({
        expectedRevision: 0,
        selectedOptionIds: ['a'],
        outcome: 'correct',
      }).success,
    ).toBe(false);
    expect(
      mistakeAnnotationPatchSchema.safeParse({
        expectedRevision: 0,
        annotation: { note: '', bookmarked: false },
        snapshot: {},
      }).success,
    ).toBe(false);
  });
  it('imports only missed objective questions from a validated submitted mixed-format paper and preserves uppercase foreign IDs', async () => {
    const f = submittedMistakeFixture(),
      id = f.view.id.toUpperCase();
    f.view.id = id;
    const loader = mistakeSources(
      { get: async () => f.view },
      {
        get: async () => {
          throw new Error('Wrong source path');
        },
      },
      { get: async () => memoryCurriculum() },
    );
    const rows = await loader('owner', { kind: 'practice', id });
    expect(rows.items).toHaveLength(1);
    expect(rows.source.id).toBe(id);
    expect(rows.items[0]).toMatchObject({
      source: { id, curriculum: f.view.curriculum },
      original: { selectedOptionIds: ['a'], correctOptionIds: ['b'] },
      courseTitle: 'Synthetic foundations',
    });
    f.view.result!.questions.find((x) => x.questionId === f.objective.question.id)!.outcome =
      'correct';
    expect((await loader('owner', { kind: 'practice', id })).items).toEqual([]);
  });
  it('requires authoritative submission and fails missing source results or curriculum membership', async () => {
    const f = submittedMistakeFixture(),
      get = async () => f.view,
      loader = mistakeSources(
        { get },
        {
          get: async () => {
            throw new Error('Wrong source path');
          },
        },
        { get: async () => memoryCurriculum() },
      );
    const source = { kind: 'practice' as const, id: f.view.id };
    const active = { ...f.view, status: 'active' as const, result: null };
    await expect(
      mistakeSources(
        { get: async () => active },
        {
          get: async () => {
            throw new Error('Wrong path');
          },
        },
        { get: async () => memoryCurriculum() },
      )('owner', source),
    ).rejects.toMatchObject({ status: 409 });
    const question = f.view.result!.questions.find(
      (r) => r.questionId === f.objective.question.id,
    )!;
    question.explanation = null;
    await expect(loader('owner', source)).rejects.toMatchObject({ status: 503 });
    question.explanation = 'Explanation';
    question.correctOptionIds = null;
    await expect(loader('owner', source)).rejects.toMatchObject({ status: 503 });
    question.correctOptionIds = ['b'];
    question.outcome = 'pending-review';
    await expect(loader('owner', source)).rejects.toMatchObject({ status: 503 });
    question.outcome = 'incorrect';
    f.view.result!.questions = [];
    await expect(loader('owner', source)).rejects.toMatchObject({ status: 503 });
    f.view.result!.questions = [question];
    f.view.questions.find((q) => q.id === question.questionId)!.courseId = 'unknown';
    await expect(loader('owner', source)).rejects.toMatchObject({ status: 503 });
    f.view.questions.find((q) => q.id === question.questionId)!.courseId = 'foundations';
    f.view.questions.find((q) => q.id === question.questionId)!.topicId = 'unknown';
    await expect(loader('owner', source)).rejects.toMatchObject({ status: 503 });
  });
  it('uses submitted checkpoint objective results without manufacturing subjective errors', async () => {
    const f = checkpointSessionFixture(),
      state = {
        ...f.state,
        status: 'submitted' as const,
        submittedAt: f.state.startedAt,
        submissionReason: 'manual' as const,
      },
      view = {
        ...state,
        result: gradeCheckpointSubmission(state, f.prepared.material),
        serverTime: f.state.startedAt,
      },
      loader = mistakeSources(
        {
          get: async () => {
            throw new Error('Wrong source path');
          },
        },
        { get: async () => view },
        { get: async () => memoryCurriculum() },
      );
    const loaded = await loader('owner', { kind: 'checkpoint', id: f.state.id });
    expect(loaded.items).toHaveLength(5);
    expect(loaded.items.every((row) => row.original.outcome === 'unanswered')).toBe(true);
    expect(loaded.items.some((row) => row.question.id === f.subjective.question.id)).toBe(false);
  });
  it('rejects a mismatched curriculum version before copying any source labels', async () => {
    const f = submittedMistakeFixture(),
      wrong = { ...memoryCurriculum(), version: 'other-version' },
      loader = mistakeSources(
        { get: async () => f.view },
        {
          get: async () => {
            throw new Error('Wrong path');
          },
        },
        { get: async () => wrong },
      );
    await expect(loader('owner', { kind: 'practice', id: f.view.id })).rejects.toMatchObject({
      status: 503,
    });
    wrong.version = f.view.curriculum.version;
    wrong.id = 'other-curriculum';
    await expect(loader('owner', { kind: 'practice', id: f.view.id })).rejects.toMatchObject({
      status: 503,
    });
  });
});
