import { describe, it, expect } from 'vitest';
import {
  studyMaterialInputSchema,
  revisionReviewInputSchema,
  revisionSettingsPatchSchema,
} from '@competencyprep/contracts';
import {
  initialSchedule,
  reviewSchedule,
  revisionDay,
} from '../../apps/api/src/revision/policy.js';
describe('self-reported spaced revision policy', () => {
  it('uses successive suggested1/3/7/14/30-day intervals and remains capped', () => {
    let day = '2028-02-28',
      schedule = initialSchedule(day);
    for (const days of [1, 3, 7, 14, 30, 30]) {
      const next = reviewSchedule(schedule, 'good', day);
      expect(next.intervalDays).toBe(days);
      expect(next.schedule.reviews).toBe(schedule.reviews + 1);
      day = next.schedule.dueOn;
      schedule = next.schedule;
    }
    expect(schedule.completedSteps).toBe(5);
  });
  it('adapts again/hard/easy without an earned score', () => {
    const initial = initialSchedule('2028-01-01'),
      easy = reviewSchedule(initial, 'easy', '2028-01-01');
    expect(easy.intervalDays).toBe(3);
    expect(easy.schedule.completedSteps).toBe(2);
    const hard = reviewSchedule(easy.schedule, 'hard', easy.schedule.dueOn);
    expect(hard.intervalDays).toBe(3);
    expect(hard.schedule.completedSteps).toBe(1);
    const again = reviewSchedule(hard.schedule, 'again', hard.schedule.dueOn);
    expect(again.schedule.completedSteps).toBe(0);
    expect(again.intervalDays).toBe(1);
    expect(reviewSchedule(again.schedule, 'good', again.schedule.dueOn).intervalDays).toBe(1);
    expect(reviewSchedule(initial, 'hard', '2028-01-01').intervalDays).toBe(1);
  });
  it('uses actual local dates at UTC midnight and date-line boundaries', () => {
    const now = new Date('2028-02-28T20:00:00Z');
    expect(revisionDay(now, 'Asia/Karachi')).toBe('2028-02-29');
    expect(revisionDay(now, 'America/Los_Angeles')).toBe('2028-02-28');
    expect(revisionDay(new Date('2028-01-01T11:00:00Z'), 'Pacific/Kiritimati')).toBe('2028-01-02');
  });
  it('preserves civil-day intervals over leap, year and DST changes', () => {
    for (const [day, due] of [
      ['2028-02-28', '2028-02-29'],
      ['2028-12-31', '2029-01-01'],
      ['2028-03-12', '2028-03-13'],
      ['2028-11-05', '2028-11-06'],
    ])
      expect(reviewSchedule(initialSchedule(day!), 'good', day!).schedule.dueOn).toBe(due);
    expect(revisionDay(new Date('2028-03-12T07:30:00Z'), 'America/New_York')).toBe('2028-03-12');
  });
  it('rejects early reviews, repeated dates, date rollback and exhausted history', () => {
    const next = reviewSchedule(initialSchedule('2028-01-01'), 'good', '2028-01-01').schedule;
    expect(() => reviewSchedule(next, 'good', '2028-01-01')).toThrow(/due date/);
    expect(() => reviewSchedule({ ...next, dueOn: '2028-01-01' }, 'good', '2028-01-01')).toThrow(
      /due date/,
    );
    expect(() => reviewSchedule({ ...next, dueOn: '2027-12-01' }, 'good', '2027-12-31')).toThrow(
      /due date/,
    );
    expect(() => reviewSchedule({ ...next, reviews: 1000 }, 'good', '2028-01-03')).toThrow(/limit/);
    expect(() => revisionDay(new Date('2101-01-01'), 'UTC')).toThrow(/calendar/);
    expect(() => revisionDay(new Date('1999-01-01'), 'UTC')).toThrow(/calendar/);
  });
  it('does not compress missed revision days into multiple immediate completions', () => {
    expect(reviewSchedule(initialSchedule('2028-01-01'), 'good', '2028-01-20').schedule.dueOn).toBe(
      '2028-01-21',
    );
  });
  it('rejects forged origins, mastery, schedules, ownership and malformed personal input', () => {
    const input = {
      kind: 'flashcard',
      title: 'Recall',
      body: 'Answer',
      subject: '',
      folder: '',
      bookmarked: false,
    };
    for (const extra of [
      { uid: 'other' },
      { origin: 'ai-generated' },
      { schedule: {} },
      { score: 100 },
      { mastery: true },
    ])
      expect(studyMaterialInputSchema.safeParse({ ...input, ...extra }).success).toBe(false);
    for (const invalid of [
      { title: '' },
      { body: 'x'.repeat(8001) },
      { subject: 'x'.repeat(121) },
      { bookmarked: 'true' },
      { kind: 'generated' },
    ])
      expect(studyMaterialInputSchema.safeParse({ ...input, ...invalid }).success).toBe(false);
    expect(
      revisionReviewInputSchema.safeParse({ expectedRevision: 0, rating: 'good', score: 100 })
        .success,
    ).toBe(false);
    expect(
      revisionSettingsPatchSchema.safeParse({
        expectedRevision: 0,
        settings: { timeZone: 'Invalid/Zone', remindersEnabled: true },
      }).success,
    ).toBe(false);
  });
});
