# Fresh NSCT mocks and practice

## Student workflow

Follow [local setup](ENVIRONMENT_SETUP.md) and start the emulators and dev
servers. Sign in with a verified email. Open **Assessments → Build a fresh
set** at `/assessments`. Select a programme, then choose the coverage.
The API and Firebase are required. The student needs no model connection,
provider credentials, published bank, roadmap or purchase to generate a set.

| Selection | MCQs | Time | Coverage |
|---|---:|---:|---|
| Part A mock | 50 | 120 min | 38 core and 12 domain, allocated by the current NSCT practice blueprint |
| Section I | 10 | 15 min | One from each core course |
| Section II | 10 | 15 min | Four from one programme course, three from each other course |
| One course | 10 | 15 min | Cycle through the three available concepts |
| One concept | 10 | 15 min | Ten problems on that concept |

Each item has four options, one right answer and one mark. Wrong and omitted
answers earn zero. Part B prompt writing keeps its separate timer and score.
The 15-minute drills are an application choice. For mocks, ADR-008 controls
the weights and cognitive and graduate attribute counts. Largest remainders
produce whole question counts. These exercises and rounding choices have no
official exam or psychometric endorsement. They do not grant mastery.

Submit or let the deadline expire to see the correct response and your own
choice. Every question, even a skipped one, includes the underlying principle,
a worked solution, a reason each other answer fails and a practical tip.
Filter the review by outcome. Click a concept score to start ten new problems
on that concept, or repeat the selection with new questions. Finish the active
attempt before starting another. The paper history link resumes an attempt.

## What changes

The catalogue covers all ten programmes and 40 courses. It offers 120
selected concepts from the 778 curriculum topics. There are three focused
exercises per course and 40 additional original qualitative cases, one per
course. A qualitative case is available once per account. Quantitative
families can recur with new inputs, including calculations, changed inputs,
reverse problems, identifying expressions, diagnosing errors and evaluating
a claim. The ten arithmetic models compute both correct keys and alternatives.
The generator checks for distinct answers and varies option order. A familiar
concept or scenario can recur. A fresh set never reissues the same underlying
case to that account. This is a practice inventory with a substantial
calculation component. Extending the curated topical range and validating
difficulty with instructors are separate content work.

The original fixed-bank papers and deliberate mistake retries remain available
for replay. They can contain repeats and are outside the fresh-set history.
Generated questions have their own source and cannot pass as reviewed bank
entries, trigger checkpoint credit or alter a published question version.

## Reservations, privacy and retries

The server uses a private random seed and hashes normalized base scenarios
with actual inputs, before it varies instructions or options. A qualitative
case uses the normalized original question. The same selection logic and
history cover all fresh mocks, programmes, sections, courses and concepts.
Reserve cases when issued, including unanswered or abandoned attempts.
Persist the reservation, paper, private keys, creation record and quota in one
owner transaction. Conflict retries read current reservations again. An
identical UUID and payload replays the original paper without another
reservation. Changed content with that UUID conflicts.

The private history holds at most 5,000 fingerprints under the existing
100-saved-attempt limit shared with other assessments. A missing or inconsistent
history fails closed. After 128 unsuccessful draws for a position, creation
fails without a partial set or automatic reset. No expiration window silently
recycles items. Read [attempt storage](ASSESSMENT_ATTEMPTS.md) for limits.
Queue wider coverage or choose another scope if a selection is exhausted.

## Optional AI study agent

Expand **Optional AI study agent** to request advice from a saved connection.
Choose a goal and give consent each time. The model receives the programme,
scope, goal, course titles and selected concept IDs and names. It receives
no attempt, grades, answer keys, files or account profile. It can suggest
one to five available concept IDs and a short strategy. The API checks them
against the current selection. A single-concept drill stays on its chosen
concept. A priority can affect which concepts occur first within each course
or receive an extra place. Course weights and grading stay under server control.

Remove the plan or change the selection to clear the suggestion. Starting a
paper or generating the next set does not contact a provider. A failed,
missing or invalid connection leaves the normal start action available.
The shared assessment job guards and provider charges apply only when the
student requests a plan. See [verification](test-reports/FRESH_PRACTICE_CHECKS.md).
