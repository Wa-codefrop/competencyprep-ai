import { FreshPractice } from './fresh-practice';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  programmeSchema,
  type AssessmentBankMetadata,
  type CheckpointMetadata,
  type MemoryMap,
} from '@competencyprep/contracts';
import { Button } from '../../components/ui/button';
import { useOwned, post, ErrorNotice, type Page } from './shared';
function Cursor({ cursor, next }: { cursor: string | null; next: (c: string) => void }) {
  return cursor ? (
    <Button variant="outline" onClick={() => next(cursor)}>
      Next page
    </Button>
  ) : null;
}

export function AssessmentsPage() {
  const [bankCursor, setBankCursor] = useState(''),
    [checkpointCursor, setCheckpointCursor] = useState(''),
    [historyCursor, setHistoryCursor] = useState(''),
    [sessionCursor, setSessionCursor] = useState('');
  const banks = useOwned<Page<AssessmentBankMetadata>>(
      `/assessment-banks?limit=20${bankCursor ? `&cursor=${bankCursor}` : ''}`,
    ),
    checkpoints = useOwned<Page<CheckpointMetadata>>(
      `/checkpoint-versions?limit=20${checkpointCursor ? `&cursor=${checkpointCursor}` : ''}`,
    ),
    maps = useOwned<MemoryMap[]>('/memory-maps'),
    history = useOwned<
      Page<{ id: string; title: string; status: string; objectivePercentage: number | null }>
    >(`/assessment-attempts?limit=20${historyCursor ? `&cursor=${historyCursor}` : ''}`),
    sessions = useOwned<Page<{ id: string; status: string; objectivePercentage: number | null }>>(
      `/checkpoint-sessions?limit=20${sessionCursor ? `&cursor=${sessionCursor}` : ''}`,
    ),
    tasks = useOwned<{ id: string; version: string; title: string }[]>('/prompt-tasks'),
    prompts = useOwned<{ id: string; title: string; status: string }[]>('/prompt-attempts');
  const [error, setError] = useState<unknown>(),
    [busy, setBusy] = useState(false),
    navigate = useNavigate();
  async function start(e: FormEvent<HTMLFormElement>, kind: 'practice' | 'checkpoint' | 'prompt') {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    const f = new FormData(e.currentTarget);
    try {
      let result: { id: string };
      if (kind === 'practice') {
        const [id, version] = String(f.get('bank')).split('/'),
          mode = String(f.get('mode'));
        const body =
          mode === 'nsct-part-a-practice'
            ? {
                bank: { id, version },
                mode,
                programme: f.get('programme'),
                questionCount: Number(f.get('count')),
              }
            : mode === 'legacy-weighted-mock'
              ? {
                  bank: { id, version },
                  mode,
                  durationMinutes: Number(f.get('minutes')),
                  wrongAnswerPenaltyBps: Number(f.get('penalty')),
                }
              : {
                  bank: { id, version },
                  mode,
                  questionCount: Number(f.get('count')),
                  durationMinutes: Number(f.get('minutes')),
                  wrongAnswerPenaltyBps: Number(f.get('penalty')),
                };
        result = await post<{ id: string }>('/assessment-attempts', body);
      } else if (kind === 'checkpoint') {
        const [id, version] = String(f.get('checkpoint')).split('/');
        result = await post<{ id: string }>('/checkpoint-sessions', {
          checkpoint: { id, version },
          memoryMapId: f.get('map'),
        });
      } else {
        const [id, version] = String(f.get('task')).split('/');
        result = await post('/prompt-attempts', { task: { id, version } });
      }
      navigate(`/assessments/${kind}/${result.id}`);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p className="eyebrow">PRACTISE AND DEMONSTRATE</p>
      <h1>Assessments</h1>
      <p className="page-intro">
        Build a fresh set, take a reviewed paper or practise writing a prompt.
      </p>
      <ErrorNotice
        error={
          error ??
          banks.error ??
          checkpoints.error ??
          history.error ??
          sessions.error ??
          tasks.error ??
          prompts.error
        }
      />
      <FreshPractice />
      <div className="assessment-grid">
        <section className="card">
          <h2>Timed practice and mocks</h2>
          <p>
            These fixed banks can repeat questions. NSCT Part A uses 50–70 questions, 120 minutes
            and no negative marking. Historical mocks use their separate 100-question subject
            allocation. Practice does not award mastery.
          </p>
          {banks.isPending ? (
            <p role="status">Loading reviewed banks…</p>
          ) : !banks.data?.items.length ? (
            <p>No reviewed bank is available on this page. An assessment publisher can add one.</p>
          ) : (
            <form onSubmit={(e) => void start(e, 'practice')}>
              <label>
                Question bank
                <select name="bank" required>
                  {banks.data.items.map((b) => (
                    <option key={`${b.id}/${b.version}`} value={`${b.id}/${b.version}`}>
                      {b.title} · {b.version} · {b.questionCount} items
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Paper mode
                <select name="mode">
                  <option value="practice">Custom practice</option>
                  <option value="diagnostic">Optional objective diagnostic</option>
                  <option value="nsct-part-a-practice">NSCT 2027 Part A</option>
                  <option value="legacy-weighted-mock">Historical 100-question mock</option>
                </select>
              </label>
              <label>
                Programme (NSCT)
                <select name="programme">
                  {programmeSchema.options.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </label>
              <label>
                Question count (practice / NSCT)
                <input name="count" type="number" min="1" max="70" defaultValue="60" required />
              </label>
              <label>
                Minutes (custom / historical)
                <input name="minutes" type="number" min="1" max="180" defaultValue="120" required />
              </label>
              <label>
                Wrong-answer penalty in basis points (custom / historical only)
                <input name="penalty" type="number" min="0" max="10000" defaultValue="0" required />
              </label>
              <Button disabled={busy}>Start timed paper</Button>
            </form>
          )}
          <Cursor cursor={banks.data?.nextCursor ?? null} next={setBankCursor} />
        </section>
        <section className="card">
          <h2>Topic checkpoint</h2>
          <p>
            Objective and practical work are both required. Approved memory policy, scored revision,
            consistency and prerequisites determine mastery. Retaking a completed checkpoint
            supplies scored revision using the lower objective/practical percentage.
          </p>
          {checkpoints.data?.items.length && maps.data?.length ? (
            <form onSubmit={(e) => void start(e, 'checkpoint')}>
              <label>
                Approved checkpoint
                <select name="checkpoint">
                  {checkpoints.data.items.map((c) => (
                    <option key={`${c.id}/${c.version}`} value={`${c.id}/${c.version}`}>
                      {c.topicId} · {c.id}/{c.version} · {c.durationMinutes} min
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Learning memory map
                <select name="map">
                  {maps.data.map((m) => (
                    <option value={m.id} key={m.id}>
                      {m.title}
                    </option>
                  ))}
                </select>
              </label>
              <Button disabled={busy}>Start checkpoint</Button>
            </form>
          ) : (
            <p>
              Choose an approved checkpoint and create its matching{' '}
              <Link to="/memory-maps">learning memory map</Link> first.
            </p>
          )}
          <Cursor cursor={checkpoints.data?.nextCursor ?? null} next={setCheckpointCursor} />
        </section>
        <section className="card">
          <h2>Prompt-writing practice</h2>
          <p>
            One 30-minute task, marked separately out of 100. Write in English without AI or
            internet assistance. AI features are blocked on the server while writing; this browser
            cannot certify a locked examination environment. The expected 300–600 words are guidance
            and do not earn length marks.
          </p>
          {tasks.data?.length ? (
            <form onSubmit={(e) => void start(e, 'prompt')}>
              <label>
                Reviewed prompt task
                <select name="task">
                  {tasks.data.map((t) => (
                    <option key={`${t.id}/${t.version}`} value={`${t.id}/${t.version}`}>
                      {t.title} · {t.version}
                    </option>
                  ))}
                </select>
              </label>
              <Button disabled={busy}>Begin prompt writing</Button>
            </form>
          ) : (
            <p>No reviewed prompt task is available yet.</p>
          )}
        </section>
      </div>
      <section className="card">
        <h2>Paper history and comparison</h2>
        <p>
          Compare equivalent bank versions and modes. An unfinished practical evaluation is not a
          zero score.
        </p>
        <table>
          <caption>Saved timed papers</caption>
          <thead>
            <tr>
              <th>Paper</th>
              <th>Status</th>
              <th>Objective %</th>
            </tr>
          </thead>
          <tbody>
            {history.data?.items.map((a) => (
              <tr key={a.id}>
                <td>
                  <Link to={`/assessments/practice/${a.id}`}>{a.title}</Link>
                </td>
                <td>{a.status}</td>
                <td>{a.objectivePercentage ?? 'Pending'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Cursor cursor={history.data?.nextCursor ?? null} next={setHistoryCursor} />
        <h3>Checkpoint history</h3>
        <ul>
          {sessions.data?.items.map((s) => (
            <li key={s.id}>
              <Link to={`/assessments/checkpoint/${s.id}`}>Checkpoint {s.id.slice(0, 8)}</Link> ·{' '}
              {s.status} · objective {s.objectivePercentage ?? 'pending'}%
            </li>
          ))}
        </ul>
        <Cursor cursor={sessions.data?.nextCursor ?? null} next={setSessionCursor} />
        <h3>Prompt history</h3>
        <ul>
          {prompts.data?.map((p) => (
            <li key={p.id}>
              <Link to={`/assessments/prompt/${p.id}`}>{p.title}</Link> · {p.status}
            </li>
          ))}
        </ul>
      </section>
      <Link to="/assessments/admin">Assessment publishing and review</Link>
    </>
  );
}
