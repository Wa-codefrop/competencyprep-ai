import { freshPlanSchema, planReplySchema } from '@competencyprep/contracts';
import { z } from 'zod';
import type { AiJobs } from '../../ai/jobs.js';
import { ApiError, type Identity } from '../../domain.js';
import { selectCourses } from './catalogue.js';

export async function practicePlan(identity: Identity, body: unknown, key: unknown, jobs?: AiJobs) {
  if (!identity.emailVerified)
    throw new ApiError(403, 'EMAIL_UNVERIFIED', 'Verify your email to request a plan.');
  const input = freshPlanSchema.parse(body);
  const id = z.string().uuid().parse(key).toLowerCase();
  const topics = selectCourses(input).flatMap((c) =>
    c.concepts.map(({ name, topicId }) => ({ course: c.name, name, topicId })),
  );
  if (!jobs)
    throw new ApiError(
      409,
      'AI_NOT_CONFIGURED',
      'AI planning is unavailable. You can start without it.',
    );
  const validate = (raw: unknown) => {
    const parsed = planReplySchema.safeParse(raw);
    if (
      !parsed.success ||
      parsed.data.priorities.some((id) => !topics.some((t) => t.topicId === id))
    )
      throw new ApiError(
        502,
        'INVALID_PLAN',
        'The agent returned an invalid plan. Start without it or try again.',
      );
    return parsed.data;
  };
  return jobs.run(identity, 'fresh-practice-plan-v1', id, input, validate, async (call) => {
    const prompt = [
      'FRESH_PRACTICE_PLAN_V1',
      'You are an exam practice planner. Prioritize one to five distinct topicId values from the supplied choices for the requested learning goal. Provide two concise, practical study steps. Never generate questions, keys or grades. Do not claim official guidance. Return only JSON {"priorities":["topicId"],"strategy":"study advice"}.',
      'DATA_JSON',
      JSON.stringify({ programme: input.programme, scope: input.scope, goal: input.goal, topics }),
      'END_DATA_JSON',
    ].join('\n');
    const raw = await call(prompt);
    try {
      return validate(JSON.parse(raw));
    } catch {
      throw new ApiError(
        502,
        'INVALID_PLAN',
        'No usable study plan was returned. You can start without it.',
      );
    }
  });
}
