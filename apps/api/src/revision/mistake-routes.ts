import { Router } from 'express';
import type { Identity } from '../domain.js';
import type { mistakeService } from './mistake-service.js';
export function mistakeRoutes(service: ReturnType<typeof mistakeService>) {
  const r = Router();
  const uid = (res: { locals: Record<string, unknown> }) => (res.locals.identity as Identity).uid;
  r.post('/mistake-imports', async (req, res) =>
    res.json({
      data: await service.import(uid(res), req.header('Idempotency-Key'), req.body),
      requestId: res.locals.requestId,
    }),
  );
  r.get('/mistakes', async (req, res) =>
    res.json({ data: await service.list(uid(res), req.query), requestId: res.locals.requestId }),
  );
  r.get('/mistakes/:id', async (req, res) =>
    res.json({ data: await service.get(uid(res), req.params.id), requestId: res.locals.requestId }),
  );
  r.patch('/mistakes/:id', async (req, res) =>
    res.json({
      data: await service.annotate(
        uid(res),
        req.params.id,
        req.header('Idempotency-Key'),
        req.body,
      ),
      requestId: res.locals.requestId,
    }),
  );
  r.get('/mistake-priorities', async (_req, res) =>
    res.json({ data: await service.priorities(uid(res)), requestId: res.locals.requestId }),
  );
  r.get('/mistake-practice/active', async (_req, res) =>
    res.json({ data: await service.active(uid(res)), requestId: res.locals.requestId }),
  );
  r.get('/mistake-practice/history', async (req, res) =>
    res.json({ data: await service.history(uid(res), req.query), requestId: res.locals.requestId }),
  );
  r.post('/mistake-practice', async (req, res) =>
    res.status(201).json({
      data: await service.start(uid(res), req.header('Idempotency-Key'), req.body),
      requestId: res.locals.requestId,
    }),
  );
  r.get('/mistake-practice/:id', async (req, res) =>
    res.json({
      data: await service.practice(uid(res), req.params.id),
      requestId: res.locals.requestId,
    }),
  );
  r.post('/mistake-practice/:id/submit', async (req, res) =>
    res.json({
      data: await service.submit(uid(res), req.params.id, req.header('Idempotency-Key'), req.body),
      requestId: res.locals.requestId,
    }),
  );
  r.post('/mistake-practice/:id/cancel', async (req, res) =>
    res.json({
      data: await service.cancel(uid(res), req.params.id, req.header('Idempotency-Key'), req.body),
      requestId: res.locals.requestId,
    }),
  );
  return r;
}
