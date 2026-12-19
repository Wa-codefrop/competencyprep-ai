import { MistakeImport } from '../revision/mistake-import';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  mentorModes,
  mentorStages,
  type MentorCreate,
  type MentorConsent,
  type MentorGenerate,
  type MentorSession,
  type MentorSessionSummary,
  type MemoryView,
  type MentorUsage,
} from '@competencyprep/contracts';
import { api } from '../../lib/api';
import { useSession } from '../../lib/session';
import { Button } from '../../components/ui/button';
import { useMemoryMaps } from '../memory/hooks';
import { useRoadmaps } from '../roadmaps/hooks';
import { MentorContent, MentorDiagram } from './content';
const initialConsent: MentorConsent = {
  external: false,
  preferences: false,
  memory: false,
  notes: false,
  conversation: false,
};
const modeLabels = {
  guided: 'Guided learning',
  flexible: 'Flexible learning',
  revision: 'Revision',
  examination: 'Examination',
  interview: 'Interview',
};
function ConsentFields({
  value,
  set,
  disabled = false,
}: {
  value: MentorConsent;
  set: (v: MentorConsent) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset disabled={disabled} className="mentor-consent">
      <legend>What may the mentor use?</legend>
      <p>
        Requests go to your saved AI provider and may incur its charges. Review its privacy and
        data-use terms. Your name, email and institution are excluded. Your messages and practical
        answer are sent when you request feedback. Objectives, selected topic, language and selected
        roadmap context are sent with each request.
      </p>
      {(
        [
          ['external', 'I consent to sending this lesson context to my saved provider.'],
          ['preferences', 'Include my learning preferences and objectives.'],
          [
            'memory',
            'Include relevant mastery, confidence, misconceptions and assessment summaries.',
          ],
          ['notes', 'Include up to 800 characters from my current topic notes.'],
          ['conversation', 'Include a generated conversation summary and recent lesson excerpts.'],
        ] as const
      ).map(([key, label]) => (
        <label className="checkbox-row" key={key}>
          <input
            type="checkbox"
            checked={value[key]}
            onChange={(e) =>
              set({
                ...value,
                [key]: e.target.checked,
                ...(key === 'memory' && !e.target.checked ? { notes: false } : {}),
              })
            }
            disabled={key === 'notes' && !value.memory}
          />
          <span>{label}</span>
        </label>
      ))}
      <p className="field-hint">
        No files are sent. Changing consent clears earlier derived conversation. Correcting or
        deleting included memory invalidates derived responses.
      </p>
    </fieldset>
  );
}
export function MentorPage() {
  const [search] = useSearchParams();
  const { user } = useSession(),
    maps = useMemoryMaps(),
    roadmaps = useRoadmaps(),
    navigate = useNavigate();
  const lessons = useQuery({
    queryKey: ['mentor-sessions', user?.uid],
    queryFn: () => api<MentorSessionSummary[]>('/mentor/sessions'),
  });
  const [mapId, setMapId] = useState(search.get('mapId') ?? ''),
    [topicId, setTopicId] = useState(search.get('topicId') ?? ''),
    [mode, setMode] = useState<MentorCreate['mode']>('flexible'),
    [language, setLanguage] = useState<MentorCreate['language']>('English'),
    [objective, setObjective] = useState(search.get('objective') ?? ''),
    [roadmapId, setRoadmapId] = useState(''),
    [consent, setConsent] = useState(initialConsent),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const selected = mapId || maps.data?.[0]?.id || '';
  const map = useQuery({
    queryKey: ['mentor-map', user?.uid, selected],
    queryFn: () => api<MemoryView>(`/memory-maps/${selected}`),
    enabled: !!selected,
  });
  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const value = await api<MentorSession>('/mentor/sessions', {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({
          mapId: selected,
          topicId,
          mode,
          language,
          objective,
          roadmapId: roadmapId || null,
          consent,
        }),
      });
      void navigate(`/mentor/${value.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start lesson.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p className="eyebrow">YOUR PERSONAL LEARNING SPACE</p>
      <div className="page-intro">
        <h1>Learn it. Explain it. Try it.</h1>
        <p>
          A mentor that starts with an everyday idea, then builds toward technical depth,
          examinations and interviews.
        </p>
      </div>
      <div className="mentor-layout">
        <section className="card">
          <h2>Start a lesson</h2>
          <p>
            Choose a topic from your learning memory. Saving a lesson makes no provider request.
          </p>
          {!maps.data?.length ? (
            <p>
              <Link to="/memory-maps">Create a learning memory map first</Link> to choose your
              curriculum and programme.
            </p>
          ) : (
            <form className="mentor-form" onSubmit={(e) => void create(e)}>
              <label>
                Learning map
                <select
                  value={selected}
                  onChange={(e) => {
                    setMapId(e.target.value);
                    setTopicId('');
                  }}
                >
                  {maps.data.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Topic
                <select required value={topicId} onChange={(e) => setTopicId(e.target.value)}>
                  <option value="">Choose a topic</option>
                  {map.data?.nodes
                    .filter((n) => n.kind === 'topic')
                    .map((n) => (
                      <option value={n.id} key={n.id}>
                        {n.name}
                      </option>
                    ))}
                </select>
              </label>
              <div className="mentor-form-row">
                <label>
                  Learning mode
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value as MentorCreate['mode'])}
                  >
                    {mentorModes.map((m) => (
                      <option key={m} value={m}>
                        {modeLabels[m]}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Explanation language
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as MentorCreate['language'])}
                  >
                    {['English', 'Urdu', 'Arabic', 'Spanish', 'French'].map((l) => (
                      <option key={l}>{l}</option>
                    ))}
                  </select>
                </label>
              </div>
              <p className="field-hint">
                Guided learning follows the application’s outline order and requires demonstrated
                mastery of earlier topics and prerequisites. This is a learning policy, not an
                official examination restriction. Flexible mode lets you explore freely; opening or
                finishing a lesson never grants mastery.
              </p>
              <label>
                Learning objective (optional)
                <textarea
                  maxLength={500}
                  value={objective}
                  onChange={(e) => setObjective(e.target.value)}
                />
              </label>
              <label>
                Roadmap context (optional)
                <select value={roadmapId} onChange={(e) => setRoadmapId(e.target.value)}>
                  <option value="">No roadmap context</option>
                  {roadmaps.data?.map((r) => (
                    <option value={r.id} key={r.id}>
                      {r.title}
                    </option>
                  ))}
                </select>
              </label>
              <ConsentFields value={consent} set={setConsent} />
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
              <Button disabled={busy || !topicId} type="submit">
                {busy ? 'Saving…' : 'Create lesson'}
              </Button>
            </form>
          )}
        </section>
        <aside className="mentor-side">
          <section className="card">
            <h2>Your saved lessons</h2>
            {lessons.error && <p role="alert">{lessons.error.message}</p>}
            {!lessons.data?.length ? (
              <p>Saved explanations will stay available when your AI provider is unavailable.</p>
            ) : (
              <ul className="mentor-saved">
                {lessons.data.map((l) => (
                  <li key={l.id}>
                    <Link to={`/mentor/${l.id}`}>{l.title}</Link>
                    <small>
                      {modeLabels[l.mode]} · {l.stage ? `Stage ${l.stage} of 5` : 'Ready to start'}
                    </small>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="card">
            <h2>A complete learning loop</h2>
            <ol>
              {mentorStages.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            <p>
              Generated explanations and practice are labelled. Source-backed curriculum outlines
              remain separate.
            </p>
            <Link to="/settings/ai">Choose your AI provider</Link>
          </section>
        </aside>
      </div>
    </>
  );
}
export function MentorLessonPage() {
  const { id = '' } = useParams(),
    { user } = useSession(),
    cache = useQueryClient();
  const lesson = useQuery({
    queryKey: ['mentor', user?.uid, id],
    queryFn: () => api<MentorSession>(`/mentor/sessions/${id}`),
    staleTime: 0,
    refetchOnWindowFocus: false,
  });
  if (lesson.isPending) return <p role="status">Opening your lesson…</p>;
  if (lesson.error) return <p role="alert">{lesson.error.message}</p>;
  return (
    <Lesson
      key={`${id}:${lesson.data.revision}`}
      value={lesson.data}
      save={(v) => cache.setQueryData(['mentor', user?.uid, id], v)}
      reload={() => void lesson.refetch()}
    />
  );
}
function Lesson({
  value: s,
  save,
  reload,
}: {
  value: MentorSession;
  save: (s: MentorSession) => void;
  reload: () => void;
}) {
  const navigate = useNavigate(),
    { user } = useSession(),
    cache = useQueryClient();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [targetLanguage, setTargetLanguage] = useState(s.language),
    [consent, setConsent] = useState(s.consent),
    [answers, setAnswers] = useState<number[]>([]),
    [practical, setPractical] = useState(''),
    [reportTurn, setReportTurn] = useState(''),
    [reportReason, setReportReason] = useState('incorrect'),
    [reportMessage, setReportMessage] = useState(''),
    [notice, setNotice] = useState(''),
    [confirmDelete, setConfirmDelete] = useState(false);
  const usage = useQuery({
    queryKey: ['mentor-usage', user?.uid],
    queryFn: () => api<MentorUsage>('/mentor/usage'),
  });
  async function change(path: string, body: unknown, method = 'POST', generate = false) {
    setBusy(true);
    setError('');
    try {
      const result = await api<MentorSession>(`/mentor/sessions/${s.id}${path}`, {
        method,
        headers: generate ? { 'Idempotency-Key': crypto.randomUUID() } : undefined,
        body: JSON.stringify(body),
      });
      save(result);
      void cache.invalidateQueries({ queryKey: ['mentor-usage', user?.uid] });
      void cache.invalidateQueries({ queryKey: ['mentor-sessions', user?.uid] });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The request failed.');
      void cache.invalidateQueries({ queryKey: ['mentor-usage', user?.uid] });
    } finally {
      setBusy(false);
    }
  }
  function generate(action: MentorGenerate['action']) {
    void change(
      '/generate',
      { expectedRevision: s.revision, action, message, targetLanguage },
      'POST',
      true,
    );
  }
  async function remove() {
    setBusy(true);
    setError('');
    try {
      await api(`/mentor/sessions/${s.id}`, {
        method: 'DELETE',
        body: JSON.stringify({ expectedRevision: s.revision }),
      });
      cache.removeQueries({ queryKey: ['mentor', user?.uid, s.id] });
      void cache.invalidateQueries({ queryKey: ['mentor-sessions', user?.uid] });
      void navigate('/mentor');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete lesson.');
    } finally {
      setBusy(false);
    }
  }
  const cp = s.checkpoint;
  return (
    <>
      <Link to="/mentor">All lessons</Link>
      <div className="page-intro mentor-intro">
        <p className="eyebrow">
          {modeLabels[s.mode]} · {s.language}
        </p>
        <h1>{s.title}</h1>
        <p>Start simple. Build understanding. Check what you can explain.</p>
      </div>
      <ol className="mentor-stages" aria-label="Lesson stages">
        {mentorStages.map((title, i) => (
          <li key={title} aria-current={s.stage === i + 1 ? 'step' : undefined}>
            <span aria-hidden="true">{i + 1 <= s.stage ? '✓' : '○'}</span>
            {title}
          </li>
        ))}
      </ol>
      {s.contextNotice && (
        <p className="notice" role="status">
          {s.contextNotice}
        </p>
      )}
      {error && (
        <div role="alert" className="form-error">
          <p>{error}</p>
          <p>
            Saved explanations remain below. A new generation request may use additional provider
            quota.
          </p>
          <Button variant="outline" onClick={reload}>
            Reload saved lesson
          </Button>
        </div>
      )}
      {s.stage === 5 && (
        <p className="notice">
          To update assessed learning memory, take an approved{' '}
          <Link to="/assessments">topic checkpoint</Link>. This lesson’s formative exercise provides
          practice feedback.
        </p>
      )}
      <div className="mentor-layout">
        <section className="mentor-reading" aria-label="Saved lesson responses">
          {!s.turns.length && (
            <div className="card mentor-start">
              <h2>Begin with something familiar</h2>
              <p>
                Your first explanation will use everyday language and a simple analogy. No
                background knowledge is assumed.
              </p>
              <Button disabled={busy || !s.consent.external} onClick={() => generate('next')}>
                {busy ? 'Requesting explanation…' : 'Start explanation'}
              </Button>
              {!s.consent.external && <p>Review the provider consent controls before starting.</p>}
            </div>
          )}
          {s.turns.map((t) => (
            <article className="card mentor-response" key={t.id}>
              <p className="mentor-response-label">
                AI-GENERATED · {t.stage === 6 ? 'FORMATIVE FEEDBACK' : mentorStages[t.stage - 1]} ·{' '}
                {t.providerId} / {t.model}
              </p>
              <h2>{t.title}</h2>
              <MentorContent text={t.markdown} />
              {t.diagram && <MentorDiagram diagram={t.diagram} />}
              {t.uncertainty && <p className="mentor-source-note">Uncertainty: {t.uncertainty}</p>}
              {!!t.citations.length && (
                <p className="mentor-source-note">
                  Outline references: {t.citations.join(', ')}. Explanations and questions are
                  generated.
                </p>
              )}
              <Button variant="outline" onClick={() => setReportTurn(t.id)}>
                Report this explanation
              </Button>
            </article>
          ))}
          {cp && (
            <section className="card">
              <h2>Try it yourself</h2>
              <p>
                Scenario practice · Answers appear after submission. Objective practice feedback
                never awards mastery; assessed practical grading is not available yet.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void change('/checkpoint', {
                    expectedRevision: s.revision,
                    answers,
                    practicalAnswer: practical,
                  });
                }}
              >
                <fieldset disabled={busy || !!cp.result}>
                  <legend>Scenario questions</legend>
                  {cp.questions.map((q, i) => (
                    <fieldset className="mentor-question" key={i}>
                      <legend>
                        {i + 1}. {q.question}
                      </legend>
                      {q.options.map((option, j) => (
                        <label className="checkbox-row" key={j}>
                          <input
                            type="radio"
                            required
                            name={`question-${i}`}
                            checked={(cp.result?.answers[i] ?? answers[i]) === j}
                            onChange={() =>
                              setAnswers((old) =>
                                Array.from({ length: cp.questions.length }, (_, k) =>
                                  k === i ? j : (old[k] ?? -1),
                                ),
                              )
                            }
                          />
                          <span>{option}</span>
                        </label>
                      ))}
                    </fieldset>
                  ))}
                  <label>
                    {cp.practical}
                    <textarea
                      required
                      maxLength={4000}
                      value={cp.result?.practicalAnswer ?? practical}
                      onChange={(e) => setPractical(e.target.value)}
                    />
                  </label>
                </fieldset>
                {!cp.result && (
                  <Button
                    type="submit"
                    disabled={
                      busy ||
                      answers.length !== cp.questions.length ||
                      answers.some((a) => a < 0) ||
                      !practical.trim()
                    }
                  >
                    Submit checkpoint
                  </Button>
                )}
              </form>
              {cp.result && <MistakeImport source={{ kind: 'mentor', id: s.id }} />}
              {cp.result && (
                <div role="status">
                  <h3>
                    {cp.result.correct} of {cp.result.total} scenario answers correct
                  </h3>
                  <p>
                    {cp.result.needsPractice
                      ? 'Let’s explain it differently and try fresh practice.'
                      : 'Good practice. Practical mastery still requires assessed evidence before guided progression.'}
                  </p>
                  <ol>
                    {cp.result.feedback.map((f, i) => (
                      <li key={i}>
                        <strong>{cp.questions[i]!.options[f.answerIndex]}</strong> — {f.explanation}
                      </li>
                    ))}
                  </ol>
                  <Button
                    disabled={busy || !s.consent.external}
                    onClick={() => generate('feedback')}
                  >
                    Feedback on my practical answer
                  </Button>
                  {cp.result.needsPractice && (
                    <Button
                      variant="outline"
                      disabled={busy || !s.consent.external}
                      onClick={() => generate('reteach')}
                    >
                      Explain differently and retry
                    </Button>
                  )}
                </div>
              )}
            </section>
          )}
          {s.stage > 0 && s.stage < 5 && (
            <section className="card mentor-controls">
              <h2>Make it click</h2>
              <label>
                What should the mentor focus on? (optional)
                <textarea
                  maxLength={500}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
              </label>
              <label>
                Follow-up language
                <select
                  value={targetLanguage}
                  onChange={(e) => setTargetLanguage(e.target.value as MentorCreate['language'])}
                >
                  {['English', 'Urdu', 'Arabic', 'Spanish', 'French'].map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
              </label>
              <div className="mentor-actions">
                {(
                  [
                    ['simpler', 'Explain more simply'],
                    ['technical', 'Go more technical'],
                    ['analogy', 'Another analogy'],
                    ['example', 'Another example'],
                    ['application', 'Real-life application'],
                    ['diagram', 'Visual diagram'],
                    ['code', 'Code demonstration'],
                    ['steps', 'Step by step'],
                    ['language', `Explain in ${targetLanguage}`],
                    ['practice', 'More practice'],
                    ['interview', 'Interview focus'],
                    ['examination', 'Examination focus'],
                    ['correction', 'Correct an error'],
                  ] as const
                ).map(([action, label]) => (
                  <Button
                    key={action}
                    variant="outline"
                    disabled={busy || !s.consent.external}
                    onClick={() => generate(action)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
              <Button disabled={busy || !s.consent.external} onClick={() => generate('next')}>
                {busy ? 'Requesting response…' : `Continue to ${mentorStages[s.stage]}`}
              </Button>
            </section>
          )}
          {!!s.practiceHistory.length && (
            <section className="card">
              <h2>Earlier practice</h2>
              <ul>
                {s.practiceHistory.map((p, i) => (
                  <li key={i}>
                    {p.result?.correct} of {p.result?.total} scenario answers correct · formative
                    practice only.
                  </li>
                ))}
              </ul>
            </section>
          )}
          {busy && <p role="status">Working on your request. Please keep this lesson open.</p>}
        </section>
        <aside className="mentor-side">
          <section className="card">
            <h2>Lesson context</h2>
            <p>{s.objective || 'Build understanding of this topic.'}</p>
            <p>
              Memory map{' '}
              <Link to={`/memory-maps/${s.mapId}?topic=${encodeURIComponent(s.topicId)}`}>
                View topic and learning evidence
              </Link>
            </p>
            <p>
              Generated explanations can be mistaken. Report problems and compare with the source
              outline.
            </p>
            <details>
              <summary>Review or withdraw consent</summary>
              <ConsentFields value={consent} set={setConsent} disabled={busy} />
              <Button
                disabled={busy}
                onClick={() =>
                  void change('/consent', { expectedRevision: s.revision, consent }, 'PUT')
                }
              >
                Save consent and clear conversation
              </Button>
            </details>
          </section>
          <section className="card">
            <h2>Today’s mentor usage</h2>
            {usage.data ? (
              <>
                <p>
                  {usage.data.requests} / {usage.data.limitRequests} requests
                </p>
                <p>
                  {usage.data.chargedTokens.toLocaleString()} /{' '}
                  {usage.data.limitTokens.toLocaleString()} charged or conservatively reserved
                  tokens
                </p>
                <p className="field-hint">
                  UTC day: {usage.data.day}. Failed or ambiguous provider calls retain a
                  conservative charge. Provider invoices may use different accounting.
                </p>
              </>
            ) : (
              <p>{usage.error?.message ?? 'Loading usage…'}</p>
            )}
            <Link to="/settings/ai">Provider connection settings</Link>
          </section>
          <section className="card">
            <h2>Private conversation</h2>
            <p>
              Delete this lesson to remove its saved responses, summary, checkpoint answers and
              error reports. Content-free usage records remain.
            </p>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={confirmDelete}
                onChange={(e) => setConfirmDelete(e.target.checked)}
              />
              <span>I want to delete this saved lesson.</span>
            </label>
            <Button
              variant="outline"
              disabled={busy || !confirmDelete}
              onClick={() => void remove()}
            >
              Delete lesson
            </Button>
          </section>
        </aside>
      </div>
      {reportTurn && (
        <section className="card" aria-label="Report an explanation">
          <h2>Report an explanation</h2>
          <p>
            Your report is stored privately with this lesson. It does not claim a staff review has
            occurred. You can also request a correction.
          </p>
          <label>
            Issue type
            <select value={reportReason} onChange={(e) => setReportReason(e.target.value)}>
              {['incorrect', 'unsafe', 'unclear', 'source'].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <label>
            Describe the issue
            <textarea
              maxLength={500}
              value={reportMessage}
              onChange={(e) => setReportMessage(e.target.value)}
            />
          </label>
          <Button
            disabled={busy}
            onClick={() => {
              void change('/reports', {
                expectedRevision: s.revision,
                turnId: reportTurn,
                reason: reportReason,
                message: reportMessage,
              });
              setNotice('Report submitted privately.');
            }}
          >
            Save report
          </Button>
          <Button variant="outline" onClick={() => setReportTurn('')}>
            Cancel report
          </Button>
        </section>
      )}
      {notice && <p role="status">{notice}</p>}
    </>
  );
}
