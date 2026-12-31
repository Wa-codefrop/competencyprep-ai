# Short audio and video verification

Local checks on 2026-12-31 used synthetic clips, a demo project and the
dedicated QA emulators. No private recording, live provider or cloud access
was used. [Media inspection](../MEDIA_INSPECTION.md) describes the narrow
format and playback profiles.

| Check | Evidence |
| --- | --- |
| Library suite | 78 cases across seven files including owner and revision enforcement, ranges, integrity, scan errors, cleanup and unsupported types |
| Chromium with deterministic worker | Eight journeys, including interrupted and resumed video, native controls, authenticated reads and preview cleanup |
| Chromium with real ClamAV and isolated worker | All eight journeys repeated successfully on the updated lockfile |
| Native isolated worker | 18 cases across audio, image, document and media suites |
| Additional synthetic decoder probes | H.264 with AAC and VP9 with Opus accepted. Overlong M4A and WebM and oversized WebM rejected |
| Code checks | Strict standalone compilation on changed tests, workspace types, build, lint, formatting, static verifier, secret scan and 17 calibration cases passed |
| Dependency review | Clean install with scripts disabled verified js-yaml 4.3.3, tar 8.2.3 and ws 8.23.4. The high audit gate passed with one low and eight moderate findings |

The quiet-media fixture contains compressed synthetic black frames and silence.
The CI scanner recognizes only allowlisted fixture inputs. Native decoder and
real scanner checks require the separate local worker. The results cover
short clips, with no claim about arbitrary browser codecs, long lectures,
manual accessibility, OCR, transcription or production infrastructure.

## Remote verification

The branch head fa7492edb1f59d34c33bd1c99283983764a7fc06 matched remote tree
eedc7e72163ad28e2a1e11f5344f417f095099f6. Push run 52979614528 and PR run
52979621574 passed with 831 backend cases, including the 470 unit cases,
33 Chromium journeys and 17 separate calibration cases.
