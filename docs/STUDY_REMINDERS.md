# Study and examination reminders

Open Revision center → Reminders. The existing due-card switch is separate.
Select any of the eight study categories, save the preferences, then add dated
events or choose an active roadmap. Check study reminders builds the in-app inbox
on demand. All categories default off. There are no background jobs, email, push
or marketing messages. A schedule does not create or start an assessment.

| Category | Eligibility |
| --- | --- |
| Upcoming study | Open roadmap allocations today and tomorrow, grouped by date |
| Missed study | Planned minutes on still-open tasks in the last three days |
| Upcoming examination | Scheduled examination or roadmap examination commitment within seven days |
| Roadmap deadline | Target within seven days with open tasks |
| Assessment schedule | User-scheduled assessment today or tomorrow |
| Mock exam schedule | User-scheduled mock or open roadmap mock today or tomorrow |
| Storage quota | At least 80% of the local library allowance in use |
| Learning milestone | Most recent reached threshold of 1, 5, 10, 25, 50 or 100 completed tasks within the last seven days |

Scheduled dates and the daily check limit use the revision timezone, initially UTC.
Roadmap dates use the plan’s own timezone. A missed allocation is an estimate based
on task status. No hour-by-hour tracking is inferred. An upcoming item may become
a separate missed notice if the task remains open.

Each student can receive one nonempty batch of up to five notices per civil day,
at least 20 hours apart. Earlier dates come first. An empty check costs no batch.
An owner transaction reads settings, schedules and the selected roadmap together.
Category, source ID and date identify a notice across checks, with a 14-day window
covering all current eligibility periods. Only the 30 newest notices are displayed.
A read acknowledgment keeps the original timestamp. Event cancellation removes
the event and its notices and retains only its ID for replay prevention. Up to
50 current events and 500 current plus retired IDs are supported per workspace.

Storage warnings use the M07 local library ledger, including unexpired reservations. The check emits at most one storage notice in 14 days once occupancy reaches 80%. No filename, file ID or document text is included. The card review reminder policy is in REVISION_CENTER.
