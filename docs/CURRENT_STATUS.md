# M07 private digital library

The current branch is milestone/07-digital-library from protected develop 1cb7846.
PR18 integrated M06 and the exact develop CI 50880593696 passed. M03 remains
the last verified release. ADR-013 authorizes continued development. M04/M05 live
verification and independent calibration are still deferred.

The local TXT and CSV pilot covers private storage, folders, metadata, quotas,
scanning, recovery, text and table previews, download, deletion, background
expiry, opt-in quota alerts and consented document study.
Read DIGITAL_LIBRARY and M07_TEXT_LIBRARY_CHECKS for actual limits and test results.
The milestone is open. The remaining formats and processing requirements are in
M07_IMPLEMENTATION_PLAN.

[PR20](https://github.com/Wa-codefrop/competencyprep-ai/pull/20) is the open
M07 draft. The TXT and CSV checkpoint 756dde6 passed push run 51112323817 and
PR run 51112401035 with 776 backend cases, 24 Chromium journeys and 17 offline
calibration tests. The static image extension adds private PNG, JPEG and WebP
inspection, preview and filtering. Images require an explicitly configured
local supervisor. Text AI does not receive images. See IMAGE_INSPECTION and
M07_IMAGE_CHECKS for limits and evidence. All 48 focused library cases, six
native tests and two Chromium journeys passed locally with synthetic data.
The browser checks passed with real ClamAV and the isolated worker as well as
the CI fixtures. Push CI passed on 890931b, but PR run 51115360438
caught a contrast failure while changing themes. The button fix and first-frame
regression passed four local Chromium cases. Verify both runs on the new head.
