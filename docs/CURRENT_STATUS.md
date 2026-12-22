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

The initial full regression passed 760 backend cases and 24 Chromium journeys.
After CSV and automatic cleanup, 43 focused library cases passed. The updated
mixed upload journey passed with local ClamAV. The offline calibration suite
passed 17 cases. Verify the complete combined regression against the exact
branch commit on GitHub.
