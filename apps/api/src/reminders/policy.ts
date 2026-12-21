import type {
  Roadmap,
  StudyEvent,
  StudyNotice,
  StudyReminderKind,
} from '@competencyprep/contracts';
import { todayInZone, addDays } from '../roadmaps/calendar.js';

type Candidate = Omit<StudyNotice, 'id' | 'readAt' | 'createdAt'> & { key: string };
export function studyCandidates(now: Date, timeZone: string, events: StudyEvent[], plan?: Roadmap) {
  const result: Candidate[] = [];
  function offer(
    kind: StudyReminderKind,
    title: string,
    date: string,
    zone: string,
    source: string,
    eventId: string | null = null,
  ) {
    result.push({
      kind,
      title,
      date,
      timeZone: zone,
      eventId,
      key: JSON.stringify([kind, source, date]),
    });
  }
  const current = todayInZone(now, timeZone);
  for (const event of events) {
    if (
      event.date >= current &&
      event.date <= addDays(current, event.kind === 'upcoming-exam' ? 7 : 1)
    )
      offer(event.kind, event.title, event.date, timeZone, event.id, event.id);
  }
  if (plan?.status === 'active') {
    const { timeZone: zone, targetDate, commitments } = plan.input.settings;
    const today = todayInZone(now, zone),
      week = addDays(today, 7),
      tomorrow = addDays(today, 1),
      since = addDays(today, -3);
    for (const item of commitments)
      if (item.kind === 'examination' && item.date >= today && item.date <= week)
        offer('upcoming-exam', item.title, item.date, zone, plan.id + item.id);
    const open = plan.tasks.filter((t) => t.status === 'todo' || t.status === 'in-progress');
    if (open.length && targetDate >= today && targetDate <= week)
      offer('roadmap-deadline', plan.input.title, targetDate, zone, plan.id);
    const blocks = new Map<string, number>();
    for (const task of open)
      for (const a of task.allocations) {
        if (a.date < since || a.date > tomorrow) continue;
        const kind =
          a.date < today
            ? 'missed-study'
            : task.kind === 'mock'
              ? 'mock-schedule'
              : 'upcoming-study';
        const key = kind + '/' + a.date;
        blocks.set(key, (blocks.get(key) ?? 0) + a.minutes);
      }
    for (const [key, minutes] of blocks) {
      const [kind, date] = key.split('/') as [StudyReminderKind, string];
      offer(
        kind,
        plan.input.title + ' · ' + minutes + ' minutes planned on open tasks',
        date,
        zone,
        plan.id,
      );
    }
    const completed = plan.tasks
      .flatMap((task) =>
        task.status === 'completed' && task.completedAt ? [task.completedAt] : [],
      )
      .sort();
    const threshold = [100, 50, 25, 10, 5, 1].find((n) => completed.length >= n);
    if (threshold) {
      const date = todayInZone(new Date(completed[threshold - 1]!), zone);
      if (date >= addDays(today, -6) && date <= today)
        offer(
          'learning-milestone',
          plan.input.title +
            ' · ' +
            threshold +
            ' ' +
            (threshold === 1 ? 'task' : 'tasks') +
            ' completed',
          date,
          zone,
          plan.id + '/' + threshold,
        );
    }
  }
  return result.sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));
}
