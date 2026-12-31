import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  programmeSchema,
  type PracticeCatalogue,
  type FreshSet,
  type FreshPlan,
} from '@competencyprep/contracts';
import { Button } from '../../components/ui/button';
import { post, useOwned, ErrorNotice, message } from './shared';
import './fresh-practice.css';

const scopes: [FreshSet['scope'], string][] = [
  ['mock', 'Part A mock'],
  ['core', 'Section I · Core'],
  ['domain', 'Section II · Domain'],
  ['course', 'One course'],
  ['concept', 'One concept'],
];

function useStartSet() {
  const navigate = useNavigate();
  const [pending, setPending] = useState(false),
    [error, setError] = useState<unknown>();
  async function start(selection: FreshSet) {
    if (pending) return;
    setPending(true);
    setError(undefined);
    try {
      const attempt = await post<{ id: string }>('/practice-sets', selection);
      navigate('/assessments/practice/' + attempt.id);
      window.scrollTo(0, 0);
    } catch (e) {
      setError(e);
    } finally {
      setPending(false);
    }
  }
  return { start, pending, error };
}
export function NewSet({
  selection,
  topics,
}: {
  selection: FreshSet;
  topics: { id: string; percentage: number | null; name: string; courseId: string }[];
}) {
  const { start, pending, error } = useStartSet();
  return (
    <section className="fresh-followup">
      <h3>Practise a concept</h3>
      <p>Each button starts 10 new questions. Scores below 80% appear first.</p>
      <div className="fresh-topics">
        {[...topics]
          .sort((a, b) => (a.percentage ?? 0) - (b.percentage ?? 0))
          .map((t) => (
            <Button
              key={t.id}
              variant="outline"
              disabled={pending}
              onClick={() =>
                void start({
                  programme: selection.programme,
                  scope: 'concept',
                  courseId: t.courseId,
                  topicId: t.id,
                  priorities: [],
                })
              }
            >
              {t.name} · {t.percentage ?? 0}%
            </Button>
          ))}
      </div>
      <div className="next-practice">
        <Button disabled={pending} onClick={() => void start(selection)}>
          {pending
            ? 'Preparing…'
            : selection.scope === 'mock'
              ? 'Start another 50-question mock'
              : 'Practise 10 new questions'}
        </Button>
        <Link to="/assessments">Change selection</Link>
        <ErrorNotice error={error} />
      </div>
    </section>
  );
}

export function WorkedSolution({ explanation }: { explanation: string }) {
  const [concept, solution, traps, tip] = explanation.split('\n\n');
  return (
    <div className="worked-solution">
      <h4>Concept</h4>
      <p>{concept}</p>
      <h4>Worked solution</h4>
      <p>{solution}</p>
      <h4>Why the other options fail</h4>
      <ul>
        {traps?.split('\n').map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <p className="exam-tip">
        <strong>Exam tip</strong> · {tip}
      </p>
    </div>
  );
}

export function FreshPractice() {
  const catalogue = useOwned<PracticeCatalogue>('/practice-sets');
  const [programme, setProgramme] = useState<FreshSet['programme']>('CS');
  const [scope, setScope] = useState<FreshSet['scope']>('mock');
  const [courseId, setCourse] = useState(''),
    [topicId, setTopic] = useState('');
  const [consent, setConsent] = useState(false),
    [planning, setPlanning] = useState(false);
  const [goal, setGoal] = useState('Fundamentals');
  const [plan, setPlan] = useState<FreshPlan>(),
    [problem, setProblem] = useState('');
  const { start, pending, error } = useStartSet();
  const courses = (catalogue.data ?? []).filter((c) => !c.programme || c.programme === programme);
  const course = courses.find((c) => c.id === courseId) ?? courses[0];
  const topic = course?.concepts.find((t) => t.topicId === topicId) ?? course?.concepts[0];
  const mock = scope === 'mock',
    choose = scope === 'course' || scope === 'concept';
  const selection = {
    programme,
    scope,
    ...(choose ? { courseId: course?.id } : {}),
    ...(scope === 'concept' ? { topicId: topic?.topicId } : {}),
  };
  function reset() {
    setConsent(false);
    setPlan(undefined);
    setProblem('');
  }
  async function requestPlan() {
    if (!consent || planning) return;
    setPlanning(true);
    reset();
    try {
      setPlan(
        await post<FreshPlan>('/practice-sets/plan', { ...selection, goal, aiConsent: true }),
      );
    } catch (e) {
      setProblem(message(e));
    } finally {
      setPlanning(false);
    }
  }
  return (
    <section className="card fresh-practice" aria-labelledby="fresh-title">
      <div className="fresh-header">
        <div>
          <p className="eyebrow">NSCT 2027 · PRACTICE</p>
          <h2 id="fresh-title">Build a fresh set</h2>
        </div>
        <span>{mock ? '50 MCQs · 120 min' : '10 MCQs · 15 min'}</span>
      </div>
      <p>
        Fresh mocks and practice share your question history. You’ll see new problems using familiar
        concepts, with worked solutions after submission. No AI connection required.
      </p>
      <fieldset disabled={pending || planning}>
        <legend>Choose your coverage</legend>
        <div className="fresh-scopes">
          {scopes.map(([value, label]) => (
            <button
              type="button"
              key={value}
              aria-pressed={scope === value}
              onClick={() => {
                reset();
                setScope(value);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="fresh-select">
          <label>
            Practice programme
            <select
              value={programme}
              onChange={(e) => {
                reset();
                setProgramme(programmeSchema.parse(e.target.value));
                setCourse('');
                setTopic('');
              }}
            >
              {programmeSchema.options.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          {choose && (
            <label>
              Practice course
              <select
                value={course?.id ?? ''}
                onChange={(e) => {
                  reset();
                  setCourse(e.target.value);
                  setTopic('');
                }}
              >
                {courses.map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {scope === 'concept' && (
            <label>
              Practice concept
              <select
                value={topic?.topicId ?? ''}
                onChange={(e) => {
                  reset();
                  setTopic(e.target.value);
                }}
              >
                {course?.concepts.map((t) => (
                  <option value={t.topicId} key={t.topicId}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <ErrorNotice error={catalogue.error} />
        <p>
          {mock
            ? '38 core and 12 domain questions by practice rounding. No negative marking. Prompt writing is separate.'
            : scope === 'core'
              ? 'One question from each of the ten core courses.'
              : scope === 'domain'
                ? 'Ten questions across the three domain courses in your programme.'
                : scope === 'course'
                  ? course?.concepts.map((t) => t.name).join(' · ')
                  : 'Ten different problems on the selected concept.'}
        </p>
        <details className="fresh-agent">
          <summary>Optional AI study agent</summary>
          <p>
            Ask your <Link to="/settings/ai">connected model</Link> to suggest priorities and a
            study strategy. It can influence the mix within your selection. Exam weights and scoring
            stay fixed.
          </p>
          <label>
            Study goal
            <select
              value={goal}
              onChange={(e) => {
                reset();
                setGoal(e.target.value);
              }}
            >
              {['Fundamentals', 'Problem solving', 'Common mistakes'].map((label) => (
                <option key={label}>{label}</option>
              ))}
            </select>
          </label>
          <label className="fresh-consent">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            I agree to share my programme, selection, concept list and goal for this request.
            Provider charges may apply.
          </label>
          <Button
            variant="outline"
            onClick={() => void requestPlan()}
            disabled={!consent || planning}
          >
            {planning ? 'Planning…' : 'Suggest a study plan'}
          </Button>
          {problem && <p role="alert">{problem} You can still start the set without AI.</p>}
        </details>
        {plan && (
          <div className="fresh-plan" role="status">
            <strong>Suggested focus</strong>
            <p>
              {plan.priorities
                .map((id) => courses.flatMap((c) => c.concepts).find((t) => t.topicId === id)?.name)
                .join(' · ')}
            </p>
            <p>{plan.strategy}</p>
            <Button variant="outline" onClick={reset}>
              Remove AI plan
            </Button>
          </div>
        )}
        <Button
          disabled={pending || planning || !course}
          onClick={() => void start({ ...selection, priorities: plan?.priorities ?? [] })}
        >
          {pending ? 'Preparing…' : mock ? 'Start 50-question mock' : 'Start 10-question practice'}
        </Button>
      </fieldset>
      <ErrorNotice error={error} />
      <p className="fresh-note">
        Original practice exercises · No mastery credit · Up to 100 saved assessment attempts per
        account
      </p>
    </section>
  );
}
