import { z } from 'zod';
import { civilDateSchema, timeZoneSchema } from './learning.js';

export const studyEventKinds = ['upcoming-exam', 'assessment-schedule', 'mock-schedule'] as const;
export const studyReminderKinds = [
  ...studyEventKinds,
  'upcoming-study',
  'missed-study',
  'roadmap-deadline',
  'learning-milestone',
  'storage-quota',
] as const;
const kindSchema = z.enum(studyReminderKinds);
export const studyEventInputSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    date: civilDateSchema,
    kind: z.enum(studyEventKinds),
  })
  .strict();
export const studyPreferencesSchema = z
  .object({
    expectedRevision: z.number().int().nonnegative(),
    enabled: z
      .array(kindSchema)
      .max(studyReminderKinds.length)
      .refine((kinds) => new Set(kinds).size === kinds.length),
  })
  .strict();
export const studyCheckSchema = z.object({ roadmapId: z.string().uuid().optional() }).strict();
export const studyEventSchema = studyEventInputSchema.extend({ id: z.string().uuid() });
export const studyNoticeSchema = z
  .object({
    id: z.string().uuid(),
    eventId: z.string().uuid().nullable(),
    kind: kindSchema,
    title: z.string().min(1).max(220),
    date: civilDateSchema,
    timeZone: timeZoneSchema,
    createdAt: z.string().datetime(),
    readAt: z.string().datetime().nullable(),
  })
  .strict();
export type StudyEvent = z.infer<typeof studyEventSchema>;
export type StudyReminderKind = z.infer<typeof kindSchema>;
export type StudyNotice = z.infer<typeof studyNoticeSchema>;
export type StudyReminderView = {
  timeZone: string;
  revision: number;
  enabled: StudyReminderKind[];
  events: StudyEvent[];
  notices: StudyNotice[];
};
