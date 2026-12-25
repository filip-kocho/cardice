// node --test test/tutorial.test.js : plays every lesson of the tutorial, move by move
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js');
const L = require('../js/lessons.js');

for (const lesson of L.LESSONS) {
  test(`lesson: ${lesson.title}`, () => {
    let G = null;
    lesson.steps.forEach((s, i) => {
      const at = `step ${i + 1} (${s.t})`;
      if (s.set) G = L.rig(s.set);
      assert.ok(G, `${at}: no position`);
      if (s.quiz) assert.ok(s.quiz.a[s.quiz.ok] && s.quiz.why, `${at}: quiz without an answer`);
      if (s.tap) assert.ok(JSON.stringify(G).includes(L.find(s.tap).id), `${at}: card is not on the table`);
      if (s.report) { assert.ok(G.reports.length, `${at}: no window to close`); G.reports.shift(); assert.equal(G.reports.length, 0, `${at}: more than one window`); }
      else if (!s.free) assert.ok(!s.do || !G.reports.length, `${at}: a window is still open`);
      if (s.free) return;
      for (const w of s.foe || (s.do ? [s.do] : [])) {
        const a = L.resolve(G, w);
        L.fortune(G, s);
        assert.ok(L.matches(G, w, a), `${at}: the lesson refuses its own move`);
        const r = E.apply(G, a);
        assert.ok(r.ok, `${at}: ${r.error}`);
      }
      if (s.ok) assert.ok(s.ok(G), `${at}: not the result the words promise. ${JSON.stringify({ phase: G.phase, pending: G.pending, reports: G.reports.map((r) => [r.type, r.sides && r.sides.map((x) => [x.rows, x.total])]), me: { ...G.players[0], units: G.players[0].units.map((u) => [u.id, u.summon.length]) }, foe: G.players[1].strength })}`);
      const next = lesson.steps[i + 1];
      if (s.do && G.pending.length) assert.ok(next && !next.set && next.do, `${at}: a choice waits, but the lesson goes on (${JSON.stringify(G.pending)})`);
      if (G.reports.length) assert.ok(next && (next.report || s.foe), `${at}: a window opens, but the next step does not speak about it`);
    });
  });
}

test('a lesson refuses other moves than the one it teaches', () => {
  const G = L.rig(L.LESSONS.find((x) => x.id === 'summon').steps[0].set), want = { type: 'summon', card: 'Sir Aldric', dice: 'R3 R4' }, a = L.resolve(G, want);
  assert.ok(L.matches(G, want, a));
  assert.ok(!L.matches(G, want, { ...a, dice: a.dice.slice(0, 1) }));
  assert.ok(!L.matches(G, want, { type: 'nextPhase' }));
});
