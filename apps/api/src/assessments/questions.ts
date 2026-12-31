import { z } from 'zod';
import {
  assessmentIdSchema,
  normalizedAssessmentText,
  objectiveAnswerSchema,
  objectiveQuestionSchema,
} from '@competencyprep/contracts';

// Keys/reviewer identity belong only to the API. Never export this schema to the web.
export const bankQuestionSchema = z
  .object({
    question: objectiveQuestionSchema,
    key: z.array(assessmentIdSchema).min(1).max(6),
    explanation: z.string().trim().min(1).max(6000),
    review: z.discriminatedUnion('status', [
      z.object({ status: z.literal('draft') }).strict(),
      z.object({ status: z.literal('generated'), source: z.literal('nsct-exercises-v1') }).strict(),
      z
        .object({
          status: z.literal('published'),
          reviewerUid: z.string().min(1).max(128),
          reviewedAt: z.string().datetime(),
        })
        .strict(),
    ]),
  })
  .strict()
  .superRefine((value, context) => {
    const options = new Set(value.question.options.map((option) => option.id));
    if (new Set(value.key).size !== value.key.length || value.key.some((id) => !options.has(id)))
      context.addIssue({ code: 'custom', message: 'Invalid answer key.' });
    if (value.question.kind !== 'multiple' && value.key.length !== 1)
      context.addIssue({ code: 'custom', message: 'A single-answer question needs one key.' });
  });
export type BankQuestion = z.infer<typeof bankQuestionSchema>;

export function publicQuestion(value: unknown) {
  // Parse the nested public object only; never spread the private bank record.
  const bank = bankQuestionSchema.parse(value);
  if (bank.review.status !== 'published') throw new Error('Question has not been reviewed.');
  return objectiveQuestionSchema.parse(bank.question);
}

export function validatePublishedBank(input: unknown) {
  const questions = z.array(bankQuestionSchema).min(1).max(1000).parse(input);
  const identities = new Set<string>(),
    prompts = new Set<string>();
  for (const entry of questions) {
    if (entry.review.status !== 'published') throw new Error('Unreviewed question in bank.');
    const identity = `${entry.question.id}:${entry.question.version}`;
    const prompt = normalizedAssessmentText(entry.question.prompt);
    if (identities.has(identity) || prompts.has(prompt))
      throw new Error('Duplicate question identity or normalized prompt in bank.');
    identities.add(identity);
    prompts.add(prompt);
  }
  return questions;
}

// Integer ten-thousandths of a mark avoid floating arithmetic in negative marking.
// Persistence, submission authorization and final-score policy are separate M05 work.
export function gradeObjective(
  input: unknown,
  submitted: unknown,
  wrongAnswerPenaltyBps = 0,
  practiceSource?: 'nsct-exercises-v1',
): {
  outcome: 'correct' | 'incorrect' | 'unanswered';
  earnedUnits: number;
  possibleUnits: number;
} {
  const bank = bankQuestionSchema.parse(input);
  if (bank.review.status !== (practiceSource ? 'generated' : 'published'))
    throw new Error('Unreviewed question cannot be graded.');
  const answer = objectiveAnswerSchema.parse(submitted);
  const penalty = z.number().int().min(0).max(10000).parse(wrongAnswerPenaltyBps);
  const options = new Set(bank.question.options.map((option) => option.id));
  if (
    answer.selectedOptionIds.some((id) => !options.has(id)) ||
    (bank.question.kind !== 'multiple' && answer.selectedOptionIds.length > 1)
  )
    throw new Error('Answer does not match the question options.');
  const correct =
    answer.selectedOptionIds.length === bank.key.length &&
    answer.selectedOptionIds.every((id) => bank.key.includes(id));
  const outcome =
    answer.selectedOptionIds.length === 0 ? 'unanswered' : correct ? 'correct' : 'incorrect';
  return {
    outcome,
    earnedUnits:
      outcome === 'correct'
        ? bank.question.maxMarks * 10000
        : outcome === 'incorrect' && penalty !== 0
          ? -bank.question.maxMarks * penalty
          : 0,
    possibleUnits: bank.question.maxMarks * 10000,
  };
}
