import { KPattern } from 'cubing/kpuzzle';
import { randomScrambleForEvent } from 'cubing/scramble';
import { experimentalSolve3x3x3IgnoringCenters, random333Pattern, setSearchDebug } from 'cubing/search';
import { pieceOrbit } from './events.ts';

setSearchDebug({ scramblePrefetchLevel: 'none' });

function hasEvenParity(pieces: number[]) {
  let inversions = 0;
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      if (pieces[i] > pieces[j]) inversions++;
    }
  }
  return inversions % 2 === 0;
}

export async function generateScramble(event: string) {
  const orbit = pieceOrbit(event);
  if (!orbit) return (await randomScrambleForEvent(event)).toString();

  while (true) {
    const random = await random333Pattern();
    const pieces = random.patternData[orbit];
    // With the other orbit solved, only even permutations are reachable.
    if (!hasEvenParity(pieces.pieces)) continue;
    const solved = random.kpuzzle.defaultPattern();
    const target = new KPattern(random.kpuzzle, { ...solved.patternData, [orbit]: pieces });
    if (target.isIdentical(solved)) continue;
    return (await experimentalSolve3x3x3IgnoringCenters(target)).invert().toString().replaceAll("2'", '2');
  }
}
