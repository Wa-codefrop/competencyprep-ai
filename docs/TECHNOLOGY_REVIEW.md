# Technology compatibility and licensing register

Reviewed official documentation on 2026-12-02. M00 installs no packages. Existing Node
24.21.0 meets Vite's documented Node requirement; Node 24 is a supported LTS line, while
26 is also LTS. Choose the latest supported patched LTS compatible with all M01 packages;
do not equate this installed patch with the latest release.

| Components | Proposed purpose / license baseline | Installation gate |
|---|---|---|
| React, TypeScript, Vite | UI/types/build; MIT/Apache-2.0/MIT | Verify latest stable engines and React plugin peers; production build |
| Tailwind, shadcn/ui | Design system; MIT | Follow current Vite integration; review generated components and accessibility |
| React Router, TanStack Query | Routes/server state; MIT | Current APIs/React peers, account-switch cache tests |
| Recharts, Monaco, React Flow | Charts/editor/graph; MIT baselines | Lazy load only in relevant milestone; graph list alternative; verify transitive licenses |
| Express, Zod | API and validation; MIT | Current stable supported Node engines, error semantics, strict DTO tests |
| Firebase web/Admin/CLI | Auth/database/emulators | Review official SDK licenses/engines/Java requirement; never ship Admin in SPA |
| Gemini SDK | Server adapter | Verify supported SDK/API and model at M04; capability/schema and provider-terms evaluation |
| Vitest, RTL, Supertest, Playwright | Automated quality gates | Peer compatibility, CI browser/emulator runtime and reproducible lockfile |
| PWA plugin | Public-shell-only service worker | Cache isolation/privacy tests; avoid private offline caches by default |

M00 baseline: exact package pins and compatibility were not claimed before installation;
the completed M01 installed review follows below.
For each selected package record package/version, official source URL, engines/peers,
license, direct/transitive vulnerability review, decision and executed build/tests in M01.
Commit one npm lockfile. Add chart/editor/graph/worker dependencies when their milestone
needs them, not speculatively. Tools/licenses for native conversion are reviewed separately.

Gemini candidates currently documented: gemini-3.8-flash for mentor quality evaluation,
gemini-3.5-flash-lite for cheaper constrained tasks. These are evaluation candidates, not
fixed production defaults. Require explicit GEMINI_MODEL configuration and verify
availability, deprecation, regional/data terms, schema support and education evaluation
before use. No provider key exists in this repository.

Sources: [Node release policy](https://nodejs.org/en/about/previous-releases),
[Vite setup](https://vite.dev/guide/), [React](https://react.dev/learn),
[Express](https://expressjs.com/en/starter/installing.html),
[Firebase Admin](https://firebase.google.com/docs/admin/setup),
[Gemini Flash](https://aistudio.google.com/docs/models/gemini-3.8-flash),
[Gemini Flash-Lite](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite).

## M01 installed review

Exact selected versions, official npm engine/peer/license metadata and decisions are
in contracts/m01-package-review.json. TypeScript 6.0.3 is intentionally selected because
typescript-eslint 8.74 supports <6.1; latest TypeScript 7 was rejected as incompatible.
Node 24 type definitions match the runtime. React 19, Vite 8, Tailwind 4, Express 5,
Zod 4 and modular Firebase SDKs passed the local strict build and emulator/browser tests.
All direct dependencies use exact pins; npm lifecycle scripts are disabled. shadcn-style
Button uses Radix Slot/cva with source attribution; no speculative chart/editor/AI packages.
Secretlint 14 includes its recommended preset; the deprecated separate preset was removed.

Licenses are primarily MIT/Apache-2.0/ISC; axe Playwright is MPL-2.0 and retained only as
a development test dependency. tar 8 is BlueOak-1.0.0 (permissive). No conversion/native
license approval is implied. Runtime bundles exclude Firebase Admin and server code.

Security overrides: @grpc/grpc-js 1.14.7 patches a vulnerable SDK-pinned 1.9.x path.
tar 8.0.5 removes high-severity tar 7 advisories. The upstream tar 8 API removes Node
streams/callbacks and changes extraction interfaces: see [upstream changelog](https://github.com/isaacs/node-tar/blob/main/CHANGELOG.md).
Firebase CLI's file-based tar.create call remains compatible; node-gyp's streamed
header extraction is incompatible. That native path is disabled by ignore-scripts and
not part of M01. CLI emulation is tested after the override; no native compilation,
archive deployment, Hosting or Cloud Run readiness is claimed. Revisit before enabling
such paths (KI-012), rather than silently re-enabling vulnerable tar or install scripts.

After the overrides, npm audit reports 14 moderate findings in Firebase CLI tooling
(pubsub/OpenTelemetry 1.x, glob/minimatch, uuid and their dependents), zero high/critical.
No force downgrade to incompatible Firebase SDK/CLI versions was applied. CI fails on
high/critical; the moderate dev-tooling debt remains tracked (KI-011). A separate
`npm audit --omit=dev` check reports zero runtime dependency findings at this checkpoint. This does not
assert zero dependency risk or prove production supply-chain readiness.

## Provider-neutral extension

ADR-007 records the owner's request to integrate other AI models. Existing Node fetch,
crypto and Zod implement four reviewed wire formats without installing new SDKs. The
Gemini candidates above remain historical evaluation options, not global defaults or a
restriction on provider/model choice. Actual model access is user configuration and a
bounded connection test; no model/version compatibility is assumed without that check.
Current provider API references and Anthropic version choice are in ADR-007. No live
vendor credentials/evaluation or new dependency/license approval is claimed here.

## M03 graph dependency review — 2026-12-04

Selected @xyflow/react 13.0.3 (MIT, Node >=20, React/DOM/types >=18) for required
interactive graphs. Node 24, React/DOM 19.3.1 and current types satisfy those peers.
@xyflow/system 1.0.1, zustand 5.1.0 (resolved from the reviewed ^5.0.15 range), classcat 5.0.5 and react-compiler-runtime 1.0.0
are MIT; D3/type transitives use permissive ISC/MIT/BSD-3-Clause licenses. Optional Zustand peers
are not enabled. Pin the direct package exactly, lock transitives, disable lifecycle
scripts, retain attribution and lazy-load only the memory route. Build/type/browser,
transitive license and audit checks remain installation acceptance gates, not claims
of production compatibility. No native build or paid React Flow Pro feature is needed.
Official sources: https://reactflow.dev/learn and https://github.com/xyflow/xyflow/blob/main/LICENSE;
engine/peer/license metadata inspected with npm view on the exact selected versions.

M03 resolved review includes d3-ease 3.0.2 BSD-3-Clause; copyright/disclaimer and
non-endorsement conditions are preserved with all 20 added-package notices under
apps/web/public/THIRD_PARTY_NOTICES.txt (copied into the build). react-compiler-runtime
1.0.0 omits a separate LICENSE in its tarball; its declared upstream React root MIT
license is retained explicitly. Exact metadata is contracts/m03-graph-package-review.json.

## M04 mentor extension — 2026-12-05

No dependency/version installation. Existing React/TypeScript/Zod/Firestore/Node fetch
implement the mentor, text-only Markdown subset, bounded native MathML and typed SVG
diagrams. No untrusted HTML/TeX/Mermaid/code execution or external image embeds. Prior
React Flow attribution/license notices remain unchanged. Provider adapters retain existing
wire protocols with optional internal 2,048-token/45-second mentor bounds; connection
probes/roadmap advice retain 512-token/15-second defaults. Gemini reported thought tokens
are included in output accounting when supplied. Unknown/out-of-bound usage retains the
full conservative reservation; no universal billing/model-quality claim.

Primary protocol references checked during implementation:
https://developers.openai.com/api/reference/resources/responses/methods/create,
https://aistudio.google.com/api-reference/generate-content,
https://platform.claude.com/docs/en/api/messages.
Selected real provider/model/terms/usage evaluation remains mandatory in PROVIDER_EVALUATION.

The M07 TXT and CSV pilot uses the pinned Firebase Admin SDK and Node built-ins. No new
package or binary was installed. The local host has ClamAV 1.5.5 as a separate
daemon. Its installed Debian copyright lists GPL-2 and an OpenSSL exception for
specified components. The repository does not bundle or distribute that binary.
The installed clamd manual describes the INSTREAM socket framing used by the
adapter. Production scanner operations, signature currency and deployment license
review remain unverified.

## Local image inspector

The optional M07 inspector uses existing host packages. No package was installed
or redistributed. The local test host provided Python 3.14.4, Pillow
12.1.1 (Debian package python3-pil 12.1.1-2ubuntu1.6), Bubblewrap
0.11.1-1ubuntu0.3 and libseccomp2 2.6.0-2ubuntu5. Installed Debian copyright
records list HPND for Pillow's main code, LGPL-2+ for Bubblewrap and LGPL-2.1
for libseccomp. Python, JPEG, WebP and zlib components retain their respective
licenses. This local experiment does not approve redistribution or deployment.
The decoder requires Python 3.14 and Pillow 12.1.1. Recheck platform packages,
security updates, codec dependencies and licenses before changing runtimes or
devising a production image. No native dependency enters the web or API bundle.
See IMAGE_INSPECTION for the tested environment and disabled-by-default policy.

## Optional document extraction on the local Linux test host

The same unprivileged supervisor uses Python 3.14.4, Bubblewrap and libseccomp
as above. The disposable decoder resolves native symbols and codecs before
enforcing syscall restrictions. It checks the Poppler 26.01.0 and defusedxml
0.7.1 versions on the respective paths. The installed package records for
the tested host list these components.

| Host package | Installed build | Main license in installed copyright record |
| --- | --- | --- |
| libpoppler-glib8t64 | 26.01.0-2ubuntu0.3 | GPL-2 or GPL-3 for core code, with component-specific terms |
| libglib2.0-0t64 | 2.88.0-1ubuntu0.1 | LGPL with component-specific terms |
| python3-defusedxml | 0.7.1-3build1 | Python |
| libexpat1 | 2.7.4-1ubuntu0.5 | MIT |
| zlib1g | 1:1.3.dfsg+really1.3.1-1ubuntu3.2 | Zlib |
| python3-openpyxl | 3.1.5+dfsg-3 | MIT, synthetic test generation only |

No package installation, bundling or redistribution occurred. CI generates
fixed documents with Python standard library modules. Native tests need the
reviewed Linux runtime. Validate patched versions, platform isolation, licensing
and obligations separately before any redistribution or production use.

## Local short audio

Python standard library byte and structure checks handle the narrow WAV
profile. MP3 uses the preinstalled libmpg123-0t64 1.33.3-2 library in the
disposable worker. Its installed copyright record lists LGPL-2.1. The worker
checks version 1.33.3 before decoding. No binary was installed or bundled.
Review patches, packaging and redistribution before deployment.

## Local container media inspection

The installed Ubuntu libavformat62, libavcodec62 and libavutil60 packages are
7:8.0.1-3ubuntu2 on amd64. They report 62.3.100, 62.11.100 and 60.8.100
respectively and GPL version 2 or later. The installed copyright record
covers the GPL components and separate third-party terms. The matching
libavformat-dev, libavcodec-dev and libavutil-dev packages supply build
headers for this same distribution source and ABI. Use only headers matched
to the installed package version and the distribution checksum. No runtime
package replacement, static linking or redistribution. Limit the experiment
to the disposable local worker. Keep production, native patch, codec and
redistribution review open. The preinstalled GStreamer 1.28.2 plugins used
to create local synthetic fixtures identify LGPL muxers and AAC, VP8 and
Opus encoders and a BSD OpenH264 plugin. No runtime or encoder is bundled.

## 2026-12-31 local dependency review

The high-severity audit failed on js-yaml 4.3.2, tar 8.0.5 and ws 8.23.1.
npm registry metadata identifies compatible corrections for the Node 24
workspace. Limit js-yaml to the existing 4.x consumers and retain the
separate 5.x tree. The tar override continues the existing KI-012 restriction
on streamed node-gyp installs. Keep install scripts disabled.

| Package | License | Compatibility decision |
| --- | --- | --- |
| js-yaml 4.3.3 | MIT | Same argparse 2 dependency, satisfies Firebase CLI and schema parser 4.x ranges |
| tar 8.2.3 | BlueOak-1.0.0 | Existing major override, Node 22 or newer, rerun Firebase CLI checks |
| ws 8.23.4 | MIT | Node 10 or newer, within CLI range, no optional native peer required |

Reviewed optional recognition components from Ubuntu resolute packages
using the package hashes in the system distribution index. The amd64
builds match the local Linux worker. libtesseract5 5.5.0-1build1 and
tesseract-ocr-eng 1:4.1.0-2build1 list Apache-2.0. libleptonica6 1.86.0-1
has a BSD-style notice. PocketSphinx 5.0.4-3ubuntu1 lists BSD-2-Clause,
Expat for jsmn and separate GPL packaging terms. Use an isolated local
trial with the matching English data files. No system-wide installation,
model distribution, private recording or production approval is included.

The installed libswresample6 and checksum-verified libswresample-dev
7:8.0.1-3ubuntu2 match the reviewed Ubuntu FFmpeg build. The package
declares LGPL-2.1+ with additional component terms including GPL. Limit
use to dynamic linking for local sample-rate conversion under the existing
FFmpeg restrictions. The installed eSpeak NG 1.52.0 (GPL-3.0-or-later)
can supply synthetic test speech locally. No executable, shared library,
voice or model is redistributed.
