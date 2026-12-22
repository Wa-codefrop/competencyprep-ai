import type { AiJobs } from './ai/jobs.js';
import { libraryRoutes } from './library/routes.js';
import type { libraryService } from './library/service.js';
import { studyReminderRoutes } from './reminders/routes.js';
import type { studyReminderRepository } from './reminders/repository.js';
import { performanceRoutes } from './analytics/routes.js';
import type { performanceService } from './analytics/service.js';
import { placementRoutes } from './placement/routes.js';
import type { placementService } from './placement/service.js';
import {
  assessmentRemediationRoutes,
  type assessmentRemediationService,
} from './assessments/remediation.js';
import {
  practiceEvaluationRoutes,
  type practiceEvaluationService,
} from './assessments/practice-evaluation.js';
import {
  assessmentContentRoutes,
  type assessmentContentService,
} from './assessments/content-service.js';
import {
  checkpointEvaluationRoutes,
  type checkpointEvaluationService,
} from './assessments/checkpoint-evaluation.js';
import { promptExamRoutes, type promptExamService } from './assessments/prompt-exam.js';
import type { AiAccess } from './ai/access.js';
import { randomUUID } from 'node:crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import pino, { type Logger } from 'pino';
import { ZodError } from 'zod';
import { profilePatchSchema } from '@competencyprep/contracts';
import {
  ApiError,
  type Identity,
  type IdentityProvider,
  type ProfileRepository,
} from './domain.js';
import type { AppConfig } from './config.js';
import { openapi } from './openapi.js';
import { aiIntegrationRoutes } from './ai/routes.js';
import type { AiIntegrationService } from './ai/types.js';
import { activeExamFramework } from './exams/framework.js';
import { learningRoutes } from './learning/routes.js';
import type { PreferencesRepository } from './learning/preferences.js';
import type { CurriculumCatalogue } from './learning/catalogue.js';
import type { RoadmapService } from './roadmaps/service.js';
import { roadmapRoutes } from './roadmaps/routes.js';
import { memoryRoutes } from './memory/routes.js';
import type { MemoryService } from './memory/service.js';
import { revisionGenerationRoutes } from './revision/generation-routes.js';
import type { revisionGenerationService } from './revision/generation-service.js';
import { revisionRoutes } from './revision/routes.js';
import type { revisionService } from './revision/service.js';
import { mistakeRoutes } from './revision/mistake-routes.js';
import type { mistakeService } from './revision/mistake-service.js';

import { mentorRoutes } from './mentor/routes.js';
import type { MentorService } from './mentor/service.js';
import { assessmentBankRoutes } from './assessments/bank-routes.js';
import type { AssessmentBankService } from './assessments/bank-service.js';
import { assessmentAttemptRoutes } from './assessments/attempt-routes.js';
import type { AssessmentAttemptService } from './assessments/attempt-service.js';
import { checkpointRoutes } from './assessments/checkpoint-routes.js';
import type { CheckpointService } from './assessments/checkpoint-service.js';
import { checkpointSessionRoutes } from './assessments/checkpoint-session-routes.js';
import type { CheckpointSessionService } from './assessments/checkpoint-session-service.js';

type Dependencies = {
  config: AppConfig;
  identities: IdentityProvider;
  profiles: ProfileRepository;
  logger?: Logger;
  aiIntegrations?: AiIntegrationService;
  preferences?: PreferencesRepository;
  catalogue?: CurriculumCatalogue;
  roadmaps?: RoadmapService;
  memory?: MemoryService;
  revisionGenerations?: ReturnType<typeof revisionGenerationService>;
  libraryJobs?: AiJobs | undefined;
  library?: ReturnType<typeof libraryService> | undefined;
  studyReminders?: ReturnType<typeof studyReminderRepository>;
  performance?: ReturnType<typeof performanceService>;
  placement?: ReturnType<typeof placementService>;
  revision?: ReturnType<typeof revisionService>;
  mistakes?: ReturnType<typeof mistakeService>;
  mentor?: MentorService;
  assessmentBanks?: AssessmentBankService;
  assessmentAttempts?: AssessmentAttemptService;
  checkpoints?: CheckpointService;
  checkpointSessions?: CheckpointSessionService;
  checkpointEvaluations?: ReturnType<typeof checkpointEvaluationService>;
  promptExams?: ReturnType<typeof promptExamService>;
  aiAccess?: AiAccess;
  assessmentContent?: ReturnType<typeof assessmentContentService>;
  practiceEvaluations?: ReturnType<typeof practiceEvaluationService>;
  assessmentRemediation?: ReturnType<typeof assessmentRemediationService>;
};
export function createApp({
  config,
  identities,
  profiles,
  aiIntegrations,
  preferences,
  catalogue,
  roadmaps,
  memory,
  revision,
  placement,
  libraryJobs,
  library,
  studyReminders,
  performance,
  revisionGenerations,
  mistakes,
  mentor,
  assessmentBanks,
  assessmentAttempts,
  checkpoints,
  checkpointSessions,
  checkpointEvaluations,
  promptExams,
  aiAccess,
  assessmentContent,
  practiceEvaluations,
  assessmentRemediation,
  logger = pino({ level: 'info' }),
}: Dependencies) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use((_req, res, next) => {
    res.locals.requestId = randomUUID();
    res.setHeader('X-Request-Id', res.locals.requestId as string);
    res.setHeader('Cache-Control', 'no-store');
    const start = Date.now();
    res.on('finish', () =>
      logger.info({
        event: 'http_request',
        requestId: res.locals.requestId,
        status: res.statusCode,
        durationMs: Date.now() - start,
      }),
    );
    next();
  });
  app.use(
    cors({
      origin(origin, callback) {
        callback(
          origin && origin !== config.WEB_ORIGIN
            ? new ApiError(403, 'ORIGIN_DENIED', 'Origin not permitted.')
            : null,
          true,
        );
      },
    }),
  );
  app.use(express.json({ limit: '64kb', strict: true }));
  const send = (res: Response, data: unknown) =>
    res.json({ data, requestId: res.locals.requestId });
  app.get('/api/v1/health', (_req, res) =>
    send(res, { status: 'ok', service: 'competencyprep-api' }),
  );
  app.get('/api/v1/openapi.json', (_req, res) => res.json(openapi));
  const protectedApi = express.Router();
  protectedApi.use(async (req, res, next) => {
    const header = req.headers.authorization;
    if (!header || !/^Bearer [^\s]{1,9000}$/.test(header)) {
      return next(new ApiError(401, 'UNAUTHENTICATED', 'Please sign in to continue.'));
    }
    let identity: Identity;
    try {
      identity = await identities.verify(header.slice(7));
    } catch {
      return next(new ApiError(401, 'UNAUTHENTICATED', 'Please sign in again.'));
    }
    res.locals.identity = identity;
    try {
      if (!(await profiles.consume(identity.uid, config.API_RATE_LIMIT_PER_MINUTE))) {
        res.setHeader('Retry-After', '60');
        return next(new ApiError(429, 'RATE_LIMITED', 'Too many requests. Try again shortly.'));
      }
      next();
    } catch (error) {
      next(error);
    }
  });
  protectedApi.get('/me', async (_req, res) =>
    send(res, await profiles.get(res.locals.identity as Identity)),
  );
  protectedApi.get('/exam-frameworks/active', (_req, res) => send(res, activeExamFramework));
  protectedApi.patch('/me', async (req, res) => {
    const patch = profilePatchSchema.parse(req.body);
    send(res, await profiles.update(res.locals.identity as Identity, patch));
  });
  protectedApi.get('/auth/verified', (_req, res) => {
    if (!(res.locals.identity as Identity).emailVerified)
      throw new ApiError(403, 'EMAIL_UNVERIFIED', 'Verify your email to continue.');
    send(res, { verified: true });
  });
  protectedApi.post('/auth/revoke-sessions', async (req, res) => {
    if (req.body && Object.keys(req.body as object).length)
      throw new ApiError(400, 'INVALID_INPUT', 'This action accepts no fields.');
    const identity = res.locals.identity as Identity;
    if (Date.now() / 1000 - identity.authTime > 300)
      throw new ApiError(403, 'RECENT_AUTH_REQUIRED', 'Sign in again before changing sessions.');
    await identities.revoke(identity.uid);
    await profiles.audit(identity.uid, 'auth.revoke_sessions', res.locals.requestId as string);
    send(res, { revoked: true });
  });
  protectedApi.get('/admin/health', (_req, res) => {
    const identity = res.locals.identity as Identity;
    if (!identity.emailVerified || !identity.capabilities.includes('operations:read')) {
      throw new ApiError(403, 'FORBIDDEN', 'This action is not permitted.');
    }
    send(res, { status: 'ok' });
  });
  if (aiAccess)
    protectedApi.use(async (req, res, next) => {
      if (
        req.path.startsWith('/mentor') ||
        req.path === '/me/ai-integration/test' ||
        (req.method === 'POST' && req.path.startsWith('/roadmaps') && req.body?.aiConsent === true)
      )
        await aiAccess.assertAllowed((res.locals.identity as Identity).uid);
      next();
    });
  if (assessmentRemediation) protectedApi.use(assessmentRemediationRoutes(assessmentRemediation));
  if (practiceEvaluations) protectedApi.use(practiceEvaluationRoutes(practiceEvaluations));
  if (assessmentContent) protectedApi.use(assessmentContentRoutes(assessmentContent));
  if (checkpointEvaluations) protectedApi.use(checkpointEvaluationRoutes(checkpointEvaluations));
  if (promptExams) protectedApi.use(promptExamRoutes(promptExams));
  if (aiIntegrations) protectedApi.use(aiIntegrationRoutes(aiIntegrations));
  if (preferences) protectedApi.use(learningRoutes(preferences, catalogue));
  if (roadmaps) protectedApi.use(roadmapRoutes(roadmaps));
  if (memory) protectedApi.use(memoryRoutes(memory));
  if (revisionGenerations) protectedApi.use(revisionGenerationRoutes(revisionGenerations));
  if (revision) protectedApi.use(revisionRoutes(revision));
  if (placement) protectedApi.use(placementRoutes(placement));
  if (library) protectedApi.use(libraryRoutes(library, libraryJobs));
  if (studyReminders) protectedApi.use(studyReminderRoutes(studyReminders));
  if (performance) protectedApi.use(performanceRoutes(performance));
  if (mistakes) protectedApi.use(mistakeRoutes(mistakes));
  if (mentor) protectedApi.use(mentorRoutes(mentor));
  if (assessmentBanks) protectedApi.use(assessmentBankRoutes(assessmentBanks));
  if (assessmentAttempts) protectedApi.use(assessmentAttemptRoutes(assessmentAttempts));
  if (checkpoints) protectedApi.use(checkpointRoutes(checkpoints));
  if (checkpointSessions) protectedApi.use(checkpointSessionRoutes(checkpointSessions));
  app.use('/api/v1', protectedApi);
  app.use((_req, _res, next) => next(new ApiError(404, 'NOT_FOUND', 'Resource not found.')));
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    let status = 500,
      code = 'INTERNAL_ERROR',
      message = 'The request could not be completed.';
    if (error instanceof ApiError) ({ status, code, message } = error);
    else if (error instanceof ZodError || error instanceof SyntaxError) {
      status = 400;
      code = 'INVALID_INPUT';
      message = 'Check the submitted fields.';
    } else if (
      typeof error === 'object' &&
      error &&
      'type' in error &&
      error.type === 'entity.too.large'
    ) {
      status = 413;
      code = 'BODY_TOO_LARGE';
      message = 'The request is too large.';
    }
    if (status === 500)
      logger.error({ event: 'request_failed', requestId: res.locals.requestId, code });
    res.status(status).json({ error: { code, message }, requestId: res.locals.requestId });
  });
  return app;
}
