import { pieceKey, targetPool } from './buffers.ts';
import { schemeLetter } from './letter-scheme.ts';
import type { Settings } from './settings.ts';

export type Pair = { word: string; due: number; level: number };
export const emptyPair: Pair = { word: '', due: 0, level: 0 };
export const wordLimit = 100;

export function cornerGrid(settings: Settings, hide: boolean) {
  const pieces = new Map(targetPool('corners', { ...settings, hideBuffers: hide })
    .map(s => [schemeLetter(s, settings), pieceKey(s)]));
  const letters = [...pieces.keys()].sort();
  const pairs = new Set<string>();
  for (const a of letters) for (const b of letters) {
    if (!hide || pieces.get(a) !== pieces.get(b)) pairs.add(a + b);
  }
  return { letters, pairs };
}

export function validPairChange(key: string, action: string, p: Record<string, unknown>) {
  return /^[A-Z]{2}$/.test(key) && (action === 'create' || action === 'edit')
    && Object.keys(p).every(k => Object.hasOwn(emptyPair, k))
    && (typeof p.word === 'string' ? p.word.length <= wordLimit : action === 'edit' && !('word' in p))
    && typeof p.level === 'number' && Number.isInteger(p.level) && p.level >= 0 && p.level <= 7
    && typeof p.due === 'number' && Number.isSafeInteger(p.due) && p.due >= 0;
}

// Short retries during a session, then increasingly spaced reviews.
export function review(level: number, good: boolean, now = Date.now()) {
  const minutes = [1, 10, 1440, 4320, 10080, 20160, 43200, 86400];
  level = good ? Math.min(level + 1, minutes.length - 1) : 0;
  return { level, due: now + minutes[level] * 60_000 };
}

// Keep random tie breaks stable while images arrive and the deck is recomputed.
export function randomRanks(keys: Iterable<string>) {
  return new Map([...keys].map(key => [key, Math.random()]));
}

// Due reviews first, then unseen pairs. If everything is ahead of schedule,
// keep practice available by taking the nearest review.
export function reviewOrder(deck: Map<string, Pair>, previous: string, ranks: Map<string, number>, now = Date.now()) {
  return [...deck.keys()]
    .filter(key => key !== previous || deck.size === 1)
    .sort((a, b) => (deck.get(a)!.due || now) - (deck.get(b)!.due || now)
      || (ranks.get(a) ?? 0) - (ranks.get(b) ?? 0));
}

export function nextPair(deck: Map<string, Pair>, previous = '', now = Date.now(), ranks = randomRanks(deck.keys())) {
  return reviewOrder(deck, previous, ranks, now)[0] ?? '';
}
