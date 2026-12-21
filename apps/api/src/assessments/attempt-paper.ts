import { legacyCurriculum } from '../learning/legacy.js';
import {
  assessmentQuestionSchema,
  type AttemptCreate,
  type AttemptState,
  type AssessmentQuestion,
} from '@competencyprep/contracts';
import { ApiError } from '../domain.js';
import { nsctCurriculum } from '../learning/curricula.js';
import type { AssessmentBankRepository } from './bank-repository.js';
import { assembleNsctPaper } from './assembler.js';
import { bankQuestionSchema, type BankQuestion } from './questions.js';
import { attemptDigest } from './attempt-policy.js';

type Snapshot = Awaited<ReturnType<AssessmentBankRepository['loadForAttempt']>>;
type Paper = Omit<
  AttemptState,
  | 'id'
  | 'startedAt'
  | 'deadlineAt'
  | 'status'
  | 'submittedAt'
  | 'submissionReason'
  | 'revision'
  | 'answers'
  | 'flaggedQuestionIds'
>;
export type PreparedAttempt = { paper: Paper; keys: BankQuestion[]; seed: string };
const ordered = <T>(items: T[], seed: string, id: (item: T) => string) =>
  [...items].sort((a, b) =>
    attemptDigest([seed, id(a)]).localeCompare(attemptDigest([seed, id(b)])),
  );

export function prepareAttemptPaper(
  input: AttemptCreate,
  snapshot: Snapshot,
  seed: string,
): PreparedAttempt {
  const objective = snapshot.entries.flatMap(({ publication, review }) =>
    'key' in publication
      ? [
          bankQuestionSchema.parse({
            question: publication.question,
            key: publication.key,
            explanation: publication.explanation,
            review: { status: 'published', ...review },
          }),
        ]
      : [],
  );
  let questions: AssessmentQuestion[],
    blueprint: AttemptState['blueprint'] = null;
  if (input.mode === 'legacy-weighted-mock') {
    if (
      snapshot.bank.curriculum.id !== legacyCurriculum.id ||
      snapshot.bank.curriculum.version !== legacyCurriculum.version
    )
      throw new ApiError(
        400,
        'LEGACY_SOURCE_REQUIRED',
        'Historical weighted mocks require the separate legacy curriculum.',
      );
    questions = legacyCurriculum.courses.flatMap((course) => {
      const count = course.weight.numerator / course.weight.denominator;
      const candidates = objective.filter(
        (q) => q.question.courseId === course.id && q.question.maxMarks === 1,
      );
      if (!Number.isInteger(count) || candidates.length < count)
        throw new ApiError(
          422,
          'ASSESSMENT_COVERAGE_INSUFFICIENT',
          'The bank cannot satisfy all ten historical subject quotas.',
        );
      return ordered(candidates, seed, (q) => q.question.id)
        .slice(0, count)
        .map((q) => q.question);
    });
    if (questions.length !== 100)
      throw new ApiError(
        503,
        'LEGACY_PROFILE_INVALID',
        'The historical course allocation is unavailable.',
      );
    questions = ordered(questions, seed, (q) => q.id).map((q) =>
      'options' in q ? { ...q, options: ordered(q.options, seed, (o) => `${q.id}:${o.id}`) } : q,
    );
  } else if (input.mode === 'nsct-part-a-practice') {
    if (
      snapshot.bank.curriculum.id !== nsctCurriculum.id ||
      snapshot.bank.curriculum.version !== nsctCurriculum.version
    )
      throw new ApiError(
        400,
        'NSCT_SOURCE_REQUIRED',
        'NSCT Part A practice requires the active NSCT curriculum version.',
      );
    let assembled: ReturnType<typeof assembleNsctPaper>;
    try {
      assembled = assembleNsctPaper(
        { programme: input.programme, questionCount: input.questionCount },
        objective,
        seed,
      );
    } catch {
      throw new ApiError(
        422,
        'ASSESSMENT_COVERAGE_INSUFFICIENT',
        'The bank cannot satisfy this complete NSCT Part A practice blueprint.',
      );
    }
    questions = assembled.publicPaper.questions;
    const b = assembled.publicPaper.blueprint;
    blueprint = {
      profileId: b.profileId,
      profileVersion: b.profileVersion,
      roundingPolicy: b.policyVersion,
      officialRoundingRule: false,
      courses: b.courses.map(({ id, count }) => ({ id, count })),
      jointCognitiveGa: b.jointCognitiveGa.map(({ level, ga, count }) => ({ level, ga, count })),
      partBIncluded: false,
    };
  } else {
    const topic = input.mode === 'rapid-fire' ? input.topic : undefined;
    if (
      topic &&
      (topic.curriculum.id !== snapshot.bank.curriculum.id ||
        topic.curriculum.version !== snapshot.bank.curriculum.version)
    )
      throw new ApiError(
        422,
        'RAPID_FIRE_CURRICULUM_MISMATCH',
        'Choose a bank from the same curriculum version as the topic.',
      );
    const candidates = snapshot.entries.filter(({ publication }) => {
      if ((input.mode === 'rapid-fire' || input.mode === 'diagnostic') && !('key' in publication))
        return false;
      return (
        !topic ||
        (publication.question.courseId === topic.courseId &&
          publication.question.topicId === topic.topicId)
      );
    });
    if (candidates.length < input.questionCount)
      throw new ApiError(
        422,
        'ASSESSMENT_BANK_TOO_SMALL',
        input.mode === 'rapid-fire'
          ? 'The reviewed bank has too few objective questions for this selection. Choose fewer questions or a different bank.'
          : 'The reviewed bank has fewer questions than requested.',
      );
    questions = ordered(
      candidates,
      seed,
      (e) => `${e.publication.question.id}:${e.publication.question.version}`,
    )
      .slice(0, input.questionCount)
      .map(({ publication }) => {
        const question = assessmentQuestionSchema.parse(publication.question);
        if ('options' in question)
          question.options = ordered(
            question.options,
            seed,
            (option) => `${question.id}:${option.id}`,
          );
        return question;
      });
  }
  if (questions.filter((q) => 'rubric' in q).length > 10)
    throw new ApiError(
      422,
      'SUBJECTIVE_PAPER_LIMIT',
      'Choose at most ten written questions per paper for bounded evaluation.',
    );
  const keys = questions.flatMap((q) => {
    const key = objective.find((entry) => entry.question.id === q.id);
    return key ? [bankQuestionSchema.parse({ ...key, question: q })] : [];
  });
  const rubrics = snapshot.rubrics
    .filter((r) =>
      questions.some(
        (q) =>
          'rubric' in q && q.rubric.id === r.rubric.id && q.rubric.version === r.rubric.version,
      ),
    )
    .map((r) => r.rubric);
  return {
    seed,
    keys,
    paper: {
      bank: input.bank,
      curriculum: snapshot.bank.curriculum,
      title:
        input.mode === 'rapid-fire'
          ? `Rapid-fire · ${snapshot.bank.title}`.slice(0, 160)
          : snapshot.bank.title,
      mode: input.mode,
      programme: input.mode === 'nsct-part-a-practice' ? input.programme : null,
      blueprint,
      policyVersion: 'objective-practice-v1',
      practiceOnly: true,
      masteryEligible: false,
      durationSeconds:
        input.mode === 'rapid-fire'
          ? input.questionCount * 60
          : input.mode === 'nsct-part-a-practice'
            ? 7200
            : input.durationMinutes * 60,
      wrongAnswerPenaltyBps:
        input.mode === 'practice' || input.mode === 'legacy-weighted-mock'
          ? (input.wrongAnswerPenaltyBps ?? 0)
          : 0,
      questions,
      rubrics,
    },
  };
}
