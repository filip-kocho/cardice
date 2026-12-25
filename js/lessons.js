/* The lessons of the interactive tutorial: only words, prepared positions and the moves to learn.
   js/tutorial.js shows them on the real table; test/tutorial.test.js plays every one of them.
   A step is one of these:
     { t, x, at }                 words; at: which part of the screen to light up
     { ..., do: {type, …} }       the player makes this move. Dice: 'R4' that die, 'R' any red die, '*' any die. any: every legal move of this kind counts
     { ..., tap: 'card name' }    the player clicks this card
     { ..., foe: [moves] }        the rival moves by itself
     { ..., report: true }        a battle or scoring window is open; it continues when the player closes it
     { ..., quiz: {q, a, ok, why} }
     { ..., free: true, tasks }   any legal move, until the turn ends
   set: a new position on the table, see rig(). ok: what must be true after the move (checked by the tests). luck: which roll the lesson needs.
   In the words: {attack} is a picture, {R4} a die, {R?} a die with a question mark. */
(function (root) {
  const E = typeof module !== 'undefined' ? require('./engine.js') : root.Engine;
  const { CARDS } = E.DATA;
  const find = (n) => { const c = CARDS.find((x) => x.name.startsWith(n)); if (!c) throw new Error(`No card ${n}`); return c; };
  const YOURS = '.seat:not(.foe) ', CARD = `.stage [data-act=card][data-id="${find('Sir Aldric').id}"] `;

  // ------------------------------------------------------------ positions
  // units: 'Sir Aldric: R3 R4 / R2 / R5' = time dice / first line / second line; _ is an empty space
  function rig(o = {}) {
    const st = E.newGame({ seed: 7, first: 0, players: [{ name: 'Player 1' }, { name: 'Rival', bot: true }] });
    let nid = 1000;
    const dice = (s) => (s || '').trim().split(/\s+/).filter(Boolean).map((x) => (x === '_' ? null : { id: nid++, c: x[0], ...(x[1] ? { v: +x[1] } : {}) }));
    const line = (s) => { const d = dice(s); while (d.length < 6) d.push(null); return d; };
    const unit = (s) => { const [name, rest = ''] = s.split(': '), c = find(name), part = rest.split('/'); return { id: c.id, summon: dice(part[0]), tracks: c.tracks.map((_, i) => line(part[i + 1])), attacks: 0 }; };
    const ids = (a) => (a || []).map((n) => find(n).id);
    const [p, q] = st.players, turn = o.turn || 0;
    Object.assign(st, { age: o.age || 1, round: o.round || 3, phase: o.phase === undefined ? 1 : o.phase, current: turn, first: o.first === undefined ? turn : o.first, pending: [], reports: [], log: [], nextDie: 5000 });
    st.turnOfRound = st.first === turn ? 0 : 1;
    Object.assign(p, { marks: E.CFG.strengthDice.filter((m) => (o.strength || 24) <= m), strength: o.strength || 24, glory: o.glory === undefined ? 12 : o.glory, dice: dice(o.dice), free: dice(o.free), hand: ids(o.hand), units: (o.units || []).map(unit), trophies: ids(o.trophies) });
    Object.assign(q, { strength: o.foeStrength || 24, glory: o.foeGlory === undefined ? 10 : o.foeGlory, dice: dice(o.foeDice || 'R3 R5 Y2'), free: [], hand: ids(o.foeHand || ['Sir Baldwin']), units: (o.rival || []).map(unit), trophies: ids(o.foeTrophies) });
    [[p, o.retired], [q, o.foeRetired]].forEach(([x, l]) => { x.retired = ids(l); x.retired.forEach((id) => { x.retiredIn[id] = st.age; }); x.gloryFrom = { Start: x.glory }; });
    st.market = ids(o.market || ['Sir Cedric D', 'Selene', 'Kara', 'Otis', 'Aldwin']);
    const used = new Set([...st.market, ...p.hand, ...q.hand, ...p.units.map((u) => u.id), ...q.units.map((u) => u.id), ...p.retired, ...q.retired, ...p.trophies, ...q.trophies, ...ids(o.discard)]);
    st.market = st.market.filter((id) => ![...p.hand, ...p.units.map((u) => u.id), ...q.hand, ...q.units.map((u) => u.id), ...ids(o.discard)].includes(id));
    st.deck = CARDS.filter((c) => c.age === st.age && !used.has(c.id)).map((c) => c.id).slice(0, Math.max(1, (8 - st.round) * 6 + 1));
    st.discard = ids(o.discard);
    const fate = o.fate || 'age-5', b = E.DATA.AGE_CARDS.find((x) => x.id === fate);
    st.bonuses = [{ id: b.lines[st.age - 1], card: b.id, claimed: null, base: st.players.map((x) => [x.summoned.length, x.trophies.length]) }];
    st.usedBonuses = [fate];
    return st;
  }

  // ------------------------------------------------------------ moves
  const same = (d, w) => (w[0] === '*' || d.c === w[0]) && (!w[1] || d.v === +w[1]);
  function pickDice(have, want) { // the ids of dice like 'R4 B *', the exact ones first
    const left = have.slice().sort((a, b) => a.v - b.v), out = [];
    for (const w of want.trim().split(/\s+/)) { const i = left.findIndex((d) => same(d, w)); if (i < 0) return null; out.push(left.splice(i, 1)[0].id); }
    return out;
  }
  const mover = (st) => st.players[st.pending.length ? st.pending[0].p : st.current];
  function resolve(st, w) { // the words of a lesson become a move of the engine
    const p = mover(st), a = { type: w.type };
    if (w.card) a.id = find(w.card).id;
    if (w.track !== undefined) a.track = w.track;
    if (w.dice) a.dice = pickDice(p.dice, w.dice) || [];
    if (w.die) a.die = (pickDice(p.dice, w.die) || [])[0];
    ['value', 'color', 'kind', 'skip'].forEach((k) => { if (w[k] !== undefined) a[k] = w[k]; });
    ['target', 'strike', 'replace'].forEach((k) => { if (w[k]) a[k] = w[k] === 'player' ? 'player' : find(w[k]).id; });
    if (w.cards) a.cards = w.cards.map((n) => find(n).id);
    return a;
  }
  function matches(st, w, a) { // is this the move the lesson asks for?
    if (a.type !== w.type) return false;
    const p = mover(st), x = resolve(st, w);
    if (['id', 'track', 'kind'].some((k) => x[k] !== undefined && x[k] !== a[k])) return false;
    if (w.any) return true;
    if (['color', 'value', 'target', 'strike', 'replace'].some((k) => x[k] !== undefined && x[k] !== a[k])) return false;
    if (!!w.skip !== !!a.skip) return false;
    const by = (id) => p.dice.find((d) => d.id === id);
    if (w.die && !(by(a.die) && same(by(a.die), w.die))) return false;
    if (w.cards && x.cards.slice().sort().join() !== (a.cards || []).slice().sort().join()) return false;
    if (w.dice) { const got = (a.dice || []).map(by).filter(Boolean), n = w.dice.trim().split(/\s+/).length; return got.length === n && !!pickDice(got, w.dice); }
    return true;
  }
  function fortune(st, step) { // a roll that shows what the lesson is about
    if (!step.luck) return;
    const a = resolve(st, step.do), was = st.rng;
    for (let i = 1; i < 4000; i++) { const t = JSON.parse(JSON.stringify(st)); t.rng = i * 7919; if (E.apply(t, a).ok && step.luck(t)) { st.rng = i * 7919; return; } }
    st.rng = was;
  }

  const me = (G) => G.players[0], foe = (G) => G.players[1], on = (G, n) => me(G).units.find((u) => u.id === find(n).id);
  const n = (G, p, name) => G.players[p].units.some((u) => u.id === find(name).id);
  const list = (rows) => `<ul class="signs">${rows.map(([a, b]) => `<li><span>${a}</span><span>${b}</span></li>`).join('')}</ul>`;

  // ------------------------------------------------------------ the lessons
  const LESSONS = [
    {
      id: 'table', part: 0, title: 'The table', art: 'warlord-02', about: 'The goal of the game, and where everything lies.',
      sum: ['The most Glory after three Ages wins. With 0 Strength you lose at once.', 'Dice are used from the active pool. The free pool waits for your next Prepare step.', 'Your turn has six steps, always in the same order.'],
      steps: [
        { set: { phase: 1, glory: 12, dice: 'R2 R5 R6 B1 B4 Y3 Y5', free: 'R B', hand: ['Aldwin'], units: ['Sir Aldric: R3 R4 / R2 / R5', 'Garrik: Y3 / / Y4 Y2', 'Borin: B2 Y5'], rival: ['Sir Cedric D: R4 R6', 'Selene: B3 / / B4 B4'], retired: ['Otis'], trophies: ['Sir Baldwin'], foeHand: ['Kara'], market: ['Elwin', 'Tilda', 'Thalos', 'Dame Evelyne', 'Lena'] },
          t: 'Welcome to Cardice', x: 'You lead a people through three Ages. You recruit cards, summon them with dice, and use their actions to fight, cast and build.<br><br>This lesson shows you the table. Press <b>Continue</b>.' },
        { t: 'How to win', x: '{laurel} <b>Glory</b> is your score. After Age III the player with the most Glory wins.<br><br>{fist} <b>Strength</b> is your life. You start with 30. With 0 Strength you lose the game at once, whatever your Glory.', at: `${YOURS}.pbhead .stat` },
        { t: 'Your active pool', x: 'These are the dice you can use now. The three colours are red {R4}, blue {B4} and yellow {Y4}. You may hold six of each colour here.<br><br>Dice that you do not use keep their value.', at: `${YOURS}.wells` },
        { t: 'Your free pool', x: 'New dice and dice that come back from cards wait here. You cannot use them yet. You roll them in the Prepare step of your next turn.', at: `${YOURS}.freepool` },
        { t: 'Your fighters', x: 'Knights, Mages and other fighters stand here. You have <b>4 spaces</b> for them.', at: `${YOURS}.front` },
        { t: 'Your builders and helpers', x: 'Engineers have <b>2 spaces</b> and Workers have <b>3 spaces</b>.', at: `${YOURS}.sides` },
        { t: 'Your hand', x: 'Cards you recruit come here first. They do nothing until you summon them. Your rival sees only the back of these cards.', at: `${YOURS}.handrow` },
        { t: 'Retired cards and trophies', x: 'A card leaves the table when its time ends. It goes to this row, under the current Age.<br><br>Cards that you defeat become trophies {skull}. Both give Glory later.', at: [`${YOURS}.retired`, `${YOURS}.skulls`] },
        { t: 'The market', x: 'You recruit new cards here. In each round 6 cards come out. Cards that nobody takes go to the discard pile.', at: '.market' },
        { t: 'Rounds and Ages', x: 'The game has <b>3 Ages</b> with <b>8 rounds</b> each: the Age of Foundations, the Age of Ascendancy and the Age of Power. In a round every player takes one turn. The player with the least Glory goes first. If two discs share a space on the Glory track, the top one goes first.', at: ['.mid', '.agenow'] },
        { t: 'Age Fates', x: 'In rounds 1 and 5 of each Age an Age Fate comes out. It is a rule for all, a race, or a prize at the end of the Age.', at: ['.fateslot', '.fateback'] },
        { t: 'Your rival', x: 'Your rival has the same board. You see their cards and dice, but not their hand.<br><br>The switch <b>Compact</b> at the top shows the whole table on one screen, with your rival in short.', at: '.seat.foe' },
        { t: 'The path of your turn', x: 'Your turn has six steps: Prepare, Recruit, Summon, Actions, Attack and End Turn. You always go forward, never back.<br><br>This panel always tells you what to do next.', at: '.steps6' },
        { t: 'A quick question', x: '', quiz: { q: 'You have 90 Glory and your rival has 60. Then you lose your last Strength. Who wins?', a: ['I win, I have more Glory', 'My rival wins', 'Nobody wins'], ok: 1, why: 'With 0 Strength you lose at once. Glory is not compared.' } },
      ],
    },
    {
      id: 'card', part: 0, title: 'Read a card', art: 'knight-02', about: 'Every part of a card, and the eight card types.',
      sum: ['Left top: the price to recruit. Right top: the exact total to summon.', 'Middle: the bonus when you summon it. Below: its actions.', 'The colour and the symbol show the type of the card.'],
      steps: [
        { set: { phase: 1, dice: 'R2 R4 R5 B3 Y3', market: ['Sir Aldric', 'Aldwin', 'Garrik', 'Borin', 'Kara'] },
          t: 'Look at a card', x: 'Click <b>Sir Aldric</b> in the market. A large picture of him opens on the right.<br><br>In the game you can also hold the mouse over any card to see it large.', tap: 'Sir Aldric' },
        { t: 'The price to recruit', x: 'The solid spaces are the price: {antenna}. Sir Aldric costs <b>one red die</b>, with any value.<br><br>The dotted spaces are optional. Each extra die there gives you the Glory that is printed on it.', at: [`${CARD}.recruit`, `.panel .big .recruit`] },
        { t: 'The lock', x: '{lock} You can also <b>reserve</b> a card: keep it for later, so nobody else can take it. The price is one die of any colour and the Glory under the lock. The symbol below the Glory is a small gift for you.', at: [`${CARD}.reserve`, `.panel .big .reserve`] },
        { t: 'The number to summon', x: 'Your dice must total <b>exactly</b> this number. Sir Aldric needs 7, with two red dice.<br><br>Dotted spaces take extra dice. Each one costs you Strength {fist}.', at: [`${CARD}.summon`, `.panel .big .summon`] },
        { t: 'The summon bonus', x: '{summon} You get this <b>once</b>, at the moment you summon the card. Stronger cards have a bigger bonus.', at: [`${CARD}.bonus`, `.panel .big .bonus`] },
        { t: 'The actions', x: 'Each line is one action with six spaces. You put dice on these lines when the card is in play. Sir Aldric has Attack {attack} and Defense {defense}.', at: [`${CARD}.tracks`, `.panel .big .tracks`] },
        { t: 'The bottom', x: 'Left is the Age of the card. Right is its Glory {laurel}: you gain it when you summon the card. If the card is defeated, you lose the same Glory.', at: [`${CARD}.foot`, `.panel .big .foot`] },
        { t: 'The four common types', x: `They come in every Age.${list([['{knight}', '<b>Knight:</b> attacks and defends. Red dice.'], ['{mage}', '<b>Mage:</b> casts spells and has Ward. Blue dice.'], ['{engineer}', '<b>Engineer:</b> repairs and constructs. Yellow dice.'], ['{worker}', '<b>Worker:</b> helps your other cards and produces dice. Any dice.']])}`, at: '.market' },
        { t: 'The strong types', x: `Hybrids join in Age II, and each one is two types in one card. Warlords come in Age III.${list([['{machine}', '<b>Machine:</b> Knight and Engineer.'], ['{beast}', '<b>Beast:</b> Knight and Mage.'], ['{alchemist}', '<b>Alchemist:</b> Mage and Engineer.'], ['{warlord}', '<b>Warlord:</b> all three together.']])}` },
        { t: 'A quick question', x: '', quiz: { q: 'A card has the summon number 9. Which dice can summon it?', a: ['{R6} {R4}', '{R5} {R3}', '{R5} {R4}'], ok: 2, why: 'The total must be exactly 9. More is not allowed, and less is not allowed.' } },
      ],
    },
    {
      id: 'recruit', part: 0, title: 'Prepare and Recruit', art: 'worker-01', about: 'Roll your dice, take a card, and reserve another one.',
      sum: ['Prepare: your free pool is rolled into your active pool.', 'Each turn you may recruit 1 market card and also reserve 1.', 'Extra dice give Glory when you recruit.'],
      steps: [
        { set: { phase: 0, round: 1, strength: 28, glory: 5, free: 'R R R B B B Y Y Y', foeDice: 'R3', market: ['Sir Aldric', 'Aldwin', 'Garrik', 'Borin', 'Kara'], foeHand: ['Otis'] },
          t: 'Step 0: Prepare', x: 'Each player starts the game with nine dice, three of each colour. They wait in the free pool.', at: `${YOURS}.freepool` },
        { t: 'Roll your dice', x: 'Press the button to roll the free pool. The dice move to your active pool.', do: { type: 'nextPhase' }, luck: (G) => new Set(me(G).dice.map((d) => d.v)).size > 4, ok: (G) => me(G).dice.length === 9 && G.phase === 1 },
        { t: 'Your dice are ready', x: 'These dice stay here until you use them. You do not get free dice every turn, so think before you spend one.', at: `${YOURS}.wells` },
        { t: 'Step 1: Recruit', x: 'Take <b>Sir Aldric</b>. His price is one red die, any value. So pay with a low one.<br><br>Add also <b>one extra die</b>, for example a yellow one. An extra die gives 1 Glory.', do: { type: 'recruit', card: 'Sir Aldric', dice: 'R Y' }, ok: (G) => me(G).glory === 6 && me(G).hand.length === 1 },
        { t: 'He is in your hand', x: 'You gained 1 Glory for the extra die. The two dice went back to the common pool. They are not yours any more.', at: `${YOURS}.handrow` },
        { t: 'Reserve a card', x: 'You may recruit <b>one</b> market card in a turn. But you may also <b>reserve</b> one.<br><br>Reserve <b>Aldwin</b>: open the Reserve tab and pay one die of any colour. It costs 3 Glory too.', do: { type: 'reserve', card: 'Aldwin', dice: '*' }, ok: (G) => me(G).reserved.length === 1 && me(G).strength === 29 && me(G).glory === 3 },
        { t: 'Only you can take him now', x: 'You got 1 Strength at once: the gift under the lock.<br><br>Reserved cards lie face up beside your hand. Recruit them on this turn or a later one, for the normal price. They do not count to your limit of one card.', at: `${YOURS}.handrow` },
        { t: 'Gifts under the lock', x: list([['{knight}', 'Gain Time: a card stays one turn longer.'], ['{mage}', '1 Strength.'], ['{engineer}', 'Reroll one die.'], ['{worker}', 'Set one die to any value.']]) },
        { t: 'A quick question', x: '', quiz: { q: 'Can you recruit two cards from the market in one turn?', a: ['No, one card, and I may reserve one more', 'Yes, if I have enough dice', 'Yes, but only in Age I'], ok: 0, why: 'One recruit and one reserve in each turn. Your own reserved cards do not count.' } },
      ],
    },
    {
      id: 'summon', part: 0, title: 'Summon', art: 'knight-05', about: 'Bring cards from your hand to the table.',
      sum: ['The dice must total exactly the summon number.', 'Extra dice cost Strength.', 'You get the bonus once, when you summon the card.', 'If the area is full, one of your cards retires to make room.'],
      steps: [
        { set: { phase: 2, strength: 20, dice: 'R3 R4 R5 R2 Y3', hand: ['Sir Aldric', 'Sir Cedric D'], units: ['Sir Baldwin: R4 R5'], foeHand: ['Otis'] },
          t: 'Step 2: Summon', x: 'You have two Knights in your hand and one Knight in play. You may summon as many cards as you can pay for.', at: `${YOURS}.handrow` },
        { t: 'Exactly 7', x: 'Summon <b>Sir Aldric</b> with {R3} and {R4}. Together they are 7.', do: { type: 'summon', card: 'Sir Aldric', dice: 'R3 R4' }, ok: (G) => me(G).glory === 14 && me(G).strength === 21 },
        { t: 'Glory and bonus', x: 'You gained his 2 Glory.<br><br>And his bonus gave you 1 Strength. Look at the line above his actions: you see it there.', at: `${YOURS}.pbhead .stat` },
        { t: 'Time dice', x: 'The two dice stay on the card. They are its <b>time dice</b> {hourglass}. The card loses one at the end of each of your turns. When none is left, it has one last turn.<br><br>So two dice give three turns.', at: () => `${YOURS}[data-id="${find('Sir Aldric').id}"]` },
        { t: 'Extra dice', x: '<b>Sir Cedric</b> needs 10. You have {R5} {R2} {Y3}. The third die can have any colour, but it costs 1 Strength.<br><br>It is also a third time die, so he stays longer.', do: { type: 'summon', card: 'Sir Cedric D', dice: 'R5 R2 Y3' }, ok: (G) => me(G).units.length === 3 && me(G).strength === 21 },
        { t: 'Three Knights', x: 'You paid 1 Strength for the extra die, and his bonus gave 1 back. You also gained his 3 Glory.', at: `${YOURS}.front` },
        { set: { phase: 2, strength: 20, dice: 'B5 B3', hand: ['Selene'], units: ['Sir Baldwin: R4', 'Sir Aldric: R3 R4', 'Sir Cedric D: R4 R6', 'Aldwin: B3 B4'], discard: ['Otis', 'Kara'], market: ['Borin', 'Garrik'], foeHand: ['Elwin'] },
          t: 'A full table', x: 'Now all 4 of your fighter spaces are full. You can still summon, but one of your cards must <b>retire</b> to make room. You keep its Glory.', at: `${YOURS}.front` },
        { t: 'Replace a card', x: 'Summon <b>Selene</b> with {B5} and {B3}. Replace <b>Sir Baldwin</b>, because he has only one time die left.', do: { type: 'summon', card: 'Selene', dice: 'B5 B3', replace: 'Sir Baldwin' }, ok: (G) => me(G).retired.length === 1 && G.pending[0].t === 'take' },
        { t: 'The Mage bonus', x: 'Selene lets you take one card from the discard pile, free of charge. Take <b>Kara</b>.', do: { type: 'choose', cards: ['Kara'] }, ok: (G) => me(G).hand.length === 1 },
        { t: 'Bonus of the types', x: list([['{knight}', 'Knights give Strength.'], ['{mage}', 'Mages take cards from the discard pile.'], ['{engineer}', 'Engineers give dice.'], ['{worker}', 'Workers give Time.']]) + 'Hybrids give the bonuses of both of their types.' },
        { t: 'A quick question', x: '', quiz: { q: 'A card needs 8. You use {R3} {R4} and one extra die {B1}. What does it cost you?', a: ['Nothing', '1 Strength', '1 Glory'], ok: 1, why: 'The total 8 is right, but the first extra die costs 1 Strength. It also gives you one more time die.' } },
      ],
    },
    {
      id: 'knight', part: 1, title: 'Knights and battle', art: 'knight-08', about: 'Attack, Defense, trophies and Strength.',
      sum: ['Attack and Defense are 1 plus the number of dice on the line.', 'Both cards strike at the same time.', 'Damage as high as the Defense defeats the card.', 'A rival without fighters loses Strength.'],
      steps: [
        { set: { phase: 3, glory: 12, dice: 'R2 R4 R5 R3 R6', units: ['Sir Aldric: R3 R4'], rival: ['Sir Cedric D: R4 R6 / R3'], foeHand: ['Otis'] },
          t: 'Step 3: Actions', x: 'In this step you put dice on your cards in play. Let us prepare Sir Aldric for a battle.<br><br>The sword and the shield in the black boxes mean: he already has <b>1 Attack and 1 Defense</b>, without dice.', at: () => `${YOURS}[data-id="${find('Sir Aldric').id}"]` },
        { t: 'Attack: rising dice', x: 'The sign <b>&lt;</b> between the spaces means: each die must be <b>higher</b> than the one before it.<br><br>Put {R2} and then {R4} on Attack. The second space costs 1 Glory.', do: { type: 'activate', card: 'Sir Aldric', track: 0, dice: 'R2 R4' }, ok: (G) => me(G).glory === 11 && E.attackOf(on(G, 'Sir Aldric')) === 3 },
        { t: 'Attack 3', x: 'Attack is now 3: the printed 1 and two dice. Only the <b>number</b> of dice counts, not their value.<br><br>These spaces have a black border. You fill them in one go: you cannot add more later.', at: () => `${YOURS}[data-id="${find('Sir Aldric').id}"]` },
        { t: 'Defense: falling dice', x: 'On Defense the sign is <b>&gt;</b>. Each die must be <b>lower</b> than the one before.<br><br>Put {R5} and then {R3} on Defense.', do: { type: 'activate', card: 'Sir Aldric', track: 1, dice: 'R5 R3' }, ok: (G) => E.valueOf(on(G, 'Sir Aldric'), 'defense') === 3 },
        { t: 'Go to the Attack step', x: 'Sir Aldric has Attack 3 and Defense 3. Go on to the next step.', do: { type: 'nextPhase' }, ok: (G) => G.phase === 4 },
        { t: 'Step 4: Attack', x: 'Each of your fighters may attack once. Choose <b>Sir Aldric</b>, then attack <b>Sir Cedric</b>. He has Attack 2 and Defense 1.', do: { type: 'attack', card: 'Sir Aldric', target: 'Sir Cedric D' }, ok: (G) => !n(G, 1, 'Sir Cedric D') && E.valueOf(on(G, 'Sir Aldric'), 'defense') === 1 },
        { t: 'Both strike at once', x: '<b>3 against 1:</b> Sir Cedric is defeated.<br><br><b>2 against 3:</b> Sir Aldric loses 2 Defense dice and holds.<br><br>A card falls when the damage is as high as its Defense, or higher.', report: true },
        { t: 'Your trophy', x: 'Sir Cedric is your trophy now, and your rival lost his Glory. At the end of the game trophies give Battle Glory.', at: `${YOURS}.skulls` },
        { set: { phase: 4, dice: '', units: ['Sir Aldric: R3 R4 / R2 R4'], rival: ['Garrik: Y3 Y4'], foeStrength: 16, foeHand: ['Otis'] },
          t: 'Nobody defends', x: 'Now your rival has only an Engineer. Engineers and Workers never fight and are never attacked.<br><br>So attack the <b>Strength</b> of your rival.', do: { type: 'attack', card: 'Sir Aldric', target: 'player' }, ok: (G) => foe(G).strength === 13 },
        { t: 'Straight to Strength', x: 'Your rival loses 1 Strength for each point of Attack. This is why you should always keep a fighter on your table.', report: true },
        { t: 'A quick question', x: '', quiz: { q: 'Your Attack is 2. The rival Knight has Defense 3. What happens to that Knight?', a: ['He is defeated', 'He loses 2 Defense dice and stays', 'Nothing happens'], ok: 1, why: '2 is less than 3. He holds, but he is weaker now, and a second fighter can defeat him.' } },
      ],
    },
    {
      id: 'mage', part: 1, title: 'Mages and spells', art: 'mage-03', about: 'Spells, the yellow hand, Ward and quick actions.',
      sum: ['Spell dice must total the number in the circle. They come back to you.', 'A yellow hand attacks a rival card with Ward. Nothing strikes back.', 'Ward protects from spells. The two dice of a pair are equal.', 'The lightning works also in the turn of your rival.'],
      steps: [
        { set: { phase: 3, dice: 'B2 B5 B4 B4 B1', units: ['Aldwin: B3 B4'], rival: ['Selene: B3 B5', 'Sir Cedric D: R4 R6'], foeHand: ['Otis'] },
          t: 'The Spell line', x: 'A Mage uses blue dice. On the Spell line the spaces are linked in groups. The number in the circle is the <b>exact total</b> of the group.<br><br>The first group of Aldwin needs two dice with a total of 7.', at: () => `${YOURS}[data-id="${find('Aldwin').id}"]` },
        { t: 'Cast a spell', x: '{ward.gold} The <b>yellow hand</b> is an attack against cards with Ward. Your rival has the Mage Selene.<br><br>Put {B2} and {B5} on Spell and press Cast.', do: { type: 'activate', card: 'Aldwin', track: 0, dice: 'B2 B5', strike: 'Selene' }, ok: (G) => !n(G, 1, 'Selene') },
        { t: 'Selene is defeated', x: 'A yellow hand takes one Ward die. Selene had no Ward dice, so she is defeated.<br><br>Nothing strikes back at a spell. But she can attack your Mage on her own turn, with a spell too.', report: true },
        { t: 'Dice on white spaces', x: 'Spell spaces have a <b>white border</b>. These dice return to your free pool at the end of your turn, so you can use a spell again and again.', at: () => `${YOURS}[data-id="${find('Aldwin').id}"]` },
        { t: 'Protect your Mage', x: 'Ward {ward} works like Defense, but against spells. The sign <b>=</b> means: the two dice of a pair are equal.<br><br>Put {B4} and {B4} on Ward.', do: { type: 'activate', card: 'Aldwin', track: 1, dice: 'B4 B4' }, ok: (G) => E.valueOf(on(G, 'Aldwin'), 'ward') === 3 },
        { t: 'Ward 3', x: 'Now three yellow hands are needed to defeat him.', at: () => `${YOURS}[data-id="${find('Aldwin').id}"]` },
        { set: { phase: 3, dice: 'B3 B4', units: ['Aldwin: B3 B4'], rival: ['Sir Cedric D: R4 R6'], foeStrength: 15, foeHand: ['Otis'] },
          t: 'No Ward at all', x: 'This rival has no card with Ward. Then a yellow hand takes <b>3 Strength</b>.<br><br>Cast again, with {B3} and {B4}.', do: { type: 'activate', card: 'Aldwin', track: 0, dice: 'B3 B4', strike: 'player' }, ok: (G) => foe(G).strength === 12 },
        { t: 'Three Strength', x: 'A Knight cannot stop a spell. Against Mages you need cards with Ward.', report: true },
        { set: { turn: 1, phase: 4, dice: 'B1 B4', units: ['Selene: B3 B4', 'Sir Aldric: R3 R4 / / R5'], rival: ['Sir Cedric D: R4 R6 / R2'], foeDice: 'R3', foeHand: ['Otis'] },
          t: 'Lightning', x: '{bolt} The last group of a Spell line is a <b>quick action</b>. You can use it once in each round, also in the turn of your rival.<br><br>Now it is the turn of your rival. Press Continue and see what they do.' },
        { t: 'The rival attacks', x: 'Sir Cedric attacks Sir Aldric: 2 against 2. That would defeat Sir Aldric.', foe: [{ type: 'attack', card: 'Sir Cedric D', target: 'Sir Aldric' }], ok: (G) => G.pending[0].t === 'react' },
        { t: 'React!', x: 'Selene has a <b>yellow sword</b> {attack.gold} behind the lightning. It takes one Attack die from a rival card.<br><br>Place {B1} and {B4}: the total is 5.', do: { type: 'choose', card: 'Selene', dice: 'B1 B4' }, ok: (G) => G.pending[0].t === 'break' },
        { t: 'Choose the target', x: 'Take the Attack die from <b>Sir Cedric</b>.', do: { type: 'choose', card: 'Sir Cedric D' }, ok: (G) => n(G, 0, 'Sir Aldric') },
        { t: 'Saved', x: 'His Attack is only 1 now, so Sir Aldric holds. Keep some blue dice for the turn of your rival.', report: true },
        { t: 'A quick question', x: '', quiz: { q: 'What does a yellow hand do to a rival Mage with 2 Ward dice?', a: ['It takes one Ward die', 'It defeats the Mage', 'It takes 3 Strength'], ok: 0, why: 'One hand takes one Ward die. With no Ward dice the card is defeated. Without any card with Ward, the rival loses 3 Strength.' } },
      ],
    },
    {
      id: 'engineer', part: 1, title: 'Engineers', art: 'engineer-02', about: 'Repair your dice, and construct for big benefits.',
      sum: ['Repair changes your dice. Its dice come back to you.', 'Construct grows over several turns, and its spaces give benefits.', 'Refresh empties a Construct, so you can build it again.'],
      steps: [
        { set: { phase: 3, dice: 'Y2 Y3 Y5 R1 Y1', units: ['Kara: Y4 Y5', 'Sir Aldric: R3 R4'], foeHand: ['Otis'] },
          t: 'Repair', x: '{tool} Engineers use yellow dice. On Repair the group must total the number in the circle, like a spell.<br><br>Kara needs three dice with a total of 10. She gives {construct} one Construct die, and {Y?} set a yellow die.', at: () => `${YOURS}[data-id="${find('Kara').id}"]` },
        { t: 'Use Repair', x: 'Put {Y2} {Y3} {Y5} on Repair.', do: { type: 'activate', card: 'Kara', track: 0, dice: 'Y2 Y3 Y5' }, ok: (G) => G.pending[0].t === 'add' },
        { t: 'One Construct die', x: 'White gears put one new die from the common pool on a Construct line of yours. Choose <b>Kara</b>.', do: { type: 'choose', card: 'Kara' }, ok: (G) => G.pending[0].t === 'set' && E.buildDice(on(G, 'Kara'))[0].v === 6 },
        { t: 'Set a die', x: 'A die with <b>?</b> can get any value. Click your {Y1} and make it a {Y5}.', do: { type: 'choose', die: 'Y1', value: 5 }, ok: (G) => me(G).dice.some((d) => d.c === 'Y' && d.v === 5) },
        { t: 'Construct', x: 'Spaces with a <b>grey border</b> are for building. The dice stay there, and you go on in later turns.<br><br>The sign <b>≠</b> means: neighbours must be different. Put your {Y5} on the second space, after the {Y6}. It gives three dice: two of any colour and a red one.', do: { type: 'activate', card: 'Kara', track: 1, dice: 'Y5' }, ok: (G) => G.pending[0].t === 'gain' },
        { t: 'Choose a colour', x: 'Grey dice {*3} mean: you choose the colour. Take a <b>blue</b> die.', do: { type: 'choose', color: 'B' }, ok: (G) => G.pending[0].t === 'gain' },
        { t: 'And one more', x: 'Take any colour you like.', do: { type: 'choose', any: true, color: 'Y' }, ok: (G) => !G.pending.length && me(G).free.length === 3 },
        { t: 'Three new dice', x: 'They wait in your free pool for the next Prepare step. Construct is one of the best ways to get dice.', at: `${YOURS}.freepool` },
        { set: { phase: 3, dice: 'Y3 Y4 B1 B1 B2 R3', units: ['Garrik: Y2 Y5 / / Y2 Y4 Y1 Y5 Y3'], foeHand: ['Otis'] },
          t: 'Reroll a colour', x: 'Stacked dice with an arrow {B*} mean: reroll <b>all</b> dice of this colour. Your blue dice are very low.<br><br>Put {Y3} and {Y4} on the Repair of <b>Garrik</b>.', do: { type: 'activate', card: 'Garrik', track: 0, dice: 'Y3 Y4' }, ok: (G) => G.pending[0].t === 'reroll' },
        { t: 'Reroll the blue dice', x: 'Press <b>Blue</b>. You could also skip it, if you like your dice.', do: { type: 'choose', color: 'B' }, luck: (G) => me(G).dice.filter((d) => d.c === 'B').reduce((a, d) => a + d.v, 0) > 12, ok: (G) => me(G).dice.filter((d) => d.c === 'B').reduce((a, d) => a + d.v, 0) > 12 },
        { t: 'Better dice', x: 'The Repair dice also return to you at the end of the turn. So a Repair costs almost nothing.', at: `${YOURS}.wells` },
        { set: { phase: 3, dice: 'Y6', units: ['Garrik: Y2 Y5 / / Y2 Y4 Y1 Y5 Y3'], foeHand: ['Otis'] },
          t: 'Refresh', x: 'Garrik has five dice on Construct. The last space has the <b>refresh</b> {construct}{refresh}: it empties the whole line.<br><br>Put your {Y6} there.', do: { type: 'activate', card: 'Garrik', track: 1, dice: 'Y6' }, ok: (G) => G.pending[0].t === 'refresh' },
        { t: 'Empty the line', x: 'Choose <b>Garrik</b>.', do: { type: 'choose', card: 'Garrik' }, ok: (G) => E.buildDice(on(G, 'Garrik')).length === 0 && me(G).free.length === 6 },
        { t: 'Build it again', x: 'All six dice are in your free pool, and Garrik can earn all his benefits again.', at: `${YOURS}.freepool` },
        { t: 'A quick question', x: '', quiz: { q: 'When does a die leave a grey Construct space?', a: ['At the end of the turn', 'When a refresh empties the line, or the card leaves play', 'Never'], ok: 1, why: 'Grey spaces are a building. It stays until you refresh it or the card leaves the table.' } },
      ],
    },
    {
      id: 'worker', part: 1, title: 'Workers', art: 'worker-03', about: 'New dice every turn, and help for your other cards.',
      sum: ['Produce gives new dice in every Prepare step.', 'Rally takes dice of any colour and helps your other cards.', 'White symbols add dice from the common pool, never your own dice.'],
      steps: [
        { set: { phase: 0, dice: 'Y5 B2', free: 'B R', units: ['Borin: B2 Y5', 'Sir Aldric: R3 R4 / / R4'], foeHand: ['Otis'] },
          t: 'Produce', x: '{income} Look at the line below. Borin <b>produces</b> one red die in each Prepare step. Workers are your steady source of dice.', at: () => `${YOURS}[data-id="${find('Borin').id}"]` },
        { t: 'Start your turn', x: 'Press the button. Borin brings a red die first, then all free dice are rolled together.', do: { type: 'nextPhase' }, luck: (G) => me(G).dice.filter((d) => d.c === 'R').every((d) => d.v === 3) && me(G).dice.filter((d) => d.c === 'B').every((d) => [2, 3].includes(d.v)) && me(G).dice.some((d) => d.c === 'B' && d.v === 3), ok: (G) => me(G).dice.length === 5 },
        { t: 'Three dice arrived', x: 'You had two dice in the free pool, and Borin brought one more.', at: `${YOURS}.wells` },
        { set: { phase: 3, dice: 'Y5 B2 R3 B3', units: ['Borin: B2 Y5', 'Sir Aldric: R3 R4 / / R4'], foeHand: ['Otis'] },
          t: 'Rally', x: '{rally} The line of a Worker takes dice of <b>any colour</b>. Borin has a white shield {defense.silver} on his second space.<br><br>Put {B2} and {Y5} on Rally. They must rise.', do: { type: 'activate', card: 'Borin', track: 0, dice: 'B2 Y5' }, ok: (G) => G.pending[0].t === 'add' },
        { t: 'Help a Knight', x: 'The white shield adds a red die from the common pool to the Defense of one of your cards. Choose <b>Sir Aldric</b>.', do: { type: 'choose', card: 'Sir Aldric' }, ok: (G) => E.valueOf(on(G, 'Sir Aldric'), 'defense') === 3 },
        { t: 'Free defense', x: 'Sir Aldric has Defense 3 now, and none of your own red dice was used.', at: () => `${YOURS}[data-id="${find('Sir Aldric').id}"]` },
        { t: 'More on the same line', x: 'You can go on with the next group. The sign = asks for two equal dice, and the hourglass {hourglass} gives <b>Time</b>.<br><br>Put {R3} and {B3} there.', do: { type: 'activate', card: 'Borin', track: 0, dice: 'R3 B3' }, ok: (G) => G.pending[0].t === 'time' },
        { t: 'Gain Time', x: 'A new time die goes on one of your cards, so it stays one turn longer. Choose <b>Sir Aldric</b>. The third space costs him 1 Strength.', do: { type: 'choose', card: 'Sir Aldric' }, ok: (G) => on(G, 'Sir Aldric').summon.length === 3 || (G.pending[0] && G.pending[0].t === 'gain') },
        { t: 'Choose the time die', x: 'The third summon space is grey, so you choose the colour. The die returns to your free pool later, so take the colour you need.', do: { type: 'choose', any: true, color: 'R' }, ok: (G) => on(G, 'Sir Aldric').summon.length === 3 },
        { t: 'White symbols', x: list([['{attack.silver}', 'One more Attack die.'], ['{defense.silver}', 'One more Defense die.'], ['{ward.silver}', 'One more Ward die.'], ['{construct}', 'One more Construct die.'], ['{hourglass}', 'One more time die.']]) },
        { t: 'A quick question', x: '', quiz: { q: 'A white sword puts a die on your Knight. Where does this die come from?', a: ['From my active pool', 'From my free pool', 'From the common pool'], ok: 2, why: 'Benefits always use new dice from the common pool.' } },
      ],
    },
    {
      id: 'end', part: 2, title: 'End Turn and Time', art: 'mage-06', about: 'What returns to you, and when a card retires.',
      sum: ['Dice on white spaces return to your free pool.', 'Each card spends one time die. A card without time dice retires.', 'Retired cards keep their Glory and give Legacy Glory.'],
      steps: [
        { set: { phase: 5, dice: 'R5 B2', units: ['Sir Aldric: R3 R4 / R2 / R5', 'Garrik: Y3 / Y3 Y4 / Y2', 'Borin'], foeHand: ['Otis'] },
          t: 'Step 5: End Turn', x: 'Three things happen now, by themselves. The list on the right shows them before you press the button.', at: '.panel .plan' },
        { t: '1. White spaces', x: `Look at the border of each space.${list([['<i class="bd w"></i>', '<b>White:</b> the die returns to your free pool.'], ['<i class="bd k"></i>', '<b>Black:</b> the die stays, and is lost when the card leaves.'], ['<i class="bd g"></i>', '<b>Grey:</b> the die stays until a refresh.']])}`, at: () => `${YOURS}[data-id="${find('Garrik').id}"]` },
        { t: '2. Time', x: 'Each of your cards gives back one time die {hourglass}. This die goes to your free pool too.', at: () => `${YOURS}[data-id="${find('Sir Aldric').id}"]` },
        { t: '3. Retire', x: 'Borin has no time die left. So he <b>retires</b> now. You keep his Glory.', at: () => `${YOURS}[data-id="${find('Borin').id}"]` },
        { t: 'End your turn', x: 'Press <b>End turn</b>.', do: { type: 'endTurn' }, ok: (G) => G.current === 1 && me(G).retired.length === 1 && me(G).free.length === 4 },
        { t: 'Your dice come back', x: 'Four dice wait in your free pool: two from Repair and two time dice. You roll them in your next Prepare step.', at: `${YOURS}.freepool` },
        { t: 'Borin has retired', x: 'He lies in the row of Age I. At the end of the Age he gives Legacy Glory.<br><br>Black dice on a card that retires are lost. White dice and time dice always come back.', at: `${YOURS}.retired` },
        { t: 'A quick question', x: '', quiz: { q: 'You summon a card with three dice. In how many of your turns can you use it?', a: ['3 turns', '4 turns', '2 turns'], ok: 1, why: 'The turn it arrives and one more for each time die: 1 + 3 = 4.' } },
      ],
    },
    {
      id: 'trade', part: 2, title: 'Free actions', art: 'worker-08', about: 'Three trades that help you out of trouble.',
      sum: ['2 Glory give 1 Strength.', '1 Strength gives 1 die of any colour.', 'A card from your hand gives 1 die for each Age of the card.', 'Use them in any step of your own turn.', `The first time your Strength drops to ${E.CFG.strengthDice.join(' and to ')}, you get a die.`],
      steps: [
        { set: { phase: 0, strength: 9, glory: 14, dice: 'R5', free: 'Y', hand: ['Sir Aldric', 'Kara'], units: ['Sir Cedric D: R4 R6'], foeHand: ['Otis'] },
          t: 'Free actions', x: 'These three trades are printed on your board. You may use them in <b>any step of your own turn</b>, as often as you like.', at: `${YOURS}.trades` },
        { t: 'Glory for Strength', x: 'Pay 2 Glory and get 1 Strength. This can save you when your Strength is low.', do: { type: 'trade', kind: 'strength' }, ok: (G) => me(G).strength === 10 && me(G).glory === 12 },
        { t: 'Strength for a die', x: 'Pay 1 Strength and get one die. You choose the colour. Take <b>blue</b>.', do: { type: 'trade', kind: 'die', color: 'B' }, ok: (G) => me(G).strength === 9 && me(G).free.length === 2 },
        { t: 'Dice on the Strength track', x: `Two spaces of your Strength track show a die: <b>${E.CFG.strengthDice.join('</b> and <b>')}</b>. The first time your Strength drops to one of them, or below it, you get one die of any colour. It does not matter why your Strength drops.<br><br>In this lesson both dice are already taken.`, at: `${YOURS}.str` },
        { t: 'A card for dice', x: 'Discard a card from your hand that you do not need. You get one die for each Age of the card, in the colours of its price. Discard <b>Kara</b>.', do: { type: 'trade', kind: 'card', card: 'Kara' }, ok: (G) => me(G).hand.length === 1 && me(G).free.length === 3 },
        { t: 'Before you roll', x: 'All these dice go to your free pool. In the Prepare step you can trade <b>before</b> you roll, so you can use the new dice in the same turn.', at: `${YOURS}.freepool` },
        { t: 'Roll them', x: 'Now roll them all.', do: { type: 'nextPhase' }, ok: (G) => me(G).dice.length === 4 },
        { t: 'A quick question', x: '', quiz: { q: 'You discard an Age III card from your hand. How many dice do you get?', a: ['1', '2', '3'], ok: 2, why: 'One die for each Age of the card: Age III gives 3 dice.' } },
      ],
    },
    {
      id: 'hybrid', part: 1, title: 'Hybrids and Warlords', art: 'beast-04', about: 'Two or three powers in one card.',
      sum: ['A hybrid does the work of two types on the same line.', 'It can fight with Defense and with Ward, if it has both.', 'A Warlord has three powers, and each pair of dice has its own total.'],
      steps: [
        { set: { age: 2, phase: 3, dice: 'R1 R3 Y3 Y1 Y4 R2 Y1', units: ['Ironfang: R4 Y5 R4', 'Veyron: B4 Y5 B4', 'Bloodfang: R4 B5 R4'], rival: ['Sir Cedric D: R4 R6'], market: ['Gorath', 'Selara', 'Hexforge'], foeHand: ['Otis'] },
          t: 'Three hybrids', x: `They come in Age II. Each one joins two types.${list([['{machine}', '<b>Machine:</b> Attack and Repair, Defense and Construct.'], ['{beast}', '<b>Beast:</b> Attack and Spell, Defense and Ward.'], ['{alchemist}', '<b>Alchemist:</b> Spell and Repair, Ward and Construct.']])}`, at: `${YOURS}.front` },
        { t: 'One line, two actions', x: 'Ironfang is a Machine. The black spaces of his first line are Attack. The white spaces after them are Repair.<br><br>Put {R1} {R3} on Attack, and go on with {Y3} {Y1} {Y4}: the group needs 8. Click the dice in this order.', do: { type: 'activate', card: 'Ironfang', track: 0, dice: 'R1 R3 Y3 Y1 Y4' }, ok: (G) => E.attackOf(on(G, 'Ironfang')) === 3 && G.pending[0].t === 'set' },
        { t: 'Repair works too', x: 'You may set two dice. First make your {R2} a {R6}.', do: { type: 'choose', die: 'R2', value: 6 }, ok: (G) => G.pending[0].t === 'set' },
        { t: 'The second die', x: 'Now set the {Y1} to any value you like.', do: { type: 'choose', any: true, die: 'Y1', value: 5 }, ok: (G) => !G.pending.length },
        { t: 'Attack 3, and better dice', x: 'The black dice stay as Attack. The white dice return to you.<br><br>Machines and Beasts fight like Knights. Beasts and Alchemists have Ward, so they can be attacked by spells.', at: () => `${YOURS}[data-id="${find('Ironfang').id}"]` },
        { set: { age: 3, phase: 3, dice: 'R4 B5 Y2', units: ['Warlord of Ash: R4 R3 B4 B3 Y5 Y3'], rival: ['Sir Cedric D: R4 R6'], market: ['Skarn', 'Balthas', 'Pyron'], foeHand: ['Otis'] },
          t: 'A Warlord', x: '{warlord} Warlords are the strongest cards. They come in Age III and need six dice, two of each colour, with a total from 22 to 27.<br><br>Their bonus is the largest of all: 3 dice, 4 Strength and 4 cards from the discard pile.', at: () => `${YOURS}[data-id="${find('Warlord of Ash').id}"]` },
        { t: 'Three pairs', x: 'Each line of a Warlord is three pairs, and each pair has its own total. Any colour is allowed.<br><br>The first pair of Command needs 9. Put {R4} and {B5} there.', do: { type: 'activate', card: 'Warlord of Ash', track: 0, dice: 'R4 B5' }, ok: (G) => E.attackOf(on(G, 'Warlord of Ash')) === 3 && G.pending[0].t === 'reroll' },
        { t: 'Benefits on Attack', x: 'His Attack spaces give benefits too. A single die with an arrow means: reroll one die. Reroll your {Y2}.', do: { type: 'choose', dice: 'Y2' }, luck: (G) => me(G).dice[0].v > 3 && me(G).dice[0].v < 6, ok: (G) => G.pending[0].t === 'set' },
        { t: 'Set it', x: 'And now set it to any value.', do: { type: 'choose', any: true, die: 'Y', value: 6 }, ok: (G) => !G.pending.length },
        { t: 'A quick question', x: '', quiz: { q: 'Which card can be attacked by a spell and also by a Knight?', a: ['An Alchemist', 'A Beast', 'A Machine'], ok: 1, why: 'A Beast has Defense and Ward, so both can attack it. A Machine has no Ward, and an Alchemist has no Defense.' } },
      ],
    },
    {
      id: 'score', part: 2, title: 'Scoring and winning', art: 'warlord-05', about: 'Age Fates, the end of an Age, and the last count.',
      sum: ['During the game: Glory from summoning, recruiting and actions.', 'After each Age: Achievements, Legacy Glory and Veteran Glory.', 'After Age III also: 1 Glory for each Strength, and Battle Glory.'],
      steps: [
        { set: { round: 8, first: 1, phase: 5, glory: 31, fate: 'age-5', dice: 'R5', units: ['Sir Aldric: R3 R4', 'Garrik: Y3', 'Aldwin: B2 B4'], retired: ['Borin', 'Sir Baldwin'], rival: ['Sir Cedric D: R4 R6'], foeRetired: ['Otis'], foeGlory: 27, foeHand: ['Elwin'], market: ['Selene', 'Kara'] },
          t: 'Glory while you play', x: `Most of your Glory comes during the game.${list([['{summon}', 'Summon a card: its printed Glory.'], ['{antenna}', 'Recruit with extra dice.'], ['{tool}', 'Some benefits and Age Fates.'], ['{skull}', 'A defeated card takes its Glory away from its owner.']])}`, at: `${YOURS}.pbhead .stat` },
        { t: 'Age Fates', x: `There are three kinds. In Age I a prize is 8 Glory, in Age II 12, in Age III 16.${list([['1', '<b>Edict:</b> a rule for all players in this Age.'], ['2', '<b>Challenge:</b> the first player to do it gets the Glory.'], ['3', '<b>Achievement:</b> scored when the Age ends.']])}Here it is an Achievement: most cards in play.`, at: '.fateslot' },
        { t: 'The last turn of Age I', x: 'This is round 8, and you are the last player. You have 3 cards in play and 2 retired cards. End your turn, and the Age ends.', do: { type: 'endTurn' }, ok: (G) => G.reports.length === 1 && G.age === 2 && G.reports[0].sides[0].rows.map((r) => r[1]).join() === '8,2,3' },
        { t: 'The end of an Age', x: 'You gained:<br><b>Achievement, 8:</b> you have the most cards in play.<br><b>Legacy Glory, 2:</b> 1 for each common card that retired. A hybrid gives 2, a Warlord 3.<br><b>Veteran Glory, 3:</b> 1 for each common card in play. It grows with the Age.', report: true },
        { t: 'Veteran Glory', x: 'For each card in play when an Age ends:<table class="mini"><tr><th></th><th>I</th><th>II</th><th>III</th></tr><tr><td>Common</td><td>1</td><td>2</td><td>3</td></tr><tr><td>Hybrid</td><td>–</td><td>3</td><td>4</td></tr><tr><td>Warlord</td><td>–</td><td>–</td><td>5</td></tr></table>Cards in play stay for the next Age, with their dice.' },
        { set: { age: 3, round: 8, first: 1, phase: 5, strength: 18, glory: 140, fate: 'age-1', foeStrength: 11, foeGlory: 151, dice: 'R5', units: ['Sir Aldric: R3 R4', 'Ironfang: R3 Y4'], trophies: ['Sir Cedric D', 'Sir Baldwin', 'Bloodfang'], rival: ['Aldwin: B4 B6'], foeHand: ['Elwin'], market: ['Selene', 'Kara'] },
          t: 'The end of the game', x: 'After Age III two more things count.<br><br>{fist} <b>Strength:</b> each point left is 1 Glory.<br><br>{skull} <b>Battle Glory:</b> each trophy gives the number of your trophies of the same type and Age, multiplied by that Age.', at: `${YOURS}.skulls` },
        { t: 'Count your trophies', x: 'You have two Knights of Age I: each gives 2 × 1 = 2. Together 4.<br><br>And one Beast of Age II: 1 × 2 = 2.', quiz: { q: 'So how much Battle Glory do you get?', a: ['3', '6', '9'], ok: 1, why: '4 for the two Knights and 2 for the Beast. Trophies of one type and Age are worth much more together.' } },
        { t: 'The last turn', x: 'Your rival leads with 151 Glory, and you have 140. End your turn.', do: { type: 'endTurn' }, ok: (G) => G.status === 'over' && G.winner === 0 },
        { t: 'You win', x: 'Here you see every part of the score. Strength, trophies and the Achievement brought you to the front.<br><br>If the total is equal, the player with more Strength wins.', report: true },
        { t: 'Three ways to win', x: `Most games are won with a mix.${list([['{summon}', '<b>Summon</b> many cards, and cards with high Glory.'], ['{skull}', '<b>Fight</b> for trophies of one type and Age.'], ['{fist}', '<b>Break</b> a rival who has no fighters: 0 Strength ends their game.']])}` },
      ],
    },
    {
      id: 'symbols', part: 2, title: 'Signs and symbols', art: 'alchemist-05', about: 'A short test with every symbol on the cards.',
      sum: ['White symbols help your cards. Yellow symbols hurt the cards of a rival.', 'Signs compare two neighbours. A circle asks for an exact total.', 'You find all symbols in the rulebook, in the chapter Symbols.'],
      steps: [
        { set: { phase: 1, dice: 'R2 R4 B3 Y3', units: ['Garrik: Y3 Y4', 'Aldwin: B3 B4', 'Borin: R2 Y5'], rival: ['Selene: B3 B5'], foeHand: ['Otis'] },
          t: 'Signs between spaces', x: `Each die is compared with the one before it.${list([['&lt;', 'higher than the die before'], ['&gt;', 'lower than the die before'], ['=', 'equal'], ['≠', 'different'], ['≤ ≥', 'higher or equal, lower or equal']])}` },
        { t: 'Circles and dotted spaces', x: 'A number in a <b>circle</b> is the exact total of the linked spaces. You fill them all together.<br><br><b>Dotted</b> spaces are optional. You may stop before them.<br><br>{laurel} or {fist} with a minus on a space is a price for that space.' },
        { t: 'Which dice fit?', x: '', quiz: { q: 'The Attack line has the sign &lt;. Which dice are correct?', a: ['{R2} {R3} {R5}', '{R5} {R3} {R2}', '{R3} {R3} {R4}'], ok: 0, why: 'Each die must be higher than the one before. Equal dice are not allowed.' } },
        { t: 'Which benefit?', x: '', quiz: { q: 'What does {hourglass} give you?', a: ['One more round', 'One time die on a card of yours', 'One more attack'], ok: 1, why: 'Time: the card stays one turn longer.' } },
        { t: 'Which benefit?', x: '', quiz: { q: 'What does {Y?} mean?', a: ['Gain a yellow die', 'Reroll a yellow die', 'Set a yellow die to any value'], ok: 2, why: 'The question mark: you choose the value.' } },
        { t: 'Which benefit?', x: '', quiz: { q: 'What does {*3} mean?', a: ['Gain 3 dice, I choose the colours', 'Pay 3 dice', 'Set a die to 3'], ok: 0, why: 'A grey die has any colour. The number tells how many. They go to your free pool.' } },
        { t: 'White or yellow', x: '', quiz: { q: '{defense.silver} and {defense.gold}: what is the difference?', a: ['No difference', 'White adds a die to my card, yellow removes a die from a rival card', 'Yellow is worth two dice'], ok: 1, why: 'The same is true for the sword. The yellow hand attacks a card with Ward.' } },
        { t: 'Which benefit?', x: '', quiz: { q: 'What does {bolt} on a Spell group mean?', a: ['It does 1 damage more', 'I can also use it in the turn of my rival', 'It works only once in a game'], ok: 1, why: 'A quick action: once in each round, on your turn or on the turn of your rival.' } },
        { t: 'Which benefit?', x: '', quiz: { q: 'What does {cards2} give you?', a: ['2 cards from the discard pile', '2 cards from the market', '2 cards from the hand of my rival'], ok: 0, why: 'You choose them from the cards that nobody took, free of charge.' } },
        { t: 'Which benefit?', x: '', quiz: { q: 'What does {construct}{refresh} do?', a: ['It rerolls my yellow dice', 'It destroys a rival building', 'It empties one of my Construct lines'], ok: 2, why: 'Then you can build the line again and earn its benefits a second time.' } },
        { t: 'Borders', x: '', quiz: { q: 'Which border gives you the die back at the end of your turn?', a: ['<i class="bd w"></i> White', '<i class="bd k"></i> Black', '<i class="bd g"></i> Grey'], ok: 0, why: 'White returns, black is spent, grey stays as a building.' } },
      ],
    },
    {
      id: 'turn', part: 2, title: 'A whole turn', art: 'knight-12', about: 'Now you play. No help, only a short list.',
      sum: ['You know all the rules. Play a game against the Computer.', 'Press Suggest when you do not know what to do.', 'The rulebook and the card catalog are always one click away.'],
      steps: [
        { set: { phase: 0, round: 4, dice: 'R2 R5 B3 Y4', free: 'R R B Y', hand: ['Sir Aldric', 'Kara'], units: ['Sir Cedric D: R4 R6', 'Borin: B2 Y5', 'Garrik: Y3 / / Y2'], rival: ['Sir Baldwin: R4 R5', 'Lena: B2 R3'], market: ['Aldwin', 'Selene', 'Dame Evelyne', 'Otis', 'Tessa'], foeDice: 'R3 Y5 Y2', foeHand: ['Elwin'] },
          t: 'Before you start', x: `Three tips for your first games:${list([['1', 'Keep a Knight on your table, so your Strength is safe.'], ['2', 'Workers and Construct bring dice. Without dice you can do nothing.'], ['3', 'Every turn without a new card in play is a slow turn. Try to summon often.']])}` },
        { t: 'Your turn', x: 'Play one whole turn. You decide everything. Try to do all of these, but none is a must.<br><br>Press <b>Suggest</b> if you need an idea.', free: true, do: { type: 'nextPhase' },
          tasks: [['Roll your dice', (G) => G.phase > 0 || G.current], ['Recruit or reserve a card', (G) => G.log.some((l) => l.p === 0 && /recruit|reserve/i.test(l.text))], ['Summon a card', (G) => me(G).summoned.length > 0], ['Place dice on a card', (G) => G.log.some((l) => l.p === 0 && /places|casts|uses/i.test(l.text))], ['End your turn', (G) => G.current === 1]],
          until: (G) => G.current === 1 && !G.reports.length },
        { t: 'Well played', x: 'That was a whole turn. A game has 24 of them, and each one is a little richer than the last.', at: `${YOURS}.pb` },
      ],
    },
  ];
  // the order of the lessons on the screen: first the basics, then the cards, then the rest
  LESSONS.sort((a, b) => a.part - b.part || LESSONS.indexOf(a) - LESSONS.indexOf(b));
  const PARTS = ['First steps', 'The cards', 'The whole game'];

  const api = { LESSONS, PARTS, rig, resolve, matches, fortune, find };
  if (typeof module !== 'undefined') module.exports = api; else root.Lessons = api;
})(typeof window !== 'undefined' ? window : globalThis);
