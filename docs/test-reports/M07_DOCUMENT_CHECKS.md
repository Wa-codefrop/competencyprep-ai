# M07 local PDF and Office checks

## Scope and baseline

The verified branch base was 7545b6f1391d79f7cf8215fd14511ee1e7d80cef.
See [resumable image evidence](M07_RESUMABLE_IMAGE_CHECKS.md) for its CI.
The current work adds optional private PDF, DOCX, PPTX and XLSX text extraction,
preview, selection and citations. See [document limits](../DOCUMENT_EXTRACTION.md).
All fixtures were synthetic and local. No provider key or paid service was used.

## Local results

- All 449 standalone unit cases passed with loopback access. The first restricted
  run blocked test listeners with EPERM. The library filename test now permits a
  PDF extension, rejects a mismatched MIME, a double extension and a macro format.
  Configuration and API cases separately cover disabled formats.
- All 66 library unit and emulator cases across six files passed. Focused V8
  coverage of library API and shared library modules measured 98.27% statements,
  96.71% branches, 97.39% functions and 99.05% lines. The 12 library unit
  cases overlap the standalone count.
- Seven image and five document native test groups passed with the actual
  Bubblewrap supervisor. The document suite covered generated PDF and Office
  containers, independent openpyxl worksheet generation, multilingual text,
  blank locations, slide order, sparse coordinates, hidden data, formulas,
  format confusion, ZIP bounds, XML rejection, annotations, broken PDF offsets,
  timeouts, limits and recovery. It does not cover arbitrary editor exports.
- Six Chromium journeys passed with fixed QA sockets and the same six passed
  with the installed ClamAV daemon and native worker. The two new journeys
  exercised a four-document upload, reload, a 390-pixel mobile viewport,
  escaped text, source locations, dark-theme axe checks, exact XLSX download,
  deletion and PDF consent reset with a page 2 citation. The AI fixture was
  synthetic in both runs. Automated checks do not replace manual accessibility
  or live provider reviews.
- Type checking, strict checking of changed tests and fixtures, lint, formatting
  and build passed. The build retained upstream module directive warnings.
  The npm high-severity gate passed with one low and 14 moderate advisories.
  No dependency versions changed.
- The foundation verifier passed 4,530 checks. All 28 negative controls, two
  artifact controls and 17 separate offline calibration cases passed. The staged
  artifact check, Git whitespace review and source secret scan passed.

## Failure and privacy coverage

The emulator checks reject disabled and oversized documents, mismatched headers,
unverified or different users and stale revisions. Rejected scans never reach
extraction. A temporary worker outage permits retry. Deletion during extraction
prevents delivery. A disabled extractor still allows original owner download.
Stored metadata excludes preview text. The socket tests cover incomplete or
malformed replies, oversized output, invalid UTF-8 and fields, extraneous cell
locations, line overflow, duplicate or unordered cells and disconnected workers.

The study tests bind consent to the exact preview digest. Changed output, forged
citations and unselected lines cannot yield a checked answer. Only the selected
excerpt goes to the synthetic provider. The API assigns the source location.

CI exercises fixed worker replies for known samples. The host-specific native
tests are separate. OCR, larger streams, audio, video, transcription, wider
compatibility, production review and release acceptance remain pending.

## Published verification

Branch and draft PR20 matched 65efc1c3b0eef8f95482e147e69a38b85c2a8781
with tree f87f6e32451d78ee8bb4845d2e2193aa27fcceef. Push 51648621505
and PR 51648627644 passed. Each run included 799 backend cases including
449 standalone unit cases, 29 Chromium journeys and 17 offline cases.
