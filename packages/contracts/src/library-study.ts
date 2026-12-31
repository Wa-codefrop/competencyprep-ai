import { maxTextBytes } from './library.js';
import { z } from 'zod';

export const documentStudyPurposes = [
  'Summary',
  'Question',
  'Quiz',
  'Flashcards',
  'Definitions',
  'Study notes',
  'Key concepts',
  'Syllabus analysis',
  'Study plan',
  'Topic comparison',
] as const;
export const studyDocumentSchema = z
  .object({
    purpose: z.enum(documentStudyPurposes),
    expectedRevision: z.number().int().nonnegative(),
    firstLine: z.number().int().positive().max(maxTextBytes),
    lastLine: z.number().int().positive().max(maxTextBytes),
    question: z.string().trim().max(600),
    aiConsent: z.literal(true),
    recognitionConsent: z.literal(true).optional(),
    previewDigest: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
  })
  .strict()
  .superRefine((s, ctx) => {
    if (s.lastLine < s.firstLine || s.lastLine - s.firstLine >= 60)
      ctx.addIssue({ code: 'custom', message: 'Select one to sixty consecutive lines.' });
    if ((s.purpose === 'Question' || s.purpose === 'Topic comparison') && !s.question)
      ctx.addIssue({ code: 'custom', message: 'Include a question or the topics to compare.' });
  });
export const studyItemSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    explanation: z.string().trim().min(1).max(1200),
    line: z.number().int().positive().max(maxTextBytes),
    quote: z.string().trim().min(4).max(240),
  })
  .strict();
export const studyReplySchema = z.object({ items: z.array(studyItemSchema).max(8) }).strict();
export type DocumentStudyResult = {
  items: (z.infer<typeof studyItemSchema> & { source?: string })[];
  providerId: string;
  model: string;
  sourceName: string;
  purpose: (typeof documentStudyPurposes)[number];
};
