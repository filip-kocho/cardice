/* Rules engine. The only place that decides what is legal.
   State is plain JSON: save it, restore it, or send it over a network.

   newGame(opts)          -> state
   check(state, action)   -> { ok, error, plan }     never changes state
   apply(state, action)   -> { ok, error, plan }     changes state

   Actions
     { type:'recruit',  id, dice }                  market or reserved card
     { type:'reserve',  id, dice }
     { type:'summon',   id, dice }
     { type:'activate', id, track, dice, strike }   strike: rival card hit by a spell instead of taking its benefits
     { type:'attack',   id, target, cubes }
     { type:'choose',   ... }                       answers state.pending[0] (its owner is pending[0].p)
     { type:'endTurn' }

   Where dice live:  player.dice   the free pool
                     unit.summon   the exhaustion column
                     unit.tracks   six spaces per action, null when empty                       */
(function (root) {
  const node = typeof module !== 'undefined';
  const CFG = node ? require('./config.js') : root.CONFIG;
  const DATA = node ? require('./cards.js') : root.DATA;
  const { AGE_BONUSES, CARDS, byId } = DATA;
  const COLORS = ['R', 'B', 'Y'];
  const COLOR_NAME = { R: 'red', B: 'blue', Y: 'yellow', '*': 'any' };
  const REL = {
    '<': (a, b) => a < b, '>': (a, b) => a > b, '=': (a, b) => a === b,
    '!=': (a, b) => a !== b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b,
  };
  const BACK = ['worker', 'engineer']; // stand to the right of the player board

  const PHASES = ['Prepare', 'Recruit', 'Summon', 'Actions', 'Attack', 'End Turn']; // the steps of a turn, 0 to 5

  // ---------------------------------------------------------------- random
  function rand(st) { // mulberry32, seed kept in the state so games can be replayed
    st.rng = (st.rng + 0x6d2b79f5) | 0;
    let t = st.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const d6 = (st) => 1 + Math.floor(rand(st) * 6);
  function shuffle(st, a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand(st) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // ---------------------------------------------------------------- setup
  function newGame(opts = {}) {
    const st = {
      version: 6, rng: (opts.seed === undefined ? Math.floor(Math.random() * 2 ** 31) : opts.seed) | 0,
      status: 'playing', age: 0, round: 0, first: 0, current: 0, turnOfRound: 0, phase: 0,
      market: [], deck: [], bonuses: [], usedBonuses: [], pending: [], reports: [], log: [], nextDie: 1, players: [],
    };
    for (let i = 0; i < 2; i++) {
      const o = (opts.players || [])[i] || {};
      const p = {
        index: i, name: o.name || `Player ${i + 1}`, bot: !!o.bot,
        strength: CFG.startStrength, glory: 0, tokens: { ...CFG.leader },
        dice: [], maxDice: { R: CFG.maxDicePerColor, B: CFG.maxDicePerColor, Y: CFG.maxDicePerColor },
        hand: [], reserved: [], units: [], retired: [], trophies: [], free: [], summonedThisAge: [], gloryFrom: {},
      };
      st.players.push(p);
      COLORS.forEach((c) => { for (let k = 0; k < CFG.startDice[c]; k++) gainDie(st, p, c); }); // rolled in the first Prepare step
    }
    st.first = opts.first === undefined ? Math.floor(rand(st) * 2) : opts.first;
    startAge(st, 1);
    return st;
  }

  function startAge(st, age) {
    st.age = age; st.round = 0;
    st.deck = shuffle(st, CARDS.filter((c) => c.age === age).map((c) => c.id));
    const pool = shuffle(st, AGE_BONUSES.filter((b) => !st.usedBonuses.includes(b.id)).map((b) => b.id));
    st.bonuses = pool.slice(0, CFG.ageBonusCount).map((id) => ({ id, claimed: null }));
    st.usedBonuses.push(...st.bonuses.map((b) => b.id));
    st.players.forEach((p) => { p.summonedThisAge = []; });
    log(st, null, `Age ${'I'.repeat(age)} begins.`);
    startRound(st);
  }

  function startRound(st) {
    st.round++; st.turnOfRound = 0; st.current = st.first;
    st.market = st.deck.splice(0, CFG.marketSize);
    startTurn(st);
  }

  function startTurn(st) {
    const p = st.players[st.current];
    st.phase = 0; st.taken = 0; st.quick = false;
    if (st.turnOfRound === 1) {
      const extra = st.deck.splice(0, CFG.secondPlayerExtraCard);
      st.market.push(...extra);
      if (extra.length) log(st, p, `goes second and a new card is dealt: ${byId[extra[0]].name}.`);
    }
    p.units.forEach((u) => { u.attacks = 0; });
    if (!p.free.length && !CFG.prepareDice && !p.units.some((u) => byId[u.id].income)) st.phase = 1; // nothing to prepare
    settle(st);
  }

  // step 0: the Workers produce into the free pool, then the free pool is rolled into the active pool
  function prepare(st) {
    const p = st.players[st.current];
    st.phase = 1;
    gainDice(st, p, '*'.repeat(CFG.prepareDice));
    const workers = count(p, 'worker');
    p.units.forEach((u) => {
      const inc = byId[u.id].income;
      if (!inc) return;
      const times = inc.perWorker ? workers : 1;
      if (inc.glory) glory(st, p, inc.glory * times, 'Workers');
      gainDice(st, p, inc.dice.repeat(times), u.id);
    });
    st.pending.push({ t: 'roll', p: p.index });
    settle(st);
  }
  function roll(st, p) { // an active pool holds a limited number of each colour; dice that do not fit go to the common pool
    p.free.splice(0).forEach((d) => { if (p.dice.filter((x) => x.c === d.c).length < p.maxDice[d.c]) { d.v = d6(st); p.dice.push(d); } });
  }

  // ---------------------------------------------------------------- helpers
  const count = (p, f) => p.units.filter((u) => byId[u.id].faction === f).length;
  const fits = (colors, d) => colors === '*' || colors.includes(d.c);
  const rival = (st, p) => st.players[1 - p.index];
  const edict = (st, id) => st.bonuses.some((b) => b.id === id);
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const pips = (ds) => sum(ds.map((d) => d.v));
  const unitOf = (p, id) => p.units.find((u) => u.id === id);
  const ownerOf = (st, id) => st.players.find((p) => unitOf(p, id));
  const cardDice = (u) => [...u.summon, ...u.tracks.flat().filter(Boolean)];
  const owned = (p, c) => [...p.dice, ...p.free].filter((d) => d.c === c).length + sum(p.units.map((u) => cardDice(u).filter((d) => d.c === c).length));
  const room = (p, c) => [...p.dice, ...p.free].filter((d) => d.c === c).length < p.maxDice[c]; // would one more still fit in the active pool?
  const cap = (s) => s[0].toUpperCase() + s.slice(1);

  function log(st, p, text) { st.log.push({ p: p ? p.index : null, age: st.age, round: st.round, text }); if (st.log.length > 400) st.log.shift(); }
  function glory(st, p, n, from) {
    if (!CFG.allowNegativeGlory) n = Math.max(n, -p.glory);
    if (!n) return;
    p.glory += n; p.gloryFrom[from] = (p.gloryFrom[from] || 0) + n;
  }
  function strength(p, n) { p.strength = Math.max(0, Math.min(CFG.maxStrength, p.strength + n)); }
  const newDie = (st, c, v) => ({ id: st.nextDie++, c, v: v || d6(st) }); // from the common pool
  const gainDie = (st, p, c) => { p.free.push(newDie(st, c)); }; // gained dice wait in the free pool
  function gainDice(st, p, spec, src) {
    for (const c of spec) {
      if (c === '*') st.pending.push({ t: 'gain', p: p.index, src });
      else gainDie(st, p, c);
    }
  }
  function toFree(p, dice) { p.free.push(...dice); } // they wait in the free pool until the owner's next Prepare step
  const take = (p, dice) => { p.dice = p.dice.filter((d) => !dice.includes(d)); };

  // the price of covering spaces [from, to) that carry printed numbers
  function price(numbers, from, to) {
    const part = numbers.slice(from, to).map((n) => n || 0);
    if (CFG.spaceNumbers === 'each') return sum(part);
    return Math.max(0, ...part) - (part.some(Boolean) ? Math.min(Math.max(0, ...part), Math.max(0, ...numbers.slice(0, from).map((n) => n || 0))) : 0);
  }

  // ---------------------------------------------------------------- battle values
  const lineOf = (card, kinds) => card.tracks.findIndex((t) => t.kind.some((k) => kinds.includes(k)));
  const solid = (track, dice) => dice.filter((d, i) => d && (track.slots[i].b === 'k' || track.slots[i].b === 't'));
  function lineDice(u, kinds) { // dice that count as Attack, Defense or Ward on this card
    const card = byId[u.id], i = lineOf(card, kinds);
    return i < 0 ? [] : solid(card.tracks[i], u.tracks[i]);
  }
  const GUARD = { attack: 'defense', spell: 'ward' }; // what stops what; also the cube that helps
  const hasLine = (id, kinds) => lineOf(byId[id], kinds) >= 0;
  const valueOf = (u, kind) => (hasLine(u.id, [kind]) ? CFG.printedValue + lineDice(u, [kind]).length : 0); // printed value + number of dice
  const attackOf = (u) => valueOf(u, 'attack');
  const guardOf = (u, how) => valueOf(u, GUARD[how]);
  // warriors fight warriors, Mages fight Mages; nobody there: the blow lands on the rival's Strength
  const targets = (st, p, how) => rival(st, p).units.filter((u) => hasLine(u.id, [GUARD[how]]));
  function aimError(st, p, how, target) {
    const ts = targets(st, p, how), who = how === 'spell' ? 'Mage' : 'warrior';
    if (!ts.length) return target === 'player' ? null : `Your rival has no ${who} to defend: strike their Strength.`;
    return ts.some((u) => u.id === target) ? null : `Choose a rival ${who}.`;
  }

  // ---------------------------------------------------------------- checks
  const no = (error) => ({ ok: false, error });

  function pick(p, ids) {
    if (!Array.isArray(ids) || new Set(ids).size !== ids.length) return null;
    const out = ids.map((id) => p.dice.find((d) => d.id === id));
    return out.every(Boolean) ? out : null;
  }
  // put dice on coloured spaces, keeping the order they were picked where possible
  function seat(dice, needs) {
    const used = new Set(), order = [];
    const go = (i) => {
      if (i === Math.min(needs.length, dice.length)) return true;
      for (const d of dice) if (!used.has(d) && fits(needs[i], d)) {
        used.add(d); order.push(d);
        if (go(i + 1)) return true;
        used.delete(d); order.pop();
      }
      return false;
    };
    return go(0) ? [...order, ...dice.filter((d) => !used.has(d))] : null;
  }
  const colorText = (k) => (k.length === 3 || k === '*' ? 'any-colour' : [...k].map((c) => COLOR_NAME[c]).join(' or '));
  const needText = (needs) => {
    const n = {}; needs.forEach((x) => { n[x] = (n[x] || 0) + 1; });
    return Object.entries(n).map(([k, v]) => `${v} ${colorText(k)}`).join(', ') + (needs.length === 1 ? ' die' : ' dice');
  };

  // may the current player still take a card this turn? recruiting and reserving both count
  const canTake = (st) => !CFG.recruitsPerTurn || (st.taken || 0) < CFG.recruitsPerTurn;
  const takenError = () => no(`You may take only ${CFG.recruitsPerTurn === 1 ? 'one card' : `${CFG.recruitsPerTurn} cards`} each turn.`);

  // is there anything left to do in this phase? (a rough test: cards and enough dice)
  function work(st, p, phase) {
    if (phase === 1) return canTake(st) && st.market.length + p.reserved.length > 0;
    if (phase === 2) return p.hand.length > 0;
    if (phase === 5) return p.units.length > 0;
    return p.units.some((u) => {
      if (phase === 4 && attackOf(u) && u.attacks < CFG.attacksPerUnit) return true;
      return byId[u.id].tracks.some((t, i) => {
        if (phase === 4 && !t.kind.includes('spell')) return false;
        const can = stopsFor(st, u, i);
        return can.length > 0 && p.dice.filter((d) => fits(byId[u.id].abilityDice, d)).length >= can[0];
      });
    });
  }
  function nextPhase(st) { // the next phase with something to do, or null when only ending the turn is left
    for (let i = st.phase + 1; i < PHASES.length; i++) if (work(st, st.players[st.current], i)) return i;
    return null;
  }
  const PHASE_OF = { recruit: 1, reserve: 1, summon: 2, activate: 3, attack: 4 };
  const phaseOf = (a) => (a.strike ? 4 : PHASE_OF[a.type]);

  // anyPhase: the computer uses it to plan ahead
  function check(st, a, anyPhase) {
    if (st.status !== 'playing') return no('The game is over.');
    const p = st.players[st.current];
    if (a.type === 'choose') return checkChoice(st, a);
    if (st.pending.length) return no('Finish the effect in progress first.');
    if (a.type === 'endTurn') return st.phase ? { ok: true, plan: {} } : no('Prepare your dice first.');
    if (a.type === 'nextPhase') return nextPhase(st) === null ? no('Nothing is left to do but end the turn.') : { ok: true, plan: {} };
    const card = byId[a.id];
    if (!card) return no('Unknown card.');
    if (!anyPhase && phaseOf(a) && phaseOf(a) !== st.phase) {
      const spell = st.phase === 4 && a.type === 'activate' && card.tracks[a.track] && card.tracks[a.track].kind.includes('spell');
      return no(spell ? 'Choose whom the spell strikes.' : `That belongs to the ${PHASES[phaseOf(a)]} step.`);
    }
    if (a.type === 'attack') return checkAttack(st, p, card, a);
    const dice = pick(p, a.dice || []);
    if (!dice) return no('Those dice are not in your pool.');
    const f = { recruit: checkRecruit, reserve: checkReserve, summon: checkSummon, activate: checkActivate }[a.type];
    return f ? f(st, p, card, dice, a) : no('Unknown action.');
  }

  function checkRecruit(st, p, card, dice) {
    const held = p.reserved.includes(card.id);
    if (!st.market.includes(card.id) && !held) return no('This card is not available to recruit.');
    if (!canTake(st)) return takenError();
    const need = card.recruit, max = need.length + card.recruitGlory.length;
    if (dice.length < need.length) return no(`Needs ${needText(need)}.`);
    if (dice.length > max) return no(`Takes at most ${max} dice.`);
    const order = seat(dice, need);
    if (!order) return no(`Needs ${needText(need)}.`);
    const extra = dice.length - need.length;
    const g = price(card.recruitGlory, 0, extra) + (extra && edict(st, 'plenty') ? 1 : 0);
    return { ok: true, plan: { order, glory: g, fx: held ? card.reserveFx : [] } };
  }

  function checkReserve(st, p, card, dice) {
    if (!st.market.includes(card.id)) return no('Only a market card can be reserved.');
    if (!canTake(st)) return takenError();
    if (!card.reserve) return no('This card cannot be reserved.');
    if (!CFG.allowNegativeGlory && p.glory < card.reserve.glory) return no(`Reserving costs ${card.reserve.glory} Glory; you have ${p.glory}.`);
    if (dice.length !== card.reserve.dice) return no(`Needs ${needText(Array(card.reserve.dice).fill('*'))}.`);
    return { ok: true, plan: { order: dice, glory: -card.reserve.glory } };
  }

  function checkSummon(st, p, card, dice) {
    if (!p.hand.includes(card.id)) return no('Recruit this card before summoning it.');
    const need = card.summon, max = need.length + card.summonPenalty.length;
    const needs = `Needs ${needText(need)}${card.summonPenalty.length ? ' first' : ''}.`;
    if (dice.length < need.length) return no(needs);
    if (dice.length > max) return no(`Takes at most ${max} dice.`);
    const order = seat(dice, need);
    if (!order) return no(needs);
    const total = pips(dice) + (edict(st, 'masonry') ? 1 : 0);
    if (total < card.summonValue) return no(`Total ${total} of ${card.summonValue}. Add dice.`);
    const n = dice.length - need.length, covered = card.summonPenalty.slice(0, n);
    const s = Math.max(0, price(card.summonPenalty.map((x) => x.s), 0, n) - (n && edict(st, 'mercy') ? 1 : 0));
    if (p.strength < s) return no(`This costs ${s} Strength; you have ${p.strength}.`);
    return { ok: true, plan: { order, total, strength: -s, turns: dice.length, fx: covered.flatMap((x) => x.fx || []), bonus: bonusFx(p, card) } };
  }

  // summon bonus, counting the arriving unit itself
  function bonusFx(p, card) {
    const out = [];
    card.bonus.forEach((b) => {
      const n = count(p, b.per) + (card.faction === b.per ? 1 : 0);
      if (n) b.fx.forEach((f) => out.push({ ...f, times: n }));
    });
    return out;
  }

  // does placing vals from space `start` on respect the signs and sums?
  function trackFits(track, spaces, start, vals) {
    const v = spaces.map((d) => d && d.v);
    vals.forEach((x, i) => { v[start + i] = x; });
    for (let i = start; i < start + vals.length; i++) { const r = track.slots[i].rel; if (r && i && v[i - 1] && !REL[r](v[i - 1], v[i])) return false; }
    return track.groups.every((g) => !completes(g, start, vals.length) || sum(v.slice(g.from, g.to + 1)) >= g.min);
  }
  const completes = (g, start, n) => start <= g.to && start + n > g.to;
  const firstFree = (spaces) => { const i = spaces.indexOf(null); return i < 0 ? 6 : i; };
  function stopsFrom(track, spaces) { // how many dice may be added now
    const start = firstFree(spaces);
    return track.stops.filter((s) => s > start && spaces.slice(start, s).every((d) => d === null)).map((s) => s - start);
  }
  // the lightning group works once per round: in its owner's turn or in the rival's
  const roundNo = (st) => st.age * 100 + st.round;
  function stopsFor(st, u, i) {
    const t = byId[u.id].tracks[i], start = firstFree(u.tracks[i]), all = stopsFrom(t, u.tracks[i]);
    return t.thunder && u.quick === roundNo(st) ? all.filter((n) => start + n <= t.thunder.from) : all;
  }
  function arrange(track, spaces, start, dice) {
    if (trackFits(track, spaces, start, dice.map((d) => d.v))) return dice;
    const out = [], used = dice.map(() => false);
    const go = () => {
      if (out.length === dice.length) return trackFits(track, spaces, start, out.map((d) => d.v));
      const seen = new Set(), at = start + out.length, prev = out.length ? out[out.length - 1] : at ? spaces[at - 1] : null;
      for (let i = 0; i < dice.length; i++) {
        if (used[i] || seen.has(dice[i].v)) continue;
        seen.add(dice[i].v);
        const r = track.slots[at].rel;
        if (prev && r && !REL[r](prev.v, dice[i].v)) continue;
        used[i] = true; out.push(dice[i]);
        if (go()) return true;
        used[i] = false; out.pop();
      }
      return false;
    };
    return go() ? out : null;
  }
  function trackPlan(track, spaces, start, order) {
    const n = order.length, fx = [];
    const done = track.groups.filter((g) => completes(g, start, n));
    track.slots.forEach((sl, i) => {
      const g = track.groups.find((x) => i >= x.from && i <= x.to);
      if (g ? done.includes(g) : i >= start && i < start + n) fx.push(...sl.fx); // a linked group pays out once it is complete
    });
    const power = track.slots.filter((sl, i) => { // dice in the spell: completed groups and single spaces just covered
      const g = track.groups.find((x) => i >= x.from && i <= x.to);
      return g ? done.includes(g) : sl.b === 'w' && i >= start && i < start + n;
    }).length;
    return { order, start, glory: -price(track.slots.map((s) => s.g), start, start + n), strength: -price(track.slots.map((s) => s.s), start, start + n), fx, power };
  }
  const REL_TEXT = { '<': 'each die higher than the last', '>': 'each die lower than the last', '=': 'matching dice', '!=': 'neighbours that differ', '>=': 'each die equal or lower', '<=': 'each die equal or higher' };

  function checkActivate(st, p, card, dice, a) {
    const unit = unitOf(p, card.id);
    if (!unit) return no('Summon this card before using its actions.');
    const track = card.tracks[a.track];
    if (!track) return no('No such action.');
    const spaces = unit.tracks[a.track], start = firstFree(spaces), can = stopsFor(st, unit, a.track);
    if (!can.length && stopsFrom(track, spaces).length) return no('Its quick action was already used this round.');
    if (!can.length) return no(track.slots[0].b === 'w' ? 'Already used this turn.' : 'Every space is filled.');
    if (dice.some((d) => !fits(card.abilityDice, d))) return no(`Uses ${[...card.abilityDice].map((c) => COLOR_NAME[c]).join(' or ')} dice only.`);
    if (!can.includes(dice.length)) return no(`Place ${can.length > 2 && can.length === can[can.length - 1] ? `1 to ${can.length}` : can.join(' or ')} ${can[can.length - 1] === 1 ? 'die' : 'dice'}.`);
    const order = arrange(track, spaces, start, dice);
    if (!order) {
      const rels = [...new Set(track.slots.slice(start, start + dice.length).map((s, i) => (start + i ? s.rel : null)).filter(Boolean))];
      const g = track.groups.filter((x) => completes(x, start, dice.length));
      return no('Needs ' + [rels.map((r) => REL_TEXT[r]).join(', then '), g.length ? `linked spaces totalling at least ${g.map((x) => x.min).join(' / ')}` : ''].filter(Boolean).join('; ') + '.');
    }
    const plan = trackPlan(track, spaces, start, order);
    if (!CFG.allowNegativeGlory && p.glory < -plan.glory) return no(`Costs ${-plan.glory} Glory; you have ${p.glory}.`);
    if (p.strength < -plan.strength) return no(`Costs ${-plan.strength} Strength; you have ${p.strength}.`);
    if (a.strike) {
      if (!track.kind.includes('spell')) return no('Only a Spell can strike a Mage.');
      if (!plan.power) return no('Complete a linked group to cast the spell.');
      const e = aimError(st, p, 'spell', a.strike);
      if (e) return no(e);
      plan.fx = [];
    }
    return { ok: true, plan };
  }

  function checkAttack(st, p, card, a) {
    const unit = unitOf(p, card.id);
    if (!unit || !hasLine(card.id, ['attack'])) return no('This card cannot attack.');
    if (unit.attacks >= CFG.attacksPerUnit) return no('Already attacked this turn.');
    const base = attackOf(unit), cubes = a.cubes || 0;
    if (!base) return no('Place dice on its Attack first.');
    if (!Number.isInteger(cubes) || cubes < 0 || cubes > p.tokens.attack) return no(`You have ${p.tokens.attack} Attack cubes.`);
    const e = aimError(st, p, 'attack', a.target);
    if (e) return no(e);
    return { ok: true, plan: { power: base + cubes, guard: a.target === 'player' ? 0 : guardOf(unitOf(rival(st, p), a.target), 'attack') } };
  }

  // ---------------------------------------------------------------- effects
  const ORDER = { gain: 1, exchange: 2, payTime: 3, time: 4, add: 5, reroll: 6, set: 7, break: 8, refresh: 9 };

  // runs what needs no decision; returns the effects that do
  function run(st, p, fx, src) {
    const waiting = [], push = (q) => waiting.push({ ...q, p: p.index, src });
    fx.forEach((f) => {
      const n = f.times || 1;
      switch (f.t) {
        case 'glory': glory(st, p, f.n * n, 'Summon bonuses'); break;
        case 'strength': strength(p, f.n * n); break;
        case 'add': for (let i = 0; i < n; i++) push({ t: 'add', c: f.c }); break;
        case 'max': p.maxDice[f.c] = CFG.raisedMaxDice; break;
        case 'break': push({ t: 'break', c: f.c }); break;
        case 'gain': for (const c of f.dice) { if (c === '*') push({ t: 'gain' }); else gainDie(st, p, c); } break;
        case 'time': for (let i = 0; i < f.n * n; i++) push({ t: 'time' }); break;
        case 'payTime': push({ t: 'payTime', times: n }); break;
        case 'refresh': push({ t: 'refresh' }); break;
        case 'exchange': push({ t: 'exchange', give: f.give, get: f.get, times: n }); break;
        case 'set': push({ t: 'set', c: f.c }); break;
        case 'reroll': push({ t: 'reroll', c: f.c, n: f.n }); break;
      }
    });
    return waiting.sort((a, b) => ORDER[a.t] - ORDER[b.t]);
  }

  // gain Time: one of your cards with an empty summon space; the space decides the colour
  const timeCost = (u) => { const c = byId[u.id]; return c.summonPenalty[u.summon.length - c.summon.length] || { s: 0 }; }; // a gained die pays and earns what is printed, like any other
  const timeable = (p) => p.units.filter((u) => u.summon.length < 6 && p.strength >= timeCost(u).s);
  const timeColors = (u) => { const c = byId[u.id], k = u.summon.length; return COLORS.filter((x) => k >= c.summon.length || fits(c.summon[k], { c: x })); };

  // gain Attack, Defense, Ward or Construct: the next space of that line, if the signs allow some value
  const GROW = { attack: 'R', defense: 'R', ward: 'B', construct: 'Y' };
  function spot(u, kind) {
    const card = byId[u.id], i = lineOf(card, [kind]);
    if (i < 0) return null;
    const t = card.tracks[i], spaces = u.tracks[i], k = firstFree(spaces), sl = t.slots[k];
    if (!sl || !stopsFrom(t, spaces).includes(1) || (kind !== 'construct' && sl.b !== 'k' && sl.b !== 't')) return null;
    const vals = [1, 2, 3, 4, 5, 6].filter((v) => !sl.rel || !k || !spaces[k - 1] || REL[sl.rel](spaces[k - 1].v, v));
    if (!vals.length) return null;
    const next = t.slots[k + 1] && t.slots[k + 1].rel;
    const ask = vals.length > 1 && (next === '=' || t.groups.some((g) => k >= g.from && k <= g.to)); // the value matters later: the player decides
    return { track: i, k, vals, ask, s: sl.s || 0, g: sl.g || 0, best: next === '<' || next === '<=' ? vals[0] : vals[vals.length - 1] }; // otherwise leave the most room for the next die
  }
  const addable = (p, kind) => p.units.filter((u) => { const x = spot(u, kind); return x && p.strength >= x.s && (CFG.allowNegativeGlory || p.glory >= x.g); });
  function grow(st, p, u, kind, v, src) { // a gained die pays and earns what is printed, like any other
    const s = spot(u, kind), track = byId[u.id].tracks[s.track], d = newDie(st, GROW[kind], v);
    const fx = trackPlan(track, u.tracks[s.track], s.k, [d]).fx;
    u.tracks[s.track][s.k] = d;
    glory(st, p, -s.g, 'Penalties'); strength(p, -s.s);
    log(st, p, `adds one ${cap(kind)} die to ${byId[u.id].name}.`);
    if (u.tracks[s.track].filter(Boolean).length >= 5) claim(st, 'ritual', p);
    st.pending.unshift(...run(st, p, fx, src));
  }

  const buildDice = (u) => { const i = lineOf(byId[u.id], ['construct']); return i < 0 ? [] : u.tracks[i].filter(Boolean); };
  const refreshable = (p) => p.units.filter((u) => buildDice(u).length);

  const breakable = (st, p, c) => rival(st, p).units.filter((u) => lineDice(u, [c]).length);
  const reactions = (st, p) => p.units.flatMap((u) => byId[u.id].tracks.map((t, i) => ({ unit: u, i, t })))
    .filter(({ unit, i, t }) => t.thunder && unit.quick !== roundNo(st) && unit.tracks[i].slice(t.thunder.from).every((d) => d === null))
    .filter(({ unit, t }) => {
      const n = t.thunder.to - t.thunder.from + 1, ds = p.dice.filter((d) => fits(byId[unit.id].abilityDice, d)).sort((a, b) => b.v - a.v).slice(0, n);
      return ds.length === n && pips(ds) >= t.thunder.min;
    });

  // can the player do anything with this pending effect?
  function possible(st, q) {
    const p = st.players[q.p];
    switch (q.t) {
      case 'gain': case 'value': case 'battle': return true;
      case 'time': return timeable(p).length > 0;
      case 'payTime': return p.dice.length > 0 && timeable(p).length > 0;
      case 'add': return addable(p, q.c).length > 0;
      case 'refresh': return refreshable(p).length > 0;
      case 'set': case 'reroll': return p.dice.some((d) => fits(q.c, d));
      case 'exchange': return !!exchangeSeat(p.dice, q.give);
      case 'break': return breakable(st, p, q.c).length > 0;
      case 'react': return reactions(st, p).length > 0;
    }
    return false;
  }
  const exchangeSeat = (dice, give) => (dice.length >= give.length ? seat(dice, [...give]) : null);

  function settle(st) { // resolve battles, drop effects that can do nothing, answer forced ones, check challenges
    for (;;) {
      const q = st.pending[0];
      if (!q) break;
      if (q.t === 'battle') { st.pending.shift(); battle(st, q); continue; }
      if (q.t === 'roll') { st.pending.shift(); roll(st, st.players[q.p]); continue; }
      if (q.t === 'endTurn') { st.pending.shift(); finishTurn(st); return; }
      if (!possible(st, q)) { st.pending.shift(); continue; }
      if (q.t === 'react') st.quick = true; // asked this turn
      break;
    }
    challenges(st);
  }

  function checkChoice(st, a) {
    const q = st.pending[0];
    if (!q) return no('Nothing to choose.');
    const p = st.players[q.p], yes = { ok: true, plan: {} };
    if (a.skip) return q.t === 'gain' ? no('Choose a colour.') : q.t === 'value' ? no('Choose a value.') : yes;
    const die = p.dice.find((d) => d.id === a.die);
    switch (q.t) {
      case 'gain': return (q.colors || COLORS).includes(a.color) ? yes : no('That colour does not fit.');
      case 'time': return timeable(p).some((u) => u.id === a.id) ? yes : no('Choose one of your cards with an empty summon space.');
      case 'add': return addable(p, q.c).some((u) => u.id === a.id) ? yes : no(`Choose one of your cards with room for ${cap(q.c)}.`);
      case 'value': return q.vals.includes(a.value) ? yes : no(`Choose ${q.vals.join(', ')}.`);
      case 'refresh': return refreshable(p).some((u) => u.id === a.id) ? yes : no('Choose one of your cards with dice on Construct.');
      case 'payTime': return die ? yes : no('Choose a die to give up.');
      case 'break': return breakable(st, p, q.c).some((u) => u.id === a.id) ? yes : no(`Choose a rival card with ${cap(q.c)} dice.`);
      case 'set':
        if (!die || !fits(q.c, die)) return no(`Choose a ${q.c === '*' ? '' : COLOR_NAME[q.c] + ' '}die from your pool.`);
        return Number.isInteger(a.value) && a.value >= 1 && a.value <= 6 ? yes : no('Choose a value from 1 to 6.');
      case 'reroll': {
        const ds = pick(p, a.dice || []);
        if (q.n > 18) return COLORS.includes(a.color) && fits(q.c, { c: a.color }) && p.dice.some((d) => d.c === a.color) ? yes : no('Choose a colour you have in your pool.');
        if (!ds || !ds.length) return no('Choose dice to reroll.');
        if (ds.length > q.n) return no(`Reroll at most ${q.n}.`);
        return ds.every((d) => fits(q.c, d)) ? yes : no(`Only ${COLOR_NAME[q.c]} dice.`);
      }
      case 'exchange': {
        const ds = pick(p, a.dice || []);
        if (!ds || ds.length !== q.give.length) return no(`Choose ${q.give.length} to give up.`);
        return exchangeSeat(ds, q.give) ? yes : no(`Give up ${needText([...q.give])}.`);
      }
      case 'react': {
        const r = reactions(st, p).find((x) => x.unit.id === a.id), ds = pick(p, a.dice || []);
        if (!r) return no('Choose a Mage that can react.');
        const { from, to, min } = r.t.thunder;
        if (!ds || ds.length !== to - from + 1) return no(`Place ${to - from + 1} blue ${to > from ? 'dice' : 'die'}.`);
        if (!ds.every((d) => fits(byId[a.id].abilityDice, d))) return no('Uses blue dice only.');
        if (pips(ds) < min) return no(`Needs a total of ${min}.`);
        const sl = r.t.slots.slice(from, to + 1);
        return { ok: true, plan: { order: ds, start: from, track: r.i, fx: sl.flatMap((s) => s.fx), glory: -price(r.t.slots.map((s) => s.g), from, to + 1), strength: 0 } };
      }
    }
    return no('Unknown effect.');
  }

  function applyChoice(st, a, plan) {
    const q = st.pending.shift(), p = st.players[q.p];
    if (a.skip) { settle(st); return; }
    const die = p.dice.find((d) => d.id === a.die);
    switch (q.t) {
      case 'gain': if (q.on) addTime(st, p, unitOf(p, q.on), a.color, q.src); else gainDie(st, p, a.color); break;
      case 'time': {
        const u = unitOf(p, a.id), colors = timeColors(u);
        if (colors.length === 1) addTime(st, p, u, colors[0], q.src); else st.pending.unshift({ t: 'gain', p: q.p, src: q.src, on: a.id, colors });
        break;
      }
      case 'payTime': take(p, [die]); st.pending.unshift(...Array.from({ length: q.times }, () => ({ t: 'time', p: q.p, src: q.src }))); break; // one die pays for all
      case 'add': {
        const u = unitOf(p, a.id), s = spot(u, q.c);
        if (s.ask) st.pending.unshift({ t: 'value', p: q.p, src: q.src, id: a.id, c: q.c, vals: s.vals }); else grow(st, p, u, q.c, s.best, q.src);
        break;
      }
      case 'value': grow(st, p, unitOf(p, q.id), q.c, a.value, q.src); break;
      case 'refresh': {
        const u = unitOf(p, a.id), i = lineOf(byId[u.id], ['construct']);
        if (CFG.constructRefresh === 'pool') toFree(p, buildDice(u));
        u.tracks[i] = Array(6).fill(null);
        log(st, p, `refreshes the Construct of ${byId[u.id].name}.`);
        break;
      }
      case 'break': {
        const o = rival(st, p), u = unitOf(o, a.id), i = lineOf(byId[u.id], [q.c]), d = lineDice(u, [q.c]).pop();
        u.tracks[i][u.tracks[i].indexOf(d)] = null; // lost to the general supply
        log(st, p, `knocks a die off the ${cap(q.c)} of ${byId[u.id].name}.`);
        break;
      }
      case 'set': die.v = a.value; break;
      case 'reroll': p.dice.filter((d) => (q.n > 18 ? d.c === a.color : a.dice.includes(d.id))).forEach((d) => { d.v = d6(st); }); break;
      case 'exchange': {
        p.dice = p.dice.filter((d) => !a.dice.includes(d.id));
        const next = [];
        for (const c of q.get.repeat(q.times || 1)) { if (c === '*') next.push({ t: 'gain', p: q.p, src: q.src }); else gainDie(st, p, c); } // one payment, paid out for each card
        st.pending.unshift(...next);
        break;
      }
      case 'react': {
        const u = unitOf(p, a.id);
        take(p, plan.order); u.quick = roundNo(st);
        plan.order.forEach((d, i) => { u.tracks[plan.track][plan.start + i] = d; });
        glory(st, p, plan.glory, 'Penalties');
        log(st, p, `reacts with ${byId[a.id].name}.`);
        st.pending.unshift(...run(st, p, plan.fx, a.id), q); // another Mage may react too
        break;
      }
    }
    settle(st);
  }

  // ---------------------------------------------------------------- time
  function addTime(st, p, u, c, src) {
    const x = timeCost(u);
    u.summon.push(newDie(st, c)); strength(p, -x.s);
    log(st, p, `gains Time on ${byId[u.id].name}${x.s ? ` (−${x.s} Strength)` : ''}.`);
    st.pending.unshift(...run(st, p, x.fx || [], src));
  }
  function emptyCard(p, u) { // a card leaves play: dice on white spaces (time dice too) return, all others go to the general supply
    if (CFG.timeDice === 'supply') return;
    const card = byId[u.id];
    toFree(p, [...u.summon, ...u.tracks.flatMap((t, i) => t.filter((d, k) => d && card.tracks[i].slots[k].b === 'w'))]);
  }
  function exhaust(st, p, id) { // the last time die returns to the free pool; with none left the card retires
    const u = unitOf(p, id);
    if (u.summon.length) { const d = u.summon.pop(); if (CFG.timeDice !== 'supply') toFree(p, [d]); return; }
    p.units = p.units.filter((x) => x !== u);
    emptyCard(p, u);
    p.retired.push(id);
    log(st, p, `retires ${byId[id].name} (${byId[id].glory} Glory at the end).`);
  }

  // ---------------------------------------------------------------- battle
  function battle(st, q) {
    const p = st.players[q.by], o = rival(st, p), a = unitOf(p, q.from), spell = q.how === 'spell', direct = q.target === 'player';
    const t = direct ? null : unitOf(o, q.target);
    if (!a || (!t && !direct)) return;
    const power = spell ? q.power : attackOf(a) + q.cubes, verb = spell ? 'strikes' : 'attacks', rep = { type: 'battle', by: p.index, how: q.how, from: a.id, target: q.target, power };
    if (direct) {
      const lost = Math.min(power, o.strength);
      strength(o, -power);
      log(st, p, `${verb} ${o.name} with ${byId[a.id].name}: −${lost} Strength.`);
      st.reports.push({ ...rep, guard: 0, saved: 0, lost, dead: false });
      return;
    }
    const c = GUARD[q.how], i = lineOf(byId[t.id], [c]), line = lineDice(t, [c]), guard = guardOf(t, q.how);
    line.slice(Math.max(0, line.length - power)).forEach((d) => { t.tracks[i][t.tracks[i].indexOf(d)] = null; }); // one die each, from the end, to the supply
    const left = Math.max(0, power - guard), saved = left > 0 && o.tokens[c] >= left ? left : 0;
    o.tokens[c] -= saved;
    const dead = left > saved;
    if (dead) {
      o.units = o.units.filter((u) => u !== t);
      emptyCard(o, t);
      p.trophies.push(t.id);
      if (edict(st, 'war')) glory(st, p, 2, 'Age Bonuses');
    }
    log(st, p, `${verb} ${byId[t.id].name} with ${byId[a.id].name}, ${power} against ${guard}${saved ? ` + ${saved} ${cap(c)}` : ''}: ${dead ? 'defeated' : 'it holds'}.`);
    st.reports.push({ ...rep, guard, saved, cube: c, dice: Math.min(power, line.length), dead });
  }

  // ---------------------------------------------------------------- actions
  function apply(st, a) {
    const r = check(st, a);
    if (!r.ok) return r;
    const p = st.players[st.current], card = byId[a.id], plan = r.plan;
    if (a.type === 'choose') { applyChoice(st, a, plan); return r; }
    if (a.type === 'endTurn') { // a quick action is possible on any turn: the rival is asked once, unless an attack already asked
      if (!st.quick) st.pending.push({ t: 'react', p: 1 - p.index, battle: null });
      st.pending.push({ t: 'endTurn', p: p.index });
      settle(st); return r;
    }
    if (a.type === 'nextPhase') { if (st.phase) st.phase = nextPhase(st); else prepare(st); return r; }
    if (plan.order) take(p, plan.order);
    if (a.type === 'recruit' || a.type === 'reserve') st.taken = (st.taken || 0) + 1;

    if (a.type === 'recruit') { // all recruiting dice go to the common reserve
      st.market = st.market.filter((x) => x !== card.id);
      p.reserved = p.reserved.filter((x) => x !== card.id);
      p.hand.push(card.id);
      glory(st, p, plan.glory, 'Recruiting');
      log(st, p, `recruits ${card.name}${plan.glory ? ` (+${plan.glory} Glory)` : ''}.`);
      st.pending.push(...run(st, p, plan.fx, card.id));
    } else if (a.type === 'reserve') {
      st.market = st.market.filter((x) => x !== card.id);
      p.reserved.push(card.id);
      glory(st, p, plan.glory, 'Penalties');
      log(st, p, `reserves ${card.name} (−${card.reserve.glory} Glory).`);
    } else if (a.type === 'summon') {
      strength(p, plan.strength);
      p.hand = p.hand.filter((x) => x !== card.id);
      p.units.push({ id: card.id, summon: plan.order, tracks: card.tracks.map(() => Array(6).fill(null)), attacks: 0 });
      p.summonedThisAge.push(card.faction);
      log(st, p, `summons ${card.name}.`);
      st.pending.push(...run(st, p, [...plan.bonus, ...plan.fx, ...(card.anchorReturns ? [{ t: 'reroll', c: card.summon[0], n: 1 }] : [])], card.id));
    } else if (a.type === 'activate') {
      const unit = unitOf(p, card.id), track = card.tracks[a.track], spaces = unit.tracks[a.track];
      plan.order.forEach((d, i) => { spaces[plan.start + i] = d; });
      if (track.thunder && plan.start + plan.order.length > track.thunder.from) unit.quick = roundNo(st);
      glory(st, p, plan.glory, 'Penalties');
      strength(p, plan.strength);
      const n = plan.order.length;
      log(st, p, `places ${n} ${n === 1 ? 'die' : 'dice'} on ${track.kind.map(kindName).join(' + ')} of ${card.name}.`);
      if (spaces.filter(Boolean).length >= 5) claim(st, 'ritual', p);
      st.pending.push(...run(st, p, plan.fx, card.id));
      if (a.strike) declare(st, p, { how: 'spell', from: card.id, target: a.strike, power: plan.power });
    } else if (a.type === 'attack') {
      unitOf(p, card.id).attacks++;
      p.tokens.attack -= a.cubes || 0;
      declare(st, p, { how: 'attack', from: card.id, target: a.target, cubes: a.cubes || 0 });
    }
    settle(st);
    return r;
  }
  function declare(st, p, b) {
    st.pending.push({ t: 'react', p: 1 - p.index, src: b.from, battle: b }, { t: 'battle', p: p.index, by: p.index, ...b });
  }
  const kindName = (k) => ({ spell: 'Spell', tool: 'Repair', rally: 'Rally' }[k] || cap(k));

  // ---------------------------------------------------------------- Age Bonuses
  function claim(st, id, p) {
    const b = st.bonuses.find((x) => x.id === id);
    if (!b || b.claimed !== null) return;
    b.claimed = p.index;
    const n = CFG.ageBonusReward[st.age];
    glory(st, p, n, 'Age Bonuses');
    log(st, p, `completes ${AGE_BONUSES.find((x) => x.id === id).name} (+${n} Glory).`);
  }
  function challenges(st) {
    [st.players[st.current], st.players[1 - st.current]].forEach((p) => {
      if (p.summonedThisAge.length >= 3) claim(st, 'host', p);
      if (new Set(p.summonedThisAge).size >= 3) claim(st, 'alliance', p);
      if (p.strength >= 20) claim(st, 'titan', p);
    });
  }
  const ACHIEVE = {
    mighty: (p) => p.strength, builders: (p) => sum(p.units.map((u) => buildDice(u).length)),
    bulwark: (p) => sum(p.units.map((u) => lineDice(u, ['defense', 'ward']).length)), legion: (p) => p.units.length,
  };

  // ---------------------------------------------------------------- flow
  const whites = (p) => p.units.forEach((u) => byId[u.id].tracks.forEach((t, i) => { // white spaces give their dice back
    t.slots.forEach((s, k) => { const d = u.tracks[i][k]; if (d && s.b === 'w') { u.tracks[i][k] = null; toFree(p, [d]); } });
  }));
  // what step 5 will do, for the screen
  const upkeep = (p) => ({
    back: p.units.flatMap((u) => byId[u.id].tracks.flatMap((t, i) => u.tracks[i].filter((d, k) => d && t.slots[k].b === 'w'))),
    time: p.units.filter((u) => u.summon.length).map((u) => ({ id: u.id, die: u.summon[u.summon.length - 1], left: u.summon.length - 1 })),
    retire: p.units.filter((u) => !u.summon.length).map((u) => ({ id: u.id, lost: u.tracks.flatMap((t, i) => t.filter((d, k) => d && byId[u.id].tracks[i].slots[k].b !== 'w')) })),
  });

  // step 5: white spaces give back, every card spends one time die, cards without one retire
  function finishTurn(st) {
    const p = st.players[st.current];
    st.players.forEach(whites); // the rival's too: dice they used for a reaction
    p.units.map((u) => u.id).forEach((id) => exhaust(st, p, id));
    if (st.turnOfRound === 0) { st.turnOfRound = 1; st.current = 1 - st.current; startTurn(st); return; }
    st.market = [];
    if (CFG.alternateFirstPlayer) st.first = 1 - st.first;
    if (st.round < CFG.roundsPerAge) { startRound(st); return; }
    endAge(st);
  }

  const cardGlory = (ids) => sum(ids.map((id) => byId[id].glory));
  // Glory already earned by retired cards and trophies, counted when the game ends
  const promised = (p) => cardGlory([...p.retired, ...p.trophies]);

  function endAge(st) {
    const final = st.age === CFG.ages;
    const rep = { type: 'age', age: st.age, final, sides: st.players.map(() => ({ rows: [] })) };
    const score = (p, name, n, from) => { if (n) { glory(st, p, n, from); rep.sides[p.index].rows.push([name, n]); } };
    st.bonuses.forEach((b) => {
      const f = ACHIEVE[b.id];
      if (!f) return;
      const v = st.players.map(f), best = Math.max(...v);
      st.players.forEach((p, i) => { if (best > 0 && v[i] === best) score(p, AGE_BONUSES.find((x) => x.id === b.id).name, CFG.ageBonusReward[st.age], 'Age Bonuses'); });
    });
    st.players.forEach((p) => {
      const m = CFG.strengthMilestones.find(([need]) => p.strength >= need);
      if (m) score(p, `Strength ${m[0]}+`, m[1], 'Strength');
      if (final) {
        score(p, 'Retired cards', cardGlory(p.retired), 'Retired cards');
        if (CFG.scoreCardsInPlay) score(p, 'Cards still in play', cardGlory(p.units.map((u) => u.id)), 'Cards in play');
        score(p, 'Trophies', cardGlory(p.trophies), 'Trophies');
      }
      rep.sides[p.index].total = p.glory;
    });
    st.reports.push(rep);
    if (!final) { startAge(st, st.age + 1); return; }
    st.status = 'over'; st.pending = [];
    const [a, b] = st.players;
    st.winner = a.glory !== b.glory ? (a.glory > b.glory ? 0 : 1) : a.strength !== b.strength ? (a.strength > b.strength ? 0 : 1) : null;
    log(st, null, st.winner === null ? 'The game ends in a draw.' : `${st.players[st.winner].name} wins with ${st.players[st.winner].glory} Glory.`);
  }

  const api = { PHASES, nextPhase, canTake, upkeep, newGame, check, apply, fits, count, possible, trackFits, trackPlan, firstFree, stopsFrom, bonusFx, seat, room, owned, kindName, price,
    attackOf, guardOf, valueOf, lineDice, hasLine, targets, breakable, timeable, timeCost, stopsFor, timeColors, spot, addable, buildDice, refreshable, reactions, unitOf, ownerOf, cardDice, promised, pips, BACK, COLORS, COLOR_NAME, REL, CFG, DATA };
  if (node) module.exports = api; else root.Engine = api;
})(typeof window !== 'undefined' ? window : globalThis);
