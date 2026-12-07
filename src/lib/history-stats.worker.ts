import { db } from './storage';
import type { Solve } from './sessions.svelte';
import { rollingAverages, solveScore } from './session-stats';

// Only score numbers and the best solve survive each page. Keep large-session
// scans and rolling window calculations off the timer's input thread.
self.onmessage = async ({ data: { owner, session } }: MessageEvent<{ owner: string; session: string }>) => {
  const scores: number[] = [];
  let best: Solve | undefined,
    bestScore = Infinity;
  let low = [owner, session, 0, -Infinity, ''];
  const high = [owner, session, 0, Infinity, ''];
  for (;;) {
    const rows = await db.records
      .where('[owner+sessionId+deleted+at+entity]')
      .between(low, high, false, false)
      .limit(2048)
      .toArray();
    for (const row of rows) {
      const solve = row.body as Solve,
        score = solveScore(solve);
      scores.push(score);
      if (!best || score <= bestScore) {
        best = solve;
        bestScore = score;
      }
    }
    if (rows.length < 2048) break;
    const last = rows[rows.length - 1];
    low = [owner, session, 0, last.at!, last.entity];
  }
  self.postMessage({ averages: rollingAverages(scores.reverse()), best });
  db.close();
};
