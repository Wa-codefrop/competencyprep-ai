import { freshSetSchema } from './fresh-practice.js';
import { z } from 'zod';
import {
  assessmentCurriculumRefSchema,
  assessmentIdSchema,
  assessmentQuestionSchema,
  assessmentRubricSchema,
  assessmentVersionRefSchema,
  cognitiveLevelSchema,
  partAGraduateAttributeSchema,
} from './assessment.js';
import { programmeSchema } from './learning.js';

export const rapidFireTopicSchema = z
  .object({
    curriculum: assessmentCurriculumRefSchema,
    courseId: assessmentIdSchema,
    topicId: assessmentIdSchema,
  })
  .strict();
export type RapidFireTopic = z.infer<typeof rapidFireTopicSchema>;

export const attemptCreateSchema = z.discriminatedUnion('mode', [
  z
    .object({
      bank: assessmentVersionRefSchema,
      mode: z.literal('rapid-fire'),
      questionCount: z.number().int().min(1).max(10),
      topic: rapidFireTopicSchema.optional(),
    })
    .strict(),
  z
    .object({
      bank: assessmentVersionRefSchema,
      mode: z.literal('diagnostic'),
      questionCount: z.number().int().min(1).max(70),
      durationMinutes: z.number().int().min(1).max(180),
      wrongAnswerPenaltyBps: z.literal(0).default(0),
    })
    .strict(),
  z
    .object({
      bank: assessmentVersionRefSchema,
      mode: z.literal('legacy-weighted-mock'),
      durationMinutes: z.number().int().min(1).max(180),
      wrongAnswerPenaltyBps: z.number().int().min(0).max(10000).optional(),
    })
    .strict(),
  z
    .object({
      bank: assessmentVersionRefSchema,
      mode: z.literal('practice'),
      questionCount: z.number().int().min(1).max(70),
      durationMinutes: z.number().int().min(1).max(180),
      wrongAnswerPenaltyBps: z.number().int().min(0).max(10000).default(0),
    })
    .strict(),
  z
    .object({
      bank: assessmentVersionRefSchema,
      mode: z.literal('nsct-part-a-practice'),
      programme: programmeSchema,
      questionCount: z.number().int().min(50).max(70),
    })
    .strict(),
]);
export const attemptAnswerSchema = z.union([
  z
    .object({
      questionId: assessmentIdSchema,
      selectedOptionIds: z
        .array(assessmentIdSchema)
        .max(6)
        .refine((ids) => new Set(ids).size === ids.length, 'Duplicate option selection.'),
    })
    .strict(),
  z.object({ questionId: assessmentIdSchema, text: z.string().max(6000) }).strict(),
]);
const patch = {
  expectedRevision: z.number().int().min(0).max(1001),
  answers: z
    .array(attemptAnswerSchema)
    .max(100)
    .refine(
      (answers) => new Set(answers.map((a) => a.questionId)).size === answers.length,
      'Duplicate question response.',
    )
    .optional(),
  flaggedQuestionIds: z
    .array(assessmentIdSchema)
    .max(100)
    .refine((ids) => new Set(ids).size === ids.length, 'Duplicate question flag.')
    .optional(),
};
export const attemptSubmitSchema = z.object(patch).strict();
export const attemptSaveSchema = attemptSubmitSchema.refine(
  (value) => value.answers !== undefined || value.flaggedQuestionIds !== undefined,
  'Supply an answer or flag update.',
);
export const attemptBlueprintSchema = z
  .object({
    profileId: z.literal('nsct-2027'),
    profileVersion: z.literal('framework-v1'),
    roundingPolicy: z.literal('practice-largest-remainder-v1'),
    officialRoundingRule: z.literal(false),
    courses: z
      .array(z.object({ id: assessmentIdSchema, count: z.number().int().positive() }).strict())
      .length(13),
    jointCognitiveGa: z
      .array(
        z
          .object({
            level: cognitiveLevelSchema,
            ga: partAGraduateAttributeSchema,
            count: z.number().int().nonnegative(),
          })
          .strict(),
      )
      .length(6),
    partBIncluded: z.literal(false),
  })
  .strict();
export const attemptStateSchema = z
  .object({
    practiceSource: z.literal('nsct-exercises-v1').optional(),
    practiceSelection: freshSetSchema.optional(),
    id: z.string().uuid(),
    bank: assessmentVersionRefSchema,
    curriculum: assessmentCurriculumRefSchema,
    title: z.string().min(1).max(160),
    mode: z.enum([
      'practice',
      'nsct-part-a-practice',
      'legacy-weighted-mock',
      'diagnostic',
      'rapid-fire',
    ]),
    programme: programmeSchema.nullable(),
    blueprint: attemptBlueprintSchema.nullable(),
    policyVersion: z.literal('objective-practice-v1'),
    practiceOnly: z.literal(true),
    masteryEligible: z.literal(false),
    durationSeconds: z.number().int().min(60).max(10800),
    wrongAnswerPenaltyBps: z.number().int().min(0).max(10000),
    startedAt: z.string().datetime(),
    deadlineAt: z.string().datetime(),
    status: z.enum(['active', 'submitted']),
    submittedAt: z.string().datetime().nullable(),
    submissionReason: z.enum(['manual', 'deadline']).nullable(),
    revision: z.number().int().min(0).max(1001),
    questions: z.array(assessmentQuestionSchema).min(1).max(100),
    rubrics: z.array(assessmentRubricSchema).max(100),
    answers: z.array(attemptAnswerSchema).max(100),
    flaggedQuestionIds: z.array(assessmentIdSchema).max(100),
  })
  .strict();
const aggregate = z
  .object({
    earnedUnits: z.number().int(),
    possibleUnits: z.number().int().nonnegative(),
    percentage: z.number().min(-100).max(100).nullable(),
    correct: z.number().int().nonnegative(),
    incorrect: z.number().int().nonnegative(),
    unanswered: z.number().int().nonnegative(),
  })
  .strict();
export const attemptResultSchema = z
  .object({
    gradingVersion: z.literal('objective-practice-v1'),
    submittedAt: z.string().datetime(),
    elapsedSeconds: z.number().int().min(0).max(10800),
    practiceOnly: z.literal(true),
    masteryAwarded: z.literal(false),
    overallPass: z.null(),
    objective: aggregate.extend({
      byCourse: z.array(aggregate.extend({ id: assessmentIdSchema })).max(100),
      byTopic: z.array(aggregate.extend({ id: assessmentIdSchema })).max(100),
      byGraduateAttribute: z
        .array(aggregate.extend({ ga: partAGraduateAttributeSchema }))
        .max(4)
        .optional(),
      byCognitiveLevel: z
        .array(aggregate.extend({ level: cognitiveLevelSchema }))
        .max(4)
        .optional(),
    }),
    pendingSubjectiveCount: z.number().int().min(0).max(100),
    questions: z
      .array(
        z
          .object({
            questionId: assessmentIdSchema,
            outcome: z.enum(['correct', 'incorrect', 'unanswered', 'pending-review']),
            earnedUnits: z.number().int().nullable(),
            possibleUnits: z.number().int().positive(),
            correctOptionIds: z.array(assessmentIdSchema).max(6).nullable(),
            explanation: z.string().max(6000).nullable(),
          })
          .strict(),
      )
      .min(1)
      .max(100),
  })
  .strict();
// Review fields exist only on an authoritative submitted attempt, never on bank/active DTOs.
export const attemptViewSchema = attemptStateSchema
  .extend({
    result: attemptResultSchema.nullable(),
    serverTime: z.string().datetime(),
  })
  .superRefine((value, context) => {
    if (
      (value.status === 'active' && value.result !== null) ||
      (value.status === 'submitted' && value.result === null)
    )
      context.addIssue({
        code: 'custom',
        message: 'Results are available only after authoritative submission.',
      });
  });
export const attemptSummarySchema = attemptStateSchema
  .pick({
    id: true,
    bank: true,
    title: true,
    mode: true,
    status: true,
    revision: true,
    startedAt: true,
    deadlineAt: true,
    submittedAt: true,
  })
  .extend({
    objectivePercentage: z.number().min(-100).max(100).nullable(),
    pendingSubjectiveCount: z.number().int().nonnegative(),
  });
export type AttemptCreate = z.infer<typeof attemptCreateSchema>;
export type AttemptAnswer = z.infer<typeof attemptAnswerSchema>;
export type AttemptPatch = z.infer<typeof attemptSubmitSchema>;
export type AttemptState = z.infer<typeof attemptStateSchema>;
export type AttemptResult = z.infer<typeof attemptResultSchema>;
export type AttemptView = z.infer<typeof attemptViewSchema>;
