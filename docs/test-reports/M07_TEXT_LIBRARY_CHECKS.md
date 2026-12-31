# M07 local text library checks

The first pilot ran against isolated demo Firebase services. The original
browser test passed the upload and preview but used a pending promise as a
download path. Awaiting the file path fixed the test. Chromium then verified
the downloaded bytes, reload, search, bookmarking, mobile dark layout, axe
and deletion with the installed local ClamAV daemon. The separate test socket
accepts only the exact synthetic file in the browser fixture.

The focused library coverage run initially measured 89.62% of branches. Tests
were extended for uncertain writes, altered bytes, reduced limits, bad stored
quota data and malformed retry content. A rerun passed 24 backend cases and
four browser journeys. Coverage for that focused slice reached 95.75% of
branches. Additional tests verify that direct owner, anonymous and admin-claim
reads and deletes fail even for an existing private object.

The first broad backend run found an intermittent M05 pagination assertion.
Two versions with the same checkpoint ID can sort onto consecutive pages.
The corrected test checks the exact resource key including version, confirms
that the cursor matches it and requires strict forward ordering. The focused
checkpoint and document assistance run passed all 26 cases.

A separate browser run with real local scanning and a synthetic provider
verified passage selection, clearing consent after changing lines, response
attribution and clearing generated content. Integration fixtures check
owner mismatch, invalid consent, invalid ranges and stale revisions, instruction-like
document text, unsupported output fields, fabricated quotations, missing credentials,
one-time job records, deleted sources and the Part B AI gate.

No production resources, real credentials or live model calls were used. These
tests do not verify real provider quality, deployed permissions, scanner signature
currency or binary format safety.

## Broader regression before adding CSV

An interrupted verification left the isolated QA Firestore process on ports
8280 and 9250. Its command, demo project, start time and working directory
matched the test run. Stopping only that process restored the isolated suite.
The rerun passed 760 backend cases across 49 files and all 24 Chromium journeys.
Line coverage was 98.93% and branch coverage was 96.24%. The browser console
identified duplicate React keys when the preview and details editor were both
open. The two components now have separate keys and the browser regression
checks that the warning stays absent.

## Combined TXT and CSV verification

The focused suite covers the library API, shared schemas, table parser, scan
protocol, consent and cleanup. All 43 tests in four files passed. Measured
coverage of those library modules was 99.39% of lines and 98.44% of branches.
Every measured library file exceeded 90% branch coverage.

- Format checks cover invalid and duplicate settings, extension and MIME mismatch,
  malformed rows and quotes, formula-like cells, signed decimals, field and row
  limits, altered Storage metadata, original bytes and attempts to rename across types.
- The assistance test uses a quoted CSV cell spanning multiple lines. Only the
  chosen physical line reaches the synthetic provider. The answer includes an
  exact quotation and the original file name. No external model was contacted.
- Cleanup tests cover racing schedulers, expiry without a library visit, a restart
  after failed removal, preserving available files, interrupted writes, malformed
  paths, overlap prevention and timer shutdown. Retry scans consume their own
  allowance. Replaying a successful transfer cannot spend it twice.
- Chromium uploads TXT and CSV together. It checks the accessible table and
  escaped text, exact downloads, one-time assistance and source selection,
  bookmarks, search, reload, removal and narrow screens with axe. It also checks
  that opening the editor alongside the preview causes no React key collision.

A local file move interrupted the first real-scanner run during trace cleanup.
The recovered source was verified byte for byte. The subsequent run using
LIBRARY_REAL_SCAN=1 passed against the installed local ClamAV daemon.
Type checking, strict typing of the changed tests, build, lint and formatting
passed. The existing large bundle and module directive warnings remain.
The high-severity audit passed with 14 moderate advisories. No dependency was
added. The full combined regression belongs to the exact GitHub branch checks.
The same combined Chromium journey also passed with the two-sample CI socket.
The final two browser runs reported no duplicate key error.
