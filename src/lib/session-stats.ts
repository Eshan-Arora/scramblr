import type { Solve } from './sessions.svelte';

const sizes = [5, 12, 100, 1000];
export const maxWindow = Math.max(...sizes);

export function solveScore(solve: Pick<Solve, 'timeMs' | 'penalty'>) {
  if (solve.penalty === 'DNF') return Infinity;
  return Math.floor(solve.timeMs / 10) + (solve.penalty === '+2' ? 200 : 0);
}

function lowerBound(sorted: number[], value: number) {
  let start = 0;
  let end = sorted.length;
  while (start < end) {
    const middle = Math.floor((start + end) / 2);
    if (sorted[middle] < value) start = middle + 1;
    else end = middle;
  }
  return start;
}

// Scores are centiseconds, newest first. Slide a sorted window across the session.
export function rollingAverages(scores: number[], currentOnly = false) {
  return sizes.filter(size => size <= scores.length).map(size => {
    const trim = Math.ceil(size * 0.05);
    const sorted = scores.slice(0, size).sort((a, b) => a - b);
    let best = Infinity;
    let current = Infinity;
    for (let end = size; end <= scores.length; end++) {
      if (end > size) {
        sorted.splice(lowerBound(sorted, scores[end - size - 1]), 1);
        const incoming = scores[end - 1];
        sorted.splice(lowerBound(sorted, incoming), 0, incoming);
      }
      let sum = 0;
      for (let i = trim; i < size - trim; i++) sum += sorted[i];
      const average = Math.round(sum / (size - 2 * trim));
      if (end === size) current = average;
      best = Math.min(best, average);
      if (currentOnly) break;
    }
    return { size, current, best };
  });
}

export type Bests = { single: Solve; averages: Map<number, number> };
export function sessionBests(single: Solve, averages: ReturnType<typeof rollingAverages>): Bests {
  return { single, averages: new Map(averages.map(a => [a.size, a.best])) };
}

type HistoryPage = { session: string; solves: Solve[]; total: number; revision?: string };
export type Snapshot = HistoryPage & {
  averages: { size: number; current: number }[];
  bests?: Bests;
};

export function snapshot(page: HistoryPage, prior?: Snapshot): Snapshot {
  const { session, solves, revision, total } = page;
  const recent = solves.slice(0, maxWindow);
  const complete = recent.length === total;
  const averages = rollingAverages(recent.map(solveScore), !complete);
  if (!recent.length) return { ...page, averages };

  let single = recent[0];
  if (complete) {
    for (const solve of recent) {
      if (solveScore(solve) < solveScore(single)) single = solve;
    }
  } else {
    // Only a partial history needs a previous scan. Edits and removals
    // change the revision. A single new head adds one window of each size.
    const reusable = prior && prior.session === session && prior.revision === revision &&
      (total === prior.total || (total === prior.total + 1 && solves[1]?.id === prior.solves[0]?.id));
    const previous = reusable ? prior.bests : undefined;
    if (!previous) return { ...page, averages };
    if (solveScore(previous.single) < solveScore(single)) single = previous.single;
    for (const column of averages) {
      column.best = Math.min(column.current, previous.averages.get(column.size) ?? Infinity);
    }
  }
  return { ...page, averages, bests: sessionBests(single, averages) };
}
