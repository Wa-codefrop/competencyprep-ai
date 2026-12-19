import { z } from 'zod';
import {
  assessmentCurriculumRefSchema,
  assessmentIdSchema,
  objectiveQuestionSchema,
  normalizedAssessmentText,
} from './assessment.js';
const uuid = z.string().uuid();
export const mistakeSourceRefSchema = z
  .object({ kind: z.enum(['practice', 'checkpoint', 'mentor']), id: uuid })
  .strict();
export type MistakeSourceRef = z.infer<typeof mistakeSourceRefSchema>;
export const mistakeImportSchema = z.object({ source: mistakeSourceRefSchema }).strict();
const formativeQuestionSchema = z
  .object({
    id: assessmentIdSchema,
    version: assessmentIdSchema,
    courseId: assessmentIdSchema,
    topicId: assessmentIdSchema,
    kind: z.literal('single'),
    prompt: z.string().trim().min(1).max(1200),
    options: objectiveQuestionSchema.shape.options.length(4),
    provenance: z.literal('mentor-formative'),
  })
  .strict()
  .refine(
    (q) =>
      new Set(q.options.map((o) => o.id)).size === 4 &&
      new Set(q.options.map((o) => normalizedAssessmentText(o.text))).size === 4,
    'Formative options must be distinct.',
  );
export const mistakeQuestionSchema = z.union([objectiveQuestionSchema, formativeQuestionSchema]);
export type MistakeQuestion = z.infer<typeof mistakeQuestionSchema>;
export const mistakeSnapshotSchema = z
  .object({
    courseTitle: z.string().min(1).max(1000),
    topicTitle: z.string().min(1).max(3000),
    source: mistakeSourceRefSchema
      .extend({
        title: z.string().min(1).max(160),
        submittedAt: z.string().datetime(),
        curriculum: assessmentCurriculumRefSchema,
      })
      .strict(),
    question: mistakeQuestionSchema,
    original: z
      .object({
        outcome: z.enum(['incorrect', 'unanswered']),
        selectedOptionIds: z.array(assessmentIdSchema).max(6),
        correctOptionIds: z.array(assessmentIdSchema).min(1).max(6),
        explanation: z.string().min(1).max(6000),
      })
      .strict(),
  })
  .strict();
export type MistakeSnapshot = z.infer<typeof mistakeSnapshotSchema>;
export const mistakeAnnotationSchema = z
  .object({ note: z.string().max(2000), bookmarked: z.boolean() })
  .strict();
export const mistakeAnnotationPatchSchema = z
  .object({ expectedRevision: z.number().int().min(0), annotation: mistakeAnnotationSchema })
  .strict();
export const importedMistakeSchema = z
  .object({
    id: uuid,
    revision: z.number().int().min(0),
    importedAt: z.string().datetime(),
    snapshot: mistakeSnapshotSchema,
    annotation: mistakeAnnotationSchema,
    practice: z
      .object({
        attempts: z.number().int().min(0).max(5000),
        correct: z.number().int().min(0).max(5000),
        lastAt: z.string().datetime().nullable(),
        lastOutcome: z.enum(['correct', 'incorrect', 'unanswered']).nullable(),
      })
      .strict(),
  })
  .strict();
export type ImportedMistake = z.infer<typeof importedMistakeSchema>;
export const mistakePracticeStartSchema = z.object({ mistakeId: uuid }).strict();
export const mistakePracticeSubmitSchema = z
  .object({
    expectedRevision: z.number().int().min(0).max(1),
    selectedOptionIds: z.array(assessmentIdSchema).max(6),
  })
  .strict();
export const mistakePracticeCancelSchema = z
  .object({ expectedRevision: z.number().int().min(0).max(1) })
  .strict();
export const mistakePracticeSchema = z
  .object({
    id: uuid,
    mistakeId: uuid,
    question: mistakeQuestionSchema,
    startedAt: z.string().datetime(),
    status: z.enum(['active', 'submitted', 'cancelled']),
    revision: z.number().int().min(0).max(1),
    result: z
      .object({
        submittedAt: z.string().datetime(),
        outcome: z.enum(['correct', 'incorrect', 'unanswered']),
        selectedOptionIds: z.array(assessmentIdSchema).max(6),
        correctOptionIds: z.array(assessmentIdSchema).min(1).max(6),
        explanation: z.string().min(1).max(6000),
        practiceOnly: z.literal(true),
        masteryAwarded: z.literal(false),
      })
      .strict()
      .nullable(),
  })
  .strict()
  .superRefine((v, c) => {
    if (
      (v.status === 'submitted') !== (v.result !== null) ||
      (v.status === 'active' ? v.revision !== 0 : v.revision !== 1)
    )
      c.addIssue({ code: 'custom', message: 'Practice results require authoritative submission.' });
  });
export type MistakePractice = z.infer<typeof mistakePracticeSchema>;
export const mistakeQuerySchema = z
  .object({
    q: z.string().trim().max(120).optional(),
    topicId: assessmentIdSchema.optional(),
    courseId: assessmentIdSchema.optional(),
    sourceKind: z.enum(['practice', 'checkpoint', 'mentor']).optional(),
    bookmarked: z.enum(['true', 'false']).optional(),
    practiceStatus: z.enum(['unpracticed', 'needs-practice', 'answered-correctly']).optional(),
    cursor: uuid.optional(),
  })
  .strict();
