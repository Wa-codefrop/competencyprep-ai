import { Router } from 'express';
import type { Identity } from '../domain.js';
import type { revisionService } from './service.js';
export function revisionRoutes(service: ReturnType<typeof revisionService>) {
  const r = Router();
  r.use((req, res, next) => {
    res.locals.revisionOwner = (res.locals.identity as Identity).uid;
    next();
  });
  r.post('/revision-feedback', async (req, res) =>
    res.status(201).json({
      data: await service.saveFeedback(
        res.locals.revisionOwner,
        req.header('Idempotency-Key'),
        req.body,
      ),
      requestId: res.locals.requestId,
    }),
  );
  r.get('/study-materials', async (req, res) =>
    res.json({
      data: await service.list(res.locals.revisionOwner, req.query),
      requestId: res.locals.requestId,
    }),
  );
  r.post('/study-materials', async (req, res) =>
    res.status(201).json({
      data: await service.create(res.locals.revisionOwner, req.header('Idempotency-Key'), req.body),
      requestId: res.locals.requestId,
    }),
  );
  r.get('/study-materials/:id', async (req, res) =>
    res.json({
      data: await service.get(res.locals.revisionOwner, req.params.id),
      requestId: res.locals.requestId,
    }),
  );
  r.patch('/study-materials/:id', async (req, res) =>
    res.json({
      data: await service.update(
        res.locals.revisionOwner,
        req.params.id,
        req.header('Idempotency-Key'),
        req.body,
      ),
      requestId: res.locals.requestId,
    }),
  );
  r.delete('/study-materials/:id', async (req, res) =>
    res.json({
      data: await service.remove(
        res.locals.revisionOwner,
        req.params.id,
        req.header('Idempotency-Key'),
        req.body,
      ),
      requestId: res.locals.requestId,
    }),
  );
  r.get('/revision', async (_req, res) =>
    res.json({
      data: await service.queue(res.locals.revisionOwner),
      requestId: res.locals.requestId,
    }),
  );
  r.post('/revision/:id/review', async (req, res) =>
    res.json({
      data: await service.review(
        res.locals.revisionOwner,
        req.params.id,
        req.header('Idempotency-Key'),
        req.body,
      ),
      requestId: res.locals.requestId,
    }),
  );
  r.get('/revision-history', async (req, res) =>
    res.json({
      data: await service.history(res.locals.revisionOwner, req.query),
      requestId: res.locals.requestId,
    }),
  );
  r.get('/me/revision-settings', async (_req, res) =>
    res.json({
      data: await service.settings(res.locals.revisionOwner),
      requestId: res.locals.requestId,
    }),
  );
  r.put('/me/revision-settings', async (req, res) =>
    res.json({
      data: await service.updateSettings(
        res.locals.revisionOwner,
        req.header('Idempotency-Key'),
        req.body,
      ),
      requestId: res.locals.requestId,
    }),
  );
  r.post('/revision-reminders', async (req, res) =>
    res.json({
      data: await service.materializeReminder(res.locals.revisionOwner, req.body),
      requestId: res.locals.requestId,
    }),
  );
  r.get('/notifications', async (_req, res) =>
    res.json({
      data: await service.notifications(res.locals.revisionOwner),
      requestId: res.locals.requestId,
    }),
  );
  r.patch('/notifications/:id', async (req, res) =>
    res.json({
      data: await service.markRead(res.locals.revisionOwner, req.params.id, req.body),
      requestId: res.locals.requestId,
    }),
  );
  return r;
}
