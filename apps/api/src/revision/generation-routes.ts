import { Router } from 'express';
import type { Identity } from '../domain.js';
import type { revisionGenerationService } from './generation-service.js';
export function revisionGenerationRoutes(service: ReturnType<typeof revisionGenerationService>) {
  const r = Router();
  r.get('/revision-generations', async (req, res) =>
    res.json({
      data: await service.list((res.locals.identity as Identity).uid, req.query),
      requestId: res.locals.requestId,
    }),
  );
  r.post('/revision-generations', async (req, res) =>
    res.json({
      data: await service.generate(
        res.locals.identity as Identity,
        req.header('Idempotency-Key'),
        req.body,
      ),
      requestId: res.locals.requestId,
    }),
  );
  r.get('/revision-generations/:id', async (req, res) =>
    res.json({
      data: await service.get((res.locals.identity as Identity).uid, req.params.id),
      requestId: res.locals.requestId,
    }),
  );
  r.post('/revision-generations/:id/apply', async (req, res) =>
    res.json({
      data: await service.apply(
        (res.locals.identity as Identity).uid,
        req.params.id,
        req.header('Idempotency-Key'),
        req.body,
      ),
      requestId: res.locals.requestId,
    }),
  );
  return r;
}
