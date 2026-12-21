import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  revisionGenerationApplySchema,
  revisionGenerationInputSchema,
} from '../../packages/contracts/src/revision-generation.js';
import { studyMaterialSchema } from '../../packages/contracts/src/revision.js';
describe('revision generation contracts', () => {
  it('requires one summary or one to five flashcards with explicit consent', () => {
    const input = {
      sourceId: randomUUID(),
      expectedRevision: 0,
      format: 'flashcards',
      count: 5,
      aiConsent: true,
    };
    expect(revisionGenerationInputSchema.safeParse(input).success).toBe(true);
    expect(
      revisionGenerationInputSchema.safeParse({ ...input, format: 'summary', count: 1 }).success,
    ).toBe(true);
    for (const change of [
      { format: 'summary' },
      { aiConsent: false },
      { count: 6 },
      { sourceId: '../other' },
      { expectedRevision: -1 },
      { owner: 'foreign' },
    ])
      expect(revisionGenerationInputSchema.safeParse({ ...input, ...change }).success).toBe(false);
  });
  it('rejects repeated, empty, fractional or out-of-bounds selections and stale proposal versions', () => {
    expect(
      revisionGenerationApplySchema.safeParse({ expectedRevision: 0, selected: [0, 4] }).success,
    ).toBe(true);
    for (const selected of [[], [0, 0], [-1], [5], [0.5]])
      expect(
        revisionGenerationApplySchema.safeParse({ expectedRevision: 0, selected }).success,
      ).toBe(false);
    expect(
      revisionGenerationApplySchema.safeParse({ expectedRevision: 1, selected: [0] }).success,
    ).toBe(false);
  });
  it('requires provenance for AI material and excludes it from manual material', () => {
    const material = {
        id: randomUUID(),
        kind: 'note',
        title: 'Summary',
        body: 'Body',
        subject: '',
        folder: '',
        bookmarked: false,
        revision: 0,
        origin: 'student-authored',
        createdAt: '2028-01-01T00:00:00Z',
        updatedAt: '2028-01-01T00:00:00Z',
        schedule: null,
      },
      generation = {
        generationId: randomUUID(),
        sourceId: randomUUID(),
        sourceRevision: 0,
        providerId: 'synthetic',
        model: 'm'.repeat(160),
        promptVersion: 'revision-generation-v1',
      };
    expect(studyMaterialSchema.safeParse(material).success).toBe(true);
    expect(
      studyMaterialSchema.safeParse({ ...material, origin: 'ai-assisted', generation }).success,
    ).toBe(true);
    expect(studyMaterialSchema.safeParse({ ...material, origin: 'ai-assisted' }).success).toBe(
      false,
    );
    expect(studyMaterialSchema.safeParse({ ...material, generation }).success).toBe(false);
  });
});
