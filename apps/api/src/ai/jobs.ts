import { randomUUID } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import type { AiProvider } from '@competencyprep/contracts';
import { ApiError, type Identity } from '../domain.js';
import type { CredentialVault, IntegrationRepository, ProviderTransport } from './types.js';
import { ownerTransport, type AiAccess } from './access.js';
import { attemptDigest } from '../assessments/attempt-policy.js';

export function aiJobs(deps: {
  db: Firestore;
  providers: AiProvider[];
  credentials: IntegrationRepository;
  vault?: CredentialVault;
  transport: ProviderTransport;
  access: AiAccess;
  now?: () => Date;
}) {
  const now = deps.now ?? (() => new Date());
  return {
    async run<T>(
      identity: Identity,
      namespace: string,
      id: string,
      input: unknown,
      parse: (value: unknown) => T,
      perform: (
        call: (prompt: string) => Promise<string>,
        provenance: { providerId: string; model: string },
      ) => Promise<T>,
      oneTime?: { beforeSend: () => Promise<void> },
    ): Promise<T> {
      if (!identity.emailVerified)
        throw new ApiError(
          403,
          'EMAIL_UNVERIFIED',
          'Verify your email before requesting AI evaluation.',
        );
      await deps.access.assertAllowed(identity.uid);
      const owner = deps.db.collection('users').doc(encodeURIComponent(identity.uid)),
        ref = owner.collection('assessmentAiJobs').doc(attemptDigest([namespace, id])),
        digest = attemptDigest([namespace, input]);
      const cached = await ref.get();
      if (cached.exists && cached.data()!.digest !== digest)
        throw new ApiError(
          409,
          'IDEMPOTENCY_CONFLICT',
          'This evaluation UUID belongs to different content.',
        );
      const consumed = () =>
        new ApiError(
          409,
          'AI_REQUEST_DELIVERED',
          'This one-time request was already processed. Start a new request to obtain another response.',
        );
      if (cached.data()?.status === 'delivered') throw consumed();
      if (cached.data()?.status === 'complete') return parse(cached.data()!.result);
      const connection = await deps.credentials.read(identity.uid),
        vault = deps.vault;
      if (!connection || !vault)
        throw new ApiError(
          409,
          'AI_NOT_CONFIGURED',
          'Save an AI connection before requesting evaluation.',
        );
      const provider = deps.providers.find(
        (p) => p.id === connection.providerId && p.baseUrl === connection.baseUrl,
      );
      if (!provider)
        throw new ApiError(
          409,
          'AI_ENDPOINT_CHANGED',
          'Save your current provider connection again.',
        );
      const lease = randomUUID(),
        day = now().toISOString().slice(0, 10),
        usage = owner.collection('private').doc('assessmentAiUsage'),
        global = deps.db.collection('assessmentAiUsage').doc(day);
      const previous = await deps.db.runTransaction(async (tx) => {
        const [job, used, globalUsed] = await tx.getAll(ref, usage, global),
          row = job!.data();
        if (row && row.digest !== digest)
          throw new ApiError(409, 'IDEMPOTENCY_CONFLICT', 'Evaluation content changed.');
        if (row?.status === 'delivered') throw consumed();
        if (row?.status === 'complete') return parse(row.result);
        if (row?.leaseUntil > now().getTime())
          throw new ApiError(409, 'AI_EVALUATION_ACTIVE', 'This evaluation is already running.');
        const count = used!.data()?.day === day ? used!.data()!.count : 0,
          total = globalUsed!.data()?.count ?? 0;
        if (!Number.isSafeInteger(count) || count < 0 || !Number.isSafeInteger(total) || total < 0)
          throw new ApiError(503, 'AI_USAGE_UNAVAILABLE', 'Evaluation limits are unavailable.');
        if (count >= 10 || total >= 100 || (row?.attempts ?? 0) >= 3)
          throw new ApiError(
            429,
            'AI_EVALUATION_LIMIT',
            'The evaluation request limit has been reached.',
          );
        tx.set(ref, {
          digest,
          status: 'running',
          lease,
          leaseUntil: now().getTime() + 1200000,
          attempts: (row?.attempts ?? 0) + 1,
        });
        tx.set(usage, {
          day,
          count: count + 1,
          reservedTokens: used!.data()?.day === day ? (used!.data()?.reservedTokens ?? 0) : 0,
        });
        tx.set(global, {
          count: total + 1,
          reservedTokens: globalUsed!.data()?.reservedTokens ?? 0,
        });
        return undefined;
      });
      if (previous !== undefined) return previous;
      try {
        const key = vault.open(
          identity.uid,
          `${provider.id}|${provider.baseUrl}`,
          connection.credential,
        );
        let calls = 0;
        const result = parse(
          await perform(
            async (prompt) => {
              if (++calls > 10 || Buffer.byteLength(prompt) > 100000)
                throw new ApiError(
                  413,
                  'AI_EVALUATION_TOO_LARGE',
                  'Evaluation exceeds its bounded request limit.',
                );
              // UTF-8 bytes conservatively bound input tokens; reserve output before sending.
              // Failed/uncertain requests retain their reservation rather than enabling free retries.
              const tokenDay = now().toISOString().slice(0, 10),
                tokenGlobal = deps.db.collection('assessmentAiUsage').doc(tokenDay),
                estimated = Buffer.byteLength(prompt) + 6000;
              await deps.db.runTransaction(async (tx) => {
                const [u, g] = await tx.getAll(usage, tokenGlobal),
                  same = u!.data()?.day === tokenDay,
                  ownerTokens = same ? (u!.data()?.reservedTokens ?? 0) : 0,
                  globalTokens = g!.data()?.reservedTokens ?? 0;
                if (
                  !Number.isSafeInteger(ownerTokens) ||
                  ownerTokens < 0 ||
                  !Number.isSafeInteger(globalTokens) ||
                  globalTokens < 0
                )
                  throw new ApiError(
                    503,
                    'AI_USAGE_UNAVAILABLE',
                    'Evaluation token limits are unavailable.',
                  );
                if (ownerTokens + estimated > 200000 || globalTokens + estimated > 2000000)
                  throw new ApiError(
                    429,
                    'AI_EVALUATION_TOKEN_LIMIT',
                    'The daily evaluation token budget has been reached.',
                  );
                tx.set(usage, {
                  day: tokenDay,
                  count: same ? u!.data()!.count : 0,
                  reservedTokens: ownerTokens + estimated,
                });
                tx.set(tokenGlobal, {
                  count: g!.data()?.count ?? 0,
                  reservedTokens: globalTokens + estimated,
                });
              });
              await oneTime?.beforeSend();
              const reply = await ownerTransport(deps.access, identity.uid, deps.transport)(
                provider,
                key,
                connection.model,
                prompt,
                { maxOutputTokens: 6000, timeoutMs: 45000, temperature: 0 },
              );
              if (Buffer.byteLength(reply.text) > 100000)
                throw new ApiError(
                  502,
                  'AI_EVALUATION_INVALID',
                  'The provider response is too large.',
                );
              return reply.text;
            },
            { providerId: provider.id, model: connection.model },
          ),
        );
        if (Buffer.byteLength(JSON.stringify(result)) > 600000)
          throw new ApiError(
            413,
            'AI_EVALUATION_TOO_LARGE',
            'Evaluation exceeds its saved-content limit.',
          );
        await deps.db.runTransaction(async (tx) => {
          const [job, current] = await tx.getAll(
            ref,
            owner.collection('private').doc('aiIntegration'),
          );
          if (
            job!.data()?.lease !== lease ||
            job!.data()!.status !== 'running' ||
            job!.data()!.leaseUntil <= now().getTime()
          )
            throw new ApiError(
              409,
              'AI_EVALUATION_STALE',
              'The evaluation lease expired. Retry the same request.',
            );
          if (current!.data()?.configurationId !== connection.configurationId)
            throw new ApiError(
              409,
              'AI_CONFIGURATION_CHANGED',
              'The provider connection changed during evaluation.',
            );
          tx.update(ref, {
            ...(oneTime ? { status: 'delivered' } : { status: 'complete', result }),
            completedAt: now().toISOString(),
            leaseUntil: 0,
          });
        });
        return result;
      } catch (error) {
        await deps.db.runTransaction(async (tx) => {
          const doc = await tx.get(ref);
          if (doc.data()?.lease === lease && doc.data()!.status === 'running')
            tx.update(ref, { status: 'failed', leaseUntil: 0 });
        });
        if (error instanceof ApiError) throw error;
        throw new ApiError(
          502,
          'AI_EVALUATION_INVALID',
          'The provider did not return a valid evidence-based evaluation.',
        );
      }
    },
  };
}
export type AiJobs = ReturnType<typeof aiJobs>;
export const consentSchema = z.object({ aiConsent: z.literal(true) }).strict();
