import { practicePlan } from '../../apps/api/src/assessments/practice/plan.js';
import { reasoning } from '../../apps/api/src/assessments/practice/reasoning.js';
import * as models from '../../apps/api/src/assessments/practice/models.js';
import { changedInput, errorSize } from '../../apps/api/src/assessments/practice/variations.js';
import type { AiJobs } from '../../apps/api/src/ai/jobs.js';
import { describe, expect, it } from 'vitest';
import {
  programmeSchema,
  freshSetSchema,
  type FreshSet,
} from '../../packages/contracts/src/index.js';
import {
  practiceCatalogue,
  selectCourses,
} from '../../apps/api/src/assessments/practice/catalogue.js';
import { prepareFreshSet } from '../../apps/api/src/assessments/practice/generator.js';
import { gradeObjective, publicQuestion } from '../../apps/api/src/assessments/questions.js';
import { nsctBlueprint } from '../../apps/api/src/assessments/blueprint.js';

const basic: FreshSet = { scope: 'mock', programme: 'CS', priorities: [] };
describe('fresh exercise inventory', () => {
  it.each(programmeSchema.options)(
    'respects both NSCT allocation axes and ten-question sections for %s',
    (programme) => {
      const seen = new Set<string>();
      const request = { ...basic, programme };
      const { paper, keys } = prepareFreshSet(request, 'a'.repeat(64), seen);
      expect(paper.questions).toHaveLength(50);
      expect(paper.durationSeconds).toEqual(7200);
      expect(paper.wrongAnswerPenaltyBps).toBe(0);
      const blueprint = nsctBlueprint({ programme, questionCount: 50 });
      for (const c of blueprint.courses)
        expect(paper.questions.filter((q) => q.courseId === c.id)).toHaveLength(c.count);
      for (const cell of blueprint.jointCognitiveGa)
        expect(
          paper.questions.filter(
            (q) => q.cognitiveLevel === cell.level && q.graduateAttribute === cell.ga,
          ),
        ).toHaveLength(cell.count);
      expect(JSON.stringify(paper)).not.toContain('explanation');
      expect(() => publicQuestion(keys[0])).toThrow();
      expect(() => gradeObjective(keys[0], { selectedOptionIds: [] })).toThrow();
      for (const scope of ['core', 'domain'] as const) {
        const items = prepareFreshSet({ ...request, scope }, 'a'.repeat(64), seen).keys;
        expect(items).toHaveLength(10);
        expect(new Set(items.map((x) => x.question.courseId)).size).toBe(scope === 'core' ? 10 : 3);
      }
      expect(seen.size).toBe(70);
    },
  );
  it('generates working, graded variations on every selectable concept, even when the seed repeats', () => {
    expect(practiceCatalogue).toHaveLength(40);
    const seen = new Set<string>(),
      prompts = new Set<string>();
    for (const course of practiceCatalogue) {
      const selection = {
        ...basic,
        programme: programmeSchema.parse(course.programme ?? 'CS'),
        courseId: course.id,
      };
      expect(
        prepareFreshSet({ ...selection, scope: 'course' }, 'b'.repeat(64), seen).paper.questions,
      ).toHaveLength(10);
      for (const t of course.concepts) {
        const input: FreshSet = { ...selection, scope: 'concept', topicId: t.topicId };
        for (let pass = 0; pass < 2; pass++) {
          const { keys } = prepareFreshSet(input, 'a'.repeat(64), seen);
          for (const key of keys) {
            if (
              key.question.topicId !== t.topicId ||
              key.question.options.length !== 4 ||
              key.explanation.split('\n\n').length !== 4 ||
              key.question.prompt.includes('{')
            )
              throw Error('Unexpected exercise ' + t.topicId);
            if (
              gradeObjective(key, { selectedOptionIds: key.key }, 0, 'nsct-exercises-v1')
                .outcome !== 'correct'
            )
              throw Error('Key mismatch');
            prompts.add(key.question.prompt);
          }
        }
      }
    }
    expect(prompts.size).toBe(2400);
    expect(seen.size).toBe(2800);
  }, 20000);
  it('does not reuse an exercise over a full account history for a single concept', () => {
    const seen = new Set<string>(),
      ids = new Set<string>();
    const input: FreshSet = {
      ...basic,
      scope: 'concept',
      courseId: 'programming-fundamentals',
      topicId: 'programming-fundamentals-t008',
    };
    for (let i = 0; i < 100; i++) {
      const keys = prepareFreshSet(input, String(i).padStart(64, '0'), seen).keys;
      keys.forEach((k) => ids.add(k.question.id));
    }
    expect(ids.size).toBe(1000);
  }, 15000);
  it('rejects invented priorities, unknown programmes, mismatched courses and client-supplied answers or counts', () => {
    for (const invalid of [
      { ...basic, programme: 'unknown' },
      { ...basic, questionCount: 5 },
      { ...basic, key: 'answer' },
      { ...basic, priorities: ['x', 'x'] },
    ])
      expect(freshSetSchema.safeParse(invalid).success).toBe(false);
    expect(() => selectCourses({ ...basic, scope: 'course', courseId: 'ai-1' })).toThrow();
    expect(() =>
      selectCourses({ ...basic, scope: 'concept', courseId: 'cs-1', topicId: 'ai-1-t001' }),
    ).toThrow();
    expect(() => selectCourses({ ...basic, courseId: 'cs-1' })).toThrow();
    expect(() =>
      prepareFreshSet({ ...basic, priorities: ['made-up'] }, 'seed', new Set()),
    ).toThrow();
  });
});

describe('solutions and concept rotation', () => {
  it('includes a unique reasoning case with three explained alternatives for each course', () => {
    const prompts = new Set<string>();
    for (const course of practiceCatalogue) {
      const [focus] = course.concepts.filter((c) => reasoning[c.topicId]);
      const [prompt, correct] = reasoning[focus!.topicId]!;
      const selection = { ...basic, programme: programmeSchema.parse(course.programme ?? 'CS') };
      const seen = new Set<string>();
      const { keys } = prepareFreshSet(selection, 'mock', seen);
      const entry = keys.find((k) => k.question.prompt === prompt)!;
      expect(entry.question.options.find((o) => entry.key.includes(o.id))?.text).toBe(correct);
      const why = entry.explanation.split('\n\n')[2]!.split('\n');
      expect(why).toHaveLength(3);
      for (const o of entry.question.options.filter((o) => !entry.key.includes(o.id)))
        expect(why.some((w) => w.startsWith(o.text + ' — '))).toBe(true);
      expect(
        prepareFreshSet(selection, 'mock', seen).keys.some((k) => k.question.prompt === prompt),
      ).toBe(false);
      prompts.add(prompt);
    }
    expect(prompts.size).toBe(40);
  });
  it('checks the calculations independently, including changed inputs, boundary cases and rounding', () => {
    const checks: [models.Model, (a: number, b: number) => number][] = [
      [models.modulo, (a, b) => a - b * Math.trunc(a / b)],
      [models.gap, (a, b) => a * b - b],
      [models.total, (a, b) => a + b],
      [models.remaining, (a, b) => a - b],
      [models.product, (a, b) => a * b],
      [models.batches, (a, b) => Math.floor((a + b - 1) / b)],
      [models.pairs, (a, b) => ((a * a - a) * b) / 2],
      [models.windows, (a, b) => a + 1 - b],
      [models.doubleProduct, (a, b) => a * b + a * b],
      [models.offset, (a, b) => a - 1 + b],
    ];
    for (const [model, expected] of checks) {
      const a = 137,
        b = 12,
        work = model(a, b);
      expect(work.value).toBe(expected(a, b));
      const trial = changedInput('{a} and {b}', model, a, b, work, true, true, () => 3)!;
      const target = Number(trial.prompt.match(/(\d+)\?$/)![1]);
      expect(expected(Number(trial.correct), b)).toBe(target);
      expect(trial.alternatives.every(([v]) => expected(Number(v), b) !== target)).toBe(true);
      const change = changedInput('{a} and {b}', model, a, b, work, false, false, () => 4)!;
      const next = Number(change.prompt.match(/ to (\d+)\./)![1]);
      const diff = expected(a, next) - expected(a, b);
      expect(change.correct).toBe((diff > 0 ? 'Increase by ' : 'Decrease by ') + Math.abs(diff));
      const error = errorSize('case', work, 'derivation', work.alternatives, 0);
      expect(Number(error.correct)).toBe(Math.abs(expected(a, b) - work.alternatives[0]![0]));
    }
  });
  it('stops on exhaustion rather than reusing a problem', () => {
    class Exhausted extends Set<string> {
      override has() {
        return true;
      }
    }
    expect(() => prepareFreshSet(basic, 'a', new Exhausted())).toThrow(/unseen set/);
  });
});

describe('optional planning', () => {
  const identity = {
    uid: 'test-planner',
    displayName: 'Private Name',
    email: null,
    capabilities: [],
    authTime: 0,
    emailVerified: true,
  };
  const input = {
    scope: 'concept',
    programme: 'CS',
    courseId: 'data-structures',
    topicId: 'data-structures-t004',
    goal: 'Common mistakes',
    aiConsent: true,
  };
  const key = '59f802b8-ba01-4d81-b00a-ea07b29caf0e';
  const plan = {
    priorities: [input.topicId],
    strategy: 'Trace the stack on paper. Cross off each pop.',
  };
  function provider(raw: string): AiJobs {
    return {
      run: async (_user, _namespace, _id, _input, _parse, perform) =>
        perform(
          async (prompt) => {
            expect(prompt).toContain(input.topicId);
            expect(prompt).not.toMatch(
              /test-planner|Private Name|programming-fundamentals|Push the integers/,
            );
            return raw;
          },
          { providerId: 'fixture', model: 'test' },
        ),
    };
  }
  it('only accepts selected concepts, bounded advice and no extra fields', async () => {
    await expect(
      practicePlan(identity, input, key, provider(JSON.stringify(plan))),
    ).resolves.toEqual(plan);
    for (const raw of [
      'malformed',
      ...[
        { ...plan, priorities: ['data-structures-t008'] },
        { ...plan, priorities: [] },
        { ...plan, priorities: [input.topicId, input.topicId] },
        { ...plan, answers: [] },
        { ...plan, strategy: 'x'.repeat(701) },
      ].map((p) => JSON.stringify(p)),
    ])
      await expect(practicePlan(identity, input, key, provider(raw))).rejects.toMatchObject({
        code: 'INVALID_PLAN',
      });
    await expect(practicePlan(identity, input, key)).rejects.toMatchObject({
      code: 'AI_NOT_CONFIGURED',
    });
    await expect(
      practicePlan(identity, { ...input, aiConsent: false }, key, provider('{}')),
    ).rejects.toThrow();
    await expect(
      practicePlan(identity, { ...input, studentNotes: 'private' }, key, provider('{}')),
    ).rejects.toThrow();
  });
});
