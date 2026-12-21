import { z } from 'zod';
import { revisionFeedbackSourceSchema } from './revision-feedback.js';
import { revisionGenerationProvenanceSchema } from './revision-generation.js';
import { civilDateSchema, timeZoneSchema } from './learning.js';

export const studyMaterialInputSchema = z
  .object({
    kind: z.enum(['flashcard', 'note', 'mistake']),
    title: z.string().trim().min(1).max(200),
    body: z.string().trim().min(1).max(8000),
    subject: z.string().trim().max(120),
    folder: z.string().trim().max(120),
    bookmarked: z.boolean(),
  })
  .strict();
export type StudyMaterialInput = z.infer<typeof studyMaterialInputSchema>;
export const revisionScheduleSchema = z
  .object({
    policyVersion: z.literal('self-review-v1'),
    completedSteps: z.number().int().min(0).max(5),
    dueOn: civilDateSchema,
    lastReviewedOn: civilDateSchema.nullable(),
    reviews: z.number().int().min(0).max(1000),
  })
  .strict();
export type RevisionSchedule = z.infer<typeof revisionScheduleSchema>;
export const studyMaterialSchema = studyMaterialInputSchema
  .extend({
    id: z.string().uuid(),
    revision: z.number().int().min(0),
    origin: z.enum(['student-authored', 'ai-assisted', 'assessment-feedback']),
    generation: revisionGenerationProvenanceSchema.optional(),
    feedback: revisionFeedbackSourceSchema.optional(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
    schedule: revisionScheduleSchema.nullable(),
  })
  .strict()
  .refine(
    (v) =>
      (v.origin === 'ai-assisted') === (v.generation !== undefined) &&
      (v.origin === 'assessment-feedback') === (v.feedback !== undefined) &&
      (v.origin !== 'assessment-feedback' || v.kind === 'note'),
    {
      message: 'Material origin must match its server provenance.',
      path: ['generation'],
    },
  );
export type StudyMaterial = z.infer<typeof studyMaterialSchema>;
export const materialPatchSchema = z
  .object({
    expectedRevision: z.number().int().min(0),
    content: studyMaterialInputSchema,
  })
  .strict();
export const revisionRatingSchema = z.enum(['again', 'hard', 'good', 'easy']);
export type RevisionRating = z.infer<typeof revisionRatingSchema>;
export const revisionReviewInputSchema = z
  .object({
    expectedRevision: z.number().int().min(0),
    rating: revisionRatingSchema,
  })
  .strict();
export const revisionSettingsInputSchema = z
  .object({
    timeZone: timeZoneSchema,
    remindersEnabled: z.boolean(),
  })
  .strict();
export const revisionSettingsSchema = revisionSettingsInputSchema
  .extend({
    revision: z.number().int().min(0),
  })
  .strict();
export const revisionSettingsPatchSchema = z
  .object({
    expectedRevision: z.number().int().min(0),
    settings: revisionSettingsInputSchema,
  })
  .strict();
export type RevisionSettings = z.infer<typeof revisionSettingsSchema>;
export const revisionHistorySchema = z
  .object({
    id: z.string().uuid(),
    materialId: z.string().uuid(),
    reviewedAt: z.string().datetime(),
    reviewedOn: civilDateSchema,
    timeZone: timeZoneSchema,
    rating: revisionRatingSchema,
    intervalDays: z.number().int().min(1).max(30),
    dueOn: civilDateSchema,
    materialRevision: z.number().int().min(1),
    policyVersion: z.literal('self-review-v1'),
    evidenceType: z.literal('self-reported-practice'),
  })
  .strict();
export const revisionNotificationSchema = z
  .object({
    id: z.string().uuid(),
    kind: z.literal('revision-due'),
    dueOn: civilDateSchema,
    timeZone: timeZoneSchema,
    dueCount: z.number().int().min(1).max(300),
    createdAt: z.string().datetime(),
    readAt: z.string().datetime().nullable(),
  })
  .strict();
export type RevisionNotification = z.infer<typeof revisionNotificationSchema>;
export const materialQuerySchema = z
  .object({
    kind: z.enum(['flashcard', 'note', 'mistake']).optional(),
    subject: z.string().max(120).optional(),
    folder: z.string().max(120).optional(),
    bookmarked: z.enum(['true', 'false']).optional(),
    q: z.string().trim().max(120).optional(),
    cursor: z.string().uuid().optional(),
  })
  .strict();
export type MaterialQuery = z.infer<typeof materialQuerySchema>;
