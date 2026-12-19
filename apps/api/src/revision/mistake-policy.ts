import {
  type MistakeQuestion,
  mistakeSnapshotSchema,
  type MistakeSnapshot,
} from '@competencyprep/contracts';
import { ApiError } from '../domain.js';
import { assessmentRecordDigest as digest } from '../assessments/record-digest.js';
export function mistakeId(snapshot: MistakeSnapshot): string {
  const hex = digest([
    snapshot.source.kind,
    snapshot.source.id,
    snapshot.question.id,
    snapshot.question.version,
  ]);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
export function objectiveSelection(question: MistakeQuestion, key: string[], selected: string[]) {
  const ids = new Set(question.options.map((o) => o.id));
  if (
    new Set(selected).size !== selected.length ||
    selected.some((id) => !ids.has(id)) ||
    (question.kind !== 'multiple' && selected.length > 1)
  )
    throw new ApiError(400, 'PRACTICE_ANSWER_INVALID', 'Select each issued option at most once.');
  return !selected.length
    ? 'unanswered'
    : selected.length === key.length && selected.every((id) => key.includes(id))
      ? 'correct'
      : 'incorrect';
}
export function validateMistakeSnapshot(input: unknown): MistakeSnapshot {
  try {
    const value = mistakeSnapshotSchema.parse(input),
      { question, original } = value;
    if (
      (value.source.kind === 'mentor') !== (question.provenance === 'mentor-formative') ||
      new Set(original.correctOptionIds).size !== original.correctOptionIds.length ||
      original.correctOptionIds.some((id) => !question.options.some((o) => o.id === id)) ||
      (question.kind !== 'multiple' && original.correctOptionIds.length !== 1) ||
      objectiveSelection(question, original.correctOptionIds, original.selectedOptionIds) !==
        original.outcome
    )
      throw new Error('Invalid original result');
    return value;
  } catch {
    throw new ApiError(
      503,
      'MISTAKE_SOURCE_INVALID',
      'The saved source result is temporarily unavailable.',
    );
  }
}
