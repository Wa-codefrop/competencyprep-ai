import { libraryPaths } from './library/routes.js';
import { placementOpenapiPaths } from './placement/openapi.js';
import { evaluationOpenapiPaths } from './assessments/evaluation-openapi.js';
import { revisionOpenapiPaths } from './revision/openapi.js';
import { aiOpenapiPaths } from './ai/openapi.js';
import { learningOpenapiPaths } from './learning/openapi.js';
import { roadmapOpenapiPaths, roadmapOpenapiSchemas } from './roadmaps/openapi.js';
import { mentorOpenapiPaths } from './mentor/openapi.js';
import { memoryOpenapiPaths } from './memory/openapi.js';
import { assessmentBankOpenapiPaths } from './assessments/bank-openapi.js';
import { attemptOpenapiPaths } from './assessments/attempt-openapi.js';
import { checkpointOpenapiPaths } from './assessments/checkpoint-openapi.js';
import { checkpointSessionOpenapiPaths } from './assessments/checkpoint-session-openapi.js';
const error = {
  description: 'Sanitized error envelope with error.code, error.message and requestId.',
};
const profile = {
  type: 'object',
  additionalProperties: false,
  required: ['uid', 'email', 'emailVerified', 'displayName', 'createdAt', 'updatedAt'],
  properties: {
    uid: { type: 'string' },
    email: { type: ['string', 'null'] },
    emailVerified: { type: 'boolean' },
    displayName: { type: 'string', minLength: 1, maxLength: 120 },
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
  },
};
const protectedResponses = { '401': error, '403': error, '429': error, '500': error };
export const openapi = {
  openapi: '3.1.0',
  info: { title: 'CompetencyPrep AI API', version: '0.1.0' },
  servers: [{ url: '/api/v1' }],
  components: {
    securitySchemes: {
      firebaseIdToken: { type: 'http', scheme: 'bearer', bearerFormat: 'Firebase ID token' },
    },
    schemas: { Profile: profile, ...roadmapOpenapiSchemas },
  },
  security: [{ firebaseIdToken: [] }],
  paths: {
    '/exam-frameworks/active': {
      get: {
        summary:
          'Active source-reviewed NSCT 2027 pattern reference; not an exam attempt or question bank',
        responses: {
          '200': {
            description:
              'Validated framework-v1 reference envelope with provenance and programme-specific course lists.',
          },
          ...protectedResponses,
        },
      },
    },
    ...aiOpenapiPaths,
    ...learningOpenapiPaths,
    ...roadmapOpenapiPaths,
    ...memoryOpenapiPaths,
    ...mentorOpenapiPaths,
    ...assessmentBankOpenapiPaths,
    ...attemptOpenapiPaths,
    ...checkpointOpenapiPaths,
    ...checkpointSessionOpenapiPaths,
    ...evaluationOpenapiPaths,
    ...revisionOpenapiPaths,
    ...libraryPaths,
    ...placementOpenapiPaths,
    '/personal-performance': {
      get: {
        summary:
          'Owner analytics of recorded study, graded assessments, revision and roadmap adherence',
        parameters: [
          { name: 'mapId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'roadmapId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          {
            name: 'days',
            in: 'query',
            schema: { type: 'string', enum: ['7', '30', '90'], default: '30' },
          },
        ],
        responses: {
          '200': {
            description:
              'Personal metrics and bounded submission history without private response text',
          },
          '400': { description: 'Invalid query' },
          '401': { description: 'Authentication required' },
          '404': { description: 'Selected owner resource unavailable' },
          '503': { description: 'Recorded history unavailable' },
        },
      },
    },
    '/health': {
      get: {
        security: [],
        summary: 'API process liveness',
        responses: {
          '200': { description: 'Process is running; does not assert provider readiness.' },
        },
      },
    },
    '/me': {
      get: {
        summary: 'Own profile only; uid derives from verified token',
        responses: {
          '200': {
            description: 'Profile envelope',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: { data: profile, requestId: { type: 'string' } },
                },
              },
            },
          },
          ...protectedResponses,
        },
      },
      patch: {
        summary: 'Update own display name; protected fields rejected',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                additionalProperties: false,
                required: ['displayName'],
                properties: { displayName: { type: 'string', minLength: 1, maxLength: 120 } },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Updated own profile envelope' },
          '400': error,
          '413': error,
          ...protectedResponses,
        },
      },
    },
    '/auth/verified': {
      get: {
        summary: 'Server-verified email gate',
        responses: {
          '200': { description: 'Verified email claim accepted' },
          ...protectedResponses,
        },
      },
    },
    '/auth/revoke-sessions': {
      post: {
        summary: 'Revoke own refresh tokens; recent authentication within five minutes required',
        responses: {
          '200': { description: 'Revocation requested and audited; current client must sign out' },
          '400': error,
          ...protectedResponses,
        },
      },
    },
    '/admin/health': {
      get: {
        summary:
          'Requires verified email and signed operations:read capability; no student-record access',
        responses: { '200': { description: 'Capability accepted' }, ...protectedResponses },
      },
    },
  },
};
