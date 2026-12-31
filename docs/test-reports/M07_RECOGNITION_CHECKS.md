# M07 recognition and cleanup checks

These local checks on 2026-12-31 used a demo project, QA emulators,
synthetic pages and clips, and a synthetic provider. No production records,
live provider, credentials or paid resources were required.

| Check | Result |
| --- | --- |
| Library suites | 83 cases across seven files. Scope includes disabled flags, owner and verification checks, strict consent, quota charging, changed content, checked citations, unusable files and invalid timestamp responses. |
| Background cleanup | Twelve expired owners were processed across two bounded sweeps of ten and two. A third sweep had no work. One active reservation remained charged and untouched. |
| CI-style Chromium | Ten library journeys passed. The updated keyboard and axe check also passed separately on a 390-pixel viewport. |
| Real worker and ClamAV | All eleven Chromium journeys passed, including positive speech recognition, visible timestamps and clearing the draft on reload. |
| Disposable worker | All 21 tests in five native suites passed. The synthetic scan returned its exact sentence. Silence and malformed WAV input returned no draft. |
| Additional speech probes | The five synthetic WAV, MP3, M4A, MP4 and WebM samples yielded timed words. Some numbers were transcribed incorrectly. Accuracy is uncalibrated. |
| Workspace | Type checks, strict compilation of changed tests, build, lint, formatting, foundation guards, 17 calibration cases and secret scan passed. |

The first browser run overlapped a workspace build. The development server
reloaded the app during the document preview test and the UI assertion failed.
Repeating without a concurrent build passed. Run builds and browser tests
sequentially. The initial speech worker also failed once under concurrent
load. Repeated synthetic trials took around two seconds each, close to the
original two-second CPU limit. Only speech now has a four-second CPU limit.
Four consecutive trials and all five format probes passed after the change.
The five-second wall timeout remains in force.

The OCR journey used keyboard activation and tab order, confirmed the two
consent decisions, checked the real page reference and verified consent reset.
The local screenshot is excluded from Git. The integration study fixture
checked the source interval and withheld other lines, the raw video and the
file name from the provider prompt. These checks do not establish human
screen-reader usability, commercial scanner coverage, full lecture support,
transcription accuracy, live provider quality or cloud lifecycle performance.

## Remote verification

The branch head 71a5b87c279e4a9dcde1afc5adb0c72cf7648b0e matched remote tree
64f694ba2fa1da1768cd4279a53fcb7050331e7b. Push 52981887358 and required
PR 52981893099 passed. The PR covered 836 backend tests, including 472 unit
cases, 35 Chromium journeys and 17 separate calibration cases.
