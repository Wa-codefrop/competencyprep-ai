// Every number in a case affects its solution. Alternative expressions model specific errors.
export type Work = {
  value: number;
  expression: string;
  alternatives: [number, string, string][];
};
export type Model = (a: number, b: number) => Work;
export type Exercise = readonly [
  topic: number,
  concept: string,
  scenario: string,
  model: Model,
  principle: string,
  tip: string,
];
export type Lessons = Record<string, Exercise[]>;
export const product: Model = (a, b) => ({
  value: a * b,
  expression: `${a} × ${b}`,
  alternatives: [
    [a + b, `${a} + ${b}`, 'Adding the inputs counts each group size just once.'],
    [a * (b - 1), `${a} × (${b} − 1)`, 'Subtracting one skips a contribution in every group.'],
    [a * b + b, `(${a} + 1) × ${b}`, 'This includes one extra group.'],
  ],
});
export const remaining: Model = (a, b) => ({
  value: a - b,
  expression: `${a} − ${b}`,
  alternatives: [
    [a + b, `${a} + ${b}`, 'Adding goes in the opposite direction to the reduction.'],
    [
      a - b + 1,
      `${a} − ${b} + 1`,
      'These are counts, so adding one for an inclusive endpoint is unnecessary.',
    ],
    [b, `${b}`, 'This is the removed portion rather than the remainder.'],
  ],
});
export const total: Model = (a, b) => ({
  value: a + b,
  expression: `${a} + ${b}`,
  alternatives: [
    [a - b, `${a} − ${b}`, 'Subtracting would remove the second contribution.'],
    [a * b, `${a} × ${b}`, 'A product would count all pairings of two groups.'],
    [a, `${a}`, 'This omits the second contribution.'],
  ],
});
export const batches: Model = (a, b) => {
  const q = Math.floor(a / b);
  return {
    value: Math.ceil(a / b),
    expression: `ceil(${a} ÷ ${b})`,
    alternatives: [
      [q, `floor(${a} ÷ ${b})`, 'Rounding down leaves the last partial group unserved.'],
      [q + 2, `floor(${a} ÷ ${b}) + 2`, 'One extra group suffices for the entire remainder.'],
      [a % b, `${a} mod ${b}`, 'The remainder counts items left over, not groups.'],
      [a - b, `${a} − ${b}`, 'This is what is left after removing just one batch.'],
    ],
  };
};
export const pairs: Model = (a, b) => ({
  value: ((a * (a - 1)) / 2) * b,
  expression: `${a} × (${a} − 1) ÷ 2 × ${b}`,
  alternatives: [
    [a * (a - 1) * b, `${a} × (${a} − 1) × ${b}`, 'Each unordered pair is counted twice.'],
    [a * b, `${a} × ${b}`, 'Each participant can pair with several others.'],
    [((a * (a + 1)) / 2) * b, `${a} × (${a} + 1) ÷ 2 × ${b}`, 'This also counts self-pairings.'],
  ],
});
export const offset: Model = (a, b) => ({
  value: a + b - 1,
  expression: `${a} + ${b} − 1`,
  alternatives: [
    [a + b, `${a} + ${b}`, 'The shared boundary is counted twice.'],
    [a * b, `${a} × ${b}`, 'A product counts separate combinations instead of overlapping steps.'],
    [a, `${a}`, 'This omits the additional positions.'],
  ],
});
export const doubleProduct: Model = (a, b) => ({
  value: 2 * a * b,
  expression: `2 × ${a} × ${b}`,
  alternatives: [
    [a * b, `${a} × ${b}`, 'There are two contributions to count for each unit.'],
    [a * b + 2, `${a} × ${b} + 2`, 'The factor of two applies to every unit.'],
    [2 * (a + b), `2 × (${a} + ${b})`, 'The number of groups must scale the count per group.'],
  ],
});
export const gap: Model = (a, b) => ({
  value: (a - 1) * b,
  expression: `(${a} − 1) × ${b}`,
  alternatives: [
    [a * b, `${a} × ${b}`, 'There is no extra interval after the last event.'],
    [a * b - 1, `${a} × ${b} − 1`, 'Exclude a whole interval before multiplying.'],
    [a + b, `${a} + ${b}`, 'The duration repeats across the intervals.'],
  ],
});
export const modulo: Model = (a, b) => ({
  value: a % b,
  expression: `${a} mod ${b}`,
  alternatives: [
    [Math.floor(a / b), `floor(${a} ÷ ${b})`, 'The quotient counts complete cycles.'],
    [(a + 1) % b, `(${a} + 1) mod ${b}`, 'This advances one step too far.'],
    [b, `${b}`, 'Remainders must be smaller than the divisor.'],
    [a - b, `${a} − ${b}`, 'One subtraction does not remove every full cycle.'],
  ],
});
export const windows: Model = (a, b) => ({
  value: a - b + 1,
  expression: `${a} − ${b} + 1`,
  alternatives: [
    [a - b, `${a} − ${b}`, 'This omits the first complete window.'],
    [a, `${a}`, 'There are no complete windows starting in the last few positions.'],
    [
      Math.floor(a / b),
      `floor(${a} ÷ ${b})`,
      'That counts disjoint groups, while successive windows overlap.',
    ],
  ],
});

// Show the intermediate quantity and an independent check, including rounding.
export function steps(model: Model, a: number, b: number, w: Work) {
  const v = w.value;
  const calculation = w.expression + ' = ' + v + '.';
  if (model === batches || model === modulo) {
    const q = Math.floor(a / b),
      r = a % b;
    return (
      `${q} complete groups of ${b} account for ${q * b}. Subtract from ${a} to get ${r} left over. ` +
      (model === modulo
        ? `The question asks for this residue, so ${calculation} Check that it is smaller than ${b}.`
        : `That remainder needs one more group. ${calculation} Check that ${v} × ${b} = ${v * b} covers the entire demand.`)
    );
  }
  if (model === pairs)
    return `Each of the ${a} participants has ${a - 1} possible partners. The ${a * (a - 1)} ordered pairs count each connection twice. Divide by two for ${(a * (a - 1)) / 2} pairs, then scale by ${b}. ${calculation}`;
  if (model === gap)
    return `Start with ${a} positions. The first establishes the starting point, leaving ${a - 1} intervals. Apply the rate of ${b} per interval. ${calculation}`;
  if (model === doubleProduct)
    return `First count the units in a single group of observations. ${a} × ${b} = ${a * b}. Each contributes twice, so ${calculation}`;
  if (model === product)
    return `Each of the ${a} groups contributes ${b}. Multiply the number of groups by their size. ${calculation} Check by reversing the operation. ${v} ÷ ${b} = ${a}.`;
  if (model === windows)
    return `The first complete window uses ${b} positions. There are ${a - b} further shifts. Include the initial window once. ${calculation}`;
  if (model === offset)
    return `Combine the two lengths to get ${a + b}. One position overlaps or does not require a step, so subtract one. ${calculation}`;
  if (model === remaining)
    return `Begin with ${a} and remove ${b} once. ${calculation} Check by adding back the excluded quantity. ${v} + ${b} = ${a}.`;
  return `Both quantities contribute to the result, with no overlap. ${calculation} Check by removing the second contribution. ${v} − ${b} = ${a}.`;
}
