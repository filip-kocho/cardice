// node --test test/engine.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const E = require('../js/engine.js'), Bot = require('../js/bot.js');
const { CARDS, byId } = E.DATA;
const find = (n) => CARDS.find((c) => c.name.startsWith(n));
let nid = 1000;
const dice = (s) => (s ? s.split(' ').map((x) => ({ id: nid++, c: x[0], v: +x[1] })) : []);
// 'Sir Aldric: R3 R4 / R2 R5 / R6' = exhaustion column / first action / second action
function unit(s) {
  const [name, rest = ''] = s.split(': '), c = find(name), part = rest.split('/');
  const line = (x) => { const d = dice((x || '').trim()); while (d.length < 6) d.push(null); return d; };
  return { id: c.id, summon: dice((part[0] || '').trim()), tracks: c.tracks.map((_, i) => line(part[i + 1])), attacks: 0 };
}
// a game with a hand-made position; player 0 to move
function rig(o = {}) {
  const st = E.newGame({ seed: 1, first: 0 });
  st.bonuses = [];
  const [p, q] = st.players;
  [p, q].forEach((x) => { x.strength = 10; x.glory = 10; x.marks = [19, 9]; }); // a position from the middle of a game; the dice on the Strength track are taken
  E.apply(st, { type: 'nextPhase' }); q.dice = q.free.splice(0); // both have rolled
  if (o.dice !== undefined) p.dice = dice(o.dice);
  if (o.rivalDice !== undefined) q.dice = dice(o.rivalDice);
  if (o.hand) p.hand = o.hand.map((n) => find(n).id);
  p.units = (o.units || []).map(unit); q.units = (o.rival || []).map(unit);
  if (o.market) st.market = o.market.map((n) => find(n).id);
  return { st, p, q, ids: p.dice.map((d) => d.id) };
}
// rules tests jump straight to the phase an action belongs to
const PHASE = { recruit: 1, reserve: 1, summon: 2, activate: 3, attack: 4 };
// end the turn, and prepare the next player's
const end = (st) => { assert.ok(E.apply(st, { type: 'endTurn' }).ok); if (st.status === 'playing' && !st.phase) E.apply(st, { type: 'nextPhase' }); };
const onTop = (st, i) => { st.players[i].at = st.moved = (st.moved || 0) + 1; }; // the disc of player i lies on top of the stack
const jump = (st, a) => { if (a.type in PHASE) st.phase = PHASE[a.type]; return a; };
const chk = (st, a) => E.check(st, jump(st, a));
const act = (st, type, id, o = {}) => E.apply(st, jump(st, { type, id, ...o }));
const all = (p) => E.COLORS.reduce((n, c) => n + E.owned(p, c), 0);

test('card data: 48 per Age, unique ids, right shape, borders, lightning, art', () => {
  for (const a of [1, 2, 3]) assert.equal(CARDS.filter((c) => c.age === a).length, 48);
  assert.equal(new Set(CARDS.map((c) => c.id)).size, 144);
  for (const c of CARDS) {
    assert.equal(c.summon.length + c.summonPenalty.length, 6, c.name);
    c.tracks.forEach((t) => { assert.equal(t.slots.length, 6, c.name); t.slots.forEach((s) => assert.ok('wkgt'.includes(s.b), c.name)); });
    assert.equal(c.tracks.some((t) => t.thunder), c.faction === 'mage', 'only Mages react');
    if (c.art) assert.ok(fs.existsSync(path.join(__dirname, '../assets/art', c.art + '.webp')), c.art);
    assert.ok(fs.existsSync(path.join(__dirname, '../assets/scenes', c.faction + '-' + c.age + '.webp')), 'scene of ' + c.faction + ' ' + c.age);
  }
});

test('setup: 30 Strength and 0 Glory', () => {
  E.newGame({ seed: 1, first: 0 }).players.forEach((p) => assert.deepEqual([p.strength, p.glory, p.gloryFrom.Start], [30, 0, 0]));
});

test('setup: nine dice, and no free dice on later turns', () => {
  const { st, p, q } = rig();
  assert.equal(p.dice.length, 9); assert.equal(p.strength, 10); assert.equal(st.market.length, 5);
  end(st);
  assert.equal(st.market.length, 6, 'second player sees one extra card');
  for (let i = 0; i < 4; i++) end(st);
  assert.equal(all(p), 9); assert.equal(all(q), 9);
});

test('steps: Recruit, Summon, Actions, Attack, End Turn, in that order and never back', () => {
  const { st, p, ids } = rig({ dice: 'R1 R3 R4 R5 B1', market: ['Dame Evelyne'], hand: ['Sir Aldric'], units: ['Sir Baldwin: R1 R1 / R2'] });
  const recruit = { type: 'recruit', id: st.market[0], dice: [ids[0]] }, summon = { type: 'summon', id: p.hand[0], dice: ids.slice(1, 3) };
  const place = { type: 'activate', id: p.units[0].id, track: 1, dice: [ids[3]] }, attack = { type: 'attack', id: p.units[0].id, target: 'player' };
  const order = [recruit, summon, place, attack], legal = () => order.map((a) => E.check(st, a).ok);
  assert.deepEqual(legal(), [true, false, false, false]);
  assert.match(E.check(st, summon).error, /Summon step/);
  E.apply(st, { type: 'nextPhase' }); assert.deepEqual(legal(), [false, true, false, false]);
  E.apply(st, { type: 'nextPhase' }); assert.deepEqual(legal(), [false, false, true, false]);
  E.apply(st, { type: 'nextPhase' }); assert.deepEqual(legal(), [false, false, false, true]);
  E.apply(st, { type: 'nextPhase' }); assert.deepEqual(legal(), [false, false, false, false]); assert.equal(st.phase, 5);
  assert.equal(E.nextPhase(st), null); assert.ok(!E.check(st, { type: 'nextPhase' }).ok);
});

test('steps with nothing to do are skipped', () => {
  assert.equal(E.nextPhase(rig().st), null, 'no hand and no cards in play');
  assert.equal(E.nextPhase(rig({ units: ['Sir Aldric: R1 / R2'], dice: 'B1' }).st), 4, 'no red dice: straight to Attack');
});

test('spell dice belong to Actions: they give benefits and attack at once', () => {
  const g = rig({ dice: 'B3 B4', units: ['Aldwin: B1'], rival: ['Sir Aldric: R1'], rivalDice: '' }), cast = { type: 'activate', id: g.p.units[0].id, track: 0, dice: g.ids };
  g.st.phase = 4; assert.match(E.check(g.st, cast).error, /Actions step/); assert.equal(E.nextPhase({ ...g.st, phase: 3 }), 5, 'no warrior: the Attack step is skipped');
  g.st.phase = 3; assert.ok(E.apply(g.st, cast).ok); assert.equal(g.q.strength, 7, 'no Mage: one yellow hand, three Strength');
  assert.deepEqual(g.st.reports.map((r) => [r.how, r.target]), [['spell', 'player']]);
});

test('recruit: any values, extra dice earn Glory, every die goes to the reserve', () => {
  const { st, p, ids } = rig({ dice: 'R1 B1 Y1 B2 B3', market: ['Sir Aldric'] }), id = st.market[0];
  assert.ok(!chk(st, { type: 'recruit', id, dice: [ids[1]] }).ok, 'needs red');
  assert.ok(act(st, 'recruit', id, { dice: ids.slice(0, 3) }).ok);
  assert.equal(p.glory, 10 + 1 + 2); assert.equal(all(p), 2); assert.deepEqual(p.hand, [id]);
});

test('one market card recruited and one reserved per turn; reserved cards do not count', () => {
  const { st, p, ids } = rig({ dice: 'R1 R2 B1 B2 R3 B4', market: ['Sir Aldric', 'Dame Evelyne', 'Aldwin', 'Selene'] }), [a, b, c, d] = st.market;
  assert.ok(act(st, 'recruit', a, { dice: [ids[0]] }).ok);
  assert.match(chk(st, { type: 'recruit', id: b, dice: [ids[1]] }).error, /recruit only one market card/);
  assert.ok(act(st, 'reserve', c, { dice: [ids[2]] }).ok);
  assert.match(chk(st, { type: 'reserve', id: d, dice: [ids[3]] }).error, /reserve only one market card/);
  assert.ok(act(st, 'recruit', c, { dice: [ids[3]] }).ok, 'a reserved card, even from this turn'); p.reserved.push(d); st.market = [b];
  assert.ok(act(st, 'recruit', d, { dice: [ids[5]] }).ok, 'and another one'); assert.equal(p.hand.length, 3);
  end(st); st.players[1].dice = dice('R1'); st.market = [b];
  assert.ok(act(st, 'recruit', b, { dice: [st.players[1].dice[0].id] }).ok, 'the rival has a turn of their own');
});

test('turn order: the least Glory goes first; in a stack the top disc goes first', () => {
  const { st, p, q } = { ...rig({ dice: '', rivalDice: '' }) }; p.glory = 5; q.glory = 20;
  end(st); assert.equal(st.current, 1); end(st); assert.equal(st.round, 2); assert.equal(st.first, 0, 'the player behind stays first');
  p.glory = 30; end(st); end(st); assert.equal(st.first, 1, 'now the rival is behind'); assert.equal(st.current, 1);
  p.glory = q.glory; p.at = 100; q.at = 99; end(st); end(st); assert.equal(st.first, 0, 'equal: player 1 is on top');
  end(st); end(st); assert.equal(st.first, 0, 'and stays on top'); q.at = 101; end(st); end(st); assert.equal(st.first, 1);
  st.round = 8; p.glory = 90; end(st); end(st); assert.equal(st.age, 2); assert.equal(st.first, 1, 'also when an Age begins');
});

test('the dice on the Strength track: once each, when Strength drops to 19 and to 9', () => {
  const { st, p, q } = { ...rig({ dice: '', rivalDice: '' }) }; p.marks = []; p.hand = []; st.phase = 1; p.strength = 21; p.free = [];
  assert.ok(act(st, 'trade', undefined, { kind: 'die', color: 'R' }).ok); assert.equal(st.pending.length, 0, '20: nothing yet');
  assert.ok(act(st, 'trade', undefined, { kind: 'die', color: 'R' }).ok); assert.deepEqual([st.pending[0].t, st.pending[0].p, st.pending[0].mark], ['gain', 0, 19]);
  assert.ok(!chk(st, { type: 'choose', skip: true }).ok); assert.ok(E.apply(st, { type: 'choose', color: 'B' }).ok);
  assert.equal(p.free.map((d) => d.c).join(''), 'RRB');
  p.strength = 20; assert.ok(act(st, 'trade', undefined, { kind: 'die', color: 'Y' }).ok); assert.equal(st.pending.length, 0, 'only the first time');
  delete q.marks; q.strength = 22; // also a game saved before this rule, and both dice at once from one heavy blow
  assert.deepEqual(E.marksPassed(q, 22, 5), [19, 9]); assert.deepEqual(E.marksPassed(q, 22, 0), [], 'nothing for a player who has lost');
});

test('a round: five cards, one more for the second player, the rest discarded, and the order changes', () => {
  const { st, p } = rig(), five = st.market.slice(), c = five[0];
  assert.equal(five.length, 5); assert.equal(st.current, 0); assert.equal(st.deck.length, 43);
  st.market = five.filter((x) => x !== c); p.hand.push(c);
  end(st);
  assert.equal(st.current, 1); assert.equal(st.market.length, 5, 'four left and one new'); assert.equal(st.deck.length, 42);
  const seen = [...five, ...st.market]; onTop(st, 1);
  end(st);
  assert.equal(st.round, 2); assert.equal(st.current, 1, 'the second player now goes first');
  assert.equal(st.market.length, 5); assert.ok(st.market.every((x) => !seen.includes(x))); assert.equal(st.deck.length, 37);
});

test('any number of summons in one turn', () => {
  const { st, p, ids } = rig({ dice: 'R1 R2 R3 R4 R4 R4', hand: ['Sir Aldric', 'Dame Evelyne'] }), [a, b] = p.hand;
  assert.ok(act(st, 'summon', a, { dice: ids.slice(2, 4) }).ok); assert.ok(act(st, 'summon', b, { dice: ids.slice(4, 6) }).ok);
  assert.equal(p.units.length, 2); assert.equal(p.strength, 10 + 1 + 1, 'each bonus once, whatever is in play');
});

test('reserve: pay a die and Glory, get the benefit at once; only its owner recruits it later', () => {
  const { st, p, ids } = rig({ dice: 'B1 B2', market: ['Aldwin'] }), id = st.market[0];
  assert.ok(act(st, 'reserve', id, { dice: [ids[0]] }).ok);
  assert.equal(p.glory, 7); assert.equal(p.strength, 11, 'Mage: +1 Strength'); assert.equal(all(p), 1); assert.deepEqual(p.reserved, [id]);
  end(st);
  st.players[1].dice = dice('B3');
  assert.ok(!chk(st, { type: 'recruit', id, dice: [st.players[1].dice[0].id] }).ok, 'not for the rival');
  end(st); st.current = 0; st.phase = 1;
  assert.ok(act(st, 'recruit', id, { dice: [ids[1]] }).ok);
  assert.equal(p.strength, 11, 'the benefit comes only once'); assert.deepEqual(p.reserved, []); assert.deepEqual(p.hand, [id]);
});

test('reserving a Worker sets a die to any value, a Knight gains Time', () => {
  const g = rig({ dice: 'R1 R2 B1', units: ['Aldwin: B3'] }), w = find('Borin').id, k = find('Sir Aldric').id;
  g.st.market = [w, k];
  act(g.st, 'reserve', w, { dice: [g.ids[2]] });
  assert.equal(g.st.pending[0].t, 'set'); E.apply(g.st, { type: 'choose', die: g.ids[1], value: 6 }); assert.equal(g.p.dice[1].v, 6);
  g.st.kept = 0; // as if on a later turn
  act(g.st, 'reserve', k, { dice: [g.ids[0]] });
  assert.equal(g.st.pending[0].t, 'time'); E.apply(g.st, { type: 'choose', id: g.p.units[0].id });
  assert.deepEqual(g.p.units[0].summon.map((d) => d.c), ['B', 'B'], 'a Mage’s second summon space is blue'); assert.equal(g.p.dice.length, 1);
});

test('summon: colours first, the sum, Strength for extra dice, dice stay on the card', () => {
  const { st, p, ids } = rig({ dice: 'R1 R2 B1 B3', hand: ['Sir Aldric'] }), id = p.hand[0];
  assert.match(chk(st, { type: 'summon', id, dice: ids.slice(0, 2) }).error, /3 of 7/);
  assert.ok(act(st, 'summon', id, { dice: ids }).ok);
  assert.equal(p.strength, 10 - 1 - 2 + 1); assert.equal(p.dice.length, 0);
  assert.deepEqual(p.units[0].summon.map((d) => d.id), ids);
});

test('required numbers are exact: more is as wrong as less', () => {
  let g = rig({ dice: 'R4 R4 R3 R2', hand: ['Sir Aldric'] }); const sum = (...i) => chk(g.st, { type: 'summon', id: g.p.hand[0], dice: i.map((x) => g.ids[x]) });
  assert.match(sum(0, 1).error, /8 of 7/); assert.ok(sum(0, 2).ok); assert.match(sum(2, 3).error, /5 of 7/);
  g.st.bonuses = [{ id: 'masonry' }]; assert.ok(sum(0, 3).ok, '6, and the Edict adds 1'); assert.equal(sum(0, 3).plan.added, 1); assert.match(E.addedText(sum(0, 3).plan), / = 6, \+1 from the Edict of Masonry = 7$/); assert.equal(sum(0, 2).plan.added, 0); assert.ok(sum(0, 2).ok, 'the Edict need not be used'); assert.ok(!sum(0, 1).ok);
  g = rig({ dice: 'B3 B4 B4 B2 B1 B3', units: ['Aldwin: B1'] }); const cast = (...i) => chk(g.st, { type: 'activate', id: g.p.units[0].id, track: 0, dice: i.map((x) => g.ids[x]) });
  assert.match(cast(1, 2).error, /exactly 7/); assert.ok(cast(0, 1).ok); assert.match(cast(3, 4).error, /exactly 7/); assert.ok(cast(0, 1, 2, 3).ok); assert.ok(!cast(0, 1, 2, 5).ok);
  // quick actions too
  g = rig({ dice: 'B3 B3 B2', units: ['Aldwin: B1 B1'] }); g.st.pending = [{ t: 'react', p: 0 }]; const bolt = (...i) => E.check(g.st, { type: 'choose', id: g.p.units[0].id, dice: i.map((x) => g.ids[x]) });
  assert.match(bolt(0, 1).error, /exactly 5/); assert.ok(bolt(1, 2).ok);
  g.p.dice = dice('B3 B3'); assert.equal(E.reactions(g.st, g.p).length, 0, 'not offered without the exact number');
});

test('every printed number can be made', () => {
  CARDS.forEach((c) => c.tracks.forEach((t, i) => t.groups.forEach((x) => {
    const u = { id: c.id, summon: [], tracks: c.tracks.map(() => Array(6).fill(null)) };
    const go = (v) => (v.length > x.to ? E.trackFits(t, u.tracks[i], 0, v) : [1, 2, 3, 4, 5, 6].some((n) => (!v.length || !t.slots[v.length].rel || E.REL[t.slots[v.length].rel](v[v.length - 1], n)) && go([...v, n])));
    assert.ok(go([]), `${c.name}, action ${i + 1}`);
  })));
});

test('Suggest offers only legal moves, best first, and says what dice are kept for', () => {
  const g = rig({ dice: 'R5 R2 R1 R6 B3 B4 Y1', hand: ['Sir Aldric'], units: ['Aldwin: B1'] }); g.st.phase = 2;
  const list = Bot.suggest(g.st, 'summon', g.p.hand[0]); assert.ok(list.length > 1);
  list.forEach((x) => { assert.ok(E.check(g.st, x.action).ok); assert.equal(E.pips(g.p.dice.filter((d) => x.action.dice.includes(d.id))), 7); });
  assert.ok(list.every((x, i) => !i || list[i - 1].score >= x.score));
  assert.ok(!list[0].action.dice.includes(g.ids[5]), 'the dice of the spell are left alone');
  Bot.ideas(g.st).forEach((x) => assert.ok(E.check(g.st, x.action).ok));
  g.p.strength = 30; g.p.hand = []; const last = Bot.ideas(g.st)[0]; assert.equal(last.action.type, 'nextPhase'); assert.ok(last.plan.some((x) => x.action.type === 'activate'));
});

test('summon: limited spaces; when an area is full a new card replaces one, which retires at once', () => {
  const { st, p, ids } = rig({ dice: 'R3 R4', hand: ['Sir Aldric'], units: ['Dame Evelyne: R1', 'Sir Baldwin: R1 R1', 'Sir Cedric: R1', 'Sir Godfrey: R1', 'Lena: Y1'] }), id = p.hand[0];
  assert.equal(E.CFG.spaces.front, 4); assert.ok(E.full(p, id), 'four fighters fill the front row');
  assert.match(chk(st, { type: 'summon', id, dice: ids }).error, /fighter spaces are full/);
  const old = p.units[1].id, workerId = find('Lena').id;
  assert.match(chk(st, { type: 'summon', id, dice: ids, replace: workerId }).error, /Only one of your own fighter/);
  assert.ok(act(st, 'summon', id, { dice: ids, replace: old }).ok);
  assert.ok(!E.unitOf(p, old) && E.unitOf(p, id), 'the new card took its space'); assert.equal(p.units.length, 5);
  assert.ok(p.retired.includes(old)); assert.equal(p.retiredIn[old], st.age, 'it scores Legacy Glory this Age');
  assert.equal(p.free.filter((d) => d.c === 'R').length, 2, 'its time dice return to the free pool, as when any card retires');
  const w = rig({ dice: 'R3 R4', hand: ['Sir Aldric'], units: ['Dame Evelyne: R1'] });
  assert.match(chk(w.st, { type: 'summon', id: w.p.hand[0], dice: w.ids, replace: w.p.units[0].id }).error, /still a free space/);
});

test('summon: not enough Strength', () => {
  const { st, p, ids } = rig({ dice: 'R1 R1 B2 B3', hand: ['Sir Aldric'] });
  p.strength = 2;
  assert.match(chk(st, { type: 'summon', id: p.hand[0], dice: ids }).error, /Costs 3 Strength/);
});

test('time: one die per own turn returns to the free pool; with none left the card retires and its other dice are discarded', () => {
  const { st, p } = rig({ dice: '', units: ['Sir Aldric: R3 R4 / R2 / R6'] }), id = p.units[0].id, first = p.units[0].summon[0].id;
  end(st);
  assert.deepEqual(p.units[0].summon.map((d) => d.id), [first]); assert.equal(all(p), 4, 'nothing is lost'); assert.equal(p.free.length, 1);
  onTop(st, 1); end(st); end(st); // the rival's two turns
  assert.equal(p.units[0].summon.length, 1, 'rival turns do not count'); onTop(st, 0);
  end(st); assert.equal(p.units[0].summon.length, 0); assert.equal(p.units.length, 1, 'one more turn');
  assert.deepEqual(E.upkeep(p).retire.map((x) => [x.id, x.lost.length]), [[id, 2]]);
  end(st); assert.equal(st.current, 1); end(st); end(st);
  assert.deepEqual(p.retired, [id]); assert.equal(p.units.length, 0); assert.equal(all(p), 2, 'only the two time dice are kept');
  assert.equal(p.glory, 10, 'scored at the end of the game');
});

test('prepare: the free pool is rolled into the active pool', () => {
  const st = E.newGame({ seed: 3, first: 0 }), p = st.players[0];
  assert.equal(st.phase, 0); assert.equal(p.free.length, 9); assert.equal(p.dice.length, 0);
  assert.match(E.check(st, { type: 'endTurn' }).error, /Prepare/); assert.ok(!E.check(st, { type: 'recruit', id: st.market[0], dice: [] }).ok);
  E.apply(st, { type: 'nextPhase' });
  assert.equal(st.phase, 1); assert.equal(p.free.length, 0); assert.equal(p.dice.length, 9);
  end(st); onTop(st, 1); // the rival rolls theirs; they also open round 2
  E.apply(st, { type: 'endTurn' });
  assert.equal(st.current, 1); assert.equal(st.phase, 0, 'a die can still be bought before the roll');
  st.players.forEach((p) => { p.strength = 1; }); E.apply(st, { type: 'nextPhase' }); end(st); E.apply(st, { type: 'endTurn' }); assert.equal(st.phase, 1, 'nothing to roll and nothing to buy: the step is skipped');
});

test('cards stay in play across an Age', () => {
  const { st, p } = rig({ units: ['Sir Aldric: R3 R4 R5 R6'] });
  st.round = 8; end(st); end(st);
  assert.equal(st.age, 2); assert.equal(p.units.length, 1); assert.equal(p.units[0].summon.length, 3);
});

test('worker: the three 4-cost Workers produce 3 dice of any colour', () => {
  CARDS.filter((c) => c.faction === 'worker' && c.recruit.length === 4).forEach((c) => assert.deepEqual(c.income, { dice: '***' }, c.no));
  const { st, p } = rig({ units: ['Duncan: R1 R1 R1', 'Borin: R1 R1 R1'], dice: '', rivalDice: '' }), g = p.glory; end(st);
  assert.ok(E.apply(st, { type: 'endTurn' }).ok); while (st.current !== 0) E.apply(st, st.phase ? { type: 'endTurn' } : { type: 'nextPhase' }); p.free = [];
  E.apply(st, { type: 'nextPhase' }); assert.deepEqual(st.pending.filter((q) => q.t === 'gain').length, 3, 'three, however many Workers are in play'); assert.equal(p.glory, g);
});

test('worker: income each turn; Rally dice return at the end of the turn', () => {
  const g = rig({ dice: 'R1 B4', units: ['Borin: Y3 Y4'] }), id = g.p.units[0].id;
  assert.ok(act(g.st, 'activate', id, { track: 0, dice: g.ids }).ok);
  assert.equal(g.p.dice.length, 0);
  assert.match(chk(g.st, { type: 'activate', id, track: 0, dice: [] }).error, /Place/);
  E.apply(g.st, { type: 'choose', skip: true });
  end(g.st);
  assert.equal(g.p.free.length, 3, 'two Rally dice and a time die'); onTop(g.st, 1);
  end(g.st); end(g.st);
  assert.equal(g.st.current, 0); assert.equal(g.p.dice.length, 4, 'plus a red die');
});

test('white spaces return their dice at the end of the turn', () => {
  const g = rig({ dice: 'Y3 Y4', units: ['Garrik: R1 R2 R3 R4'] }), id = g.p.units[0].id;
  act(g.st, 'activate', id, { track: 0, dice: g.ids });
  assert.equal(E.upkeep(g.p).back.length, 2);
  end(g.st);
  assert.equal(g.p.free.length, 3, 'and one time die');
  assert.equal(g.p.units[0].tracks[0].filter(Boolean).length, 0);
});

test('optional group can be added later in the round; linked sums are checked', () => {
  const g = rig({ dice: 'Y3 Y4 Y1 Y3 Y5', units: ['Garrik: R1 R2'] }), id = g.p.units[0].id;
  assert.match(chk(g.st, { type: 'activate', id, track: 0, dice: [g.ids[0], g.ids[2]] }).error, /exactly 7/);
  act(g.st, 'activate', id, { track: 0, dice: g.ids.slice(0, 2) }); g.st.pending = [];
  assert.match(chk(g.st, { type: 'activate', id, track: 0, dice: g.ids.slice(2, 4) }).error, /exactly 6/);
  assert.ok(act(g.st, 'activate', id, { track: 0, dice: [g.ids[2], g.ids[4]] }).ok);
  assert.equal(g.p.glory, 10, 'Repair costs nothing');
});

test('black spaces: Attack rises, Defense falls, and all dice are placed in one go', () => {
  const g = rig({ dice: 'R2 R5 R5 R1 R6', units: ['Sir Aldric: B1 B1 B1 B1'] }), id = g.p.units[0].id, u = g.p.units[0], on = (track, ...k) => ({ type: 'activate', id, track, dice: k.map((x) => g.ids[x]) });
  assert.ok(!chk(g.st, on(0, 1, 2)).ok, '5 after 5');
  assert.ok(act(g.st, 'activate', id, on(0, 0, 1)).ok); assert.equal(E.attackOf(u), 3, 'printed 1 plus two dice'); assert.equal(g.p.glory, 9);
  assert.match(chk(g.st, on(0, 4)).error, /cannot add more/, 'same turn');
  end(g.st); end(g.st); assert.equal(g.st.current, 0);
  assert.match(chk(g.st, on(0, 4)).error, /cannot add more/, 'later turn'); assert.equal(E.attackOf(u), 3, 'they stay');
  assert.ok(act(g.st, 'activate', id, on(1, 2, 3)).ok, 'Defense is another line'); assert.equal(E.guardOf(u, 'attack'), 3);
  g.st.pending.push({ t: 'add', c: 'attack', p: 0 }); assert.ok(E.apply(g.st, { type: 'choose', id }).ok); assert.equal(E.attackOf(u), 4, 'a white sword still adds one');
  u.tracks[1] = Array(6).fill(null); assert.match(chk(g.st, on(1, 4)).error, /cannot add more/, 'still closed when all dice were destroyed');
  g.st.pending.push({ t: 'add', c: 'defense', p: 0 }); assert.ok(E.apply(g.st, { type: 'choose', id }).ok); assert.equal(E.guardOf(u, 'attack'), 2, 'a white shield still adds one');
});

test('black spaces: a gained die does not close them, and a grey space starts a new group', () => {
  const g = rig({ dice: 'R5 R6', units: ['Sir Aldric: B1'] }), id = g.p.units[0].id;
  g.st.pending.push({ t: 'add', c: 'attack', p: 0 }); E.apply(g.st, { type: 'choose', id });
  g.p.units[0].tracks[0][0].v = 1; assert.ok(chk(g.st, { type: 'activate', id, track: 0, dice: [g.ids[0]] }).ok);
  const t = CARDS.flatMap((c) => c.tracks).find((x) => x.slots.map((s) => s.b).join('') === 'kkgkkg'), d = { v: 1 }, at = (n) => E.closed(t, Array.from({ length: 6 }, (_, i) => (i < n ? d : null)));
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(at), [false, true, false, false, true, false]);
});

test('construct: filled over several turns, gained dice go to the free pool, then the row is refreshed', () => {
  const g = rig({ dice: 'Y1 Y2 Y3 Y4 Y5 Y6', units: ['Garrik: R1 R1'] }), id = g.p.units[0].id;
  act(g.st, 'activate', id, { track: 1, dice: g.ids.slice(0, 1) });
  act(g.st, 'activate', id, { track: 1, dice: g.ids.slice(1, 2) });
  assert.equal(g.st.pending.length, 3, 'three dice of any colour');
  for (let i = 0; i < 3; i++) E.apply(g.st, { type: 'choose', color: 'B' });
  assert.ok(act(g.st, 'activate', id, { track: 1, dice: g.ids.slice(2) }).ok);
  assert.equal(g.p.glory, 6); assert.equal(g.p.free.length, 3 + 2); assert.equal(g.p.dice.length, 0);
  assert.equal(g.st.pending[0].t, 'refresh'); E.apply(g.st, { type: 'choose', id });
  assert.equal(g.p.units[0].tracks[1].filter(Boolean).length, 0); assert.equal(g.p.free.length, 5 + 6, 'its six dice go to the free pool'); assert.equal(g.p.free.filter((d) => d.c === 'Y').length >= 6, true);
});

test('construct: a refreshed hybrid row gives back the dice on grey spaces; dice on black spaces are spent', () => {
  const g = rig({ dice: '', units: ['Aetherion: R1 R1 / / '] }), u = g.p.units[0], i = byId[u.id].tracks.findIndex((t) => t.kind.includes('construct')), grey = byId[u.id].tracks[i].slots.filter((s) => s.b === 'g').length;
  assert.ok(grey > 0 && grey < 6); u.tracks[i] = Array.from({ length: 6 }, (_, k) => ({ id: 9000 + k, c: 'Y', v: 1 })); g.p.free = [];
  g.st.pending = [{ t: 'refresh', p: 0, src: u.id }]; assert.ok(E.apply(g.st, { type: 'choose', id: u.id }).ok);
  assert.equal(g.p.free.length, grey); assert.equal(u.tracks[i].filter(Boolean).length, 0);
});

// a battle between two Knights, written as Attack/Defense; returns what is left
function duel(a, b) {
  const R = ['', 'R1', 'R1 R2', 'R1 R2 R3', 'R1 R2 R3 R4'], D = ['', 'R6', 'R6 R5', 'R6 R5 R4', 'R6 R5 R4 R3'], k = (n, [x, y]) => `${n}: R1 R1 / ${R[x - 1]} / ${D[y - 1]}`;
  const g = rig({ units: [k('Sir Aldric', a)], rival: [k('Sir Baldwin', b)], rivalDice: '' }), u = g.p.units[0].id, v = g.q.units[0].id; g.p.free = []; g.q.free = [];
  const plan = chk(g.st, { type: 'attack', id: u, target: v }).plan;
  assert.ok(act(g.st, 'attack', u, { target: v }).ok);
  const left = (p) => (p.units[0] ? [E.attackOf(p.units[0]), E.guardOf(p.units[0], 'attack')].join('/') : 'defeated');
  return { ...g, u, v, plan, end: [left(g.p), left(g.q)] };
}
test('battle: both cards strike at once (the designer’s examples)', () => {
  assert.deepEqual(duel([3, 2], [2, 1]).end, ['defeated', 'defeated']);
  assert.deepEqual(duel([2, 1], [1, 3]).end, ['defeated', '1/1']);
  assert.deepEqual(duel([3, 3], [2, 1]).end, ['3/1', 'defeated'], 'the winner is worn down, its Attack dice stay');
  assert.deepEqual(duel([1, 3], [2, 4]).end, ['1/1', '2/3'], 'both hold');
  assert.deepEqual(duel([1, 1], [1, 1]).end, ['defeated', 'defeated']);
  assert.deepEqual(duel([4, 2], [1, 2]).end, ['4/1', 'defeated']);
});

test('battle: trophies, the report, and where the dice go', () => {
  let g = duel([3, 2], [2, 1]); const r = g.st.reports[0];
  assert.deepEqual([g.p.trophies, g.q.trophies], [[g.v], [g.u]]); assert.deepEqual([g.p.free.length, g.q.free.length], [2, 2], 'only time dice come back');
  assert.deepEqual([r.power, r.guard, r.back, r.own, r.dead, r.fell], [3, 1, 2, 2, true, true]); assert.deepEqual([g.plan.power, g.plan.guard, g.plan.back, g.plan.own], [3, 1, 2, 2], 'announced before the attack');
  g = duel([2, 1], [1, 3]); assert.deepEqual([g.p.trophies, g.q.trophies], [[], [g.u]], 'the attacker becomes a trophy'); assert.equal(g.st.reports[0].dice, 2);
  g = duel([1, 3], [2, 4]); assert.deepEqual([g.st.reports[0].dice, g.st.reports[0].worn], [1, 2]); assert.deepEqual(E.lineDice(g.q.units[0], ['defense']).map((d) => d.v), [6, 5], 'taken from the end'); assert.equal(g.q.free.length + g.p.free.length, 0, 'lost dice go to the common pool');
  assert.match(chk(g.st, { type: 'attack', id: g.u, target: g.v }).error, /Already attacked/);
});

test('spell: nothing strikes back; the target loses a Ward die, or is defeated without one', () => {
  const cast = (me, rival) => { const g = rig({ dice: 'B3 B4', units: [me], rival: [rival], rivalDice: '' }); act(g.st, 'activate', g.p.units[0].id, { track: 0, dice: g.ids }); while (g.st.pending.length) E.apply(g.st, { type: 'choose', skip: true }); const r = g.st.reports[0]; return [r.power, r.guard, r.back, r.own, g.p.units.length, g.q.units.length]; };
  assert.deepEqual(cast('Aldwin: B1 B1', 'Selene: B1'), [1, 1, 0, 1, 1, 0], 'a caster without Ward dice is safe');
  assert.deepEqual(cast('Aldwin: B1 B1 / / B2', 'Selene: B1'), [1, 1, 0, 2, 1, 0]);
  assert.deepEqual(cast('Aldwin: B1 B1 / / B2', 'Selene: B1 / / B3 B3'), [1, 3, 0, 2, 1, 1]);
  for (const n of ['Bloodfang', 'Veyron']) assert.equal(cast('Aldwin: B1 B1', n + ': R1')[2], 0, n);
  const g = rig({ dice: 'B3 B4', units: ['Aldwin: B1'], rival: ['Sir Aldric: R1'], rivalDice: '' }); act(g.st, 'activate', g.p.units[0].id, { track: 0, dice: g.ids }); assert.equal(g.p.units.length, 1, 'Strength does not strike back');
});

test('attack: only warriors can be chosen; without any, Strength is lost', () => {
  const g = rig({ units: ['Sir Aldric: R1 / R3 R4'], rival: ['Borin: R1', 'Aldwin: B1 / / B2', 'Sir Baldwin: R1'] }), a = g.p.units[0].id;
  for (const target of [g.q.units[0].id, g.q.units[1].id, 'player']) assert.match(chk(g.st, { type: 'attack', id: a, target }).error, /rival warrior/);
  g.q.units.pop(); g.q.dice = [];
  assert.ok(act(g.st, 'attack', a, { target: 'player' }).ok);
  assert.equal(g.q.strength, 7); assert.equal(g.q.units.length, 2);
  assert.equal(g.st.reports[0].lost, 3);
});

test('printed values: 1 Attack, Defense or Ward without any dice, and it is never lost', () => {
  const val = (n) => ['attack', 'defense', 'ward'].map((k) => E.valueOf(unit(n + ': R1'), k)).join('');
  Object.entries({ 'Sir Aldric': '110', Aldwin: '001', 'Tremor-9': '110', Bloodfang: '111', Veyron: '001', 'Warlord of Souls': '111', Garrik: '000', Borin: '000' }).forEach(([n, x]) => assert.equal(val(n), x, n));
  const g = rig({ units: ['Sir Aldric: R1', 'Dame Evelyne: R1', 'Dame Isolde: R1 / R2'], rival: ['Sir Baldwin: R1'], rivalDice: '' }), t = g.q.units[0].id;
  act(g.st, 'attack', g.p.units[2].id, { target: t });
  assert.deepEqual(g.p.trophies, [t], '2 against 1'); assert.equal(g.p.units.length, 2, 'struck back by the printed 1');
});

test('prices: an action is refused when its Glory or Strength cannot be paid', () => {
  const g = rig({ dice: 'R1 R2 R3 R6 R5 R4', units: ['Sir Aldric: R1'] }), id = g.p.units[0].id, on = (track, ids) => chk(g.st, { type: 'activate', id, track, dice: ids });
  g.p.glory = 0; assert.ok(on(0, g.ids.slice(0, 1)).ok, 'a free space'); assert.match(on(0, g.ids.slice(0, 2)).error, /Costs 1 Glory; you have 0/);
  g.p.glory = 1; assert.ok(on(0, g.ids.slice(0, 2)).ok); assert.match(on(0, g.ids.slice(0, 3)).error, /Costs 3 Glory/);
  g.p.strength = 1; assert.ok(on(1, g.ids.slice(3, 5)).ok, 'free spaces'); assert.match(on(1, g.ids.slice(3)).error, /with none left you lose/);
  g.p.strength = 2; assert.ok(on(1, g.ids.slice(3)).ok);
  const r = rig({ dice: 'B1 R1', market: ['Sir Aldric'] }); r.p.glory = 0;
  // reserving is never blocked by Glory: short of Glory, you pay what you have; the dice stay on the card until it is recruited
  const kid = r.st.market[0]; assert.ok(act(r.st, 'reserve', kid, { type: 'reserve', id: kid, dice: [r.ids[0]] }).ok); assert.equal(r.p.glory, 0);
  assert.deepEqual(r.p.kept[kid].map((d) => d.id), [r.ids[0]], 'its die lies on its reserve space');
  r.st.taken = 1; assert.ok(act(r.st, 'recruit', kid, { type: 'recruit', id: kid, dice: [r.ids[1]] }).ok, 'a reserved card is recruited even after a market recruit');
  assert.ok(!(kid in r.p.kept), 'the die leaves the card when it is recruited');
  const m = rig({ rivalDice: 'B5 B5', rival: ['Aldwin: B1', 'Sir Baldwin: R1 / R1'] }); m.q.glory = 0;
  assert.equal(E.reactions(m.st, m.q).length, 0, 'a quick action has its price too');
});

test('0 Strength loses the game at once, whatever the Glory', () => {
  const g = rig({ units: ['Sir Aldric: R1 / R3 R4'], rival: ['Borin: R1'], rivalDice: '' }); g.q.strength = 3; g.q.glory = 99;
  assert.ok(act(g.st, 'attack', g.p.units[0].id, { target: 'player' }).ok);
  assert.equal(g.q.strength, 0); assert.equal(g.st.status, 'over'); assert.equal(g.st.winner, 0);
  assert.deepEqual(g.st.reports.map((x) => x.type), ['battle', 'fall']); assert.equal(g.st.pending.length, 0);
  assert.ok(!E.check(g.st, { type: 'endTurn' }).ok);
});

test('attacks are possible in every round', () => {
  for (let round = 1; round <= 8; round++) {
    const g = rig({ units: ['Sir Aldric: R1 / R3'] }); g.st.round = round;
    assert.ok(chk(g.st, { type: 'attack', id: g.p.units[0].id, target: 'player' }).ok);
  }
});

test('spell: a yellow hand takes one Ward die, whatever the number of dice', () => {
  const start = (rival) => rig({ dice: 'B3 B4', units: ['Aldwin: B1 B1'], rival, rivalDice: '' });
  let g = start(['Selene: B1 B1 / / B2 B2 B2 B2', 'Sir Aldric: R1']); const id = g.p.units[0].id;
  const cast = () => { act(g.st, 'activate', id, { track: 0, dice: g.ids }); };
  assert.match(chk(g.st, { type: 'activate', id, track: 0, dice: g.ids, strike: g.q.units[1].id }).error, /rival Mage/);
  cast(); assert.equal(E.guardOf(g.q.units[0], 'spell'), 4, 'one Ward die is lost; it holds'); assert.equal(g.q.strength, 10);
  g = start(['Selene: B1']); cast();
  assert.equal(g.q.units.length, 0, 'no Ward dice: defeated'); assert.equal(g.p.units.length, 1, 'the caster stays'); assert.equal(g.q.trophies.length, 0);
  g = start(['Selene: B1', 'Lyra: B1']); assert.match(chk(g.st, { type: 'activate', id, track: 0, dice: g.ids }).error, /Choose a rival Mage/);
  act(g.st, 'activate', id, { track: 0, dice: g.ids, strike: g.q.units[1].id }); assert.deepEqual(g.q.units.length, 1); assert.equal(g.p.trophies.length, 1);
});

test('spell: two yellow hands take 6 Strength or 2 Ward dice, and a quick one attacks on the rival’s turn', () => {
  const n = (c) => c.tracks[0].slots.flatMap((s) => s.fx).filter((f) => f.t === 'break' && f.c === 'ward').length;
  CARDS.filter((c) => c.tracks[0].kind.includes('spell')).forEach((c) => assert.ok(n(c) >= 1 && n(c) <= 3, c.name));
  for (const [rival, power, left] of [[['Sir Aldric: R1'], 6, 4], [['Selene: B1 / / B2 B2 B2'], 2, 10]]) {
    const g = rig({ dice: 'B3 B3 B2', units: ['Nyssa: B1 B1'], rival, rivalDice: '' }), r = act(g.st, 'activate', g.p.units[0].id, { track: 0, dice: g.ids });
    assert.ok(r.ok, r.error); assert.equal(r.plan.power, power); while (g.st.pending.length) E.apply(g.st, { type: 'choose', skip: true });
    assert.equal(g.q.strength, left); if (power === 2) assert.equal(E.lineDice(g.q.units[0], ['ward']).length, 1);
  }
  const quick = (rival) => {
    const g = rig({ dice: '', units: rival, rival: ['Vaelin: B1'], rivalDice: '' }), m = g.q.units[0], t = find('Vaelin').tracks[0].thunder;
    const want = t.sum; g.q.dice = [{ id: 901, c: 'B', v: Math.min(6, want - 1) }, { id: 902, c: 'B', v: want - Math.min(6, want - 1) }];
    act(g.st, 'endTurn'); assert.equal(g.st.pending[0].t, 'react');
    assert.ok(E.apply(g.st, { type: 'choose', id: m.id, dice: [901, 902] }).ok);
    return g;
  };
  let g = quick(['Sir Aldric: R1']); assert.equal(g.p.strength, 7, 'no card with Ward: 3 Strength');
  g = quick(['Aldwin: B1 B1']); assert.equal(g.p.units.length, 0, 'no Ward dice: defeated');
  g = quick(['Aldwin: B1 B1', 'Selene: B1 B1 / / B2 B2']); assert.equal(g.st.pending[0].t, 'break', 'two possible targets: choose');
  assert.ok(E.apply(g.st, { type: 'choose', id: g.p.units[1].id }).ok); assert.equal(g.p.units.length, 2); assert.equal(E.lineDice(g.p.units[1], ['ward']).length, 1);
});

test('icons: yellow removes one from the rival, white adds one die to your card', () => {
  const last = (n) => { const f = find(n).tracks[0].slots[5].fx[0]; return f.t + ' ' + f.c; };
  Object.entries({ Aldwin: 'add attack', Selene: 'break attack', Thalos: 'add defense', Lyra: 'break defense', Eldric: 'add ward', Vaelin: 'break ward', Bloodfang: 'add attack', Skarn: 'break attack', Morvok: 'add ward', Selara: 'break attack', Ignios: 'add defense', Lysenna: 'break defense' })
    .forEach(([n, x]) => assert.equal(last(n), x, n));
  const g = rig({ dice: 'B2 B3', units: ['Vaelin: B1'], rival: ['Aldwin: B1 / / B5 B5 B5 B5'], rivalDice: '' });
  act(g.st, 'activate', g.p.units[0].id, { track: 0, dice: g.ids });
  assert.equal(E.lineDice(g.q.units[0], ['ward']).length, 3, 'one yellow hand, one Ward die');
  const push = (o) => { g.st.pending.push({ p: 0, ...o }); };
  g.p.units = ['Sir Aldric: R1 / R3 / R4', 'Eldric: B1', 'Sir Cedric: R1 / R6', 'Garrik: Y1 / / Y2'].map(unit);
  const [a, m, full, e] = g.p.units, pick = (u, o = {}) => E.apply(g.st, { type: 'choose', id: u.id, ...o });
  push({ t: 'add', c: 'attack' }); assert.ok(!pick(full).ok, 'nothing is higher than 6'); assert.ok(pick(a).ok);
  assert.deepEqual(a.tracks[0].slice(0, 2).map((d) => d.c + d.v), ['R3', 'R4']); assert.equal(g.p.glory, 9, 'the printed penalty is paid');
  push({ t: 'add', c: 'defense' }); pick(a); assert.equal(a.tracks[1][1].v, 3, 'lower than 4');
  push({ t: 'add', c: 'ward' }); pick(m); assert.equal(g.st.pending[0].t, 'value', 'all Ward dice must match, so the player chooses');
  E.apply(g.st, { type: 'choose', value: 5 }); assert.equal(m.tracks[1][0].c + m.tracks[1][0].v, 'B5');
  push({ t: 'add', c: 'construct' }); pick(e); assert.equal(e.tracks[1][1].c, 'Y'); assert.notEqual(e.tracks[1][1].v, 2);
  assert.deepEqual(g.st.pending.map((q) => q.t), ['gain', 'gain', 'gain'], 'the space pays its benefit');
});

test('Ward is three pairs of equal dice', () => {
  const g = rig({ dice: 'B2 B2 B5 B5 B1 B1', units: ['Zareth: B1'] }), on = (...i) => chk(g.st, { type: 'activate', id: g.p.units[0].id, track: 1, dice: i.map((x) => g.ids[x]) });
  assert.ok(on(0, 1).ok); assert.ok(!on(0, 2).ok, 'a pair is equal'); assert.ok(on(0, 1, 2, 3, 4, 5).ok, 'the next pair may have another value'); assert.ok(!on(0, 1, 2, 4).ok);
});

test('Repair: shuffle, set, one Construct die and Time; a shuffle and a set never share a group', () => {
  for (const c of CARDS.filter((x) => x.faction === 'engineer')) {
    const t = c.tracks[0], all = t.slots.flatMap((s) => s.fx.map((f) => f.t));
    assert.deepEqual([...new Set(all)].sort(), ['add', 'reroll', 'set', 'time'], c.name); assert.equal(all.filter((x) => x === 'add').length, 1, c.name);
    t.groups.forEach((g) => { const k = t.slots.slice(g.from, g.to + 1).flatMap((s) => s.fx.map((f) => f.t)); assert.ok(!(k.includes('reroll') && k.includes('set')), c.name); });
  }
});

test('dice placed by a benefit come from the common pool, never from the pools of the player', () => {
  let tried = 0;
  for (const c of CARDS) for (const kind of ['attack', 'defense', 'ward', 'construct', 'time']) {
    const g = rig({ dice: 'R1 R3 R6 B1 B3 B6 Y1 Y3 Y6' }), p = g.p, u = { id: c.id, summon: c.summon.map((x) => dice((x === '*' ? 'R' : x[0]) + '2')[0]), tracks: c.tracks.map(() => Array(6).fill(null)), attacks: 0 };
    if (kind === 'time') u.summon.pop();
    p.free = dice('R2 B2 Y2'); p.units = [u];
    if (kind === 'time' ? !E.timeable(p).length : !E.addable(p, kind).length) continue;
    const mine = [...p.dice, ...p.free].map((d) => d.id), values = JSON.stringify(p.dice), before = E.cardDice(u).length;
    g.st.pending = [{ p: 0, ...(kind === 'time' ? { t: 'time' } : { t: 'add', c: kind }) }];
    assert.ok(E.apply(g.st, { type: 'choose', id: c.id }).ok, c.name + ' ' + kind);
    const q = g.st.pending[0]; if (q && q.t === 'value') E.apply(g.st, { type: 'choose', value: q.vals[0] }); else if (q && q.on) E.apply(g.st, { type: 'choose', color: q.colors[0] });
    assert.equal(E.cardDice(u).length, before + 1, c.name + ' gets one die: ' + kind);
    assert.equal(JSON.stringify(p.dice), values, c.name + ': the active pool is untouched'); assert.ok(mine.every((id) => [...p.dice, ...p.free].some((d) => d.id === id)), c.name + ': so is the free pool');
    assert.ok(E.cardDice(u).every((d) => !mine.includes(d.id)), 'a new die'); tried++;
  }
  assert.ok(tried > 250, tried + ' cases');
});

test('Rally adds dice to other cards and gives Time', () => {
  const g = rig({ dice: 'R1 R3', units: ['Borin: Y1', 'Sir Aldric: R1 / / R4'] });
  assert.ok(act(g.st, 'activate', g.p.units[0].id, { track: 0, dice: g.ids }).ok);
  assert.equal(g.st.pending[0].t + ' ' + g.st.pending[0].c, 'add defense');
  assert.ok(E.apply(g.st, { type: 'choose', id: g.p.units[1].id }).ok); assert.equal(E.lineDice(g.p.units[1], ['defense']).length, 2);
});

test('Engineers give dice and Workers give Time, once', () => {
  let g = rig({ dice: 'Y3 Y4 B1 B2', hand: ['Joren'], units: ['Elwin: Y1'] });
  assert.ok(act(g.st, 'summon', g.p.hand[0], { dice: g.ids.slice(0, 2) }).ok);
  assert.deepEqual(g.p.free.map((d) => d.c), ['B'], 'one blue die, although another Engineer is in play'); assert.deepEqual(g.st.pending.map((q) => q.t), ['gain'], 'and one of any colour');
  E.apply(g.st, { type: 'choose', color: 'R' }); assert.deepEqual(g.p.free.map((d) => d.c), ['B', 'R']); assert.equal(g.p.dice.length, 2, 'nothing is discarded');
  g = rig({ dice: 'Y3 Y4 B1 B2', hand: ['Otis'], units: ['Jarek: Y1'] });
  act(g.st, 'summon', g.p.hand[0], { dice: g.ids.slice(0, 2) });
  assert.deepEqual(g.st.pending.map((q) => q.t), ['time', 'time'], 'two Time');
  const u = g.p.units[0]; E.apply(g.st, { type: 'choose', id: u.id });
  assert.equal(g.st.pending[0].on, u.id, 'a grey space takes any colour'); E.apply(g.st, { type: 'choose', color: 'R' });
  assert.deepEqual(u.summon.map((d) => d.c), ['Y', 'R']);
});

test('summon bonuses: the designer\'s list, all 144 cards', () => {
  const nos = (code) => CARDS.filter((c) => c.no.startsWith(code)), text = (c) => c.bonus.map((f) => f.t + (f.dice || f.n)).join(' ');
  const all = (code, f) => nos(code).forEach((c) => assert.equal(text(c), f(c.recruit.length), c.no)), any = (n) => 'gain' + '*'.repeat(n);
  all('KN', (n) => 'strength' + n); all('MG', (n) => 'draw' + n); all('WR', (n) => 'time' + n);
  all('MC', (n) => `strength${n} ${any(n)}`); all('BS', (n) => `draw${n} strength${n}`); all('AL', (n) => `draw${n} ${any(n)}`); all('WL', () => 'gain*** strength4 draw4');
  assert.deepEqual(nos('EN').map((c) => [...c.bonus[0].dice].sort().join('')), ['R', 'B', 'Y', 'R', 'B', 'Y', '*B', '*Y', '*R', 'BB', 'RR', 'YY', '**', '**', '**', '**', 'BRY', '*BR', '*BY', '*RY', '**B', '**R', '**Y', 'BRRY', 'BRYY', 'BBRY']);
});

test('Mages choose cards nobody took', () => {
  const g = rig({ dice: 'B3 B4', hand: ['Isara'], units: ['Selene: B1'], market: ['Sir Aldric', 'Garrik', 'Borin'] }), left = g.st.market.slice();
  assert.equal(g.st.discard.length, 0); end(g.st); end(g.st);
  assert.ok(left.every((id) => g.st.discard.includes(id)), 'the market of the last round'); assert.equal(g.st.discard.length, 4, 'and the extra card');
  g.st.current = 0; g.p.dice = dice('B3 B4'); g.st.discard = left.concat(find('Otis').id, find('Dara').id);
  const pile = g.st.discard.slice();
  assert.ok(act(g.st, 'summon', g.p.hand[0], { dice: g.p.dice.map((d) => d.id) }).ok);
  assert.equal(g.p.hand.length, 0, 'nothing comes at random'); assert.deepEqual([g.st.pending.length, g.st.pending[0].t, g.st.pending[0].n], [1, 'take', 2], 'two cards, although another Mage is in play');
  const take = (cards) => E.check(g.st, { type: 'choose', cards });
  assert.match(take([]).error, /Choose cards/); assert.match(take(undefined).error, /Choose cards/); assert.match(take([pile[0], pile[0]]).error, /Choose cards/); assert.match(take([find('Isara').id]).error, /Choose cards/); assert.match(take(pile.slice(0, 3)).error, /at most 2/);
  assert.ok(take([pile[0]]).ok, 'fewer is allowed'); assert.ok(take(Bot.next(g.st).cards).ok, 'the Computer chooses too');
  assert.ok(E.apply(g.st, { type: 'choose', cards: [pile[4], pile[1]] }).ok);
  assert.deepEqual(g.p.hand, [pile[4], pile[1]]); assert.deepEqual(g.st.discard, [pile[0], pile[2], pile[3]]); assert.equal(g.st.pending.length, 0);
  g.st.discard.length = 1; g.p.hand = [find('Orwin').id]; g.p.dice = dice('B3 B5'); act(g.st, 'summon', g.p.hand[0], { dice: g.p.dice.map((d) => d.id) });
  assert.equal(g.st.pending.length, 0); assert.equal(g.p.hand.length, 1, 'only one was left: it comes at once'); assert.equal(g.st.discard.length, 0);
});

test('gained dice pay the printed penalty, and are refused when it cannot be paid', () => {
  const g = rig({ units: ['Sir Aldric: R1 R1 / / R6 R5'] }), u = g.p.units[0], push = (o) => { g.st.pending.push({ p: 0, ...o }); };
  push({ t: 'time' }); E.apply(g.st, { type: 'choose', id: u.id }); assert.equal(g.p.strength, 10); E.apply(g.st, { type: 'choose', color: 'B' });
  assert.equal(u.summon.length, 3); assert.equal(g.p.strength, 9, 'first grey space');
  push({ t: 'add', c: 'defense' }); E.apply(g.st, { type: 'choose', id: u.id }); assert.equal(g.p.strength, 8); assert.equal(u.tracks[1][2].v, 4);
  g.p.strength = 1; assert.equal(E.timeable(g.p).length, 0, 'the next one costs 2'); assert.equal(E.addable(g.p, 'defense').length, 0);
  g.p.maxDice.Y = 9; g.p.units = []; end(g.st); end(g.st); assert.equal(g.p.maxDice.Y, 9, 'MAX 9 is permanent');
});

test('quick action: once per round, on either turn', () => {
  const g = rig({ dice: 'B2 B3 B1 B3 B1 B2 B5 B5', units: ['Vaelin: B1 B1 B1 B1'] }), u = g.p.units[0], cast = (from, n) => act(g.st, 'activate', u.id, { track: 0, dice: g.ids.slice(from, from + n) });
  assert.ok(cast(0, 6).ok); g.st.pending = []; g.q.glory = 0; // the rival goes first in the next round
  E.apply(g.st, { type: 'endTurn' }); E.apply(g.st, { type: 'nextPhase' }); assert.equal(g.st.current, 1);
  E.apply(g.st, { type: 'endTurn' }); assert.equal(g.st.pending.length, 0, 'already used this round'); assert.equal(g.st.round, 2);
  E.apply(g.st, { type: 'nextPhase' }); g.p.dice = dice('B1 B2 B2 B3 B1 B3 B5 B5'); const ids = g.p.dice.map((d) => d.id);
  E.apply(g.st, { type: 'endTurn' }); assert.equal(g.st.pending[0].t, 'react', 'a new round');
  assert.ok(E.apply(g.st, { type: 'choose', id: u.id, dice: ids.slice(0, 2) }).ok); g.st.pending.length && E.apply(g.st, { type: 'choose', skip: true });
  if (!g.st.phase) E.apply(g.st, { type: 'nextPhase' });
  assert.equal(g.st.current, 0); assert.equal(g.st.round, 2);
  assert.match(act(g.st, 'activate', u.id, { track: 0, dice: g.p.dice.slice(0, 6).map((d) => d.id) }).error, /Place 2 or 4/);
});

test('the active pool holds six of a colour; Workers produce before the roll', () => {
  const g = rig({ dice: 'R1 R1 R1 R1 R1', units: ['Borin: Y1 Y1 Y1'] }); g.p.free = dice('R1 R1 B1');
  end(g.st); onTop(g.st, 1); end(g.st); end(g.st);
  assert.equal(g.st.current, 0); assert.equal(g.p.dice.filter((d) => d.c === 'R').length, 6); assert.equal(g.p.dice.length, 8); assert.equal(g.p.free.length, 0);
});

test('quick action: a Mage may act once before the rival ends the turn', () => {
  const g = rig({ rival: ['Aldwin: B1 B1', 'Sir Aldric: R1'], rivalDice: 'B2 B3' });
  E.apply(g.st, { type: 'endTurn' });
  assert.equal(g.st.current, 0); assert.equal(g.st.pending[0].t, 'react'); assert.equal(g.st.pending[0].p, 1);
  assert.ok(E.apply(g.st, { type: 'choose', id: g.q.units[0].id, dice: g.q.dice.map((d) => d.id) }).ok);
  assert.equal(g.st.pending[0].t, 'add'); E.apply(g.st, { type: 'choose', id: g.q.units[1].id });
  assert.equal(E.attackOf(g.q.units[1]), 2); assert.equal(g.st.current, 1, 'then the turn ends'); assert.equal(g.q.glory, 8);
});

test('lightning: a Mage reacts during the rival turn, with dice kept ready', () => {
  const g = rig({ units: ['Sir Aldric: R1 / R6'], rival: ['Selene: B1 B1', 'Sir Baldwin: R1 / / R6'], rivalDice: 'B2 B3 R5' });
  act(g.st, 'attack', g.p.units[0].id, { target: g.q.units[1].id });
  const ask = g.st.pending[0];
  assert.equal(ask.t, 'react'); assert.equal(ask.p, 1);
  const [a, b, r] = g.q.dice.map((d) => d.id), id = g.q.units[0].id;
  assert.ok(!chk(g.st, { type: 'choose', id, dice: [a, r] }).ok, 'blue only');
  assert.ok(E.apply(g.st, { type: 'choose', id, dice: [a, b] }).ok);
  assert.equal(g.st.pending[0].t, 'break');
  E.apply(g.st, { type: 'choose', id: g.p.units[0].id }); // destroys the attacking die
  assert.equal(g.q.units.length, 2); assert.equal(g.p.trophies.length, 0); assert.equal(all(g.p), 9 + 1);
});

test('reroll: single dice, or every die of one colour', () => {
  const g = rig({ dice: 'R1 R1 R1 B1 B1 Y1' }), push = (c, n) => g.st.pending.push({ t: 'reroll', p: 0, c, n }), ok = (o) => chk(g.st, { type: 'choose', ...o }).ok;
  push('*', 2);
  assert.ok(ok({ dice: g.ids.slice(0, 2) })); assert.ok(!ok({ dice: g.ids.slice(0, 3) })); g.st.pending = [];
  push('R', 99);
  assert.ok(!ok({ color: 'B' })); assert.ok(ok({ color: 'R' })); g.st.pending = [];
  push('*', 99);
  E.apply(g.st, { type: 'choose', color: 'B' });
  assert.ok(g.p.dice.filter((d) => d.c !== 'B').every((d) => d.v === 1), 'other colours are untouched');
});

test('Dara, Nia and Derrik summon like every other Engineer, without a reroll', () => {
  const g = rig({ dice: 'Y5 Y5 Y1 R1', hand: ['Dara'] });
  assert.ok(act(g.st, 'summon', g.p.hand[0], { dice: g.ids.slice(0, 2) }).ok);
  assert.ok(!g.st.pending.some((q) => q.t === 'reroll'));
});

test('unused dice keep their values; returned dice are rolled at the start of the turn', () => {
  const g = rig({ dice: 'R1 B1 Y1 R2 B2 Y2' }), before = JSON.stringify(g.p.dice);
  g.p.free = dice('R1');
  end(g.st); assert.equal(g.p.free.length, 1, 'waits for the next Prepare');
  end(g.st); end(g.st);
  assert.equal(JSON.stringify(g.p.dice.slice(0, 6)), before); assert.equal(g.p.dice.length, 7); assert.equal(g.p.free.length, 0);
});

test('hybrids: black and shared spaces stay, white returns, construction gives no Defense', () => {
  const g = rig({ dice: 'R1 Y2 Y2 R1 Y3 R1', units: ['Tremor-9: R1 R1 R1'] }), u = g.p.units[0];
  act(g.st, 'activate', u.id, { track: 0, dice: g.ids });
  while (g.st.pending.length) E.apply(g.st, { type: 'choose', skip: true });
  assert.equal(E.attackOf(u), 4);
  end(g.st); end(g.st);
  assert.equal(u.tracks[0].filter(Boolean).length, 3);
  const h = rig({ units: ['Tremor-9: R1 / / R5 R4 R4'] });
  assert.equal(E.guardOf(h.p.units[0], 'attack'), 3);
});

test('a retiring card: its white dice come back first, every other die is discarded', () => {
  const g = rig({ dice: '', units: ['Tremor-9: / R1 R2 R3 Y1 Y2 Y4 / R5 R4 Y4'] });
  end(g.st);
  assert.equal(g.p.retired.length, 1); assert.equal(g.p.free.length, 3);
});

test('common cards and hybrids can attack each other', () => {
  for (const [a, b] of [['Sir Aldric', 'Tremor-9'], ['Tremor-9', 'Sir Aldric'], ['Bloodfang', 'Sir Aldric']]) {
    const g = rig({ units: [`${a}: R1 / R1`], rival: [`${b}: R1`] });
    assert.ok(chk(g.st, { type: 'attack', id: g.p.units[0].id, target: g.q.units[0].id }).ok, `${a} against ${b}`);
  }
});

test('hybrid summon bonus: both parts, once', () => {
  const g = rig({ dice: 'R6 R4 B3', hand: ['Bloodfang'], units: ['Sir Aldric: R1', 'Aldwin: B1', 'Gorath: B1'] }); g.st.discard = ['Garrik', 'Borin', 'Otis', 'Dara', 'Joren'].map((n) => find(n).id);
  act(g.st, 'summon', g.p.hand[0], { dice: g.ids });
  assert.equal(g.p.glory, 10 + find('Bloodfang').glory); assert.equal(g.p.strength, 10 + 2, 'once, although another Beast is in play'); assert.deepEqual(g.st.pending.map((q) => [q.t, q.n]), [['take', 2]]);
});

test('Warlords: all three hybrids in one card', () => {
  const W = CARDS.filter((c) => c.faction === 'warlord');
  assert.equal(W.length, 6);
  W.forEach((c) => { assert.deepEqual(c.tracks.map((t) => t.kind.join('+')), ['attack+spell+tool', 'defense+ward+construct'], c.name); assert.equal(c.abilityDice, 'RBY'); });
  // the bonus: 3 dice, 4 Strength and 4 cards
  let g = rig({ dice: 'R6 R6 B3 B3 Y2 Y2 R1 R1 R1', hand: ['Warlord of Ash'], units: ['Ironfang: R1', 'Bloodfang: R1', 'Veyron: B1'] }); g.st.discard = ['Garrik', 'Borin', 'Otis', 'Dara', 'Joren'].map((n) => find(n).id);
  assert.ok(act(g.st, 'summon', g.p.hand[0], { dice: g.ids.slice(0, 6) }).ok);
  assert.deepEqual([g.p.glory, g.p.strength], [10 + find('Warlord of Ash').glory, 10 + 4]); assert.deepEqual(g.st.pending.map((q) => q.t + (q.n || '')), ['take4', 'gain', 'gain', 'gain'], 'cards first: they show which dice you need');
  // Command, three pairs: Machine (Attack + Tool), Beast (Attack + Spell), Alchemist (Spell + Tool), each with its own sum
  g = rig({ dice: 'R3 R3 B2 Y3', units: ['Warlord of Bones: R1'], rival: ['Sir Aldric: R1'], rivalDice: '' });
  const u = g.p.units[0];
  assert.match(chk(g.st, { type: 'activate', id: u.id, track: 0, dice: g.ids.slice(0, 3) }).error, /Place/, 'pairs are placed whole');
  assert.ok(act(g.st, 'activate', u.id, { track: 0, dice: g.ids }).ok);
  while (g.st.pending.length) E.apply(g.st, { type: 'choose', skip: true });
  assert.equal(E.attackOf(u), 4, '1 printed + a black and two shared spaces'); assert.equal(g.q.strength, 7, 'no card with Ward: the yellow hand takes 3 Strength');
  // Dominion: its black spaces count as Defense and Ward; every space gives a benefit, none costs anything
  const val = (x) => { const n = unit(x); return [E.guardOf(n, 'attack'), E.guardOf(n, 'spell')]; };
  assert.deepEqual(val('Warlord of Night: R1 / / R3'), [2, 2]); assert.deepEqual(val('Warlord of Night: R1 / / R3 Y2 R4 R4 R4'), [5, 5]);
  CARDS.filter((c) => c.faction === 'warlord').forEach((c) => c.tracks.forEach((tr) => tr.slots.forEach((sl, i) => {
    assert.ok(sl.fx.length, `${c.name}: space ${i + 1} gives a benefit`); assert.ok(!sl.s && !sl.g, `${c.name}: space ${i + 1} costs nothing`);
  })));
  // it can be attacked both ways
  g = rig({ units: ['Sir Aldric: R1', 'Aldwin: B1'], rival: ['Warlord of Iron: R1'] });
  assert.deepEqual([E.targets(g.st, g.p, 'attack').length, E.targets(g.st, g.p, 'spell').length], [1, 1]);
});

test('end of an Age: Legacy Glory for cards retired in it, Veteran Glory for survivors', () => {
  const g = rig({ dice: '', units: ['Sir Godfrey: R1 R1 R1', 'Tremor-9: R1 R1 R1', 'Aldwin: B1 B1 B1', 'Selene: '] }), p = g.p;
  p.retired = ['Sir Aldric', 'Dame Evelyne', 'Garrik', 'Sir Baldwin'].map((n) => find(n).id); p.retired.forEach((id, i) => { p.retiredIn[id] = i === 3 ? 1 : 2; });
  g.st.age = 2; g.st.round = 8; end(g.st);
  assert.equal(p.retired.length, 5, 'Selene retires in Age II, whatever her own Age'); assert.equal(p.retiredIn[find('Selene').id], 2);
  const legacy = 4, veteran = 2 + 3 + 2; // four commons; a Knight, a Machine and a Mage in Age II
  assert.equal(E.promised(g.st, p), legacy + veteran); end(g.st);
  assert.equal(g.st.age, 3); assert.equal(p.glory, 10 + legacy + veteran, 'by the kind of card, not by its Glory');
  assert.deepEqual(g.st.reports.pop().sides[0].rows, [['Legacy Glory', legacy], ['Veteran Glory', veteran]]);
  assert.equal(p.gloryFrom['Legacy Glory'], legacy); assert.equal(p.units.length, 3, 'survivors go on');
});

test('a card gives its Glory when it is summoned, and its owner loses it when it is defeated', () => {
  let g = rig({ dice: 'R4 R3', hand: ['Sir Aldric'], glory: 5 }), card = find('Sir Aldric'); g.p.glory = 5; g.st.phase = 2;
  assert.equal(card.summonValue, 7); assert.ok(act(g.st, 'summon', card.id, { dice: g.ids }).ok); assert.equal(g.p.glory, 5 + card.glory); assert.equal(g.p.gloryFrom['Summoned cards'], card.glory);
  g = rig({ units: ['Sir Aldric: R1 / R1'], rival: ['Sir Baldwin: R1'] }); g.q.glory = 0; const p0 = g.p.glory;
  assert.ok(act(g.st, 'attack', g.p.units[0].id, { target: g.q.units[0].id }).ok);
  assert.equal(g.q.glory, -find('Sir Baldwin').glory, 'it can go below 0'); assert.equal(g.p.glory, p0 - (g.p.units.length ? 0 : find('Sir Aldric').glory), 'the trophy counts only at the end');
  assert.deepEqual([1, 2, 3].map((age) => ['Sir Aldric', 'Tremor-9', 'Warlord of Iron'].map((n) => E.veteran({ age }, find(n).id))), [[1, 2, 3], [2, 3, 4], [3, 4, 5]]);
});

test('end of the game: 1 Glory for each Strength, and Battle Glory', () => {
  const g = rig({}), T = ['Sir Mortain', 'Sir Aldric', 'Bloodfang', 'Warlord of Souls'].map((n) => find(n)), [k1, k2, b, w] = T.map((c) => c.age);
  g.st.age = 3; g.st.round = 8; g.p.trophies = T.map((c) => c.id); g.p.strength = 7; g.q.strength = 4;
  const battle = k1 + k2 + b + w; // the two Knights are from different Ages: they do not count together
  assert.equal(E.battleGlory({ trophies: ['Sir Aldric', 'Dame Evelyne', 'Sir Baldwin', 'Sir Draven', 'Dame Seraphina'].map((n) => find(n).id) }), 17, '3 x 3 x 1 + 2 x 2 x 2');
  assert.equal(E.battleGlory(g.p), battle); end(g.st); end(g.st);
  assert.equal(g.st.status, 'over'); assert.equal(g.p.glory, 10 + 7 + battle); assert.equal(g.q.glory, 10 + 4); assert.equal(g.st.winner, 0);
});

test('Strength above the maximum becomes Glory, one for one', () => {
  const mage = E.DATA.CARDS.find((c) => c.age === 1 && c.reserve && c.reserveFx.some((f) => f.t === 'strength'));
  const g = rig({ dice: 'R1', market: [mage.name] }), p = g.p; p.glory = 5; p.strength = E.CFG.maxStrength;
  assert.ok(act(g.st, 'reserve', mage.id, { dice: [g.ids[0]] }).ok);
  assert.equal(p.strength, E.CFG.maxStrength, 'Strength stays at its maximum');
  assert.equal(p.glory, 5 - mage.reserve.glory + E.CFG.gloryPerExtraStrength, 'the extra point became Glory'); assert.equal(p.gloryFrom['Extra Strength'], 1);
});

test('free actions: the two exchanges, at any step of your own turn', () => {
  const g = rig({ dice: 'R1 R1' }), { st, p } = g, go = (kind, o = {}) => E.apply(st, { type: 'trade', kind, ...o });
  p.free = dice('B1 B1'); st.phase = 4;
  assert.ok(go('strength').ok); assert.deepEqual([p.glory, p.strength], [8, 11]);
  assert.ok(!go('die').ok, 'a colour is needed'); assert.ok(go('die', { color: 'Y' }).ok); assert.equal(p.strength, 10); assert.deepEqual(p.free.map((d) => d.c), ['B', 'B', 'Y']);
  assert.ok(!go('glory', { color: 'B' }).ok, 'removed'); assert.ok(!go('reroll', { die: g.ids[0] }).ok, 'removed'); assert.equal(st.phase, 4, 'the step goes on');
  assert.ok(go('strength').ok, 'as often as you like'); assert.ok(go('die', { color: 'R' }).ok);
  E.CFG.tradesPerTurn = 1; assert.match(go('strength').error, /already used this free action/, 'the limit in the config still works'); E.CFG.tradesPerTurn = 0;
  st.traded = {}; p.glory = 1; assert.match(go('strength').error, /Costs 2 Glory/);
  p.strength = 1; assert.match(go('die', { color: 'R' }).error, /none left you lose/); p.glory = 9; p.strength = 30; assert.ok(!go('strength').ok);
  st.pending.push({ t: 'gain', p: 0 }); assert.match(go('die', { color: 'R' }).error, /Finish the effect/);
});

test('rolling: each die that does not fit in the active pool goes back to the common pool', () => {
  const g = rig({ dice: 'R1 R1 R1 R1 R1' }); g.st.phase = 0; g.p.free = dice('R1 R1 R1 B1');
  E.apply(g.st, { type: 'nextPhase' }); assert.equal(g.p.dice.length, 7); assert.equal(g.p.glory, 10, 'no Glory for it'); assert.equal(g.p.free.length, 0);
});

test('Age Fates: one in round 1 and one in round 5; the slot shows the line of the Age', () => {
  const { AGE_CARDS, AGE_BONUSES } = E.DATA, type = (id) => AGE_BONUSES.find((b) => b.id === id).type;
  AGE_CARDS.forEach((c) => assert.equal(new Set(c.lines.map(type)).size, 3, 'one of each type'));
  assert.equal(new Set(AGE_CARDS.flatMap((c) => c.lines)).size, 36); assert.equal(new Set(AGE_CARDS.slice(0, 6).map((c) => c.lines.map(type).join())).size, 6, 'every order');
  const st = E.newGame({ seed: 4 }), seen = [], turn = () => { if (!st.phase) E.apply(st, { type: 'nextPhase' }); st.reports = []; while (st.pending.length) E.apply(st, { type: 'choose', skip: true }); end(st); };
  for (let a = 1; a <= 3; a++) for (let r = 1; r <= 8; r++) {
    assert.equal(st.bonuses.length, r < 5 ? 1 : 2); st.bonuses.forEach((b) => assert.equal(b.id, AGE_CARDS.find((c) => c.id === b.card).lines[a - 1]));
    if (r === 8) seen.push(...st.bonuses.map((b) => b.card)); turn(); turn();
  }
  assert.equal(new Set(seen).size, 6, 'never the same card twice');
});

test('Age Fate lines: Edicts, Challenges and Achievements', () => {
  const on = (o, ...ids) => { const g = rig(o); g.st.bonuses = ids.map((id) => ({ id, card: 'x', claimed: null, base: g.st.players.map((p) => [p.summoned.length, p.trophies.length]) })); return g; };
  let g = on({ dice: 'R6 R4 B3', hand: ['Bloodfang'] }, 'banners', 'crowns', 'gates'); const plain = rig({ dice: 'R6 R4 B3', hand: ['Bloodfang'] });
  [g, plain].forEach((x) => act(x.st, 'summon', x.p.hand[0], { dice: x.ids }));
  assert.equal(g.p.strength, plain.p.strength + 1); assert.equal(g.p.glory, plain.p.glory + 3); assert.ok(g.st.pending.some((q) => q.t === 'gain'));
  g = on({ units: ['Sir Aldric: R1 / R1'], rival: ['Sir Baldwin: R1'], rivalDice: '' }, 'war', 'lastwar', 'blood'); act(g.st, 'attack', g.p.units[0].id, { target: g.q.units[0].id });
  assert.equal(g.p.glory, 10 + 2 + 4 + 8 - (g.p.units.length ? 0 : find('Sir Aldric').glory), 'two Edicts and the Challenge'); assert.equal(g.st.bonuses[2].claimed, 0);
  g = on({ dice: 'Y1 B3 B4', units: ['Garrik: Y1', 'Aldwin: B1'], rivalDice: '' }, 'forge', 'sorcery', 'harvest');
  act(g.st, 'activate', g.p.units[0].id, { track: 1, dice: [g.ids[0]] }); assert.equal(g.p.strength, 11);
  act(g.st, 'activate', g.p.units[1].id, { track: 0, dice: g.ids.slice(1) }); assert.equal(g.p.strength, 12);
  g = on({ units: ['Borin: '] }, 'veterans'); end(g.st); assert.equal(g.p.glory, 12);
  g = on({ dice: '', rivalDice: '', units: ['Sir Aldric: R1 R1 R1', 'Aldwin: B1 B1 B1', 'Garrik: Y1 Y1 Y1'], rival: ['Selene: B1 B1 B1'] }, 'powers', 'legion', 'guilds'); g.st.round = 8; end(g.st); assert.equal(g.p.glory, 18, 'claimed once');
  end(g.st); assert.equal(g.p.glory, 18 + 8 + 8 + 3, 'and Veteran Glory for three commons'); assert.equal(g.q.glory, 10 + 1);
});

// three or four players, player 0 to move; units: the cards of players 1, 2 and 3
function table(n, units = [], mine = []) {
  const st = E.newGame({ seed: 1, first: 0, count: n });
  st.bonuses = []; st.players.forEach((p, i) => { p.strength = 10; p.glory = 10; p.marks = [19, 9]; p.units = (i ? units[i - 1] || [] : mine).map(unit); });
  E.apply(st, { type: 'nextPhase' }); st.players.forEach((p) => { p.dice = []; p.free = []; });
  return st;
}
const pass = (st) => { while (st.pending.length) assert.ok(E.apply(st, { type: 'choose', skip: true }).ok); };

test('2, 3 and 4 players: 5, 4 and 3 cards, and one more for each next turn', () => {
  for (const n of [2, 3, 4]) {
    const st = E.newGame({ seed: 3, first: n - 1, count: n }), order = [], market = [];
    for (let i = 0; i < n; i++) { order.push(st.current); market.push(st.market.length); assert.equal(st.turnOfRound, i); assert.ok(E.apply(st, { type: 'nextPhase' }).ok); assert.ok(E.apply(st, { type: 'endTurn' }).ok); pass(st); }
    assert.deepEqual(order, Array.from({ length: n }, (_, i) => (n - 1 + i) % n), 'clockwise');
    assert.deepEqual(market, Array.from({ length: n }, (_, i) => 7 - n + i)); assert.equal(st.round, 2); assert.equal(st.deck.length, 48 - 6 - (7 - n));
  }
  assert.equal(E.newGame({ seed: 1 }).players.length, 2); assert.equal(E.newGame({ seed: 1, count: 9 }).players.length, 4);
});

test('4 players: the order follows the Glory track, each stack from top to bottom', () => {
  const next = (glory, first, at) => {
    const st = table(4); st.first = first; st.current = (first + 3) % 4; st.turnOfRound = 3; st.players.forEach((p, i) => { p.glory = glory[i]; p.at = at[i]; });
    assert.ok(E.apply(st, { type: 'endTurn' }).ok); pass(st); const seats = E.order(st).map((p) => p.index), played = [];
    for (let i = 0; i < 4; i++) { played.push(st.current); E.apply(st, { type: 'nextPhase' }); assert.ok(E.apply(st, { type: 'endTurn' }).ok); pass(st); }
    assert.deepEqual(played, seats, 'and they play in this order'); return seats.join('');
  };
  assert.equal(next([7, 6, 1, 4], 0, [1, 2, 3, 4]), '2310'); assert.equal(next([1, 6, 1, 4], 0, [1, 2, 3, 4]), '2031'); assert.equal(next([1, 6, 1, 4], 2, [3, 2, 1, 4]), '0231');
  assert.equal(next([5, 5, 5, 5], 3, [2, 4, 1, 3]), '1302'); assert.equal(next([1, 9, 9, 9], 0, [9, 1, 3, 2]), '0231', 'the stack counts for the later places too');
});

test('Glory track: a disc that moves lands on top of the stack; old saves without a stack still work', () => {
  const st = E.newGame({ seed: 1, first: 2, count: 4 }); assert.equal(E.track(st).map((p) => p.index).join(''), '2301', 'at the start the first player is on top');
  const g = rig({ units: ['Borin: '] }); g.p.glory = 10; g.q.glory = 12; g.q.at = 50; g.st.moved = 50; g.st.bonuses = [{ id: 'veterans', card: 'x', claimed: null, base: [] }]; end(g.st);
  assert.equal(g.p.glory, 12); assert.deepEqual(E.track(g.st), [g.p, g.q], 'player 1 came later and lies on top');
  const old = table(4); delete old.seq; delete old.moved; old.players.forEach((p) => { delete p.at; p.glory = 5; });
  for (let i = 0; i < 4; i++) { assert.ok(E.apply(old, { type: 'endTurn' }).ok || (E.apply(old, { type: 'nextPhase' }), E.apply(old, { type: 'endTurn' })).ok); pass(old); }
  assert.equal(old.round, 2); assert.equal(old.seq.length, 4);
});

test('4 players: each attacking card chooses its target among all rivals', () => {
  const st = table(4, [['Sir Baldwin: R1'], ['Selene: B1'], ['Sir Baldwin: R1 / R2']], ['Sir Aldric: R1 / R1', 'Bloodfang: R1']), [me, a, b, c] = st.players;
  c.units[0].id = CARDS.find((x) => x.faction === 'knight' && x.id !== a.units[0].id && x.id !== me.units[0].id).id;
  assert.deepEqual(E.aims(st, me, 'attack'), [a.units[0].id, 'player2', c.units[0].id], 'player 2 has only a Mage');
  assert.deepEqual(E.aims(st, me, 'spell'), ['player1', b.units[0].id, 'player3']);
  assert.match(chk(st, { type: 'attack', id: me.units[0].id, target: 'player1' }).error, /warrior to defend/);
  assert.equal(chk(st, { type: 'attack', id: me.units[0].id, target: 'player0' }).ok, false, 'not yourself');
  assert.equal(chk(st, { type: 'attack', id: me.units[0].id, target: 'player' }).ok, false);
  assert.ok(act(st, 'attack', me.units[0].id, { target: 'player2' }).ok); pass(st);
  assert.deepEqual(st.players.map((p) => p.strength), [10, 10, 8, 10]);
  const id = a.units[0].id; assert.ok(act(st, 'attack', me.units[1].id, { target: id }).ok); pass(st);
  assert.ok(!E.unitOf(a, id), 'another card, another rival'); assert.ok(me.trophies.includes(id)); assert.equal(st.reports.at(-1).foe, 1);
});

test('4 players: only the attacked player answers; the others are asked at the end of the turn', () => {
  const st = table(3, [['Aldwin: B1 B1'], ['Selene: B1 B1']], ['Sir Aldric: R1 R1 / R1']);
  st.players.slice(1).forEach((p) => { p.dice = dice('B1 B2 B3 B4 B5 B6'); });
  assert.ok(act(st, 'attack', st.players[0].units[0].id, { target: 'player2' }).ok);
  const asked = () => st.pending.filter((q) => q.t === 'react').map((q) => q.p);
  assert.deepEqual(asked(), [2]);
  pass(st); assert.ok(E.apply(st, { type: 'endTurn' }).ok);
  assert.deepEqual(asked(), [1], 'nobody twice');
});

test('3 players: 0 Strength puts a player out, the others go on, the last one standing wins', () => {
  const st = table(3, [], ['Sir Aldric: R1 R1 / R1', 'Bloodfang: R1 R1']), [me, a, b] = st.players, deck = st.deck.length;
  a.strength = 1; a.glory = 90; b.strength = 1; a.hand = [find('Borin').id];
  assert.ok(act(st, 'attack', me.units[0].id, { target: 'player1' }).ok); pass(st);
  assert.equal(st.status, 'playing'); assert.ok(a.out); assert.deepEqual([a.hand, a.units, a.gone], [[], [], [find('Borin').id]]);
  assert.deepEqual(E.aims(st, me, 'attack'), ['player2'], 'nobody can attack them now');
  const late = JSON.parse(JSON.stringify(st));
  assert.ok(E.apply(st, { type: 'endTurn' }).ok); pass(st);
  assert.equal(st.current, 2, 'their turn is passed over'); assert.equal(st.deck.length, deck - 2, 'its card is still dealt');
  assert.ok(E.apply(st, { type: 'endTurn' }).ok); pass(st);
  assert.equal(st.round, 2); assert.notEqual(st.first, 1, 'the least Glory, but out'); assert.equal(st.market.length, 5, 'two players are left');
  assert.ok(act(late, 'attack', late.players[0].units[1].id, { target: 'player2' }).ok); pass(late);
  assert.equal(late.status, 'over'); assert.equal(late.winner, 0);
});

test('3 players: after Age III a player who is out cannot win', () => {
  const st = table(3); st.age = 3; st.round = 8; st.current = 2; st.turnOfRound = 2; st.players[1].out = 1; st.players[1].glory = 99; st.players[2].glory = 20;
  assert.ok(E.apply(st, { type: 'endTurn' }).ok); pass(st);
  assert.equal(st.status, 'over'); assert.equal(st.winner, 2);
});

test('the Computer sees what setting a die is good for', () => {
  const g = rig({ dice: 'B1 B1', units: ['Aldwin: B1 B1'], rival: ['Sir Aldric: R1'], rivalDice: '' }), u = g.p.units[0]; // a Mage whose Spell needs 2 dice with an exact sum; 1 + 1 is too low
  g.st.phase = 3; g.st.pending = [{ t: 'set', p: 0, src: u.id, c: 'B' }];
  const a = require('../js/bot.js').next(g.st), sum = find('Aldwin').tracks[0].groups[0].sum;
  assert.equal(a.type, 'choose'); assert.equal(a.value, sum - 1, 'the other die is a 1');
});

test('the Computer counts Edicts, Challenges and Achievements', () => {
  const set = (g, ...ids) => { g.st.bonuses = ids.map((id) => ({ id, card: 'x', claimed: null, base: g.st.players.map((p) => [p.summoned.length, p.trophies.length]) })); return g; };
  const net = (o, type, ids, prep = () => {}) => { const g = set(rig(o), ...ids); prep(g); g.st.phase = PHASE[type]; return Bot.suggest(g.st, type, type === 'summon' ? g.p.hand[0] : g.p.units[0].id, 1)[0].net; };
  const beast = { dice: 'R6 R4 B3', hand: ['Bloodfang'], rivalDice: '' }, fight = { units: ['Sir Aldric: R1 R1 / R1 R1 / R1'], rival: ['Sir Baldwin: R1'], rivalDice: '', dice: '' };
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
  near(net(beast, 'summon', ['crowns']) - net(beast, 'summon', []), 3);
  near(net(fight, 'attack', ['war']) - net(fight, 'attack', []), 2);
  near(net(fight, 'attack', ['blood']) - net(fight, 'attack', []), 8); // completes the Challenge
  near(net(fight, 'attack', ['blood'], (g) => { g.st.bonuses[0].claimed = 1; }) - net(fight, 'attack', []), 0); // somebody else was first
  const last = (g) => { g.st.round = 8; }, early = (g) => { g.st.round = 2; };
  assert.ok(net(fight, 'attack', ['conquerors'], last) > net(fight, 'attack', [], last) + 1); near(net(fight, 'attack', ['conquerors'], early), net(fight, 'attack', [], early));
});

test('player order of the round: clockwise from the first player, without players who are out', () => {
  const st = E.newGame({ seed: 1, first: 2, count: 4 }), ids = () => E.order(st).map((p) => p.index);
  assert.deepEqual(ids(), [2, 3, 0, 1]); st.players[3].out = 101; assert.deepEqual(ids(), [2, 3, 0, 1], 'still shown in this round'); st.round = 2; assert.deepEqual(ids(), [2, 0, 1]);
});

test('Construct: several dice at once give every printed benefit, and what is not asked is reported', () => {
  const kinds = (fx) => fx.flatMap((f) => (f.t === 'gain' ? [...f.dice].map(() => 'die') : [f.t])).sort().join();
  CARDS.filter((c) => c.faction === 'engineer').forEach((c) => {
    const i = c.tracks.findIndex((t) => t.kind.includes('construct')), slots = c.tracks[i].slots;
    for (let first = 0; first < 6; first++) for (let n = 1; first + n <= 6; n++) {
      const { st, p } = rig({}); p.glory = 30; p.free = []; p.units = [{ id: c.id, summon: dice('R1 R1'), tracks: c.tracks.map(() => Array(6).fill(null)), attacks: 0 }];
      for (let k = 0; k < first; k++) p.units[0].tracks[i][k] = dice('Y' + (1 + k % 2))[0];
      p.dice = Array.from({ length: n }, (_, k) => dice('Y' + (1 + (first + k) % 2))[0]); const max = JSON.stringify(p.maxDice);
      assert.ok(act(st, 'activate', c.id, { track: i, dice: p.dice.map((d) => d.id) }).ok);
      const got = [], want = slots.slice(first, first + n).flatMap((s) => s.fx), fixed = want.filter((f) => f.t === 'gain').flatMap((f) => [...f.dice]).filter((x) => x !== '*').join('');
      assert.equal(st.receipt ? st.receipt.got : '', fixed, c.name);
      if (JSON.stringify(p.maxDice) !== max) got.push('max');
      while (st.pending.length) { const q = st.pending[0]; if (q.t === 'gain') E.apply(st, { type: 'choose', color: 'B' }); else { got.push(q.t); E.apply(st, { type: 'choose', skip: true }); } }
      p.free.forEach(() => got.push('die'));
      assert.equal(got.sort().join(), kinds(want), `${c.name}, ${n} dice from space ${first + 1}`);
    }
  });
});

test('free action: discard a card for 1 die per Age, in the colours of its recruit cost', () => {
  for (const c of CARDS) { const x = E.refund(c); assert.equal(x.n, c.age); assert.ok(x.n <= c.recruit.length, 'never more than the card costs'); }
  const bear = CARDS.find((c) => c.age === 3 && c.faction === 'beast'), worker = CARDS.find((c) => c.age === 1 && c.faction === 'worker'), knight = CARDS.find((c) => c.age === 3 && c.faction === 'knight');
  const { st, p } = rig({ dice: '' }), go = (id) => E.apply(st, { type: 'trade', kind: 'card', id }); p.free = [];
  assert.match(go().error, /no cards/); p.hand = [knight.id, bear.id]; assert.match(go(worker.id).error, /in your hand/);
  assert.ok(go(knight.id).ok); assert.deepEqual(p.free.map((d) => d.c), ['R', 'R', 'R']); assert.deepEqual(p.hand, [bear.id]); assert.ok(st.discard.includes(knight.id)); assert.equal(st.receipt.got, 'RRR');
  p.free = [];
  assert.ok(go(bear.id).ok); assert.equal(st.pending.length, 3);
  assert.ok(!E.apply(st, { type: 'choose', color: 'Y' }).ok, 'not a colour of its cost'); for (const color of ['R', 'B', 'B']) assert.ok(E.apply(st, { type: 'choose', color }).ok);
  assert.deepEqual(p.free.map((d) => d.c), ['R', 'B', 'B']); assert.equal(st.pending.length, 0);
});

test('a defeated player also gets a total Glory score, but cannot win with it', () => {
  const st = table(3, [], ['Sir Aldric: R1 R1 / R1', 'Bloodfang: R1 R1']), [me, a, b] = st.players;
  a.strength = 1; a.glory = 90; b.strength = 1; a.units = [unit('Sir Baldwin: ')]; a.units = []; a.trophies = [find('Borin').id];
  assert.ok(act(st, 'attack', me.units[0].id, { target: 'player1' }).ok); pass(st);
  const total = 90 + 1; // one trophy of Age I
  assert.equal(st.reports.at(-1).sides[0].total, total); assert.equal(a.tally.total, total); assert.equal(a.glory, 90);
  assert.ok(act(st, 'attack', me.units[1].id, { target: 'player2' }).ok); pass(st);
  const r = st.reports.at(-1); assert.ok(r.final); assert.equal(st.winner, 0); assert.deepEqual(r.sides.map((s) => s.total), [10 + me.strength + me.units.reduce((n, u) => n + E.veteran(st, u.id), 0), total, 10]);
});

test('full games: no die is in two places, 48 turns, decks run out, save/load is exact', async () => {
  const { Worker } = require('node:worker_threads');
  let next = 0; // 60 games; each of 20 threads takes the next one when it is ready
  const game = (from) => new Promise((ok, fail) => { new Worker(path.join(__dirname, 'games.js'), { workerData: { from, to: from + 1 } }).on('error', fail).on('exit', ok); });
  await Promise.all(Array.from({ length: 20 }, async () => { while (next < 60) await game(next++); }));
});
