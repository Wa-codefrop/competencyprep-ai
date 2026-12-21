import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { MemoryMap, PersonalPerformance, RoadmapSummary } from '@competencyprep/contracts';
import { ErrorNotice, useOwned } from '../assessments/shared';
import './performance.css';

const format = (value: number | null, suffix = '%') =>
  value === null ? 'No data yet' : `${value}${suffix}`;
const pretty = (kind: string) => kind.replaceAll('-', ' ');

function Adherence({ value, caption }: { value: number | null; caption: string }) {
  return (
    <div className="performance-metric">
      <div
        className="performance-ring"
        aria-hidden="true"
        style={{
          background: `conic-gradient(var(--accent) ${value ?? 0}%, var(--line) 0)`,
        }}
      >
        <span>{value === null ? '—' : `${value}%`}</span>
      </div>
      <p>
        {caption} · {format(value)}
      </p>
    </div>
  );
}
function ObjectiveHistory({ history }: { history: PersonalPerformance['history'] }) {
  const scores = history
    .filter((row) => row.accuracy !== null)
    .reverse()
    .map((row) => row.accuracy!);
  if (scores.length < 2) return <p>Submit two objective assessments to see the trend.</p>;
  const width = 500,
    height = 144,
    padding = 12;
  const points = scores
    .map(
      (score, index) =>
        `${padding + (index * (width - 2 * padding)) / (scores.length - 1)},${height - padding - (score / 100) * (height - 2 * padding)}`,
    )
    .join(' ');
  return (
    <svg
      className="performance-line"
      role="img"
      aria-label="Objective accuracy trend in submission order. Exact values appear in the performance history table."
      viewBox={`0 0 ${width} ${height}`}
    >
      <path
        d={`M${padding} ${padding} V${height - padding} H${width - padding}`}
        fill="none"
        stroke="currentColor"
      />
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="3" />
    </svg>
  );
}
function DailyActivity({ days }: { days: PersonalPerformance['days'] }) {
  const recent = days.slice(-7),
    max = Math.max(1, ...recent.map((day) => day.studyMinutes));
  return (
    <section className="card">
      <h2>Study activity</h2>
      <p>Recorded study minutes over the last seven days in this view.</p>
      <ul className="performance-bars">
        {recent.map((day) => (
          <li key={day.date}>
            <time dateTime={day.date}>{day.date.slice(5)}</time>
            <span className="performance-bar" aria-hidden="true">
              <span style={{ width: `${(day.studyMinutes / max) * 100}%` }} />
            </span>
            <span>{day.studyMinutes} min</span>
          </li>
        ))}
      </ul>
      <h3>Activity heatmap</h3>
      <p>Stronger color means more recorded study minutes. Exact counts appear below.</p>
      <div className="performance-heatmap" aria-hidden="true">
        {days.map((day) => (
          <span
            key={day.date}
            title={`${day.date} · ${day.studyMinutes} minutes`}
            data-minutes={
              day.studyMinutes === 0
                ? 'none'
                : day.studyMinutes < 30
                  ? 'light'
                  : day.studyMinutes < 90
                    ? 'medium'
                    : 'heavy'
            }
          />
        ))}
      </div>
      <details>
        <summary>Daily activity table</summary>
        <div
          className="performance-table"
          role="region"
          aria-label="Daily activity table"
          tabIndex={0}
        >
          <table>
            <caption>Activity by date</caption>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Study minutes</th>
                <th scope="col">Card reviews</th>
                <th scope="col">Submitted assessments</th>
              </tr>
            </thead>
            <tbody>
              {[...days].reverse().map((day) => (
                <tr key={day.date}>
                  <th scope="row">{day.date}</th>
                  <td>{day.studyMinutes}</td>
                  <td>{day.revisionReviews}</td>
                  <td>{day.submissions}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
function Report({ report }: { report: PersonalPerformance }) {
  return (
    <div className="performance-report">
      <p className="muted">
        Reporting timezone {report.timeZone} · {report.from} to {report.today}
      </p>
      <div className="assessment-grid">
        <section className="card">
          <h2>Study time</h2>
          <p>
            {report.map
              ? `Recorded on ${report.map.title}`
              : 'Choose a memory map to see recorded study time.'}
          </p>
          <dl className="performance-facts">
            <div>
              <dt>Today</dt>
              <dd>{report.study.daily} min</dd>
            </div>
            <div>
              <dt>Last seven days</dt>
              <dd>{report.study.weekly} min</dd>
            </div>
            <div>
              <dt>This calendar month</dt>
              <dd>{report.study.monthly} min</dd>
            </div>
            <div>
              <dt>Total recorded</dt>
              <dd>{report.study.total} min</dd>
            </div>
            <div>
              <dt>Current streak</dt>
              <dd>
                {report.streak.current} {report.streak.current === 1 ? 'day' : 'days'}
              </dd>
            </div>
            <div>
              <dt>Longest streak</dt>
              <dd>
                {report.streak.longest} {report.streak.longest === 1 ? 'day' : 'days'}
              </dd>
            </div>
          </dl>
        </section>
        <section className="card">
          <h2>Assessment performance</h2>
          <dl className="performance-facts">
            <div>
              <dt>Objective accuracy</dt>
              <dd>
                {format(report.objective.accuracy)} · {report.objective.correct} of{' '}
                {report.objective.questions} correct
              </dd>
            </div>
            <div>
              <dt>Average practical score</dt>
              <dd>
                {format(report.practical.average)} · {report.practical.evaluated} evaluated tasks
              </dd>
            </div>
            <div>
              <dt>Exam readiness estimate</dt>
              <dd>
                {report.readiness
                  ? `${report.readiness.estimate}% · ${report.readiness.coverage}% topic coverage`
                  : 'More matched objective practice needed'}
              </dd>
            </div>
          </dl>
          {report.improvement && (
            <p>
              Comparable attempts for {report.improvement.title} changed from{' '}
              {report.improvement.from}% to {report.improvement.to}% (
              {report.improvement.difference} percentage points).
            </p>
          )}
          <p className="muted">
            Readiness estimates combine matched objective accuracy and topic coverage from the
            selected period.
          </p>
        </section>
        <section className="card">
          <h2>Plan and revision</h2>
          {report.roadmap && <p>{report.roadmap.title}</p>}
          <Adherence
            value={report.adherence.percentage}
            caption={`Roadmap on-time completion · ${report.adherence.completedOnTime} of ${report.adherence.due} past tasks`}
          />
          <Adherence
            value={report.revision.completionToday}
            caption={`Today's card reviews (${report.revisionTimeZone}) · ${report.revision.reviewedToday} completed, ${report.revision.due} due`}
          />
          <Link to="/revision">Open revision center</Link>
        </section>
        <section className="card">
          <h2>Knowledge progress</h2>
          <p>
            {report.knowledge.completedTopics} topics completed on the selected plan ·{' '}
            {report.knowledge.mastered} of {report.knowledge.topics} mapped topics mastered
          </p>
          <p>
            {report.knowledge.completedSubjects} of {report.knowledge.subjects} mapped subjects
            completed · {report.knowledge.links} graph links
          </p>
          <ul>
            {Object.entries(report.knowledge.distributions).map(([state, count]) => (
              <li key={state}>
                {pretty(state)} · {count}
              </li>
            ))}
          </ul>
          {report.map && <Link to={`/memory-maps/${report.map.id}`}>Open knowledge graph</Link>}
        </section>
      </div>
      <DailyActivity days={report.days} />
      <section className="card">
        <h2>Subject comparison</h2>
        {report.weakest && report.strongest && (
          <p>
            Lowest observed accuracy: {report.weakest.title} · Highest: {report.strongest.title}
          </p>
        )}
        <p>
          Subject comparisons use objective results from the selected curriculum version. Ranking
          requires at least three questions per subject.
        </p>
        {report.subjects.length === 0 ? (
          <p>Choose a memory map to see subjects.</p>
        ) : (
          <div
            className="performance-table"
            role="region"
            aria-label="Subject comparison table"
            tabIndex={0}
          >
            <table>
              <caption>Subject accuracy and mastery</caption>
              <thead>
                <tr>
                  <th scope="col">Subject</th>
                  <th scope="col">Objective accuracy</th>
                  <th scope="col">Correct / issued</th>
                  <th scope="col">Mastered / mapped</th>
                </tr>
              </thead>
              <tbody>
                {report.subjects.map((s) => (
                  <tr key={s.id}>
                    <th scope="row">{s.title}</th>
                    <td>{format(s.accuracy)}</td>
                    <td>
                      {s.correct} / {s.questions}
                    </td>
                    <td>
                      {s.mastered} / {s.topics}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="card">
        <h2>Performance history</h2>
        <ObjectiveHistory history={report.history} />
        {report.history.length === 0 ? (
          <p>No submitted assessments in this period.</p>
        ) : (
          <div
            className="performance-table"
            role="region"
            aria-label="Performance history table"
            tabIndex={0}
          >
            <table>
              <caption>Assessment and mock scores</caption>
              <thead>
                <tr>
                  <th scope="col">Assessment</th>
                  <th scope="col">Date</th>
                  <th scope="col">Objective accuracy</th>
                  <th scope="col">Objective score</th>
                  <th scope="col">Practical score</th>
                  <th scope="col">Part B score</th>
                </tr>
              </thead>
              <tbody>
                {report.history.map((r) => (
                  <tr key={`${r.kind}:${r.id}`}>
                    <th scope="row">
                      <Link
                        to={`/assessments/${r.kind === 'checkpoint' || r.kind === 'prompt' ? r.kind : 'practice'}/${r.id}`}
                      >
                        {r.title}
                      </Link>{' '}
                      · {pretty(r.kind)}
                    </th>
                    <td>
                      {new Intl.DateTimeFormat('en-CA', {
                        timeZone: report.timeZone,
                        dateStyle: 'medium',
                      }).format(new Date(r.at))}
                    </td>
                    <td>{format(r.accuracy)}</td>
                    <td>{format(r.objectiveScore)}</td>
                    <td>{format(r.practicalScore)}</td>
                    <td>
                      {format(r.writingScore, '/100')}
                      {r.writingStatus === 'pending-human-moderation'
                        ? ' · pending moderation'
                        : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
function ReportControls({ maps, roadmaps }: { maps: MemoryMap[]; roadmaps: RoadmapSummary[] }) {
  const [mapId, setMapId] = useState(maps[0]?.id ?? ''),
    [roadmapId, setRoadmapId] = useState(roadmaps[0]?.id ?? ''),
    [days, setDays] = useState('30'),
    query = useOwned<PersonalPerformance>(
      `/personal-performance?${new URLSearchParams({
        days,
        ...(mapId ? { mapId } : {}),
        ...(roadmapId ? { roadmapId } : {}),
      })}`,
    );
  return (
    <>
      <section className="card">
        <div className="revision-filters">
          <label>
            Reporting period
            <select value={days} onChange={(e) => setDays(e.target.value)}>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
            </select>
          </label>
          <label>
            Memory map
            <select value={mapId} onChange={(e) => setMapId(e.target.value)}>
              <option value="">No map selected</option>
              {maps.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Study roadmap
            <select value={roadmapId} onChange={(e) => setRoadmapId(e.target.value)}>
              <option value="">No roadmap selected</option>
              {roadmaps.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>
      <ErrorNotice error={query.error} />
      {query.isPending && <p role="status">Loading personal analytics…</p>}
      {query.data && <Report report={query.data} />}
    </>
  );
}
export function PersonalAnalyticsPage() {
  const maps = useOwned<MemoryMap[]>('/memory-maps'),
    roadmaps = useOwned<RoadmapSummary[]>('/roadmaps');
  return (
    <>
      <h1>Personal analytics</h1>
      <p className="page-intro">
        See study activity, evaluated work, and progress on your learning plan.
      </p>
      <ErrorNotice error={maps.error ?? roadmaps.error} />
      {(maps.isPending || roadmaps.isPending) && <p role="status">Loading study sources…</p>}
      {maps.data && roadmaps.data && <ReportControls maps={maps.data} roadmaps={roadmaps.data} />}
    </>
  );
}
