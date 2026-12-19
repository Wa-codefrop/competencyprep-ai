import { z } from 'zod';
import { assessmentIdSchema } from './assessment.js';

const practical = z
  .object({
    kind: z.enum(['practice', 'checkpoint']),
    id: z.string().uuid(),
    item: assessmentIdSchema,
  })
  .strict();
const writing = z
  .object({
    kind: z.literal('prompt'),
    id: z.string().uuid(),
    item: z.union([z.string().uuid(), z.literal('moderation')]),
  })
  .strict();
export const revisionFeedbackInputSchema = z.union([practical, writing]);
export const revisionFeedbackSourceSchema = z
  .object({
    source: revisionFeedbackInputSchema,
    assistance: z.enum(['ai-assisted', 'human-reviewed']),
    evaluationId: z.string().uuid().nullable(),
    providerId: z.string().min(1).max(100).nullable(),
    model: z.string().min(1).max(200).nullable(),
  })
  .strict();
export type RevisionFeedbackInput = z.infer<typeof revisionFeedbackInputSchema>;
export type RevisionFeedbackSource = z.infer<typeof revisionFeedbackSourceSchema>;
