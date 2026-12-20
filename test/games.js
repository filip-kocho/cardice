// plays full computer-against-computer games and checks every position; started by engine.test.js, several at once
const assert = require('node:assert'), { workerData: { from, to } } = require('node:worker_threads');
const E = require('../js/engine.js'), Bot = require('../js/bot.js');
for (let seed = from; seed < to; seed++) {
  const st = E.newGame({ seed }), seen = new Set();
  let steps = 0;
  while (st.status === 'playing') {
    seen.add(`${st.age}.${st.round}.${st.turnOfRound}`);
    const a = Bot.next(st), copy = seed < 4 && JSON.parse(JSON.stringify(st));
    const r = E.apply(st, a); assert.ok(r.ok, JSON.stringify(a) + r.error);
    if (copy) { E.apply(copy, a); assert.deepEqual(JSON.parse(JSON.stringify(st)), copy); }
    if (st.round === 8 && st.turnOfRound === 1) assert.equal(st.deck.length, 0);
    const ids = st.players.flatMap((p) => [...p.dice, ...p.free, ...p.units.flatMap(E.cardDice)].map((d) => d.id));
    assert.equal(new Set(ids).size, ids.length, 'a die is in two places');
    const cards = st.players.flatMap((p) => [...p.hand, ...p.reserved, ...p.units.map((u) => u.id), ...p.retired, ...p.trophies]);
    assert.equal(new Set(cards).size, cards.length, 'a card is in two places');
    st.players.forEach((p) => {
      assert.ok(p.strength >= 0 && p.strength <= 30);
      E.COLORS.forEach((c) => assert.ok(p.dice.filter((d) => d.c === c).length <= p.maxDice[c]));
      Object.values(p.tokens).forEach((t) => assert.ok(t >= 0));
      [...p.dice, ...p.units.flatMap(E.cardDice)].forEach((d) => assert.ok(d.v >= 1 && d.v <= 6));
      assert.equal(Object.values(p.gloryFrom).reduce((x, y) => x + y, 0), p.glory);
    });
    assert.ok(++steps < 4000, 'endless game');
  }
  assert.equal(seen.size, 48);
}
