import type { MentorService } from '../mentor/service.js';
import type { MemoryService } from '../memory/service.js';
import { ApiError } from '../domain.js';
import { assessmentRecordDigest } from '../assessments/record-digest.js';
import { validateMistakeSnapshot } from './mistake-policy.js';

export function formativeSource(
  mentor: Pick<MentorService, 'get'>,
  memory: Pick<MemoryService, 'get'>,
) {
  return async (uid: string, id: string) => {
    const lesson = await mentor.get(uid, id);
    const attempts = [...lesson.practiceHistory, lesson.checkpoint]
      .flatMap((checkpoint) =>
        checkpoint?.result ? [{ questions: checkpoint.questions, result: checkpoint.result }] : [],
      )
      .slice(-20);
    if (!attempts.length)
      throw new ApiError(
        409,
        'MISTAKE_SOURCE_ACTIVE',
        'Submit a formative checkpoint before importing misses.',
      );
    const { map, nodes } = await memory.get(uid, lesson.mapId),
      topic = nodes.find((n) => n.kind === 'topic' && n.id === lesson.topicId),
      course = nodes.find((n) => n.kind === 'subject' && n.courseId === topic?.courseId);
    if (!topic || !course || !topic.topicId)
      throw new ApiError(
        503,
        'MISTAKE_SOURCE_INVALID',
        'The lesson topic is temporarily unavailable.',
      );
    const topicId = topic.topicId;
    return attempts.flatMap(({ questions, result }) => {
      if (questions.length !== result.answers.length || questions.length !== result.feedback.length)
        throw new ApiError(
          503,
          'MISTAKE_SOURCE_INVALID',
          'The formative result is temporarily unavailable.',
        );
      // The identifier stays stable when an active checkpoint moves into lesson history.
      const version = assessmentRecordDigest([
        questions,
        result.submittedAt,
        result.answers,
        result.feedback,
      ]);
      return result.answers.flatMap((selected, index) => {
        const feedback = result.feedback[index]!,
          question = questions[index]!;
        if (selected === feedback.answerIndex) return [];
        return [
          validateMistakeSnapshot({
            courseTitle: course.name,
            topicTitle: topic.name,
            source: {
              kind: 'mentor',
              id,
              title: lesson.title.slice(0, 160),
              submittedAt: result.submittedAt,
              curriculum: map.curriculum,
            },
            question: {
              id: `formative-${index + 1}`,
              version,
              courseId: course.courseId,
              topicId,
              kind: 'single',
              prompt: question.question,
              provenance: 'mentor-formative',
              options: question.options.map((text, i) => ({ id: `option-${i + 1}`, text })),
            },
            original: {
              outcome: 'incorrect',
              selectedOptionIds: [`option-${selected + 1}`],
              correctOptionIds: [`option-${feedback.answerIndex + 1}`],
              explanation: feedback.explanation,
            },
          }),
        ];
      });
    });
  };
}
