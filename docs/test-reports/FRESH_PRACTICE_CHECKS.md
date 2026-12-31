# Fresh practice verification

Local verification on 2026-12-30 used synthetic data and the separate QA
emulators. No credentials, live models, production records or deployment.

| Check | Observed result |
|---|---|
| Unit suite | 467 passed including 17 new fresh-practice cases |
| Firebase assessment attempts and historical mock suites | 33 passed |
| Chromium assessment suite | Five journeys passed, including two new journeys |
| Separate in-memory rotation check | 100 mocks per programme across ten programmes, 50,000 questions total, 5,000 unique prompts, IDs and reservations per simulated account |
| Compiler and hygiene | Workspace type checks, strict standalone TypeScript on changed tests and fixture, lint, formatting and production build passed |
| Dependency audit | Existing high-severity gate passed. One low and 14 moderate findings remain. No dependency changes. |

The unit checks compare course and joint cognitive and attribute totals to
the NSCT blueprint. Each programme receives two ten-item section drills.
Each course and all 120 available concepts are checked. Repeating a seed
with a retained history still produces new problems. The tests also check
1,000 items on one concept, forced exhaustion, arithmetic, reverse lookups,
changed inputs, distractors, qualitative cases, wrong-source rejection,
malformed replies and plan scope. The larger standalone stress run used
one new Set per programme and 100 calls to prepareFreshSet with seeds
review-0 through review-99. The largest serialized rotation was 335,001
bytes. This was a generator check, separate from persistence tests.

Integration covered verified ownership, replay across service instances,
same-key conflicts, separate owner denial, hidden keys, grades on skipped
items, 50 + 10 + 50 mixed issuance, concurrent creation and corrupted
history. No optional connection is necessary. Browser checks covered
390-pixel width, missing connection recovery, 50 detailed explanations,
filtering to 49 skipped questions, two consecutive stack drills, starting
another drill from its score, consent reset, plan removal and reuse of a
synthetic suggestion. Existing practice, checkpoint and Part B checks passed.

These checks establish the tested behavior. They do not evaluate live
model quality, instructor calibration, all 778 topics, production storage,
ongoing cloud costs or unlimited generation. Fixed-bank retries can repeat.
See [Fresh practice](../FRESH_PRACTICE.md) for the feature and limits.

## Remote verification

The branch head 92eb3710dbce7a0b3f7a0d87fddfd184529ab2cb matched remote
tree 512dc2a51efab87d3c3772204958877b7d08fba1 on draft PR20. Push run
52612729937 and PR run 52612743061 passed, including 823 backend tests,
32 Chromium journeys and 17 calibration checks.
