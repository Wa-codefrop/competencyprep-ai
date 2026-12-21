import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  placementAnswersSchema,
  placementFeedbackContentSchema,
  placementFeedbackDimensions,
  placementSessionSchema,
} from '../../packages/contracts/src/placement.js';

const settings = {
  role: 'Backend Developer',
  experience: 'Student / entry level',
  stack: 'Backend APIs',
  language: 'TypeScript',
  difficulty: 'Intermediate',
  category: 'Technical',
};
const valid = {
  id: randomUUID(),
  settings,
  bankVersion: 'placement-v1',
  questions: [
    {
      id: 'technical-contract',
      category: 'Technical',
      prompt: 'Describe a backward-compatible field migration.',
    },
  ],
  answers: [],
  status: 'draft',
  revision: 0,
  createdAt: '2028-04-28T10:00:00Z',
  submittedAt: null,
  feedback: null,
};
const comment = 'Describe one backward compatibility test.';
const observations = placementFeedbackDimensions.map((dimension) => ({ dimension, comment }));

describe('placement contracts', () => {
  it('requires unique issued response identifiers and excludes client-controlled score fields', () => {
    const answer = { questionId: 'technical-contract', text: 'Keep old clients working.' };
    expect(
      placementAnswersSchema.safeParse({ expectedRevision: 1, answers: [answer] }).success,
    ).toBe(true);
    expect(
      placementAnswersSchema.safeParse({ expectedRevision: 1, answers: [answer, answer] }).success,
    ).toBe(false);
    expect(
      placementAnswersSchema.safeParse({
        expectedRevision: 1,
        answers: [{ ...answer, score: 100 }],
      }).success,
    ).toBe(false);
  });
  it('requires one observation for each feedback dimension and excludes unsupported scores or predictions', () => {
    const output = { observations, improvements: [comment] };
    expect(placementFeedbackContentSchema.safeParse(output).success).toBe(true);
    expect(
      placementFeedbackContentSchema.safeParse({
        ...output,
        observations: [...observations.slice(1), observations[1]],
      }).success,
    ).toBe(false);
    expect(
      placementFeedbackContentSchema.safeParse({ ...output, hiringProbability: 100 }).success,
    ).toBe(false);
  });
  it('rejects inconsistent saved interview lifecycle and foreign answers', () => {
    const answer = { questionId: 'technical-contract', text: 'Keep old clients working.' };
    const submitted = {
      ...valid,
      status: 'submitted',
      submittedAt: valid.createdAt,
      answers: [answer],
    };
    expect(placementSessionSchema.safeParse(valid).success).toBe(true);
    expect(placementSessionSchema.safeParse(submitted).success).toBe(true);
    for (const candidate of [
      { ...valid, submittedAt: valid.createdAt },
      { ...valid, questions: [...valid.questions, ...valid.questions] },
      { ...submitted, answers: [] },
      { ...submitted, answers: [{ ...answer, questionId: 'foreign' }] },
      {
        ...valid,
        feedback: {
          observations,
          improvements: [comment],
          evaluatedAt: valid.createdAt,
          providerId: 'fixture',
          model: 'fixture/model',
          promptVersion: 'placement-feedback-v1',
        },
      },
    ])
      expect(placementSessionSchema.safeParse(candidate).success).toBe(false);
  });
});
