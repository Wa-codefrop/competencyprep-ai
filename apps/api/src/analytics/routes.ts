import { Router } from 'express';
import type { Identity } from '../domain.js';
import type { performanceService } from './service.js';

export function performanceRoutes(service: ReturnType<typeof performanceService>) {
  const router = Router();
  router.get('/personal-performance', async (req, res) =>
    res.json({
      data: await service((res.locals.identity as Identity).uid, req.query),
      requestId: res.locals.requestId,
    }),
  );
  return router;
}
