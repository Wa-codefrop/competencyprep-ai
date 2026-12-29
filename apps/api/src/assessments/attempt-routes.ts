import { practiceCatalogue } from './practice/catalogue.js';
import { Router } from 'express';
import type { Identity } from '../domain.js';
import type { AssessmentAttemptService } from './attempt-service.js';
export function assessmentAttemptRoutes(service: AssessmentAttemptService) {
  const router = Router();
  router.get('/practice-sets', (_req, res) =>
    res.json({ data: practiceCatalogue, requestId: res.locals.requestId }),
  );
  router.post('/practice-sets/plan', async (req, res) => {
    const plan = await service.plan(
      res.locals.identity as Identity,
      req.body,
      req.header('Idempotency-Key'),
    );
    res.json({ data: plan, requestId: res.locals.requestId });
  });
  router.post('/practice-sets', async (req, res) => {
    const result = await service.fresh(
      res.locals.identity as Identity,
      req.body,
      req.header('Idempotency-Key'),
    );
    res
      .status(result.created ? 201 : 200)
      .json({ data: result.attempt, requestId: res.locals.requestId });
  });
  router.post('/assessment-attempts', async (req, res) => {
    const result = await service.create(
      res.locals.identity as Identity,
      req.body,
      req.header('Idempotency-Key'),
    );
    res
      .status(result.created ? 201 : 200)
      .json({ data: result.attempt, requestId: res.locals.requestId });
  });
  router.get('/assessment-attempts', async (req, res) =>
    res.json({
      data: await service.list((res.locals.identity as Identity).uid, req.query),
      requestId: res.locals.requestId,
    }),
  );
  router.get('/assessment-attempts/:id', async (req, res) =>
    res.json({
      data: await service.get((res.locals.identity as Identity).uid, req.params.id),
      requestId: res.locals.requestId,
    }),
  );
  router.get('/assessment-attempts/:id/comparison', async (req, res) =>
    res.json({
      data: await service.compare((res.locals.identity as Identity).uid, req.params.id),
      requestId: res.locals.requestId,
    }),
  );
  router.put('/assessment-attempts/:id/responses', async (req, res) =>
    res.json({
      data: await service.change(
        (res.locals.identity as Identity).uid,
        req.params.id,
        'save',
        req.body,
        req.header('Idempotency-Key'),
      ),
      requestId: res.locals.requestId,
    }),
  );
  router.post('/assessment-attempts/:id/submit', async (req, res) =>
    res.json({
      data: await service.change(
        (res.locals.identity as Identity).uid,
        req.params.id,
        'submit',
        req.body,
        req.header('Idempotency-Key'),
      ),
      requestId: res.locals.requestId,
    }),
  );
  return router;
}
