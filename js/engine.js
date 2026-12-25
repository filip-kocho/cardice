/* Rules engine. The only place that decides what is legal.
   State is plain JSON: save it, restore it, or send it over a network.

   newGame(opts)          -> state
   check(state, action)   -> { ok, error, plan }     never changes state
   apply(state, action)   -> { ok, error, plan }     changes state

   Actions
     { type:'recruit',  id, dice }                  market or reserved card
     { type:'reserve',  id, dice }
     { type:'summon',   id, dice }
     { type:'activate', id, track, dice, strike }   strike: rival card a spell attacks (needed only when there is a choice)
     { type:'attack',   id, target }                a rival card, or 'player' (several rivals: 'player0' to 'player3') for their Strength
     { type:'choose',   ... }                       answers state.pending[0] (its owner is pending[0].p)
     { type:'endTurn' }

   Where dice live:  player.dice   the free pool
                     unit.summon   the exhaustion column
                     unit.tracks   six spaces per action, null when empty                       */
(function (root) {
  const node = typeof module !== 'undefined';
  const CFG = node ? require('./config.js') : root.CONFIG;
  const DATA = node ? require('./cards.js') : root.DATA;
  const { AGE_BONUSES, AGE_CARDS, CARDS, byId } = DATA;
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
      version: 10, rng: (opts.seed === undefined ? Math.floor(Math.random() * 2 ** 31) : opts.seed) | 0,
      status: 'playing', age: 0, round: 0, first: 0, current: 0, turnOfRound: 0, phase: 0,
      market: [], deck: [], discard: [], bonuses: [], usedBonuses: [], pending: [], reports: [], log: [], nextDie: 1, players: [],
    };
    const n = Math.min(CFG.maxPlayers, Math.max(2, opts.count || (opts.players || []).length));
    for (let i = 0; i < n; i++) {
      const o = (opts.players || [])[i] || {};
      const p = {
        index: i, name: o.name || `Player ${i + 1}`, bot: !!o.bot,
        strength: CFG.startStrength, glory: CFG.startGlory,
        dice: [], maxDice: { R: CFG.maxDicePerColor, B: CFG.maxDicePerColor, Y: CFG.maxDicePerColor },
        hand: [], reserved: [], units: [], retired: [], trophies: [], free: [], summoned: [], marks: [], retiredIn: {}, gloryFrom: { Start: CFG.startGlory },
      };
      st.players.push(p);
      COLORS.forEach((c) => { for (let k = 0; k < CFG.startDice[c]; k++) gainDie(st, p, c); }); // rolled in the first Prepare step
    }
    st.first = opts.first === undefined ? Math.floor(rand(st) * n) : opts.first;
    st.seq = clockwise(st, st.first - 1 + n).map((p) => p.index);
    st.seq.forEach((i, k) => { st.players[i].at = n - k; }); st.moved = n; // the discs start in one stack, the first player on top
    startAge(st, 1);
    return st;
  }

  function startAge(st, age) {
    st.age = age; st.round = 0;
    st.deck = shuffle(st, CARDS.filter((c) => c.age === age).map((c) => c.id));
    st.bonuses = [];
    log(st, null, `Age ${'I'.repeat(age)} – ${CFG.ageNames[age]} – begins.`);
    startRound(st);
  }

  function startRound(st) {
    st.round++; st.turnOfRound = 0;
    const live = alive(st); st.turns = live.length;
    if (st.round > 1 || st.age > 1) { // the first round of the game is drawn by lot
      const goes = { least: 1, most: -1 }[CFG.firstPlayer], round = clockwise(st, st.first).filter((p) => !p.out);
      const line = goes ? round.slice().sort((a, b) => goes * (a.glory - b.glory) || onTop(a, b)) : round, [a, b] = line;
      st.first = a.index; st.seq = (CFG.turnOrder === 'track' ? line : clockwise(st, st.first - 1 + st.players.length).filter((p) => !p.out)).map((p) => p.index);
      log(st, a, !goes ? 'goes first this round.' : a.glory !== b.glory ? `has the ${CFG.firstPlayer} Glory and goes first.` : 'is on top of the stack on the Glory track and goes first.');
    }
    st.current = st.first;
    st.market = st.deck.splice(0, marketSize(st));
    if (CFG.ageCardRounds.includes(st.round)) dealAgeCard(st);
    startTurn(st);
  }
  const marketSize = (st) => CFG.cardsPerRound - CFG.extraPerTurn * ((st.turns || 2) - 1); // cards dealt at the start of the round
  function dealAgeCard(st) { // its slot shows the line of the current Age
    const card = shuffle(st, AGE_CARDS.filter((x) => !st.usedBonuses.includes(x.id)))[0];
    if (!card) return;
    const id = card.lines[st.age - 1], x = AGE_BONUSES.find((y) => y.id === id);
    st.usedBonuses.push(card.id);
    st.bonuses.push({ id, card: card.id, claimed: null, base: st.players.map((p) => [p.summoned.length, p.trophies.length]) }); // "from now on" counts from here
    log(st, null, `${x.type}: ${x.name}. ${x.text}`);
  }

  function startTurn(st, extra = 0) { // extra: cards dealt now, for this turn and for the turn of a player who has just lost
    const p = st.players[st.current];
    st.phase = 0; st.taken = 0; st.kept = 0; st.asked = []; st.traded = {};
    const dealt = st.deck.splice(0, extra);
    st.market.push(...dealt);
    if (dealt.length) log(st, p, `goes ${['first', 'second', 'third', 'last'][st.turnOfRound === st.turns - 1 && st.turns > 2 ? 3 : st.turnOfRound]} and ${dealt.length > 1 ? 'new cards are' : 'a new card is'} dealt: ${dealt.map((id) => byId[id].name).join(', ')}.`);
    p.units.forEach((u) => { u.attacks = 0; });
    if (!p.free.length && !CFG.prepareDice && !p.units.some((u) => byId[u.id].income) && !affords(p, CFG.trade.die, 0) && !(CFG.trade.card && p.hand.length)) st.phase = 1; // nothing to prepare, and no die can be bought or gained
    settle(st);
  }

  // step 0: the Workers produce into the free pool, then the free pool is rolled into the active pool
  function prepare(st) {
    const p = st.players[st.current];
    st.phase = 1;
    gainDice(st, p, '*'.repeat(CFG.prepareDice));
    if (count(p, 'worker') && edict(st, 'harvest')) glory(st, p, 1, 'Age Fates');
    p.units.forEach((u) => {
      const inc = byId[u.id].income;
      if (inc) gainDice(st, p, inc.dice, u.id);
    });
    st.pending.push({ t: 'roll', p: p.index });
    settle(st);
  }
  function roll(st, p) { // an active pool holds a limited number of each colour; each die that does not fit goes back to the common pool
    let over = 0;
    p.free.splice(0).forEach((d) => { if (p.dice.filter((x) => x.c === d.c).length < p.maxDice[d.c]) { d.v = d6(st); p.dice.push(d); } else over++; });
    if (over) log(st, p, `has no room for ${over} ${over > 1 ? 'dice: they go' : 'die: it goes'} back to the common pool.`);
  }

  // ---------------------------------------------------------------- helpers
  const count = (p, f) => p.units.filter((u) => byId[u.id].faction === f).length;
  // the three areas of a player's table, each with a limited number of spaces
  const area = (id) => (byId[id].faction === 'worker' || byId[id].faction === 'engineer' ? byId[id].faction : 'front');
  const AREA_NAME = { front: 'fighter', worker: 'Worker', engineer: 'Engineer' };
  const spacesOf = (a) => (CFG.spaces && CFG.spaces[a]) || Infinity;
  const full = (p, id) => p.units.filter((u) => area(u.id) === area(id)).length >= spacesOf(area(id));
  const fits = (colors, d) => colors === '*' || colors.includes(d.c);
  const alive = (st) => st.players.filter((p) => !p.out); // out: this player lost all Strength in a game of three or four
  const clockwise = (st, i) => st.players.map((_, k) => st.players[(i + 1 + k) % st.players.length]); // everyone, starting after player i
  const onTop = (a, b) => (b.at || 0) - (a.at || 0); // two discs on one space of the Glory track: the one that came last lies on top
  const track = (st) => st.players.slice().sort((a, b) => a.glory - b.glory || onTop(a, b)); // the discs along the Glory track, each stack from top to bottom
  const order = (st) => (st.seq && st.seq[0] === st.first ? st.seq.map((i) => st.players[i]) : clockwise(st, st.first - 1 + st.players.length)).filter((p) => !p.out || p.out === roundNo(st)); // who plays when in this round
  const rivals = (st, p) => clockwise(st, p.index).filter((o) => o !== p && !o.out);
  // types that count together: a hybrid with its two commons, a Warlord with all hybrids
  const HYBRID = { machine: ['knight', 'engineer'], beast: ['knight', 'mage'], alchemist: ['mage', 'engineer'] };
  const addedText = (plan) => `${plan.order.map((d) => d.v).join(' + ')} = ${plan.total - plan.added}, +1 from the Edict of Masonry = ${plan.total}`;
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
    if (!n) return;
    p.at = st.moved = (st.moved || 0) + 1; // the disc moves, and lands on top of any other there
    p.glory += n; p.gloryFrom[from] = (p.gloryFrom[from] || 0) + n;
  }
  // can this price be paid? Glory down to 0, Strength down to the last point: 0 Strength loses the game
  const unpaid = (p, s, g) => (s > 0 && p.strength - s < CFG.keepStrength ? `Costs ${s} Strength; you have ${p.strength}${p.strength >= s ? ', and with none left you lose' : ''}.` : g > 0 && p.glory < g ? `Costs ${g} Glory; you have ${p.glory}.` : null);
  const affords = (p, s, g) => !unpaid(p, s, g);
  const marksPassed = (p, from, to) => (to > 0 ? CFG.strengthDice.filter((m) => from > m && to <= m && !(p.marks || []).includes(m)) : []);
  // Strength above the maximum is not lost: each extra point becomes 1 Glory [designer]
  function strength(st, p, n) {
    const was = p.strength, over = Math.max(0, was + n - CFG.maxStrength);
    p.strength = Math.max(0, Math.min(CFG.maxStrength, p.strength + n));
    if (over) { glory(st, p, over * CFG.gloryPerExtraStrength, 'Extra Strength'); log(st, p, `has no room for ${over} more Strength (+${over * CFG.gloryPerExtraStrength} Glory).`); }
    marksPassed(p, was, p.strength).forEach((m) => { // a die printed on the track: once in the game for each of these spaces
      (p.marks = p.marks || []).push(m); st.pending.unshift({ t: 'gain', p: p.index, mark: m });
      log(st, p, `drops to ${p.strength} Strength and gains the die on space ${m}.`);
    });
  }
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
  const solid = (track, dice, kinds) => dice.filter((d, i) => d && (track.slots[i].b === 'k' || track.slots[i].b === 't') && (!kinds || !track.slots[i].as || track.slots[i].as.some((k) => kinds.includes(k)))); // `as`: a space that counts for only one protection
  function lineDice(u, kinds) { // dice that count as Attack, Defense or Ward on this card
    const card = byId[u.id], i = lineOf(card, kinds);
    return i < 0 ? [] : solid(card.tracks[i], u.tracks[i], kinds);
  }
  const GUARD = { attack: 'defense', spell: 'ward' }; // what stops what
  const hasLine = (id, kinds) => lineOf(byId[id], kinds) >= 0;
  const valueOf = (u, kind) => (hasLine(u.id, [kind]) ? CFG.printedValue + lineDice(u, [kind]).length : 0); // printed value + number of dice
  const attackOf = (u) => valueOf(u, 'attack');
  const guardOf = (u, how) => valueOf(u, GUARD[how]);
  const backOf = (u, how) => (how === 'attack' ? attackOf(u) : 0); // what a defending card strikes back with: nothing against a spell [designer]
  const clash = (u, t, how) => (t ? { guard: guardOf(t, how), back: backOf(t, how), own: guardOf(u, how) } : { guard: 0, back: 0, own: 0 });
  // warriors fight warriors, Mages fight Mages; nobody there: the blow lands on the rival's Strength
  const targets = (st, p, how) => rivals(st, p).flatMap((o) => defenders(o, how));
  const defenders = (o, how) => o.units.filter((u) => hasLine(u.id, [GUARD[how]]));
  // the name of a rival as a target: 'player' between two, 'player0' to 'player3' among more
  const seatOf = (st, o) => 'player' + (st.players.length > 2 ? o.index : '');
  const struck = (st, p, target) => (/^player/.test(target) ? (target === 'player' ? (st.players.length === 2 ? st.players[1 - p.index] : null) : st.players[+target.slice(6)]) || null : null);
  // everything an attack may be aimed at, among all rivals: their defenders, or the Strength of a rival who has none [designer: each attacking card chooses its own]
  const aims = (st, p, how) => rivals(st, p).flatMap((o) => { const ds = defenders(o, how); return ds.length ? ds.map((u) => u.id) : [seatOf(st, o)]; });
  const victim = (st, p, target) => struck(st, p, target) || (ownerOf(st, target) === p ? null : ownerOf(st, target)); // the rival who is hit
  function aimError(st, p, how, target) {
    const list = aims(st, p, how), who = how === 'spell' ? 'Mage' : 'warrior';
    if (list.includes(target)) return null;
    if (st.players.length > 2 && target && struck(st, p, target)) return `${struck(st, p, target).name} has a ${who} to defend.`;
    return list.every((x) => x.startsWith('player')) ? `Your rival has no ${who} to defend: strike their Strength.` : `Choose a rival ${who}${list.some((x) => x.startsWith('player')) ? ', or a rival with none' : ''}.`;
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

  // one market card may be recruited and one more reserved each turn; the player's own reserved cards are free to recruit at any time in this step
  const canRecruit = (st) => !CFG.recruitsPerTurn || (st.taken || 0) < CFG.recruitsPerTurn;
  const canReserve = (st) => !CFG.reservesPerTurn || (st.kept || 0) < CFG.reservesPerTurn;
  const takenError = (what, n) => no(`You may ${what} only ${n === 1 ? 'one market card' : `${n} market cards`} each turn.`);

  // is there anything left to do in this phase? (a rough test: cards and enough dice)
  function work(st, p, phase) {
    if (phase === 1) return p.reserved.length > 0 || st.market.some((id) => canRecruit(st) || (canReserve(st) && byId[id].reserve));
    if (phase === 2) return p.hand.length > 0;
    if (phase === 5) return p.units.length > 0;
    return p.units.some((u) => {
      if (phase === 4) return attackOf(u) > 0 && u.attacks < CFG.attacksPerUnit;
      return byId[u.id].tracks.some((t, i) => {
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
  const phaseOf = (a) => PHASE_OF[a.type];

  // anyPhase: the computer uses it to plan ahead
  function check(st, a, anyPhase) {
    if (st.status !== 'playing') return no('The game is over.');
    const p = st.players[st.current];
    if (a.type === 'choose') return checkChoice(st, a);
    if (st.pending.length) return no('Finish the effect in progress first.');
    if (a.type === 'endTurn') return st.phase ? { ok: true, plan: {} } : no('Prepare your dice first.');
    if (a.type === 'nextPhase') return nextPhase(st) === null ? no('Nothing is left to do but end the turn.') : { ok: true, plan: {} };
    if (a.type === 'trade') return checkTrade(st, p, a);
    const card = byId[a.id];
    if (!card) return no('Unknown card.');
    if (!anyPhase && phaseOf(a) && phaseOf(a) !== st.phase) return no(`That belongs to the ${PHASES[phaseOf(a)]} step.`);
    if (a.type === 'attack') return checkAttack(st, p, card, a);
    const dice = pick(p, a.dice || []);
    if (!dice) return no('Those dice are not in your pool.');
    const f = { recruit: checkRecruit, reserve: checkReserve, summon: checkSummon, activate: checkActivate }[a.type];
    return f ? f(st, p, card, dice, a) : no('Unknown action.');
  }

  // the free actions of the player board
  function checkTrade(st, p, a) {
    const n = CFG.trade[a.kind], ok = { ok: true, plan: {} };
    if (CFG.tradesPerTurn && ((st.traded || {})[a.kind] || 0) >= CFG.tradesPerTurn) return no('You have already used this free action this turn.');
    if (a.kind === 'strength') return p.strength >= CFG.maxStrength ? no('Your Strength is at its highest.') : unpaid(p, 0, n) ? no(unpaid(p, 0, n)) : ok;
    if (a.kind === 'die') return !COLORS.includes(a.color) ? no('Choose a colour.') : unpaid(p, n, 0) ? no(unpaid(p, n, 0)) : ok;
    if (a.kind === 'card') return !n ? no('Unknown action.') : p.hand.includes(a.id) ? ok : no(p.hand.length ? 'Choose a card in your hand.' : 'You have no cards in your hand.');
    return no('Unknown action.');
  }
  // the dice a discarded card gives: how many, and the colours of its recruit cost to choose from
  const refund = (card) => ({ n: CFG.trade.card * card.age, colors: COLORS.filter((c) => card.recruit.some((x) => fits(x, { c }))) });
  function applyTrade(st, p, a) {
    const n = CFG.trade[a.kind], from = 'Free actions';
    st.traded[a.kind] = (st.traded[a.kind] || 0) + 1;
    if (a.kind === 'strength') { glory(st, p, -n, from); strength(st, p, 1); log(st, p, `exchanges ${n} Glory for 1 Strength.`); }
    if (a.kind === 'die') { strength(st, p, -n); gainDie(st, p, a.color); log(st, p, `exchanges ${n} Strength for a ${COLOR_NAME[a.color]} die.`); }
    if (a.kind === 'card') {
      const { n: k, colors } = refund(byId[a.id]);
      p.hand = p.hand.filter((id) => id !== a.id); st.discard.push(a.id);
      log(st, p, `discards ${byId[a.id].name} for ${k} ${k > 1 ? 'dice' : 'die'}.`);
      for (let i = 0; i < k; i++) if (colors.length > 1) st.pending.push({ t: 'gain', p: p.index, src: a.id, colors }); else { gainDie(st, p, colors[0]); receipt(st, p, a.id).got += colors[0]; }
    }
  }

  function checkRecruit(st, p, card, dice) {
    const held = p.reserved.includes(card.id);
    if (!st.market.includes(card.id) && !held) return no('This card is not available to recruit.');
    if (!held && !canRecruit(st)) return takenError('recruit', CFG.recruitsPerTurn);
    const need = card.recruit, max = need.length + card.recruitGlory.length;
    if (dice.length < need.length) return no(`Needs ${needText(need)}.`);
    if (dice.length > max) return no(`Takes at most ${max} dice.`);
    const order = seat(dice, need);
    if (!order) return no(`Needs ${needText(need)}.`);
    const extra = dice.length - need.length;
    const g = price(card.recruitGlory, 0, extra) + (extra && edict(st, 'plenty') ? 1 : 0);
    return { ok: true, plan: { order, glory: g, fx: [] } };
  }

  function checkReserve(st, p, card, dice) {
    if (!st.market.includes(card.id)) return no('Only a market card can be reserved.');
    if (!canReserve(st)) return takenError('reserve', CFG.reservesPerTurn);
    if (!card.reserve) return no('This card cannot be reserved.');
    if (dice.length !== card.reserve.dice) return no(`Needs ${needText(Array(card.reserve.dice).fill('*'))}.`);
    // [ASSUMPTION] reserving is never blocked by Glory: a player short of Glory pays what they have
    return { ok: true, plan: { order: dice, glory: -Math.min(card.reserve.glory, Math.max(0, p.glory)), fx: card.reserveFx } };
  }

  function checkSummon(st, p, card, dice, a = {}) {
    if (!p.hand.includes(card.id)) return no('Recruit this card before summoning it.');
    const swap = a.replace ? unitOf(p, a.replace) : null;
    if (a.replace && (!swap || area(a.replace) !== area(card.id))) return no(`Only one of your own ${AREA_NAME[area(card.id)]} cards in play can be replaced.`);
    if (full(p, card.id) && !swap) return no(`All ${spacesOf(area(card.id))} of your ${AREA_NAME[area(card.id)]} spaces are full: choose a card to replace. It retires at once.`);
    if (swap && !full(p, card.id)) return no('There is still a free space: no card needs to be replaced.');
    const need = card.summon, max = need.length + card.summonPenalty.length;
    const needs = `Needs ${needText(need)}${card.summonPenalty.length ? ' first' : ''}.`;
    if (dice.length < need.length) return no(needs);
    if (dice.length > max) return no(`Takes at most ${max} dice.`);
    const order = seat(dice, need);
    if (!order) return no(needs);
    const sum = pips(dice), total = sum + (edict(st, 'masonry') && sum === card.summonValue - 1 ? 1 : 0); // the Edict may add 1
    if (total !== card.summonValue) return no(`Total ${total} of ${card.summonValue}. The total must be exact${total > card.summonValue ? '' : ': add or change dice'}.`);
    const n = dice.length - need.length, covered = card.summonPenalty.slice(0, n);
    const s = Math.max(0, price(card.summonPenalty.map((x) => x.s), 0, n) - (n && edict(st, 'mercy') ? 1 : 0));
    if (!affords(p, s, 0)) return no(unpaid(p, s, 0));
    return { ok: true, plan: { order, total, added: total - sum, strength: -s, turns: dice.length, fx: covered.flatMap((x) => x.fx || []), bonus: card.bonus } };
  }

  // does placing vals from space `start` on respect the signs and sums?
  function trackFits(track, spaces, start, vals) {
    const v = spaces.map((d) => d && d.v);
    vals.forEach((x, i) => { v[start + i] = x; });
    for (let i = start; i < start + vals.length; i++) { const r = track.slots[i].rel; if (r && i && v[i - 1] && !REL[r](v[i - 1], v[i])) return false; }
    return track.groups.every((g) => !completes(g, start, vals.length) || sum(v.slice(g.from, g.to + 1)) === g.sum);
  }
  const completes = (g, start, n) => start <= g.to && start + n > g.to;
  const firstFree = (spaces) => { const i = spaces.indexOf(null); return i < 0 ? 6 : i; };
  function stopsFrom(track, spaces) { // how many dice may be added now
    const start = firstFree(spaces);
    return track.stops.filter((s) => s > start && spaces.slice(start, s).every((d) => d === null)).map((s) => s - start);
  }
  // the lightning group works once per round: in its owner's turn or in the rival's
  const roundNo = (st) => st.age * 100 + st.round;
  // black spaces next to each other are filled in one go: closed once the player has put a die there (a die gained from an icon does not close them),
  // and still closed when an attack destroys those dice; unit.shut remembers it as "line:first space of the group"
  const isBlack = (t, i) => i >= 0 && !!t.slots[i] && (t.slots[i].b === 'k' || t.slots[i].b === 't');
  const groupAt = (t, i) => { while (isBlack(t, i - 1)) i--; return i; };
  function closed(t, spaces, shut, line) {
    const start = firstFree(spaces);
    if (!CFG.blackOnce || !isBlack(t, start)) return false;
    if (shut && shut.includes(line + ':' + groupAt(t, start))) return true;
    for (let i = start - 1; isBlack(t, i); i--) if (spaces[i] && !spaces[i].gained) return true;
    return false;
  }
  function stopsFor(st, u, i) {
    const t = byId[u.id].tracks[i], start = firstFree(u.tracks[i]), all = closed(t, u.tracks[i], u.shut, i) ? [] : stopsFrom(t, u.tracks[i]);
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
  const isHand = (f) => f.t === 'break' && f.c === 'ward'; // the yellow hand: a spell attack of 1
  function trackPlan(track, spaces, start, order) {
    const n = order.length, fx = [];
    const done = track.groups.filter((g) => completes(g, start, n));
    track.slots.forEach((sl, i) => {
      const g = track.groups.find((x) => i >= x.from && i <= x.to);
      if (g ? done.includes(g) : i >= start && i < start + n) fx.push(...sl.fx); // a linked group pays out once it is complete
    });
    const cast = track.slots.some((sl, i) => { // dice in the spell: completed groups and single spaces just covered
      const g = track.groups.find((x) => i >= x.from && i <= x.to);
      return g ? done.includes(g) : sl.b === 'w' && i >= start && i < start + n;
    });
    return { order, start, glory: -price(track.slots.map((s) => s.g), start, start + n), strength: -price(track.slots.map((s) => s.s), start, start + n), fx: fx.filter((f) => !isHand(f)), power: fx.filter(isHand).length, cast }; // each yellow hand attacks with 1
  }
  const REL_TEXT = { '<': 'each die higher than the last', '>': 'each die lower than the last', '=': 'matching dice', '!=': 'neighbours that differ', '>=': 'each die equal or lower', '<=': 'each die equal or higher' };

  function checkActivate(st, p, card, dice, a) {
    const unit = unitOf(p, card.id);
    if (!unit) return no('Summon this card before using its actions.');
    const track = card.tracks[a.track];
    if (!track) return no('No such action.');
    const spaces = unit.tracks[a.track], start = firstFree(spaces), can = stopsFor(st, unit, a.track);
    if (closed(track, spaces, unit.shut, a.track)) return no('You already placed dice on these black spaces. You cannot add more.');
    if (!can.length && stopsFrom(track, spaces).length) return no('Its quick action was already used this round.');
    if (!can.length) return no(track.slots[0].b === 'w' ? 'Already used this turn.' : 'Every space is filled.');
    if (dice.some((d) => !fits(card.abilityDice, d))) return no(`Uses ${[...card.abilityDice].map((c) => COLOR_NAME[c]).join(' or ')} dice only.`);
    if (!can.includes(dice.length)) return no(`Place ${can.length > 2 && can.length === can[can.length - 1] ? `1 to ${can.length}` : can.join(' or ')} ${can[can.length - 1] === 1 ? 'die' : 'dice'}.`);
    const order = arrange(track, spaces, start, dice);
    if (!order) {
      const rels = [...new Set(track.slots.slice(start, start + dice.length).map((s, i) => (start + i ? s.rel : null)).filter(Boolean))];
      const g = track.groups.filter((x) => completes(x, start, dice.length));
      return no('Needs ' + [rels.map((r) => REL_TEXT[r]).join(', then '), g.length ? `linked spaces totalling exactly ${g.map((x) => x.sum).join(' / ')}` : ''].filter(Boolean).join('; ') + '.');
    }
    const plan = trackPlan(track, spaces, start, order);
    if (!affords(p, -plan.strength, -plan.glory)) return no(unpaid(p, -plan.strength, -plan.glory));
    if (track.kind.includes('spell') && plan.power) { // the yellow hands attack a rival card with Ward, or else the rival's Strength
      const list = aims(st, p, 'spell'), strike = a.strike || (list.length > 1 ? null : list[0]), e = aimError(st, p, 'spell', strike);
      if (e) return no(e);
      if (struck(st, p, strike)) plan.power *= CFG.spellStrength;
      plan.strike = strike; Object.assign(plan, clash(unit, struck(st, p, strike) ? null : unitOf(ownerOf(st, strike), strike), 'spell'));
    } else if (a.strike && !track.kind.includes('spell')) return no('Only a Spell can attack a Mage.');
    return { ok: true, plan };
  }

  function checkAttack(st, p, card, a) {
    const unit = unitOf(p, card.id);
    if (!unit || !hasLine(card.id, ['attack'])) return no('This card cannot attack.');
    if (unit.attacks >= CFG.attacksPerUnit) return no('Already attacked this turn.');
    const base = attackOf(unit);
    if (!base) return no('Place dice on its Attack first.');
    const e = aimError(st, p, 'attack', a.target);
    if (e) return no(e);
    return { ok: true, plan: { power: base, ...clash(unit, struck(st, p, a.target) ? null : unitOf(ownerOf(st, a.target), a.target), 'attack') } };
  }

  // ---------------------------------------------------------------- effects
  const ORDER = { take: -1, gain: 1, time: 4, add: 5, reroll: 6, set: 7, break: 8, refresh: 9 };

  // what a player got without being asked, and which benefits nothing could take: the screen tells them
  function receipt(st, p, src) {
    if (!st.receipt || st.receipt.p !== p.index || st.receipt.src !== src) st.receipt = { p: p.index, src, got: '', lost: [] };
    return st.receipt;
  }
  // runs what needs no decision; returns the effects that do
  function run(st, p, fx, src) {
    const waiting = [], push = (q) => waiting.push({ ...q, p: p.index, src });
    fx.forEach((f) => {
      switch (f.t) {
        case 'glory': glory(st, p, f.n, 'Summon bonuses'); break;
        case 'strength': strength(st, p, f.n); break;
        case 'add': push({ t: 'add', c: f.c }); break;
        case 'max': p.maxDice[f.c] = CFG.raisedMaxDice; break;
        case 'break': push({ t: 'break', c: f.c }); break;
        case 'gain': for (const c of f.dice) { if (c === '*') push({ t: 'gain' }); else { gainDie(st, p, c); receipt(st, p, src).got += c; } } break;
        case 'draw': if (st.discard.length > f.n) push({ t: 'take', n: f.n }); else takeCards(st, p, st.discard.slice()); break; // no more than you may take: all of them
        case 'time': for (let i = 0; i < f.n; i++) push({ t: 'time' }); break;
        case 'refresh': push({ t: 'refresh' }); break;
        case 'set': push({ t: 'set', c: f.c }); break;
        case 'reroll': push({ t: 'reroll', c: f.c, n: f.n }); break;
      }
    });
    return waiting.sort((a, b) => ORDER[a.t] - ORDER[b.t]);
  }

  function takeCards(st, p, ids) { // from the discard pile, free of charge, the player's choice [designer]
    st.discard = st.discard.filter((id) => !ids.includes(id)); p.hand.push(...ids);
    log(st, p, ids.length ? `takes ${ids.map((id) => byId[id].name).join(', ')} from the discard pile.` : 'finds the discard pile empty.');
  }

  // gain Time: one of your cards with an empty summon space; the space decides the colour
  const timeCost = (u) => { const c = byId[u.id]; return c.summonPenalty[u.summon.length - c.summon.length] || { s: 0 }; }; // a gained die pays and earns what is printed, like any other
  const timeable = (p) => p.units.filter((u) => u.summon.length < 6 && affords(p, timeCost(u).s, 0));
  const timeColors = (u) => { const c = byId[u.id], k = u.summon.length; return COLORS.filter((x) => k >= c.summon.length || fits(c.summon[k], { c: x })); };

  // gain Attack, Defense, Ward or Construct: the next space of that line, if the signs allow some value
  const GROW = { attack: 'R', defense: 'R', ward: 'B', construct: 'Y' };
  function spot(u, kind) {
    const card = byId[u.id], i = lineOf(card, [kind]);
    if (i < 0) return null;
    const t = card.tracks[i], spaces = u.tracks[i], k = firstFree(spaces), sl = t.slots[k];
    if (!sl || !stopsFrom(t, spaces).includes(1) || (kind !== 'construct' && sl.b !== 'k' && sl.b !== 't') || (sl.as && !sl.as.includes(kind))) return null;
    let vals = [1, 2, 3, 4, 5, 6].filter((v) => !sl.rel || !k || !spaces[k - 1] || REL[sl.rel](spaces[k - 1].v, v));
    const g = t.groups.find((x) => k >= x.from && k <= x.to), ends = (i, last, left) => (i > g.to ? left === 0 : left > 0 && [1, 2, 3, 4, 5, 6].some((v) => (!t.slots[i].rel || REL[t.slots[i].rel](last, v)) && ends(i + 1, v, left - v)));
    if (g) { // the linked spaces must still be able to reach their exact total
      const left = g.sum - sum(spaces.slice(g.from, k).map((d) => (d ? d.v : 0))), good = vals.filter((v) => ends(k + 1, v, left - v));
      if (good.length || k === g.to) vals = good;
    }
    if (!vals.length) return null;
    const next = t.slots[k + 1] && t.slots[k + 1].rel;
    const ask = vals.length > 1 && (next === '=' || !!g); // the value matters later: the player decides
    return { track: i, k, vals, ask, s: sl.s || 0, g: sl.g || 0, best: next === '<' || next === '<=' ? vals[0] : vals[vals.length - 1] }; // otherwise leave the most room for the next die
  }
  const addable = (p, kind) => p.units.filter((u) => { const x = spot(u, kind); return x && affords(p, x.s, x.g); });
  function grow(st, p, u, kind, v, src) { // a gained die pays and earns what is printed, like any other
    const s = spot(u, kind), track = byId[u.id].tracks[s.track], d = { ...newDie(st, GROW[kind], v), gained: true };
    const fx = trackPlan(track, u.tracks[s.track], s.k, [d]).fx;
    u.tracks[s.track][s.k] = d;
    glory(st, p, -s.g, 'Penalties'); strength(st, p, -s.s);
    log(st, p, `adds one ${cap(kind)} die to ${byId[u.id].name}.`);
    challenges(st);
    st.pending.unshift(...run(st, p, fx, src));
  }

  const buildDice = (u) => { const i = lineOf(byId[u.id], ['construct']); return i < 0 ? [] : u.tracks[i].filter(Boolean); };
  const refreshable = (p) => p.units.filter((u) => buildDice(u).length);

  const breakable = (st, p, c) => (c === 'ward' ? targets(st, p, 'spell') : rivals(st, p).flatMap((o) => o.units).filter((u) => lineDice(u, [c]).length)); // a yellow hand also hits a Mage without Ward dice
  const boltCost = (t) => price(t.slots.map((s) => s.g), t.thunder.from, t.thunder.to + 1);
  const reactions = (st, p) => p.units.flatMap((u) => byId[u.id].tracks.map((t, i) => ({ unit: u, i, t })))
    .filter(({ unit, i, t }) => t.thunder && unit.quick !== roundNo(st) && unit.tracks[i].slice(t.thunder.from).every((d) => d === null) && affords(p, 0, boltCost(t)))
    .filter(({ unit, t }) => {
      return sets(p.dice.filter((d) => fits(byId[unit.id].abilityDice, d)), t.thunder.to - t.thunder.from + 1, t.thunder.sum ? [t.thunder.sum] : null, () => true).length > 0;
    });

  // different sets of n dice with one of these exact totals (null = any); stops as soon as `enough` says so
  function sets(dice, n, totals, enough) {
    const ds = dice.slice().sort((a, b) => b.v - a.v || (a.c < b.c ? -1 : a.c > b.c ? 1 : 0)), out = [], cur = [];
    const go = (i, left, sum) => {
      if (!left) { if (totals && !totals.includes(sum)) return false; out.push(cur.slice()); return !!enough && enough(out); }
      for (let k = i; k + left <= ds.length; k++) {
        if (k > i && ds[k].v === ds[k - 1].v && ds[k].c === ds[k - 1].c) continue;
        if (totals && !totals.some((t) => sum + ds[k].v + left - 1 <= t && sum + ds[k].v * left >= t)) continue;
        cur.push(ds[k]); const stop = go(k + 1, left - 1, sum + ds[k].v); cur.pop();
        if (stop) return true;
      }
      return false;
    };
    go(0, n, 0);
    return out;
  }

  // can the player do anything with this pending effect?
  function possible(st, q) {
    const p = st.players[q.p];
    switch (q.t) {
      case 'gain': case 'value': case 'battle': return true;
      case 'time': return timeable(p).length > 0;
      case 'add': return addable(p, q.c).length > 0;
      case 'refresh': return refreshable(p).length > 0;
      case 'take': return st.discard.length > 0;
      case 'set': case 'reroll': return p.dice.some((d) => fits(q.c, d));
      case 'break': return q.c === 'ward' ? aims(st, p, 'spell').length > 0 : breakable(st, p, q.c).length > 0;
      case 'react': return reactions(st, p).length > 0;
    }
    return false;
  }

  function settle(st) { // resolve battles, drop effects that can do nothing, answer forced ones, check challenges
    for (;;) {
      const q = st.pending[0];
      if (!q) break;
      if (q.t === 'battle') { st.pending.shift(); battle(st, q); if (st.status === 'over') return; continue; }
      if (q.t === 'roll') { st.pending.shift(); roll(st, st.players[q.p]); continue; }
      if (q.t === 'endTurn') { st.pending.shift(); finishTurn(st); return; }
      if (q.t === 'pass') { st.pending.shift(); nextTurn(st); return; } // the player whose turn it was has lost
      if (!possible(st, q)) { st.pending.shift(); if (q.t !== 'react' && q.src) receipt(st, st.players[q.p], q.src).lost.push({ t: q.t === 'take' ? 'draw' : q.t, c: q.c, n: q.n || 1 }); continue; }
      if (q.t === 'react' && !(st.asked = st.asked || []).includes(q.p)) st.asked.push(q.p); // asked this turn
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
      case 'take': {
        const ids = Array.isArray(a.cards) ? a.cards : [];
        if (!ids.length || new Set(ids).size !== ids.length || !ids.every((id) => st.discard.includes(id))) return no('Choose cards from the discard pile.');
        return ids.length > q.n ? no(`Take at most ${q.n}.`) : yes;
      }
      case 'value': return q.vals.includes(a.value) ? yes : no(`Choose ${q.vals.join(', ')}.`);
      case 'refresh': return refreshable(p).some((u) => u.id === a.id) ? yes : no('Choose one of your cards with dice on Construct.');
      case 'break': return (q.c === 'ward' ? aims(st, p, 'spell').includes(a.id) : breakable(st, p, q.c).some((u) => u.id === a.id)) ? yes : no(`Choose a rival card with ${cap(q.c)}${q.c === 'ward' ? '' : ' dice'}.`);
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
      case 'react': {
        const r = reactions(st, p).find((x) => x.unit.id === a.id), ds = pick(p, a.dice || []);
        if (!r) return no('Choose a Mage that can react.');
        const { from, to, sum: want } = r.t.thunder;
        if (!ds || ds.length !== to - from + 1) return no(`Place ${to - from + 1} blue ${to > from ? 'dice' : 'die'}.`);
        if (!ds.every((d) => fits(byId[a.id].abilityDice, d))) return no('Uses blue dice only.');
        if (want && pips(ds) !== want) return no(`Needs a total of exactly ${want}.`);
        const sl = r.t.slots.slice(from, to + 1);
        return { ok: true, plan: { order: ds, start: from, track: r.i, fx: sl.flatMap((s) => s.fx), glory: -price(r.t.slots.map((s) => s.g), from, to + 1), strength: 0 } };
      }
    }
    return no('Unknown effect.');
  }

  const handAt = (p, from, target) => ({ t: 'battle', p: p.index, by: p.index, how: 'spell', from, target, power: target.startsWith('player') ? CFG.spellStrength : 1 }); // a yellow hand of a quick action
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
      case 'add': {
        const u = unitOf(p, a.id), s = spot(u, q.c);
        if (s.ask) st.pending.unshift({ t: 'value', p: q.p, src: q.src, id: a.id, c: q.c, vals: s.vals }); else grow(st, p, u, q.c, s.best, q.src);
        break;
      }
      case 'take': takeCards(st, p, a.cards); break;
      case 'value': grow(st, p, unitOf(p, q.id), q.c, a.value, q.src); break;
      case 'refresh': {
        const u = unitOf(p, a.id), i = lineOf(byId[u.id], ['construct']);
        toFree(p, u.tracks[i].filter((d, k) => d && byId[u.id].tracks[i].slots[k].b === 'g')); // building dice come back [designer]; dice on black spaces are spent, as always
        u.tracks[i] = Array(6).fill(null);
        u.shut = (u.shut || []).filter((x) => !x.startsWith(i + ':')); // the whole line starts afresh
        log(st, p, `refreshes the Construct of ${byId[u.id].name}.`);
        break;
      }
      case 'break': {
        if (q.c === 'ward') { st.pending.unshift(handAt(p, q.src, a.id)); break; }
        const u = unitOf(ownerOf(st, a.id), a.id), i = lineOf(byId[u.id], [q.c]), d = lineDice(u, [q.c]).pop();
        u.tracks[i][u.tracks[i].indexOf(d)] = null; // lost to the general supply
        log(st, p, `knocks a die off the ${cap(q.c)} of ${byId[u.id].name}.`);
        break;
      }
      case 'set': die.v = a.value; break;
      case 'reroll': p.dice.filter((d) => (q.n > 18 ? d.c === a.color : a.dice.includes(d.id))).forEach((d) => { d.v = d6(st); }); break;
      case 'react': {
        const u = unitOf(p, a.id);
        take(p, plan.order); u.quick = roundNo(st);
        plan.order.forEach((d, i) => { u.tracks[plan.track][plan.start + i] = d; });
        glory(st, p, plan.glory, 'Penalties');
        log(st, p, `reacts with ${byId[a.id].name}.`);
        const list = aims(st, p, 'spell'), hands = plan.fx.filter(isHand).map(() => (list.length > 1 ? { t: 'break', c: 'ward', p: p.index, src: a.id } : handAt(p, a.id, list[0])));
        st.pending.unshift(...run(st, p, plan.fx.filter((f) => !isHand(f)), a.id), ...hands, q); // another Mage may react too
        break;
      }
    }
    settle(st);
  }

  // ---------------------------------------------------------------- time
  function addTime(st, p, u, c, src) {
    const x = timeCost(u);
    u.summon.push(newDie(st, c)); strength(st, p, -x.s);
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
    retire(st, p, u);
  }
  function retire(st, p, u, why = '') { // a card leaves play for the retired cards of this Age
    const id = u.id;
    p.units = p.units.filter((x) => x !== u);
    emptyCard(p, u);
    p.retired.push(id); p.retiredIn[id] = st.age;
    if (edict(st, 'veterans')) glory(st, p, 2, 'Age Fates');
    log(st, p, `retires ${byId[id].name}${why} (${CFG.legacy[rank(id)]} Glory when the Age ends).`);
  }

  // ---------------------------------------------------------------- battle
  function battle(st, q) {
    const p = st.players[q.by], o = victim(st, p, q.target), a = unitOf(p, q.from), spell = q.how === 'spell', direct = q.target.startsWith('player');
    if (!o || o.out) return;
    const t = direct ? null : unitOf(o, q.target);
    if (!a || (!t && !direct)) return;
    const power = spell ? q.power : attackOf(a), verb = spell ? 'casts at' : 'attacks', rep = { type: 'battle', by: p.index, foe: o.index, how: q.how, from: a.id, target: q.target, power, cards: { from: JSON.parse(JSON.stringify(a)), target: t && JSON.parse(JSON.stringify(t)) } }; // both cards as they were, dice and all, for the battle window
    if (direct) {
      const lost = Math.min(power, o.strength);
      strength(st, o, -power);
      log(st, p, `${verb} ${o.name} with ${byId[a.id].name}: −${lost} Strength.`);
      st.reports.push({ ...rep, guard: 0, lost, dead: false, left: o.strength });
      if (!o.strength) fall(st, p, o);
      return;
    }
    // both cards strike at once: everything is read before anything is lost
    const { guard, back, own } = clash(a, t, q.how), c = GUARD[q.how], dead = power >= guard, fell = back > 0 && back >= own;
    const wear = (u, n) => { // one protecting die for each point, from the end of the line, to the supply
      const i = lineOf(byId[u.id], [c]), hit = lineDice(u, [c]).slice(n ? -n : Infinity);
      hit.forEach((d) => { u.tracks[i][u.tracks[i].indexOf(d)] = null; });
      return hit.length;
    };
    const dice = wear(t, power), worn = back ? wear(a, back) : 0;
    const beaten = (loser, u, winner) => { loser.units = loser.units.filter((x) => x !== u); emptyCard(loser, u); winner.trophies.push(u.id); glory(st, loser, -byId[u.id].glory, 'Defeated cards'); spoils(st, winner); }; // its owner loses the Glory that its summon gave [RULE]
    if (dead) beaten(o, t, p);
    if (fell) beaten(p, a, o);
    log(st, p, `${verb} ${byId[t.id].name} with ${byId[a.id].name}, ${power} against ${guard}${back ? `, struck back ${back} against ${own}` : ''}: ${dead && fell ? 'both are defeated' : dead ? 'the defender is defeated' : fell ? 'the attacker is defeated' : 'both hold'}.`);
    st.reports.push({ ...rep, guard, back, own, line: c, dice, worn, dead, fell });
  }

  const spoils = (st, p) => glory(st, p, (edict(st, 'war') ? 2 : 0) + (edict(st, 'lastwar') ? 4 : 0), 'Age Fates');

  // no Strength left: this player loses at once, whatever the Glory. The last one standing wins
  function fall(st, p, o) {
    log(st, o, 'has no Strength left and loses the game.');
    if (rivals(st, p).length < 2) {
      st.status = 'over'; st.pending = []; st.winner = p.index; st.fallen = o.index;
      st.reports.push({ type: 'fall', by: p.index, who: o.index, final: true, sides: st.players.map((x) => tally(st, x)) }); return;
    }
    o.tally = tally(st, o); o.out = roundNo(st);
    o.gone = [...o.units.map((u) => u.id), ...o.hand, ...o.reserved]; // these cards leave the game
    o.units = []; o.hand = []; o.reserved = []; o.kept = {}; o.dice = []; o.free = [];
    st.pending = st.current === o.index ? [{ t: 'pass', p: p.index }] : st.pending.filter((x) => x.p !== o.index); // a quick action can end the game of the player whose turn it is
    st.reports.push({ type: 'fall', by: p.index, who: o.index, sides: [o.tally] });
  }

  // ---------------------------------------------------------------- actions
  function apply(st, a) {
    const r = check(st, a);
    if (!r.ok) return r;
    const p = st.players[st.current], card = byId[a.id], plan = r.plan;
    if (a.type === 'choose') { applyChoice(st, a, plan); return r; }
    st.receipt = null;
    if (a.type === 'endTurn') { // a quick action is possible on any turn: each rival is asked once, unless an attack already asked
      rivals(st, p).filter((o) => !(st.asked || []).includes(o.index)).forEach((o) => st.pending.push({ t: 'react', p: o.index, battle: null }));
      st.pending.push({ t: 'endTurn', p: p.index });
      settle(st); return r;
    }
    if (a.type === 'nextPhase') { if (st.phase) st.phase = nextPhase(st); else prepare(st); return r; }
    if (a.type === 'trade') { applyTrade(st, p, a); settle(st); return r; }
    if (plan.order) take(p, plan.order);
    if (a.type === 'recruit' && st.market.includes(card.id)) st.taken = (st.taken || 0) + 1;
    if (a.type === 'reserve') st.kept = (st.kept || 0) + 1;

    if (a.type === 'recruit') { // all recruiting dice go to the common reserve
      st.market = st.market.filter((x) => x !== card.id);
      p.reserved = p.reserved.filter((x) => x !== card.id);
      if (p.kept) delete p.kept[card.id]; // the dice that marked it go back to the common pool
      p.hand.push(card.id);
      glory(st, p, plan.glory, 'Recruiting');
      log(st, p, `recruits ${card.name}${plan.glory ? ` (+${plan.glory} Glory)` : ''}.`);
    } else if (a.type === 'reserve') {
      st.market = st.market.filter((x) => x !== card.id);
      p.reserved.push(card.id);
      (p.kept = p.kept || {})[card.id] = plan.order; // the dice stay on its reserve spaces, face up, until it is recruited
      glory(st, p, plan.glory, 'Penalties');
      log(st, p, `reserves ${card.name}${plan.glory ? ` (${plan.glory} Glory)` : ''}.`);
      st.pending.push(...run(st, p, plan.fx, card.id)); // the benefit printed under the lock
    } else if (a.type === 'summon') {
      if (a.replace) retire(st, p, unitOf(p, a.replace), ` to make room for ${card.name}`);
      strength(st, p, plan.strength);
      const mixed = HYBRID[card.faction] || card.faction === 'warlord';
      if (edict(st, 'banners') && !count(p, card.faction)) strength(st, p, 1);
      if (edict(st, 'crowns') && mixed) glory(st, p, 3, 'Age Fates');
      p.hand = p.hand.filter((x) => x !== card.id);
      p.units.push({ id: card.id, summon: plan.order, tracks: card.tracks.map(() => Array(6).fill(null)), attacks: 0 });
      p.summoned.push(card.faction);
      glory(st, p, card.glory, 'Summoned cards'); // at once [RULE]
      log(st, p, `summons ${card.name} (+${card.glory} Glory).${plan.added ? ` ${addedText(plan)}.` : ''}`);
      st.pending.push(...run(st, p, [...plan.bonus, ...plan.fx], card.id));
      if (edict(st, 'gates') && HYBRID[card.faction]) gainDice(st, p, '*', card.id);
    } else if (a.type === 'activate') {
      const unit = unitOf(p, card.id), track = card.tracks[a.track], spaces = unit.tracks[a.track];
      plan.order.forEach((d, i) => {
        const k = plan.start + i, key = a.track + ':' + groupAt(track, k);
        spaces[k] = d;
        if (isBlack(track, k) && !(unit.shut = unit.shut || []).includes(key)) unit.shut.push(key);
      });
      if (track.thunder && plan.start + plan.order.length > track.thunder.from) unit.quick = roundNo(st);
      glory(st, p, plan.glory, 'Penalties');
      strength(st, p, plan.strength);
      const n = plan.order.length;
      log(st, p, `places ${n} ${n === 1 ? 'die' : 'dice'} on ${track.kind.map(kindName).join(' + ')} of ${card.name}.`);
      if (edict(st, 'forge') && plan.order.some((d, i) => track.slots[plan.start + i].b === 'g')) strength(st, p, 1);
      if (edict(st, 'sorcery') && plan.cast && track.kind.includes('spell')) strength(st, p, 1);
      challenges(st); // before a refresh can empty the line
      st.pending.push(...run(st, p, plan.fx, card.id));
      if (plan.strike) declare(st, p, { how: 'spell', from: card.id, target: plan.strike, power: plan.power }); // after the benefits
    } else if (a.type === 'attack') {
      unitOf(p, card.id).attacks++;
      declare(st, p, { how: 'attack', from: card.id, target: a.target });
    }
    settle(st);
    return r;
  }
  function declare(st, p, b) {
    st.pending.push({ t: 'react', p: victim(st, p, b.target).index, src: b.from, battle: { ...b, by: p.index } }, // only the rival who is attacked may answer
      { t: 'battle', p: p.index, by: p.index, ...b });
  }
  const kindName = (k) => ({ spell: 'Spell', tool: 'Repair', rally: 'Rally' }[k] || cap(k));

  // ---------------------------------------------------------------- Age Fates
  function claim(st, id, p) {
    const b = st.bonuses.find((x) => x.id === id);
    if (!b || b.claimed !== null) return;
    b.claimed = p.index;
    const n = CFG.ageBonusReward[st.age];
    glory(st, p, n, 'Age Fates');
    log(st, p, `completes ${AGE_BONUSES.find((x) => x.id === id).name} (+${n} Glory).`);
  }
  const kinds = (p) => new Set(p.units.map((u) => byId[u.id].faction)), some = (p, fs) => fs.filter((f) => count(p, f)).length, MIXED = [...Object.keys(HYBRID), 'warlord'];
  const CHALLENGE = { // [needed, how many the player has]; s: types summoned and t: trophies won since the card was dealt
    host: [3, (p, s) => s.length], alliance: [3, (p, s) => new Set(s).size], powers: [3, (p) => some(p, ['knight', 'mage', 'engineer'])], blood: [1, (p, s, t) => t],
    ritual: [5, (p) => Math.max(0, ...p.units.flatMap((u) => u.tracks.map((x) => x.filter(Boolean).length)))], union: [2, (p, s) => s.filter((f) => HYBRID[f]).length], court: [4, (p) => kinds(p).size], spoils: [3, (p) => p.trophies.length],
    crown: [1, (p, s) => s.filter((f) => f === 'warlord').length], pair: [2, (p) => some(p, Object.keys(HYBRID))], conquest: [2, (p, s, t) => t], wonder: [6, (p) => Math.max(0, ...p.units.map((u) => buildDice(u).length))],
  };
  const progress = (b, p) => { const [s, t] = b.base[p.index]; return CHALLENGE[b.id][1](p, p.summoned.slice(s), p.trophies.length - t); };
  function challenges(st) {
    st.bonuses.forEach((b) => {
      if (CHALLENGE[b.id] && b.claimed === null) [st.players[st.current], ...rivals(st, st.players[st.current])].forEach((p) => { if (progress(b, p) >= CHALLENGE[b.id][0]) claim(st, b.id, p); });
    });
  }
  const retiredNow = (st, p) => p.retired.filter((id) => p.retiredIn[id] === st.age); // retired in this Age
  const inPlay = (p, fs) => sum(fs.map((f) => count(p, f))), line = (p, ks) => sum(p.units.map((u) => lineDice(u, ks).length));
  const ACHIEVE = {
    legion: (st, p) => p.units.length, builders: (st, p) => sum(p.units.map((u) => buildDice(u).length)), settlers: (st, p) => count(p, 'worker') + retiredNow(st, p).filter((id) => byId[id].faction === 'worker').length, hoard: (st, p) => sum(COLORS.map((c) => owned(p, c))),
    bulwark: (st, p) => line(p, ['defense', 'ward']), arsenal: (st, p) => line(p, ['attack']), guilds: (st, p) => kinds(p).size, artisans: (st, p) => inPlay(p, ['engineer', ...Object.keys(HYBRID)]),
    conquerors: (st, p) => p.trophies.length, elders: (st, p) => retiredNow(st, p).length, legends: (st, p) => new Set([...kinds(p), ...retiredNow(st, p).map((id) => byId[id].faction)]).size, titans: (st, p) => inPlay(p, MIXED),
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
    st.players.forEach(whites); // the rivals' too: dice they used for a reaction
    p.units.map((u) => u.id).forEach((id) => exhaust(st, p, id));
    nextTurn(st);
  }
  function nextTurn(st) { // a player who lost in this round is passed over, but the card for that turn is still dealt
    let due = 0;
    for (st.turnOfRound++; st.turnOfRound < (st.turns || 2); st.turnOfRound++) {
      due += CFG.extraPerTurn;
      const p = order(st)[st.turnOfRound];
      st.current = p.index;
      if (!p.out) { startTurn(st, due); return; }
    }
    st.market.push(...st.deck.splice(0, due));
    st.discard.push(...st.market.splice(0)); // cards nobody took: Mages can bring them back
    if (st.round < CFG.roundsPerAge) { startRound(st); return; }
    endAge(st);
  }

  const rank = (id) => (byId[id].faction === 'warlord' ? 'warlord' : HYBRID[byId[id].faction] ? 'hybrid' : 'common');
  const legacy = (st, p) => sum(retiredNow(st, p).map((id) => CFG.legacy[rank(id)]));
  // each trophy: how many trophies of its own type and Age this player has, times that Age [designer]
  const battleGlory = (p) => sum(p.trophies.map((id) => p.trophies.filter((x) => byId[x].faction === byId[id].faction && byId[x].age === byId[id].age).length * byId[id].age));
  const veteran = (st, id) => st.age + CFG.veteran[rank(id)];
  // what the cards give when this Age ends, after the Achievements
  function ageGlory(st, p) {
    return [['Legacy Glory', legacy(st, p)], ['Veteran Glory', sum(p.units.map((u) => veteran(st, u.id)))],
      ...(st.age === CFG.ages ? [['Strength left', CFG.gloryPerStrength * p.strength], ['Battle Glory', battleGlory(p)]] : [])];
  }
  // the Glory a player would have if the scoring of the game took place now: to compare the players when somebody is defeated [designer]
  function tally(st, p) {
    if (p.tally) return p.tally; // counted when this player lost
    const rows = [['Legacy Glory', legacy(st, p)], ['Veteran Glory', sum(p.units.map((u) => veteran(st, u.id)))], ['Strength left', CFG.gloryPerStrength * Math.max(0, p.strength)], ['Battle Glory', battleGlory(p)]].filter((x) => x[1]);
    return { base: p.glory, rows, total: p.glory + sum(rows.map((x) => x[1])) };
  }
  const promised = (st, p) => sum(ageGlory(st, p).map((x) => x[1]));

  function endAge(st) {
    const final = st.age === CFG.ages;
    const rep = { type: 'age', age: st.age, final, sides: st.players.map(() => ({ rows: [] })) };
    const score = (p, name, n, from) => { if (n) { glory(st, p, n, from); rep.sides[p.index].rows.push([name, n]); } };
    st.bonuses.forEach((b) => {
      const f = ACHIEVE[b.id];
      if (!f) return;
      const v = st.players.map((p) => (p.out ? 0 : f(st, p))), best = Math.max(...v);
      st.players.forEach((p, i) => { if (best > 0 && v[i] === best) { b.claimed = b.claimed === null ? i : b.claimed; score(p, AGE_BONUSES.find((x) => x.id === b.id).name, CFG.ageBonusReward[st.age], 'Age Fates'); } });
    });
    [...order(st), ...st.players.filter((p) => !order(st).includes(p))].forEach((p) => { // in player order: the last one to score lands on top
      if (!p.out) ageGlory(st, p).forEach(([name, n]) => score(p, name, n, name));
      rep.sides[p.index].total = p.glory;
      if (final && p.tally) rep.sides[p.index] = { rows: p.tally.rows, total: p.tally.total };
    });
    st.reports.push(rep);
    if (!final) { startAge(st, st.age + 1); return; }
    st.status = 'over'; st.pending = [];
    const [a, b] = alive(st).sort((x, y) => y.glory - x.glory || y.strength - x.strength);
    st.winner = a.glory === b.glory && a.strength === b.strength ? null : a.index;
    log(st, null, st.winner === null ? 'The game ends in a draw.' : `${st.players[st.winner].name} wins with ${st.players[st.winner].glory} Glory.`);
  }

  const api = { addedText, rank, legacy, tally, refund, order, track, edict, HYBRIDS: HYBRID, CHALLENGE, ACHIEVE, progress, alive, rivals, aims, seatOf, struck, victim, marketSize, area, full, spacesOf, AREA_NAME, PHASES, nextPhase, canRecruit, canReserve, upkeep, newGame, check, apply, fits, count, possible, trackFits, trackPlan, sets, firstFree, stopsFrom, closed, isBlack, seat, room, owned, kindName, price,
    attackOf, guardOf, backOf, valueOf, lineDice, hasLine, targets, breakable, affords, boltCost, timeable, timeCost, stopsFor, timeColors, spot, addable, buildDice, refreshable, reactions, unitOf, ownerOf, cardDice, promised, marksPassed, ageGlory, battleGlory, veteran, retiredNow, HYBRID, pips, BACK, COLORS, COLOR_NAME, REL, CFG, DATA };
  if (node) module.exports = api; else root.Engine = api;
})(typeof window !== 'undefined' ? window : globalThis);
