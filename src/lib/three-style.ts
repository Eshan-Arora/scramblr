import data from './ufr.json' with { type: 'json' };
import { stickers } from './cube.ts';
import { schemeLetter } from './letter-scheme.ts';
import { review } from './letter-pairs.ts';
import type { Settings } from './settings.ts';
import type { CommCard } from './comm-card.ts';

// UFR snapshot. See docs/three-style.md for sources and move counting.
type Option = [alg: string, moves: number, source: string];
export const catalog = data as unknown as Record<string, Option[]>;
export const reverse = (pair: string) => pair[1] + pair[0];
const corners = new Map(stickers.filter(s => s.kind === 'corners').map(s => [s.letter, s]));
export function label(pair: string, settings: Settings) {
  return [...pair].map(l => schemeLetter(corners.get(l)!, settings)).join('');
}

const positions: Record<string, string> = {"A":"UBL","B":"UBR","D":"UFL","E":"LUB","F":"LUF","G":"LDF","H":"LDB","I":"FUL","K":"FDR","L":"FDL","N":"RUB","O":"RDB","P":"RDF","Q":"BUR","R":"BUL","S":"BDL","T":"BDR","U":"DFL","V":"DFR","W":"DBR","X":"DBL"};
export function blddb(pair: string) {
  return 'https://v2.blddb.net/corner?mode=manmade&position=UFR-' + positions[pair[0]] + '-' + positions[pair[1]];
}
export const sheet = 'https://docs.google.com/spreadsheets/d/1rCpr-RVZVHq4S3ctRvuCfl37uy8A27okymzt5yqMPvk/edit#gid=1765538640';

export function category(pair: string) {
  const [a, b] = [...pair].map(l => positions[l]);
  if (a.includes('U') && b.includes('U')) return 'Two U-layer';
  if (a.includes('D') && b.includes('D')) {
    const bottoms = +a.startsWith('D') + +b.startsWith('D');
    return ['D-side / D-side', 'D-side / D-bottom', 'Two D-bottom'][bottoms];
  }
  if (a.startsWith('U') || b.startsWith('U')) {
    return a.startsWith('D') || b.startsWith('D') ? 'U-top / D-bottom' : 'U-top / D-side';
  }
  return /[FQ]/.test(pair) ? 'F or Q / D-layer' : 'Other U-side / D-layer';
}

// One entry per drill, with the starting direction of each family.
// Group by shared setups, inserts and dependencies. Stable membership keeps
// changing a preference from shifting unrelated pairs into another drill.
const families = [
  // UBR
  'BG BP BS', 'BH BO BL', 'BK BT BF BR', 'BE BI BX BU', 'BD AB BV BW',
  // Eight-movers
  'DG DP DS', 'AG AP AS', 'EQ EF QR HQ', 'PT PL PH', 'FS FR',
  // First setups
  'DH DL DO', 'DK DT AK AT', 'AH AL AO AF', 'EX IX PX PU',
  'GK KO KS', 'KL FK IK KU', 'HL HT LT', 'DU FT NW', 'PR OS ST',
  // Familiar setups
  'DN DR DE AD', 'DQ AQ EG ES', 'DW AW HW', 'EL ET IL IT', 'EU EV EW',
  'EO IQ IO', 'EK HK NO GN', 'KX RX NX', 'FP FG FO FL', 'EP QV KR',
  'GQ PQ KQ FU QS', 'FQ KW LX TV', 'IP IU HI', 'NU RU OU',
  'FV FW LV', 'TU HV LW IW', 'GH GI GX', 'HN HR NR', 'OP OR OX',
  'GR LR RT', 'LN NT', 'RV SV NV',
  // Other setups
  'DX AI EI EH', 'NS KN OQ', 'QT QX QW FH', 'LQ FX GT SR', 'GP PS GO GS',
  'UW WX SU UX', 'RW GW SW', 'KT HO LO LS', 'TX IS',
  // Advanced
  'DV PW AV EN IN', 'UV VW VX', 'AN AU AX', 'QU NP GV IV', 'FN OV HU IR',
].map(row => row.split(' '));
const forwards = families.flat();
const inverseDirections = new Set(forwards.map(reverse));
export const plan = [...forwards, ...inverseDirections];
export type Milestone = { name: string; pairs: string[] };
export type Lesson = Milestone & { drills: Milestone[] };

// Intersect each family with the current milestone. A preference can move
// just one direction, so never add a reverse that belongs to another lesson.
export function lessonsFor(stages: Milestone[]): Lesson[] {
  return stages.map(stage => {
    const members = new Set(stage.pairs);
    const drills = families.map(group => ({
      name: stage.name + ':' + group[0],
      pairs: [...group, ...group.map(reverse)].filter(pair => members.has(pair)),
    })).filter(drill => drill.pairs.length);
    return { ...stage, drills };
  });
}

// Existing saved milestone names mean the whole lesson, including newly
// arriving pairs. Individual drill IDs stay scoped to their current lesson.
export function selectedStages(lessons: Lesson[], focus: string[]): Milestone[] {
  return lessons.flatMap(({ name, pairs, drills }) => {
    if (focus.includes(name)) return pairs.length ? [{ name, pairs }] : [];
    const selected = new Set(drills.filter(d => focus.includes(d.name)).flatMap(d => d.pairs));
    return selected.size ? [{ name, pairs: pairs.filter(p => selected.has(p)) }] : [];
  });
}

const starterPairs = new Set('BT DL ES FW GT GX IN LV RS RW SW UW'.split(' '));
export function jackSheet(pair: string) {
  return starterPairs.has(pair) || starterPairs.has(reverse(pair))
    ? 'https://docs.google.com/spreadsheets/d/1b-4JhfmL89ZMT4wkoazoFNHJ0GidKrUm8NC0OzNcRdk/edit#gid=0'
    : 'https://docs.google.com/spreadsheets/d/17cEtotfUXYQeCMpEp1H9qhVmbACsO3tmzKOM2zj-9PQ/edit#gid=1730709962';
}

export function inverse(alg: string) {
  if (alg.includes(',')) return alg.replace(/\[([^\[\],]+), ([^\]]+)\]/, '[$2, $1]');
  return alg.split(' ').reverse().map(m => m.endsWith('2') ? m : m.endsWith("'") ? m.slice(0,-1) : m + "'").join(' ');
}

export function optionsFor(pair: string, cards: Map<string, CommCard>): Option[] {
  // Retain the starting recommendation, then show named lists before other alternatives.
  const [first, ...rest] = catalog[pair];
  const rank = (o: Option) => o[2].includes('J Perm') ? 0 : o[2].includes('Jack Cai') ? 1 : 2;
  const options = [first, ...rest.sort((a, b) => rank(a) - rank(b))];
  const other = reverse(pair);
  // Teach the exact inverse first, retaining every sourced alternative.
  const match = selected(other, cards)
    ?? (inverseDirections.has(pair) ? catalog[other][0] : undefined);
  if (!match) return options;
  const alg = inverse(match[0]);
  const existing = options.find(o => o[0] === alg);
  return [existing ?? [alg, match[1], 'Inverse'], ...options.filter(o => o !== existing)];
}

export function selected(pair: string, cards: Map<string, CommCard>) {
  const preferred = cards.get(pair)?.preferred;
  if (!preferred) return;
  const direct = catalog[pair].find(o => o[0] === preferred);
  if (direct) return direct;
  // A previously chosen inverse remains available after changing the other side.
  const opposite = catalog[reverse(pair)].find(o => inverse(o[0]) === preferred);
  if (opposite) return [preferred, opposite[1], 'Inverse'] as Option;
}

const emptyDeck = new Map<string, CommCard>();
const starters = new Map(plan.map(pair => [pair, optionsFor(pair, emptyDeck)[0]]));
const names = ['UBR · Orozco', 'Eight-movers', 'First setups', 'Familiar setups', 'Other setups', 'Advanced'];
const guide = 'BDAEKQPFUWGHLORSTXINV';
function priority(pair: string) {
  return Math.min(guide.indexOf(pair[0]), guide.indexOf(pair[1]));
}

type Hint = { setup: string; target: string };
// Peel one move at a time until the remaining algorithm exactly matches
// another entry. PI = D into TI is a closer match than D R U into PA.
function breakdown(alg: string, byAlgorithm: Map<string, string>) {
  if (!alg.includes(':')) return;
  const setup = alg.slice(1, alg.indexOf(':')).split(' ');
  const core = alg.slice(alg.indexOf(':') + 2, -1);
  for (let i = 1; i <= setup.length; i++) {
    const tail = setup.slice(i).join(' ');
    const target = byAlgorithm.get(tail ? `[${tail}: ${core}]` : core);
    if (target) return { setup: setup.slice(0, i).join(' '), target };
  }
}

function placement(pair: string, [alg, moves]: Option, hint?: Hint) {
  if (pair.includes('B')) return 0;
  if (moves === 8) return 1;
  if (!alg.includes('[')) return moves <= 10 ? 2 : moves <= 14 ? 4 : 5;
  if (!alg.includes(':')) return 5;
  const turns = alg.slice(1, alg.indexOf(':')).split(' ').length;
  const arms = alg.slice(alg.lastIndexOf('[') + 1, -2).split(', ');
  if (turns > 3 || arms.some(arm => arm.split(' ').length >= 5) || arms.every(arm => arm.includes(' '))) return 5;
  if (turns === 1) return 2;
  return hint ? 3 : 4;
}

export function personalPlan(cards: Map<string, CommCard>) {
  const effective = new Map(starters);
  for (const [pair, card] of cards) {
    if (!card.preferred || !starters.has(pair)) continue;
    const choice = selected(pair, cards);
    if (!choice) continue;
    effective.set(pair, choice);
    const other = reverse(pair);
    if (!selected(other, cards)) effective.set(other, optionsFor(other, cards)[0]);
  }
  const byAlgorithm = new Map([...effective].map(([pair, [alg]]) => [alg, pair]));
  const hints = new Map<string, Hint>();
  const stages = names.map(name => ({ name, pairs: [] as string[] }));
  const stageOf = new Map<string, Milestone>();
  // Suffixes are strictly shorter. Visit them first so a lesson never
  // introduces a dependency after its variations.
  function place(pair: string): Milestone {
    const known = stageOf.get(pair);
    if (known) return known;
    const choice = effective.get(pair)!;
    const hint = breakdown(choice[0], byAlgorithm);
    let index = placement(pair, choice, hint);
    if (hint) {
      hints.set(pair, hint);
      if (index === 3 && stages.indexOf(place(hint.target)) > index) index = 4;
    }
    const stage = stages[index];
    stageOf.set(pair, stage);
    stage.pairs.push(pair);
    return stage;
  }
  // Work through guide targets, grouping shared three-turn setups (DW, AW, HW).
  const ordered = [...forwards].sort((a, b) => priority(a) - priority(b));
  for (const direction of [ordered, ordered.map(reverse)]) {
    const groups = new Map<string, string[]>();
    for (const pair of direction) {
      const setup = effective.get(pair)![0].match(/^\[([^:]+ [^:]+ [^:]+):/)?.[1];
      const key = setup ?? pair;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(pair);
    }
    for (const group of groups.values()) group.forEach(place);
  }
  return { milestones: stages, stageOf, hints };
}

export function progress(stage: Milestone, cards: Map<string, CommCard>) {
  return stage.pairs.filter(pair => cards.get(pair)?.level).length;
}

// Only a deliberate move of this direction invalidates its previous rating.
// Other directions can move as a consequence, but keep their own schedules.
export function preferenceChange(pair: string, preferred: string, cards: Map<string, CommCard>): Partial<CommCard> {
  const card = cards.get(pair);
  if (card && (card.due || card.level) && card.preferred !== preferred) {
    const next = new Map(cards).set(pair, { ...card, preferred });
    if (personalPlan(cards).stageOf.get(pair)!.name !== personalPlan(next).stageOf.get(pair)!.name) {
      return { preferred, level: 0, due: 0 };
    }
  }
  return { preferred };
}

export function currentMilestone(stages: Milestone[], cards: Map<string, CommCard>) {
  return stages.find(stage => stage.pairs.some(pair => !cards.get(pair)?.level));
}

export type Attempt = { pair: string; levelBefore: number; good: boolean; at: number };

// Replace the original grade and replay any later attempts at this pair.
// Keep their timestamps so browsing history never postpones a review.
export function correctGrade(history: Attempt[], index: number, good: boolean) {
  const original = history[index];
  const updated = history.slice();
  updated[index] = { ...original, good };
  let result = review(original.levelBefore, good, original.at);
  for (let i = index + 1; i < history.length; i++) {
    const later = history[i];
    if (later.pair !== original.pair) continue;
    updated[i] = { ...later, levelBefore: result.level };
    result = review(result.level, later.good, later.at);
  }
  return { updated, result };
}

export function nextComm(stages: Milestone[], cards: Map<string, CommCard>, previous = '', now = Date.now()) {
  // A deferred card may have moved to another selected milestone. Give
  // the user another case before returning to it, even if it's now first.
  const stage = previous && !cards.get(previous)?.due
    ? stages.find(m => m.pairs.some(key => key !== previous && !cards.get(key)?.level))
    : currentMilestone(stages, cards);
  const seen = stages.flatMap(m => m.pairs)
    .filter(pair => pair !== previous && cards.get(pair)?.due)
    .sort((a,b) => cards.get(a)!.due - cards.get(b)!.due);

  // Earlier reviews can interrupt new material. Retry misses before moving
  // on, using a familiar card as a spacer if the last case was missed.
  const due = seen.find(pair => cards.get(pair)!.due <= now);
  if (due) return due;
  const fresh = stage?.pairs.find(pair => pair !== previous && !cards.get(pair)?.due);
  if (fresh) return fresh;
  const retry = stage?.pairs.find(pair => pair !== previous && !cards.get(pair)?.level);
  return retry ?? seen[0] ?? stages.find(m => m.pairs.length)?.pairs[0] ?? '';
}
