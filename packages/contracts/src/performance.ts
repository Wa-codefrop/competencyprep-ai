import { z } from 'zod';
import type { KnowledgeState } from './memory.js';

export const performanceQuerySchema = z
  .object({
    mapId: z.string().uuid().optional(),
    roadmapId: z.string().uuid().optional(),
    days: z.enum(['7', '30', '90']).default('30'),
  })
  .strict();

export type PerformanceDay = {
  date: string;
  studyMinutes: number;
  revisionReviews: number;
  submissions: number;
};
export type PerformancePoint = {
  id: string;
  at: string;
  title: string;
  kind:
    | 'practice'
    | 'diagnostic'
    | 'rapid-fire'
    | 'checkpoint'
    | 'nsct-part-a-practice'
    | 'legacy-weighted-mock'
    | 'prompt';
  accuracy: number | null;
  objectiveScore: number | null;
  practicalScore: number | null;
  writingScore: number | null;
  writingStatus: 'evaluated' | 'pending-human-moderation' | 'moderated' | null;
};
export type PerformanceSubject = {
  id: string;
  title: string;
  correct: number;
  questions: number;
  accuracy: number | null;
  topics: number;
  mastered: number;
};
export type PersonalPerformance = {
  timeZone: string;
  revisionTimeZone: string;
  today: string;
  from: string;
  map: { id: string; title: string } | null;
  roadmap: { id: string; title: string } | null;
  days: PerformanceDay[];
  study: { total: number; daily: number; weekly: number; monthly: number };
  streak: { current: number; longest: number };
  knowledge: {
    topics: number;
    completedTopics: number;
    mastered: number;
    subjects: number;
    completedSubjects: number;
    distributions: Record<KnowledgeState, number>;
    links: number;
  };
  subjects: PerformanceSubject[];
  weakest: PerformanceSubject | null;
  strongest: PerformanceSubject | null;
  objective: { correct: number; questions: number; accuracy: number | null };
  practical: { evaluated: number; average: number | null };
  revision: { due: number; reviewedToday: number; completionToday: number | null };
  adherence: { due: number; completedOnTime: number; percentage: number | null };
  improvement: { title: string; from: number; to: number; difference: number } | null;
  readiness: { estimate: number; coverage: number } | null;
  history: PerformancePoint[];
};
