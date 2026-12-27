export type Schedule = { level: number; due: number };

const intervals = [1, 10, 1440, 4320, 10080, 20160, 43200, 86400].map(minutes => minutes * 60_000);
const practiceWeights = [0, 6, 5, 4, 3, 2, 1, 1];

export function retryDelay() {
  return 50_000 + Math.round(Math.random() * 20_000);
}

export function review({ level, due }: Schedule, good: boolean, now = Date.now(), retry = retryDelay()): Schedule {
  if (!good) return { level: 0, due: now + retry };

  // Only promote early successes in the last quarter of an interval. Scale
  // the next delay by the fraction actually waited. Even at the cutoff,
  // another immediate Good is far too early for a second promotion.
  const waited = level && due > now ? 1 - (due - now) / intervals[level] : 1;
  if (waited < 0.75) return { level, due };
  level = Math.min(level + 1, intervals.length - 1);
  return { level, due: now + Math.round(intervals[level] * waited) };
}

// Weighted shuffle without replacement. Keep each draw stable for image
// prefetch, then give the graded pair a new draw for its next appearance.
export class ReviewQueue {
  private draws = new Map<string, number>();
  private practiced = new Set<string>();
  private random: () => number;

  constructor(random = Math.random) {
    this.random = random;
  }

  record(key: string) {
    this.practiced.add(key);
    this.draws.delete(key);
  }

  order(keys: string[], cards: ReadonlyMap<string, Schedule>, previous: string, now: number) {
    // A pending retry from a previous session shouldn't block a new pass.
    if (keys.every(key => this.practiced.has(key) || !cards.get(key)?.level)) this.practiced.clear();
    return keys.filter(key => key !== previous || keys.length === 1).map(key => {
      const { level, due } = cards.get(key) ?? { level: 0, due: 0 };
      let priority: number;
      let weight = 1;
      if (!due) {
        priority = 2; // New
      } else if (due <= now) {
        priority = level ? 1 : 0; // Due misses first, even within a pass
        weight += Math.min(3, (now - due) / intervals[level]);
      } else if (!level) {
        priority = 5; // Wait for the retry if another card is available
      } else {
        priority = this.practiced.has(key) ? 4 : 3;
        weight = practiceWeights[level];
      }

      // The smallest exponential draw wins, with odds proportional to weight.
      if (!this.draws.has(key)) this.draws.set(key, -Math.log1p(-this.random()));
      return { key, priority, score: this.draws.get(key)! / weight };
    }).sort((a, b) => a.priority - b.priority || a.score - b.score).map(row => row.key);
  }
}
