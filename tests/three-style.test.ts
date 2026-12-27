import { test } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { cube3x3x3 } from 'cubing/puzzles';
import { catalog, correctGrade, currentMilestone, inverse, label, nextComm, optionsFor, plan,
  lessonsFor, personalPlan, preferenceChange, progress, reverse, selected, selectedStages } from '../src/lib/three-style.ts';
import { emptyComm, validCommChange } from '../src/lib/comm-card.ts';
import { review } from '../src/lib/review.ts';
import { cornerGrid } from '../src/lib/letter-pairs.ts';
import { availablePages, searchPages } from '../src/lib/navigation.ts';
import { defaults, normalizeSettings } from '../src/lib/settings.ts';
import { speffzScheme } from '../src/lib/letter-scheme.ts';
import { byKind, change, claim, db, write } from '../src/lib/storage.ts';

const { milestones, stageOf, hints } = personalPlan(new Map());

test('experimental trainer requires an explicit opt in, including older saved settings', () => {
  assert.equal(defaults.threeStyle, false);
  assert.equal(availablePages(false).some(p => p.id === 'three-style'), false);
  assert.deepEqual(searchPages('commutators'), []);
  assert.equal(searchPages('commutators', availablePages(true))[0].id, 'three-style');
  assert.equal(normalizeSettings({ ...defaults, threeStyle:undefined }).threeStyle, false);
  assert.equal(normalizeSettings({ ...defaults, threeStyle:true }).threeStyle, true);
});

test('milestones cover every UFR direction and isolate the Orozco sticker', () => {
  assert.equal(plan.length, 378);
  assert.deepEqual(new Set(plan), cornerGrid(defaults, true).pairs);
  assert.deepEqual(new Set(Object.keys(catalog)), new Set(plan));
  assert.deepEqual(milestones.map(m => m.pairs.length), [36,30,62,148,64,38]);
  assert.deepEqual(milestones[1].pairs.slice(0,6), ['DG','DP','DS','AG','AP','AS']);
  for (const pair of plan) {
    assert.equal(stageOf.get(pair), stageOf.get(reverse(pair)));
    assert.equal(stageOf.get(pair) === milestones[0], pair.includes('B'));
    const [alg,moves] = optionsFor(pair, new Map())[0];
    assert.equal(inverse(alg), optionsFor(reverse(pair), new Map())[0][0]);
    if (!pair.includes('B')) assert.equal(moves === 8, stageOf.get(pair) === milestones[1]);
  }
});

test('each milestone divides into small drills that include inverse directions', () => {
  const lessons = lessonsFor(milestones);
  assert.deepEqual(lessons.map(m => m.drills.length), [5,5,9,22,9,5]);
  for (const m of lessons) {
    assert.deepEqual(m.drills.flatMap(d => d.pairs).sort(), [...m.pairs].sort());
    assert.deepEqual(selectedStages(lessons, [m.name]), [{ name:m.name, pairs:m.pairs }]);
    for (const drill of m.drills) {
      assert.ok(drill.pairs.length >= 4 && drill.pairs.length <= 10);
      assert.ok(drill.pairs.every(key => drill.pairs.includes(reverse(key))));
    }
  }
});

test('a six-card drill loops locally and can be combined with another drill or a whole milestone', () => {
  const lessons = lessonsFor(milestones);
  const w = lessons[3].drills.find(d => d.pairs.includes('DW'))!;
  const focus = selectedStages(lessons, [w.name]);
  assert.deepEqual(focus[0].pairs, ['DW','AW','HW','WD','WA','WH']);
  const cards = new Map([['DG', { ...emptyComm, due:1 }]]);
  let previous = '';
  for (const key of focus[0].pairs) {
    assert.equal(nextComm(focus, cards, previous, 50), key);
    cards.set(key, { ...emptyComm, level:1, due:100 + cards.size });
    previous = key;
  }
  assert.equal(progress(focus[0], cards), 6);
  const next = nextComm(focus, cards, previous, 50);
  assert.ok(focus[0].pairs.includes(next) && next !== previous);
  const mixed = selectedStages(lessons, [lessons[2].name, w.name, lessons[3].drills[0].name]);
  assert.deepEqual(mixed.map(m => m.pairs.length), [62,14]);
});

test('changing a choice moves just the affected directions between drills', () => {
  const lessons = lessonsFor(milestones);
  const chosen = lessons[1].drills[1].name;
  const cards = new Map([['AS', { ...emptyComm, preferred:catalog.AS[1][0] }],
    ['SA', { ...emptyComm, preferred:catalog.SA[0][0] }]]);
  const changed = lessonsFor(personalPlan(cards).milestones);
  const remaining = selectedStages(changed, [chosen])[0].pairs;
  assert.ok(!remaining.includes('AS') && remaining.includes('SA'));
  assert.deepEqual(changed.flatMap(m => m.drills.flatMap(d => d.pairs)).sort(), [...plan].sort());
  assert.deepEqual(changed[1].drills[0], lessons[1].drills[0]);
  assert.ok(selectedStages(changed, [changed[4].name])[0].pairs.includes('AS'));
});

test('the shortest prefix leads into an earlier case and updates with personal choices', () => {
  assert.deepEqual(hints.get('PI'), { setup:'D', target:'TI' });
  assert.deepEqual(hints.get('DW'), { setup:"R D' R'", target:'DG' });
  const familiar = milestones[3].pairs;
  assert.deepEqual(familiar.slice(familiar.indexOf('DW'), familiar.indexOf('DW')+3), ['DW','AW','HW']);
  const order = milestones.flatMap(m => m.pairs);
  for (const key of familiar) assert.ok(order.indexOf(hints.get(key)!.target) < order.indexOf(key));
  const changed = personalPlan(new Map([['TI', { ...emptyComm, preferred:catalog.TI[0][0] }]]));
  assert.deepEqual(changed.hints.get('PI'), { setup:'D R U', target:'PA' });
});

test('a new preference moves an ungraded pair and its unchosen inverse without scheduling them', () => {
  const cards = new Map([['AS', { ...emptyComm, preferred: catalog.AS[1][0] }]]);
  const course = personalPlan(cards);
  assert.equal(course.stageOf.get('AS'), course.milestones[4]);
  assert.equal(course.stageOf.get('SA'), course.milestones[4]);
  assert.equal(progress(course.milestones[4], cards), 0);
  assert.equal(cards.get('AS')?.due, 0);
  cards.set('SA', { ...emptyComm, preferred:catalog.SA[0][0] });
  assert.equal(personalPlan(cards).stageOf.get('SA')?.name, 'Eight-movers');
  cards.set('AS', { ...emptyComm, preferred:catalog.AS[0][0] });
  assert.deepEqual(personalPlan(cards).milestones, milestones);
});

test('moving a rated direction clears only its own grade and schedule, including a prior Again', () => {
  const other = { ...emptyComm, level:4, due:4000 };
  for (const level of [0, 3]) {
    const cards = new Map([
      ['AS', { preferred:catalog.AS[0][0], level, due:1234 }],
      ['SA', other]
    ]);
    const preferred = catalog.AS[1][0];
    const patch = preferenceChange('AS', preferred, cards);
    assert.deepEqual(patch, { preferred, level:0, due:0 });
    assert.ok(validCommChange('AS', 'edit', patch));
    cards.set('AS', { ...cards.get('AS')!, ...patch });
    const next = personalPlan(cards);
    assert.equal(next.stageOf.get('AS'), next.stageOf.get('SA'));
    assert.equal(progress(next.stageOf.get('AS')!, cards), 1);
    assert.deepEqual(cards.get('SA'), { ...emptyComm, level:4, due:4000 });
    cards.set('AS', { preferred, level:2, due:5678 });
    const sameStage = catalog.AS.find(([m]) => m.startsWith("[D' U':"))![0];
    assert.deepEqual(preferenceChange('AS', sameStage, cards), { preferred:sameStage });
  }
});

test('named source labels are merged without losing alternative BLDDB options', () => {
  for (const pair of plan) {
    const options = optionsFor(pair, new Map());
    assert.equal(new Set(options.map(o => o[0])).size, options.length);
    assert.ok(options.some(o => o[2].includes('BLDDB')));
    assert.ok(options.some(o => o[2].includes('Jack Cai')));
  }
  assert.equal(catalog.DW[0][2], 'BLDDB · J Perm · Jack Cai');
  assert.equal(optionsFor('IP',new Map())[1][2], 'BLDDB · Jack Cai');
});

test('placement follows the chosen algorithm in both directions across the entire catalogue', () => {
  // Exercise every choice in batches, including raw executions and long inserts.
  for (let i = 0; i < Math.max(...Object.values(catalog).map(options => options.length)); i++) {
    const cards = new Map(plan.filter(p => catalog[p][i]).map(p =>
      [p, { ...emptyComm, preferred:catalog[p][i][0] }]));
    const { milestones: stages } = personalPlan(cards);
    assert.deepEqual(stages.flatMap(m => m.pairs).sort(), [...plan].sort());
    for (const key of stages[1].pairs) {
      assert.equal((selected(key, cards) ?? optionsFor(key, cards)[0])[1], 8, key);
    }
  }
  const cards = new Map([['DK', { ...emptyComm, preferred:catalog.DK[1][0] }]]);
  assert.ok(personalPlan(cards).milestones[1].pairs.includes('DK'));
  assert.equal(nextComm([{name:'Only one', pairs:['DK']}], cards, 'DK'), 'DK');
});

test('practice stays in the selected milestone after it is complete', () => {
  const cards = new Map();
  let previous = '';
  const focus = [milestones[1]];
  for (const pair of focus[0].pairs) {
    assert.equal(nextComm(focus, cards, previous, 0), pair);
    cards.set(pair, { ...emptyComm, due: 100 + cards.size, level: 1 });
    previous = pair;
  }
  assert.equal(currentMilestone(focus, cards), undefined);
  const next = nextComm(focus, cards, previous, 0);
  assert.ok(focus[0].pairs.includes(next) && next !== previous);
});

test('later skips the moved card even if its destination is also selected', () => {
  const stages = [{ name:'First', pairs:['AS'] }, { name:'Second', pairs:['DK'] }];
  const cards = new Map([['AS', { ...emptyComm, preferred:catalog.AS[0][0] }]]);
  assert.equal(nextComm(stages, cards, 'AS'), 'DK');
  assert.equal(nextComm(stages, cards, 'DK'), 'AS');
});

test('retry misses before moving on, mix due reviews in, and respect optional milestone focus', () => {
  const [first,second] = milestones;
  const cards = new Map(first.pairs.map(p => [p, { ...emptyComm, level:1, due:500 }]));
  const last = first.pairs.at(-1)!;
  cards.set(last, { ...emptyComm, due:100 });
  assert.equal(progress(first, cards), first.pairs.length - 1);
  const spacer = nextComm(milestones, cards, last, 0);
  assert.ok(first.pairs.includes(spacer) && spacer !== last);
  assert.notEqual(nextComm(milestones, cards, spacer, 0), last);
  assert.equal(nextComm(milestones, cards, spacer, 100), last);
  cards.set(last, { ...emptyComm, level:1, due:100 });
  assert.equal(nextComm(milestones, cards, last, 0), second.pairs[0]);
  assert.equal(nextComm(milestones, cards, second.pairs[0], 101), last);
  assert.equal(nextComm([second, milestones[3]], cards, '', 101), second.pairs[0]);
});

test('correcting a rating replays early credit and preserves the original retry delay', () => {
  const first = { pair:'BG', good:false, at:100, before:{ level:3, due:90 }, retry:57000 };
  const other = { ...first, pair:'AG', good:true, at:200 };
  const repeat = { ...first, good:true, at:60000, before:review(first.before, false, first.at, first.retry) };
  const promoted = review(first.before, true, first.at);
  const { updated, result } = correctGrade([first, other, repeat], 0, true);
  assert.equal(promoted.level, 4);
  assert.deepEqual(result, promoted); // The repeat is now too early for credit.
  assert.deepEqual(updated, [{ ...first, good:true }, other, { ...repeat, before:promoted }]);
  assert.deepEqual(correctGrade(updated, 0, false).updated, [first, other, repeat]);
  assert.deepEqual(correctGrade(updated, 2, false).result, { level:0, due:repeat.at + repeat.retry });
});

test('every offered algorithm cycles exactly C → first → second with no side effects, including inverses', async () => {
  const cube = await cube3x3x3.kpuzzle();
  // cubing.js corner order, indexed starting on the U/D sticker.
  const order = ['CMJ','BQN','AER','DIF','VKP','UGL','XSH','WOT'];
  for (const pair of plan) {
    assert.ok(catalog[pair].length);
    for (const [alg, moves] of catalog[pair]) {
      assert.ok(validCommChange(pair, 'create', { ...emptyComm, preferred: alg }));
      assert.ok(moves >= 8);
      const transform = cube.algToTransformation(alg);
      assert.ok(transform.applyTransformation(cube.algToTransformation(inverse(alg))).isIdentityTransformation(), alg);
      const { CORNERS, EDGES, CENTERS } = transform.transformationData;
      for (const orbit of [EDGES, CENTERS]) {
        assert.ok(orbit.permutation.every((p,i) => p === i && !orbit.orientationDelta[i]), alg);
      }
      assert.equal(CORNERS.permutation.filter((p,i) => p !== i || CORNERS.orientationDelta[i]).length, 3, alg);
      const cycle = 'C' + pair + 'C';
      for (let i = 0; i < 3; i++) {
        const start = order.findIndex(piece => piece.includes(cycle[i]));
        const end = CORNERS.permutation.indexOf(start);
        const orientation = (order[start].indexOf(cycle[i]) + CORNERS.orientationDelta[end]) % 3;
        assert.equal(order[end][orientation], cycle[i+1], pair + ' ' + alg);
      }
    }
  }
});

test('preferences affect suggestions independently of grades and custom letters', () => {
  const cards = new Map([['AS', { ...emptyComm, preferred: catalog.AS[1][0] }]]);
  const options = optionsFor('SA', cards);
  assert.equal(options[0][0], inverse(catalog.AS[1][0]));
  assert.equal(selected('SA', cards), undefined);
  assert.equal(selected('AS', cards)?.[1], 11);
  assert.equal(progress(milestones[0], cards), 0);
  const customScheme = speffzScheme();
  customScheme.corners[0] = 'Z';
  const settings = { ...defaults, letterScheme:'custom' as const, customScheme };
  assert.equal(label('AS', settings), 'ZS');
});

test('comm choices and review updates survive guest adoption separately from word pairs', async () => {
  Object.assign(globalThis, { window: new EventTarget() });
  const card = { ...emptyComm, preferred: catalog.AS[0][0] };
  assert.ok(validCommChange('AS','create',card));
  assert.ok(validCommChange('AS','edit',{ due: 50, level:1 }));
  assert.ok(!validCommChange('AX','edit',{ due: 0 }));
  assert.ok(!validCommChange('AS','edit',{ preferred:'<b>' }));
  assert.ok(!validCommChange('AS','edit',{ preferred:card.preferred, word:'x' }));
  assert.ok(!validCommChange('AE','create',card));
  assert.ok(!validCommChange('MC','create',card));
  await write('guest', change('comm','AS','create',card),change('comm','AS','edit',{ due:50, level:1 }));
  await claim('owner');
  assert.deepEqual((await byKind('owner','comm').first())?.body, { ...card, due:50, level:1 });
  assert.equal(await byKind('owner','pair').count(),0);
  db.close();
});
