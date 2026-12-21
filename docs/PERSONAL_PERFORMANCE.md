# Personal performance dashboard

The private dashboard combines selected memory and roadmap records with the owner's
submitted assessments, evaluated written work and card review history. The student can
choose a memory map, a roadmap and a reporting window of 7, 30 or 90 civil days.
Charts include study bars, an activity heatmap, an objective accuracy trend and
completion rings. Tables expose exact values and can be scrolled with the keyboard.

| Metric | Calculation |
| --- | --- |
| Study minutes | Sum the selected map's retained self-reported study and revision sessions. Deduplicate by session ID. Today and the last seven days use civil dates. Monthly means the current calendar month. Total includes earlier retained sessions. |
| Study streak | Consecutive civil days with logged study. The current streak can end today or yesterday. |
| Completed topics and subjects | Count distinct completed curriculum source topics on the selected roadmap. A mapped subject is complete when all of its topics are complete on a roadmap of the same version. |
| Mastery and graph | Count current topic states and links from the existing memory projection. |
| Objective accuracy | Divide correct issued objective items by all issued objective items from submitted attempts in the selected window. Unanswered items remain in the denominator. |
| Practical performance | Average available saved practical task percentages in the selected window. Pending tasks are excluded. |
| Mock scores | Display official-format practice modes and historical mocks by their saved separate objective scores. Part B reports saved marks separately and labels pending moderation. |
| Subject comparison | Compare objective accuracy for items tied to the exact selected curriculum, course and topic. Strongest and weakest ranks require at least three questions in each of two subjects. |
| Roadmap adherence | Count applicable past scheduled tasks completed by their last planned allocation date, divided by applicable past scheduled tasks. Dates use the roadmap timezone. |
| Revision completion | Divide distinct cards reviewed today by the sum of cards reviewed today and cards currently due. The activity table counts saved review events. |
| Improvement | Compare earliest and latest objective accuracy in the largest set of repeated papers with the same bank, version and mode or checkpoint version inside the reporting period. |
| Readiness estimate | 70% matched objective accuracy plus 30% mapped topic coverage, rounded to a whole percentage. Requires at least 20 matched objective questions across three topics. |

The selected memory map supplies the reporting timezone. Without a map, the dashboard uses the revision timezone. Today's due and reviewed cards always use the revision timezone. Study logs and review history retain
their recorded civil dates. The dashboard shows unavailable metrics when their
denominator is empty. The readiness figure describes available practice evidence.
Course and topic comparisons stay tied to the saved curriculum version.

GET /api/v1/personal-performance accepts days, mapId and roadmapId. It requires an
authenticated owner, resolves chosen resources through existing owner services and
uses bounded submitted attempt reads, with at most 100 records per assessment type.
History includes separate objective, practical and Part B scores. The response includes
counts and metrics with links to source attempts. It omits student responses, notes,
answer keys, individual feedback evidence and credentials. No writes or external AI
calls are needed for a report.
