import { z } from 'zod';
import {
  mistakeImportSchema,
  mistakeAnnotationPatchSchema,
  mistakePracticeStartSchema,
  mistakePracticeSubmitSchema,
  mistakePracticeCancelSchema,
  mistakeQuerySchema,
  type MistakeSnapshot,
  type MistakeSourceRef,
} from '@competencyprep/contracts';
import type { mistakeRepository } from './mistake-repository.js';
const uuid = z
  .string()
  .uuid()
  .transform((s) => s.toLowerCase());
export function mistakeService(
  repo: ReturnType<typeof mistakeRepository>,
  sources: (
    uid: string,
    source: MistakeSourceRef,
  ) => Promise<{ source: MistakeSourceRef; items: MistakeSnapshot[] }>,
) {
  return {
    async import(uid: string, key: unknown, body: unknown) {
      const input = mistakeImportSchema.parse(body),
        id = uuid.parse(key);
      const loaded = await sources(uid, input.source);
      return repo.import(uid, id, loaded.source, loaded.items);
    },
    async list(uid: string, query: unknown) {
      const q = mistakeQuerySchema.parse(query),
        cursor = q.cursor?.toLowerCase(),
        rows = (await repo.all(uid)).filter(
          (m) =>
            (!q.sourceKind || m.snapshot.source.kind === q.sourceKind) &&
            (!q.courseId || m.snapshot.question.courseId === q.courseId) &&
            (!q.topicId || m.snapshot.question.topicId === q.topicId) &&
            (!q.bookmarked || m.annotation.bookmarked === (q.bookmarked === 'true')) &&
            (!q.practiceStatus ||
              (q.practiceStatus === 'unpracticed'
                ? !m.practice.attempts
                : q.practiceStatus === 'answered-correctly'
                  ? m.practice.lastOutcome === 'correct'
                  : m.practice.lastOutcome !== 'correct')) &&
            (!q.q ||
              `${m.snapshot.question.prompt}\n${m.snapshot.original.explanation}\n${m.annotation.note}`
                .toLocaleLowerCase('en')
                .includes(q.q.toLocaleLowerCase('en'))) &&
            (!cursor || m.id > cursor),
        );
      return { items: rows.slice(0, 30), nextCursor: rows.length > 30 ? rows[29]!.id : null };
    },
    get: (uid: string, id: unknown) => repo.get(uid, uuid.parse(id)),
    annotate(uid: string, id: unknown, key: unknown, body: unknown) {
      const p = mistakeAnnotationPatchSchema.parse(body);
      return repo.annotate(uid, uuid.parse(id), uuid.parse(key), p.expectedRevision, p.annotation);
    },
    start(uid: string, key: unknown, body: unknown) {
      return repo.start(
        uid,
        uuid.parse(key),
        uuid.parse(mistakePracticeStartSchema.parse(body).mistakeId),
      );
    },
    active: (uid: string) => repo.active(uid),
    practice: (uid: string, id: unknown) => repo.getPractice(uid, uuid.parse(id)),
    submit(uid: string, id: unknown, key: unknown, body: unknown) {
      const p = mistakePracticeSubmitSchema.parse(body);
      return repo.finish(
        uid,
        uuid.parse(id),
        uuid.parse(key),
        'submit',
        p.expectedRevision,
        p.selectedOptionIds,
      );
    },
    cancel(uid: string, id: unknown, key: unknown, body: unknown) {
      return repo.finish(
        uid,
        uuid.parse(id),
        uuid.parse(key),
        'cancel',
        mistakePracticeCancelSchema.parse(body).expectedRevision,
        [],
      );
    },
    history(uid: string, query: unknown) {
      const p = z.object({ cursor: uuid.optional() }).strict().parse(query);
      return repo.history(uid, p.cursor);
    },
    async priorities(uid: string) {
      const rows = await repo.all(uid),
        topics = new Map<
          string,
          {
            curriculum: MistakeSnapshot['source']['curriculum'];
            courseId: string;
            topicId: string;
            courseTitle: string;
            topicTitle: string;
            recordedMisses: number;
            awaitingCorrectRetry: number;
          }
        >();
      for (const m of rows) {
        const s = m.snapshot,
          key = JSON.stringify([s.source.curriculum, s.question.courseId, s.question.topicId]),
          row = topics.get(key) ?? {
            curriculum: s.source.curriculum,
            courseId: s.question.courseId,
            topicId: s.question.topicId,
            courseTitle: s.courseTitle,
            topicTitle: s.topicTitle,
            recordedMisses: 0,
            awaitingCorrectRetry: 0,
          };
        row.recordedMisses++;
        if (m.practice.lastOutcome !== 'correct') row.awaitingCorrectRetry++;
        topics.set(key, row);
      }
      const sorted = [...topics.values()].sort(
        (a, b) =>
          b.awaitingCorrectRetry - a.awaitingCorrectRetry ||
          b.recordedMisses - a.recordedMisses ||
          JSON.stringify(a).localeCompare(JSON.stringify(b)),
      );
      return {
        items: sorted.slice(0, 20),
        topicCount: sorted.length,
        basis:
          'Imported objective misses, not all assessment questions; these counts are practice priorities, not accuracy or mastery.',
      };
    },
  };
}
