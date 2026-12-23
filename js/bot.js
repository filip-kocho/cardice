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
  const TUNE = { die: 3, rise: 0.3, warrior: 0.35, fear: 120, guard: 2, spell: 1.2, str: 1.5, buy: 0.6, look: 6, keep: 0.9, card: 5, edict: 1, first: 1, most: 1, now: 2, wait: 0.35, toss: 0 }; // found by playing the computer against itself
  const dieWorth = (st) => Math.min(CFG.timeDice === 'supply' ? TUNE.die : 3.6, TUNE.rise * roundsLeft(st));
  const spend = () => CFG.timeDice === 'supply'; // summoning dice never come back
  const useCost = (st, d, turns) => (roundsLeft(st) ? Math.min(turns, roundsLeft(st)) * 0.16 + 0.05 * d.v + 0.05 : 0.02);
  const life = (u) => u.summon.length + 1; // turns left, this one included
  const space = (p) => sum(E.COLORS.map((c) => Math.max(0, p.maxDice[c] - [...p.dice, ...p.free].filter((d) => d.c === c).length))); // dice that still fit in the active pool
  const maxAttack = (us) => Math.max(0, ...us.map((u) => E.attackOf(u)));
  const against = (st, p) => E.rivals(st, p).flatMap((o) => o.units); // every card of every rival

  // what it is worth to go from one Strength to another: the last points are precious, because 0 loses the game
  const might = (st, s) => (s <= 0 ? -1000 : (roundsLeft(st) ? TUNE.str : CFG.gloryPerStrength) * s - TUNE.fear / s);
  const pay = (st, p, n) => (n ? might(st, p.strength) - might(st, p.strength - n) : 0);

  let memo = new Map(); // answers already worked out; emptied for every new question
  // ---------------------------------------------------------------- Age Bonus cards
  const ageLeft = (st) => CFG.roundsPerAge - st.round; // rounds of this Age after this one
  const cached = (key, f) => { if (!memo.has(key)) memo.set(key, f()); return memo.get(key); };
  // the table as it will be when the Age ends: cards that run out of time are retired, dice on white spaces are gone
  function atAgeEnd(st, p) {
    const order = [st.players[st.current], ...E.rivals(st, st.players[st.current])], turns = ageLeft(st) + (order.indexOf(p) < 0 || order.findIndex((o) => o.index === p.index) < (st.turns || 2) - st.turnOfRound ? 1 : 0);
    const stay = p.units.filter((u) => u.summon.length >= turns), gone = p.units.filter((u) => u.summon.length < turns).map((u) => u.id);
    return { ...p, retired: [...p.retired, ...gone], retiredIn: { ...p.retiredIn, ...Object.fromEntries(gone.map((id) => [id, st.age])) },
      units: stay.map((u) => ({ ...u, tracks: u.tracks.map((ds, i) => ds.map((d, k) => (d && byId[u.id].tracks[i].slots[k].b === 'w' ? null : d))) })) };
  }
  const WIDE = { builders: 3, bulwark: 3, arsenal: 3, hoard: 5 }; // how far apart players usually are: many dice, but few cards
  // the Glory this player can expect from the open Challenges and Achievements in this position
  function hopes(st, p) {
    const R = CFG.ageBonusReward[st.age], left = ageLeft(st); let end = null;
    return sum(st.bonuses.map((b) => {
      if (E.CHALLENGE[b.id]) {
        if (b.claimed !== null) return 0;
        const need = E.CHALLENGE[b.id][0], have = Math.min(need, E.progress(b, p));
        return TUNE.first * (have === need ? R : R * 0.5 * (have / need) ** 1.5 * Math.min(1, left / (2 * (need - have)))); // half done is worth less than half: somebody else may be first
      }
      if (!E.ACHIEVE[b.id] || left > 2) return 0; // too early to tell who will have the most
      end = end || atAgeEnd(st, p);
      const f = E.ACHIEVE[b.id], mine = f(st, end), best = cached('best' + b.id + p.index, () => Math.max(0, ...E.rivals(st, p).map((o) => f(st, atAgeEnd(st, o)))));
      if (!left && !mine) return 0;
      return TUNE.most * R / (1 + Math.exp(-(mine - best + 0.25) / ((WIDE[b.id] || 1) * (0.15 + 0.25 * left)))); // equal is enough; near the end the leader is almost sure
    }));
  }
  const more = (st, p, change) => (st.bonuses.length ? hopes(st, { ...p, ...change }) - cached('hopes' + p.index, () => hopes(st, p)) : 0);
  const point = (st, p) => TUNE.edict * (might(st, Math.min(CFG.maxStrength, p.strength + 1)) - might(st, p.strength)); // 1 Strength from an Edict
  // summoning this card for that many turns; `victim` makes room for it
  function summonBonus(st, p, card, turns, victim) {
    if (!st.bonuses.length) return 0;
    const f = card.faction, us = p.units.filter((u) => u.id !== victim), hybrid = !!E.HYBRIDS[f], on = (id) => E.edict(st, id), left = ageLeft(st);
    let v = more(st, p, { units: [...us, { id: card.id, summon: Array(turns - 1).fill({ c: 'x', v: 1 }), tracks: card.tracks.map(() => Array(6).fill(null)) }], summoned: [...p.summoned, f],
      ...(victim ? { retired: [...p.retired, victim], retiredIn: { ...p.retiredIn, [victim]: st.age } } : {}) });
    if (on('banners') && !us.some((u) => byId[u.id].faction === f)) v += point(st, p);
    if (on('crowns') && (hybrid || f === 'warlord')) v += 3 * TUNE.edict;
    if (on('gates') && hybrid) v += TUNE.edict * (space(p) ? dieWorth(st) : roundsLeft(st) ? CFG.trade.glory : 0);
    if (on('harvest') && f === 'worker' && !p.units.some((u) => byId[u.id].faction === 'worker')) v += TUNE.edict * Math.min(turns - 1, left);
    if (on('veterans') && turns - 1 <= left) v += 2 * TUNE.edict;
    return v;
  }
  // defeating one more card
  const trophyBonus = (st, p) => (!st.bonuses.length ? 0 : cached('trophy' + p.index, () => TUNE.edict * ((E.edict(st, 'war') ? 2 : 0) + (E.edict(st, 'lastwar') ? 4 : 0)) + more(st, p, { trophies: [...p.trophies, 'x'] })));
  // placing the next n dice on an action of a card
  function diceBonus(st, p, u, i, n, cast) {
    if (!st.bonuses.length) return 0;
    return cached(['dice', p.index, u.id, i, n, cast].join(), () => {
      const track = byId[u.id].tracks[i], start = E.firstFree(u.tracks[i]), tracks = u.tracks.map((ds, k) => (k === i ? ds.map((d, j) => (j >= start && j < start + n ? { c: 'x', v: 1 } : d)) : ds));
      return more(st, p, { units: p.units.map((x) => (x.id === u.id ? { ...x, tracks } : x)) })
        + (E.edict(st, 'forge') && track.slots.slice(start, start + n).some((s) => s.b === 'g') ? point(st, p) : 0) + (E.edict(st, 'sorcery') && cast && track.kind.includes('spell') ? point(st, p) : 0);
    });
  }
  const gainBonus = (st, p, n) => (st.bonuses.some((b) => b.id === 'hoard') ? cached('hoard' + p.index + n, () => more(st, p, { free: [...p.free, ...Array.from({ length: n }, () => ({ c: 'R', v: 1 }))] })) : 0);

  function fxValue(st, p, f) {
    const w = dieWorth(st);
    switch (f.t) {
      case 'glory': return f.n;
      case 'strength': return might(st, Math.min(CFG.maxStrength, p.strength + f.n)) - might(st, p.strength) + Math.max(0, p.strength + f.n - CFG.maxStrength) * CFG.gloryPerExtraStrength;
      case 'add': return Math.max(0, ...E.addable(p, f.c).map((u) => addNet(st, p, u, f.c)));
      case 'break': return E.breakable(st, p, f.c).length ? 1.2 : 0;
      case 'gain': { const k = f.dice.length, fit = Math.min(k, space(p)); return fit * w + (roundsLeft(st) ? k - fit : 0) * CFG.trade.glory + (fit ? gainBonus(st, p, fit) : 0); } // dice with no room become Glory
      case 'draw': return Math.min(3, roundsLeft(st)) / 3 * sum(Array.from({ length: Math.min(f.n, st.discard.length) }, (_, i) => TUNE.card * 0.75 ** (p.hand.length + i))); // the more cards in hand, the less one more helps
      case 'time': return timeValue(st, p) * f.n;
      case 'set': return 0.4;
      case 'reroll': return 0.25;
      case 'refresh': return 0.4 + 0.8 * Math.min(6, space(p)) * dieWorth(st); // the row it closes is full: its dice come back
      case 'max': return 0.5;
    }
    return 0;
  }
  // one more turn for a card, and a die that comes back later
  const turnWorth = (p, u) => { const c = byId[u.id]; return 0.5 + (c.income ? 1.5 * c.income.dice.length : 0) + 0.4 * E.attackOf(u) + 0.2 * E.cardDice(u).length; };
  const timeNet = (st, p, u) => (roundsLeft(st) > 1 ? 1.5 + 0.5 * dieWorth(st) - pay(st, p, E.timeCost(u).s) : 0);
  const timeValue = (st, p) => Math.max(0, ...E.timeable(p).map((u) => timeNet(st, p, u)), st.phase < 3 ? (roundsLeft(st) > 1 ? 1.2 + 0.5 * dieWorth(st) : 0) : 0);
  const addNet = (st, p, u, c) => { const x = E.spot(u, c); return (c === 'construct' ? 0.5 * dieWorth(st) : 1.2) - x.g - pay(st, p, x.s); };
  const fxTotal = (st, p, fx) => sum(fx.map((f) => fxValue(st, p, f)));

  // gain from hitting a card with `power`
  function hitValue(st, p, t, power, how, u) { // u: the card that attacks
    const o = E.victim(st, p, t.id), lead = st.players.length > 2 && E.rivals(st, p).every((x) => x.glory <= o.glory) ? 1.2 : 1; // among several rivals, rather the one with the most Glory
    if (E.struck(st, p, t.id)) return lead * (might(st, o.strength) - might(st, o.strength - power * (how === 'spell' ? CFG.spellStrength : 1)));
    const g = E.guardOf(t, how), prize = (x, by) => trophyBonus(st, by) + 3 * byId[x.id].glory + 0.4 * life(x) + 0.8 + (E.lineDice(x, ['attack', 'defense', 'ward']).length) * 0.4;
    const back = E.backOf(t, how), own = E.guardOf(u, how); // both strike at once
    return (power >= g ? lead * prize(t, p) : 0.4 * Math.min(power, g - CFG.printedValue)) - (!back ? 0 : back >= own ? prize(u, o) : 0.4 * Math.min(back, own - CFG.printedValue));
  }
  const foes = (st, p, how) => E.aims(st, p, how).map((id) => { const o = E.ownerOf(st, id); return o ? E.unitOf(o, id) : { id }; });
  const bestTarget = (st, p, power, how, u) => foes(st, p, how).map((t) => ({ t, v: hitValue(st, p, t, power, how, u) })).sort((a, b) => b.v - a.v)[0];

  // every distinct legal way to add dice to an action; linked spaces are kept in rising order to avoid repeats
  function options(st, u, i, dice) {
    const track = byId[u.id].tracks[i], spaces = u.tracks[i];
    const out = [], used = new Set(), seq = [], start = E.firstFree(spaces), stops = E.stopsFor(st, u, i), max = Math.max(0, ...stops);
    const most = track.kind.includes('rally') ? 200 : 1500; // Rally takes every colour: thousands of ways, all worth about the same
    const go = () => {
      if (stops.includes(seq.length) && E.trackFits(track, spaces, start, seq.map((d) => d.v))) out.push(seq.slice());
      if (seq.length >= max || out.length > most) return;
      const at = start + seq.length, g = track.groups.find((x) => at >= x.from && at <= x.to);
      let left = 0; // what the linked spaces still need: values that overshoot it, or cannot reach it, are not tried
      if (g) { left = g.sum; for (let i = g.from; i < at; i++) left -= (i < start ? spaces[i] : seq[i - start]).v; }
      const sl = track.slots[at], prev = seq.length ? seq[seq.length - 1] : at ? spaces[at - 1] : null, seen = new Set();
      for (const d of dice) {
        const k = d.c + d.v;
        if (used.has(d) || seen.has(k)) continue;
        if (prev && sl.rel && !E.REL[sl.rel](prev.v, d.v)) continue;
        if (g && g.to < start + max && !stops.some((s) => start + s > at && start + s <= g.to) && (left - d.v < g.to - at || left - d.v > 6 * (g.to - at))) continue;
        if (seq.length && !sl.rel && track.groups.some((g) => at > g.from && at <= g.to) && d.v < prev.v) continue;
        seen.add(k); used.add(d); seq.push(d); go(); seq.pop(); used.delete(d);
      }
    };
    go();
    return out;
  }

  // the best few of a list of plans, all of them legal
  function top(st, list, k) {
    const out = [];
    list.sort((a, b) => b.net - a.net);
    for (const x of list) { if (out.length >= k) break; if (E.check(st, x.action, true).ok) out.push(x); }
    return out;
  }

  function bestActivate(st, p, id, t, k = 1) {
    const card = byId[id], track = card.tracks[t], u = E.unitOf(p, id), spaces = u.tracks[t];
    const dice = p.dice.filter((d) => E.fits(card.abilityDice, d)).sort((a, b) => a.v - b.v);
    const them = against(st, p), turns = life(u), danger = Math.max(maxAttack(them), them.some((x) => E.hasLine(x.id, ['attack', 'spell'])) ? 2 : 1) + 1; // equal numbers defeat the card too
    const guard = CFG.printedValue + E.lineDice(u, ['defense', 'ward']).length;
    const front = !E.BACK.includes(card.faction);
    const list = [];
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
      v += plan.glory - pay(st, p, -plan.strength) + diceBonus(st, p, u, t, seq.length, !!plan.cast);
      const net = v - sum(seq.map((d) => (solid.includes(d) ? 0.8 * dieWorth(st) : spend() && stay.includes(d) && turns < 3 ? 0.6 * dieWorth(st) : useCost(st, d, stay.includes(d) ? turns : 1))));
      list.push({ net, n: seq.length, action: { type: 'activate', id, track: t, dice: seq.map((d) => d.id), ...(strike ? { strike } : {}) } });
    });
    return top(st, list, k);
  }

  function bestAttack(st, p, u, k = 1) {
    if (u.attacks >= CFG.attacksPerUnit || !E.hasLine(u.id, ['attack'])) return [];
    const base = E.attackOf(u);
    if (!base) return [];
    return top(st, foes(st, p, 'attack').map((t) => {
      const hit = hitValue(st, p, t, base, 'attack', u); // do not bother a card that simply holds
      return { net: hit ? hit + 0.1 : 0, n: 1, action: { type: 'attack', id: u.id, target: t.id } };
    }), k);
  }

  function unitValue(st, p, card, turns) { // value of having the card in play for that many turns
    const t = Math.min(turns, roundsLeft(st) + 1), w = dieWorth(st);
    let v = card.glory + 0.25 * t;
    if (card.income) v += (t - 1) * Math.min(card.income.dice.length, space(p) + 2) * w;
    if (card.faction === 'engineer' && t > 1) v += 1.6 * w;
    if (card.tracks.some((x) => x.kind.includes('construct')) && card.faction !== 'engineer' && t > 1) v += w;
    if (E.hasLine(card.id, ['attack'])) v += 1.2 + TUNE.warrior * t; // it can attack every turn, even without dice
    if (E.hasLine(card.id, ['spell'])) v += TUNE.spell * t;
    ['attack', 'spell'].forEach((how) => { // someone must stand between the rival and our Strength
      if (!E.hasLine(card.id, [how === 'spell' ? 'ward' : 'defense'])) return;
      const cover = p.units.filter((u) => E.guardOf(u, how)).reduce((n, u) => Math.max(n, u.summon.length), 0), more = Math.max(0, Math.min(t, 4) - cover); // turns it protects beyond what is there
      const them = against(st, p), threat = how === 'attack' ? maxAttack(them) || 0.4 : them.some((u) => E.hasLine(u.id, ['spell'])) ? CFG.spellStrength : 0.1;
      v += TUNE.guard * more * Math.min(3, pay(st, p, Math.min(threat, p.strength - 0.5)));
    });
    return v;
  }

  // every total a summon may have: exactly its number, or one less under the Edict of Masonry
  const aims = (st, card) => [card.summonValue, ...(st.bonuses.some((b) => b.id === 'masonry') ? [card.summonValue - 1] : [])];
  const seats = (need, set) => !!E.seat(set, need);

  function bestSummon(st, p, id, k = 1) {
    const card = byId[id], m = card.summon.length, list = [], want = Object.fromEntries(E.COLORS.map((c) => [c, wantOf(p, c)]));
    // a full area: the card worth least for the rest of its time in play makes room
    const victim = E.full(p, id) ? p.units.filter((u) => E.area(u.id) === E.area(id)).map((u) => ({ id: u.id, v: unitValue(st, p, byId[u.id], u.summon.length + 1) })).sort((a, b) => a.v - b.v)[0] : null;
    const swap = victim ? { replace: victim.id } : {};
    for (let extra = 0; extra <= card.summonPenalty.length && m + extra <= p.dice.length; extra++) {
      const ok = E.sets(p.dice, m + extra, aims(st, card), (out) => out.length > 400).filter((s) => seats(card.summon, s));
      if (!ok.length) continue;
      const c = E.check(st, { type: 'summon', id, dice: ok[0].map((d) => d.id), ...swap }, true);
      if (!c.ok) continue;
      const value = unitValue(st, p, card, m + extra + 1) + fxTotal(st, p, c.plan.bonus) - pay(st, p, -c.plan.strength) - (victim ? victim.v : 0) + summonBonus(st, p, card, m + extra + 1, victim && victim.id);
      ok.forEach((set) => {
        const cost = sum(set.map((d, i) => (spend() ? dieWorth(st) + 0.05 * d.v : useCost(st, d, set.length - i)) + 0.04 * want[d.c]));
        list.push({ net: value - cost, n: set.length, action: { type: 'summon', id, dice: set.map((d) => d.id), ...swap } });
      });
    }
    return top(st, list, k);
  }

  // chance that a fresh roll of `fit` dice of the right colour and `more` others can make the exact number with at most two extra dice
  const luck = {};
  function chance(m, spare, fit, more, want) {
    if (fit < m) return 0;
    const key = [m, spare, fit, more, want].join();
    if (luck[key] !== undefined) return luck[key];
    let seed = 7, hits = 0; const N = 60, die = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return 1 + Math.floor(seed / 2147483648 * 6); };
    for (let t = 0; t < N; t++) {
      const a = Array(m + spare + 1).fill(0), c = Array(spare + 1).fill(0); a[0] = c[0] = 1; // bit s of a[k]: k fitting dice can total s
      for (let i = 0; i < fit; i++) { const v = die(); for (let k = a.length - 1; k; k--) a[k] |= a[k - 1] << v; }
      for (let i = 0; i < more; i++) { const v = die(); for (let k = c.length - 1; k; k--) c[k] |= c[k - 1] << v; }
      let ok = false;
      for (let k = m; k <= m + spare && !ok; k++) for (let j = 0; j + k <= m + spare && !ok; j++) for (let s = 0; s <= Math.min(want, 30); s++) if (c[j] >> s & 1 && want - s <= 30 && a[k] >> (want - s) & 1) { ok = true; break; }
      if (ok) hits++;
    }
    return (luck[key] = hits / N);
  }

  // a card that would come into the hand for nothing: what it gives in play, and how likely the dice are to summon it
  function handValue(st, p, card) {
    if (!roundsLeft(st)) return card.glory / 100;
    const m = card.summon.length, all = sum(E.COLORS.map((c) => E.owned(p, c))), fit = sum(E.COLORS.filter((c) => E.fits(card.summon[0], { c })).map((c) => E.owned(p, c)));
    return chance(m, Math.min(2, card.summonPenalty.length), Math.min(9, fit), Math.min(9, all - fit), card.summonValue) * (unitValue(st, p, card, m + 1) + fxTotal(st, p, card.bonus) + (ageLeft(st) ? cached('sb' + card.id, () => summonBonus(st, p, card, m + 1)) : 0) - (spend() ? m * dieWorth(st) : 1));
  }
  function bestRecruit(st, p, id, greedy, k = 1) {
    const card = byId[id], need = card.recruit, m = card.summon.length, spare = Math.min(2, card.summonPenalty.length);
    if (p.dice.length < need.length) return [];
    const bases = E.sets(p.dice, need.length, null, (out) => out.length >= 60).filter((s) => seats(need, s));
    if (!bases.length) return [];
    const left = roundsLeft(st), all = E.COLORS.map((c) => E.owned(p, c)), ownNow = sum(all);
    const fit = sum(E.COLORS.filter((c) => E.fits(card.summon[0], { c })).map((c) => E.owned(p, c))) - need.length;
    const odds = !left ? 0 : 0.85 * chance(m, spare, Math.min(9, Math.max(0, fit)), Math.min(9, ownNow - need.length - Math.max(0, fit)), card.summonValue);
    const hold = p.hand.length >= 3 ? 0.2 : p.hand.length === 2 ? 0.6 : 1;
    const worth = hold * (unitValue(st, p, card, m + 1) + fxTotal(st, p, card.bonus) - (spend() ? m * dieWorth(st) : 1));
    const extra = hold * cached('sb' + id, () => summonBonus(st, p, card, m + 1)), next = ageLeft(st) ? odds : 0; // an Age Bonus counts only while its Age lasts
    const scarce = ownNow <= 5 && !spend() ? 1.6 : 1; // a small pool is dangerous
    const list = [];
    bases.forEach((base) => {
      const rest = p.dice.filter((d) => !base.includes(d)), now = canSummon(st, card, rest, spare), value = worth * (now ? 1 : odds) + extra * (now ? 1 : next);
      for (let x = 0; x <= (greedy ? Math.min(card.recruitGlory.length, rest.length) : 0); x++) {
        const set = [...base, ...rest.slice().sort((a, b) => a.v - b.v).slice(0, x)], g = E.price(card.recruitGlory, 0, x) + (x && E.edict(st, 'plenty') ? TUNE.edict : 0);
        list.push({ net: value + g - set.length * dieWorth(st) * scarce - 0.02 * set.length - 0.01 * E.pips(set), n: set.length, action: { type: 'recruit', id, dice: set.map((d) => d.id) } });
      }
    });
    return top(st, list, k);
  }
  // reserving: the printed benefit now, and a card that waits for the player alone
  function bestReserve(st, p, id, k = 1) {
    const card = byId[id], c = card.reserve, n = p.hand.length + p.reserved.length;
    if (!c || p.dice.length < c.dice || !E.affords(p, 0, c.glory)) return [];
    const m = card.summon.length, own = sum(E.COLORS.map((x) => E.owned(p, x))) - c.dice - card.recruit.length, fit = sum(E.COLORS.filter((x) => E.fits(card.summon[0], { c: x })).map((x) => E.owned(p, x))) - card.recruit.length;
    const odds = roundsLeft(st) < 2 ? 0 : 0.85 * chance(m, Math.min(2, card.summonPenalty.length), Math.min(9, Math.max(0, fit)), Math.min(9, Math.max(0, own - fit)), card.summonValue);
    const later = odds * (unitValue(st, p, card, m + 1) + fxTotal(st, p, card.bonus) + (ageLeft(st) > 1 ? cached('sb' + id, () => summonBonus(st, p, card, m + 1)) : 0) - 1) - card.recruit.length * dieWorth(st);
    const value = fxTotal(st, p, card.reserveFx) + TUNE.keep * (n > 2 ? 0.2 : n === 2 ? 0.6 : 1) * Math.max(0, later) - c.glory - c.dice * dieWorth(st);
    return top(st, E.sets(p.dice, c.dice, null, (out) => out.length >= 30).map((set) => ({ net: value - 0.04 * sum(set.map((d) => wantOf(p, d.c))), n: c.dice, action: { type: 'reserve', id, dice: set.map((d) => d.id) } })), k);
  }
  function canSummon(st, card, dice, spare) {
    const m = card.summon.length;
    for (let x = 0; x <= spare; x++) {
      let found = false;
      E.sets(dice, m + x, aims(st, card), (out) => (found = seats(card.summon, out.pop())));
      if (found) return true;
    }
    return false;
  }

  function wantOf(p, c) { // how useful is one more die of this colour?
    let w = 3 - 0.45 * E.owned(p, c);
    [...p.units.map((u) => u.id), ...p.hand, ...p.hand].forEach((id) => { if (FACTIONS[byId[id].faction].dice.includes(c)) w += 0.5; });
    return w;
  }

  // ---------------------------------------------------------------- free actions of the player board
  // a card in hand that is worth less than the dice it gives back
  function tossed(st, p) {
    if (st.phase || !p.hand.length || (st.traded || {}).card) return null; // before the roll, so the dice can be used in this turn
    const seen = {}, list = p.hand.map((id) => ({ id, v: Math.max(0, handValue(st, p, byId[id])) })).sort((a, b) => b.v - a.v).map((x, i) => {
      const a = E.area(x.id), k = seen[a] = (seen[a] || 0) + 1, n = E.refund(byId[x.id]).n, fit = Math.min(n, space(p));
      return { id: x.id, net: fit * Math.max(dieWorth(st), TUNE.now) + (n - fit) * CFG.trade.glory - x.v * TUNE.wait ** i * 0.8 ** (k - 1) }; // the more cards in hand, the later each one is summoned
    }).sort((a, b) => b.net - a.net);
    return list[0].net > TUNE.toss ? list[0].id : null;
  }
  function trade(st, p) {
    const can = (o) => { const a = { type: 'trade', ...o }; return E.check(st, a).ok ? a : null; }, s = p.strength;
    const best = E.COLORS.slice().sort((a, b) => wantOf(p, b) - wantOf(p, a));
    if (might(st, s + 1) - might(st, s) > CFG.trade.strength + 0.3) { const a = can({ kind: 'strength' }); if (a) return a; }
    if (!st.phase && roundsLeft(st)) { // a die bought now is rolled at once
      const c = best.find((x) => E.room(p, x));
      if (c && dieWorth(st) - pay(st, p, CFG.trade.die) > TUNE.buy) { const a = can({ kind: 'die', color: c }); if (a) return a; }
    }
    const card = CFG.trade.card && tossed(st, p); if (card) { const a = can({ kind: 'card', id: card }); if (a) return a; }
    if (st.phase && !roundsLeft(st) && p.free.length) return can({ kind: 'glory', color: p.free[0].c }); // no more use for them
    if (st.phase === 2 && p.glory > 4) { // is there a die whose reroll is likely to make a card's exact number?
      let best = null; const seen = new Set();
      p.hand.filter((id) => !bestSummon(st, p, id).length).forEach((id) => p.dice.forEach((d) => {
        if (seen.has(id + d.c + d.v)) return; seen.add(id + d.c + d.v);
        let hits = 0, net = 0;
        for (let v = 1; v <= 6; v++) { const x = bestSummon(st, { ...p, dice: p.dice.map((y) => (y === d ? { ...d, v } : y)) }, id)[0]; if (x && x.net > 0) { hits++; net += x.net / 6; } }
        if (hits > 1 && net > CFG.trade.glory + 0.5 && (!best || net > best.net)) best = { net, die: d.id };
      }));
      if (best) return can({ kind: 'reroll', die: best.die });
    }
    return null;
  }

  // ---------------------------------------------------------------- choices
  function choose(st) {
    memo = new Map();
    const q = st.pending[0], p = st.players[q.p], skip = { type: 'choose', skip: true };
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
      case 'add': {
        const worth = (u) => addNet(st, p, u, q.c) + 0.1 * life(u), u = E.addable(p, q.c).slice().sort((a, b) => worth(b) - worth(a))[0];
        return addNet(st, p, u, q.c) > 0 ? { type: 'choose', id: u.id } : skip;
      }
      case 'take': { // the cards worth most, not all for the same places on the table
        const left = st.discard.map((id) => ({ id, v: handValue(st, p, byId[id]) })), got = [], areas = p.hand.map((id) => E.area(id));
        while (left.length && got.length < q.n) {
          const now = (x) => x.v * (x.v > 0 ? 0.75 ** areas.filter((a) => a === E.area(x.id)).length : 1), best = left.reduce((a, b) => (now(b) > now(a) ? b : a));
          left.splice(left.indexOf(best), 1); got.push(best.id); areas.push(E.area(best.id));
        }
        return { type: 'choose', cards: got };
      }
      case 'value': { // match the dice at hand
        const n = (v) => p.dice.filter((d) => d.v === v && E.fits(byId[q.id].abilityDice, d)).length;
        return { type: 'choose', value: q.vals.slice().sort((a, b) => n(b) - n(a) || b - a)[0] };
      }
      case 'refresh': { // building dice come back, dice on black spaces are lost, and so is the way to the next gain
        const gainOf = (x) => { const t = byId[x.id].tracks.findIndex((y) => y.kind.includes('construct')), s = byId[x.id].tracks[t].slots, ds = x.tracks[t]; return ds.reduce((n, d, i) => n + (!d ? 0 : s[i].b === 'g' ? 1 : -1.5), 0) * (s.some((y, i) => !ds[i] && y.fx.some((f) => f.t === 'gain')) ? 0.3 : 1); };
        const u = E.refreshable(p).filter((x) => gainOf(x) > 0).sort((a, b) => gainOf(b) - gainOf(a))[0];
        return u ? { type: 'choose', id: u.id } : skip;
      }
      case 'break': {
        const front = st.pending.find((x) => x.battle || x.t === 'battle'), from = front && (front.from || (front.battle && front.battle.from));
        const us = E.breakable(st, p, q.c);
        if (q.c === 'ward') { const b = bestTarget(st, p, 1, 'spell', E.unitOf(p, q.src)); return b.v > 0 ? { type: 'choose', id: b.t.id } : skip; }
        const u = us.find((x) => x.id === from) || us.sort((a, b) => E.lineDice(b, [q.c]).pop().v - E.lineDice(a, [q.c]).pop().v)[0];
        return { type: 'choose', id: u.id };
      }
      case 'set': {
        let best = { v: outlook(st, p) + 0.05, a: skip }; const seen = new Set();
        const ends = E.COLORS.flatMap((c) => { const ds = p.dice.filter((x) => x.c === c && E.fits(q.c, x)).sort((x, y) => x.v - y.v); return ds.length ? [ds[0], ds[ds.length - 1]] : []; }); // the lowest and highest die of each colour: fast enough to keep the game moving
        ends.filter((x) => !seen.has(x.c + x.v) && seen.add(x.c + x.v)).forEach((d) => [1, 2, 3, 4, 5, 6].forEach((v) => {
          if (v === d.v) return;
          const w = outlook(st, { ...p, dice: p.dice.map((x) => (x === d ? { ...d, v } : x)) });
          if (w > best.v) best = { v: w, a: { type: 'choose', die: d.id, value: v } };
        }));
        return best.a;
      }
      case 'reroll': { const kept = used(st, p); if (q.n > 18) { // a whole colour
        const bad = E.COLORS.filter((c) => E.fits(q.c, { c })).map((c) => { const ds = p.dice.filter((d) => d.c === c); return { c, gain: ds.filter((d) => !kept.has(d.id)).length - 3 * ds.filter((d) => kept.has(d.id)).length }; }).sort((a, b) => b.gain - a.gain)[0];
        return bad.gain > 0 ? { type: 'choose', color: bad.c } : skip;
      } else { const ds = p.dice.filter((x) => E.fits(q.c, x) && !kept.has(x.id)).slice(0, q.n); return ds.length ? { type: 'choose', dice: ds.map((d) => d.id) } : skip; } }
      case 'react': return react(st, p, q) || skip;
    }
    return skip;
  }
  const bolts = (p, r) => { const { from, to, sum: want } = r.t.thunder; return E.sets(p.dice.filter((d) => E.fits(byId[r.unit.id].abilityDice, d)), to - from + 1, want ? [want] : null); };
  function react(st, p, q) { // save a card, or use a quick action that is worth its Glory
    if (!q.battle) return quick(st, p);
    const b = q.battle, t = E.unitOf(p, b.target), a = E.unitOf(st.players[b.by === undefined ? 1 - p.index : b.by], b.from), spell = b.how === 'spell';
    if (!t) return null;
    const power = spell ? b.power : E.attackOf(a), line = spell ? 'ward' : 'defense', short = power - E.guardOf(t, b.how) + 1; // it must be higher to hold
    if (short <= 0) return null;
    for (const r of E.reactions(st, p)) {
      const fx = r.t.slots.slice(r.t.thunder.from).flatMap((s) => s.fx);
      const helps = fx.some((f) => (f.t === 'add' && f.c === line && short <= 1 && E.addable(p, line).includes(t)) || (f.t === 'break' && f.c === 'attack' && !spell && short <= 1 && E.lineDice(a, ['attack']).length));
      if (!helps) continue;
      for (const ds of bolts(p, r)) {
        const c = { type: 'choose', id: r.unit.id, dice: ds.map((d) => d.id) };
        if (E.check(st, c).ok) return c;
      }
    }
    return null;
  }

  function quick(st, p) { // these dice come back before the next own turn
    for (const r of E.reactions(st, p)) {
      const { from, to } = r.t.thunder, sl = r.t.slots.slice(from, to + 1);
      const fx = sl.flatMap((s) => s.fx), hand = (f) => f.t === 'break' && f.c === 'ward';
      const hits = fx.some(hand) ? bestTarget(st, p, 1, 'spell', r.unit).v : 0; // a yellow hand attacks with 1
      if (hits + fxTotal(st, p, fx.filter((f) => !hand(f))) - sum(sl.map((s) => s.g || 0)) < 0.5) continue;
      for (const ds of bolts(p, r)) {
        const c = { type: 'choose', id: r.unit.id, dice: ds.map((d) => d.id) };
        if (E.check(st, c).ok) return c;
      }
    }
    return null;
  }

  // ---------------------------------------------------------------- the whole turn
  // everything the player could still do this turn, best first; k = how many ways for each card
  function gather(st, p, done, k) {
    const out = [], add = (phase, key, f) => { if (phase >= st.phase && !done.has(key)) f().forEach((x) => { if (x.net > 0.05) out.push({ ...x, phase, key }); }); };
    if (E.canRecruit(st)) st.market.forEach((id) => add(1, 'take', () => bestRecruit(st, p, id, roundsLeft(st) < 3, k)));
    p.reserved.forEach((id) => add(1, 'take' + id, () => bestRecruit(st, p, id, false, k)));
    if (E.canReserve(st)) st.market.forEach((id) => add(1, 'keep', () => bestReserve(st, p, id, k)));
    p.hand.forEach((id) => add(2, id, () => bestSummon(st, p, id, k)));
    p.units.forEach((u) => {
      add(4, 'attack' + u.id, () => bestAttack(st, p, u, k));
      byId[u.id].tracks.forEach((t, i) => add(3, u.id + i, () => { // the same dice give the same answer, whatever the others are used for
        const key = [u.id, i, k, ...p.dice.filter((d) => E.fits(byId[u.id].abilityDice, d)).map((d) => d.id + '.' + d.v)].join();
        if (!memo.has(key)) memo.set(key, bestActivate(st, p, u.id, i, k));
        return memo.get(key);
      }));
    });
    return out.sort((a, b) => rate(b) - rate(a));
  }
  const rate = (x) => x.net / Math.sqrt(x.n);
  const without = (p, ids) => { const held = p.dice.filter((d) => (ids || []).includes(d.id)); return { ...p, dice: p.dice.filter((d) => !held.includes(d)), free: [...p.free, ...held] }; };
  function pack(list) { // plans that do not need the same dice
    const taken = new Set(), keys = new Set(), out = [];
    list.forEach((x) => { const ds = x.action.dice || []; if (keys.has(x.key) || ds.some((d) => taken.has(d))) return; keys.add(x.key); ds.forEach((d) => taken.add(d)); out.push(x); });
    return out;
  }
  const outlook = (st, p) => sum(pack(gather(st, p, new Set(), 2)).map((x) => x.net));
  const used = (st, p) => new Set(pack(gather(st, p, new Set(), 2)).flatMap((x) => x.action.dice || []));

  // the moves worth considering, each judged together with what the remaining dice can still do
  function weigh(st, p, done, look) {
    const list = gather(st, p, done, look ? 4 : 1);
    if (!look || list.length < 2) return list.map((x) => ({ ...x, score: rate(x) }));
    return list.slice(0, look).map((x) => {
      const later = pack(gather(st, without(p, x.action.dice), new Set([...done, x.key]), 2));
      return { ...x, score: rate(x) + sum(later.map(rate)) };
    }).sort((a, b) => b.score - a.score);
  }

  // the best move now; `plan` collects what the dice are being kept for
  function next(st, plan = []) {
    memo = new Map();
    if (st.pending.length) return choose(st);
    const deal = trade(st, st.players[st.current]);
    if (deal) return deal;
    if (!st.phase) return { type: 'nextPhase' };
    const done = new Set();
    let p = st.players[st.current];
    for (let i = 0; i < 8; i++) { // if the best plan belongs to a later step, set its dice aside and look again
      const go = weigh(st, p, done, TUNE.look)[0];
      if (!go) break;
      if (go.phase === st.phase) { if (E.check(st, go.action).ok) return go.action; break; }
      done.add(go.key); plan.push(go);
      p = without(p, go.action.dice);
    }
    return { type: E.nextPhase(st) === null ? 'endTurn' : 'nextPhase' };
  }

  // can this card do anything in the current phase? used to light cards up
  function ready(st, id) {
    const p = st.players[st.current], card = byId[id], u = E.unitOf(p, id);
    if (st.phase === 1) return ((p.reserved.includes(id) || E.canRecruit(st)) && p.dice.length >= card.recruit.length && !!E.seat(p.dice, card.recruit))
      || (st.market.includes(id) && E.canReserve(st) && !!card.reserve && p.dice.length >= card.reserve.dice);
    if (st.phase === 2) return p.hand.includes(id) && !!bestSummon(st, p, id).length;
    if (!u || st.phase < 3 || st.phase > 4) return false;
    if (st.phase === 4) return E.attackOf(u) > 0 && u.attacks < CFG.attacksPerUnit;
    const dice = p.dice.filter((d) => E.fits(card.abilityDice, d));
    return card.tracks.some((t, i) => options(st, u, i, dice).some((seq) => {
      const plan = E.trackPlan(t, u.tracks[i], E.firstFree(u.tracks[i]), seq);
      return E.affords(p, -plan.strength, -plan.glory);
    }));
  }

  // ---------------------------------------------------------------- the Suggest button
  // up to four different ways to use one card: [{ action, net }]
  function suggest(st, type, id, track) {
    memo = new Map();
    const p = st.players[st.current];
    const list = { summon: () => bestSummon(st, p, id, 8), activate: () => bestActivate(st, p, id, track, 8), recruit: () => bestRecruit(st, p, id, false, 8), reserve: () => bestReserve(st, p, id, 30), attack: () => bestAttack(st, p, E.unitOf(p, id), 8) }[type]();
    const rest = (x) => sum(pack(gather(st, without(p, x.action.dice), new Set([{ recruit: st.market.includes(id) ? 'take' : 'take' + id, reserve: 'keep', summon: id, activate: id + track, attack: 'attack' + id }[type]]), 2)).map((y) => y.net));
    return list.map((x) => ({ ...x, score: x.net + rest(x) })).sort((a, b) => b.score - a.score).slice(0, 4);
  }
  // the whole turn: the best move first, then other good moves of this step; `plan` says what the dice are kept for
  function ideas(st) {
    const plan = [], first = next(st, plan), out = [{ action: first, plan }];
    if (st.pending.length) return out;
    const same = (a, b) => a.type === b.type && a.id === b.id && a.track === b.track, p = st.players[st.current];
    if (st.phase) weigh(st, p, new Set(), 12).filter((x) => x.phase === st.phase).forEach((x) => { if (out.length < 4 && !out.some((y) => same(y.action, x.action))) out.push({ action: x.action, plan: [] }); });
    return out;
  }

  const api = { TUNE, next, suggest, ideas, choose, ready };
  if (node) module.exports = api; else root.Bot = api;
})(typeof window !== 'undefined' ? window : globalThis);
