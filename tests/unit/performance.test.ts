import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Roadmap } from '@competencyprep/contracts';
import { buildMemoryView } from '../../apps/api/src/memory/topology.js';
import { proposedPolicy } from '../../apps/api/src/memory/progress.js';
import {
  projectPerformance,
  type PerformanceObservation,
} from '../../apps/api/src/analytics/projection.js';
import { memoryCurriculum, memoryMap } from '../fixtures/memory.js';
import { plan, task } from '../fixtures/roadmap.js';

const now = new Date('2028-02-29T21:00:00Z'),
  timeZone = 'Asia/Karachi';
const map = memoryMap();
const source = memoryCurriculum();
source.courses.push({
  ...source.courses[0]!,
  id: 'advanced',
  name: 'Advanced structures',
  topics: [{ ...source.courses[0]!.topics[0]!, id: 'topic-4' }],
});
const memory = buildMemoryView(
  map,
  source,
  new Map(),
  { approved: false, policy: proposedPolicy },
  now,
);
memory.nodes.find((n) => n.id === 'topic-1')!.progress.state = 'mastered';
const day = (studiedOn: string, minutes: number) => ({
  id: randomUUID(),
  studiedOn,
  minutes,
  kind: 'study' as const,
});
const input = {
  now,
  timeZone,
  days: 7,
  memory,
  sessions: [],
  roadmap: null,
  assessment: [],
  dueCards: 0,
  revisions: [],
} satisfies Parameters<typeof projectPerformance>[0];
const course = (id: string, topicId: string, correct: boolean) => ({
  courseId: id,
  topicId,
  correct,
});
const score = (
  at: string,
  objective: PerformanceObservation['objective'],
  extra: Partial<PerformanceObservation> = {},
): PerformanceObservation => ({
  id: randomUUID(),
  at,
  title: 'Synthetic paper',
  kind: 'practice',
  curriculum: map.curriculum,
  group: 'same-version-paper',
  objective,
  objectiveScore: 75,
  practical: [],
  writingScore: null,
  writingStatus: null,
  ...extra,
});

describe('owner performance calculations', () => {
  it('aggregates retained study logs across leap day, current local month and rolling week with deduplication', () => {
    const duplicate = day('2028-02-29', 20);
    const result = projectPerformance({
      ...input,
      sessions: [
        day('2028-02-28', 30),
        duplicate,
        duplicate,
        day('2028-03-01', 50),
        day('2028-02-22', 10),
        day('2028-03-02', 720),
      ],
    });
    expect(result.today).toBe('2028-03-01');
    expect(result.from).toBe('2028-02-24');
    expect(result.streak).toEqual({ current: 3, longest: 3 });
    expect(result.study).toEqual({ total: 110, daily: 50, weekly: 100, monthly: 50 });
    expect(result.days.find((d) => d.date === '2028-02-29')?.studyMinutes).toBe(20);
    expect(projectPerformance({ ...input, sessions: [day('2028-02-28', 10)] }).streak.current).toBe(
      0,
    );
    expect(projectPerformance({ ...input, sessions: [day('2028-02-29', 10)] }).streak.current).toBe(
      1,
    );
  });

  it('keeps study and revision on their own local dates across midnight', () => {
    const report = projectPerformance({
      ...input,
      timeZone: 'UTC',
      sessions: [day('2028-03-01', 25)],
      revisions: [{ materialId: randomUUID(), reviewedOn: '2028-02-29' }],
    });
    expect(report.timeZone).toBe('Asia/Karachi');
    expect(report.today).toBe('2028-03-01');
    expect(report.study.daily).toBe(25);
    expect(report.revisionTimeZone).toBe('UTC');
    expect(report.revision.reviewedToday).toBe(1);
    expect(report.days.at(-2)?.revisionReviews).toBe(1);
  });

  it('counts objectively correct items, preserves different mock scoring scopes and ranks evidenced subjects', () => {
    const basic = Array.from({ length: 10 }, () => course('foundations', 'topic-1', true));
    const advanced = Array.from({ length: 8 }, () => course('advanced', 'topic-4', false));
    const report = projectPerformance({
      ...input,
      assessment: [
        score('2028-02-27T10:00:00Z', [...basic, ...advanced], {
          practical: [50, 70],
          objectiveScore: -5,
        }),
        score('2028-02-28T21:00:00Z', [
          course('foundations', 'topic-2', true),
          course('foundations', 'topic-3', true),
          course('foundations', 'topic-1', true),
        ]),
        score('2028-02-29T20:00:00Z', [], {
          kind: 'prompt',
          group: '',
          writingScore: 82,
          objectiveScore: null,
        }),
        score('2028-02-29T18:00:00Z', [course('foundations', 'topic-1', false)], {
          curriculum: { ...map.curriculum, version: 'other' },
          group: 'different-curriculum',
        }),
        score('2028-02-10T10:00:00Z', basic),
      ],
    });
    expect(report.objective).toEqual({ correct: 13, questions: 22, accuracy: 59.1 });
    expect(report.history).toHaveLength(4);
    expect(report.history[0]!.writingScore).toBe(82);
    expect(report.history.at(-1)!.objectiveScore).toBe(-5);
    expect(report.practical).toEqual({ evaluated: 2, average: 60 });
    expect(report.weakest?.title).toBe('Advanced structures');
    expect(report.strongest?.title).toBe('Synthetic foundations');
    expect(report.improvement).toMatchObject({ from: 55.6, to: 100, difference: 44.4 });
    expect(report.readiness).toEqual({ estimate: 73, coverage: 100 });
    expect(report.knowledge.mastered).toBe(1);
  });

  it('separates roadmap completion, on-time adherence and self-reported recall from mastery', () => {
    const onTime = task('one', {
      status: 'completed',
      topicId: 'topic-1',
      origin: 'source',
      completedAt: '2028-02-28T08:00:00Z',
      allocations: [{ date: '2028-02-28', minutes: 15, sequence: 0 }],
    });
    const overdue = task('two', {
      allocations: [{ date: '2028-02-29', minutes: 15, sequence: 0 }],
    });
    const notDue = task('three', {
      allocations: [{ date: '2028-03-01', minutes: 15, sequence: 0 }],
    });
    const roadmap: Roadmap = {
      id: randomUUID(),
      revision: 1,
      input: plan({ curriculum: map.curriculum }),
      status: 'active',
      tasks: [onTime, overdue, notDue],
      result: {
        feasible: true,
        requiredMinutes: 45,
        availableMinutes: 120,
        scheduledMinutes: 45,
        remainingMinutes: 0,
        unscheduled: [],
        warnings: [],
        alternatives: [],
      },
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      aiAdvice: null,
    };
    const reviewed = { materialId: randomUUID(), reviewedOn: '2028-03-01' };
    const report = projectPerformance({
      ...input,
      roadmap,
      dueCards: 2,
      revisions: [reviewed, reviewed, { ...reviewed, reviewedOn: '2028-02-28' }],
    });
    expect(report.adherence).toEqual({ due: 2, completedOnTime: 1, percentage: 50 });
    expect(report.revision).toEqual({ due: 2, reviewedToday: 1, completionToday: 33.3 });
    expect(report.knowledge.completedTopics).toBe(1);
    expect(report.knowledge.mastered).toBe(1);
    expect(
      projectPerformance({ ...input, roadmap: { ...roadmap, input: plan() } }).knowledge
        .completedTopics,
    ).toBe(0);
    expect(report.readiness).toBeNull();
  });

  it('keeps a realistic volume of recorded entries bounded to the selected civil date series', () => {
    const sessions = Array.from({ length: 40000 }, () => day('2028-02-28', 1));
    const report = projectPerformance({
      ...input,
      memory: null,
      sessions,
      days: 90,
      assessment: [],
      roadmap: null,
    });
    expect(report.days).toHaveLength(90);
    expect(report.study.total).toBe(40000);
    expect(report.days.find((d) => d.date === '2028-02-28')?.studyMinutes).toBe(40000);
    expect(report.readiness).toBeNull();
    expect(report.revision.completionToday).toBeNull();
  });
});
