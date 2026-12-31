import { createHash } from 'node:crypto';
import {
  attemptResultSchema,
  type AttemptAnswer,
  type AttemptPatch,
  type AttemptResult,
  type AttemptState,
  type AssessmentQuestion,
} from '@competencyprep/contracts';
import { ApiError } from '../domain.js';
import { gradeObjective, type BankQuestion } from './questions.js';

export const attemptDigest = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function immutableAttempt<
  T extends Pick<
    AttemptState,
    'answers' | 'flaggedQuestionIds' | 'revision' | 'status' | 'submittedAt' | 'submissionReason'
  >,
>(state: T) {
  const {
    answers: _a,
    flaggedQuestionIds: _f,
    revision: _r,
    status: _s,
    submittedAt: _at,
    submissionReason: _why,
    ...paper
  } = state;
  void _a;
  void _f;
  void _r;
  void _s;
  void _at;
  void _why;
  return paper;
}
export function canonicalAttemptPatch(input: AttemptPatch) {
  const result = structuredClone(input);
  result.answers?.sort((a, b) => a.questionId.localeCompare(b.questionId));
  for (const answer of result.answers ?? [])
    if ('selectedOptionIds' in answer) answer.selectedOptionIds.sort();
  result.flaggedQuestionIds?.sort();
  return result;
}
export function patchAttempt<
  T extends {
    questions: AssessmentQuestion[];
    answers: AttemptAnswer[];
    flaggedQuestionIds: string[];
  },
>(state: T, input: AttemptPatch) {
  const answers = new Map(state.answers.map((answer) => [answer.questionId, answer]));
  for (const answer of input.answers ?? []) {
    const q = state.questions.find((question) => question.id === answer.questionId);
    if (!q)
      throw new ApiError(
        400,
        'ATTEMPT_ANSWER_INVALID',
        'Answer a question issued in this attempt.',
      );
    if ('options' in q) {
      if (
        !('selectedOptionIds' in answer) ||
        answer.selectedOptionIds.some((id) => !q.options.some((o) => o.id === id)) ||
        (q.kind !== 'multiple' && answer.selectedOptionIds.length > 1)
      )
        throw new ApiError(400, 'ATTEMPT_ANSWER_INVALID', 'Select the issued question options.');
    } else if (!('text' in answer))
      throw new ApiError(
        400,
        'ATTEMPT_ANSWER_INVALID',
        'Supply a written response for this question.',
      );
    answers.set(answer.questionId, answer);
  }
  const flags = input.flaggedQuestionIds ?? state.flaggedQuestionIds;
  if (flags.some((id) => !state.questions.some((q) => q.id === id)))
    throw new ApiError(400, 'ATTEMPT_FLAG_INVALID', 'Flag a question issued in this attempt.');
  return {
    ...state,
    answers: state.questions.flatMap((q) => (answers.has(q.id) ? [answers.get(q.id)!] : [])),
    flaggedQuestionIds: flags,
  };
}
type Score = {
  earnedUnits: number;
  possibleUnits: number;
  correct: number;
  incorrect: number;
  unanswered: number;
};
const empty = (): Score => ({
  earnedUnits: 0,
  possibleUnits: 0,
  correct: 0,
  incorrect: 0,
  unanswered: 0,
});
const percentage = (score: Score) => ({
  ...score,
  percentage: score.possibleUnits
    ? Math.round((score.earnedUnits * 10000) / score.possibleUnits) / 100
    : null,
});
export function gradeAttempt(state: AttemptState, keys: BankQuestion[]): AttemptResult {
  const total = empty(),
    courses = new Map<string, Score>(),
    topics = new Map<string, Score>(),
    attributes = new Map<string, Score>(),
    levels = new Map<string, Score>();
  const answers = new Map<string, AttemptAnswer>(
    state.answers.map((answer) => [answer.questionId, answer]),
  );
  let pendingSubjectiveCount = 0;
  const reviews = state.questions.map((question) => {
    if (!('options' in question)) {
      pendingSubjectiveCount++;
      return {
        questionId: question.id,
        outcome: 'pending-review' as const,
        earnedUnits: null,
        possibleUnits: question.maxMarks * 10000,
        correctOptionIds: null,
        explanation: null,
      };
    }
    const key = keys.find((entry) => entry.question.id === question.id)!;
    const answer = answers.get(question.id);
    const selection = answer && 'selectedOptionIds' in answer ? answer.selectedOptionIds : [];
    const grade = gradeObjective(
      key,
      { selectedOptionIds: selection },
      state.wrongAnswerPenaltyBps,
      state.practiceSource,
    );
    for (const [map, id] of [
      [courses, question.courseId],
      [topics, question.topicId],
      [attributes, question.graduateAttribute],
      [levels, question.cognitiveLevel],
    ] as const) {
      const score = map.get(id) ?? empty();
      score.earnedUnits += grade.earnedUnits;
      score.possibleUnits += grade.possibleUnits;
      score[grade.outcome]++;
      map.set(id, score);
    }
    total.earnedUnits += grade.earnedUnits;
    total.possibleUnits += grade.possibleUnits;
    total[grade.outcome]++;
    return {
      questionId: question.id,
      ...grade,
      correctOptionIds: key.key,
      explanation: key.explanation,
    };
  });
  return attemptResultSchema.parse({
    gradingVersion: state.policyVersion,
    submittedAt: state.submittedAt,
    elapsedSeconds: Math.max(
      0,
      Math.floor((Date.parse(state.submittedAt!) - Date.parse(state.startedAt)) / 1000),
    ),
    practiceOnly: true,
    masteryAwarded: false,
    overallPass: null,
    objective: {
      ...percentage(total),
      byCourse: [...courses].map(([id, score]) => ({ id, ...percentage(score) })),
      byTopic: [...topics].map(([id, score]) => ({ id, ...percentage(score) })),
      byGraduateAttribute: [...attributes].map(([ga, score]) => ({ ga, ...percentage(score) })),
      byCognitiveLevel: [...levels].map(([level, score]) => ({ level, ...percentage(score) })),
    },
    pendingSubjectiveCount,
    questions: reviews,
  });
}
