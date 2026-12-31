# M07 private digital library implementation plan

The full scope is in brief §15 and M07. ADR-013 authorizes continued development
from verified develop while M04 and M05 external release evidence remains open.
No paid activation, deployment or external analysis follows from this plan.

1. Establish a private library with owner-only folders, upload reservations, status
   and cancellation, conservative configurable format limits, time and byte quotas,
   and real storage usage warnings. Keep the direct Firestore and Storage rules
   closed. Verify ownership, invalid metadata, capacity races, cancellation replay
   and expiration against isolated emulators.
2. Enable each file format only behind validated transport, scanner and preview
   checks. Match declared size, extension, MIME, actual bytes and object generation.
   Preserve a private quarantine, reject failed scans, and test interruption, retry,
   concurrent finalization, owner-only delivery and deletion with late writes.
3. Cover TXT, CSV, PDF, DOCX, PPTX, XLSX, PNG, JPEG, WebP, MP3, WAV, M4A, MP4 and
   WebM. Keep format-specific checks and status explicit. No file converter or
   untrusted code runs on the API host. Bound worker resources and verify isolation
   before enabling document parsing, OCR, media processing and transcription.
4. Provide verified browsing, search, sort, tags, bookmarking, associations,
   previews, folder operations, authenticated download and erasure. Test mobile,
   keyboard, dark mode, error recovery and screen reader journeys.
5. Gate external analysis by explicit per-file consent, current file version,
   AI eligibility, shared limits and owner-scoped retrieval. Require source anchors
   on summaries, questions, quizzes, flashcards, concepts, definitions, study notes,
   syllabus analysis, roadmaps, topic gaps, lectures, transcripts and video results.
   Exercise prompt injection, consent changes and cross-account access.
6. Update evidence and scope, complete protected Git workflow and verify required
   CI. Leave unavailable capabilities and release checks open until verified.

## Feasibility and constraints

The first upload path can use the installed Firebase Admin Storage adapter with
the existing isolated Storage emulator and closed client rules. For small UTF-8
plain text a bounded request can be screened in memory before object creation.
The installed ClamAV 1.5.5 daemon answered a local INSTREAM request with a synthetic
text sample. Verify failures, malformed replies and timeout handling. A daemon
response to a sample does not certify scanning coverage or production readiness.
Do not store actual file bytes, download tokens, raw original names or signed URLs
in logs or commit fixtures containing personal information. Use application-private
opaque object IDs and authenticated responses. Quarantine and isolate processing
of binary formats and larger transfers independently.

## Verified development base

PR18 merged into protected develop at 1cb78464a81bc6c108dfe033ed150e4f744809d0.
The merge parents were 39da9cf and cd6acb0. The published head and merge match
tree d37e62260d9c5cac4f82c6d7f33138e721ec81f4. Push CI 50879069765, required
PR CI 50879079038 and develop CI 50880593696 passed. The PR verified 733 backend
cases, 23 Chromium journeys and 17 separate offline calibration cases in one run.
The implementation is integrated. M04 live evaluation, M05 human and live calibration
and release closure through M06 remain open. No release or completion tag was issued.
ADR-013 allows M07 development from this verified integration.

## Resumable transport feasibility

In a synthetic Storage emulator probe, a partial 262144-byte PUT for a
270336-byte object returned 200 and persisted an incomplete object. Status
and continuation returned 400. A conditional duplicate overwrote the object
and server-side composition returned 501. A separate three-piece 532480-byte
trial recovered from persisted metadata, checked each generation, size and
digest plus the assembled digest, rejected missing and incorrect pieces and
removed test objects. These were isolated experiments. Use unique private
staging objects with authenticated, bounded requests and explicit cleanup.
Do not depend on native resume, conditional creation or composition here.

## Media inspection and private delivery

After verifying the fresh practice checkpoint, extend the optional local
worker with bounded single-file M4A, MP4 and WebM checks. Reject extra
streams, invalid containers and partial or excessive decoding. Keep
audio/video out of document prompts. Test focused browser playback with
synthetic inputs, authenticated ranges, deletion, disabled options and
loss of the worker. Preserve source bytes and keep browser codec support
explicit. Continue with accessible OCR, transcript and lifecycle checks.

## Opt-in local recognition

Keep recognition off by default. Permit scanned PDF intake only with the
restricted PDF profile and an explicitly configured OCR worker. Require
student consent before recognizing pages or speech. Present temporary,
fallible English output with checked page or time references. Require a
second, separate consent to send selected text to a configured provider.
Check changed previews, unavailable models, empty results, timestamps,
quota and owner isolation with synthetic inputs.
