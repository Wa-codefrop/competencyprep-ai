import { z } from 'zod';

export const revisionGenerationInputSchema = z
  .object({
    sourceId: z.string().uuid(),
    expectedRevision: z.number().int().min(0),
    format: z.enum(['flashcards', 'summary']),
    count: z.number().int().min(1).max(5),
    aiConsent: z.literal(true),
  })
  .strict()
  .refine((v) => v.format !== 'summary' || v.count === 1, {
    message: 'A summary request produces one draft.',
    path: ['count'],
  });
export const revisionDraftItemSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    body: z.string().trim().min(1).max(8000),
  })
  .strict();
export const revisionGenerationProvenanceSchema = z
  .object({
    generationId: z.string().uuid(),
    sourceId: z.string().uuid(),
    sourceRevision: z.number().int().min(0),
    providerId: z.string().min(1).max(96),
    model: z.string().min(1).max(160),
    promptVersion: z.literal('revision-generation-v1'),
  })
  .strict();
export const revisionGenerationSchema = z
  .object({
    id: z.string().uuid(),
    sourceId: z.string().uuid(),
    sourceRevision: z.number().int().min(0),
    sourceTitle: z.string().min(1).max(200),
    subject: z.string().max(120),
    folder: z.string().max(120),
    format: z.enum(['flashcards', 'summary']),
    items: z.array(revisionDraftItemSchema).min(1).max(5),
    providerId: z.string().min(1).max(96),
    model: z.string().min(1).max(160),
    promptVersion: z.literal('revision-generation-v1'),
    status: z.enum(['draft', 'applied']),
    revision: z.number().int().min(0).max(1),
    createdAt: z.string().datetime(),
    appliedIds: z.array(z.string().uuid()).max(5),
  })
  .strict();
export const revisionGenerationApplySchema = z
  .object({
    expectedRevision: z.literal(0),
    selected: z
      .array(z.number().int().min(0).max(4))
      .min(1)
      .max(5)
      .refine((v) => new Set(v).size === v.length, 'Choose each draft once.'),
  })
  .strict();
export type RevisionGeneration = z.infer<typeof revisionGenerationSchema>;
