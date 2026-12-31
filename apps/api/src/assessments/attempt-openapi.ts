import { z } from 'zod';
import {
  attemptCreateSchema,
  freshPlanSchema,
  freshSetSchema,
  attemptSaveSchema,
  attemptSubmitSchema,
  attemptViewSchema,
} from '@competencyprep/contracts';
const error = {
  description:
    'Sanitized error envelope. 409 requires reload after a stale revision/closed attempt; a late save finalizes the deadline before returning 409.',
};
const errors = {
  '400': error,
  '401': error,
  '403': error,
  '404': error,
  '409': error,
  '413': error,
  '422': error,
  '429': error,
  '503': error,
};
const key = {
  name: 'Idempotency-Key',
  in: 'header',
  required: true,
  schema: { type: 'string', format: 'uuid' },
};
const id = { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } };
const response = {
  description:
    'Owner attempt envelope with serverTime. result is null while active; review keys/explanations are released only after submission. Practice never grants mastery. Subjective marks remain pending.',
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: {
          data: z.toJSONSchema(attemptViewSchema),
          requestId: { type: 'string', format: 'uuid' },
        },
      },
    },
  },
};
const body = (schema: object) => ({ required: true, content: { 'application/json': { schema } } });
export const attemptOpenapiPaths = {
  '/practice-sets': {
    get: {
      summary: 'List available course and concept selections',
      responses: { '200': { description: 'NSCT practice catalogue' }, ...errors },
    },
    post: {
      summary: 'Start a new 50-question NSCT mock or 10-question practice set without a provider',
      parameters: [key],
      requestBody: body(z.toJSONSchema(freshSetSchema)),
      responses: { '201': response, '200': response, ...errors },
    },
  },
  '/practice-sets/plan': {
    post: {
      summary: 'Request optional AI priorities for the selected concepts with consent',
      parameters: [key],
      requestBody: body(z.toJSONSchema(freshPlanSchema)),
      responses: { '200': { description: 'Validated topic IDs and study guidance' }, ...errors },
    },
  },
  '/assessment-attempts': {
    post: {
      summary: 'Issue one owner-bound version-pinned practice attempt; verified email required',
      description:
        'UUID is the attempt ID within this owner. Rapid-fire issues one to ten objective questions at one minute per question, optionally pinned to a curriculum topic. Generic practice settings are bounded. NSCT Part A practice fixes 120 minutes/no negative marking and excludes Part B. A maximum of one active and 100 saved attempts per owner. Replay preserves the paper and deadline.',
      parameters: [key],
      requestBody: body(z.toJSONSchema(attemptCreateSchema)),
      responses: { '201': response, '200': response, ...errors },
    },
    get: {
      summary: 'Paginated own history summaries; no question material',
      parameters: [
        {
          name: 'limit',
          in: 'query',
          schema: { type: 'integer', minimum: 1, maximum: 20, default: 10 },
        },
        { name: 'cursor', in: 'query', schema: { type: 'string', maxLength: 1000 } },
      ],
      responses: {
        '200': {
          description:
            'Envelope data.items summaries and owner-bound data.nextCursor; document-ID order, timestamps included. Reading expired entries materializes their fixed-deadline submission.',
        },
        ...errors,
      },
    },
  },
  '/assessment-attempts/{id}': {
    get: {
      summary: 'Read own saved attempt; finalize expiry using last accepted answers',
      parameters: [id],
      responses: { '200': response, ...errors },
    },
  },
  '/assessment-attempts/{id}/responses': {
    put: {
      summary: 'Atomically patch own answers/flags with revision and UUID replay protection',
      parameters: [id, key],
      requestBody: body(z.toJSONSchema(attemptSaveSchema)),
      responses: { '200': response, ...errors },
    },
  },
  '/assessment-attempts/{id}/submit': {
    post: {
      summary: 'Submit once, optionally committing final answer/flag edits before the deadline',
      description:
        'At or after the deadline only previously accepted answers count. Concurrent manual/expiry finalization produces one immutable result. No background scheduler is enabled; expiry is enforced and materialized on valid server interactions.',
      parameters: [id, key],
      requestBody: body(z.toJSONSchema(attemptSubmitSchema)),
      responses: { '200': response, ...errors },
    },
  },
};
