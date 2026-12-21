import { z } from 'zod';
import {
  studyEventInputSchema,
  studyPreferencesSchema,
  studyCheckSchema,
  revisionGenerationInputSchema,
  revisionFeedbackInputSchema,
  revisionGenerationApplySchema,
  mistakeImportSchema,
  mistakeAnnotationPatchSchema,
  mistakePracticeStartSchema,
  mistakePracticeSubmitSchema,
  mistakePracticeCancelSchema,
} from '@competencyprep/contracts';
import {
  studyMaterialInputSchema,
  materialPatchSchema,
  revisionReviewInputSchema,
  revisionSettingsPatchSchema,
} from '@competencyprep/contracts';
const response = {
  description:
    'Owner-scoped data envelope. Material mutations return content-free id/revision acknowledgments; GET retrieves current content.',
};
const errors = Object.fromEntries(
  ['400', '401', '403', '404', '409', '422', '423', '429', '500', '502', '503'].map((code) => [
    code,
    { description: 'Sanitized error envelope' },
  ]),
);
const id = { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } };
const key = {
  name: 'Idempotency-Key',
  in: 'header',
  required: true,
  schema: { type: 'string', format: 'uuid' },
};
const body = (schema: z.ZodType) => ({
  required: true,
  content: { 'application/json': { schema: z.toJSONSchema(schema) } },
});
const operation = (summary: string, schema?: z.ZodType, parameters: unknown[] = []) => ({
  summary,
  parameters,
  ...(schema ? { requestBody: body(schema) } : {}),
  responses: { '200': response, ...errors },
});
export const revisionOpenapiPaths = {
  '/study-reminders': { get: operation('List private preferences, schedules and in-app notices') },
  '/study-reminders/preferences': {
    put: operation('Set opted-in categories', studyPreferencesSchema),
  },
  '/study-reminders/events': {
    post: operation('Schedule an assessment, mock or exam', studyEventInputSchema, [key]),
  },
  '/study-reminders/events/{id}': {
    delete: operation('Cancel schedule and remove its notices', undefined, [id]),
  },
  '/study-reminders/check': {
    post: operation(
      'Check eligible private schedules and optional active roadmap',
      studyCheckSchema,
    ),
  },
  '/study-reminders/notices/{id}': {
    patch: operation('Mark a study notice read', z.object({ read: z.literal(true) }).strict(), [
      id,
    ]),
  },
  '/revision-feedback': {
    post: {
      ...operation(
        'Copy authorized saved criterion explanations into an editable private revision note',
        revisionFeedbackInputSchema,
        [key],
      ),
      responses: { '201': response, ...errors },
    },
  },
  '/revision-generations': {
    get: operation(
      'Own retained AI drafts,30/page, UUID cursor;100 requests/account; private cached output is retained',
    ),
    post: operation(
      'Generate bounded cards or one summary from a saved owner material with explicit AI consent, source revision and shared AI jobs/Part B gate',
      revisionGenerationInputSchema,
      [key],
    ),
  },
  '/revision-generations/{id}': {
    get: operation(
      'Read own retained draft and server provider/model/source provenance',
      undefined,
      [id],
    ),
  },
  '/revision-generations/{id}/apply': {
    post: operation(
      'Explicitly save selected drafts as new AI-assisted study materials, atomically once, source-revision fenced; no mastery',
      revisionGenerationApplySchema,
      [id, key],
    ),
  },
  '/mistake-imports': {
    post: operation(
      'Import objective misses only from own submitted practice/checkpoint results or mentor formative results; atomic source/question dedup; no client keys or scores',
      mistakeImportSchema,
      [key],
    ),
  },
  '/mistakes': {
    get: operation(
      'Own assessment-recorded misses;30/page, bounded1000; q/topicId/courseId/sourceKind/bookmarked/practiceStatus/cursor filters',
    ),
  },
  '/mistakes/{id}': {
    get: operation(
      'Own immutable source question/answer/explanation and separate personal notes/retry statistics',
      undefined,
      [id],
    ),
    patch: operation(
      'Edit note/bookmark only, revision-fenced and idempotent; source history is immutable',
      mistakeAnnotationPatchSchema,
      [id, key],
    ),
  },
  '/mistake-priorities': {
    get: operation(
      'Top20 topic practice priorities from recorded misses and latest retry, not all-question accuracy/mastery',
    ),
  },
  '/mistake-practice': {
    post: {
      ...operation(
        'Create separate question retry, one active/owner; no key before submission',
        mistakePracticeStartSchema,
        [key],
      ),
      responses: { '201': response, ...errors },
    },
  },
  '/mistake-practice/active': {
    get: operation(
      'Resume own active retry or null; no correct options/explanations before submission',
    ),
  },
  '/mistake-practice/history': {
    get: operation(
      'Own saved retry/cancellation metadata,30/page in document-ID order, optional UUID cursor',
    ),
  },
  '/mistake-practice/{id}': {
    get: operation(
      'Own retry view; immutable result only after submission; no mastery',
      undefined,
      [id],
    ),
  },
  '/mistake-practice/{id}/submit': {
    post: operation(
      'Backend exact-set grading of issued options; immutable new practice result; original grades stay unchanged',
      mistakePracticeSubmitSchema,
      [id, key],
    ),
  },
  '/mistake-practice/{id}/cancel': {
    post: operation(
      'Cancel own active retry and release active slot without a result/history grade',
      mistakePracticeCancelSchema,
      [id, key],
    ),
  },
  '/study-materials': {
    get: operation(
      'List own materials; bounded300 records,30/page; filters kind/subject/folder/bookmarked/q, UUID cursor',
    ),
    post: {
      ...operation(
        'Create student-authored flashcard, note or personal mistake; no mastery evidence',
        studyMaterialInputSchema,
        [key],
      ),
      responses: { '201': response, ...errors },
    },
  },
  '/study-materials/{id}': {
    get: operation(
      'Read own current material; foreign and absent identifiers return404',
      undefined,
      [id],
    ),
    patch: operation(
      'Replace editable content with revision fence; kind and review schedule immutable',
      materialPatchSchema,
      [id, key],
    ),
    delete: operation(
      'Delete own content; content-free immutable review/operation metadata retained',
      z.object({ expectedRevision: z.number().int().min(0) }).strict(),
      [id, key],
    ),
  },
  '/revision': {
    get: operation(
      'Next50 due flashcards and full bounded count using owner civil date/timezone; self-report only',
    ),
  },
  '/revision/{id}/review': {
    post: operation(
      'Idempotent due-card self-review; adaptive1/3/7/14/30 days; no score/mastery write',
      revisionReviewInputSchema,
      [id, key],
    ),
  },
  '/revision-history': {
    get: operation('Owner review history30/page, document-ID order, optional UUID cursor'),
  },
  '/me/revision-settings': {
    get: operation('Timezone and revision reminder consent; default UTC and disabled'),
    put: operation(
      'Revision-fenced owner settings; changing timezone never rewrites history',
      revisionSettingsPatchSchema,
      [key],
    ),
  },
  '/revision-reminders': {
    post: operation(
      'Materialize one consented in-app due reminder per civil date, at least20h apart; no push/email/background delivery',
      z.object({}).strict(),
    ),
  },
  '/notifications': { get: operation('Own most recent30 revision reminders, newest first') },
  '/notifications/{id}': {
    patch: operation(
      'Idempotently mark own notification read',
      z.object({ read: z.literal(true) }).strict(),
      [id],
    ),
  },
};
