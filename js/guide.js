/* The card catalog and the illustrated How to Play. Pictures are drawn from the real cards, and numbers
   come from the config or the engine, so they always match the game. */
(function (root) {
  const { CARDS, FACTIONS, AGE_BONUSES, AGE_CARDS, byId } = root.DATA, E = root.Engine, V = root.View, CFG = root.CONFIG, { ic, esc } = V;
  const I = (n) => 'I'.repeat(n), line = (id) => AGE_BONUSES.find((x) => x.id === id);
  const svg = (d) => `<svg class="badge" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const BADGE = { // a seal, a banner and a laurel cup
    Edict: svg('<path d="M12 2l2.4 2.1 3.2-.4 1 3 2.9 1.4-.7 3.1 1.7 2.7-2.4 2.1-.1 3.2-3.2.5-1.8 2.6-3-1.1-3 1.1-1.8-2.6-3.2-.5-.1-3.2L1.5 14l1.7-2.8-.7-3.1 2.9-1.4 1-3 3.2.4z"/><path fill="#fff" d="M8 8h8v1.8H8zm0 3.2h8V13H8zm0 3.2h5v1.8H8z"/>'),
    Challenge: svg('<path d="M4 2h2v20H4z"/><path d="M7 3h14l-4 5 4 5H7z"/>'),
    Achievement: svg('<path d="M7 3h10v2h4v3c0 2.6-1.8 4.6-4.4 5-.8 1.5-2 2.5-3.6 2.9V18h4v3H7v-3h4v-2.1c-1.6-.4-2.8-1.4-3.6-2.9C4.8 12.6 3 10.6 3 8V5h4zm-2 4v1c0 1.3.7 2.3 1.9 2.8L7 7zm14 0h-2l.1 3.8C18.3 10.3 19 9.3 19 8z"/>'),
  };
  // an Age Fate card: three parts of the same size, one for each Age. now: the Age whose part is lit; o.small: the card on the board; o.won: who won the lit part
  const ageCard = (id, now, o = {}) => `<div class="fate ${o.small ? 'small' : ''} ${now ? 'lit' : ''}">${o.small ? '' : '<h3>Age Fate</h3>'}${AGE_CARDS.find((x) => x.id === id).lines.map((l, i) => {
    if (o.small && i + 1 !== now) return ''; // the board shows only the part of the current Age
    const x = line(l), on = i + 1 === now;
    return `<div class="part t-${x.type} ${on ? 'now' : ''} ${on && o.won ? 'got' : ''}" ${on && o.won ? `style="${o.won.style}"` : ''}><em>${I(i + 1)}${BADGE[x.type]}</em><span class="seal">${BADGE[x.type]}</span><div><small>${x.type}</small><b>${x.name}</b><p>${on && o.won ? o.won.text : x.text}</p></div>${x.type === 'Edict' ? '' : `<strong title="Glory for it in Age ${I(i + 1)}">${V.laurel('+' + CFG.ageBonusReward[i + 1])}</strong>`}</div>`;
  }).join('')}</div>`;

  const head = (title, extra = '') => `<header class="bookhead"><h2>${title}</h2>${extra}<button class="btn main" data-act="shut" data-key="shut">Close</button></header>`;

  // ------------------------------------------------------------ card catalog
  const JOB = {
    knight: 'Attack and defend.', mage: 'Cast spells, and protect you with Ward.', engineer: 'Repair for quick benefits, or construct over several turns.', worker: 'Rally to add dice and Time to your other cards, and produce dice in every Prepare step.',
    machine: 'Knight and Engineer in one card.', beast: 'Knight and Mage in one card.', alchemist: 'Mage and Engineer in one card.', warlord: 'All three forces united.',
  };
  const shown = (c) => CARDS.filter((x) => x.faction === c.tab && (!c.age || x.age === c.age)).sort((a, b) => (a.no < b.no ? -1 : 1));
  const trackName = (t) => t.kind.map((k) => (k === 'tool' ? 'Repair' : k[0].toUpperCase() + k.slice(1))).join(' and ');

  function detail(c) {
    const x = byId[c.pick], list = shown(c), i = list.indexOf(x), inc = x.income;
    const bonus = V.sayAll(x.bonus).map((t) => `<li>${t[0].toUpperCase() + t.slice(1)}</li>`).join('');
    const part = (icon, name, body) => `<section>${ic(icon)}<div><h3>${name}</h3>${body}</div></section>`;
    return `<div class="catone"><div class="catbig">${V.card(x.id)}<div class="acts"><button class="btn" data-act="catStep" data-n="-1" data-key="cprev" ${i ? '' : 'disabled'}>Previous</button><button class="btn" data-act="catStep" data-n="1" data-key="cnext" ${i < list.length - 1 ? '' : 'disabled'}>Next</button></div></div>
      <div class="catwords"><button class="btn" data-act="catBack" data-key="cback">Back to all ${FACTIONS[c.tab].name}</button>
      <h2>${esc(x.name)} <small class="cno" style="--f:${FACTIONS[x.faction].color}">${x.no}</small></h2><p class="sub">${FACTIONS[x.faction].one}, Age ${I(x.age)}, worth ${x.glory} Glory. Card ${i + 1} of ${list.length}.</p>${x.placeholder ? '<p class="note">Placeholder: this card is waiting for its final design.</p>' : ''}
      ${part('antenna', 'Recruit', `<p>${V.explain(x.id, 'recruit')}</p>`)}${x.reserve ? part('lock', 'Reserve', `<p>${V.explain(x.id, 'reserve')}</p>`) : ''}${part('anchor', 'Summon', `<p>${V.explain(x.id, 'summon')}</p>`)}
      ${bonus ? part('summon', 'Bonus when summoned', `<ul>${bonus}</ul>`) : ''}
      ${x.tracks.map((t, n) => (t ? part(t.kind[0], trackName(t), `<div>${V.explain(x.id, 'track' + n)}</div>`) : '')).join('')}
      ${inc ? part('income', 'Produce', `<p>In each of your Prepare steps: ${V.say({ t: 'gain', dice: inc.dice })}.</p>`) : ''}</div></div>`;
  }

  function catalog(c) {
    const tabs = [...Object.keys(FACTIONS), 'ages'].map((f) => {
      const a = f === 'ages', n = a ? AGE_CARDS.length : CARDS.filter((x) => x.faction === f).length;
      return `<button role="tab" aria-selected="${c.tab === f}" data-act="catTab" data-tab="${f}" data-key="ct${f}" style="--f:${a ? '#a3671f' : FACTIONS[f].color}">${a ? BADGE.Edict : ic(f)}<span>${a ? 'Age Fates' : FACTIONS[f].name}</span><small>${n}</small></button>`;
    }).join('');
    let body;
    if (c.tab === 'ages') body = `<p class="sub">Each card has an Edict, a Challenge and an Achievement. The board shows only the part of the current Age. These texts are placeholders until the final design.</p><div class="catages">${AGE_CARDS.map((x) => ageCard(x.id, 0, true)).join('')}</div>`;
    else if (c.pick) body = detail(c);
    else {
      const ages = [...new Set(CARDS.filter((x) => x.faction === c.tab).map((x) => x.age))].sort();
      body = `<div class="catbar"><p class="sub"><b>${FACTIONS[c.tab].name}.</b> ${JOB[c.tab]} Click a card to read it in words.</p>${ages.length > 1 ? `<div class="agepick" role="group" aria-label="Age">${[0, ...ages].map((a) => `<button class="btn" data-act="catAge" data-n="${a}" data-key="ca${a}" aria-pressed="${c.age === a}">${a ? 'Age ' + I(a) : 'All Ages'}</button>`).join('')}</div>` : ''}</div>
        <div class="catgrid">${shown(c).map((x) => `<button class="catcard" data-act="catPick" data-pick="${x.id}" data-key="cp${x.id}" aria-label="${x.no}, ${esc(x.name)}, Age ${I(x.age)}">${V.card(x.id)}</button>`).join('')}</div>`;
    }
    return `${head('Card catalog', `<span class="sub">${CARDS.length} cards and ${AGE_CARDS.length} Age Fates</span>`)}<nav class="cattabs" role="tablist">${tabs}</nav><div class="bookbody" data-at="${c.tab}${c.age}${c.pick || ''}">${body}</div>`;
  }

  // ------------------------------------------------------------ pictures for How to Play
  const named = (n) => CARDS.find((c) => c.name.startsWith(n)).id, die = (c, v) => V.die({ c, v });
  const REL = { '<': (a, b) => a < b, '>': (a, b) => a > b, '=': (a, b) => a === b, '!=': (a, b) => a !== b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b };
  function fill(id, t, n) { // n dice that follow the signs and sums of an action
    const tr = byId[id].tracks[t], c = byId[id].abilityDice[0], out = [];
    const go = (i) => {
      if (i === n) return tr.groups.every((g) => g.to >= n || out.slice(g.from, g.to + 1).reduce((a, b) => a + b, 0) === g.sum);
      for (const v of [3, 2, 4, 1, 5, 6]) {
        if (i && tr.slots[i].rel && !REL[tr.slots[i].rel](out[i - 1], v)) continue;
        out[i] = v; if (go(i + 1)) return true;
      }
      out.length = i; return false;
    };
    go(0);
    return Array.from({ length: 6 }, (_, i) => (i < n && out[i] ? { id: 'g' + i, c, v: out[i] } : null));
  }
  const unit = (id, a, b) => ({ id, summon: [3, 5].map((v, i) => ({ id: 't' + i, c: FACTIONS[byId[id].faction].dice[0], v })), tracks: [fill(id, 0, a), byId[id].tracks[1] ? fill(id, 1, b) : []], attacks: 0 });
  const tile = (icon, title, text, cls = '') => `<div class="tile ${cls}">${icon}<div><b>${title}</b><p>${text}</p></div></div>`;
  const tip = (t) => `<p class="tipbox"><b>Tip</b> ${t}</p>`;
  const fac = (f) => `<span class="fac" style="--f:${FACTIONS[f].color}">${ic(f)}</span>`;
  const GO = named('Sir Godfrey'), AL = named('Sir Aldric'), MG = named('Aldwin');

  function fight([a, b], [c, d], result, text) { // two cards, each as Attack/Defense
    const x = unit(GO, a - 1, b - 1), y = unit(AL, c - 1, d - 1), n = (u, k) => `<span>${ic(k)}<b>${E.valueOf(u, k)}</b></span>`;
    return `<div class="fight"><div class="side3"><h4>Attacker ${a}/${b}</h4>${V.strip(GO, { unit: x })}</div><div class="vs two"><p>${n(x, 'attack')}<i>→</i>${n(y, 'defense')}</p><p>${n(x, 'defense')}<i>←</i>${n(y, 'attack')}</p></div><div class="side3"><h4>Defender ${c}/${d}</h4>${V.strip(AL, { unit: y })}</div><p><b>${result}</b> ${text}</p></div>`;
  }
  const first = (f, n) => CARDS.filter((c) => c.faction === f).slice(0, n).map((c) => c.id);
  const sumLine = (parts, total) => `<div class="sumline">${parts}<b class="eq">= ${total} Glory</b></div>`;

  const PAGES = [
    ['The goal', () => `<div class="hero3"><p>Who will command the Ages of Power?</p></div>
      <p class="lead">Lead your civilization through three Ages. Roll dice, recruit cards, summon them, and use them to build, cast spells and fight.</p>
      <h3>Two ways to win</h3><div class="tiles two">${tile(ic('laurel'), 'Most Glory', 'Have the most Glory after Age III.')}${tile(ic('fist'), 'Defeat your rival', 'Bring your rival to 0 Strength. They lose at once, whatever the Glory. With 3 or 4 players, the last one standing wins.')}</div>
      <h3>You start with</h3><div class="tiles three">${tile(ic('laurel'), `${CFG.startGlory} Glory`, 'It wins the game, and pays for some spaces.')}${tile(ic('fist'), `${CFG.startStrength} Strength`, 'Your life. It also pays for some spaces.')}${tile(`<span class="dice3">${die('R', 5)}${die('B', 3)}${die('Y', 4)}</span>`, 'Nine dice', 'Three red, three blue and three yellow.')}</div>
      <p>Two spaces of the Strength track show a die: ${CFG.strengthDice.join(' and ')}. The first time your Strength drops to such a space, or below it, you gain one die of any colour.</p>
      <h3>One game</h3><div class="ages3">${[1, 2, 3].map((a) => `<div><b>Age ${I(a)}</b><em>${CFG.ageNames[a]}</em><span>${[1, 2, 3, 4, 5, 6, 7, 8].map((r) => `<i class="${CFG.ageCardRounds.includes(r) ? 'deal' : ''}">${r}</i>`).join('')}</span><small>Then score the Age</small></div>`).join('')}</div>
      <p>Cardice is for 2 to ${CFG.maxPlayers} players. At the start of each round, cards are dealt to the market: <b>5</b> with 2 players, <b>4</b> with 3 and <b>3</b> with 4. Then the players take their turns, and one more card is dealt at the start of every turn after the first. So each round has ${CFG.cardsPerRound} cards. Cards left over go to the discard pile, where Mages, Beasts, Alchemists and Warlords can take them back (click the pile on the board to look at it), and the next round begins.</p><p><b>Player order:</b> it follows the Glory track. The player with the least Glory goes first, then the next one on the track. When a disc comes to a space with other discs, it goes on top of the stack. In a stack, the top disc comes first, then the one below it. An Age Fate is dealt in the golden rounds.</p>`],

    ['Your turn', () => {
      const S = [['Prepare', 'Your Workers produce dice. Then you roll your whole free pool into your active pool.', `The active pool holds ${CFG.maxDicePerColor} dice of each colour. Each die that does not fit goes back to the common pool.`],
        ['Recruit', 'Recruit one card: pay dice to take it from the market into your hand. You may also reserve one card: pay dice and Glory, and get the benefit printed under the lock at once.', 'You may also recruit any of your reserved cards, on this turn or later. The dice you pay go to the common pool.'],
        ['Summon', `Place dice on a card in your hand to bring it into play. Your table has ${CFG.spaces.front} spaces for fighters, ${CFG.spaces.worker} for Workers and ${CFG.spaces.engineer} for Engineers; when they are full, the new card replaces one of yours, which retires at once. `+'You get its bonus once.', 'Extra dice cost Strength, but the card stays in play longer.'],
        ['Actions', 'Place dice on the actions of your cards in play.', 'A yellow hand on a Spell attacks at once.'],
        ['Attack', 'Each of your warriors may attack once, one after another.', 'They can attack even without dice, with their printed 1. The defender strikes back.'],
        ['End Turn', 'Dice on white spaces return to your free pool. Then each of your cards gives one time die back.', 'A card with no time die left retires. It scores at the end of the Age.']];
      return `<p class="lead">Every turn follows the same six steps. The coloured path on the right of the screen shows where you are and what to click.</p>
      <ol class="turn6">${S.map(([a, b, c], i) => `<li class="st${i}"><b>${i}</b><div><h3>${a}</h3><p>${b}</p><small>${c}</small></div></li>`).join('')}</ol>
      ${tip('Cards you can use now have a coloured frame. You cannot go back to an earlier step, so finish each one before you go on. Steps with nothing to do are skipped.')}`;
    }],

    ['Read a card', () => {
      const P = [['.recruit', 'l', 'Recruit price', 'Dice to pay, any values. Each extra die earns the Glory printed on its space.'], ['.reserve', 'l', 'Reserve', 'Pay these dice and this Glory to keep the card for later. You get the benefit below at once.'],
        ['.summon .sv', 'r', 'Summoning number', 'The dice you place must make exactly this total.'], ['.summon .slot:nth-of-type(4)', 'r', 'Summoning dice', 'Colours first, then extra dice that cost Strength. They become the card’s time dice.'],
        ['.bonus', 'l', 'Bonus', 'You get it once, when you summon the card.'], ['.track:nth-child(1)', 'l', 'First action', 'Place dice here in the Actions step.'],
        ['.track:nth-child(2)', 'l', 'Second action', 'A black box with a 1 is printed value: the card has it even without dice.'], ['.foot', 'r', 'Age, type and Glory', 'You gain the Glory when you summon the card, and lose it if the card is defeated.']];
      return `<div class="anatomy"><figure class="pins" data-pins='${JSON.stringify(P.map((x) => [x[0], x[1]]))}'>${V.card(GO)}</figure><ol class="pinlist">${P.map((x, i) => `<li><b>${i + 1}</b><div><strong>${x[2]}</strong><p>${x[3]}</p></div></li>`).join('')}</ol></div>
      <h3>The eight types</h3><div class="tiles two">${Object.keys(FACTIONS).map((f) => tile(fac(f), FACTIONS[f].name, `${JOB[f]}${FACTIONS[f].age > 1 ? ` From Age ${I(FACTIONS[f].age)}.` : ''}`)).join('')}</div>`;
    }],

    ['Your dice', () => {
      const box = (cls, c, v) => `<span class="bspace ${cls}">${die(c, v)}</span>`;
      return `<p class="lead">Dice are your money, your weapons and your time. Where you place one decides when you get it back.</p>
      <div class="cycle"><div>${ic('reroll')}<b>Free pool</b><small>Dice wait here</small></div><i>roll</i><div>${die('B', 4)}<b>Active pool</b><small>Dice you can use</small></div><i>place</i><div>${ic('knight')}<b>Your cards</b><small>Dice at work</small></div><i>return</i><div>${ic('reroll')}<b>Free pool</b><small>Ready to roll again</small></div></div>
      <h3>The border tells you when a die returns</h3><div class="tiles two">
      ${tile(box('w', 'B', 5), 'White', 'Returns to your free pool at the end of your turn.')}
      ${tile(box('k', 'R', 5), 'Black', 'Spent. It stays on the card, and is lost when the card leaves play. Place all the dice you want there in one turn: you cannot add more later.')}
      ${tile(box('g', 'Y', 5), 'Grey', `Construction. It stays, and you can add more on later turns. When you refresh the row, its dice go to your free pool and you can build it again.`)}
      ${tile(box('t', 'R', 2), 'Black and white', 'Shared by both actions of a hybrid. Spent, like black.')}</div>
      <h3>Signs and sums</h3><div class="eg"><div class="side3">${V.strip(GO, { unit: unit(GO, 3, 2) })}</div><p>A sign compares each die with the one before it. On this Attack every die must be <b>higher</b> than the last. On this Defense every die must be <b>lower</b>. On other cards, a number between spaces is the <b>exact</b> total those dice must make: not less, and not more. Spaces with a dotted border are optional.</p></div>
      <h3>Time</h3><p>The dice you summon a card with are its time dice. The card gives one back at the end of each of your turns, and retires when none are left. Gain Time ${ic('hourglass')} adds one more.</p>
      ${tip('If you cannot pay the Glory or Strength printed on a space, you cannot place a die there. You can never pay your last Strength.')}`;
    }],

    ['Battle', () => `<p class="lead">Both cards strike at once: the attacker’s Attack against the defender’s Defense, and the defender’s Attack against the attacker’s Defense. Each value is the 1 printed on the card, plus 1 for each die on that line. The numbers on the dice do not matter.</p>
      <p>Each point destroys one Defense die. A card with 0 or less Defense left is defeated and becomes the other player’s trophy. Attack dice stay.</p>
      ${fight([3, 2], [2, 1], 'Both are defeated.', 'The defender: 1 − 3 = −2. The attacker: 2 − 2 = 0.')}
      ${fight([2, 1], [1, 3], 'Only the attacker is defeated.', 'The attacker: 1 − 1 = 0. The defender: 3 − 2 = 1, so it loses two dice and survives as 1/1.')}
      ${fight([3, 3], [2, 1], 'Only the defender is defeated.', 'The defender: 1 − 3 = −2. The attacker: 3 − 2 = 1, so it loses two dice and survives as 3/1.')}
      <h3>Nobody to defend?</h3><p>If your rival has no warriors, they lose 1 Strength for each point of attack.</p>
      <h3>Three or four players</h3><p>Each of your attacking cards chooses its own target among <b>all</b> rivals: any warrior, or the Strength of a rival who has no warriors. Spells choose in the same way among cards with Ward. Only the player who is attacked may answer with a quick action. A player with 0 Strength is out: their cards leave the table, and the others play on.</p>
      <h3>Spells attack too</h3><div class="eg"><div class="side3">${V.strip(MG, { unit: unit(MG, 2, 1) })}</div><p>Each <b>yellow hand</b> ${ic('ward', 'gold')} you complete on a Spell attacks right after the other benefits. Choose a rival Mage, Beast or Alchemist: it loses one <b>Ward</b> die, and with no Ward dice it is defeated. If your rival has no such card, they lose <b>${CFG.spellStrength} Strength</b>. Two yellow hands hit the same target twice. Nothing strikes back at a spell.</p></div>
      <p>${ic('bolt')} <b>Lightning</b> is a quick action. Play it once per round, on your turn or on a rival’s. A yellow hand in it attacks then too.</p>
      ${tip(`Workers and Engineers are never attacked. Keep a warrior and a Mage in play to protect your Strength. Strength stops at ${CFG.maxStrength}: each point gained above it becomes ${CFG.gloryPerExtraStrength} Glory.`)}`],

    ['Free actions', () => {
      const t = CFG.trade, any = (n) => V.mini('*', n), L = ic('laurel'), F = ic('fist');
      const row = (a, x, b, y, text) => `<div class="swap"><span>${a}${x}</span><i>→</i><span>${b}${y}</span><p>${text}</p></div>`;
      return `<p class="lead">Three free actions are printed on your player board. Use them ${CFG.tradesPerTurn ? 'once per turn each' : 'as often as you like'}, in any step of your turn.</p>
      <div class="swaps">${row(t.strength, L, 1, F, 'Glory for Strength')}${row(t.die, F, '', any(1), 'Strength for a die of any colour, into your free pool')}${row('', '<span class="cardpic">III</span>', '', any(3 * t.card), 'Discard a card from your hand for dice in the colours of its recruit cost, into your free pool: 1 die for an Age I card, 2 for Age II, 3 for Age III')}</div>
      ${tip('Buy dice, or discard a card, in the Prepare step, before you roll. A die gained later waits in your free pool until your next turn.')}`;
    }],

    ['Age Fates', () => `<p class="lead">In every Age, one card is dealt at the start of round ${CFG.ageCardRounds[0]} and one at the start of round ${CFG.ageCardRounds[1]}. They count for all players.</p>
      <div class="eg"><div>${ageCard(AGE_CARDS[2].id, 2)}</div><div><p>Each card has three parts, one for each Age. Only the part of the current Age counts, and the board shows only that part. In this example it is Age II.</p>
      ${[['Edict', 'A rule or bonus for all players until the Age ends.'], ['Challenge', 'The first player to do it gets the Glory.'], ['Achievement', 'Scored when the Age ends. Players who are equal all score.']].map(([k, t]) => tile(BADGE[k], k, t, 't-' + k)).join('')}</div></div>
      <p>A Challenge or an Achievement gives <b>${CFG.ageBonusReward.slice(1).map((n, i) => `${n} Glory in Age ${I(i + 1)}`).join(', ')}</b>.</p>${tip('Hover over an Age Fate on the board to see all three parts.')}`],

    ['Scoring', () => {
      const T = [first('knight', 1)[0], ...CARDS.filter((c) => c.faction === 'knight' && c.age === 2).slice(0, 2).map((c) => c.id), first('beast', 1)[0]], bg = T.map((id) => T.filter((x) => byId[x].faction === byId[id].faction && byId[x].age === byId[id].age).length * byId[id].age);
      const li = (n, name, body) => `<li class="st${n}"><b>${n}</b><div><h3>${name}</h3>${body}</div></li>`, L = CFG.legacy, W = CFG.veteran, ages = [1, 2, 3];
      const kinds = [['common', 'Knight, Mage, Engineer, Worker', 1], ['hybrid', 'Machine, Beast, Alchemist', 2], ['warlord', 'Warlord', 3]];
      return `<p class="lead">You score during the whole game, and at the end of each Age.</p>
      <h3>During the game</h3><div class="tiles two">${tile(ic('laurel'), 'You summon a card', 'You gain its Glory at once.')}${tile(ic('fist'), 'Your card is defeated', 'You lose its Glory again. A card that retires keeps it.')}</div>
      <h3>At the end of each Age, in this order</h3><ol class="turn6">${li(1, 'Achievements', '<p>The Achievement lines on the board.</p>')}
      ${li(2, 'Legacy Glory', `<p>For each of your cards that retired in this Age.</p>`)}
      ${li(3, 'Veteran Glory', '<p>For each of your cards still in play.</p>')}</ol>
      <table><thead><tr><th>Card</th><th>Legacy</th>${ages.map((x) => `<th>Veteran, Age ${I(x)}</th>`).join('')}</tr></thead><tbody>${kinds.map(([k, t, from]) => `<tr><td>${t}</td><td>${L[k]}</td>${ages.map((x) => `<td>${x < from ? '–' : x + W[k]}</td>`).join('')}</tr>`).join('')}</tbody></table>
      <h3>After Age III, add two more</h3><ol class="turn6">${li(4, 'Strength', `<p>${CFG.gloryPerStrength} Glory for each Strength you have left.</p>`)}
      ${li(5, 'Battle Glory', `<p>Each trophy gives: your trophies of the same type <b>and the same Age</b> × that Age. Here one Knight from Age I, two Knights from Age II and one Beast from Age II give ${bg.join(' + ')}.</p>${sumLine(T.map(V.lower).join('<i>+</i>'), bg.reduce((x, y) => x + y, 0))}`)}</ol>
      ${tip('The number beside your Glory shows what you would get if the Age ended now.')}`;
    }],

    ['Symbols', () => {
      const m = V.mini, L = (rows) => `<div class="legend">${rows.map(([i, t]) => `<div><span class="sy">${/^[a-z]+$/.test(i) ? ic(i) : i}</span><span>${t}</span></div>`).join('')}</div>`;
      return `<h3>Actions</h3>${L([['attack', 'Attack'], ['defense', 'Defense'], ['spell', 'Spell'], ['ward', 'Ward'], ['tool', 'Repair'], ['construct', 'Construct'], ['rally', 'Rally'], ['income', 'Produce: dice in your Prepare step']])}
      <h3>On the cards and boards</h3>${L([['antenna', 'Die needed to recruit'], ['lock', 'Reserve the card'], ['anchor', 'Summoning price'], ['summon', 'Bonus when summoned'], ['laurel', 'Glory'], ['fist', 'Strength'], ['bolt', 'Quick action, once per round'], ['skull', 'Trophies']])}
      <h3>Benefits</h3>${L([['hourglass', 'Gain Time: add a time die to one of your cards'], [m('B', '?'), 'Set a die to any value'], [m('R', ic('reroll')), 'Reroll one die'], [m('R', ic('reroll'), 99), 'Reroll every die of that colour (grey: one colour you choose)'], [m('*', '3'), 'Gain three dice of any colour, to your free pool'], [V.cards(2), 'Choose two cards from the discard pile and take them into your hand, free. The pile holds the market cards nobody took; if it has fewer, you take what is there'],
        [ic('ward', 'silver'), 'White hand, sword, shield or gears: add one die from the common pool to that line of your card, with a value that fits'], [ic('ward', 'gold'), `Yellow hand: a rival card loses a Ward die, or is defeated if it has none. If your rival has no card with Ward, they lose ${CFG.spellStrength} Strength`], [ic('attack', 'gold') + ic('defense', 'gold'), 'Yellow sword or shield: remove one such die from a rival card'], [ic('construct') + ic('refresh'), 'Refresh: empty one of your Construct rows, to build it again. Dice on its grey spaces go to your free pool']])}
      ${tip('Open the card catalog to read any card in words.')}`;
    }],
  ];

  function how(n) {
    return `${head('Rulebook', '<button class="btn" data-act="rules" data-key="hub">All ways to learn</button>')}<div class="book"><nav class="chapters" aria-label="Chapters">${PAGES.map(([t], i) => `<button data-act="how" data-n="${i}" data-key="h${i}" ${i === n ? 'aria-current="page"' : ''}><b>${i + 1}</b>${t}</button>`).join('')}</nav>
      <div class="bookbody" data-at="h${n}"><article class="chapter"><h2>${PAGES[n][0]}</h2>${PAGES[n][1]()}</article>
      <div class="acts turnpage">${n ? `<button class="btn" data-act="how" data-n="${n - 1}" data-key="hprev">Back: ${PAGES[n - 1][0]}</button>` : ''}${n < PAGES.length - 1 ? `<button class="btn main" data-act="how" data-n="${n + 1}" data-key="hnext">Next: ${PAGES[n + 1][0]}</button>` : '<button class="btn main" data-act="cards" data-key="hcards">Open the card catalog</button>'}</div></div></div>`;
  }

  // ------------------------------------------------------------ How to play: the lessons, and everything to look up
  function hub(p, online) {
    const T = root.Tutorial, L = T.LESSONS, look = (act, n, icon, title, text) => `<button class="lookup" data-act="${act}" ${n === null ? '' : `data-n="${n}"`} data-key="lk${title}">${icon}<span><b>${title}</b><small>${text}</small></span></button>`;
    const at = L[p.next], all = p.count === p.total;
    return `${head('How to play')}<div class="bookbody hub" data-at="hub">
      <section class="hero2" style="background-image:linear-gradient(90deg,#2d170af2 0 40%,#2d170a99 62%,#2d170a00),url(assets/intro.webp)"><div><small>${all ? 'You know the whole game' : p.count ? 'Go on where you stopped' : 'The best way to begin'}</small><h2>${all ? 'All lessons complete' : p.count ? at.title : 'Learn by playing'}</h2>
        <p>${all ? 'Play a lesson again whenever you like.' : p.count ? at.about : 'You play on the real table and make every move yourself, one small step at a time.'}</p>
        <div class="acts"><button class="btn main" data-act="lesson" data-n="${p.next}" data-key="start" ${online ? 'disabled' : ''}>${all ? 'Start again' : p.count ? `Start lesson ${p.next + 1}` : 'Start the first lesson'}</button><span class="prog"><span class="bar"><i style="width:${Math.round(p.count / p.total * 100)}%"></i></span>${p.count} of ${p.total} complete</span></div>${online ? '<p class="why">Lessons are closed while you play online. The rulebook below is open.</p>' : ''}</div></section>
      ${T.PARTS.map((name, k) => `<h3>${name}</h3><div class="lessons">${L.map((l, i) => (l.part !== k ? '' : `<button class="ltile ${p.done.includes(l.id) ? 'ok' : ''}" data-act="lesson" data-n="${i}" data-key="le${i}" ${online ? 'disabled' : ''}><span class="pic" style="${V.pic(l.art)}"></span><em>${p.done.includes(l.id) ? '✓' : i + 1}</em><span><b>${l.title}</b><small>${l.about}</small></span>${p.done.includes(l.id) ? '<span class="sr">complete</span>' : ''}</button>`)).join('')}</div>`).join('')}
      <h3>Look it up</h3><div class="lookups">${look('how', 0, ic('antenna'), 'Rulebook', `All rules in ${PAGES.length} short chapters`)}${look('how', PAGES.length - 1, ic('hourglass'), 'Symbols', 'Every symbol on the cards and boards')}${look('how', PAGES.findIndex((x) => x[0] === 'Scoring'), ic('laurel'), 'Scoring', 'Where Glory comes from, and how to win')}${look('cards', null, ic('warlord'), 'Card catalog', `All ${CARDS.length} cards, explained in words`)}</div></div>`;
  }

  function pins(box) { // numbers on the parts of a card, placed in percent so they follow its size
    box.querySelectorAll('[data-pins]').forEach((fig) => {
      const r = fig.getBoundingClientRect();
      JSON.parse(fig.dataset.pins).forEach(([sel, side], i) => {
        const part = fig.querySelector(sel);
        if (!part) return;
        const e = part.getBoundingClientRect(), b = document.createElement('b');
        b.className = 'pin ' + side; b.textContent = i + 1;
        b.style.left = ((side === 'l' ? e.left : e.right) - r.left) / r.width * 100 + '%';
        b.style.top = ((e.top + e.bottom) / 2 - r.top) / r.height * 100 + '%';
        fig.append(b);
      });
    });
  }

  root.Guide = { BADGE, ageCard, catalog, shown, how, hub, pins, pages: PAGES.length };
})(window);
