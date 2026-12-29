import { z } from 'zod';
export * from './ai.js';
export * from './exam-framework.js';
export * from './learning.js';
export * from './roadmap.js';
export * from './memory.js';

export const profilePatchSchema = z
  .object({
    displayName: z.string().trim().min(1).max(120),
  })
  .strict();

export const profileSchema = profilePatchSchema.extend({
  uid: z.string().min(1).max(128),
  email: z.string().email().nullable(),
  emailVerified: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type Profile = z.infer<typeof profileSchema>;
export type ProfilePatch = z.infer<typeof profilePatchSchema>;
export type ApiEnvelope<T> = { data: T; requestId: string };

export * from './mentor.js';
export * from './assessment.js';
export * from './assessment-attempt.js';
export * from './checkpoint.js';
export * from './checkpoint-session.js';
export * from './prompt-exam.js';
export * from './revision.js';
export * from './mistakes.js';
export * from './revision-generation.js';
export * from './revision-feedback.js';
export * from './placement.js';
export * from './performance.js';
export * from './study-reminders.js';
export * from './library.js';
export * from './library-study.js';
export * from './library-csv.js';
export * from './fresh-practice.js';
