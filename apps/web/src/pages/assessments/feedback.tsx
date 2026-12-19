import { FeedbackSave } from '../revision/feedback-save';
import type { PracticalEvaluation } from '@competencyprep/contracts';
type CriterionObservation = {
  criterionId: string;
  explanation: string;
  indicators: { indicatorId: string; quote: string }[];
};
export type EvaluationEvidenceData = {
  evaluations?: { question: { id: string }; evaluation: PracticalEvaluation }[];
  runs?: {
    id: string;
    providerId: string | null;
    model: string | null;
    rating: { criteria: CriterionObservation[] };
  }[];
  rating?: { criteria: CriterionObservation[] };
  evaluationNotice?: string;
};
function IndicatorFeedback({ criteria }: { criteria: CriterionObservation[] }) {
  return (
    <ul>
      {criteria.map((c) => (
        <li key={c.criterionId}>
          <strong>{c.criterionId}</strong>: {c.explanation}
          <ul>
            {c.indicators.map((i) => (
              <li key={i.indicatorId}>
                {i.indicatorId}: <q>{i.quote}</q>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
export function EvaluationEvidence({
  value,
  original,
  kind,
  id,
}: {
  kind: 'practice' | 'checkpoint' | 'prompt';
  id: string;
  value: EvaluationEvidenceData;
  original: EvaluationEvidenceData | null | undefined;
}) {
  return (
    <>
      {value.evaluations?.map((entry) => (
        <details key={entry.question.id}>
          <summary>Rubric feedback for {entry.question.id}</summary>
          <ul>
            {entry.evaluation.ratings.map((r) => (
              <li key={r.criterionId}>
                <strong>{r.criterionId}</strong> · level {r.level}
                <p>{r.explanation}</p>
                {r.evidence.map((e, i) => (
                  <blockquote className="exam-text" key={i}>
                    {e.quote}
                  </blockquote>
                ))}
              </li>
            ))}
          </ul>
          {kind !== 'prompt' && <FeedbackSave source={{ kind, id, item: entry.question.id }} />}
        </details>
      ))}
      {original?.runs?.map((run, i) => (
        <details key={run.id}>
          <summary>
            Evaluation {i + 1} evidence · {run.providerId} / {run.model}
          </summary>
          <IndicatorFeedback criteria={run.rating.criteria} />
          <FeedbackSave source={{ kind: 'prompt', id, item: run.id }} />
        </details>
      ))}
      {value.rating && (
        <details>
          <summary>Human indicator feedback</summary>
          <IndicatorFeedback criteria={value.rating.criteria} />
          <FeedbackSave source={{ kind: 'prompt', id, item: 'moderation' }} />
        </details>
      )}
      {(value.evaluationNotice ?? original?.evaluationNotice) && (
        <p>{value.evaluationNotice ?? original?.evaluationNotice}</p>
      )}
    </>
  );
}
