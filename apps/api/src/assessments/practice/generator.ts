import { reasoning } from './reasoning.js';
import { changedInput, errorSize } from './variations.js';
import { createHash } from 'node:crypto';
import {
  normalizedAssessmentText,
  type FreshSet,
  type ObjectiveQuestion,
} from '@competencyprep/contracts';
import { ApiError } from '../../domain.js';
import { nsctCurriculum } from '../../learning/curricula.js';
import { nsctBlueprint } from '../blueprint.js';
import type { PreparedAttempt } from '../attempt-paper.js';
import { bankQuestionSchema, type BankQuestion } from '../questions.js';
import { selectCourses, type PracticeCourse } from './catalogue.js';
import { batches, steps } from './models.js';

const digest = (text: string) => createHash('sha256').update(text).digest('hex');
type Cell = Pick<ObjectiveQuestion, 'cognitiveLevel' | 'graduateAttribute'>;
type Concept = PracticeCourse['concepts'][number];
function sequence(seed: string) {
  let index = 0;
  function pick(n: number) {
    return parseInt(digest(seed + ':' + index++).slice(0, 12), 16) % n;
  }
  function shuffle<T>(input: readonly T[]) {
    const a = [...input];
    for (let i = a.length - 1; i > 0; i--) {
      const j = pick(i + 1);
      [a[i], a[j]] = [a[j]!, a[i]!];
    }
    return a;
  }
  return { pick, shuffle };
}
type Random = ReturnType<typeof sequence>;

function issue(
  course: PracticeCourse,
  concept: Concept,
  cell: Cell,
  random: Random,
  seen: Set<string>,
  fingerprint: string,
  prompt: string,
  correct: string,
  solution: string,
  alternatives: [string, string][],
) {
  const [, label, , , rule, tip] = concept.exercise;
  const options = random
    .shuffle([correct, ...alternatives.map(([answer]) => answer)])
    .map((text, i) => ({ id: 'choice-' + i, text }));
  const question: ObjectiveQuestion = {
    ...cell,
    id: 'fresh-' + fingerprint.slice(0, 32),
    version: 'v1',
    courseId: course.id,
    topicId: concept.topicId,
    kind: 'scenario',
    prompt,
    maxMarks: 1,
    provenance: 'authored-practice',
    options,
  };
  const explanation = [
    label + ' · ' + rule,
    solution,
    alternatives.map(([answer, why]) => answer + ' — ' + why).join('\n'),
    tip,
  ].join('\n\n');
  const key = bankQuestionSchema.parse({
    question,
    key: [options.find((o) => o.text === correct)!.id],
    explanation,
    review: { status: 'generated', source: 'nsct-exercises-v1' },
  });
  seen.add(fingerprint);
  return key;
}

function makeQuestion(
  course: PracticeCourse,
  concept: Concept,
  cell: Cell,
  random: Random,
  seen: Set<string>,
  variation: number,
): BankQuestion {
  const [, , pattern, solve] = concept.exercise;
  const check = reasoning[concept.topicId];
  if (cell.cognitiveLevel === 'Understand' && check) {
    const [prompt, correct, solution, one, whyOne, two, whyTwo, three, whyThree] = check;
    const fingerprint = digest(normalizedAssessmentText(prompt));
    if (!seen.has(fingerprint))
      return issue(course, concept, cell, random, seen, fingerprint, prompt, correct, solution, [
        [one, whyOne],
        [two, whyTwo],
        [three, whyThree],
      ]);
  }
  for (let attempt = 0; attempt < 128; attempt++) {
    const a = 50 + random.pick(250),
      b = 2 + random.pick(23);
    if (solve === batches && a % b === 0) continue;
    const stem = pattern.replace('{a}', String(a)).replace('{b}', String(b));
    // Reserve the underlying problem before varying instructions, choices or order.
    const fingerprint = digest(normalizedAssessmentText(stem));
    if (seen.has(fingerprint)) continue;
    const work = solve(a, b);
    const { value, expression, alternatives } = work;
    const distinct = new Set([value]);
    const wrong = alternatives
      .filter(([v]) => {
        if (distinct.has(v)) return false;
        distinct.add(v);
        return true;
      })
      .slice(0, 3);
    if (wrong.length !== 3) continue;
    const trapIndex = random.pick(3);
    const [trap, trapExpression] = wrong[trapIndex]!;
    const detailed =
      variation === 4
        ? errorSize(stem, work, steps(solve, a, b, work), wrong, trapIndex)
        : variation < 4
          ? changedInput(
              pattern,
              solve,
              a,
              b,
              work,
              variation % 2 === 0,
              variation >= 2,
              random.pick,
            )
          : undefined;
    if (detailed)
      return issue(
        course,
        concept,
        cell,
        random,
        seen,
        fingerprint,
        detailed.prompt,
        detailed.correct,
        detailed.solution,
        detailed.alternatives,
      );
    const { cognitiveLevel: level, graduateAttribute: ga } = cell;
    let prompt = stem;
    let describe = (v: number, _e: string) => String(v);
    if (level === 'Understand') {
      prompt += ' Which expression represents the rule to use?';
      describe = (_v, e) => e;
    } else if (level === 'Analyze') {
      prompt += ` A student used ${trapExpression} and obtained ${trap}. Which calculation corrects the reasoning?`;
      describe = (v, e) => `${e} = ${v}`;
    } else if (level === 'Evaluate') {
      const proposed = random.pick(2) === 1 ? trap : value;
      prompt += ` A ${ga === 'GA5' ? 'spreadsheet' : 'reviewer'} reports ${proposed}. Which verdict and result are justified?`;
      describe = (v) => (v === proposed ? `Accept ${v}` : `Reject and use ${v}`);
    } else if (ga === 'GA5') {
      prompt += ' Choose the calculation and expected result for a test of your implementation.';
      describe = (v, e) => `${e} = ${v}`;
    }
    return issue(
      course,
      concept,
      cell,
      random,
      seen,
      fingerprint,
      prompt,
      describe(value, expression),
      steps(solve, a, b, work),
      wrong.map(([v, e, why]) => [describe(v, e), why]),
    );
  }
  throw new ApiError(
    422,
    'FRESH_SET_EXHAUSTED',
    'No complete unseen set is available for this selection. Choose a wider section.',
  );
}

export function prepareFreshSet(input: FreshSet, seed: string, seen: Set<string>): PreparedAttempt {
  const courses = selectCourses(input);
  const random = sequence(seed);
  const { scope, programme, priorities } = input;
  if (priorities.some((id) => !courses.some((c) => c.concepts.some((t) => t.topicId === id))))
    throw new ApiError(400, 'INVALID_FOCUS', 'Choose concepts from this selection.');
  const mock = scope === 'mock',
    count = mock ? 50 : 10;
  const blueprint = nsctBlueprint({ programme, questionCount: 50 });
  const cells = random.shuffle(
    blueprint.jointCognitiveGa.flatMap((c) =>
      Array.from({ length: c.count }, () => ({ cognitiveLevel: c.level, graduateAttribute: c.ga })),
    ),
  );
  const preferred = (c: PracticeCourse) => c.concepts.some((t) => priorities.includes(t.topicId));
  const ordered = random
    .shuffle(courses)
    .sort((a, b) => Number(preferred(b)) - Number(preferred(a)));
  const slots = mock
    ? blueprint.courses.flatMap((row) =>
        Array<PracticeCourse>(row.count).fill(courses.find((c) => c.id === row.id)!),
      )
    : Array.from({ length: count }, (_, i) => ordered[i % ordered.length]!);
  // A focused drill has a balanced mix of ten tasks. Keep full mock allocations intact.
  if (scope === 'concept') {
    const levels = random.shuffle([
      'Understand',
      'Understand',
      'Apply',
      'Apply',
      'Analyze',
      'Analyze',
      'Analyze',
      'Evaluate',
      'Evaluate',
      'Evaluate',
    ] as const);
    levels.forEach((level, index) => {
      cells[index] = { ...cells[index]!, cognitiveLevel: level };
    });
  }
  const availableCheck = (t: Concept) => {
    const item = reasoning[t.topicId];
    return Boolean(item && !seen.has(digest(normalizedAssessmentText(item[0]))));
  };
  const changes = random.shuffle([0, 1, 2, 3, 4, 5, 5, 5]);
  const queues = new Map<string, Concept[]>();
  const shuffled = random.shuffle(slots);
  if (mock) {
    // Distribute the blueprint's understanding slots across different courses.
    const first = new Set(shuffled.map((c) => shuffled.indexOf(c)));
    for (const i of first) {
      const next = cells.findIndex(
        (cell, index) => !first.has(index) && cell.cognitiveLevel === 'Understand',
      );
      if (next >= 0 && cells[i]!.cognitiveLevel !== 'Understand')
        [cells[next], cells[i]] = [cells[i]!, cells[next]!];
    }
  }
  const keys = shuffled.map((c, i) => {
    let queue = queues.get(c.id);
    if (!queue?.length) {
      queue = random
        .shuffle(c.concepts)
        .sort(
          (a, b) => Number(priorities.includes(b.topicId)) - Number(priorities.includes(a.topicId)),
        );
      if (!preferred(c) && cells[i]!.cognitiveLevel === 'Understand') {
        queue.sort((a, b) => Number(availableCheck(b)) - Number(availableCheck(a)));
      }
      queues.set(c.id, queue);
    }
    const cell = cells[i]!;
    const variation =
      cell.cognitiveLevel === 'Understand'
        ? 5
        : scope === 'concept'
          ? (changes.pop() ?? 5)
          : cell.cognitiveLevel === 'Analyze' || cell.cognitiveLevel === 'Apply'
            ? random.pick(10)
            : 5;
    return makeQuestion(c, queue.shift()!, cell, random, seen, variation);
  });
  const title = mock
    ? `NSCT Part A · ${programme} · 50-question mock`
    : scope === 'core'
      ? 'Section I · Core computing'
      : scope === 'domain'
        ? `Section II · ${programme}`
        : scope === 'course'
          ? courses[0]!.name
          : courses[0]!.concepts[0]!.name;
  return {
    seed,
    keys,
    paper: {
      practiceSource: 'nsct-exercises-v1',
      practiceSelection: input,
      bank: {
        id:
          'fresh-' +
          digest([programme, scope, input.courseId, input.topicId].join('/')).slice(0, 24),
        version: 'v1',
      },
      curriculum: { id: nsctCurriculum.id, version: nsctCurriculum.version },
      title: mock ? title : `Practice · ${title}`,
      mode: mock ? 'nsct-part-a-practice' : 'practice',
      programme: mock ? programme : null,
      blueprint: mock
        ? {
            profileId: blueprint.profileId,
            profileVersion: blueprint.profileVersion,
            roundingPolicy: blueprint.policyVersion,
            officialRoundingRule: false,
            partBIncluded: false,
            courses: blueprint.courses.map(({ id, count }) => ({ id, count })),
            jointCognitiveGa: blueprint.jointCognitiveGa.map(({ level, ga, count }) => ({
              level,
              ga,
              count,
            })),
          }
        : null,
      practiceOnly: true,
      masteryEligible: false,
      durationSeconds: mock ? 7200 : 900,
      policyVersion: 'objective-practice-v1',
      wrongAnswerPenaltyBps: 0,
      questions: keys.map((k) => k.question),
      rubrics: [],
    },
  };
}
