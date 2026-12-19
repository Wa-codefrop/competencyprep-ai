# M06 placement checks

The full Firebase and Chromium run passed 719 backend cases in 41 files and 21 browser
journeys. Three additional direct contract cases passed in a focused run. The runs
cover 743 unique application cases. No live provider calls were used.

The emulator suite verifies owner scope, source filtering, UUID replay, draft revisions,
complete immutable submission, shared AI access and consent, unavailable credentials,
invalid provider output, quotas and private paginated summaries. Placement bank code
covered 93.75% of branches, the service 95.12% and repository and routes 100% in the full
run. The additional direct contract tests exercise duplicate answers, incomplete or
locked sessions, output dimension coverage, and rejection of score or hiring fields.

The Chromium journey configured a synthetic selected provider, created a scoped SQL
interview, recovered a partial draft after reload, submitted it and requested consented
feedback. It verified saved feedback and interview history, mobile dark-mode layout,
and zero axe violations. Build, strict test typing, lint and formatting passed.
Local execution details are in /tmp/m06-placement-acceptance.log. Actual behavior and
remaining live-quality verification are documented in PLACEMENT_PREPARATION.
