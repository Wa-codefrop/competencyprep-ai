import { Router, type Response } from 'express';
import { z } from 'zod';
import {
  studyEventInputSchema,
  studyCheckSchema,
  studyPreferencesSchema,
} from '@competencyprep/contracts';
import type { Identity } from '../domain.js';
import type { studyReminderRepository } from './repository.js';
const id = (input: unknown) => z.string().uuid().parse(input).toLowerCase();
export function studyReminderRoutes(repo: ReturnType<typeof studyReminderRepository>) {
  const r = Router();
  const uid = (res: Response) => (res.locals.identity as Identity).uid;
  const send = (res: Response, data: unknown) =>
    res.json({ data, requestId: res.locals.requestId });
  r.get('/study-reminders', async (_req, res) => send(res, await repo.view(uid(res))));
  r.put('/study-reminders/preferences', async (req, res) =>
    send(res, await repo.preferences(uid(res), studyPreferencesSchema.parse(req.body))),
  );
  r.post('/study-reminders/events', async (req, res) =>
    send(
      res,
      await repo.create(uid(res), {
        id: id(req.header('Idempotency-Key')),
        ...studyEventInputSchema.parse(req.body),
      }),
    ),
  );
  r.delete('/study-reminders/events/:id', async (req, res) => {
    z.object({}).strict().optional().parse(req.body);
    return send(res, await repo.remove(uid(res), id(req.params.id)));
  });
  r.post('/study-reminders/check', async (req, res) =>
    send(
      res,
      await repo.check(uid(res), studyCheckSchema.parse(req.body).roadmapId?.toLowerCase()),
    ),
  );
  r.patch('/study-reminders/notices/:id', async (req, res) => {
    z.object({ read: z.literal(true) })
      .strict()
      .parse(req.body);
    return send(res, await repo.read(uid(res), id(req.params.id)));
  });
  return r;
}
