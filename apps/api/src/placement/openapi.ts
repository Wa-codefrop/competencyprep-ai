import { z } from 'zod';
import { placementAnswersSchema, placementSettingsSchema } from '@competencyprep/contracts';
import { consentSchema } from '../ai/jobs.js';

const resource = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'string', format: 'uuid' },
};
const key = {
  name: 'Idempotency-Key',
  in: 'header',
  required: true,
  schema: { type: 'string', format: 'uuid' },
};
const cursor = {
  name: 'cursor',
  in: 'query',
  required: false,
  schema: { type: 'string', format: 'uuid' },
};
const responses = Object.fromEntries(
  [400, 401, 403, 404, 409, 422, 423, 429, 502, 503].map((status) => [
    status,
    { description: 'Sanitized error envelope' },
  ]),
);
const spec = (summary: string, parameters: unknown[], schema?: z.ZodType, success = 200) => ({
  summary,
  parameters,
  ...(schema
    ? {
        requestBody: {
          required: true,
          content: { 'application/json': { schema: z.toJSONSchema(schema) } },
        },
      }
    : {}),
  responses: {
    [success]: { description: 'Own interview session or bounded list envelope' },
    ...responses,
  },
});
export const placementOpenapiPaths = {
  '/placement-sessions': {
    get: spec('List up to 20 private interview summaries', [cursor]),
    post: spec(
      'Create a private text interview from the versioned question bank',
      [key],
      placementSettingsSchema,
      201,
    ),
  },
  '/placement-sessions/{id}': {
    get: spec('Read an owned interview session', [resource]),
    patch: spec('Save a version-fenced draft response set', [resource], placementAnswersSchema),
  },
  '/placement-sessions/{id}/submit': {
    post: spec(
      'Submit all issued responses for optional feedback',
      [resource],
      placementAnswersSchema,
    ),
  },
  '/placement-sessions/{id}/feedback': {
    post: spec(
      'Request consented provider feedback on submitted responses',
      [resource],
      consentSchema,
    ),
  },
};
