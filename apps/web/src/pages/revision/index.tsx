import { StudyReminders } from './study-reminders';
import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Generations } from './generations';
import { MistakeNotebook } from './mistakes';
import { Button } from '../../components/ui/button';
import { Materials } from './materials';
import {
  useRevisionAction,
  useRevisionQuery,
  type RevisionQueue,
  type StudyMaterial,
  type RevisionSettings,
  type RevisionNotification,
} from './hooks';
import type { RevisionRating } from '@competencyprep/contracts';

function DueCard({ material }: { material: StudyMaterial }) {
  const [revealed, setRevealed] = useState(false),
    action = useRevisionAction();
  return (
    <article className="card">
      <p className="eyebrow">DAILY FLASHCARD</p>
      <h3 className="exam-text">{material.title}</h3>
      <p>
        {material.subject || 'No subject'} · Due {material.schedule!.dueOn}
      </p>
      {!revealed ? (
        <Button onClick={() => setRevealed(true)}>Show answer</Button>
      ) : (
        <>
          <p className="exam-text">{material.body}</p>
          <p>How well did you recall it? This is a self-report, not an assessed score.</p>
          <div className="stack-actions">
            {(['again', 'hard', 'good', 'easy'] as RevisionRating[]).map((rating) => (
              <Button
                key={rating}
                disabled={action.busy}
                variant="outline"
                onClick={() => {
                  void action.run(
                    `/revision/${material.id}/review`,
                    'POST',
                    { expectedRevision: material.revision, rating },
                    'Review saved.',
                  );
                }}
              >
                {rating === 'again'
                  ? 'Again'
                  : rating === 'hard'
                    ? 'Hard'
                    : rating === 'good'
                      ? 'Good'
                      : 'Easy'}
              </Button>
            ))}
          </div>
        </>
      )}
      {action.error && <p role="alert">{action.error}</p>}
    </article>
  );
}
function Queue() {
  const [historyCursor, setHistoryCursor] = useState('');
  const queue = useRevisionQuery<RevisionQueue>('/revision'),
    history = useRevisionQuery<{
      items: { id: string; reviewedOn: string; rating: string; dueOn: string }[];
      nextCursor: string | null;
    }>(`/revision-history${historyCursor ? `?cursor=${historyCursor}` : ''}`);
  return (
    <>
      <section className="card">
        <h2>Daily revision queue</h2>
        {queue.isPending && <p role="status">Loading due flashcards…</p>}
        {queue.error && <p role="alert">{queue.error.message}</p>}
        {queue.data && (
          <>
            <p>
              {queue.data.today} · {queue.data.timeZone}
            </p>
            <p role="status">
              {queue.data.dueCount} {queue.data.dueCount === 1 ? 'flashcard' : 'flashcards'} due
            </p>
            <p className="muted">
              Suggested intervals: 1, 3, 7, 14 and 30 days. Again restarts the sequence; Hard
              shortens it and Easy moves ahead. Missed cards remain due.
            </p>
            {!queue.data.dueCount && (
              <p>You’re up to date. Add flashcards or return on their next due date.</p>
            )}
          </>
        )}
      </section>
      {queue.data?.items[0] && (
        <DueCard
          key={`${queue.data.items[0].id}:${queue.data.items[0].revision}`}
          material={queue.data.items[0]}
        />
      )}
      <section className="card">
        <h2>Review history</h2>
        <p className="muted">
          Your previous self-reported practice reviews. Use the page controls to see more.
        </p>
        {history.error && <p role="alert">{history.error.message}</p>}
        {history.data?.items.map((r) => (
          <p key={r.id}>
            {r.reviewedOn} · {r.rating} · Next due {r.dueOn}
          </p>
        ))}
        {history.data?.items.length === 0 && <p>No flashcard reviews yet.</p>}
        <div className="stack-actions">
          {historyCursor && (
            <Button variant="ghost" onClick={() => setHistoryCursor('')}>
              First history page
            </Button>
          )}
          {history.data?.nextCursor && (
            <Button variant="outline" onClick={() => setHistoryCursor(history.data!.nextCursor!)}>
              Next history page
            </Button>
          )}
        </div>
      </section>
    </>
  );
}
function ReminderSettings({ settings }: { settings: RevisionSettings }) {
  const [timeZone, setTimeZone] = useState(settings.timeZone),
    [enabled, setEnabled] = useState(settings.remindersEnabled),
    action = useRevisionAction();
  async function save(e: FormEvent) {
    e.preventDefault();
    await action.run(
      '/me/revision-settings',
      'PUT',
      { expectedRevision: settings.revision, settings: { timeZone, remindersEnabled: enabled } },
      'Revision preferences saved.',
    );
  }
  return (
    <form
      className="revision-form"
      onSubmit={(e) => {
        void save(e);
      }}
    >
      <label>
        Revision timezone
        <input
          required
          maxLength={80}
          list="revision-zones"
          value={timeZone}
          onChange={(e) => setTimeZone(e.target.value)}
        />
      </label>
      <datalist id="revision-zones">
        <option value="Asia/Karachi" />
        <option value="UTC" />
        <option value="America/New_York" />
        <option value="Europe/London" />
      </datalist>
      <label className="check-option">
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
        Enable in-app revision reminders
      </label>
      <p className="muted">
        Use Check due reminders to create a reminder for due cards. At most one per local date and
        at least 20 hours apart. No background, email or push delivery is enabled.
      </p>
      {action.error && <p role="alert">{action.error}</p>}
      <Button disabled={action.busy}>Save revision preferences</Button>
    </form>
  );
}
function Reminders() {
  const settings = useRevisionQuery<RevisionSettings>('/me/revision-settings'),
    notes = useRevisionQuery<RevisionNotification[]>('/notifications'),
    action = useRevisionAction();
  return (
    <section className="card">
      <h2>Revision reminders</h2>
      {settings.data && (
        <>
          <p role="status">
            Current timezone: {settings.data.timeZone} · Reminders{' '}
            {settings.data.remindersEnabled ? 'enabled' : 'disabled'}
          </p>
          <ReminderSettings key={settings.data.revision} settings={settings.data} />
        </>
      )}
      {settings.error && <p role="alert">{settings.error.message}</p>}
      <Button
        className="revision-reminder-check"
        variant="outline"
        disabled={action.busy}
        onClick={() => {
          void action.run(
            '/revision-reminders',
            'POST',
            {},
            'Due-reminder check complete. A new reminder appears only when preferences, due cards and frequency limits allow it.',
          );
        }}
      >
        Check due reminders
      </Button>
      {action.error && <p role="alert">{action.error}</p>}
      {action.notice && <p role="status">{action.notice}</p>}
      {notes.error && <p role="alert">{notes.error.message}</p>}
      {notes.data?.map((n) => (
        <article key={n.id} className="revision-notification">
          <p>
            {n.dueCount} flashcards were due on {n.dueOn} · {n.timeZone}
          </p>
          {n.readAt ? (
            <p>Read</p>
          ) : (
            <Button
              variant="ghost"
              disabled={action.busy}
              onClick={() => {
                void action.run(
                  `/notifications/${n.id}`,
                  'PATCH',
                  { read: true },
                  'Reminder marked read.',
                );
              }}
            >
              Mark read
            </Button>
          )}
        </article>
      ))}
      {notes.data?.length === 0 && <p>No revision reminders yet.</p>}
    </section>
  );
}
export function RevisionPage() {
  const [params, setParams] = useSearchParams(),
    requested = params.get('section'),
    tab =
      requested === 'materials' ||
      requested === 'reminders' ||
      requested === 'mistakes' ||
      requested === 'generate'
        ? requested
        : 'queue';
  return (
    <>
      <p className="eyebrow">BUILD LASTING RECALL</p>
      <h1>Revision center</h1>
      <p className="page-intro">
        Practice recall, keep your own notes and revisit misconceptions. Self-reported practice
        stays separate from assessed mastery.
      </p>
      <nav className="stack-actions revision-tabs" aria-label="Revision sections">
        {(['queue', 'materials', 'mistakes', 'generate', 'reminders'] as const).map((value) => (
          <Button
            key={value}
            variant={tab === value ? 'default' : 'outline'}
            aria-pressed={tab === value}
            onClick={() => setParams({ section: value })}
          >
            {value === 'queue'
              ? 'Daily queue'
              : value === 'materials'
                ? 'Study materials'
                : value === 'mistakes'
                  ? 'Mistake notebook'
                  : value === 'generate'
                    ? 'Generate materials'
                    : 'Reminders'}
          </Button>
        ))}
      </nav>
      {tab === 'queue' ? (
        <Queue />
      ) : tab === 'materials' ? (
        <Materials />
      ) : tab === 'generate' ? (
        <Generations />
      ) : tab === 'mistakes' ? (
        <MistakeNotebook />
      ) : (
        <>
          <Reminders />
          <StudyReminders />
        </>
      )}
    </>
  );
}
