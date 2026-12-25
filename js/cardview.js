/* Draws cards, dice and icons, and puts card symbols into words. No rules here. */
(function (root) {
  const { FACTIONS, byId } = root.DATA;
  const E = root.Engine;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ic = (n, cls = '') => `<i class="ic ic-${n} ${cls}" aria-hidden="true"></i>`;
  const signed = (n) => (n > 0 ? '+' + n : '−' + Math.abs(n));
  const laurel = (t) => `<span class="num">${ic('laurel')}<b>${t}</b></span>`;
  const fist = (t) => `<span class="num fist">${ic('fist')}<b>${t}</b></span>`;
  const mini = (c, inner = '', n = 1) => { // n: 2 or 3 single dice, 99 = a whole colour, drawn overlapping as on the sheets
    const one = (cls) => `<span class="mini d-${c === '*' ? 'any' : c}${cls}">${/^[^<]+$/.test(String(inner)) ? `<b>${inner}</b>` : inner}</span>`;
    return n > 18 ? one(' stack') : n > 1 ? `<span class="minis">${one('').repeat(n)}</span>` : one('');
  };
  const cards = (n) => `<span class="cards"><b>${n}</b></span>`; // take n cards
  const REL = { '<': '&lt;', '>': '&gt;', '=': '=', '!=': '≠', '<=': '≤', '>=': '≥' };

  const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
  const pips = (v) => PIPS[v].map((p) => `<u class="p${p}"></u>`).join('');
  function die(d, o = {}) {
    const cls = `die d-${d.c} ${o.cls || ''}`;
    const label = `${E.COLOR_NAME[d.c]} ${d.v}${o.picked ? ', selected' : ''}`;
    return o.act
      ? `<button class="${cls}" data-d="${d.id}" data-act="die" data-die="${d.id}" data-key="die${d.id}" aria-pressed="${!!o.picked}" aria-label="${label}">${pips(d.v)}</button>`
      : `<span class="${cls}" ${d.id === undefined ? '' : `data-d="${d.id}"`} role="img" aria-label="${label}">${pips(d.v)}</span>`;
  }

  // dice given as 'RR*' -> grouped mini dice with counts
  function diceGroup(spec, all) { // all: a lone die shows its 1 too
    const n = {}; [...spec].forEach((c) => { n[c] = (n[c] || 0) + 1; });
    return Object.entries(n).map(([c, k]) => mini(c, all || k > 1 || spec === '*' ? k : '')).join(''); // a lone die of any colour shows its 1, or it vanishes on a grey space
  }

  function fxIcon(f) {
    switch (f.t) {
      case 'add': return ic(f.c, 'silver');
      case 'break': return ic(f.c, 'gold');
      case 'time': return (f.n > 1 ? `<b class="many">${f.n}</b>` : '') + ic('hourglass', 'pale');
      case 'set': return mini(f.c, '?');
      case 'reroll': return mini(f.c, ic('reroll'), f.n);
      case 'gain': return diceGroup(f.dice);
      case 'refresh': return ic('construct', 'pale') + ic('refresh', 'corner');
      case 'max': return mini(f.c, '<small>max9</small>');
    }
    return '';
  }

  const tint = (colors) => `s-${colors.length === 3 ? 'any' : colors}`;

  function trackHTML(card, t, o) {
    const track = card.tracks[t], tone = tint(card.abilityDice);
    const dice = o.unit ? o.unit.tracks[t].slice() : Array(6).fill(null), start = o.unit ? E.firstFree(dice) : 0;
    const fresh = o.zone === 'track' + t ? o.assigned || [] : [];
    fresh.forEach((d, i) => { dice[start + i] = d; });
    const slots = track.slots.map((s, i) => {
      const fx = s.fx.map(fxIcon).join('') + (track.thunder && track.thunder.from === i ? ic('bolt', 'spark') : '');
      const pen = (s.s ? fist('−' + s.s) : '') + (s.g ? laurel('−' + s.g) : '');
      const as = s.as ? `<i class="as">${ic(s.as[0])}</i>` : ''; // this space protects in one way only
      return `<span class="slot ${tone} ${s.opt ? 'opt' : ''} b-${s.b} ${fresh.includes(dice[i]) ? 'fresh' : ''}">${dice[i] ? die(dice[i]) : as + fx + pen}</span>`;
    }).join('');
    const rels = track.slots.map((s, i) => (s.rel ? `<em class="rel" style="left:${i * 6.2 - 0.3}em"><b>${REL[s.rel]}</b></em>` : '')).join('');
    const mins = track.groups.map((g) => `<em class="min ${track.slots[g.from].opt ? 'opt' : ''}" style="left:${((g.from + g.to) / 2) * 6.2 + 2.95}em"><b>${g.sum}</b></em>`).join('');
    const links = track.groups.flatMap((g) => Array.from({ length: g.to - g.from }, (_, k) => g.from + k + 1) // empty circles tie linked spaces together, where no sign or total stands
      .filter((i) => !track.slots[i].rel && 2 * i !== g.from + g.to + 1).map((i) => `<em class="link ${track.slots[g.from].opt ? 'opt' : ''}" style="left:${i * 6.2 - 0.3}em"></em>`)).join('');
    return `<div class="track k-${track.kind.join('-')} ${o.zone === 'track' + t ? 'on' : ''}" ${o.live ? `data-act="zone" data-zone="track${t}"` : ''}>
      ${kindHTML(track, o.unit)}<span class="slots">${slots}${links}${rels}${mins}</span></div>`;
  }

  // black box: the value printed on the card; in play it shows the total with dice
  function kindHTML(track, unit) {
    const k = track.kind.find((x) => ['attack', 'defense', 'ward'].includes(x)), icons = track.kind.map((x) => ic(x)).join('');
    return k ? `<span class="kind n${track.kind.length}"><span class="has">${icons}<b>${unit ? E.valueOf(unit, k) : E.CFG.printedValue}</b></span></span>` : `<span class="kind">${icons}</span>`;
  }

  const incomeHTML = (card) => {
    const i = card.income;
    return `<div class="track k-income"><span class="kind">${ic('income')}</span><span class="inc">${diceGroup(i.dice)}</span></div>`;
  };

  const fxWord = (f) => {
    switch (f.t) {
      case 'glory': return laurel('+' + f.n);
      case 'strength': return fist('+' + f.n);
      case 'add': return ic(f.c);
      case 'time': return (f.n > 1 ? `<b class="tall">${f.n}</b>` : '') + ic('hourglass');
      case 'gain': return diceGroup(f.dice, true);
      case 'draw': return cards(f.n);
      case 'reroll': return mini(f.c, ic('reroll'), f.n);
      case 'set': return mini(f.c, '?');
    }
    return '';
  };

  function nameHTML(n) { // first name bright, epithet softer, as on the printed cards
    const m = n.match(/^((?:Sir|Dame|Lord|Dreadlord)?\s?\S+)(.*)$/);
    return `${esc(m[1])}<i>${esc(m[2])}</i>`;
  }

  // how a card is dressed: the frame of its Age
  root.DATA.CARDS.forEach((c) => { c.look = `a${c.age}`; });

  // the figure stands before the landscape of its type, in the light of its Age: morning, midday or sunset
  const figure = (c) => `<img src="assets/art/${c.art}.webp" alt="" draggable="false" decoding="sync">`;
  const scene = (c) => `assets/scenes/${c.faction}-${c.age}.webp`;
  const behind = (c) => `style="background-image:url(${scene(c)})"`;
  const pic = (art) => { const c = root.DATA.CARDS.find((x) => x.art === art); return `background-image:url(assets/art/${art}.webp)${c ? `,url(${scene(c)})` : ''}`; }; // for round and small pictures

  /* o: zone, assigned (dice in order), unit (its dice in play), kept (dice on the reserve spaces of a reserved card), live (zones clickable) */
  function card(id, o = {}) {
    const c = byId[id], f = FACTIONS[c.faction];
    const put = (z, i) => (z === 'summon' && o.unit ? (o.unit.summon[i] ? die(o.unit.summon[i]) : null) : z === 'reserve' && o.kept ? (o.kept[i] ? die(o.kept[i]) : null) : o.zone === z && o.assigned && o.assigned[i] ? die(o.assigned[i]) : null);
    const zone = (z) => (o.live ? `data-act="zone" data-zone="${z}"` : '');
    const on = (z) => (o.zone === z ? 'on' : '');
    const nr = c.recruit.length, ns = c.summon.length;
    const recruit = c.recruit.map((x, i) => `<span class="slot ${tint(x)}">${put('recruit', i) || ic('antenna')}</span>`).join('')
      + c.recruitGlory.map((g, i) => `<span class="slot s-any opt">${put('recruit', nr + i) || laurel('+' + g)}</span>`).join('');
    const reserve = c.reserve ? `<div class="reserve ${on('reserve')}" ${zone('reserve')}>
      ${Array.from({ length: c.reserve.dice }, (_, i) => `<span class="slot s-any">${put('reserve', i) || ic('lock')}</span>`).join('')}
      ${laurel('−' + c.reserve.glory)}${c.reserveFx.map(fxWord).join('')}</div>` : '';
    const summon = c.summon.map((x, i) => `<span class="slot ${tint(x)}">${put('summon', i) || (i === 0 ? ic('anchor') : '')}</span>`).join('')
      + c.summonPenalty.map((s, i) => `<span class="slot s-any opt">${put('summon', ns + i) || (s.fx ? ic('construct') : fist('−' + s.s))}</span>`).join('');
    const bonus = `<span>${c.bonus.map(fxWord).join('')}</span>`;
    const art = c.art ? figure(c) : `<span class="noart">${ic('warlord')}${c.placeholder ? '<small>placeholder</small>' : ''}</span>`;
    return `<div class="card f-${c.faction} ${c.look}" style="--f:${f.color}"><div class="in">
      <div class="art" ${behind(c)}>${art}</div><span class="notch">${ic(c.faction)}</span>
      <div class="recruit ${on('recruit')}" ${zone('recruit')}><span class="no">${c.no}</span>${recruit}</div>${reserve}
      <div class="summon ${on('summon')}" ${zone('summon')}><span class="sv"><b>${c.summonValue}</b></span>${summon}${ic('hourglass', 'orange')}</div>
      <div class="name ${c.name.length > 27 ? 'xl' : c.name.length > 21 ? 'l' : ''}"><span>${nameHTML(c.name)}</span></div>
      <div class="bonus">${ic('summon')}<div>${bonus}</div></div>
      <div class="tracks">${trackHTML(c, 0, o)}${c.tracks[1] ? trackHTML(c, 1, o) : incomeHTML(c)}</div>
      <div class="foot"><span class="age"><b>${'I'.repeat(c.age)}</b></span>${ic(c.faction)}${laurel(c.glory)}</div>
    </div></div>`;
  }

  // a card in play: name, exhaustion column (laid flat) and its two actions
  function strip(id, o = {}) {
    const c = byId[id], u = o.unit;
    const col = u ? `<div class="col">${ic('hourglass', 'orange')}${u.summon.map((d) => die(d)).join('') || '<b>retires next</b>'}<span class="gl">${laurel(c.glory)}</span></div>` : '';
    return `<div class="card strip f-${c.faction}" style="--f:${FACTIONS[c.faction].color}"><div class="in">
      <div class="name">${ic(c.faction)}<span>${nameHTML(c.name)}</span><span class="no">${c.no}</span></div>${col}
      <div class="tracks">${trackHTML(c, 0, o)}${c.tracks[1] ? trackHTML(c, 1, o) : incomeHTML(c)}</div></div></div>`;
  }
  // retired cards and trophies show only their lower edge
  const lower = (id) => { const c = byId[id]; return `<span class="lower" data-card="${id}" style="--f:${FACTIONS[c.faction].color}" role="img" aria-label="${esc(c.name)}, ${c.glory} Glory"><em>${'I'.repeat(c.age)}</em>${ic(c.faction)}<b>${c.glory}</b></span>`; };

  // ------------------------------------------------------------ words
  const cn = { attack: 'Attack', defense: 'Defense', ward: 'Ward', construct: 'Construct' };
  const colorWord = (c) => (c === '*' ? '' : E.COLOR_NAME[c] + ' ');
  const diceWord = (spec) => {
    const n = {}; [...spec].forEach((c) => { n[c] = (n[c] || 0) + 1; });
    return Object.entries(n).map(([c, k]) => `${k} ${c === '*' ? 'any-colour' : E.COLOR_NAME[c]}`).join(' + ') + (spec.length > 1 ? ' dice' : ' die');
  };
  function say(f) {
    switch (f.t) {
      case 'glory': return `${signed(f.n)} Glory`;
      case 'strength': return `${signed(f.n)} Strength`;
      case 'add': return `add 1 ${cn[f.c]} die to one of your cards`;
      case 'break': return f.c === 'ward' ? `attack: 1 Ward die or ${E.CFG.spellStrength} Strength` : `remove 1 ${cn[f.c]} die from a rival card`;
      case 'time': return `gain ${f.n} Time (${f.n > 1 ? 'dice' : 'a die'} on your cards’ summon spaces)`;
      case 'draw': return `choose ${f.n} ${f.n > 1 ? 'cards' : 'card'} from the discard pile and take ${f.n > 1 ? 'them' : 'it'} into your hand`;
      case 'set': return `set a ${colorWord(f.c)}die to any value`;
      case 'reroll': return f.n > 18 ? (f.c === '*' ? 'reroll all dice of one colour' : `reroll all ${colorWord(f.c)}dice`) : `reroll up to ${f.n} ${colorWord(f.c)}${f.n > 1 ? 'dice' : 'die'}`;
      case 'gain': return `gain ${diceWord(f.dice)}`;
      case 'refresh': return 'refresh: empty one of your Construct rows; its building dice go to your free pool';
      case 'max': return `your active pool may hold ${E.CFG.raisedMaxDice} ${E.COLOR_NAME[f.c]} dice`;
    }
    return '';
  }
  const sayAll = (fx) => fx.map(say);
  const RELW = { '<': 'higher than', '>': 'lower than', '=': 'equal to', '!=': 'different from', '<=': 'equal to or higher than', '>=': 'equal to or lower than' };

  function explain(id, zone) {
    const c = byId[id], dice = zone.startsWith('track') ? c.abilityDice : FACTIONS[c.faction].dice, any = dice.length === 3;
    const cols = any ? 'any colour' : [...dice].map((x) => E.COLOR_NAME[x]).join(' or ');
    if (zone === 'attack') return 'Its strength is the 1 printed on the card plus the dice on its Attack. Choose a rival warrior (with several rivals, each card may attack a different one). Both cards strike at once: your Attack against its Defense, and its Attack against yours. Each point destroys one Defense die. A card whose Defense (1 printed plus its dice) is not higher than the blow is defeated and becomes the other player’s trophy. A rival with no warriors loses that much Strength instead, and with 0 Strength they lose the game. Your Attack dice stay.';
    if (zone === 'recruit') return `${c.faction === 'warlord' ? 'Pay one red, one blue, one yellow and two more dice of any colour.' : `Pay ${c.recruit.length} ${cols} ${c.recruit.length > 1 ? 'dice' : 'die'}; any values.`}${c.recruitGlory.length ? ` Extra dice of any colour earn ${c.recruitGlory.map((g) => '+' + g).join(' / ')} Glory.` : ''} All of these dice go to the common pool.`;
    if (zone === 'reserve') return `Costs ${c.reserve.dice} ${c.reserve.dice > 1 ? 'dice' : 'die'} of any colour and ${c.reserve.glory} Glory.${c.reserveFx.length ? ` You get at once: ${sayAll(c.reserveFx).join(', ')}.` : ''} The card waits for you: only you can recruit it, in any of your Recruit steps, for its normal price.`;
    if (zone === 'summon') return `The dice must total exactly ${c.summonValue}. ${c.faction === 'warlord' ? 'Two dice of each colour.' : `${c.summon.length} ${cols} dice first; extra dice of any colour cost Strength.`} These become its time dice: it spends one at the end of each of your turns, so more dice keep it in play longer. Each one spent returns to your free pool.`;
    const track = c.tracks[+zone.slice(-1)], bs = track.slots.map((s) => s.b);
    const steps = track.slots.map((s, i) => {
      const r = s.fx.map(say), pen = [s.g ? `−${s.g} Glory` : '', s.s ? `−${s.s} Strength` : ''].filter(Boolean);
      const where = s.b === 't' ? ' (stays, counts for both)' : s.b === 'g' && bs.includes('k') ? ' (construction only)' : '';
      return `<li>${s.rel ? `<span>${RELW[s.rel]} the last${r.length + pen.length ? ': ' : ''}</span>` : ''}${[...r, ...pen.map((x) => `<b class="pen">${x}</b>`)].join(', ') || (s.rel ? '' : '<span>place a die</span>')}${where}</li>`;
    }).join('');
    const sums = track.groups.map((g) => `spaces ${g.from + 1}–${g.to + 1} must total exactly ${g.sum}`).join('; ');
    const white = bs.every((b) => b === 'w'), black = bs.every((b) => b === 'k'), build = bs.includes('g');
    const stay = white ? 'These dice return to your free pool at the end of your turn.' : build ? (bs.includes('k') ? 'These dice stay. You can go on building on later turns, but fill neighbouring black spaces in one turn: you cannot add more to them later. The gears' : 'These dice stay; add more on later turns. The gears') + ' with an arrow let you empty a Construct row, so its benefits can be earned again.' : black ? 'These dice are spent: they stay on the card and go to the common pool when it leaves play. Place them all in one turn: you cannot add more later.' : 'Dice on black spaces are spent: they stay until the card leaves play, then go to the common pool. Fill neighbouring black spaces in one turn: you cannot add more later. Dice on white spaces return at the end of your turn. A black and white space belongs to both actions and its die is spent.';
    const k = track.kind, what = k.includes('attack') ? ' The card already has 1 Attack; each die here adds 1. You may leave spaces empty.' : k.includes('defense') || k.includes('ward') ? ` The card already has 1 ${k.filter((x) => x !== 'construct').map((x) => cn[x]).join(' and 1 ')}; each die here${bs.includes('g') ? ' on a black space' : ''} adds 1. You may leave spaces empty.` : '';
    const only = track.slots.some((s) => s.as) ? ' A space with a faint shield counts only as Defense, one with a faint hand only as Ward.' : '';
    const bolt = k.includes('spell') ? ` Each yellow hand you complete attacks. The rival card you choose loses one Ward die; with no Ward dice it is defeated. A rival with no card with Ward loses ${root.CONFIG.spellStrength} Strength. Nothing strikes back at a spell.` : '';
    return `Uses ${any ? 'dice of any colour' : cols + ' dice'}${sums ? `; ${sums}` : ''}. ${stay}${what}${only}${bolt}${track.thunder ? ' The lightning group is a quick action: once per round, play it on your turn or on a rival’s.' : ''}<ol class="steps">${steps}</ol>`;
  }

  root.View = { esc, ic, die, mini, cards, card, pic, strip, lower, say, sayAll, diceWord, explain, laurel, fist, signed, cn, pips };
})(window);
