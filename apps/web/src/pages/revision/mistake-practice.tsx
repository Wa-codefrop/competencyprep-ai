import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { useRevisionAction, useRevisionQuery } from './hooks';
import type { MistakePractice } from '@competencyprep/contracts';
export function MistakePracticePanel({
  id,
  retain,
  close,
}: {
  id: string;
  retain: () => void;
  close: () => void;
}) {
  const query = useRevisionQuery<MistakePractice>(`/mistake-practice/${id}`),
    action = useRevisionAction(),
    [selected, setSelected] = useState<string[]>([]);
  const value = query.data;
  return (
    <section className="card" id="mistake-retry">
      <h2>Question retry</h2>
      <p className="muted">
        Separate practice with a previously reviewed question. The original result stays unchanged,
        and this retry does not award mastery.
      </p>
      {query.error && <p role="alert">{query.error.message}</p>}
      {value && (
        <>
          <h3 className="exam-text">{value.question.prompt}</h3>
          {value.status === 'active' ? (
            <>
              <fieldset>
                <legend>
                  {value.question.kind === 'multiple'
                    ? 'Select all correct options'
                    : 'Select an answer'}
                </legend>
                {value.question.options.map((option) => (
                  <label className="check-option exam-text" key={option.id}>
                    <input
                      type={value.question.kind === 'multiple' ? 'checkbox' : 'radio'}
                      name={`retry-${id}`}
                      checked={selected.includes(option.id)}
                      onChange={() =>
                        setSelected(
                          value.question.kind === 'multiple'
                            ? selected.includes(option.id)
                              ? selected.filter((x) => x !== option.id)
                              : [...selected, option.id]
                            : [option.id],
                        )
                      }
                    />
                    {option.text}
                  </label>
                ))}
              </fieldset>
              <div className="stack-actions">
                <Button
                  disabled={action.busy}
                  onClick={() => {
                    retain();
                    void action.run(
                      `/mistake-practice/${id}/submit`,
                      'POST',
                      { expectedRevision: value.revision, selectedOptionIds: selected },
                      'Practice answer saved.',
                    );
                  }}
                >
                  Submit practice answer
                </Button>
                <Button
                  variant="ghost"
                  disabled={action.busy}
                  onClick={() => {
                    retain();
                    void action.run(
                      `/mistake-practice/${id}/cancel`,
                      'POST',
                      { expectedRevision: value.revision },
                      'Retry cancelled.',
                    );
                  }}
                >
                  Cancel retry
                </Button>
              </div>
            </>
          ) : (
            <>
              <p role="status">
                Retry {value.status}
                {value.result ? ` · ${value.result.outcome}` : ''}
              </p>
              {value.result && (
                <>
                  <p>
                    Your response:{' '}
                    {value.result.selectedOptionIds
                      .map((key) => value.question.options.find((o) => o.id === key)?.text)
                      .join(', ') || 'Unanswered'}
                  </p>
                  <p>
                    Correct response:{' '}
                    {value.result.correctOptionIds
                      .map((key) => value.question.options.find((o) => o.id === key)?.text)
                      .join(', ')}
                  </p>
                  <p className="exam-text">{value.result.explanation}</p>
                </>
              )}
              <Button variant="outline" onClick={close}>
                Close retry result
              </Button>
            </>
          )}
        </>
      )}
      {action.error && <p role="alert">{action.error}</p>}
    </section>
  );
}
