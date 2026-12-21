# M06 study reminder and regression checks

The Firebase run passed 733 backend cases in 45 files. Overall branch coverage
was 96.37% and line coverage was 98.97%. Branch coverage for the reminder policy
was 91.11%, the repository 98.33%, routes and input contracts 100%. The analytics
projection reached 94.69%, the source adapter 93.75% and service 91.66%.

Integration tests race real Firestore transactions, exercise opt-in and repeated
requests, read acknowledgments, deleted event replay, owner isolation and limits.
A leap-day fixture checks date windows, an elapsed-time floor despite a timezone
change, and exclusion of disabled categories. Roadmap checks cover foreign IDs,
paused plans, completed and excluded tasks, scheduled mocks and deadlines.

Build, lint, formatting, strict changed-test typing, static and negative guards,
and 17 offline calibration cases passed. The high-severity audit gate passed with
14 existing moderate advisories. These tests use synthetic data and local services.
No provider account, paid service or production environment was used.

The first browser run exposed an ambiguous locator after both reminder panels
began showing status messages. The recall test now identifies the status with the
current revision timezone. It still checks both disabled and enabled text, the
original due-count assertions, persisted settings, keyboard flow and axe scans.

M06 local regression covered 733 passing backend tests and 23 passing Chromium
journeys (756 distinct application cases across the full and focused runs). The separate offline calibration suite passed 17 cases.
The new study check verifies opt-in, event creation, persistence across reload,
duplicate prevention, acknowledgment and removal. Mobile dark-mode layout and axe
passed. The new analytics journey also passed after the date and keyboard fixes.
