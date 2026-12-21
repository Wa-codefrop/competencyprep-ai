# M06 personal analytics checks

The first full local run passed 727 backend cases and 21 of 22 Chromium journeys.
Axe found inaccessible scrolling tables on mobile. Each scrolling region now has
a name and can receive keyboard focus. A rerun after local midnight exposed a
Karachi study day temporarily missing from a report built in UTC. The report now
follows the map timezone while the revision calculation follows its own queue.

The corrected run passed 49 cases across the performance projection, performance
sources and assessment evaluation suites and one mobile Chromium journey. These
include a regression for different local dates, leap day, rolling vs calendar periods,
40,000 sessions, completion and ranking thresholds, separate writing moderation,
unavailable or oversized histories, owner access and omission of private content.
The emulator test includes over 100 unrelated evaluations outside the requested
report. Only evaluations for the selected submissions are read.

The browser saved 25 minutes, selected a seven-day view, verified the numeric table
and insufficient evidence state, and passed mobile dark-mode layout and axe checks.
The screenshot was inspected. Full regression counts are recorded at M06 integration.

The personal analytics checkpoint da912d1 on PR18 matches remote tree
895e787edf007c7c8d90dd7c84514643d08fd9a0. Push CI 50877176418 and PR CI
50877183487 passed at that commit. The PR job ran 730 backend cases and 22
Chromium journeys plus 17 offline calibration tests. The 437 unit tests are
also part of the backend run.
