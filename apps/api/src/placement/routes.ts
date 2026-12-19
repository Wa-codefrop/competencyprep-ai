import { Router, type Response } from 'express';
import type { Identity } from '../domain.js';
import type { placementService } from './service.js';

export function placementRoutes(service: ReturnType<typeof placementService>) {
  const router = Router(),
    identity = (res: Response) => res.locals.identity as Identity;
  const send = (res: Response, data: unknown) =>
    res.json({ data, requestId: res.locals.requestId });
  router.get('/placement-sessions', async (req, res) =>
    send(res, await service.list(identity(res).uid, req.query)),
  );
  router.post('/placement-sessions', async (req, res) =>
    send(
      res.status(201),
      await service.create(identity(res).uid, req.header('Idempotency-Key'), req.body),
    ),
  );
  router.get('/placement-sessions/:id', async (req, res) =>
    send(res, await service.get(identity(res).uid, req.params.id)),
  );
  router.patch('/placement-sessions/:id', async (req, res) =>
    send(res, await service.write(identity(res).uid, req.params.id, req.body, false)),
  );
  router.post('/placement-sessions/:id/submit', async (req, res) =>
    send(res, await service.write(identity(res).uid, req.params.id, req.body, true)),
  );
  router.post('/placement-sessions/:id/feedback', async (req, res) =>
    send(res, await service.evaluate(identity(res), req.params.id, req.body)),
  );
  return router;
}
