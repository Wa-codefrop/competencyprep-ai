import { z } from 'zod';

export const placementRoles = [
  'Frontend Developer',
  'Backend Developer',
  'Full-Stack Developer',
  'Software Engineer',
  'Cloud Engineer',
  'DevOps Engineer',
  'Data Analyst',
  'AI/ML Engineer',
  'Quality Assurance Engineer',
  'Cybersecurity Engineer',
] as const;
export const placementExperience = ['Student / entry level', '1–3 years', '4+ years'] as const;
export const placementStacks = [
  'Any stack',
  'Web',
  'Backend APIs',
  'Data',
  'Cloud and infrastructure',
] as const;
export const placementLanguages = [
  'Any language',
  'JavaScript',
  'TypeScript',
  'Python',
  'Java',
  'C++',
  'SQL',
] as const;
export const placementDifficulty = ['Foundation', 'Intermediate', 'Advanced'] as const;
export const placementCategories = [
  'HR',
  'Behavioral',
  'Technical',
  'Programming',
  'Data structures and algorithms',
  'SQL',
  'Object-oriented programming',
  'System design',
  'Cloud computing',
  'Software engineering',
  'Debugging',
] as const;
export const placementSettingsSchema = z
  .object({
    role: z.enum(placementRoles),
    experience: z.enum(placementExperience),
    stack: z.enum(placementStacks),
    language: z.enum(placementLanguages),
    difficulty: z.enum(placementDifficulty),
    category: z.enum(['Mixed', ...placementCategories]),
  })
  .strict();
export type PlacementSettings = z.infer<typeof placementSettingsSchema>;

const id = z.string().uuid();
const questionId = z.string().regex(/^[a-z0-9-]{1,64}$/);
export const placementQuestionSchema = z
  .object({
    id: questionId,
    category: z.enum(placementCategories),
    prompt: z.string().min(10).max(1200),
  })
  .strict();
export const placementAnswersSchema = z
  .object({
    expectedRevision: z.number().int().min(0).max(100),
    answers: z
      .array(z.object({ questionId, text: z.string().trim().min(1).max(4000) }).strict())
      .max(3)
      .refine((rows) => new Set(rows.map((row) => row.questionId)).size === rows.length),
  })
  .strict();
export const placementFeedbackDimensions = [
  'Technical correctness',
  'Communication',
  'Reasoning',
  'Clarity',
  'Completeness',
  'Confidence cues',
] as const;
export const placementFeedbackContentSchema = z
  .object({
    observations: z
      .array(
        z
          .object({
            dimension: z.enum(placementFeedbackDimensions),
            comment: z.string().trim().min(1).max(800),
          })
          .strict(),
      )
      .length(placementFeedbackDimensions.length)
      .refine(
        (rows) =>
          new Set(rows.map((row) => row.dimension)).size === placementFeedbackDimensions.length,
      ),
    improvements: z.array(z.string().trim().min(1).max(500)).min(1).max(5),
  })
  .strict();
export const placementFeedbackSchema = placementFeedbackContentSchema
  .extend({
    providerId: z.string().min(1).max(100),
    model: z.string().min(1).max(160),
    promptVersion: z.literal('placement-feedback-v1'),
    evaluatedAt: z.string().datetime(),
  })
  .strict();
export const placementSessionSchema = z
  .object({
    id,
    settings: placementSettingsSchema,
    bankVersion: z.literal('placement-v1'),
    questions: z.array(placementQuestionSchema).min(1).max(3),
    answers: placementAnswersSchema.shape.answers,
    status: z.enum(['draft', 'submitted']),
    revision: z.number().int().min(0).max(100),
    createdAt: z.string().datetime(),
    submittedAt: z.string().datetime().nullable(),
    feedback: placementFeedbackSchema.nullable(),
  })
  .strict()
  .refine((value) => {
    const submitted = value.status === 'submitted';
    return (
      (value.submittedAt !== null) === submitted &&
      (!value.feedback || submitted) &&
      new Set(value.questions.map((q) => q.id)).size === value.questions.length &&
      (!value.answers ||
        value.answers.every((answer) => value.questions.some((q) => q.id === answer.questionId))) &&
      (!submitted || value.answers?.length === value.questions.length)
    );
  });
export type PlacementSession = z.infer<typeof placementSessionSchema>;
