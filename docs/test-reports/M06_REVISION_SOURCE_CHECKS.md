# M06 revision source and rapid-fire checks

The full emulator regression passed 713 backend cases in 40 files and all 20 Chromium
journeys. The browser suite exercised saving evaluated Part B explanations, importing a
submitted mentor miss, launching a topic-focused objective rapid-fire paper, and checking
that its active question did not disclose the answer key. These checks extended existing
journeys and retained their persistence, accessibility and account isolation checks.

The focused cases cover formative result authority, stable checkpoint occurrence IDs,
preservation of curriculum topic provenance, malformed results, and exclusion of practical
response text from the import. Written feedback cases cover verified source references,
assistance provenance, invalid or unavailable items and long feedback limits. Rapid-fire
cases cover reviewed objective inventory, a pinned source version and topic, timer and
penalty rules, and rejection of forged scoring or invalid question counts.

The full backend run measured 98.76% lines and 96.28% branches globally. The formative
adapter covered 100% of branches, the feedback adapter 95.45% and the timed paper
assembler 95.45%. This was the run before the additional saved-feedback API test.
The additional API case verifies ownership, absence of a source result, strict request
fields, duplicate-safe note creation, the original evaluation identifier and content-free
receipts. The final focused rerun passed 48 cases in two files, including that new case
and the final formative option checks. Together the local runs cover 734 unique
application cases. The focused log is /tmp/m06-revision-sources-final-focused.log.
The shared coverage gates remain unchanged.

Build, lint, formatting and strict test typing ran locally. The foundation validation,
28 negative guards, two artifact guard tests, 17 offline calibration tests, source secret
scan and high-severity dependency gate ran before publication. The audit lists 14 existing
moderate tooling advisories. Local QA used separate Firebase ports and synthetic fixtures.
The full run is recorded in /tmp/m06-revision-sources-acceptance.log. See
REVISION_SOURCE_INTEGRATION for routes, limits and retention. Live provider and independent
human calibration remain unexecuted under the existing milestone decisions.
