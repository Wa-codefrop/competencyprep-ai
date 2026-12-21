import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  placementCategories,
  placementDifficulty,
  placementExperience,
  placementLanguages,
  placementRoles,
  placementSettingsSchema,
  placementStacks,
  type PlacementSession,
  type PlacementSettings,
} from '@competencyprep/contracts';
import { Button } from '../../components/ui/button';
import { ErrorNotice, post, useOwned } from '../assessments/shared';

const settingsFields = [
  { name: 'role', label: 'Target job role', options: placementRoles },
  { name: 'experience', label: 'Experience level', options: placementExperience },
  { name: 'stack', label: 'Preferred stack', options: placementStacks },
  { name: 'language', label: 'Programming language', options: placementLanguages },
  { name: 'difficulty', label: 'Interview difficulty', options: placementDifficulty },
  { name: 'category', label: 'Interview type', options: ['Mixed', ...placementCategories] },
] as const;
type Summary = Pick<PlacementSession, 'id' | 'settings' | 'createdAt' | 'status'> & {
  feedbackAvailable: boolean;
};

export function PlacementPage() {
  const navigate = useNavigate(),
    [cursor, setCursor] = useState(''),
    sessions = useOwned<{ items: Summary[]; nextCursor: string | null }>(
      `/placement-sessions${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>(),
    request = useRef<{ signature: string; id: string } | null>(null),
    running = useRef(false);
  async function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (running.current) return;
    const body = placementSettingsSchema.parse(
      Object.fromEntries(new FormData(event.currentTarget)),
    );
    const signature = JSON.stringify(body);
    if (request.current?.signature !== signature)
      request.current = { signature, id: crypto.randomUUID() };
    running.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const session = await post<PlacementSession>(
        '/placement-sessions',
        body,
        'POST',
        request.current.id,
      );
      navigate(`/placement/${session.id}`);
    } catch (failure) {
      setError(failure);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      <h1>Placement preparation</h1>
      <section className="card">
        <h2>Set up a mock interview</h2>
        <p>
          Practise up to three questions and save your responses. AI feedback is optional after
          submission.
        </p>
        <form
          className="revision-form"
          onSubmit={(e) => {
            void start(e);
          }}
        >
          {settingsFields.map(({ name, label, options }) => (
            <label key={name}>
              {label}
              <select name={name} required>
                {options.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
            </label>
          ))}
          <ErrorNotice error={error} />
          <Button disabled={busy}>Start mock interview</Button>
        </form>
      </section>
      <section className="card">
        <h2>Saved interviews</h2>
        <ErrorNotice error={sessions.error} />
        {sessions.isPending && <p role="status">Loading interviews…</p>}
        {sessions.data?.items.length === 0 && <p>No interviews yet.</p>}
        {sessions.data?.items.map((session) => (
          <p key={session.id}>
            <Link to={`/placement/${session.id}`}>
              {session.settings.role} · {session.settings.category}
            </Link>
            {' · '}
            {session.status === 'draft'
              ? 'Draft'
              : session.feedbackAvailable
                ? 'Feedback available'
                : 'Submitted'}
            {' · '}
            <time dateTime={session.createdAt}>{session.createdAt.slice(0, 10)}</time>
          </p>
        ))}
        <div className="stack-actions">
          {cursor && (
            <Button variant="ghost" onClick={() => setCursor('')}>
              First interview page
            </Button>
          )}
          {sessions.data?.nextCursor && (
            <Button variant="outline" onClick={() => setCursor(sessions.data!.nextCursor!)}>
              Next interview page
            </Button>
          )}
        </div>
      </section>
    </>
  );
}

function Session({
  initial,
  reload,
}: {
  initial: PlacementSession;
  reload: () => Promise<unknown>;
}) {
  const [session, setSession] = useState(initial),
    [answers, setAnswers] = useState(() =>
      Object.fromEntries(initial.answers.map((a) => [a.questionId, a.text])),
    ),
    [consent, setConsent] = useState(false),
    [error, setError] = useState<unknown>(),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState(''),
    running = useRef(false);
  const path = `/placement-sessions/${session.id}`,
    settings: PlacementSettings = session.settings;

  async function update(action: 'save' | 'submit' | 'feedback') {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(undefined);
    setStatus('');
    try {
      const next =
        action === 'feedback'
          ? await post<PlacementSession>(`${path}/feedback`, { aiConsent: consent })
          : await post<PlacementSession>(
              action === 'submit' ? `${path}/submit` : path,
              {
                expectedRevision: session.revision,
                answers: session.questions.flatMap((q) =>
                  answers[q.id]?.trim() ? [{ questionId: q.id, text: answers[q.id] }] : [],
                ),
              },
              action === 'submit' ? 'POST' : 'PATCH',
            );
      setSession(next);
      setStatus(
        action === 'feedback'
          ? 'Interview feedback saved.'
          : action === 'submit'
            ? 'Interview submitted.'
            : 'Draft saved.',
      );
    } catch (failure) {
      setError(failure);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      <section className="card">
        <h2>{settings.role} mock interview</h2>
        <p>
          {settings.category} · {settings.difficulty} · {settings.experience}
        </p>
        <p>
          {settings.stack} · {settings.language}
        </p>
        <p>Write your answers or code as text. You can reopen a saved draft before submitting.</p>
        <form
          className="revision-form"
          onSubmit={(e) => {
            e.preventDefault();
            void update('submit');
          }}
        >
          {session.questions.map((question, index) => (
            <label key={question.id}>
              Question {index + 1} · {question.category}
              <span className="exam-text">{question.prompt}</span>
              <textarea
                aria-label={`Answer to question ${index + 1}`}
                rows={5}
                maxLength={4000}
                required
                readOnly={session.status === 'submitted'}
                disabled={busy}
                value={answers[question.id] ?? ''}
                onChange={(e) => setAnswers({ ...answers, [question.id]: e.target.value })}
              />
            </label>
          ))}
          {session.status === 'draft' && (
            <div className="stack-actions">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  void update('save');
                }}
              >
                Save interview draft
              </Button>
              <Button disabled={busy || session.questions.some((q) => !answers[q.id]?.trim())}>
                Submit interview
              </Button>
            </div>
          )}
        </form>
      </section>
      {session.status === 'submitted' && (
        <section className="card">
          <h2>Interview feedback</h2>
          {session.feedback ? (
            <>
              <p>
                AI coaching · {session.feedback.providerId} / {session.feedback.model}
              </p>
              <p>
                Use these observations to guide practice. Employment outcomes depend on the actual
                interview and hiring process.
              </p>
              <dl>
                {session.feedback.observations.map(({ dimension, comment }) => (
                  <div key={dimension}>
                    <dt>
                      <strong>{dimension}</strong>
                    </dt>
                    <dd className="exam-text">{comment}</dd>
                  </div>
                ))}
              </dl>
              <h3>Practice next</h3>
              <ul>
                {session.feedback.improvements.map((step, index) => (
                  <li className="exam-text" key={index}>
                    {step}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <p>
                <Link to="/settings/ai">Manage AI connection</Link>
              </p>
              <label className="check-option">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                I consent to send these responses and their interview settings to my saved AI
                provider for coaching.
              </label>
              <Button
                disabled={busy || !consent}
                onClick={() => {
                  void update('feedback');
                }}
              >
                Get AI interview feedback
              </Button>
            </>
          )}
        </section>
      )}
      <ErrorNotice error={error} />
      {!!error && session.status === 'draft' && (
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => {
            if (window.confirm('Reload the saved interview and discard changes in this tab?'))
              void reload();
          }}
        >
          Reload saved interview
        </Button>
      )}
      {status && <p role="status">{status}</p>}
    </>
  );
}
export function PlacementInterviewPage() {
  const { id = '' } = useParams(),
    query = useOwned<PlacementSession>(`/placement-sessions/${id}`);
  const [reloadKey, setReloadKey] = useState(0);
  return (
    <>
      <Link to="/placement">All interviews</Link>
      <h1>Mock interview</h1>
      <ErrorNotice error={query.error} />
      {query.isPending && <p role="status">Loading interview…</p>}
      {query.data && (
        <Session
          key={`${id}:${reloadKey}`}
          initial={query.data}
          reload={async () => {
            const refreshed = await query.refetch();
            if (refreshed.isSuccess) setReloadKey((old) => old + 1);
          }}
        />
      )}
    </>
  );
}
