import { useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { RapidFireTopic } from '@competencyprep/contracts';
import { Button } from '../../components/ui/button';
import { post, ErrorNotice } from '../assessments/shared';
import { useRevisionQuery } from './hooks';

type Bank = {
  id: string;
  version: string;
  title: string;
  curriculum: RapidFireTopic['curriculum'];
};

export function RapidFire({ topic, label }: { topic?: RapidFireTopic; label?: string }) {
  const navigate = useNavigate(),
    [cursor, setCursor] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>(),
    request = useRef<{ signature: string; key: string } | null>(null),
    running = useRef(false),
    banks = useRevisionQuery<{ items: Bank[]; nextCursor: string | null }>(
      `/assessment-banks?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
    ),
    eligible = banks.data?.items.filter(
      (b) =>
        !topic ||
        (b.curriculum.id === topic.curriculum.id &&
          b.curriculum.version === topic.curriculum.version),
    );
  async function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (running.current) return;
    const form = new FormData(event.currentTarget),
      [id, version] = String(form.get('bank')).split('/');
    const body = {
      bank: { id, version },
      mode: 'rapid-fire',
      questionCount: Number(form.get('count')),
      ...(topic ? { topic } : {}),
    };
    const signature = JSON.stringify(body);
    if (request.current?.signature !== signature)
      request.current = { signature, key: crypto.randomUUID() };
    running.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const attempt = await post<{ id: string }>(
        '/assessment-attempts',
        body,
        'POST',
        request.current.key,
      );
      navigate(`/assessments/practice/${attempt.id}`);
    } catch (failure) {
      setError(failure);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return (
    <section className="card">
      <h2>Exam rapid-fire</h2>
      <p>
        Answer up to ten objective questions from a reviewed bank, with one minute per question.
      </p>
      {label && <p className="exam-text">Focus topic: {label}</p>}
      <ErrorNotice error={error ?? banks.error} />
      {banks.isPending && <p role="status">Loading reviewed banks…</p>}
      {eligible?.length ? (
        <form
          className="revision-form"
          onSubmit={(event) => {
            void start(event);
          }}
        >
          <label>
            Rapid-fire question bank
            <select name="bank" required>
              {eligible.map((b) => (
                <option key={`${b.id}/${b.version}`} value={`${b.id}/${b.version}`}>
                  {b.title} · {b.version}
                </option>
              ))}
            </select>
          </label>
          <label>
            Rapid-fire question count
            <input name="count" type="number" min={1} max={10} defaultValue={5} required />
          </label>
          <Button disabled={busy}>Start rapid-fire</Button>
        </form>
      ) : (
        banks.data && <p>No matching reviewed bank on this page.</p>
      )}
      <div className="stack-actions">
        {cursor && (
          <Button variant="ghost" disabled={busy} onClick={() => setCursor('')}>
            First bank page
          </Button>
        )}
        {banks.data?.nextCursor && (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => setCursor(banks.data!.nextCursor!)}
          >
            Next bank page
          </Button>
        )}
      </div>
    </section>
  );
}
