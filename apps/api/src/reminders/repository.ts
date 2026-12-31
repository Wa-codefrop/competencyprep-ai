import { randomUUID } from 'node:crypto';
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { z } from 'zod';
import {
  civilDateSchema,
  revisionSettingsSchema,
  roadmapSchema,
  studyEventSchema,
  studyNoticeSchema,
  studyPreferencesSchema,
  type StudyEvent,
  type StudyNotice,
  type StudyReminderView,
} from '@competencyprep/contracts';
import { ApiError } from '../domain.js';
import { todayInZone } from '../roadmaps/calendar.js';
import { studyCandidates } from './policy.js';

const stateSchema = z
  .object({
    enabled: studyPreferencesSchema.shape.enabled.default([]),
    revision: z.number().int().nonnegative().default(0),
    events: z.array(studyEventSchema).max(50).default([]),
    notices: z.array(studyNoticeSchema).max(30).default([]),
    retired: z.array(z.string().uuid()).max(500).default([]),
    sent: z
      .array(z.object({ key: z.string().max(220), at: z.string().datetime() }))
      .max(100)
      .default([]),
    lastDay: civilDateSchema.optional(),
    lastAt: z.string().datetime().optional(),
  })
  .strict();
type State = z.infer<typeof stateSchema>;
const missing = () => new ApiError(404, 'NOT_FOUND', 'Schedule or reminder not found.');
export function studyReminderRepository(
  db: Firestore,
  now = () => new Date(),
  quotaWarning?: (tx: Transaction, uid: string, at: Date) => Promise<boolean>,
) {
  const owner = (uid: string) => db.collection('users').doc(encodeURIComponent(uid));
  const ref = (uid: string) => owner(uid).collection('private').doc('studyReminders');
  async function access<T>(
    uid: string,
    fn: (state: State, at: Date, zone: string, tx: Transaction) => Promise<T> | T,
  ) {
    return db.runTransaction(async (tx) => {
      const [doc, workspace] = await Promise.all([
        tx.get(ref(uid)),
        tx.get(owner(uid).collection('private').doc('revisionWorkspace')),
      ]);
      const zone = workspace.exists
        ? revisionSettingsSchema.parse(workspace.get('settings')).timeZone
        : 'UTC';
      const state = stateSchema.parse(doc.data() ?? {}),
        before = JSON.stringify(state);
      const result = await fn(state, now(), zone, tx);
      if (JSON.stringify(state) !== before) tx.set(ref(uid), stateSchema.parse(state));
      return result;
    });
  }
  return {
    view: (uid: string) =>
      access(uid, ({ enabled, revision, events, notices }, _, timeZone): StudyReminderView => ({
        enabled,
        revision,
        events,
        notices,
        timeZone,
      })),
    preferences: (uid: string, input: z.infer<typeof studyPreferencesSchema>) =>
      access(uid, (s) => {
        if (input.expectedRevision !== s.revision) {
          if (JSON.stringify(input.enabled) === JSON.stringify(s.enabled))
            return { revision: s.revision };
          throw new ApiError(
            409,
            'REVISION_CONFLICT',
            'Preferences changed. Reload before saving.',
          );
        }
        s.enabled = input.enabled;
        return { revision: ++s.revision };
      }),
    create: (uid: string, event: StudyEvent) =>
      access(uid, (s, at, zone) => {
        const old = s.events.find((e) => e.id === event.id);
        if (old && old.title === event.title && old.date === event.date && old.kind === event.kind)
          return { id: event.id };
        if (old || s.retired.includes(event.id))
          throw new ApiError(409, 'IDEMPOTENCY_CONFLICT', 'Schedule identifier already used.');
        if (
          s.events.some(
            (e) => e.title === event.title && e.kind === event.kind && e.date === event.date,
          )
        )
          throw new ApiError(409, 'ALREADY_SCHEDULED', 'This event is already scheduled.');
        if (event.date < todayInZone(at, zone))
          throw new ApiError(422, 'PAST_DATE', 'Choose today or a future date.');
        if (s.events.length >= 50 || s.events.length + s.retired.length >= 500)
          throw new ApiError(429, 'SCHEDULE_LIMIT', 'Schedule limit reached.');
        s.events.push(event);
        s.events.sort((a, b) => a.date.localeCompare(b.date));
        return { id: event.id };
      }),
    remove: (uid: string, id: string) =>
      access(uid, (s) => {
        if (s.retired.includes(id)) return { id };
        if (!s.events.some((e) => e.id === id)) throw missing();
        s.events = s.events.filter((e) => e.id !== id);
        s.notices = s.notices.filter((n) => n.eventId !== id);
        s.retired.push(id);
        return { id };
      }),
    read: (uid: string, id: string) =>
      access(uid, (s, at) => {
        const notice = s.notices.find((n) => n.id === id);
        if (!notice) throw missing();
        notice.readAt ??= at.toISOString();
        return { id, readAt: notice.readAt };
      }),
    check: (uid: string, roadmapId?: string) =>
      access(uid, async (s, at, zone, tx) => {
        const planDoc = roadmapId
          ? await tx.get(owner(uid).collection('roadmaps').doc(roadmapId))
          : null;
        if (planDoc && !planDoc.exists) throw new ApiError(404, 'NOT_FOUND', 'Roadmap not found.');
        const plan = planDoc ? roadmapSchema.parse(planDoc.get('value')) : undefined;
        const day = todayInZone(at, zone),
          hour = 3600000;
        if (
          !s.enabled.length ||
          s.lastDay === day ||
          (s.lastAt && at.getTime() - Date.parse(s.lastAt) < 20 * hour)
        )
          return { created: 0 };
        const recent = s.sent.filter((item) => at.getTime() - Date.parse(item.at) < 14 * 24 * hour);
        const keys = new Set(recent.map((item) => item.key));
        const notices: StudyNotice[] = [];
        const candidates = studyCandidates(at, zone, s.events, plan);
        if (
          s.enabled.includes('storage-quota') &&
          quotaWarning &&
          !keys.has('storage-quota') &&
          (await quotaWarning(tx, uid, at))
        ) {
          candidates.unshift({
            key: 'storage-quota',
            kind: 'storage-quota',
            eventId: null,
            date: day,
            timeZone: zone,
            title: 'Stored files and upload reservations used at least 80% of your allowance.',
          });
        }
        for (const { key, ...candidate } of candidates) {
          if (keys.has(key) || !s.enabled.includes(candidate.kind)) continue;
          keys.add(key);
          recent.push({ key, at: at.toISOString() });
          notices.push({
            ...candidate,
            id: randomUUID(),
            createdAt: at.toISOString(),
            readAt: null,
          });
          if (notices.length === 5) break;
        }
        if (notices.length) {
          s.lastDay = day;
          s.lastAt = at.toISOString();
          s.sent = recent;
          s.notices = [...notices, ...s.notices].slice(0, 30);
        }
        return { created: notices.length };
      }),
  };
}
