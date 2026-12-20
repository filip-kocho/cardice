// node test/balance.js [games] [first seed]    computer-vs-computer statistics for tuning js/config.js
const E = require('../js/engine.js'), Bot = require('../js/bot.js');
Object.assign(E.CFG, JSON.parse(process.env.RULES || '{}')); // try other rules without editing config.js
Object.assign(Bot.TUNE, JSON.parse(process.env.TUNE || '{}'));
const N = +process.argv[2] || 100, S0 = +process.argv[3] || 0, { byId } = E.DATA;
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0), r = (x) => Math.round(x * 10) / 10;
const per = () => ({ 1: [], 2: [], 3: [] });
const win = [], lose = [], from = {}, owned = per(), pool = per(), inPlay = per(), str = per(), summoned = {}, acts = {}, battles = { attack: [0, 0], spell: [0, 0] };
let fallen = [], first = 0, draws = 0, idle = 0, turns = 0, broke = 0, steps = 0;
for (let s = 0; s < N; s++) {
  const st = E.newGame({ seed: (S0 + s) * 7 + 1, first: 0 });
  let did = 0;
  while (st.status === 'playing') {
    const p = st.players[st.current], a = Bot.next(st), n = st.pending.length && st.pending[0].t;
    if (a.type === 'endTurn') {
      turns++; if (!did) idle++; did = 0;
      const all = E.COLORS.reduce((x, c) => x + E.owned(p, c), 0);
      owned[st.age].push(all); pool[st.age].push(p.dice.length); inPlay[st.age].push(p.units.length); if (st.round === 8) str[st.age].push(p.strength);
      if (all < 3) broke++;
    } else if (!['choose', 'nextPhase', 'trade'].includes(a.type)) did++;
    const k = a.type === 'choose' ? `${n}${a.skip ? ' (skip)' : ''}` : a.type === 'activate' && a.strike ? 'strike' : a.type === 'trade' ? 'trade ' + a.kind : a.type; acts[k] = (acts[k] || 0) + 1;
    if (a.type === 'summon') { const f = byId[a.id].faction; summoned[f] = (summoned[f] || 0) + 1; }
    const res = E.apply(st, a); if (!res.ok) throw new Error(JSON.stringify(a) + res.error);
    st.reports.splice(0).forEach((x) => { if (x.type === 'battle') { battles[x.how][0]++; if (x.dead) battles[x.how][1]++; } });
    if (++steps > N * 4000) throw new Error('endless');
  }
  st.players.forEach((p, i) => {
    (st.winner === i ? win : lose).push(p.glory);
    Object.entries(p.gloryFrom).forEach(([k, v]) => { from[k] = (from[k] || 0) + v / (2 * N); });
  });
  if (st.fallen !== undefined) fallen.push(st.age);
  if (st.winner === 0) first++; if (st.winner === null) draws++;
}
const ages = (o) => [1, 2, 3].map((a) => r(avg(o[a]))).join(' / '), each = (o, d = N) => Object.entries(o).map(([k, v]) => `${k} ${r(v / d)}`).join(', ');
console.log(`games ${N}  winner ${r(avg(win))}  loser ${r(avg(lose))}  starting player wins ${r(100 * first / N)}%  draws ${draws}`);
console.log(`won by 0 Strength ${r(100 * fallen.length / N)}% (Age I ${fallen.filter((a) => a === 1).length}, II ${fallen.filter((a) => a === 2).length}, III ${fallen.filter((a) => a === 3).length})`);
console.log('Glory per player:', each(from, 1));
console.log(`by Age: dice owned ${ages(owned)}; left in pool ${ages(pool)}; cards in play ${ages(inPlay)}; Strength ${ages(str)}`);
console.log(`turns without an action ${r(100 * idle / turns)}%; turns with fewer than 3 dice owned ${r(100 * broke / turns)}%`);
console.log('summons per game:', each(summoned));
console.log('actions per game:', each(acts));
console.log(`battles per game: attacks ${r(battles.attack[0] / N)} (${r(battles.attack[1] / N)} defeats), spells ${r(battles.spell[0] / N)} (${r(battles.spell[1] / N)} defeats)`);
