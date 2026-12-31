# M07 local image inspection verification

## Verified input checkpoint

[Draft PR20](https://github.com/Wa-codefrop/competencyprep-ai/pull/20) targets
develop 1cb7846. The TXT and CSV implementation at 756dde6ad076694911f5331f02f1eb0b7f49afc3
matches remote tree e7e0370cf457c05787dba7132f2d7d65f27fefc4.
[Push verification](https://github.com/Wa-codefrop/competencyprep-ai/actions/runs/51112323817)
and [PR verification](https://github.com/Wa-codefrop/competencyprep-ai/actions/runs/51112401035)
passed. The latter ran 776 backend cases in 49 files and 24 Chromium journeys.
The 447 standalone unit cases are included in the backend total. Seventeen
separate offline calibration cases passed.

## Local static images

The initial no-input Bubblewrap probe failed because disabling nested user
namespaces needs explicit user namespace creation. Adding --unshare-user
retained the isolation requirement. The no-input probe then succeeded.

Six native worker tests passed using the installed Linux tools. They check
denial of new file opens and Internet and Unix sockets before image input,
strict expected format, all three supported decoders, truncated and appended
data, corrupt checksums, maximum dimensions and size, a forced deadline and
subsequent successful job, malformed protocol frames, private socket policy and
unavailable runtime behavior. The supervisor accepts no dynamic command paths.
Only fixed synthetic color swatches were used.

The combined library suite passed 48 tests across five files. The API and
contract coverage slice reached 99.45% lines and 98.62% branches. Tests include
signature and type mismatches, per-format limits, no worker, worker outage,
rejection before storage, private socket ownership and mode checks, exact reply
framing, isolation between owners, immutable file type and denial of image AI.

Both local Chromium journeys passed using the test-only sockets. Both passed
again with real ClamAV and the isolated Python supervisor. They cover TXT and
CSV, PNG, JPEG and WebP previews, byte-preserving downloads, file-type filtering,
mobile layout, axe checks and removal. The document assistant used a synthetic
provider only. The native worker requires the reviewed Linux host. GitHub CI
uses fixed test swatches and does not run the native decoder.

These tests do not establish production isolation, universal format support,
protection against all possible inputs, deployed access policy, complete file
erasure, provider quality or release readiness. See IMAGE_INSPECTION for limits.

## Theme transition regression

The remote image head 890931bb3ea4ce18a6197d8d8718aec0822cd632 matched tree
669bd686e209d5faf3369b4eca58b1b220974fa6. [Push CI](https://github.com/Wa-codefrop/competencyprep-ai/actions/runs/51115343824)
passed. [PR CI](https://github.com/Wa-codefrop/competencyprep-ai/actions/runs/51115360438)
passed 781 backend tests and 24 of 25 Chromium journeys. At 390px, axe caught
Preview and Edit details at 1.87:1 during a 150 ms background fade. The foreground
had already switched. A local Chromium frame probe measured minima of 1.12:1 on
entering dark and 1.03:1 on entering light. Restricting the transition to the
fixed primary palette gave 14.26:1 and 15.62:1 respectively in the same probe.
A first-style-update assertion covers both directions. The original axe audit
and real theme click remain enabled. Both library journeys passed twice with
synthetic fixtures. Strict test typing, lint and formatting passed locally.

## Verified repair

The remote commit 9e6400908bd9b8818ad04164f107a951cb96e9b8 matched tree
5a8314f30d5482ccfa26a7c045c2a83fc476954d. Both [push CI](https://github.com/Wa-codefrop/competencyprep-ai/actions/runs/51363693587)
and [PR CI](https://github.com/Wa-codefrop/competencyprep-ai/actions/runs/51363709503)
passed with 781 backend tests in 50 files, 25 Chromium journeys and 17 offline
calibration cases. The 448 standalone unit tests are part of the backend count.
The original dark-theme axe check remained enabled.
