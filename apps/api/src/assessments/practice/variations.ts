import { steps, type Model, type Work } from './models.js';

export type Variation = {
  prompt: string;
  correct: string;
  solution: string;
  alternatives: [string, string][];
};
type Alternative = Work['alternatives'][number];

// Keep the original case visible. Its reservation also prevents reuse as a
// simpler direct question. Solve each proposed change before offering it.
export function changedInput(
  pattern: string,
  solve: Model,
  a: number,
  b: number,
  work: Work,
  changeFirst: boolean,
  findInput: boolean,
  pick: (n: number) => number,
): Variation | undefined {
  const original = changeFirst ? a : b;
  const stem = pattern
    .replace('{a}', changeFirst ? '[' + a + ']' : String(a))
    .replace('{b}', changeFirst ? String(b) : '[' + b + ']');
  const choices = new Map<number, { input: number; calculation: string }>();
  const span = changeFirst ? 250 : 23;
  const start = pick(span);
  for (let step = 0; step < span && choices.size < 4; step++) {
    const input = (changeFirst ? 50 : 2) + ((start + step * 7) % span);
    const trial = changeFirst ? solve(input, b) : solve(a, input);
    if (trial.value === work.value || choices.has(trial.value)) continue;
    choices.set(trial.value, { input, calculation: trial.expression + ' = ' + trial.value });
  }
  if (choices.size < 4) return;
  const entries = [...choices.entries()];
  const [result, match] = entries[0]!;
  const rest = entries.slice(1);
  if (findInput) {
    return {
      prompt:
        stem +
        ' Now change only the bracketed input. Which listed replacement makes the result ' +
        result +
        '?',
      solution:
        'Hold the other input fixed and try the offered replacements. With ' +
        match.input +
        ' in place of ' +
        original +
        ', ' +
        match.calculation +
        '. This matches the required result.',
      correct: String(match.input),
      alternatives: rest.map(([, trial]) => [
        String(trial.input),
        'Substituting this gives ' + trial.calculation + ', outside the target.',
      ]),
    };
  }
  const describe = (result: number) =>
    (result > work.value ? 'Increase by ' : 'Decrease by ') + Math.abs(result - work.value);
  return {
    prompt:
      stem +
      ' Recalculate with the bracketed input changed from ' +
      original +
      ' to ' +
      match.input +
      '. How does the result change?',
    solution:
      steps(solve, a, b, work) +
      ' After the change, ' +
      match.calculation +
      '. The new result is ' +
      Math.abs(result - work.value) +
      (result > work.value ? ' above ' : ' below ') +
      'the original ' +
      work.value +
      '.',
    correct: describe(result),
    alternatives: rest.map(([v]) => [
      describe(v),
      'This change would give ' + v + '. Substitution gives ' + result + '.',
    ]),
  };
}
export function errorSize(
  stem: string,
  work: Work,
  calculation: string,
  wrong: Alternative[],
  index: number,
): Variation {
  const [trap, expression, why] = wrong[index]!;
  const gap = Math.abs(work.value - trap);
  const candidates: [number, string][] = [
    [
      gap + 1,
      'A difference counts the distance between the values. Including both endpoints adds one.',
    ],
    [gap - 1, 'This falls one unit short of the full distance.'],
    [gap * 2, 'This counts the discrepancy twice.'],
    [gap + 3, 'This overstates the discrepancy by three.'],
  ];
  return {
    prompt:
      stem +
      ' A student computed ' +
      expression +
      ' = ' +
      trap +
      '. What is the absolute size of the error?',
    correct: String(gap),
    solution:
      calculation +
      ' Check the proposed calculation. ' +
      why +
      ' The absolute error is |' +
      work.value +
      ' − ' +
      trap +
      '| = ' +
      gap +
      '.',
    alternatives: candidates
      .filter(([n], i) => candidates.findIndex(([v]) => v === n) === i)
      .slice(0, 3)
      .map(([v, why]) => [String(v), why]),
  };
}
