import { performanceQuerySchema } from '@competencyprep/contracts';
import type { MemoryService } from '../memory/service.js';
import type { RoadmapService } from '../roadmaps/service.js';
import type { revisionService } from '../revision/service.js';
import { todayInZone, addDays } from '../roadmaps/calendar.js';
import { projectPerformance } from './projection.js';
import type { performanceSources } from './source.js';

export function performanceService(deps: {
  memory: Pick<MemoryService, 'analyticsSource'>;
  roadmaps: Pick<RoadmapService, 'get'>;
  revision: Pick<ReturnType<typeof revisionService>, 'queue'>;
  source: ReturnType<typeof performanceSources>;
  now?: () => Date;
}) {
  const now = deps.now ?? (() => new Date());
  return async (uid: string, query: unknown) => {
    const input = performanceQuerySchema.parse(query),
      at = now();
    const [memory, roadmap, queue] = await Promise.all([
      input.mapId ? deps.memory.analyticsSource(uid, input.mapId) : null,
      input.roadmapId ? deps.roadmaps.get(uid, input.roadmapId) : null,
      deps.revision.queue(uid),
    ]);
    const today = todayInZone(at, memory?.view.map.timeZone ?? queue.timeZone);
    const from = addDays(today, 1 - Number(input.days));
    const [assessment, revisions] = await Promise.all([
      // Include an extra UTC day for records near civil midnight. The projection trims the window.
      deps.source.assessments(uid, `${addDays(from, -1)}T00:00:00.000Z`),
      deps.source.revisions(uid, from),
    ]);
    return projectPerformance({
      now: at,
      timeZone: queue.timeZone,
      days: Number(input.days),
      memory: memory?.view ?? null,
      sessions: memory?.sessions ?? [],
      roadmap,
      assessment,
      dueCards: queue.dueCount,
      revisions,
    });
  };
}
