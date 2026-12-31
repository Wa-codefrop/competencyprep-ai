import { NewSet, WorkedSolution } from './fresh-practice';
import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { AttemptView, CheckpointSessionView, AttemptAnswer } from '@competencyprep/contracts';
import { Button } from '../../components/ui/button';
import { useOwned, post, message, ErrorNotice, ExamTimer, EvaluationPanel } from './shared';
import { PromptPhaseStart } from './prompt';
type View = AttemptView | CheckpointSessionView;

export function AssessmentAttemptPage() {
  const { kind = 'practice', id = '' } = useParams(),
    endpoint = kind === 'checkpoint' ? '/checkpoint-sessions' : '/assessment-attempts',
    query = useOwned<View>(`${endpoint}/${id}`),
    [error, setError] = useState<unknown>(),
    [busy, setBusy] = useState(false),
    [params, setParams] = useSearchParams();
  const refresh = useCallback(async () => {
    await query.refetch();
  }, [query]);
  async function change(action: 'save' | 'submit', answer: AttemptAnswer, flags: string[]) {
    setBusy(true);
    setError(undefined);
    try {
      await post(
        `${endpoint}/${id}/${action === 'save' ? 'responses' : 'submit'}`,
        { expectedRevision: query.data!.revision, answers: [answer], flaggedQuestionIds: flags },
        action === 'save' ? 'PUT' : 'POST',
      );
      await query.refetch();
      return true;
    } catch (e) {
      setError(e);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const view = query.data,
    index = Math.max(0, Math.min(Number(params.get('q')) || 0, (view?.questions.length ?? 1) - 1));
  if (!view)
    return (
      <>
        <h1>Assessment paper</h1>
        {query.isPending ? (
          <p role="status">Loading your paper…</p>
        ) : (
          <ErrorNotice error={query.error} />
        )}
        <Link to="/assessments">Return to assessments</Link>
      </>
    );
  return (
    <>
      <Link to="/assessments">All assessments</Link>
      <h1>{'title' in view ? view.title : `Checkpoint: ${view.definition.topicId}`}</h1>
      <ErrorNotice error={error ?? query.error} />
      {view.status === 'active' ? (
        <>
          <ExamTimer
            key={view.serverTime}
            deadline={view.deadlineAt}
            serverTime={view.serverTime}
            onExpire={refresh}
          />
          <p>
            Responses save automatically after a short pause. Keep this page open until saving
            finishes. The original server deadline continues after reload or disconnection.
          </p>
          <QuestionEditor
            key={`${id}:${view.revision}:${index}`}
            view={view}
            index={index}
            busy={busy}
            save={change}
            navigate={(n) => setParams({ q: String(n) })}
          />
        </>
      ) : (
        <>
          <p role="status">
            Submitted · {view.submissionReason} · {view.result!.elapsedSeconds} seconds
          </p>
          {kind === 'practice' && <PracticeComparison id={id} />}
          <h2>Objective results</h2>
          <MistakeImport source={{ kind: kind === 'checkpoint' ? 'checkpoint' : 'practice', id }} />
          <p>
            {view.result!.objective.percentage ?? 'Not scored'}% · {view.result!.objective.correct}{' '}
            correct · {view.result!.objective.incorrect} incorrect ·{' '}
            {view.result!.objective.unanswered} unanswered
          </p>
          {'byCourse' in view.result!.objective && (
            <>
              <h3>Subject performance</h3>
              <ul>
                {view.result!.objective.byCourse.map((c) => (
                  <li key={c.id}>
                    {c.id}: {c.percentage ?? 'Pending'}%
                  </li>
                ))}
              </ul>
              <h3>Part A graduate attributes and cognitive performance</h3>
              <p>
                Attribute scopes are separate from Part B rubric attainment. No overall attainment
                threshold is invented.
              </p>
              <ul>
                {view.result!.objective.byGraduateAttribute?.map((g) => (
                  <li key={g.ga}>
                    {g.ga} (Part A scope): {g.percentage ?? 'Pending'}%
                  </li>
                ))}
              </ul>
              <ul>
                {view.result!.objective.byCognitiveLevel?.map((g) => (
                  <li key={g.level}>
                    {g.level}: {g.percentage ?? 'Pending'}%
                  </li>
                ))}
              </ul>
              {'practiceSelection' in view && view.practiceSelection ? (
                <NewSet
                  selection={view.practiceSelection}
                  topics={view.result!.objective.byTopic.map((t) => {
                    const question = view.questions.find((q) => q.topicId === t.id)!;
                    const review = view.result!.questions.find((r) => r.questionId === question.id);
                    return {
                      id: t.id,
                      percentage: t.percentage,
                      courseId: question.courseId,
                      name: review?.explanation?.split(' · ')[0] ?? t.id,
                    };
                  })}
                />
              ) : (
                <>
                  <h3>Strong and weak topics</h3>
                  <p>
                    Topics below 80% need more practice; this feedback is separate from the approved
                    mastery policy.
                  </p>
                  <ul>
                    {view.result!.objective.byTopic.map((t) => (
                      <li key={t.id}>
                        {t.id}: {t.percentage ?? 'Pending'}% ·{' '}
                        {(t.percentage ?? 0) >= 80 ? 'Strong practice result' : 'Needs practice'}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
          {'pendingSubjectiveCount' in view.result! && view.result!.pendingSubjectiveCount > 0 && (
            <EvaluationPanel kind="practice" id={id} />
          )}
          <h2>Review your responses</h2>
          {'practiceSource' in view && view.practiceSource && (
            <label>
              Show questions
              <select
                value={params.get('review') ?? 'all'}
                onChange={(e) => setParams({ review: e.target.value }, { replace: true })}
              >
                <option value="all">All questions</option>
                <option value="incorrect">Incorrect ({view.result!.objective.incorrect})</option>
                <option value="unanswered">Unanswered ({view.result!.objective.unanswered})</option>
                <option value="correct">Correct ({view.result!.objective.correct})</option>
              </select>
            </label>
          )}
          {view.questions.map((q, i) => {
            const r = view.result!.questions.find((r) => r.questionId === q.id),
              a = view.answers.find((a) => a.questionId === q.id);
            const filter = params.get('review');
            if (
              'practiceSource' in view &&
              view.practiceSource &&
              filter &&
              ['correct', 'incorrect', 'unanswered'].includes(filter) &&
              r?.outcome !== filter
            )
              return null;
            return (
              <section className="card" key={q.id}>
                <h3 className="exam-text">
                  {i + 1}. {q.prompt}
                </h3>
                <p className="exam-text">
                  Your response:{' '}
                  {a && ('text' in a || a.selectedOptionIds.length > 0)
                    ? 'text' in a
                      ? a.text
                      : a.selectedOptionIds
                          .map((id) =>
                            'options' in q ? q.options.find((o) => o.id === id)?.text : id,
                          )
                          .join(', ')
                    : 'Unanswered'}
                </p>
                <p>
                  {'rubric' in q
                    ? 'Written response submitted. See the evaluation section for current rubric feedback.'
                    : r && 'outcome' in r
                      ? r.outcome
                      : 'Objective result unavailable'}
                </p>
                {r?.correctOptionIds && (
                  <p>
                    Correct response:{' '}
                    {r.correctOptionIds
                      .map((id) => ('options' in q ? q.options.find((o) => o.id === id)?.text : id))
                      .join(', ')}
                  </p>
                )}
                {r?.explanation &&
                  ('practiceSource' in view && view.practiceSource ? (
                    <WorkedSolution explanation={r.explanation} />
                  ) : (
                    <p>{r.explanation}</p>
                  ))}
                <ReportForm
                  kind={kind === 'checkpoint' ? 'checkpoint' : 'practice'}
                  attemptId={id}
                  questionId={q.id}
                />
              </section>
            );
          })}
          {kind === 'checkpoint' ? (
            <EvaluationPanel kind="checkpoint" id={id} />
          ) : view.mode === 'diagnostic' ? (
            <DiagnosticSave id={id} />
          ) : view.mode === 'nsct-part-a-practice' ? (
            <PromptPhaseStart partA={id} />
          ) : null}
        </>
      )}
    </>
  );
}

function QuestionEditor({
  view,
  index,
  busy,
  save,
  navigate,
}: {
  view: View;
  index: number;
  busy: boolean;
  save: (action: 'save' | 'submit', answer: AttemptAnswer, flags: string[]) => Promise<boolean>;
  navigate: (n: number) => void;
}) {
  const q = view.questions[index]!,
    [answer, setAnswer] = useState<AttemptAnswer>(
      () =>
        view.answers.find((a) => a.questionId === q.id) ??
        ('options' in q
          ? { questionId: q.id, selectedOptionIds: [] }
          : { questionId: q.id, text: '' }),
    ),
    [flags, setFlags] = useState(view.flaggedQuestionIds),
    [dirty, setDirty] = useState(false),
    saveRef = useRef(save),
    autoAttempted = useRef('');
  saveRef.current = save;
  useEffect(() => {
    const signature = JSON.stringify([answer, flags]);
    if (!dirty || busy || autoAttempted.current === signature) return;
    const timer = setTimeout(() => {
      autoAttempted.current = signature;
      void saveRef.current('save', answer, flags);
    }, 1200);
    return () => clearTimeout(timer);
  }, [dirty, answer, flags, busy]);
  const flagged = flags.includes(q.id);
  async function move(n: number) {
    if (!dirty || (await save('save', answer, flags))) navigate(n);
  }
  return (
    <section className="card">
      <p>
        Question {index + 1} of {view.questions.length} · {q.kind}
      </p>
      <fieldset disabled={busy}>
        <legend className="exam-text">{q.prompt}</legend>
        {'options' in q && 'selectedOptionIds' in answer ? (
          q.options.map((o) => (
            <label className="exam-option" key={o.id}>
              <input
                type={q.kind === 'multiple' ? 'checkbox' : 'radio'}
                name={`question-${q.id}`}
                checked={answer.selectedOptionIds.includes(o.id)}
                onChange={(e) => {
                  setDirty(true);
                  setAnswer({
                    ...answer,
                    selectedOptionIds:
                      q.kind === 'multiple'
                        ? e.target.checked
                          ? [...answer.selectedOptionIds, o.id]
                          : answer.selectedOptionIds.filter((id) => id !== o.id)
                        : [o.id],
                  });
                }}
              />
              {o.text}
            </label>
          ))
        ) : 'text' in answer ? (
          <label>
            Written response
            <textarea
              rows={10}
              maxLength={6000}
              value={answer.text}
              onChange={(e) => {
                setDirty(true);
                setAnswer({ ...answer, text: e.target.value });
              }}
            />
          </label>
        ) : null}
        {'rubric' in q && (
          <details>
            <summary>Practical rubric</summary>
            <ul>
              {view.rubrics
                .find((r) => r.id === q.rubric.id && r.version === q.rubric.version)
                ?.criteria.map((c) => (
                  <li key={c.id}>
                    {c.title} · {c.weight}% · minimum level {c.minimumLevel}
                    <ol start={0}>
                      {c.levels.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ol>
                  </li>
                ))}
            </ul>
          </details>
        )}
        <label className="check-option">
          <input
            type="checkbox"
            checked={flagged}
            onChange={(e) => {
              setDirty(true);
              setFlags(e.target.checked ? [...flags, q.id] : flags.filter((id) => id !== q.id));
            }}
          />
          Flag for review
        </label>
        <p role="status">{busy ? 'Saving…' : dirty ? 'Unsaved changes' : 'Saved on server'}</p>
        <div className="form-actions">
          <Button onClick={() => void save('save', answer, flags)}>Save response</Button>
          <Button variant="outline" disabled={!index} onClick={() => void move(index - 1)}>
            Previous question
          </Button>
          <Button
            variant="outline"
            disabled={index === view.questions.length - 1}
            onClick={() => void move(index + 1)}
          >
            Next question
          </Button>
          <Button onClick={() => void save('submit', answer, flags)}>Submit assessment</Button>
        </div>
      </fieldset>
      <p>
        Flagged:{' '}
        {view.questions
          .map((x, i) => (flags.includes(x.id) ? i + 1 : null))
          .filter(Boolean)
          .join(', ') || 'None'}
      </p>
      <nav aria-label="Question navigation" className="question-navigation">
        {view.questions.map((x, i) => (
          <button
            disabled={busy}
            aria-current={index === i ? 'step' : undefined}
            key={x.id}
            onClick={() => void move(i)}
            aria-label={`Question ${i + 1}${flags.includes(x.id) ? ', flagged' : ''}`}
          >
            {i + 1}
            {flags.includes(x.id) ? ' ⚑' : ''}
          </button>
        ))}
      </nav>
    </section>
  );
}

function ReportForm({
  kind,
  attemptId,
  questionId,
}: {
  kind: string;
  attemptId: string;
  questionId: string;
}) {
  const [text, setText] = useState(''),
    [category, setCategory] = useState('unclear'),
    [status, setStatus] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <details>
      <summary>Report this question</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setBusy(true);
          void post('/assessment-reports', {
            kind,
            attemptId,
            questionId,
            category,
            description: text,
          })
            .then(() => setStatus('Report received for publisher review.'))
            .catch((e) => setStatus(message(e)))
            .finally(() => setBusy(false));
        }}
      >
        <label>
          Problem type
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {['incorrect-key', 'unclear', 'out-of-syllabus', 'other'].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Describe the problem
          <textarea
            minLength={10}
            maxLength={2000}
            required
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <Button disabled={busy}>Send question report</Button>
        <p role="status">{status}</p>
      </form>
    </details>
  );
}

function DiagnosticSave({ id }: { id: string }) {
  const [status, setStatus] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <section className="card">
      <h2>Use your diagnostic results</h2>
      <p>
        Save this objective practice evidence to guide your learning priorities. Your personal
        preferences stay editable and mastery still requires approved checkpoint evidence.
      </p>
      <Button
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void post(`/assessment-attempts/${id}/diagnostic`, {})
            .then(() => setStatus('Diagnostic saved to learning preferences.'))
            .catch((e) => setStatus(message(e)))
            .finally(() => setBusy(false));
        }}
      >
        Save diagnostic to learning preferences
      </Button>
      <p role="status">{status}</p>
      <Link to="/preferences">Review learning preferences</Link>
    </section>
  );
}

function PracticeComparison({ id }: { id: string }) {
  const result = useOwned<{
    previousId: string | null;
    percentagePointChange: number | null;
    notice: string;
  }>(`/assessment-attempts/${id}/comparison`);
  return (
    <section className="card">
      <h2>Improvement compared with previous papers</h2>
      {result.data?.previousId ? (
        <p>
          {result.data.percentagePointChange === null
            ? 'No objective comparison available'
            : `${result.data.percentagePointChange >= 0 ? '+' : ''}${result.data.percentagePointChange} percentage points`}{' '}
          ·{' '}
          <Link to={`/assessments/practice/${result.data.previousId}`}>
            Previous equivalent paper
          </Link>
        </p>
      ) : (
        <p>No earlier equivalent paper is available yet.</p>
      )}
      <p>{result.data?.notice}</p>
      <ErrorNotice error={result.error} />
    </section>
  );
}
import { MistakeImport } from '../revision/mistake-import';
