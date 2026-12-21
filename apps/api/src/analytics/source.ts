import type { Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import { ApiError } from '../domain.js';
import type { AssessmentAttemptService } from '../assessments/attempt-service.js';
import type { CheckpointSessionService } from '../assessments/checkpoint-session-service.js';
import type { practiceEvaluationService } from '../assessments/practice-evaluation.js';
import type { checkpointEvaluationService } from '../assessments/checkpoint-evaluation.js';
import type { promptExamService } from '../assessments/prompt-exam.js';
import type { PerformanceObservation } from './projection.js';

const practicalResult = z.object({
  grade: z.object({
    practical: z
      .array(
        z.object({
          grade: z.object({ percentage: z.number().min(0).max(100) }).nullable(),
        }),
      )
      .max(10),
  }),
});
const writingResult = z.object({
  totalMarks: z.number().min(0).max(100),
  status: z.enum(['evaluated', 'pending-human-moderation', 'moderated']),
});
const reviewRow = z.object({
  materialId: z.string().uuid(),
  reviewedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
async function batches<T, U>(input: T[], fetch: (item: T) => Promise<U>) {
  const results: U[] = [];
  for (let i = 0; i < input.length; i += 10)
    results.push(...(await Promise.all(input.slice(i, i + 10).map(fetch))));
  return results;
}

export function performanceSources(
  db: Firestore,
  deps: {
    attempts: Pick<AssessmentAttemptService, 'get'>;
    checkpoints: Pick<CheckpointSessionService, 'get'>;
    practice: Pick<ReturnType<typeof practiceEvaluationService>, 'get'>;
    approved: Pick<ReturnType<typeof checkpointEvaluationService>, 'get'>;
    writing: Pick<ReturnType<typeof promptExamService>, 'get' | 'result' | 'moderation'>;
  },
) {
  const owner = (uid: string) => db.collection('users').doc(encodeURIComponent(uid));
  const ids = async (uid: string, name: string, after: string) => {
    const q = owner(uid)
      .collection(name)
      .where('state.submittedAt', '>=', after)
      .select()
      .limit(101);
    const snapshot = await q.get();
    if (snapshot.size > 100)
      throw new ApiError(
        503,
        'ANALYTICS_UNAVAILABLE',
        'The saved assessment history exceeds the supported bound.',
      );
    return snapshot.docs.map((doc) => doc.id);
  };
  async function evaluated(uid: string, name: string, selected: string[]) {
    if (!selected.length) return new Set<string>();
    const collection = owner(uid).collection(name);
    const rows = await db.getAll(...selected.map((id) => collection.doc(id)), { fieldMask: [] });
    return new Set(rows.filter((row) => row.exists).map((row) => row.id));
  }
  async function practical(
    uid: string,
    id: string,
    kind: 'practice' | 'approved',
    present: Set<string>,
  ) {
    if (!present.has(id)) return [];
    const saved = await deps[kind].get(uid, id);
    if (!saved) return [];
    return practicalResult
      .parse(saved)
      .grade.practical.flatMap((row) => (row.grade ? [row.grade.percentage] : []));
  }
  return {
    async assessments(uid: string, after: string): Promise<PerformanceObservation[]> {
      const [attempts, checkpoints, writing] = await Promise.all([
        ids(uid, 'assessmentAttempts', after),
        ids(uid, 'checkpointSessions', after),
        ids(uid, 'promptAttempts', after),
      ]);
      const [practiceIds, assessedIds] = await Promise.all([
        evaluated(uid, 'practiceEvaluations', attempts),
        evaluated(uid, 'checkpointEvaluations', checkpoints),
      ]);
      const [papers, topics, prompts] = await Promise.all([
        batches(attempts, async (id): Promise<PerformanceObservation | null> => {
          const state = await deps.attempts.get(uid, id);
          if (!state.result) return null;
          const result = state.result;
          return {
            id,
            at: result.submittedAt,
            title: state.title,
            kind: state.mode,
            curriculum: state.curriculum,
            group: JSON.stringify([state.curriculum, state.bank, state.mode]),
            objective: state.questions.flatMap((q) =>
              'options' in q
                ? [
                    {
                      courseId: q.courseId,
                      topicId: q.topicId,
                      correct:
                        result.questions.find((answer) => answer.questionId === q.id)?.outcome ===
                        'correct',
                    },
                  ]
                : [],
            ),
            objectiveScore: result.objective.percentage,
            practical: await practical(uid, id, 'practice', practiceIds),
            writingScore: null,
            writingStatus: null,
          };
        }),
        batches(checkpoints, async (id): Promise<PerformanceObservation | null> => {
          const state = await deps.checkpoints.get(uid, id);
          if (!state.result) return null;
          const result = state.result;
          const definition = state.definition;
          return {
            id,
            at: result.submittedAt,
            title: `Checkpoint ${definition.id}`,
            kind: 'checkpoint',
            curriculum: definition.curriculum,
            group: JSON.stringify([definition.curriculum, definition.id, definition.version]),
            objective: state.questions.flatMap((q) =>
              'options' in q
                ? [
                    {
                      courseId: q.courseId,
                      topicId: q.topicId,
                      correct:
                        result.questions.find((answer) => answer.questionId === q.id)?.outcome ===
                        'correct',
                    },
                  ]
                : [],
            ),
            objectiveScore: result.objective.percentage,
            practical: await practical(uid, id, 'approved', assessedIds),
            writingScore: null,
            writingStatus: null,
          };
        }),
        batches(writing, async (id): Promise<PerformanceObservation | null> => {
          const state = await deps.writing.get(uid, id);
          if (state.status !== 'submitted' || !state.submittedAt) return null;
          const saved =
            (await deps.writing.moderation(uid, id)) ?? (await deps.writing.result(uid, id));
          const grade = saved ? writingResult.parse(saved) : null;
          return {
            id,
            at: state.submittedAt,
            title: state.task.title,
            kind: 'prompt',
            group: '',
            curriculum: null,
            objective: [],
            objectiveScore: null,
            practical: [],
            writingScore: grade?.totalMarks ?? null,
            writingStatus: grade?.status ?? null,
          };
        }),
      ]);
      return [...papers, ...topics, ...prompts].filter((row) => row !== null);
    },
    async revisions(uid: string, from: string) {
      const rows = await owner(uid)
        .collection('revisionHistory')
        .where('reviewedOn', '>=', from)
        .select('reviewedOn', 'materialId')
        .limit(20001)
        .get();
      if (rows.size > 20000)
        throw new ApiError(
          503,
          'ANALYTICS_UNAVAILABLE',
          'The saved revision history exceeds the supported bound.',
        );
      return rows.docs.map((doc) => reviewRow.parse(doc.data()));
    },
  };
}
