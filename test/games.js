// plays full computer-against-computer games and checks every position; started by engine.test.js, several at once
const assert = require('node:assert'), { workerData: { from, to } } = require('node:worker_threads');
const E = require('../js/engine.js'), Bot = require('../js/bot.js');
for (let seed = from; seed < to; seed++) {
  const n = 2 + (seed % 5 ? 0 : 1 + (seed / 5) % 2); // every fifth game has three or four players
  const st = E.newGame({ seed, count: n }), seen = new Set();
  let steps = 0;
  while (st.status === 'playing') {
    if (seed % 2) st.players.forEach((p) => { if (p.strength < 10) p.strength = 10; }); // every other game is kept alive, so that all three Ages are played
    seen.add(`${st.age}.${st.round}.${st.turnOfRound}`);
    const a = Bot.next(st), copy = seed % 3 === 0 && seed < 12 && JSON.parse(JSON.stringify(st));
    const r = E.apply(st, a); assert.ok(r.ok, JSON.stringify(a) + r.error);
    if (copy) { E.apply(copy, a); assert.deepEqual(JSON.parse(JSON.stringify(st)), JSON.parse(JSON.stringify(copy))); } // as they would be saved
    assert.equal(st.players.length, n);
    if (st.round === 8 && st.turnOfRound === st.turns - 1) assert.equal(st.deck.length, 0, 'eight rounds use all 48 cards');
    const ids = st.players.flatMap((p) => [...p.dice, ...p.free, ...p.units.flatMap(E.cardDice)].map((d) => d.id));
    assert.equal(new Set(ids).size, ids.length, 'a die is in two places');
    const cards = st.players.flatMap((p) => [...p.hand, ...p.reserved, ...p.units.map((u) => u.id), ...p.retired, ...p.trophies, ...(p.gone || [])]).concat(st.market, st.deck, st.discard);
    assert.equal(new Set(cards).size, cards.length, 'a card is in two places'); assert.equal(cards.length, 48 * st.age, 'no card is lost');
    st.players.forEach((p) => {
      assert.ok(p.strength <= 30 && p.glory >= (p.gloryFrom["Defeated cards"] || 0) && (p.strength > 0 || p.out || st.fallen === p.index));
      E.COLORS.forEach((c) => assert.ok(p.dice.filter((d) => d.c === c).length <= p.maxDice[c]));
      [...p.dice, ...p.units.flatMap(E.cardDice)].forEach((d) => assert.ok(d.v >= 1 && d.v <= 6));
      assert.equal(Object.values(p.gloryFrom).reduce((x, y) => x + y, 0), p.glory);
    });
    assert.ok(++steps < 2500 * n, 'endless game');
  }
  if (seed % 2 && st.fallen === undefined) assert.equal(st.age, 3);
  if (st.fallen === undefined) assert.ok(st.players.some((p) => p.out) ? seen.size > 47 : seen.size === 24 * n); else assert.equal(st.players[st.fallen].strength, 0);
}
