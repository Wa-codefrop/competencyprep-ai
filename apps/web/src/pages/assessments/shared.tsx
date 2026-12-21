import { EvaluationEvidence, type EvaluationEvidenceData } from './feedback';
import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useSession } from '../../lib/session';
import { Button } from '../../components/ui/button';
export type Page<T> = { items: T[]; nextCursor: string | null };

export const post = <T,>(
  path: string,
  body: unknown,
  method = 'POST',
  id: string = crypto.randomUUID(),
) => api<T>(path, { method, headers: { 'Idempotency-Key': id }, body: JSON.stringify(body) });

export function useOwned<T>(path: string) {
  const { user } = useSession();
  return useQuery({
    queryKey: ['assessments', user?.uid, path],
    queryFn: () => api<T>(path),
    retry: false,
  });
}

export const message = (e: unknown) =>
  e instanceof Error ? e.message : 'The request could not be completed.';

export function ErrorNotice({ error }: { error: unknown }) {
  return error ? (
    <p role="alert" className="notice error">
      {message(error)}
    </p>
  ) : null;
}

export function ExamTimer({
  deadline,
  serverTime,
  onExpire,
}: {
  deadline: string;
  serverTime: string;
  onExpire: () => Promise<unknown>;
}) {
  const [offset] = useState(() => Date.parse(serverTime) - Date.now()),
    [at, setAt] = useState(() => Date.now()),
    expired = useRef(false),
    left = Math.max(0, Math.ceil((Date.parse(deadline) - at - offset) / 1000));
  useEffect(() => {
    const timer = setInterval(() => setAt(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!left && !expired.current) {
      expired.current = true;
      void onExpire();
    }
  }, [left, onExpire]);
  return (
    <p className="exam-clock" role="timer" aria-live="off" aria-label="Time remaining">
      {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')} remaining
    </p>
  );
}

type Evaluation = EvaluationEvidenceData & {
  assistance: string;
  status?: string;
  totalMarks?: number;
  band?: string;
  flags?: string[];
  grade?: {
    outcome: string;
    practical: {
      questionId: string;
      grade: {
        percentage: number;
        passed: boolean;
        criteria: { criterionId: string; level: number; minimumLevel: number; passed: boolean }[];
      } | null;
    }[];
  };
  progress?: { state: string; explanation: string };
  nextAction?: string;
  memoryMapId?: string;
  topicId?: string;
  criteria?: { criterionId: string; level: number; marks: number }[];
  gaAttainment?: Record<string, boolean>;
};

export function EvaluationPanel({
  kind,
  id,
}: {
  kind: 'checkpoint' | 'prompt' | 'practice';
  id: string;
}) {
  const base =
      kind === 'checkpoint'
        ? '/checkpoint-sessions'
        : kind === 'practice'
          ? '/assessment-attempts'
          : '/prompt-attempts',
    query = useOwned<Evaluation | null>(`${base}/${id}/evaluation`),
    moderation = useOwned<Evaluation | null>(
      kind === 'prompt' ? `${base}/${id}/moderation` : `${base}/${id}/evaluation`,
    ),
    [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>(),
    [key] = useState(() => crypto.randomUUID());
  const value = moderation.data ?? query.data;
  return (
    <section className="card">
      <h2>
        {kind === 'prompt' ? 'Part B evaluation' : 'Practical evaluation and learning evidence'}
      </h2>
      <ErrorNotice error={error ?? query.error} />
      {value ? (
        <>
          <p>
            {value.assistance} · {value.status ?? value.grade?.outcome}
          </p>
          {value.totalMarks !== undefined && (
            <p>
              {value.totalMarks}/100 · {value.band}
            </p>
          )}
          {value.flags?.length ? <p>Human moderation required: {value.flags.join(', ')}</p> : null}
          {value.criteria && (
            <ul>
              {value.criteria.map((c) => (
                <li key={c.criterionId}>
                  {c.criterionId}: level {c.level} · {c.marks} marks
                </li>
              ))}
            </ul>
          )}
          {value.gaAttainment && (
            <ul>
              {Object.entries(value.gaAttainment).map(([id, yes]) => (
                <li key={id}>
                  {id} (Part B only): {yes ? 'Attained' : 'Not yet attained'}
                </li>
              ))}
            </ul>
          )}
          {value.grade?.practical.map((p) => (
            <div key={p.questionId}>
              <p>
                {p.questionId}: {p.grade?.percentage}% ·{' '}
                {p.grade?.passed ? 'Meets practical criteria' : 'Needs corrective practice'}
              </p>
              <ul>
                {p.grade?.criteria.map((c) => (
                  <li key={c.criterionId}>
                    {c.criterionId}: level {c.level}, required {c.minimumLevel} ·{' '}
                    {c.passed ? 'Criterion met' : 'Criterion needs practice'}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <EvaluationEvidence value={value} original={query.data} kind={kind} id={id} />
          <p>{value.progress?.explanation}</p>
          <p>{value.nextAction}</p>
          {kind === 'checkpoint' && value.grade?.outcome === 'needs-corrective-practice' && (
            <RemediationForm id={id} />
          )}
          {value.memoryMapId && (
            <>
              <Link to={`/memory-maps/${value.memoryMapId}`}>
                Review evidence and learning unlocks
              </Link>{' '}
              ·{' '}
              <Link
                to={`/mentor?mapId=${value.memoryMapId}&topicId=${value.topicId}&objective=${encodeURIComponent(`Re-explain ${value.topicId} using a different analogy and targeted practical practice.`)}`}
              >
                Open corrective mentor practice
              </Link>
            </>
          )}
        </>
      ) : (
        <>
          <p>
            Your submitted writing is preserved. Evaluation requires a saved{' '}
            <Link to="/settings/ai">AI connection</Link>
            {kind === 'checkpoint'
              ? ' or an authorized human reviewer.'
              : kind === 'prompt'
                ? '; human moderation follows the two independent evaluations when required.'
                : '.'}{' '}
            No score or mastery is awarded while evaluation is pending.
          </p>
          <label className="check-option">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            I consent to sending this submitted work and its rubric to my saved provider for
            AI-assisted evaluation.
          </label>
          <Button
            disabled={!consent || busy}
            onClick={() => {
              setBusy(true);
              setError(undefined);
              void post(`${base}/${id}/evaluate`, { aiConsent: true }, 'POST', key)
                .then(() => query.refetch())
                .catch(setError)
                .finally(() => setBusy(false));
            }}
          >
            {busy ? 'Evaluating…' : 'Evaluate submitted work'}
          </Button>
        </>
      )}
    </section>
  );
}

function RemediationForm({ id }: { id: string }) {
  const plans = useOwned<{ id: string; title: string; revision: number }[]>('/roadmaps'),
    [error, setError] = useState<unknown>(),
    [saved, setSaved] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <section>
      <h3>Fit corrective practice into your roadmap</h3>
      <p>
        Propose 30 minutes of targeted practice from this failed checkpoint. Review the saved
        proposal and its feasibility before approving schedule changes.
      </p>
      <ErrorNotice error={error} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget),
            plan = plans.data?.find((p) => p.id === f.get('roadmap'));
          if (!plan) return;
          setBusy(true);
          void post<{ proposal: { roadmapId: string } }>(
            `/checkpoint-sessions/${id}/roadmap-proposal`,
            { roadmapId: plan.id, expectedRevision: plan.revision, fromDate: f.get('fromDate') },
          )
            .then((v) => setSaved(v.proposal.roadmapId))
            .catch(setError)
            .finally(() => setBusy(false));
        }}
      >
        <label>
          Roadmap to adjust
          <select name="roadmap" required>
            {plans.data?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Resume date in your roadmap timezone
          <input type="date" name="fromDate" required />
        </label>
        <Button disabled={busy || !plans.data?.length}>Propose corrective practice</Button>
      </form>
      {saved && (
        <Link to={`/roadmaps/${saved}`}>Review and approve the corrective roadmap proposal</Link>
      )}
    </section>
  );
}
