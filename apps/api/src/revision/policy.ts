import {
  revisionScheduleSchema,
  type RevisionSchedule,
  type RevisionRating,
} from '@competencyprep/contracts';
import { ApiError } from '../domain.js';
import { addDays, todayInZone } from '../roadmaps/calendar.js';

export const reviewIntervals = [1, 3, 7, 14, 30] as const;
export function revisionDay(now: Date, timeZone: string): string {
  const today = todayInZone(now, timeZone);
  if (today < '2000-01-01' || today > '2100-11-30')
    throw new ApiError(
      503,
      'REVISION_DATE_UNAVAILABLE',
      'Revision dates are outside the supported calendar.',
    );
  return today;
}
export function initialSchedule(today: string): RevisionSchedule {
  return revisionScheduleSchema.parse({
    policyVersion: 'self-review-v1',
    completedSteps: 0,
    dueOn: today,
    lastReviewedOn: null,
    reviews: 0,
  });
}
export function reviewSchedule(schedule: RevisionSchedule, rating: RevisionRating, today: string) {
  if (
    schedule.dueOn > today ||
    (schedule.lastReviewedOn !== null && schedule.lastReviewedOn >= today)
  )
    throw new ApiError(409, 'REVISION_NOT_DUE', 'Review this card on or after its next due date.');
  if (schedule.reviews >= 1000)
    throw new ApiError(
      429,
      'REVIEW_HISTORY_LIMIT',
      'This card has reached its retained review limit.',
    );
  const index =
    rating === 'again'
      ? 0
      : rating === 'hard'
        ? Math.max(0, schedule.completedSteps - 1)
        : Math.min(4, schedule.completedSteps + (rating === 'easy' ? 1 : 0));
  const intervalDays = reviewIntervals[index]!;
  const completedSteps =
    rating === 'again' ? 0 : rating === 'hard' ? index : Math.min(5, index + 1);
  return {
    intervalDays,
    schedule: revisionScheduleSchema.parse({
      ...schedule,
      completedSteps,
      dueOn: addDays(today, intervalDays),
      lastReviewedOn: today,
      reviews: schedule.reviews + 1,
    }),
  };
}
