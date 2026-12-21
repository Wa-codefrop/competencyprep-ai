import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { useRevisionAction, useRevisionQuery } from './hooks';
import { MistakeImport } from './mistake-import';
import { RapidFire } from './rapid-fire';
import type { RapidFireTopic } from '@competencyprep/contracts';
import { MistakePracticePanel } from './mistake-practice';
import type { ImportedMistake, MistakePractice, MistakeSourceRef } from '@competencyprep/contracts';

function ImportSource() {
  const [kind, setKind] = useState<Exclude<MistakeSourceRef['kind'], 'mentor'>>('practice'),
    [id, setId] = useState(''),
    [cursor, setCursor] = useState(''),
    endpoint = kind === 'practice' ? '/assessment-attempts' : '/checkpoint-sessions',
    query = useRevisionQuery<{
      items: { id: string; title?: string; status: string; submittedAt: string | null }[];
      nextCursor: string | null;
    }>(`${endpoint}?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
  return (
    <section className="card">
      <h2>Import assessment mistakes</h2>
      <p>
        Choose one of your submitted papers. This imports recorded objective misses only. Practical
        feedback can be saved from its evaluation. Import formative misses from your mentor lesson.
      </p>
      <div className="revision-form">
        <label>
          Assessment source
          <select
            value={kind}
            onChange={(e) => {
              setKind(e.target.value as typeof kind);
              setId('');
              setCursor('');
            }}
          >
            <option value="practice">Practice / mock / diagnostic paper</option>
            <option value="checkpoint">Approved topic checkpoint</option>
          </select>
        </label>
        <label>
          Submitted paper
          <select value={id} onChange={(e) => setId(e.target.value)}>
            <option value="">Choose a submitted paper</option>
            {query.data?.items
              .filter((x) => x.status === 'submitted')
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.title || 'Topic checkpoint'} · {x.submittedAt?.slice(0, 10)} ·{' '}
                  {x.id.slice(0, 8)}
                </option>
              ))}
          </select>
        </label>
        {query.error && <p role="alert">{query.error.message}</p>}
        {query.data && !query.data.items.some((x) => x.status === 'submitted') && (
          <p>No submitted papers on this page. Submit an assessment or check the next page.</p>
        )}
        <div className="stack-actions">
          {cursor && (
            <Button
              variant="ghost"
              onClick={() => {
                setCursor('');
                setId('');
              }}
            >
              First source page
            </Button>
          )}
          {query.data?.nextCursor && (
            <Button
              variant="outline"
              onClick={() => {
                setCursor(query.data!.nextCursor!);
                setId('');
              }}
            >
              Next source page
            </Button>
          )}
        </div>
      </div>
      {id && <MistakeImport key={`${kind}:${id}`} source={{ kind, id }} />}
    </section>
  );
}
function Entry({ value, started }: { value: ImportedMistake; started: () => void }) {
  const [note, setNote] = useState(value.annotation.note),
    [bookmarked, setBookmarked] = useState(value.annotation.bookmarked),
    [baseRevision, setBaseRevision] = useState(value.revision),
    action = useRevisionAction(),
    s = value.snapshot,
    response = (ids: string[]) =>
      ids.map((id) => s.question.options.find((o) => o.id === id)?.text).join(', ') || 'Unanswered';
  return (
    <article className="card revision-material">
      <h3 className="exam-text">{s.question.prompt}</h3>
      <p>
        {s.courseTitle} · {s.topicTitle}
      </p>
      <p>
        Original result: {s.original.outcome} · {s.source.submittedAt.slice(0, 10)}
      </p>
      <p>
        <Link
          to={
            s.source.kind === 'mentor'
              ? `/mentor/${s.source.id}`
              : `/assessments/${s.source.kind}/${s.source.id}`
          }
        >
          {s.source.kind === 'mentor'
            ? 'Review original mentor lesson'
            : 'Review original assessment'}
        </Link>
      </p>
      <details>
        <summary>Original answer and explanation</summary>
        <p>Your original response: {response(s.original.selectedOptionIds)}</p>
        <p>Correct response: {response(s.original.correctOptionIds)}</p>
        <p className="exam-text">{s.original.explanation}</p>
      </details>
      <p>
        {value.practice.attempts} completed retries · {value.practice.correct} correct · Latest
        retry: {value.practice.lastOutcome ?? 'Not practised'}
      </p>
      <label>
        My correction note
        <textarea maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <label className="check-option">
        <input
          type="checkbox"
          checked={bookmarked}
          onChange={(e) => setBookmarked(e.target.checked)}
        />
        Bookmark this recorded mistake
      </label>
      <div className="stack-actions">
        <Button
          variant="outline"
          disabled={action.busy}
          onClick={() => {
            void action
              .run(
                `/mistakes/${value.id}`,
                'PATCH',
                { expectedRevision: baseRevision, annotation: { note, bookmarked } },
                'Your correction note was saved.',
              )
              .then((saved) => {
                if (saved) setBaseRevision(baseRevision + 1);
              });
          }}
        >
          Save correction note
        </Button>
        {baseRevision !== value.revision && (
          <Button
            variant="ghost"
            disabled={action.busy}
            onClick={() => {
              setNote(value.annotation.note);
              setBookmarked(value.annotation.bookmarked);
              setBaseRevision(value.revision);
            }}
          >
            Reload saved correction
          </Button>
        )}
        <Button
          disabled={action.busy}
          onClick={() => {
            void action
              .run(
                '/mistake-practice',
                'POST',
                { mistakeId: value.id },
                'Practice is ready above. Resume the question retry.',
              )
              .then((saved) => {
                if (saved) started();
              });
          }}
        >
          Practice this question
        </Button>
      </div>
      {action.error && <p role="alert">{action.error}</p>}
      {action.notice && <p role="status">{action.notice}</p>}
    </article>
  );
}
function Priorities({ focus }: { focus: (topic: RapidFireTopic, label: string) => void }) {
  const query = useRevisionQuery<{
    items: {
      curriculum: { id: string; version: string };
      courseId: string;
      topicId: string;
      courseTitle: string;
      topicTitle: string;
      recordedMisses: number;
      awaitingCorrectRetry: number;
    }[];
    basis: string;
  }>('/mistake-priorities');
  return (
    <section className="card">
      <h2>Practice priorities</h2>
      <p>{query.data?.basis}</p>
      {query.error && <p role="alert">{query.error.message}</p>}
      {query.data?.items.map((row) => (
        <div key={JSON.stringify([row.curriculum, row.courseId, row.topicId])}>
          <p className="exam-text">
            {row.courseTitle} · {row.topicTitle} · {row.awaitingCorrectRetry} recorded misses
            awaiting a correct retry of {row.recordedMisses} imported
          </p>
          <Button
            variant="outline"
            onClick={() =>
              focus(
                { curriculum: row.curriculum, courseId: row.courseId, topicId: row.topicId },
                row.topicTitle,
              )
            }
          >
            Focus rapid-fire on this topic
          </Button>
        </div>
      ))}
      {query.data?.items.length === 0 && <p>No imported misses to prioritize yet.</p>}
    </section>
  );
}
function PracticeHistory({ select }: { select: (id: string) => void }) {
  const [cursor, setCursor] = useState(''),
    query = useRevisionQuery<{
      items: { id: string; startedAt: string; status: string; outcome: string | null }[];
      nextCursor: string | null;
    }>(`/mistake-practice/history${cursor ? `?cursor=${cursor}` : ''}`);
  return (
    <section className="card">
      <h2>Retry history</h2>
      {query.error && <p role="alert">{query.error.message}</p>}
      {query.data?.items.map((row) => (
        <p key={row.id}>
          {row.startedAt.slice(0, 10)} · {row.status} {row.outcome ?? ''}{' '}
          <Button variant="ghost" onClick={() => select(row.id)}>
            Review retry {row.id.slice(0, 8)}
          </Button>
        </p>
      ))}
      {query.data?.items.length === 0 && <p>No retries yet.</p>}
      <div className="stack-actions">
        {cursor && (
          <Button variant="ghost" onClick={() => setCursor('')}>
            First retry page
          </Button>
        )}
        {query.data?.nextCursor && (
          <Button variant="outline" onClick={() => setCursor(query.data!.nextCursor!)}>
            Next retry page
          </Button>
        )}
      </div>
    </section>
  );
}
export function MistakeNotebook() {
  const [q, setQ] = useState(''),
    [status, setStatus] = useState(''),
    [bookmarked, setBookmarked] = useState(false),
    [cursor, setCursor] = useState(''),
    [selected, setSelected] = useState<string | null>(null),
    [focus, setFocus] = useState<{ topic: RapidFireTopic; label: string } | null>(null),
    active = useRevisionQuery<MistakePractice | null>('/mistake-practice/active'),
    params = new URLSearchParams({
      ...(q ? { q } : {}),
      ...(status ? { practiceStatus: status } : {}),
      ...(bookmarked ? { bookmarked: 'true' } : {}),
      ...(cursor ? { cursor } : {}),
    }),
    query = useRevisionQuery<{ items: ImportedMistake[]; nextCursor: string | null }>(
      `/mistakes?${params}`,
    ),
    shown = selected ?? active.data?.id;
  return (
    <>
      <ImportSource />
      {active.error && <p role="alert">{active.error.message}</p>}
      {active.data && selected && selected !== active.data.id && (
        <Button variant="outline" onClick={() => setSelected(null)}>
          Resume current retry
        </Button>
      )}
      {shown && (
        <MistakePracticePanel
          key={shown}
          id={shown}
          retain={() => setSelected(shown)}
          close={() => setSelected(null)}
        />
      )}
      <section className="card">
        <h2>Assessment mistake notebook</h2>
        <p>
          Server-recorded objective misses stay separate from your personal mistake notes. Retry
          success is practice evidence, not mastery.
        </p>
        <div className="revision-filters">
          <label>
            Search recorded mistakes
            <input
              type="search"
              maxLength={120}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setCursor('');
              }}
            />
          </label>
          <label>
            Retry status
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setCursor('');
              }}
            >
              <option value="">All entries</option>
              <option value="unpracticed">Not retried</option>
              <option value="needs-practice">Needs practice</option>
              <option value="answered-correctly">Latest retry correct</option>
            </select>
          </label>
          <label className="check-option">
            <input
              type="checkbox"
              checked={bookmarked}
              onChange={(e) => {
                setBookmarked(e.target.checked);
                setCursor('');
              }}
            />
            Bookmarked mistakes only
          </label>
        </div>
        {query.isPending && <p role="status">Loading recorded mistakes…</p>}
        {query.error && <p role="alert">{query.error.message}</p>}
        {query.data?.items.length === 0 && <p>No recorded mistakes match these filters.</p>}
        <div className="stack-actions">
          {cursor && (
            <Button variant="ghost" onClick={() => setCursor('')}>
              First notebook page
            </Button>
          )}
          {query.data?.nextCursor && (
            <Button variant="outline" onClick={() => setCursor(query.data!.nextCursor!)}>
              Next notebook page
            </Button>
          )}
        </div>
      </section>
      {query.data?.items.map((row) => (
        <Entry key={row.id} value={row} started={() => setSelected(null)} />
      ))}
      <Priorities focus={(topic, label) => setFocus({ topic, label })} />
      {focus && (
        <Button variant="ghost" onClick={() => setFocus(null)}>
          Clear rapid-fire topic
        </Button>
      )}
      <RapidFire key={JSON.stringify(focus?.topic)} topic={focus?.topic} label={focus?.label} />
      <PracticeHistory select={setSelected} />
    </>
  );
}
