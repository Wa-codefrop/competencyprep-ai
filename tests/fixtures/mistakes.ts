import { randomUUID } from 'node:crypto';
import { attemptViewSchema, type MistakeSnapshot } from '@competencyprep/contracts';
import { attemptFixture, attemptNow } from './assessment-attempts.js';
import { gradeAttempt } from '../../apps/api/src/assessments/attempt-policy.js';
import { memoryCurriculum } from './memory.js';
export function submittedMistakeFixture(selected: string[] = ['a']) {
  const f = attemptFixture(),
    state = {
      ...f.state,
      status: 'submitted' as const,
      submittedAt: attemptNow.toISOString(),
      submissionReason: 'manual' as const,
      revision: 1,
      answers: [{ questionId: f.objective.question.id, selectedOptionIds: selected }],
    },
    view = attemptViewSchema.parse({
      ...state,
      result: gradeAttempt(state, f.prepared.keys),
      serverTime: attemptNow.toISOString(),
    });
  return { ...f, view };
}
export function mistakeSnapshot(): MistakeSnapshot {
  const f = submittedMistakeFixture(),
    course = memoryCurriculum().courses[0]!;
  return {
    courseTitle: course.name,
    topicTitle: course.topics[0]!.name,
    source: {
      kind: 'practice',
      id: randomUUID(),
      title: f.view.title,
      submittedAt: f.view.submittedAt!,
      curriculum: f.view.curriculum,
    },
    question: f.objective.question,
    original: {
      outcome: 'incorrect',
      selectedOptionIds: ['a'],
      correctOptionIds: ['b'],
      explanation: 'PRIVATE_MISTAKE_EXPLANATION: a queue preserves arrival order.',
    },
  };
}
