import { pieceKey, targetPool } from './buffers.ts';
import { schemeLetter } from './letter-scheme.ts';
import { ReviewQueue } from './review.ts';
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

export function nextPair(deck: Map<string, Pair>, previous = '', now = Date.now(), queue = new ReviewQueue()) {
  return queue.order([...deck.keys()], deck, previous, now)[0] ?? '';
}
