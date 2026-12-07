import { randomScrambleForEvent } from 'cubing/scramble';
import { setSearchDebug } from 'cubing/search';

setSearchDebug({ scramblePrefetchLevel: 'none' });

export function generateScramble(event: string) {
  return randomScrambleForEvent(event).then(alg => alg.toString());
}
