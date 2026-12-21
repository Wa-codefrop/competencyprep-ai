# Student analytics, first-party traffic and lead management

Student analytics derive from authoritative sessions/attempts, not browser-supplied
scores. Study time uses bounded active intervals rather than an open-tab timer. Streaks
use student timezone; readiness is explicitly estimated. M06 tests all formulas against
fixed fixtures and exposes line/bar/progress/heatmap/subject/mastery/history views with
data-table alternatives. Retain raw evidence for correction/recomputation.

M09 first-party business events accept an allowlisted event type, generated event ID,
server timestamp, pseudonymous visitor/session IDs, optional authorized uid, page/feature
identifier, campaign/device category, consent revision and bounded typed metadata.
Reject arbitrary payloads. Strip URL query strings/fragments and referrer paths; allowlist
UTM fields with length limits. No document/chat/assessment contents, tokens, full IP
addresses or invasive fingerprints in analytics. Operational security logs are separate.

Consent gates collection of optional analytics; withdrawal stops collection and invalidates
identifiers. Functional progress events do not imply marketing consent. Daily aggregates
are idempotent by event ID, partitioned by date/type with bounded shards and TTL raw
events. Avoid full-collection scans. An export interface allows a later approved BigQuery
pipeline without making BigQuery necessary for the MVP.

Funnel: visitor → registration → onboarding → roadmap → first lesson → first assessment
→ active student. Proposed active means at least one completed learning session or
submitted assessment in trailing 7 days. Deduplicate users per stage within a defined
cohort/window; conversion = distinct stage N+1 / distinct stage N, denominator zero
returns null. Anonymous→account linkage requires consent and deterministic policy;
unique visitor counts remain estimates. Report DAU/WAU/MAU and cohort definitions.

Leads are independent from user registration. Records include optional name/organization,
email, category, sanitized campaign, consent status/version/time, status, assigned manager,
last contact/follow-up and protected notes. Statuses: New, Contacted, Interested,
Qualified, Converted, Closed. Consent evidence and unsubscribe tombstones survive only
as needed for suppression. Forms have validation, rate limits and abuse protection.
Only lead-manager capabilities permit search, export or follow-up changes; audit every
export. No actual outreach or message sending is authorized by this design document.

Administration is a separate route group, but policies live on the backend. Curriculum
editors, content reviewers, business analysts and lead managers have distinct grants.
Use aggregates for business reports; no blanket private student file/conversation access.


PERSONAL_PERFORMANCE documents the M06 owner analytics projection, source bounds, date windows and tested formulas. It reuses retained study, roadmap, assessment and revision records and returns aggregate metrics without response content or keys.
