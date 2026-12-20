/* Computer opponent and the "Suggest" helper.
   Sees only what a player sees and acts only through Engine.check / Engine.apply. */
(function (root) {
  const node = typeof module !== 'undefined';
  const E = node ? require('./engine.js') : root.Engine;
  const { byId, FACTIONS } = E.DATA;
  const CFG = E.CFG;
  const sum = (a) => a.reduce((x, y) => x + y, 0);

  const roundsLeft = (st) => (CFG.ages - st.age) * CFG.roundsPerAge + CFG.roundsPerAge - st.round;
  // what owning one more die is worth, and what tying one up for `turns` turns costs
  const TUNE = { die: 3, rise: 0.3, warrior: 0.35, fear: 90, guard: 2, spell: 0.5, str: 0.8, buy: 0.6 }; // found by playing the computer against itself
  const dieWorth = (st) => Math.min(CFG.timeDice === 'supply' ? TUNE.die : 3.6, TUNE.rise * roundsLeft(st));
  const spend = () => CFG.timeDice === 'supply'; // summoning dice never come back
  const useCost = (st, d, turns) => (roundsLeft(st) ? Math.min(turns, roundsLeft(st)) * 0.16 + 0.05 * d.v + 0.05 : 0.02);
  const life = (u) => u.summon.length + 1; // turns left, this one included
  const space = (p) => sum(E.COLORS.map((c) => Math.max(0, p.maxDice[c] - [...p.dice, ...p.free].filter((d) => d.c === c).length))); // dice that still fit in the active pool
  const maxAttack = (st, p) => Math.max(0, ...p.units.map((u) => E.attackOf(u)));

  // what it is worth to go from one Strength to another: the last points are precious, because 0 loses the game
  const might = (st, s) => (s <= 0 ? -1000 : (roundsLeft(st) ? TUNE.str : CFG.gloryPerStrength) * s - TUNE.fear / s);
  const pay = (st, p, n) => (n ? might(st, p.strength) - might(st, p.strength - n) : 0);

  function fxValue(st, p, f) {
    const n = f.times || 1, o = st.players[1 - p.index], w = dieWorth(st);
    switch (f.t) {
      case 'glory': return f.n * n;
      case 'strength': return might(st, Math.min(CFG.maxStrength, p.strength + f.n * n)) - might(st, p.strength);
      case 'add': return Math.max(0, ...E.addable(p, f.c).map((u) => addNet(st, p, u, f.c))) * n;
      case 'break': return E.breakable(st, p, f.c).length ? 1.2 : 0;
      case 'gain': return Math.min(f.dice.length, space(p)) * w;
      case 'time': return timeValue(st, p) * f.n * n;
      case 'payTime': return p.dice.length ? Math.max(0, timeValue(st, p) * n - w) : 0;
      case 'exchange': return Math.max(0.15, Math.min(f.get.length * n - f.give.length, space(p)) * w);
      case 'set': return 0.4;
      case 'reroll': return 0.25;
      case 'refresh': return 0.4;
      case 'max': return 0.5;
    }
    return 0;
  }
  // one more turn for a card, and a die that comes back later
  const turnWorth = (p, u) => { const c = byId[u.id]; return 0.5 + (c.income ? 1.5 * (c.income.perWorker ? E.count(p, 'worker') : c.income.dice.length) : 0) + 0.4 * E.attackOf(u) + 0.2 * E.cardDice(u).length; };
  const timeNet = (st, p, u) => (roundsLeft(st) > 1 ? 1.5 + 0.5 * dieWorth(st) - pay(st, p, E.timeCost(u).s) : 0);
  const timeValue = (st, p) => Math.max(0, ...E.timeable(p).map((u) => timeNet(st, p, u)), st.phase < 3 ? (roundsLeft(st) > 1 ? 1.2 + 0.5 * dieWorth(st) : 0) : 0);
  const addNet = (st, p, u, c) => { const x = E.spot(u, c); return (c === 'construct' ? 0.5 * dieWorth(st) : 1.2) - x.g - pay(st, p, x.s); };
  const fxTotal = (st, p, fx) => sum(fx.map((f) => fxValue(st, p, f)));

  // gain from hitting a card with `power`
  function hitValue(st, p, t, power, how, u) { // u: the card that attacks
    const o = st.players[1 - p.index];
    if (t.id === 'player') return might(st, o.strength) - might(st, o.strength - power);
    const g = E.guardOf(t, how), prize = (x, by) => (2 + E.alike(x.id, by.trophies)) * byId[x.id].glory + 0.4 * life(x) + 0.8 + (E.lineDice(x, ['attack', 'defense', 'ward']).length) * 0.4;
    if (power > g) return prize(t, p);
    if (power === g) return prize(t, p) - prize(u, o); // both fall
    return 0.4 * Math.min(power, g - CFG.printedValue);
  }
  const foes = (st, p, how) => { const ts = E.targets(st, p, how); return ts.length ? ts : [{ id: 'player' }]; };
  const bestTarget = (st, p, power, how, u) => foes(st, p, how).map((t) => ({ t, v: hitValue(st, p, t, power, how, u) })).sort((a, b) => b.v - a.v)[0];

  // every distinct legal way to add dice to an action; linked spaces are kept in rising order to avoid repeats
  function options(st, u, i, dice) {
    const track = byId[u.id].tracks[i], spaces = u.tracks[i];
    const out = [], used = new Set(), seq = [], start = E.firstFree(spaces), stops = E.stopsFor(st, u, i), max = Math.max(0, ...stops);
    const go = () => {
      if (stops.includes(seq.length) && E.trackFits(track, spaces, start, seq.map((d) => d.v))) out.push(seq.slice());
      if (seq.length >= max || out.length > 1500) return;
      const at = start + seq.length, sl = track.slots[at], prev = seq.length ? seq[seq.length - 1] : at ? spaces[at - 1] : null, seen = new Set();
      for (const d of dice) {
        const k = d.c + d.v;
        if (used.has(d) || seen.has(k)) continue;
        if (prev && sl.rel && !E.REL[sl.rel](prev.v, d.v)) continue;
        if (seq.length && !sl.rel && track.groups.some((g) => at > g.from && at <= g.to) && d.v < prev.v) continue;
        seen.add(k); used.add(d); seq.push(d); go(); seq.pop(); used.delete(d);
      }
    };
    go();
    return out;
  }

  function bestActivate(st, p, id, t) {
    const card = byId[id], track = card.tracks[t], u = E.unitOf(p, id), spaces = u.tracks[t];
    const dice = p.dice.filter((d) => E.fits(card.abilityDice, d)).sort((a, b) => a.v - b.v);
    const o = st.players[1 - p.index], turns = life(u), danger = Math.max(maxAttack(st, o), o.units.some((x) => E.hasLine(x.id, ['attack', 'spell'])) ? 2 : 1) + 1; // equal numbers defeat the card too
    const guard = CFG.printedValue + E.lineDice(u, ['defense', 'ward']).length;
    const front = !E.BACK.includes(card.faction);
    let best = null;
    options(st, u, t, dice).forEach((seq) => {
      const start = E.firstFree(spaces), plan = E.trackPlan(track, spaces, start, seq);
      if (!E.affords(p, -plan.strength, -plan.glory)) return;
      const stay = seq.filter((d, i) => track.slots[start + i].b !== 'w'), solid = seq.filter((d, i) => 'kt'.includes(track.slots[start + i].b));
      let fxv = fxTotal(st, p, plan.fx), strike = null;
      if (track.kind.includes('spell') && plan.power) {
        const b = bestTarget(st, p, plan.power, 'spell', u); // the benefits, and the attack
        fxv += b.v; strike = b.t.id;
      }
      let v = fxv;
      if (track.kind.includes('attack') && !u.attacks && solid.length) {
        const now = E.attackOf(u), a = now + solid.length, b = bestTarget(st, p, a, 'attack', u), c = now ? bestTarget(st, p, now, 'attack', u) : null;
        if (b) v += Math.max(0, b.v - (c ? Math.max(0, c.v) : 0));
        v += 0.4 * solid.length * Math.min(3, turns - 1);
      }
      if (front && track.kind.some((k) => k === 'defense' || k === 'ward') && solid.length) {
        const worth = card.glory * 2 + 0.5 * turns, cover = (x) => Math.min(1, x / danger);
        v += worth * 0.55 * (cover(guard + solid.length) - cover(guard));
      }
      if (track.kind.includes('construct')) { // progress towards the dice a construct gives
        const end = start + seq.length, next = track.slots.findIndex((s, i) => i >= end && s.fx.some((f) => f.t === 'gain'));
        if (next >= 0 && turns > 1) v += 0.35 * Math.min(track.slots[next].fx[0].dice.length, space(p)) * dieWorth(st) * seq.length / (next + 1);
      }
      v += plan.glory - pay(st, p, -plan.strength);
      const net = v - sum(seq.map((d) => (solid.includes(d) ? 0.8 * dieWorth(st) : spend() && stay.includes(d) && turns < 3 ? 0.6 * dieWorth(st) : useCost(st, d, stay.includes(d) ? turns : 1))));
      if (!best || net > best.net) best = { net, n: seq.length, action: { type: 'activate', id, track: t, dice: seq.map((d) => d.id), ...(strike ? { strike } : {}) } };
    });
    return best && E.check(st, best.action, true).ok ? best : null;
  }

  function bestAttack(st, p, u) {
    if (u.attacks >= CFG.attacksPerUnit || !E.hasLine(u.id, ['attack'])) return null;
    const base = E.attackOf(u);
    if (!base) return null;
    let best = null;
    foes(st, p, 'attack').forEach((t) => {
      const hit = hitValue(st, p, t, base, 'attack', u), net = hit ? hit + 0.1 : 0; // do not bother a card that simply holds
      if (!best || net > best.net) best = { net, n: 1, action: { type: 'attack', id: u.id, target: t.id } };
    });
    return best;
  }

  function unitValue(st, p, card, turns) { // value of having the card in play for that many turns
    const t = Math.min(turns, roundsLeft(st) + 1), w = dieWorth(st);
    let v = card.glory + 0.25 * t;
    if (card.income) { const n = card.income.perWorker ? E.count(p, 'worker') + 1 : 1; v += (t - 1) * (Math.min(card.income.dice.length * n, space(p) + 2) * w + (card.income.glory || 0) * n); }
    if (card.faction === 'engineer' && t > 1) v += 1.6 * w;
    if (card.tracks.some((x) => x.kind.includes('construct')) && card.faction !== 'engineer' && t > 1) v += w;
    if (E.hasLine(card.id, ['attack'])) v += 1.2 + TUNE.warrior * t; // it can attack every turn, even without dice
    if (E.hasLine(card.id, ['spell'])) v += TUNE.spell * t;
    ['attack', 'spell'].forEach((how) => { // someone must stand between the rival and our Strength
      if (!E.hasLine(card.id, [how === 'spell' ? 'ward' : 'defense'])) return;
      const cover = p.units.filter((u) => E.guardOf(u, how)).reduce((n, u) => Math.max(n, u.summon.length), 0), more = Math.max(0, Math.min(t, 4) - cover); // turns it protects beyond what is there
      const o = st.players[1 - p.index], threat = how === 'attack' ? maxAttack(st, o) || 0.4 : o.units.some((u) => E.hasLine(u.id, ['spell'])) ? 2 : 0.1;
      v += TUNE.guard * more * Math.min(3, pay(st, p, Math.min(threat, p.strength - 0.5)));
    });
    return v;
  }

  // cheapest dice that reach the Summon Value
  function bestSummon(st, p, id) {
    const card = byId[id], need = card.summon, m = need.length, dice = p.dice.slice().sort((a, b) => b.v - a.v);
    const target = card.summonValue - (st.bonuses.some((b) => b.id === 'masonry') ? 1 : 0);
    let best = null;
    for (let extra = 0; extra <= card.summonPenalty.length; extra++) {
      const seated = E.seat(dice, need);
      if (!seated || dice.length < m + extra) break;
      const set = [...seated.slice(0, m), ...seated.slice(m).sort((a, b) => b.v - a.v).slice(0, extra)];
      if (sum(set.map((d) => d.v)) < target) continue;
      for (let i = 0; i < set.length; i++) { // trade down to smaller dice while the total still holds
        const slack = sum(set.map((d) => d.v)) - Math.max(target, card.summonValue - 2);
        const d = dice.filter((x) => !set.includes(x) && (i >= m || E.fits(need[i], x)) && x.v < set[i].v && set[i].v - x.v <= slack).sort((a, b) => a.v - b.v)[0];
        if (d) set[i] = d;
      }
      const action = { type: 'summon', id, dice: set.map((d) => d.id) }, c = E.check(st, action, true);
      if (!c.ok) continue;
      const value = unitValue(st, p, card, set.length + 1) + fxTotal(st, p, c.plan.bonus) - pay(st, p, -c.plan.strength);
      const net = value - sum(set.map((d, i) => (spend() ? dieWorth(st) + 0.05 * d.v : useCost(st, d, set.length - i))));
      if (!best || net > best.net) best = { net, n: set.length, action };
    }
    return best;
  }

  function bestRecruit(st, p, id, greedy) {
    const card = byId[id], need = card.recruit, dice = p.dice.slice().sort((a, b) => a.v - b.v);
    const seated = E.seat(dice, need);
    if (!seated || dice.length < need.length) return null;
    const base = seated.slice(0, need.length), rest = seated.slice(need.length).sort((a, b) => a.v - b.v);
    const left = roundsLeft(st), all = E.COLORS.map((c) => E.owned(p, c));
    const ownNow = sum(all), fit = sum(E.COLORS.filter((c) => E.fits(card.summon[0], { c })).map((c) => E.owned(p, c))) - need.length;
    const now = canSummonAfter(p, card, rest);
    const odds = now ? 1 : !left ? 0 : fit < card.summon.length ? 0.05 : Math.min(0.75, Math.max(0, (Math.min(fit, 6) * 3.5 + 2) / card.summonValue - 0.4));
    const hold = p.hand.length >= 3 ? 0.2 : p.hand.length === 2 ? 0.6 : 1;
    const value = odds * hold * (unitValue(st, p, card, card.summon.length + 1) + fxTotal(st, p, E.bonusFx(p, card)) - (spend() ? card.summon.length * dieWorth(st) : 1));
    const scarce = ownNow <= 5 && !spend() ? 1.6 : 1; // a small pool is dangerous
    let best = null;
    for (let x = 0; x <= Math.min(card.recruitGlory.length, rest.length); x++) {
      if (x && !greedy) break;
      const set = [...base, ...rest.slice(0, x)], g = E.price(card.recruitGlory, 0, x);
      const net = value + g - set.length * dieWorth(st) * scarce - 0.02 * set.length;
      if (!best || net > best.net) best = { net, n: set.length, action: { type: 'recruit', id, dice: set.map((d) => d.id) } };
    }
    return best;
  }
  function canSummonAfter(p, card, rest) {
    const s = E.seat(rest.slice().sort((a, b) => b.v - a.v), card.summon);
    if (!s || rest.length < card.summon.length) return false;
    const m = card.summon.length, more = s.slice(m).slice(0, Math.min(2, card.summonPenalty.length));
    return E.pips([...s.slice(0, m), ...more]) >= card.summonValue;
  }

  function wantOf(p, c) { // how useful is one more die of this colour?
    let w = 3 - 0.45 * E.owned(p, c);
    [...p.units.map((u) => u.id), ...p.hand, ...p.hand].forEach((id) => { if (FACTIONS[byId[id].faction].dice.includes(c)) w += 0.5; });
    return w;
  }

  // ---------------------------------------------------------------- free actions of the player board
  function trade(st, p) {
    const can = (o) => { const a = { type: 'trade', ...o }; return E.check(st, a).ok ? a : null; }, s = p.strength;
    const best = E.COLORS.slice().sort((a, b) => wantOf(p, b) - wantOf(p, a));
    if (might(st, s + 1) - might(st, s) > CFG.trade.strength + 0.3) { const a = can({ kind: 'strength' }); if (a) return a; }
    if (!st.phase && roundsLeft(st)) { // a die bought now is rolled at once
      const c = best.find((x) => E.room(p, x));
      if (c && dieWorth(st) - pay(st, p, CFG.trade.die) > TUNE.buy) { const a = can({ kind: 'die', color: c }); if (a) return a; }
    }
    if (st.phase && !roundsLeft(st) && p.free.length) return can({ kind: 'glory', color: p.free[0].c }); // no more use for them
    if (st.phase === 2 && p.glory > 4) { // a low die keeps a card from being summoned
      for (const id of p.hand) {
        const need = byId[id].summon, ds = E.seat(p.dice.slice().sort((a, b) => b.v - a.v), need);
        if (!ds || ds.length < need.length || bestSummon(st, p, id)) continue;
        const low = ds.slice(0, need.length).sort((a, b) => a.v - b.v)[0];
        if (low.v <= 2 && E.pips(ds.slice(0, need.length)) + 6 - low.v >= byId[id].summonValue) return can({ kind: 'reroll', die: low.id });
      }
    }
    return null;
  }

  // ---------------------------------------------------------------- choices
  function choose(st) {
    const q = st.pending[0], p = st.players[q.p], o = st.players[1 - q.p], skip = { type: 'choose', skip: true };
    const want = (c) => wantOf(p, c);
    switch (q.t) {
      case 'gain': {
        const cs = (q.colors || E.COLORS).slice().sort((a, b) => want(b) - want(a));
        return { type: 'choose', color: cs.find((c) => E.room(p, c)) || cs[0] };
      }
      case 'time': {
        const worth = (u) => turnWorth(p, u) / life(u) - pay(st, p, E.timeCost(u).s), u = E.timeable(p).slice().sort((a, b) => worth(b) - worth(a))[0];
        return timeNet(st, p, u) > 0 || !roundsLeft(st) && !E.timeCost(u).s ? { type: 'choose', id: u.id } : skip;
      }
      case 'payTime': return timeValue(st, p) * q.times > dieWorth(st) && p.dice.length > 1 ? { type: 'choose', die: p.dice.slice().sort((a, b) => a.v - b.v || want(a.c) - want(b.c))[0].id } : skip;
      case 'add': {
        const worth = (u) => addNet(st, p, u, q.c) + 0.1 * life(u), u = E.addable(p, q.c).slice().sort((a, b) => worth(b) - worth(a))[0];
        return addNet(st, p, u, q.c) > 0 ? { type: 'choose', id: u.id } : skip;
      }
      case 'value': { // match the dice at hand
        const n = (v) => p.dice.filter((d) => d.v === v && E.fits(byId[q.id].abilityDice, d)).length;
        return { type: 'choose', value: q.vals.slice().sort((a, b) => n(b) - n(a) || b - a)[0] };
      }
      case 'refresh': { // only a full row: its dice are spent anyway
        const u = E.refreshable(p).find((x) => E.buildDice(x).length === 6 && byId[x.id].faction === 'engineer');
        return u ? { type: 'choose', id: u.id } : skip;
      }
      case 'break': {
        const front = st.pending.find((x) => x.battle || x.t === 'battle'), from = front && (front.from || (front.battle && front.battle.from));
        const us = E.breakable(st, p, q.c);
        const u = us.find((x) => x.id === from) || us.sort((a, b) => E.lineDice(b, [q.c]).pop().v - E.lineDice(a, [q.c]).pop().v)[0];
        return { type: 'choose', id: u.id };
      }
      case 'set': { const d = p.dice.filter((x) => E.fits(q.c, x)).sort((a, b) => a.v - b.v)[0]; return d.v < 6 ? { type: 'choose', die: d.id, value: 6 } : skip; }
      case 'reroll': if (q.n > 18) { // a whole colour
        const bad = E.COLORS.filter((c) => E.fits(q.c, { c })).map((c) => { const ds = p.dice.filter((d) => d.c === c); return { c, gain: 3.5 * ds.length - E.pips(ds) }; }).sort((a, b) => b.gain - a.gain)[0];
        return bad.gain > 0.5 ? { type: 'choose', color: bad.c } : skip;
      } else { const ds = p.dice.filter((x) => E.fits(q.c, x) && x.v <= 3).sort((a, b) => a.v - b.v).slice(0, q.n); return ds.length ? { type: 'choose', dice: ds.map((d) => d.id) } : skip; }
      case 'exchange': {
        const ds = p.dice.slice().sort((a, b) => want(a.c) - want(b.c) || a.v - b.v), s = E.seat(ds, [...q.give]).slice(0, q.give.length);
        const worth = (q.get.length * (q.times || 1) > q.give.length && space(p) > 0) || E.pips(s) < 3 * s.length;
        return worth ? { type: 'choose', dice: s.map((d) => d.id) } : skip;
      }
      case 'react': return react(st, p, q) || skip;
    }
    return skip;
  }
  function react(st, p, q) { // save a card, or use a quick action that is worth its Glory
    if (!q.battle) return quick(st, p);
    const b = q.battle, t = E.unitOf(p, b.target), a = E.unitOf(st.players[1 - p.index], b.from), spell = b.how === 'spell';
    if (!t) return null;
    const power = spell ? b.power : E.attackOf(a), line = spell ? 'ward' : 'defense', short = power - E.guardOf(t, b.how) + 1; // it must be higher to hold
    if (short <= 0) return null;
    for (const r of E.reactions(st, p)) {
      const fx = r.t.slots.slice(r.t.thunder.from).flatMap((s) => s.fx);
      const helps = fx.some((f) => (f.t === 'add' && f.c === line && short <= 1 && E.addable(p, line).includes(t)) || (f.t === 'break' && f.c === 'attack' && !spell && short <= 1 && E.lineDice(a, ['attack']).length));
      if (!helps) continue;
      const n = r.t.thunder.to - r.t.thunder.from + 1, ds = p.dice.filter((d) => E.fits(byId[r.unit.id].abilityDice, d)).sort((x, y) => x.v - y.v);
      for (let i = 0; i + n <= ds.length; i++) {
        const c = { type: 'choose', id: r.unit.id, dice: ds.slice(i, i + n).map((d) => d.id) };
        if (E.check(st, c).ok) return c;
      }
    }
    return null;
  }

  function quick(st, p) { // these dice come back before the next own turn
    for (const r of E.reactions(st, p)) {
      const { from, to } = r.t.thunder, sl = r.t.slots.slice(from, to + 1), n = to - from + 1;
      if (fxTotal(st, p, sl.flatMap((s) => s.fx)) - sum(sl.map((s) => s.g || 0)) < 0.5) continue;
      const ds = p.dice.filter((d) => E.fits(byId[r.unit.id].abilityDice, d)).sort((x, y) => x.v - y.v);
      for (let i = 0; i + n <= ds.length; i++) {
        const c = { type: 'choose', id: r.unit.id, dice: ds.slice(i, i + n).map((d) => d.id) };
        if (E.check(st, c).ok) return c;
      }
    }
    return null;
  }

  function next(st) {
    if (st.pending.length) return choose(st);
    const deal = trade(st, st.players[st.current]);
    if (deal) return deal;
    if (!st.phase) return { type: 'nextPhase' };
    const real = st.players[st.current], done = new Set();
    let p = real;
    // take the best plan of the whole turn; if it belongs to a later phase, set its dice aside and look again
    for (let i = 0; i < 8; i++) {
      const opts = [], add = (phase, key, f) => { if (phase >= st.phase && !done.has(key)) { const x = f(); if (x && x.net > 0.05) opts.push({ ...x, phase, key }); } };
      if (E.canTake(st)) [...st.market, ...p.reserved].forEach((id) => add(1, id, () => bestRecruit(st, p, id, roundsLeft(st) < 3)));
      p.hand.forEach((id) => add(2, id, () => bestSummon(st, p, id)));
      p.units.forEach((u) => {
        add(4, 'attack' + u.id, () => bestAttack(st, p, u));
        byId[u.id].tracks.forEach((t, k) => {
          add(3, u.id + k, () => bestActivate(st, p, u.id, k));
        });
      });
      const go = opts.sort((a, b) => b.net / Math.sqrt(b.n) - a.net / Math.sqrt(a.n))[0];
      if (!go) break;
      if (go.phase === st.phase) { if (E.check(st, go.action).ok) return go.action; break; }
      done.add(go.key);
      const held = p.dice.filter((d) => (go.action.dice || []).includes(d.id));
      p = { ...p, dice: p.dice.filter((d) => !held.includes(d)), free: [...p.free, ...held] };
    }
    return { type: E.nextPhase(st) === null ? 'endTurn' : 'nextPhase' };
  }

  // can this card do anything in the current phase? used to light cards up
  function ready(st, id) {
    const p = st.players[st.current], card = byId[id], u = E.unitOf(p, id);
    if (st.phase === 1) return E.canTake(st) && p.dice.length >= card.recruit.length && !!E.seat(p.dice, card.recruit);
    if (st.phase === 2) return p.hand.includes(id) && !!bestSummon(st, p, id);
    if (!u || st.phase < 3 || st.phase > 4) return false;
    if (st.phase === 4) return E.attackOf(u) > 0 && u.attacks < CFG.attacksPerUnit;
    const dice = p.dice.filter((d) => E.fits(card.abilityDice, d));
    return card.tracks.some((t, i) => options(st, u, i, dice).some((seq) => {
      const plan = E.trackPlan(t, u.tracks[i], E.firstFree(u.tracks[i]), seq);
      return E.affords(p, -plan.strength, -plan.glory);
    }));
  }

  // one specific action, used by the interface
  function suggest(st, type, id, track) {
    const p = st.players[st.current], r = { summon: () => bestSummon(st, p, id), activate: () => bestActivate(st, p, id, track), recruit: () => bestRecruit(st, p, id, false),
      attack: () => bestAttack(st, p, E.unitOf(p, id)),
      reserve: () => { const c = byId[id].reserve, ds = p.dice.slice().sort((a, b) => a.v - b.v); return c && ds.length >= c.dice ? { action: { dice: ds.slice(0, c.dice).map((d) => d.id) } } : null; } }[type]();
    return r && r.action;
  }

  const api = { TUNE, next, suggest, choose, ready };
  if (node) module.exports = api; else root.Bot = api;
})(typeof window !== 'undefined' ? window : globalThis);
