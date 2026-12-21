import {
  knowledgeStates,
  type MemoryView,
  type PersonalMemory,
  type Roadmap,
  type PersonalPerformance,
  type PerformanceDay,
  type PerformancePoint,
  type PerformanceSubject,
} from '@competencyprep/contracts';
import { todayInZone, addDays } from '../roadmaps/calendar.js';

type ObjectiveObservation = { courseId: string; topicId: string; correct: boolean };
export type PerformanceObservation = {
  id: string;
  at: string;
  title: string;
  group: string;
  kind: PerformancePoint['kind'];
  curriculum: { id: string; version: string } | null;
  objective: ObjectiveObservation[];
  objectiveScore: number | null;
  practical: number[];
  writingScore: number | null;
  writingStatus: PerformancePoint['writingStatus'];
};
type MetricsInput = {
  now: Date;
  timeZone: string;
  days: number;
  memory: MemoryView | null;
  sessions: PersonalMemory['studySessions'];
  roadmap: Roadmap | null;
  assessment: PerformanceObservation[];
  dueCards: number;
  revisions: { reviewedOn: string; materialId: string }[];
};
const percent = (part: number, total: number) =>
  total ? Math.round((part / total) * 1000) / 10 : null;
const average = (values: number[]) =>
  values.length ? Math.round((values.reduce((n, v) => n + v, 0) / values.length) * 10) / 10 : null;

function streaks(activeDays: string[], today: string) {
  let previous = '',
    longest = 0,
    run = 0;
  for (const day of activeDays.sort()) {
    run = previous && addDays(previous, 1) === day ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }
  return { current: previous === today || previous === addDays(today, -1) ? run : 0, longest };
}

export function projectPerformance(input: MetricsInput): PersonalPerformance {
  const timeZone = input.memory?.map.timeZone ?? input.timeZone,
    revisionToday = todayInZone(input.now, input.timeZone),
    today = todayInZone(input.now, timeZone),
    from = addDays(today, 1 - input.days),
    week = addDays(today, -6),
    month = today.slice(0, 7) + '-01';
  const days = Array.from({ length: input.days }, (_, i): PerformanceDay => ({
    date: addDays(from, i),
    studyMinutes: 0,
    revisionReviews: 0,
    submissions: 0,
  }));
  const dayIndex = new Map(days.map((day) => [day.date, day]));
  const logged = new Map<string, number>();
  const sessions = new Map(input.sessions.map((session) => [session.id, session]));
  for (const { studiedOn, minutes } of sessions.values()) {
    if (studiedOn > today) continue;
    logged.set(studiedOn, (logged.get(studiedOn) ?? 0) + minutes);
  }
  const study = { total: 0, daily: logged.get(today) ?? 0, weekly: 0, monthly: 0 };
  for (const [date, minutes] of logged) {
    study.total += minutes;
    if (date >= week) study.weekly += minutes;
    if (date >= month) study.monthly += minutes;
    const day = dayIndex.get(date);
    if (day) day.studyMinutes = minutes;
  }
  const reviewedToday = new Set<string>();
  for (const item of input.revisions) {
    const day = dayIndex.get(item.reviewedOn);
    if (day) day.revisionReviews++;
    if (item.reviewedOn === revisionToday) reviewedToday.add(item.materialId);
  }
  const distribution = Object.fromEntries(
    knowledgeStates.map((state) => [state, 0]),
  ) as PersonalPerformance['knowledge']['distributions'];
  const subjects = new Map<string, PerformanceSubject>();
  const coveredTopicIds = new Set<string>();
  const topicToCourse = new Map<string, string>();
  const completed = new Set<string>();
  const subjectTopics = new Map<string, Set<string>>();
  for (const course of input.memory?.nodes ?? [])
    if (course.kind === 'subject')
      subjects.set(course.courseId, {
        id: course.courseId,
        title: course.name,
        correct: 0,
        questions: 0,
        accuracy: null,
        topics: 0,
        mastered: 0,
      });
  for (const topic of input.memory?.nodes ?? []) {
    const subject = subjects.get(topic.courseId);
    if (topic.kind !== 'topic' || !subject) continue;
    topicToCourse.set(topic.id, topic.courseId);
    subject.topics++;
    distribution[topic.progress.state]++;
    if (topic.progress.state === 'mastered') subject.mastered++;
    const group = subjectTopics.get(subject.id) ?? new Set<string>();
    group.add(topic.id);
    subjectTopics.set(subject.id, group);
  }
  const curriculum = input.memory?.map.curriculum;
  const history: PerformancePoint[] = [],
    practical: number[] = [];
  let correct = 0,
    questions = 0,
    scopedCorrect = 0,
    scopedQuestions = 0;
  const comparable = new Map<
    string,
    { title: string; oldest: number; latest: number; count: number }
  >();
  const ordered = [...input.assessment].sort(
    (a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id),
  );
  for (const item of ordered) {
    const date = todayInZone(new Date(item.at), timeZone),
      day = dayIndex.get(date);
    if (!day) continue;
    day.submissions++;
    const successes = item.objective.filter((q) => q.correct).length;
    const accuracy = percent(successes, item.objective.length);
    correct += successes;
    questions += item.objective.length;
    practical.push(...item.practical);
    history.push({
      id: item.id,
      at: item.at,
      title: item.title,
      kind: item.kind,
      accuracy,
      objectiveScore: item.objectiveScore,
      practicalScore: average(item.practical),
      writingScore: item.writingScore,
      writingStatus: item.writingStatus,
    });
    if (accuracy !== null && item.group) {
      const group = comparable.get(item.group);
      comparable.set(item.group, {
        title: item.title,
        oldest: group?.oldest ?? accuracy,
        latest: accuracy,
        count: (group?.count ?? 0) + 1,
      });
    }
    if (
      curriculum &&
      item.curriculum?.id === curriculum.id &&
      item.curriculum.version === curriculum.version
    ) {
      for (const q of item.objective) {
        const subject = subjects.get(q.courseId);
        if (!subject || topicToCourse.get(q.topicId) !== q.courseId) continue;
        coveredTopicIds.add(q.topicId);
        subject.questions++;
        scopedQuestions++;
        if (q.correct) {
          subject.correct++;
          scopedCorrect++;
        }
      }
    }
  }
  const subjectRows = [...subjects.values()].map((s) => ({
    ...s,
    accuracy: percent(s.correct, s.questions),
  }));
  const compared = subjectRows
    .filter((row) => row.questions >= 3)
    .sort(
      (a, b) => a.accuracy! - b.accuracy! || b.questions - a.questions || a.id.localeCompare(b.id),
    );
  const comparableResult = [...comparable.values()]
    .filter((g) => g.count >= 2)
    .sort((a, b) => b.count - a.count)[0];
  const coverage = percent(coveredTopicIds.size, topicToCourse.size);
  const objectiveAccuracy = percent(scopedCorrect, scopedQuestions);
  const readiness =
    scopedQuestions >= 20 &&
    coveredTopicIds.size >= 3 &&
    coverage !== null &&
    objectiveAccuracy !== null
      ? { estimate: Math.round(0.7 * objectiveAccuracy + 0.3 * coverage), coverage }
      : null;

  let due = 0,
    completedOnTime = 0;
  const roadmapCurriculum = input.roadmap?.input.curriculum;
  const aligned =
    !curriculum ||
    (roadmapCurriculum?.id === curriculum.id && roadmapCurriculum.version === curriculum.version);
  const roadmapZone = input.roadmap?.input.settings.timeZone ?? input.timeZone;
  const roadmapToday = todayInZone(input.now, roadmapZone);
  for (const task of input.roadmap?.tasks ?? []) {
    if (aligned && task.origin === 'source' && task.topicId && task.status === 'completed')
      completed.add(task.topicId);
    if (task.status === 'excluded' || !task.allocations.length) continue;
    const last = task.allocations.reduce(
      (latest, a) => (a.date > latest ? a.date : latest),
      task.allocations[0]!.date,
    );
    if (last >= roadmapToday) continue;
    due++;
    if (task.completedAt && todayInZone(new Date(task.completedAt), roadmapZone) <= last)
      completedOnTime++;
  }
  return {
    today,
    from,
    timeZone,
    revisionTimeZone: input.timeZone,
    days,
    study,
    streak: streaks([...logged.keys()], today),
    map: input.memory ? { id: input.memory.map.id, title: input.memory.map.title } : null,
    roadmap: input.roadmap ? { id: input.roadmap.id, title: input.roadmap.input.title } : null,
    knowledge: {
      topics: topicToCourse.size,
      completedTopics: completed.size,
      mastered: distribution.mastered,
      subjects: subjects.size,
      completedSubjects: [...subjectTopics.values()].filter((topics) =>
        [...topics].every((id) => completed.has(id)),
      ).length,
      distributions: distribution,
      links: input.memory?.edges.length ?? 0,
    },
    subjects: subjectRows,
    weakest: compared.length >= 2 ? compared[0]! : null,
    strongest: compared.length >= 2 ? compared.at(-1)! : null,
    objective: { correct, questions, accuracy: percent(correct, questions) },
    practical: { evaluated: practical.length, average: average(practical) },
    revision: {
      due: input.dueCards,
      reviewedToday: reviewedToday.size,
      completionToday: percent(reviewedToday.size, input.dueCards + reviewedToday.size),
    },
    adherence: { due, completedOnTime, percentage: percent(completedOnTime, due) },
    improvement: comparableResult
      ? {
          title: comparableResult.title,
          from: comparableResult.oldest,
          to: comparableResult.latest,
          difference: Math.round((comparableResult.latest - comparableResult.oldest) * 10) / 10,
        }
      : null,
    readiness,
    history: history.reverse(),
  };
}
