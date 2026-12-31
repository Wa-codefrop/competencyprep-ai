import { localRecognition } from './library/recognition.js';
import { videoInspector } from './library/video.js';
import { audioInspector } from './library/audio.js';
import { documentExtractor } from './library/documents.js';
import { libraryInventory } from './library/inventory.js';
import { imageInspector } from './library/images.js';
import { libraryMaintenance } from './library/maintenance.js';
import { getStorage } from 'firebase-admin/storage';
import { libraryRepository } from './library/repository.js';
import { privateObjects } from './library/objects.js';
import { localTextScan } from './library/inspection.js';
import { libraryService } from './library/service.js';
import { studyReminderRepository } from './reminders/repository.js';
import { performanceSources } from './analytics/source.js';
import { performanceService } from './analytics/service.js';
import { placementRepository } from './placement/repository.js';
import { placementService } from './placement/service.js';
import { assessmentRemediationService } from './assessments/remediation.js';
import { practiceEvaluationService } from './assessments/practice-evaluation.js';
import { assessmentContentService } from './assessments/content-service.js';
import { aiJobs } from './ai/jobs.js';
import { checkpointEvaluationService } from './assessments/checkpoint-evaluation.js';
import { promptExamService } from './assessments/prompt-exam.js';
import { aiAccess } from './ai/access.js';
import { revisionRepository } from './revision/repository.js';
import { revisionGenerationService } from './revision/generation-service.js';
import { feedbackSource } from './revision/feedback-source.js';
import { revisionService } from './revision/service.js';
import { mistakeRepository } from './revision/mistake-repository.js';
import { mistakeService } from './revision/mistake-service.js';
import { formativeSource } from './revision/formative-source.js';
import { mistakeSources } from './revision/mistake-sources.js';
import { createHash } from 'node:crypto';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore';
import { profileSchema, type ProfilePatch } from '@competencyprep/contracts';
import type { AppConfig } from './config.js';
import type { Identity, IdentityProvider, ProfileRepository } from './domain.js';
import { integrationRepository } from './ai/repository.js';
import { providerRegistry } from './ai/providers.js';
import { credentialVault } from './ai/vault.js';
import { vaultKey } from './ai/key.js';
import { aiIntegrationService } from './ai/service.js';
import { providerTransport } from './ai/transport.js';
import { preferencesRepository } from './learning/preferences.js';
import { curriculumCatalogue } from './learning/catalogue.js';
import { roadmapRepository } from './roadmaps/repository.js';
import { roadmapService } from './roadmaps/service.js';
import { roadmapRecommendations } from './roadmaps/ai.js';
import { serialByKey } from './serial.js';
import { memoryRepository } from './memory/repository.js';
import { memoryService } from './memory/service.js';

import { mentorRepository } from './mentor/repository.js';
import { mentorService } from './mentor/service.js';
import { assessmentBankRepository } from './assessments/bank-repository.js';
import { assessmentBankService } from './assessments/bank-service.js';
import { attemptRepository } from './assessments/attempt-repository.js';
import { assessmentAttemptService } from './assessments/attempt-service.js';
import { checkpointRepository } from './assessments/checkpoint-repository.js';
import { checkpointService } from './assessments/checkpoint-service.js';
import { checkpointSessionRepository } from './assessments/checkpoint-session-repository.js';
import { checkpointSessionService } from './assessments/checkpoint-session-service.js';

export function firebaseServices(config: AppConfig) {
  if (config.local) {
    // Emulator-only processes must not probe cloud metadata for credentials.
    process.env.METADATA_SERVER_DETECTION = 'none';
    process.env.FIREBASE_AUTH_EMULATOR_HOST = config.FIREBASE_AUTH_EMULATOR_HOST;
    process.env.FIRESTORE_EMULATOR_HOST = config.FIRESTORE_EMULATOR_HOST;
    process.env.FIREBASE_STORAGE_EMULATOR_HOST = config.FIREBASE_STORAGE_EMULATOR_HOST;
    process.env.STORAGE_EMULATOR_HOST = 'http://' + config.FIREBASE_STORAGE_EMULATOR_HOST;
  }
  const app =
    getApps().find((a) => a.name === config.FIREBASE_PROJECT_ID) ??
    initializeApp({ projectId: config.FIREBASE_PROJECT_ID }, config.FIREBASE_PROJECT_ID);
  const auth = getAuth(app);
  const db = getFirestore(app);
  const consumeSerial = serialByKey();
  const identities: IdentityProvider = {
    async verify(token) {
      const claims = await auth.verifyIdToken(token, true);
      return {
        uid: claims.uid,
        email: claims.email ?? null,
        emailVerified: claims.email_verified === true,
        displayName: typeof claims.name === 'string' ? claims.name.slice(0, 120) : '',
        authTime: claims.auth_time,
        capabilities: Array.isArray(claims.capabilities)
          ? claims.capabilities.filter((v): v is string => typeof v === 'string')
          : [],
      };
    },
    async revoke(uid) {
      await auth.revokeRefreshTokens(uid);
    },
  };
  const profileRef = (uid: string) => db.collection('users').doc(encodeURIComponent(uid));
  const profiles: ProfileRepository = {
    async get(identity) {
      const ref = profileRef(identity.uid);
      await db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists)
          transaction.create(ref, {
            displayName: identity.displayName.trim() || 'Learner',
            schemaVersion: 1,
            createdAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          });
      });
      const data = (await ref.get()).data();
      return profileSchema.parse({
        uid: identity.uid,
        email: identity.email,
        emailVerified: identity.emailVerified,
        displayName: data?.displayName,
        createdAt: (data?.createdAt as Timestamp).toDate().toISOString(),
        updatedAt: (data?.updatedAt as Timestamp).toDate().toISOString(),
      });
    },
    async update(identity: Identity, patch: ProfilePatch) {
      await this.get(identity);
      await profileRef(identity.uid).update({
        displayName: patch.displayName,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return this.get(identity);
    },
    async consume(uid, limit) {
      const minute = Math.floor(Date.now() / 60000);
      const id = createHash('sha256').update(`${uid}:${minute}`).digest('hex');
      return consumeSerial(id, () =>
        db.runTransaction(async (transaction) => {
          const ref = db.collection('apiRateWindows').doc(id);
          const data = (await transaction.get(ref)).data();
          if (Number(data?.count ?? 0) >= limit) return false;
          transaction.set(ref, {
            count: Number(data?.count ?? 0) + 1,
            expiresAt: Timestamp.fromMillis((minute + 2) * 60000),
          });
          return true;
        }),
      );
    },
    async audit(uid, action, requestId) {
      await db.collection('auditEvents').add({
        actorId: uid,
        action,
        requestId,
        createdAt: FieldValue.serverTimestamp(),
        outcome: 'success',
      });
    },
  };
  const key = vaultKey(config);
  const providers = providerRegistry(config.AI_CUSTOM_PROVIDERS, config.local);
  const credentials = integrationRepository(db);
  const vault = key ? credentialVault(key) : undefined;
  const transport = providerTransport();
  const access = aiAccess(db);
  const aiIntegrations = aiIntegrationService({
    providers,
    repository: credentials,
    vault,
    transport,
    access,
  });
  const jobs = aiJobs({ db, providers, credentials, vault, transport, access });
  const catalogue = curriculumCatalogue(db);
  const assessmentBankStore = assessmentBankRepository(db);
  const assessmentBanks = assessmentBankService(assessmentBankStore, catalogue);
  const checkpointDefinitions = checkpointRepository(db);
  const checkpoints = checkpointService(checkpointDefinitions, assessmentBankStore, catalogue);
  const assessmentAttempts = assessmentAttemptService(
    attemptRepository(db),
    assessmentBankStore,
    catalogue,
    jobs,
  );
  const memory = memoryService(memoryRepository(db), catalogue);
  const checkpointSessions = checkpointSessionService(
    checkpointSessionRepository(db),
    checkpointDefinitions,
    assessmentBankStore,
    catalogue,
    memory,
  );
  const checkpointEvaluations = checkpointEvaluationService(
    db,
    checkpointSessionRepository(db),
    catalogue,
    jobs,
  );
  const assessmentContent = assessmentContentService(
    db,
    assessmentAttempts,
    checkpointSessions,
    catalogue,
    jobs,
  );
  const practiceEvaluations = practiceEvaluationService(db, assessmentAttempts, jobs);
  const promptExams = promptExamService(db, access, jobs, assessmentAttempts);
  const preferences = preferencesRepository(db);
  const roadmaps = roadmapService(
    roadmapRepository(db),
    catalogue,
    roadmapRecommendations({ db, providers, credentials, vault, transport, access }),
  );
  const assessmentRemediation = assessmentRemediationService(
    checkpointEvaluations,
    checkpointSessions,
    roadmaps,
  );
  const mentor = mentorService({
    repository: mentorRepository(db, () => new Date(), {
      ownerRequests: config.MENTOR_DAILY_REQUESTS,
      ownerTokens: config.MENTOR_DAILY_TOKENS,
      globalRequests: config.MENTOR_GLOBAL_REQUESTS,
      globalTokens: config.MENTOR_GLOBAL_TOKENS,
    }),
    memory,
    preferences,
    roadmaps,
    credentials,
    providers,
    vault,
    transport,
    access,
    enabled:
      config.AI_MENTOR_ENABLED === undefined ? config.local : config.AI_MENTOR_ENABLED === 'true',
  });
  const libraryStore = libraryRepository(db);
  const libraryPolicy = {
    formats: [
      ...config.LIBRARY_TEXT_FORMATS,
      ...(config.LIBRARY_IMAGE_FORMATS ?? []),
      ...(config.LIBRARY_VIDEO_FORMATS ?? []),
      ...(config.LIBRARY_AUDIO_FORMATS ?? []),
      ...(config.LIBRARY_DOCUMENT_FORMATS ?? []),
    ],
    maxDocumentBytes: config.LIBRARY_MAX_DOCUMENT_BYTES,
    maxAudioBytes: config.LIBRARY_MAX_AUDIO_BYTES,
    maxVideoBytes: config.LIBRARY_MAX_VIDEO_BYTES,
    maxImageBytes: config.LIBRARY_MAX_IMAGE_BYTES,
    allowanceBytes: config.LIBRARY_ALLOWANCE_BYTES,
    maxFileBytes: config.LIBRARY_MAX_TEXT_BYTES,
    dailyLimit: config.LIBRARY_DAILY_UPLOADS,
    scanLimit: config.LIBRARY_DAILY_SCANS,
  };
  const libraryBucket = config.local
    ? getStorage(app).bucket(config.FIREBASE_PROJECT_ID + '.appspot.com')
    : undefined;
  const library = libraryBucket
    ? libraryService(
        libraryStore,
        privateObjects(libraryBucket),
        config.APP_ENV === 'test' && process.env.LIBRARY_TEST_SOCKET
          ? (bytes) => localTextScan(bytes, process.env.LIBRARY_TEST_SOCKET)
          : localTextScan,
        libraryPolicy,
        config.LIBRARY_IMAGE_SOCKET ? imageInspector(config.LIBRARY_IMAGE_SOCKET) : undefined,
        config.LIBRARY_DOCUMENT_SOCKET
          ? documentExtractor(config.LIBRARY_DOCUMENT_SOCKET)
          : undefined,
        config.LIBRARY_AUDIO_SOCKET ? audioInspector(config.LIBRARY_AUDIO_SOCKET) : undefined,
        config.LIBRARY_VIDEO_SOCKET ? videoInspector(config.LIBRARY_VIDEO_SOCKET) : undefined,
        localRecognition({
          pdf: config.LIBRARY_OCR_ENABLED === 'true' ? config.LIBRARY_DOCUMENT_SOCKET : undefined,
          audio:
            config.LIBRARY_TRANSCRIPTION_ENABLED === 'true'
              ? config.LIBRARY_AUDIO_SOCKET
              : undefined,
          video:
            config.LIBRARY_TRANSCRIPTION_ENABLED === 'true'
              ? config.LIBRARY_VIDEO_SOCKET
              : undefined,
        }),
      )
    : undefined;
  const cleanup =
    library &&
    libraryMaintenance(db, async (uid) => {
      await library.list(uid, true);
    });
  const inventory = libraryBucket && libraryInventory(libraryBucket, libraryStore);
  const revision = revisionService(
    revisionRepository(db),
    undefined,
    feedbackSource({
      practice: practiceEvaluations.get,
      checkpoint: checkpointEvaluations.get,
      prompt: promptExams.result,
      moderation: promptExams.moderation,
    }),
  );
  return {
    identities,
    profiles,
    aiIntegrations,
    preferences,
    catalogue,
    memory,
    roadmaps,
    mentor,
    revision,
    libraryJobs: config.local ? jobs : undefined,
    library,
    sweepLibrary:
      cleanup && inventory
        ? async () => {
            const due = await cleanup();
            const orphans = await inventory();
            return { processed: due.processed, failed: due.failed + orphans.failed };
          }
        : undefined,
    studyReminders: studyReminderRepository(
      db,
      undefined,
      config.local
        ? (tx, uid, at) => libraryStore.quotaWarning(tx, uid, at, libraryPolicy)
        : undefined,
    ),
    performance: performanceService({
      memory,
      roadmaps,
      revision,
      source: performanceSources(db, {
        attempts: assessmentAttempts,
        checkpoints: checkpointSessions,
        practice: practiceEvaluations,
        approved: checkpointEvaluations,
        writing: promptExams,
      }),
    }),
    placement: placementService(placementRepository(db), jobs),
    revisionGenerations: revisionGenerationService(revisionRepository(db), jobs),
    mistakes: mistakeService(
      mistakeRepository(db),
      mistakeSources(
        assessmentAttempts,
        checkpointSessions,
        catalogue,
        formativeSource(mentor, memory),
      ),
    ),
    assessmentBanks,
    assessmentAttempts,
    checkpoints,
    checkpointSessions,
    checkpointEvaluations,
    promptExams,
    assessmentContent,
    practiceEvaluations,
    assessmentRemediation,
    aiAccess: access,
  };
}
