import type { FreshSet, PracticeCatalogue } from '@competencyprep/contracts';
import { ApiError } from '../../domain.js';
import { nsctCurriculum } from '../../learning/curricula.js';
import { core } from './core.js';
import { specialisms } from './specialisms.js';
import { systems } from './systems.js';
import type { Lessons } from './models.js';

const lessons: Lessons = { ...core, ...specialisms, ...systems };
export const practiceCourses = nsctCurriculum.courses.map((course) => ({
  id: course.id,
  name: course.name,
  programme: course.programme,
  concepts: lessons[course.id]!.map((exercise) => ({
    name: exercise[1],
    topicId: course.topics[exercise[0] - 1]!.id,
    exercise,
  })),
}));
export const practiceCatalogue: PracticeCatalogue = practiceCourses.map(
  ({ id, name, programme, concepts }) => ({
    id,
    name,
    programme,
    concepts: concepts.map(({ name, topicId }) => ({ name, topicId })),
  }),
);
export type PracticeCourse = (typeof practiceCourses)[number];
export function selectCourses({
  scope,
  programme,
  courseId,
  topicId,
}: Omit<FreshSet, 'priorities'>) {
  const targeted = scope === 'course' || scope === 'concept';
  const invalid = () =>
    new ApiError(
      400,
      'INVALID_PRACTICE_SELECTION',
      'Choose a course and concept available for this programme.',
    );
  if (targeted !== Boolean(courseId) || (scope === 'concept') !== Boolean(topicId)) throw invalid();
  const courses = practiceCourses
    .filter(
      (c) =>
        (!c.programme || c.programme === programme) &&
        (scope !== 'core' || !c.programme) &&
        (scope !== 'domain' || c.programme) &&
        (!courseId || courseId === c.id),
    )
    .map((c) => ({ ...c, concepts: c.concepts.filter((t) => !topicId || topicId === t.topicId) }));
  if (!courses.length || courses.some((c) => !c.concepts.length)) throw invalid();
  return courses;
}
