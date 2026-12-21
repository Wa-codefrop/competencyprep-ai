import { createHash, randomUUID } from 'node:crypto';
import {
  FieldPath,
  type Firestore,
  type Transaction,
  type DocumentReference,
} from 'firebase-admin/firestore';
import { z } from 'zod';
import {
  studyMaterialSchema,
  revisionGenerationSchema,
  type RevisionGeneration,
  revisionSettingsSchema,
  revisionHistorySchema,
  revisionNotificationSchema,
  type StudyMaterial,
  type StudyMaterialInput,
  type RevisionFeedbackSource,
  type RevisionRating,
  type RevisionSettings,
} from '@competencyprep/contracts';
import { ApiError } from '../domain.js';
import { assessmentRecordDigest as digest } from '../assessments/record-digest.js';
import { initialSchedule, revisionDay, reviewSchedule } from './policy.js';

const controlSchema = z
  .object({
    count: z.number().int().min(0).max(300),
    generations: z.number().int().min(0).max(100).default(0),
    operations: z.number().int().min(0).max(20000),
    settings: revisionSettingsSchema,
    lastReminderAt: z.string().datetime().nullable(),
    reminderIds: z.array(z.string().uuid()).max(30),
  })
  .strict();
const initialControl = () =>
  controlSchema.parse({
    count: 0,
    operations: 0,
    settings: { timeZone: 'UTC', remindersEnabled: false, revision: 0 },
    lastReminderAt: null,
    reminderIds: [],
  });
export function revisionRepository(db: Firestore, now = () => new Date()) {
  const owner = (uid: string) => db.collection('users').doc(encodeURIComponent(uid)),
    materials = (uid: string) => owner(uid).collection('studyMaterials'),
    control = (uid: string) => owner(uid).collection('private').doc('revisionWorkspace'),
    notifications = (uid: string) => owner(uid).collection('revisionNotifications');
  const readControl = (value: unknown) => (value ? controlSchema.parse(value) : initialControl());
  const readMaterial = (value: unknown) => {
    if (!value) throw new ApiError(404, 'NOT_FOUND', 'Study material not found.');
    return studyMaterialSchema.parse(value);
  };
  async function mutate<T>(
    uid: string,
    key: string,
    input: unknown,
    action: (tx: Transaction, state: z.infer<typeof controlSchema>, at: string) => Promise<T>,
  ): Promise<T> {
    return db.runTransaction(async (tx) => {
      const receipt = owner(uid).collection('revisionOperations').doc(key),
        requestHash = digest(input),
        previous = await tx.get(receipt);
      if (previous.exists) {
        if (previous.data()!.requestHash !== requestHash)
          throw new ApiError(
            409,
            'IDEMPOTENCY_CONFLICT',
            'This request identifier belongs to another operation.',
          );
        return previous.data()!.result as T;
      }
      const state = readControl((await tx.get(control(uid))).data());
      if (state.operations >= 20000)
        throw new ApiError(
          429,
          'REVISION_OPERATION_LIMIT',
          'The retained revision-operation limit has been reached.',
        );
      const at = now().toISOString(),
        result = await action(tx, state, at);
      state.operations++;
      tx.set(control(uid), controlSchema.parse(state));
      tx.create(receipt, { requestHash, result, at });
      return result;
    });
  }
  const generations = (uid: string) => owner(uid).collection('revisionGenerations');
  const readGeneration = (value: unknown) => {
    if (!value) throw new ApiError(404, 'NOT_FOUND', 'Generation not found.');
    return revisionGenerationSchema.parse(value);
  };
  return {
    async generationSlot(uid: string, id: string) {
      const [saved, workspace] = await db.getAll(generations(uid).doc(id), control(uid));
      const state = readControl(workspace!.data());
      if (!saved!.exists && (state.generations >= 100 || state.operations >= 20000))
        throw new ApiError(
          429,
          'GENERATION_LIMIT',
          'The retained generation or operation limit has been reached.',
        );
    },
    async generation(uid: string, id: string) {
      return readGeneration((await generations(uid).doc(id).get()).data());
    },
    async generations(uid: string, cursor?: string) {
      let query = generations(uid).orderBy(FieldPath.documentId()).limit(31);
      if (cursor) query = query.startAfter(cursor);
      const docs = (await query.get()).docs;
      const items = docs.slice(0, 30).map((d) => readGeneration(d.data()));
      return { items, nextCursor: docs.length > 30 ? items[29]!.id : null };
    },
    saveGeneration(uid: string, value: RevisionGeneration) {
      return mutate(uid, value.id, { operation: 'generation', value }, async (tx, state) => {
        if (state.generations >= 100)
          throw new ApiError(
            429,
            'GENERATION_LIMIT',
            'An account may retain 100 generated drafts.',
          );
        const source = readMaterial((await tx.get(materials(uid).doc(value.sourceId))).data());
        if (source.revision !== value.sourceRevision)
          throw new ApiError(409, 'REVISION_CONFLICT', 'The source changed during generation.');
        tx.create(generations(uid).doc(value.id), revisionGenerationSchema.parse(value));
        state.generations++;
        return { id: value.id, revision: 0 };
      });
    },
    applyGeneration(uid: string, id: string, key: string, selected: number[]) {
      return mutate(
        uid,
        key,
        { operation: 'apply-generation', id, selected },
        async (tx, state, at) => {
          const target = generations(uid).doc(id),
            draft = readGeneration((await tx.get(target)).data()),
            source = readMaterial((await tx.get(materials(uid).doc(draft.sourceId))).data());
          if (draft.status !== 'draft' || draft.revision !== 0)
            throw new ApiError(
              409,
              'GENERATION_APPLIED',
              'These drafts have already been reviewed and saved.',
            );
          if (source.revision !== draft.sourceRevision)
            throw new ApiError(
              409,
              'REVISION_CONFLICT',
              'The source changed. Generate a fresh draft.',
            );
          if (selected.some((i) => !draft.items[i]))
            throw new ApiError(422, 'DRAFT_SELECTION_INVALID', 'Choose existing drafts.');
          if (state.count + selected.length > 300)
            throw new ApiError(
              429,
              'STUDY_MATERIAL_LIMIT',
              'An account may retain 300 study materials.',
            );
          const ids = selected.map(() => randomUUID());
          selected.forEach((index, i) => {
            const material = studyMaterialSchema.parse({
              ...draft.items[index],
              id: ids[i],
              kind: draft.format === 'summary' ? 'note' : 'flashcard',
              subject: draft.subject,
              folder: draft.folder,
              bookmarked: false,
              origin: 'ai-assisted',
              generation: {
                generationId: id,
                sourceId: source.id,
                sourceRevision: source.revision,
                providerId: draft.providerId,
                model: draft.model,
                promptVersion: draft.promptVersion,
              },
              revision: 0,
              createdAt: at,
              updatedAt: at,
              schedule:
                draft.format === 'summary'
                  ? null
                  : initialSchedule(revisionDay(new Date(at), state.settings.timeZone)),
            });
            tx.create(materials(uid).doc(ids[i]!), material);
          });
          state.count += ids.length;
          tx.set(
            target,
            revisionGenerationSchema.parse({
              ...draft,
              status: 'applied',
              revision: 1,
              appliedIds: ids,
            }),
          );
          return { id, revision: 1, appliedIds: ids };
        },
      );
    },
    async settings(uid: string): Promise<RevisionSettings> {
      return readControl((await control(uid).get()).data()).settings;
    },
    settingsUpdate(
      uid: string,
      key: string,
      expectedRevision: number,
      settings: Omit<RevisionSettings, 'revision'>,
    ) {
      return mutate(
        uid,
        key,
        { operation: 'settings', expectedRevision, settings },
        async (_tx, state) => {
          if (state.settings.revision !== expectedRevision)
            throw new ApiError(
              409,
              'REVISION_CONFLICT',
              'Revision preferences changed. Reload before saving.',
            );
          state.settings = revisionSettingsSchema.parse({
            ...settings,
            revision: expectedRevision + 1,
          });
          return state.settings;
        },
      );
    },
    async all(uid: string): Promise<StudyMaterial[]> {
      const result = await materials(uid).orderBy(FieldPath.documentId()).limit(301).get();
      if (result.size > 300)
        throw new ApiError(
          503,
          'REVISION_UNAVAILABLE',
          'Study materials exceed the supported bound.',
        );
      return result.docs.map((doc) => studyMaterialSchema.parse(doc.data()));
    },
    async get(uid: string, id: string) {
      return readMaterial((await materials(uid).doc(id).get()).data());
    },
    create(uid: string, key: string, input: StudyMaterialInput, feedback?: RevisionFeedbackSource) {
      const request = feedback
        ? { operation: 'copy-feedback', source: feedback.source }
        : { operation: 'create', input };
      return mutate(uid, key, request, async (tx, state, at) => {
        if (state.count >= 300)
          throw new ApiError(
            429,
            'STUDY_MATERIAL_LIMIT',
            'An account may retain 300 study materials.',
          );
        const result = studyMaterialSchema.parse({
          ...input,
          id: key,
          revision: 0,
          ...(feedback
            ? { origin: 'assessment-feedback', feedback }
            : { origin: 'student-authored' }),
          createdAt: at,
          updatedAt: at,
          schedule:
            input.kind === 'flashcard'
              ? initialSchedule(revisionDay(new Date(at), state.settings.timeZone))
              : null,
        });
        tx.create(materials(uid).doc(key), result);
        state.count++;
        return { id: result.id, revision: result.revision };
      });
    },
    update(
      uid: string,
      id: string,
      key: string,
      expectedRevision: number,
      input: StudyMaterialInput,
    ) {
      return mutate(
        uid,
        key,
        { operation: 'update', id, expectedRevision, input },
        async (tx, _state, at) => {
          const target = materials(uid).doc(id),
            previous = readMaterial((await tx.get(target)).data());
          if (previous.revision !== expectedRevision)
            throw new ApiError(
              409,
              'REVISION_CONFLICT',
              'Study material changed. Reload before saving.',
            );
          if (previous.kind !== input.kind)
            throw new ApiError(
              422,
              'MATERIAL_KIND_IMMUTABLE',
              'Create a new entry to use a different material type.',
            );
          const result = studyMaterialSchema.parse({
            ...previous,
            ...input,
            revision: previous.revision + 1,
            updatedAt: at,
          });
          tx.set(target, result);
          return { id: result.id, revision: result.revision };
        },
      );
    },
    remove(uid: string, id: string, key: string, expectedRevision: number) {
      return mutate(uid, key, { operation: 'delete', id, expectedRevision }, async (tx, state) => {
        const target = materials(uid).doc(id),
          previous = readMaterial((await tx.get(target)).data());
        if (previous.revision !== expectedRevision)
          throw new ApiError(
            409,
            'REVISION_CONFLICT',
            'Study material changed. Reload before deleting.',
          );
        tx.delete(target);
        state.count--;
        return { deleted: true, id };
      });
    },
    review(uid: string, id: string, key: string, expectedRevision: number, rating: RevisionRating) {
      return mutate(
        uid,
        key,
        { operation: 'review', id, expectedRevision, rating },
        async (tx, state, at) => {
          const target = materials(uid).doc(id),
            previous = readMaterial((await tx.get(target)).data());
          if (previous.revision !== expectedRevision)
            throw new ApiError(
              409,
              'REVISION_CONFLICT',
              'This card changed. Reload before reviewing.',
            );
          if (previous.kind !== 'flashcard' || !previous.schedule)
            throw new ApiError(
              422,
              'NOT_A_FLASHCARD',
              'Only flashcards have a self-review schedule.',
            );
          const today = revisionDay(new Date(at), state.settings.timeZone),
            next = reviewSchedule(previous.schedule, rating, today),
            material = studyMaterialSchema.parse({
              ...previous,
              schedule: next.schedule,
              revision: previous.revision + 1,
              updatedAt: at,
            }),
            review = revisionHistorySchema.parse({
              id: key,
              materialId: id,
              reviewedAt: at,
              reviewedOn: today,
              timeZone: state.settings.timeZone,
              rating,
              intervalDays: next.intervalDays,
              dueOn: next.schedule.dueOn,
              materialRevision: material.revision,
              policyVersion: 'self-review-v1',
              evidenceType: 'self-reported-practice',
            });
          tx.set(target, material);
          tx.create(owner(uid).collection('revisionHistory').doc(key), review);
          return { id: material.id, revision: material.revision, review };
        },
      );
    },
    async history(uid: string, cursor?: string) {
      let query = owner(uid)
        .collection('revisionHistory')
        .orderBy(FieldPath.documentId())
        .limit(31);
      if (cursor) query = query.startAfter(cursor);
      const docs = (await query.get()).docs,
        items = docs.slice(0, 30).map((doc) => revisionHistorySchema.parse(doc.data()));
      return { items, nextCursor: docs.length > 30 ? items[29]!.id : null };
    },
    async materializeReminder(uid: string) {
      return db.runTransaction(async (tx) => {
        const state = readControl((await tx.get(control(uid))).data()),
          at = now(),
          today = revisionDay(at, state.settings.timeZone);
        if (!state.settings.remindersEnabled) return { created: false, reason: 'disabled' };
        const hex = createHash('sha256').update(`revision-due:${today}`).digest('hex'),
          id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`,
          target = notifications(uid).doc(id);
        if ((await tx.get(target)).exists) return { created: false, reason: 'already-created' };
        if (state.lastReminderAt && at.getTime() - Date.parse(state.lastReminderAt) < 20 * 3600000)
          return { created: false, reason: 'frequency-limit' };
        const docs = await tx.get(materials(uid).limit(301));
        if (docs.size > 300)
          throw new ApiError(
            503,
            'REVISION_UNAVAILABLE',
            'Study materials exceed the supported bound.',
          );
        const dueCount = docs.docs
          .map((doc) => studyMaterialSchema.parse(doc.data()))
          .filter((m) => m.kind === 'flashcard' && m.schedule && m.schedule.dueOn <= today).length;
        if (!dueCount) return { created: false, reason: 'no-due-cards' };
        const value = revisionNotificationSchema.parse({
          id,
          kind: 'revision-due',
          dueOn: today,
          timeZone: state.settings.timeZone,
          dueCount,
          createdAt: at.toISOString(),
          readAt: null,
        });
        tx.create(target, value);
        for (const old of state.reminderIds.slice(0, Math.max(0, state.reminderIds.length - 29)))
          tx.delete(notifications(uid).doc(old));
        state.reminderIds = [...state.reminderIds.slice(-29), id];
        state.lastReminderAt = at.toISOString();
        tx.set(control(uid), state);
        return { created: true, notification: value };
      });
    },
    async notifications(uid: string) {
      return (await notifications(uid).orderBy('createdAt', 'desc').limit(30).get()).docs.map(
        (doc) => revisionNotificationSchema.parse(doc.data()),
      );
    },
    async markRead(uid: string, id: string) {
      return db.runTransaction(async (tx) => {
        const target: DocumentReference = notifications(uid).doc(id),
          doc = await tx.get(target);
        if (!doc.exists) throw new ApiError(404, 'NOT_FOUND', 'Notification not found.');
        const value = revisionNotificationSchema.parse(doc.data());
        if (!value.readAt) {
          value.readAt = now().toISOString();
          tx.set(target, value);
        }
        return value;
      });
    },
  };
}
