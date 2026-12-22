import { useState } from 'react';
import {
  studyEventKinds,
  studyReminderKinds,
  type StudyReminderKind,
  type StudyReminderView,
  type RoadmapSummary,
} from '@competencyprep/contracts';
import { Button } from '../../components/ui/button';
import { useRevisionAction, useRevisionQuery } from './hooks';

const labels: Record<StudyReminderKind, string> = {
  'upcoming-exam': 'Upcoming examinations',
  'assessment-schedule': 'Assessment schedules',
  'mock-schedule': 'Mock exam schedules',
  'upcoming-study': 'Upcoming study sessions',
  'missed-study': 'Missed study sessions',
  'roadmap-deadline': 'Roadmap deadlines',
  'learning-milestone': 'Learning milestones',
  'storage-quota': 'Storage quota warnings',
};
const root = '/study-reminders';
function Categories({ settings }: { settings: StudyReminderView }) {
  const [enabled, setEnabled] = useState(settings.enabled),
    action = useRevisionAction();
  return (
    <form
      className="revision-form"
      onSubmit={(e) => {
        e.preventDefault();
        void action.run(
          root + '/preferences',
          'PUT',
          { expectedRevision: settings.revision, enabled },
          'Study reminder preferences saved.',
        );
      }}
    >
      <div className="revision-filters" role="group" aria-label="Study reminder categories">
        {studyReminderKinds.map((kind) => (
          <label key={kind} className="check-option">
            <input
              type="checkbox"
              checked={enabled.includes(kind)}
              onChange={(e) =>
                setEnabled(
                  e.target.checked ? [...enabled, kind] : enabled.filter((k) => k !== kind),
                )
              }
            />
            {labels[kind]}
          </label>
        ))}
      </div>
      <Button disabled={action.busy}>Save study reminders</Button>
      {action.error && <p role="alert">{action.error}</p>}
    </form>
  );
}
export function StudyReminders() {
  const { data, error } = useRevisionQuery<StudyReminderView>(root),
    plans = useRevisionQuery<RoadmapSummary[]>('/roadmaps'),
    action = useRevisionAction();
  const [roadmapId, setRoadmapId] = useState(''),
    [title, setTitle] = useState(''),
    [date, setDate] = useState(''),
    [kind, setKind] = useState<string>('assessment-schedule');
  if (error) return <p role="alert">{error.message}</p>;
  if (!data) return <p role="status">Loading study reminders…</p>;
  return (
    <section className="card revision-material">
      <h2>Study reminders</h2>
      <p>
        Choose which reminders appear when you check here. You can receive up to five in one daily
        check, at least 20 hours apart. Delivery is in this app only.
      </p>
      <p role="status">
        {data.enabled.length} of {studyReminderKinds.length} categories enabled
      </p>
      <Categories key={data.revision} settings={data} />
      <div className="revision-notification">
        <h3>Schedule an event</h3>
        <p>
          Events use your revision timezone ({data.timeZone}). Exam reminders start seven days
          before the exam. Assessment and mock reminders start the day before.
        </p>
        <form
          className="revision-form"
          onSubmit={(e) => {
            e.preventDefault();
            void action
              .run(
                root + '/events',
                'POST',
                { title, date, kind },
                'Event saved. Enable its category to receive reminders.',
              )
              .then((ok) => {
                if (ok) {
                  setTitle('');
                  setDate('');
                }
              });
          }}
        >
          <div className="revision-filters">
            <label>
              Event type
              <select value={kind} onChange={(e) => setKind(e.target.value)}>
                {studyEventKinds.map((k) => (
                  <option key={k} value={k}>
                    {labels[k]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Event name
              <input
                maxLength={120}
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label>
              Event date
              <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
          </div>
          <Button variant="outline" disabled={action.busy}>
            Schedule event
          </Button>
        </form>
        {data.events.map((event) => (
          <article key={event.id} className="revision-notification">
            <strong>{event.title}</strong>
            <p>
              {labels[event.kind]} · {event.date}
            </p>
            <Button
              variant="ghost"
              disabled={action.busy}
              onClick={() =>
                void action.run(
                  root + '/events/' + event.id,
                  'DELETE',
                  {},
                  'Event and related notices removed.',
                )
              }
            >
              Remove event
            </Button>
          </article>
        ))}
      </div>
      <div className="revision-notification revision-form">
        <h3>Check your schedule</h3>
        <label>
          Include active roadmap
          <select value={roadmapId} onChange={(e) => setRoadmapId(e.target.value)}>
            <option value="">Scheduled events only</option>
            {plans.data
              ?.filter((plan) => plan.status === 'active')
              .map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.title} · {plan.timeZone}
                </option>
              ))}
          </select>
        </label>
        {plans.error && <p role="alert">{plans.error.message}</p>}
        <p>
          Roadmap reminders use the plan’s timezone. Missed sessions show planned time on tasks
          still open, even if you studied part of the time.
        </p>
        <Button
          disabled={action.busy}
          onClick={() =>
            void action.run(
              root + '/check',
              'POST',
              roadmapId ? { roadmapId } : {},
              'Check complete. Only eligible new reminders appear below.',
            )
          }
        >
          Check study reminders
        </Button>
        {action.notice && <p role="status">{action.notice}</p>}
        {action.error && <p role="alert">{action.error}</p>}
      </div>
      {data.notices.length === 0 && <p>No study reminders yet.</p>}
      {data.notices.map((n) => (
        <article key={n.id} className="revision-notification" aria-label="Study reminder">
          <strong>{labels[n.kind]}</strong>
          <p>
            {n.title} · {n.date} · {n.timeZone}
          </p>
          {n.readAt ? (
            <p>Read</p>
          ) : (
            <Button
              variant="outline"
              disabled={action.busy}
              onClick={() =>
                void action.run(
                  root + '/notices/' + n.id,
                  'PATCH',
                  { read: true },
                  'Study reminder marked read.',
                )
              }
            >
              Mark study reminder read
            </Button>
          )}
        </article>
      ))}
    </section>
  );
}
