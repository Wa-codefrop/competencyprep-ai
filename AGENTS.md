# CompetencyPrep AI agent entry point

Read this file before changing the repository. The user-supplied brief in
`docs/source/MASTER_DEVELOPMENT_PROMPT.txt` is the scope authority. Do not reduce it
to the MVP or claim planned functionality works. Owner-authorized ADR-007/ADR-008
updates take precedence for provider choice and the active NSCT test pattern. ADR-010
records the owner instruction to defer live provider tests and continue M05.
ADR-011 records the subsequent owner approval to start M06 while M04/M05 external
calibration and release sign-off remain deferred; no completion gates are waived.
ADR-012 records the owner's instruction to proceed through authorized stages and
milestones without pausing for routine confirmation. ADR-013 extends that direction
to subsequent development from verified develop while external evidence is deferred.

## Resume and inspect

1. Inspect `git status --short --branch`, remotes, recent history, tags and available CI.
2. Preserve unrelated edits. Fetch when access permits; record access failures.
3. Read `.project/state.json`, `docs/CURRENT_STATUS.md`, `docs/HANDOVER.md`,
   `docs/NEXT_ACTIONS.md`, `docs/DEVELOPMENT_MEMORY.md` and `docs/MEMORY_MAP.md`.
4. Read requirements, the current milestone, architecture, security documents and ADRs.
5. Inspect actual implementation and run `python3 scripts/verify_foundation.py`.
6. Resume the highest-priority incomplete task. Never infer completion from prose.

## Product and planned stack

Generic curriculum-based education SaaS. MVP: authentication, versioned curriculum,
deterministic roadmaps, evidence-based memory graph, Gemini mentor, assessments and
versioned weighted mocks and prompt writing (active NSCT framework: ADR-008; legacy
100-question profile retained). React/TypeScript/Vite, Tailwind/shadcn, Router,
TanStack Query; Express/TypeScript/Zod; Firebase Auth, Firestore and private Storage;
Configurable AI providers server-side (ADR-007); Hosting and Cloud Run only after deployment authorization.
M01 has local React/Express/Firebase emulator implementation and locked dependencies.
New versions must pass the compatibility and license review in `docs/TECHNOLOGY_REVIEW.md`
before installation. See `docs/ENVIRONMENT_SETUP.md` for actual commands.

## Structure and conventions

Current: `docs/` architecture and evidence; `data/` brief snapshot and source-reviewed curriculum;
`.project/` machine state; `scripts/` dependency-free verification; `.github/` CI.
M01: `apps/web`, `apps/api`, `packages/contracts`, `infra/firebase` (local implementation).
M07/M08 add `workers/files`. Do not create empty production-looking modules.
Use strict TypeScript, explicit domain types, schema validation, small modules and
Conventional Commits. Separate handlers, policies, services and repositories.

## Security boundaries

- Verify Firebase tokens and owner/capability checks on every protected API request.
- Scores, mastery, quotas, roles and answer keys are backend-only. Admin SDK bypasses rules.
- Do not log tokens, credentials, documents, private conversations or personal records.
- Never run student code or document converters on the API host. Disabled until isolated.
- AI cannot authorize, grade objective answers, execute tools or choose database queries.
- Use owner-scoped retrieval/cache keys, consent checks, bounded requests and output schemas.
- No private files, student data, secrets, database exports or `.env` in Git.
- Use synthetic local/emulator fixtures; never production data or unauthorized security tests.
- Never activate paid resources, publicly deploy, force-push or rewrite history without authorization.
- Ordinary commits and pushes to the configured repository are already user-authorized.

## Workflow and completion gates

Use `milestone/NN-name` branches from verified `develop`; `main` contains verified
releases. The first repository commit may bootstrap the M00 branch because the remote
is empty. After access is restored, establish main/develop and a reviewed PR without
bypassing protections. Do not automatically deploy on push.

ADR-006 records the owner-approved solo-maintainer policy: zero required external
approvals on main/develop, with protected PRs, required CI and administrator enforcement
retained. Use normal protected merges; never fabricate an independent approval.

Plan → implement → relevant functional/security/regression checks → update docs,
memory, traceability and report → review staged diff/secrets → commit → push → verify
exact remote SHA and required CI → PR/merge as applicable → annotated completion tag
→ verify tag remotely. Stop at a failing gate and record the reason. Do not begin the
next milestone until the preceding one passes all gates, except the owner-authorized
ADR-010 M05 progression while M04 live-provider verification/closure remains deferred.
ADR-011 also permits M06 development from verified develop while M04/M05 external
sign-off stays pending. ADR-013 permits subsequent development after verified protected
integration despite deferred external sign-off. Preserve release requirements.
Do not create completion tags for partial milestones.

Run meaningful business/security tests as modules arrive; see `docs/TEST_STRATEGY.md`.
Record unexecuted checks explicitly. M00's static validator does not prove runtime
security, accessibility, cloud readiness or functional behavior.

After meaningful tasks update CURRENT_STATUS, NEXT_ACTIONS, DEVELOPMENT_MEMORY,
HANDOVER, state JSON and relevant technical docs; update Mermaid status nodes when
needed. Every milestone needs a report and mapped evidence. Keep instructions and
handover usable without this conversation. Do not embed a commit's own SHA in itself.
