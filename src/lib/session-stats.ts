import type { Solve } from './sessions.svelte';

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
export function rollingAverages(scores: number[]) {
  return [5, 12, 100, 1000].filter(size => size <= scores.length).map(size => {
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
    }
    return { size, current, best };
  });
}
