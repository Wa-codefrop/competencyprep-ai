# Local library acceptance scope

The local project uses the Firebase emulators with client access to private
objects denied. The API owns reservations, reads, playback and removal.
Every worker-backed profile is off by default. The local worker and its
English models are excluded from the repository. No live service was used.

| Files | Validation and feature evidence |
| --- | --- |
| TXT and CSV | [Text, private metadata and citation checks](M07_TEXT_LIBRARY_CHECKS.md) and [resumable TXT](M07_TRANSFER_CHECKS.md) |
| PNG, JPEG and WebP | [Static images](M07_IMAGE_CHECKS.md) and [resumable images](M07_RESUMABLE_IMAGE_CHECKS.md) |
| PDF, DOCX, PPTX and XLSX | [Document structure, extraction and sources](M07_DOCUMENT_CHECKS.md) |
| WAV and MP3 | [Audio checks](M07_AUDIO_CHECKS.md) |
| M4A, MP4 and WebM | [Container checks, private byte ranges and playback](M07_MEDIA_CHECKS.md) |
| Scanned PDF and speech | [Recognition, processing limits, consent and grounding](M07_RECOGNITION_CHECKS.md) |
| Fresh assessments in this branch | [Mock and practice verification](FRESH_PRACTICE_CHECKS.md) |

## Cross-format test design

The parameterized test in tests/integration/library.test.ts uses a separate
owner and outsider for each MIME. It checks mismatched MIME, an oversized
reservation, an invalid signature or control bytes before scanning, and
a second reservation beyond the exact capacity. It attempts to fetch
unpublished bytes, repeats a reservation or the first confirmed part, then
checks a private download against the original bytes. The outsider cannot
read the file. Deleting an unknown file returns the same idempotent response
as a repeat deletion, without touching the owner's copy. The owner removes
the file and verifies the empty ledger and storage prefix.

The scanner and inspector in these cases assert byte identity. They do
not decode content. Separate browser and native tests exercise actual
decoders and scanning. The multipart threshold is 32 KiB. Smaller inputs
retry a whole request. CSV stays under that threshold.

## Deferred evidence

Keep the production release open. The tested limits are documented in
[DIGITAL_LIBRARY](../DIGITAL_LIBRARY.md). Configurable profiles have
bounded file sizes. The player buffers short clips. The current local
setup does not establish long lecture handling, broad editor fidelity,
real-user screen reader outcomes, commercial scanner quality, production
orphan sweep capacity, or cloud erasure. Live provider quality and human
calibration are still deferred. No completion tag or deployment is included.

## Results on 2026-12-31

All fourteen new cases passed in the focused run of 97 tests across seven
files. The prior full local run on 71a5b87 passed 836 cases in 53 files
and all 35 Chromium journeys. Coverage was 98.26% statements, 95.96%
branches, 97.97% functions and 98.75% lines. The 17 offline calibration
checks are separate. The additional tests change no runtime code.

The native worker passed all 21 tests. An independent full native Chromium
run passed eleven journeys. The keyboard test exercised disclosure, consent
and submission. The narrow OCR draft view passed axe and a visual review
at 390 pixels. The build retains the existing bundle size warning. The high
audit gate passes with one low and eight moderate findings outstanding.
