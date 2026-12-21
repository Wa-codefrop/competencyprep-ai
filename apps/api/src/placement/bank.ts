import {
  placementQuestionSchema,
  placementRoles,
  placementDifficulty,
  placementStacks,
  placementLanguages,
  type PlacementSettings,
} from '@competencyprep/contracts';
import { z } from 'zod';
import { assessmentRecordDigest } from '../assessments/record-digest.js';
import { ApiError } from '../domain.js';

const bankEntry = placementQuestionSchema.extend({
  roles: z.array(z.enum(placementRoles)).min(1),
  difficulties: z.array(z.enum(placementDifficulty)).min(1),
  stacks: z.array(z.enum(placementStacks)).min(1),
  languages: z.array(z.enum(placementLanguages)).min(1),
  criteria: z.string().min(12).max(1000),
});
type Entry = z.input<typeof bankEntry>;
const allRoles = [...placementRoles],
  allLevels = [...placementDifficulty],
  allStacks = [...placementStacks],
  allLanguages = [...placementLanguages];
const focusByCategory: Partial<
  Record<Entry['category'], { roles: Entry['roles']; stacks: Entry['stacks'] }>
> = {
  SQL: {
    roles: ['Data Analyst', 'Backend Developer', 'AI/ML Engineer'],
    stacks: ['Data', 'Backend APIs'],
  },
  'Cloud computing': {
    roles: ['Cloud Engineer', 'DevOps Engineer'],
    stacks: ['Cloud and infrastructure'],
  },
  'System design': {
    roles: ['Software Engineer', 'Backend Developer', 'Cloud Engineer', 'Full-Stack Developer'],
    stacks: ['Backend APIs', 'Cloud and infrastructure'],
  },
  'Software engineering': {
    roles: ['Quality Assurance Engineer', 'Software Engineer', 'DevOps Engineer'],
    stacks: ['Backend APIs', 'Web'],
  },
  Debugging: {
    roles: ['Quality Assurance Engineer', 'Frontend Developer', 'Full-Stack Developer'],
    stacks: ['Web', 'Backend APIs'],
  },
  Technical: {
    roles: ['Backend Developer', 'Frontend Developer', 'Cybersecurity Engineer'],
    stacks: ['Backend APIs', 'Web'],
  },
  Programming: {
    roles: ['Software Engineer', 'Frontend Developer', 'Full-Stack Developer'],
    stacks: ['Web', 'Backend APIs', 'Data'],
  },
};
const entries = [
  {
    id: 'hr-project',
    category: 'HR',
    prompt:
      'Introduce yourself for this role. Describe one project, your contribution, and the part of the role you want to grow into.',
    criteria:
      'Use a clear structure, explain personal contribution, and connect the project to the role.',
  },
  {
    id: 'behavioral-disagreement',
    category: 'Behavioral',
    prompt:
      'Describe a time you disagreed with a teammate about an implementation. What evidence did you gather, what did you change, and what happened?',
    criteria: 'State context, individual action, tradeoffs, outcome, and one lesson learned.',
  },
  {
    id: 'behavioral-incident',
    category: 'Behavioral',
    prompt:
      'Describe a difficult delivery or incident. Explain the first decision you made, how you communicated, and one concrete follow-up.',
    criteria:
      'Separate the immediate response from prevention, show ownership, and identify the communication audience.',
  },
  {
    id: 'technical-contract',
    category: 'Technical',
    prompt:
      'Explain how you would change an API field consumed by multiple clients. Describe the rollout and how you would detect incompatibility.',
    criteria:
      'Discuss backward compatibility, migration order, consumer tests, monitoring and rollback.',
  },
  {
    id: 'technical-testing',
    category: 'Technical',
    prompt:
      'A new feature appears correct in the happy path. Explain how you would choose meaningful edge cases and detect regressions before release.',
    criteria:
      'Connect edge cases to requirements and risks, include data boundaries and use a deterministic oracle.',
  },
  {
    id: 'programming-intervals',
    category: 'Programming',
    prompt:
      'Write or describe a function that merges overlapping closed intervals. Explain empty inputs, touching endpoints and time complexity.',
    criteria:
      'Sort by start, correctly merge touching intervals under the closed convention, preserve bounds, and justify O(n log n) time.',
  },
  {
    id: 'programming-validation',
    category: 'Programming',
    prompt:
      'Design a function that validates a batch of records and returns accepted records plus indexed rejection reasons. Show how duplicate IDs and invalid records are handled.',
    criteria:
      'Make partial success explicit, state duplicate policy, preserve item position, and bound memory and input.',
  },
  {
    id: 'dsa-first-unique',
    category: 'Data structures and algorithms',
    prompt:
      'Given a stream of identifiers, return the first identifier that appears exactly once in a finite batch. Explain your data structures and complexity.',
    criteria:
      'Use counts and preserve first appearance order, handle an empty batch or no unique value, and account for space.',
  },
  {
    id: 'dsa-queue',
    category: 'Data structures and algorithms',
    prompt:
      'Explain how two stacks can implement a FIFO queue. Distinguish worst-case cost for one operation from amortized cost.',
    criteria:
      'Move elements only when the outgoing stack is empty, preserve FIFO, and show each element moves at most once.',
  },
  {
    id: 'sql-customers',
    category: 'SQL',
    prompt:
      'Given customers(id) and orders(id, customer_id, created_at, amount), write a query that returns each customer and their order count for a selected month, including customers with no orders.',
    criteria:
      'Use a left join with the date filter in the join or a grouped subquery, count a non-null order field, and use a half-open date range.',
  },
  {
    id: 'sql-double-count',
    category: 'SQL',
    prompt:
      'A report joins orders to both order lines and payments, then sums line amounts. Explain why totals can double-count and how to correct the query.',
    criteria:
      'Identify join fanout, pre-aggregate each child to the intended grain and handle unmatched rows deliberately.',
  },
  {
    id: 'oop-notification',
    category: 'Object-oriented programming',
    prompt:
      'Design a reminder service with interchangeable delivery channels. Explain where you would put retry and delivery logic and how you would test it.',
    criteria:
      'Define a small channel interface, use composition or injection, keep retry policy separate, and test failure with a fake channel.',
  },
  {
    id: 'system-upload',
    category: 'System design',
    prompt:
      'Design a service that accepts private student notes and lets owners search them. Explain storage, owner isolation, indexing, deletion, and one scaling bottleneck.',
    criteria:
      'Authenticate each request, scope storage and search to the owner, describe indexing lag and deletion, and justify bounded queries.',
  },
  {
    id: 'system-queue',
    category: 'System design',
    prompt:
      'Design a worker queue for slow report generation. Explain progress reporting, duplicate deliveries, retry limits and cleanup after a crash.',
    criteria:
      'Use idempotent processing, leases or visibility timeouts, bounded backoff, durable status and terminal cleanup.',
  },
  {
    id: 'cloud-rollout',
    category: 'Cloud computing',
    prompt:
      'An application has unpredictable traffic and a fixed budget. Explain how you would set capacity limits, observe latency and test a safe rollout.',
    criteria:
      'Separate scale limits and spending alerts, measure p95 latency and errors, and describe canary rollout with rollback.',
  },
  {
    id: 'cloud-outage',
    category: 'Cloud computing',
    prompt:
      'Your application depends on a managed data service. Describe what the user sees during a regional outage, how you recover, and how you test restoration.',
    criteria:
      'Set clear recovery objectives, preserve consistent data, describe failover or degraded service, and verify restores.',
  },
  {
    id: 'software-review',
    category: 'Software engineering',
    prompt:
      'A code review reveals a subtle data integrity issue shortly before a deadline. Explain how you would reproduce the issue with test data, choose a fix, and communicate the release decision.',
    criteria:
      'Use a controlled fixture, prioritize impact, add a regression test, and communicate evidence and rollback options.',
  },
  {
    id: 'debugging-repeat',
    category: 'Debugging',
    prompt:
      'A save button sometimes produces duplicate records after a slow response. Walk through how you would identify the cause and verify a fix.',
    criteria:
      'Distinguish double clicks, client retries and server races, propose content-bound idempotency and test concurrent calls.',
  },
  {
    id: 'debugging-time',
    category: 'Debugging',
    prompt:
      'A daily report counts different numbers in two timezones. Explain how you would determine whether the discrepancy is expected or a boundary bug.',
    criteria:
      'Reconcile the intended reporting calendar, test near midnight and daylight saving transitions, and use a consistent timestamp source.',
  },
] as const;

const bank = z.array(bankEntry).parse(
  entries.map(
    (item) =>
      ({
        ...item,
        roles: focusByCategory[item.category]?.roles ?? allRoles,
        stacks: focusByCategory[item.category]?.stacks ?? allStacks,
        languages: item.category === 'SQL' ? ['Any language', 'SQL'] : allLanguages,
        difficulties:
          item.category === 'HR' || item.category === 'Behavioral'
            ? allLevels
            : item.id.endsWith('queue') ||
                item.id.endsWith('outage') ||
                item.id.endsWith('double-count')
              ? ['Intermediate', 'Advanced']
              : allLevels,
      }) satisfies Entry,
  ),
);
const byId = new Map(bank.map((item) => [item.id, item]));
if (byId.size !== bank.length) throw new Error('Duplicate placement question ID.');

export function placementQuestions(settings: PlacementSettings, id: string) {
  const matches = bank.filter(
    (q) =>
      q.languages.includes(settings.language) &&
      q.difficulties.includes(settings.difficulty) &&
      (settings.category === 'Mixed' || q.category === settings.category),
  );
  if (matches.length === 0)
    throw new ApiError(
      422,
      'PLACEMENT_NO_MATCH',
      'Choose a different category, difficulty or language.',
    );
  const ranked = matches
    .map((q) => ({
      question: q,
      relevance:
        Number(q.roles.length < allRoles.length && q.roles.includes(settings.role)) +
        Number(
          settings.stack !== 'Any stack' &&
            q.stacks.length < allStacks.length &&
            q.stacks.includes(settings.stack),
        ),
      order: assessmentRecordDigest([id, settings, q.id]),
    }))
    .sort((a, b) => b.relevance - a.relevance || a.order.localeCompare(b.order));
  return ranked.slice(0, 3).map(({ question }) => ({
    id: question.id,
    category: question.category,
    prompt: question.prompt,
  }));
}

export function placementCriteria(id: string) {
  const question = byId.get(id);
  if (!question)
    throw new ApiError(
      503,
      'PLACEMENT_BANK_UNAVAILABLE',
      'The saved interview criteria are unavailable.',
    );
  return question.criteria;
}
