# M07 resumable TXT and local inventory checks

## Verified base

The draft branch at 9e6400908bd9b8818ad04164f107a951cb96e9b8 matched the
remote tree 5a8314f30d5482ccfa26a7c045c2a83fc476954d. Push 51363693587 and
PR20 51363709503 passed. See M07_IMAGE_CHECKS for the previous failure,
repair and exact CI counts.

## Local evidence

Tests use synthetic files, Auth, Firestore and Storage on the separate demo
ports. The five focused files passed 57 tests with 99.11% line and 96.76%
branch coverage over the library API and shared library contracts. This is a
focused coverage measurement. The complete repository suite runs in CI.

- A three-part document split a UTF-8 character across two objects. The test
  recreated the service, replayed a lost acknowledgement, checked the offset,
  compared downloaded bytes and verified one scan. The maximum eight-part
  file passed. CSV and image limits stayed at 32 KiB.
- Requests without authentication, with unverified email, by another user,
  with extra fields, bad offsets, different bytes, wrong digest or incomplete
  upload failed. Direct reads and deletes of quarantined and published objects
  failed even with owner or administrator credentials in the rules emulator.
- Concurrent attempts, a stale lease, cancellation during a write, partial
  storage failure and a failed staging purge could not publish the file.
  The tests checked retry after the two-minute lease, the original 24-hour
  deadline and retained charges until removal. A scanner outage preserved the
  parts. Rejection, active markup across a boundary and corrupted content
  never produced a downloadable file.
- The inventory test walked several pages and removed 27 late synthetic
  objects. It preserved the live original, a staged part, an object without
  a receipt and an unmanaged path. A separate pass before the grace period
  removed nothing. A synthetic future clock avoided real waiting.
- During verification the installed Storage transport emitted Node listener
  warnings for responses over 64 KiB. Binding each read to the generation and
  requesting inclusive ranges of at most 32 KiB removed those warnings on
  the same fixtures. A final digest check covers the assembled bytes.
- Chromium interrupted the second request for a 75,000-byte TXT, reloaded
  at 32 KiB, rejected a same-size replacement and resumed from the confirmed
  offset. The test also verifies mobile width, byte equality and deletion.
  A synthetic socket run passed all three library journeys before the range
  read refinement. The three journeys passed again with local ClamAV and
  the isolated Python image worker after that change. Six native image
  supervisor tests passed locally.

Workspace typing, strict typing for the changed tests, lint, formatting and
the production build passed. The build still warns about bundle size and
a dependency directive. The dependency audit reported one low and 14
moderate findings, with no high or critical findings. No dependency changed.

## Limits

This evidence covers bounded local TXT transfers. It does not establish
large-media streaming, cloud scheduling, inventory throughput, complete
erasure, commercial scanning assurance or provider quality. Scans use
local fixtures or a separate local daemon. Chat completions use only the
synthetic provider. No production credentials or data were used.

## Remote verification

Commit e30b8f6fdc44aa7c2f73419ddee2df78f793879b matched remote tree
ea43c100c35de712c1c435eb84307f78156e5ba4. Both [push CI](https://github.com/Wa-codefrop/competencyprep-ai/actions/runs/51366261439)
and [PR CI](https://github.com/Wa-codefrop/competencyprep-ai/actions/runs/51366280096)
passed with 790 backend cases across 50 files, 26 Chromium journeys and
17 separate calibration tests. The 448 standalone unit cases are included
in the backend count. Signed-out development requests to both new routes
returned 401. Mobile navigation reached the sign-in form. Starting the
development command again reused both healthy servers.
