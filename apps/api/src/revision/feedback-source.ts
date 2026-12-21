import { z } from 'zod';
import {
  checkpointEvaluationsSchema,
  promptRunsSchema,
  promptRatingSchema,
  studyMaterialInputSchema,
  type RevisionFeedbackInput,
  type RevisionFeedbackSource,
} from '@competencyprep/contracts';
import { ApiError } from '../domain.js';

type ReadResult = (uid: string, id: string) => Promise<unknown>;

export function feedbackSource(read: {
  practice: ReadResult;
  checkpoint: ReadResult;
  prompt: ReadResult;
  moderation: ReadResult;
}) {
  return async (uid: string, source: RevisionFeedbackInput) => {
    const missing = () =>
      new ApiError(404, 'FEEDBACK_NOT_FOUND', 'Saved feedback for this item was not found.');
    let feedback: RevisionFeedbackSource;
    let explanations: { criterionId: string; explanation: string }[];
    if (source.kind === 'prompt') {
      if (source.item === 'moderation') {
        const value = await read.moderation(uid, source.id);
        if (!value) throw missing();
        const result = z.object({ rating: promptRatingSchema }).parse(value);
        feedback = {
          source,
          assistance: 'human-reviewed',
          evaluationId: null,
          providerId: null,
          model: null,
        };
        explanations = result.rating.criteria;
      } else {
        const value = await read.prompt(uid, source.id);
        if (!value) throw missing();
        const run = z
          .object({ runs: promptRunsSchema })
          .parse(value)
          .runs.find((r) => r.id === source.item);
        if (!run) throw missing();
        feedback = {
          source,
          assistance: run.assistance,
          evaluationId: run.id,
          providerId: run.providerId,
          model: run.model,
        };
        explanations = run.rating.criteria;
      }
    } else {
      const value = await read[source.kind](uid, source.id);
      if (!value) throw missing();
      const entry = z
        .object({ evaluations: checkpointEvaluationsSchema })
        .parse(value)
        .evaluations.find((e) => e.question.id === source.item);
      if (!entry) throw missing();
      const evaluation = entry.evaluation;
      feedback = {
        source,
        assistance: evaluation.assistance,
        evaluationId: evaluation.evaluationId,
        providerId: evaluation.assistance === 'ai-assisted' ? evaluation.providerId : null,
        model: evaluation.assistance === 'ai-assisted' ? evaluation.model : null,
      };
      explanations = evaluation.ratings;
    }
    const text = explanations
      .map(({ criterionId, explanation }) => `${criterionId}: ${explanation}`)
      .join('\n\n');
    const remainder = '\n\nSee the original result for the rest of the feedback.';
    const body =
      text.length > 8000 ? text.slice(0, 8000 - remainder.length).trimEnd() + remainder : text;
    return {
      feedback,
      content: studyMaterialInputSchema.parse({
        kind: 'note',
        title:
          source.kind === 'prompt'
            ? 'Prompt writing feedback'
            : `Practical feedback · ${source.item}`,
        body,
        subject: '',
        folder: 'Assessment feedback',
        bookmarked: false,
      }),
    };
  };
}
