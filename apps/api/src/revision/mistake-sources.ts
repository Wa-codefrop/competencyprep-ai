import {
  attemptViewSchema,
  checkpointSessionViewSchema,
  type MistakeSourceRef,
  type MistakeSnapshot,
} from '@competencyprep/contracts';
import { ApiError } from '../domain.js';
import type { AssessmentAttemptService } from '../assessments/attempt-service.js';
import type { CheckpointSessionService } from '../assessments/checkpoint-session-service.js';
import type { CurriculumCatalogue } from '../learning/catalogue.js';
import { validateMistakeSnapshot } from './mistake-policy.js';

export function mistakeSources(
  attempts: Pick<AssessmentAttemptService, 'get'>,
  checkpoints: Pick<CheckpointSessionService, 'get'>,
  catalogue: Pick<CurriculumCatalogue, 'get'>,
  formative?: (uid: string, id: string) => Promise<MistakeSnapshot[]>,
) {
  return async (
    uid: string,
    input: MistakeSourceRef,
  ): Promise<{ source: MistakeSourceRef; items: MistakeSnapshot[] }> => {
    const source = { ...input };
    if (source.kind === 'mentor') {
      if (!formative) throw new ApiError(404, 'NOT_FOUND', 'Mentor lesson not found.');
      return { source, items: await formative(uid, source.id) };
    }
    const parsed =
      source.kind === 'practice'
        ? attemptViewSchema.safeParse(await attempts.get(uid, source.id))
        : checkpointSessionViewSchema.safeParse(await checkpoints.get(uid, source.id));
    if (!parsed.success)
      throw new ApiError(
        503,
        'MISTAKE_SOURCE_INVALID',
        'The saved source result is temporarily unavailable.',
      );
    const view = parsed.data;
    if (!view.result || view.status !== 'submitted')
      throw new ApiError(
        409,
        'MISTAKE_SOURCE_ACTIVE',
        'Submit the source assessment before importing missed questions.',
      );
    source.id = view.id; // Preserve the authoritative foreign resource identifier exactly.
    const curriculum = 'curriculum' in view ? view.curriculum : view.definition.curriculum,
      title = 'title' in view ? view.title : `Checkpoint ${view.definition.id}`,
      rows: MistakeSnapshot[] = [];
    const curriculumView = await catalogue.get(curriculum.id, curriculum.version);
    if (curriculumView.id !== curriculum.id || curriculumView.version !== curriculum.version)
      throw new ApiError(
        503,
        'MISTAKE_SOURCE_INVALID',
        'The saved source result is temporarily unavailable.',
      );
    for (const question of view.questions) {
      if (!('options' in question)) continue;
      const result = view.result.questions.find((r) => r.questionId === question.id);
      if (
        !result ||
        result.outcome === 'pending-review' ||
        !result.correctOptionIds ||
        !result.explanation
      )
        throw new ApiError(
          503,
          'MISTAKE_SOURCE_INVALID',
          'The saved source result is temporarily unavailable.',
        );
      if (result.outcome === 'correct') continue;
      const course = curriculumView.courses.find((c) => c.id === question.courseId),
        topic = course?.topics.find((t) => t.id === question.topicId);
      if (!course || !topic)
        throw new ApiError(
          503,
          'MISTAKE_SOURCE_INVALID',
          'The saved source result is temporarily unavailable.',
        );
      const answer = view.answers.find((a) => a.questionId === question.id);
      rows.push(
        validateMistakeSnapshot({
          courseTitle: course.name,
          topicTitle: topic.name,
          source: {
            ...source,
            title: title.slice(0, 160),
            submittedAt: view.result.submittedAt,
            curriculum,
          },
          question,
          original: {
            outcome: result.outcome,
            selectedOptionIds:
              answer && 'selectedOptionIds' in answer ? answer.selectedOptionIds : [],
            correctOptionIds: result.correctOptionIds,
            explanation: result.explanation,
          },
        }),
      );
    }
    return { source, items: rows };
  };
}
