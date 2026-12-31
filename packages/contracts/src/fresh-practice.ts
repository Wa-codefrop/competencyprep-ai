import { z } from 'zod';
import { assessmentIdSchema } from './assessment.js';
import { programmeSchema } from './learning.js';

const selection = {
  programme: programmeSchema,
  scope: z.enum(['mock', 'core', 'domain', 'course', 'concept']),
  courseId: assessmentIdSchema.optional(),
  topicId: assessmentIdSchema.optional(),
};
const priorities = z
  .array(assessmentIdSchema)
  .max(5)
  .refine((ids) => new Set(ids).size === ids.length);
export const freshSetSchema = z
  .object({ ...selection, priorities: priorities.default([]) })
  .strict();
export const freshPlanSchema = z
  .object({
    ...selection,
    goal: z.enum(['Fundamentals', 'Problem solving', 'Common mistakes']),
    aiConsent: z.literal(true),
  })
  .strict();
export const planReplySchema = z
  .object({
    priorities: priorities.refine((ids) => ids.length > 0),
    strategy: z.string().trim().min(10).max(700),
  })
  .strict();
export type FreshSet = z.infer<typeof freshSetSchema>;
export type FreshPlan = z.infer<typeof planReplySchema>;
export type PracticeCatalogue = {
  id: string;
  name: string;
  programme: string | null;
  concepts: { topicId: string; name: string }[];
}[];
