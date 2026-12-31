# Environment setup

M01 uses npm workspaces: apps/web, apps/api and packages/contracts. Verified local
runtime: Node 24.21.0, npm 11.19.0, OpenJDK 25; CI uses Node 24 and Java 21.
Dependencies require Node >=24.12 and <25. Exact pins and licenses are recorded in
contracts/m01-package-review.json; commit package-lock.json. Python >=3.11 runs
foundation integrity checks. No cloud account or billing is needed locally.

## Run locally

Run `npm ci --ignore-scripts`, then `npm run build`. In one terminal run
`npm run emulators`; in another run `npm run dev`. Open http://127.0.0.1:5173.
The API listens on 127.0.0.1:3001; Vite proxies /api. Auth, Firestore and Storage
bind to loopback ports 9099, 8080 and 9199. Emulator downloads are cached under
ignored .local/firebase-emulators. Use only synthetic accounts; no export/import
of real student records. Stop both terminal commands with Ctrl-C.

Configuration defaults to demo-competencyprep. Root .env is optional and read by the
API; .env.example lists actual supported variables. Browser configuration belongs in
apps/web/.env.local. Development uses the Auth emulator by default. Production builds
require explicit public Firebase web configuration at execution; missing configuration
shows a safe unavailable page. Backend staging/production rejects demo projects,
non-HTTPS origins and emulator overrides. A real project/provider is not provisioned.

Auth emulator emails are printed in the emulator terminal. Its local OOB inspection
endpoint is http://127.0.0.1:9099/emulator/v1/projects/demo-competencyprep/oobCodes.
To exercise this app's handler, open /auth/action?mode=verifyEmail&oobCode=CODE or
/auth/action?mode=resetPassword&oobCode=CODE using a synthetic code from that endpoint.
The default emulator email link uses the emulator's own handler. Real email delivery,
OAuth consent, authorized domains and custom email-action templates need separate
cloud configuration and verification before release.

## Verification

Run npm scripts check:foundation, typecheck, lint, format:check, build, scan:secrets and
test:unit. Install the pinned browser with `npx --no-install playwright install chromium`;
CI also installs OS libraries using --with-deps. Run `npm run test:emulators` with QA ports
9299/8280/9250/9399/4410/4510 and 5183/3101/8181 free. It starts isolated Firebase
emulators, runs all unit/integration cases with security coverage, starts stable API/Vite
servers for Playwright, and cleans up its own processes. Development services may remain
running on their separate ports. Read the current milestone report for executed counts.
Do not edit app files while browser tests are running (Vite hot reload can change the run).
Local browser cache for this session is /tmp/competencyprep-playwright; set
PLAYWRIGHT_BROWSERS_PATH to that directory when reusing it. This path is not needed in CI.

Node lifecycle scripts remain disabled. The tar security override changes a CLI dependency's
major API; emulator/CLI paths are tested, native re2/node-gyp compilation and cloud deployment
paths are not enabled or verified. Do not turn install scripts on or deploy without reviewing
that compatibility limitation; see TECHNOLOGY_REVIEW and KNOWN_ISSUES.

## Repository access and deployment

Origin is Wa-codefrop/Full-stack-AI-powered-website. gh is authenticated outside the
restricted network sandbox; a sandbox-only auth failure is not evidence of expired
credentials. Native Git may use gh's credential helper without printing tokens.
Protected main/develop retain required foundation CI and PRs under ADR-006 (zero
external approvals). No automatic deploy or paid activation occurs. Separate cloud
projects, identity, region, privacy and budget decisions remain release gates.

## AI connection settings

Open /settings/ai after signing in. Verify email, choose a provider and its exact text
model ID, enter the provider key, check consent, and save. Blank key keeps the stored key
for the same provider/endpoint. Switching providers needs a new key. Save does not make
a provider call; Test connection sends a short fixed prompt (usage charges may apply).
Disconnect deletes the active stored credential. Other learning features are not enabled
by this settings page alone. Never paste keys into chat, issue bodies or Git files.

Local API startup auto-creates .local/credentials/ai-vault.key with 0600 permissions;
keep it private and intact for existing encrypted credentials. Cloud requires an explicit
AI_CREDENTIAL_ENCRYPTION_KEY (canonical base64 encoding of 32 random bytes) from a
backend secret facility. Never use a VITE_ prefix. Without a cloud key, settings show
unavailable and credential operations fail closed. Lost/rotated keys require re-entry;
production secret rotation/backup/deployment remains a future operational gate.

AI_CUSTOM_PROVIDERS is a JSON array of additional operator-approved endpoints; .env.example
shows the format. Provider IDs must be unique. Protocols: openai-responses, openai-chat,
gemini, anthropic. API endpoints must match those wire formats, bearer/key headers and
text outputs. This is not an adapter for every proprietary model protocol. Only operators
can register URLs; do not include URL credentials or query parameters. HTTPS is required;
explicit loopback HTTP is permitted only locally, e.g. a local compatible gateway.
Native presets and actual adapters are documented in decisions/ADR-007-provider-neutral-ai-connections.md.

Browser tests use web 5183, API 3101 and a synthetic provider at 8181; dev stays 5173/3001.
The QA-only API_PROXY_TARGET environment setting configures the Vite proxy. Do not run
multiple Firebase emulator suites against the same ports. Existing dev servers are retained.

## Isolated roadmap QA — 2026-12-03

`npm run emulators` retains development ports 9099/8080/9199.
`PLAYWRIGHT_BROWSERS_PATH=/tmp/competencyprep-playwright npm run test:emulators` uses
`firebase.qa.json` with Auth 9299, Firestore 8280 (WebSocket 9250), Storage 9399,
hub 4410 and logging 4510. QA web/API/fixture use 5183/3101/8181. Tests discover
emulator hosts; the browser uses the configured loopback Auth port. Development
services can stay running. Ensure the QA ports are free; never stop unrelated processes.
If the browser cache is missing, run `PLAYWRIGHT_BROWSERS_PATH=/tmp/competencyprep-playwright npx --no-install playwright install chromium`.

The browser fixture explicitly selects APP_ENV=test, the demo project and a synthetic
vault key. It does not inherit production provider configuration or use real credentials.
Cloud deployments/IAM and real provider accounts remain unverified.

## M04 mentor local configuration

/mentor reuses the current owner connection from /settings/ai; no global Gemini key or
new dependency is required. Generation defaults enabled only for local/test environments.
Set AI_MENTOR_ENABLED=false to disable it while keeping saved lessons readable. Cloud
defaults disabled; configuring a flag does not authorize deployment or billing activation.

Validated operator caps: MENTOR_DAILY_REQUESTS=10, MENTOR_DAILY_TOKENS=100000,
MENTOR_GLOBAL_REQUESTS=1000 and MENTOR_GLOBAL_TOKENS=10000000. The token gate conservatively
reserves 10240 per request and reconciles only valid bounded usage; no automatic retries.
Review actual provider/model terms, output controls and usage before real evaluation.
Never put keys in VITE_ variables, Git, chat, fixtures or screenshots.

## Duplicate emulator startup

One development suite already using9099/8080/9199 prevents another from binding those
ports. "Port is not open"/"port taken" with hub/log fallback4401/4501 indicates this
collision in the verified local case. Keep the existing suite and open the running app;
use firebase.qa.json and its separate ports for tests. Check host-level listeners or
http://127.0.0.1:4400/emulators before starting another suite. The restricted executor
uses a separate network view, so its empty listener list is not host-state evidence.

Java 25 deprecation warnings are separate: a fresh startup with installed Java 21 succeeded
without Unsafe warnings. No JDK installation or global default change was needed. Never
restart an active suite merely to remove log noise while local accounts/keys are in use.
See [executed startup diagnosis](test-reports/EMULATOR_STARTUP_CHECKS.md).

## Development startup checks

`npm run dev` checks web 5173 and API PORT (default 3001) before building. If both
already serve CompetencyPrep, it prints the running URL and exits successfully without
rebuilding or starting another copy. Partial occupancy or another service gives a clear
port conflict and exits one. Stop the original dev terminal with Ctrl-C before changing
startup settings or restarting; keep an existing emulator suite running to preserve data.

Root .env remains optional and API-only: the launcher reads its PORT value but does not
load its backend credentials into the browser process. An exported PORT overrides .env.
The API uses the installed tsx watcher; actual bind failures now log server_start_failed
and exit one. Successful startup alone logs server_started. The old native watcher
shutdown assertion was reproduced and is avoided by the replacement watcher.
See [executed dev startup checks](test-reports/DEV_STARTUP_CHECKS.md).

## Local private library

The existing local services expose Digital library. The API reads a local ClamAV
daemon at /run/clamav/clamd.ctl. A missing or blocked scanner prevents publication.
Use demo accounts and synthetic files only. The Chromium fixture runs a test-only
socket accepting known text, image and document fixtures. Set LIBRARY_REAL_SCAN=1 when running Playwright
against local emulators to exercise the installed daemon instead. See DIGITAL_LIBRARY
for LIBRARY_TEXT_FORMATS, LIBRARY_DAILY_SCANS and quota settings. The UI and endpoints are disabled outside local and test mode.

The optional Linux image worker is described in [image inspection](IMAGE_INSPECTION.md).
For the two native services in Chromium QA, export LIBRARY_REAL_SCAN=1 and
LIBRARY_IMAGE_SOCKET set to the supervisor's absolute socket path. Without an
explicit socket, Playwright uses fixed synthetic worker replies. Playwright
uses this same socket for native document tests. For a complete native run,
prepare the reviewed models and updated plug-in in LOCAL_RECOGNITION first.
MEDIA_INSPECTION documents the additional compiler headers and runtime versions. Development does not start
test fixtures. See [document extraction](DOCUMENT_EXTRACTION.md) to enable the
PDF and Office profiles independently with LIBRARY_DOCUMENT_SOCKET.
