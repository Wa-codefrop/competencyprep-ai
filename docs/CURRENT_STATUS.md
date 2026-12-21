# M06 local development acceptance

M06 local regression covered 733 passing backend tests and 23 passing Chromium
journeys (756 distinct application cases across the full and focused runs). The separate offline calibration suite passed 17 cases.
The new study check verifies opt-in, event creation, persistence across reload,
duplicate prevention, acknowledgment and removal. Mobile dark-mode layout and axe
passed. The new analytics journey also passed after the date and keyboard fixes.

The analytics checkpoint da912d1 passed push 50877176418 and PR 50877183487.
Use PR18 on Wa-codefrop/competencyprep-ai for the latest integration status.
The final changes add study and examination schedules to Revision center. Read
STUDY_REMINDERS, PERSONAL_PERFORMANCE and M06_REVISION_PLACEMENT_REPORT for scope,
retention and limitations. See M06_REMINDER_CHECKS for regression evidence.

M03 is the latest tagged release. M04/M05 live provider and independent grading
evidence remain open. Do not request keys again. ADR-013 authorizes progression
through protected development integrations without routine owner confirmation.
