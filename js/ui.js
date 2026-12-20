/* Interface. Asks Engine.check whether something is legal; never decides by itself. */
(function () {
  const E = window.Engine, Bot = window.Bot, V = window.View, CFG = window.CONFIG;
  const { byId, FACTIONS, AGE_BONUSES } = window.DATA;
  const { ic, esc, die } = V;
  const $ = (s) => document.querySelector(s);
  const SAVE = 'cardice-save-v6';

  let G = null;                 // game state
  let sel = null;               // { id, zone }
  let picked = [];              // dice ids, in the order clicked
  let aim = null;               // rival card chosen for an attack or a spell strike
  let cubes = 0;                // Attack cubes added to an attack
  let sheet = null;             // 'rules' | 'log' | 'new'
  let undo = null;              // snapshot before the last action that rolled nothing
  let lastDice = {};            // for the roll animation
  let timer = null, doing = '';

  const store = {
    save() { try { localStorage.setItem(SAVE, JSON.stringify(G)); } catch (e) { /* storage may be blocked */ } },
    load() { try { return JSON.parse(localStorage.getItem(SAVE)); } catch (e) { return null; } },
    clear() { try { localStorage.removeItem(SAVE); } catch (e) { /* same */ } },
  };

  // who has to decide now: usually the current player, but a rival may react
  const actor = () => G.players[G.pending.length ? G.pending[0].p : G.current];
  // whose board is at the bottom: the human, or whoever decides
  const bottom = () => { const b = G.players.findIndex((p) => p.bot); return b >= 0 ? G.players[1 - b] : actor(); };
  const myTurn = () => G.status === 'playing' && !actor().bot && !G.reports.length;
  const color = (p) => `--pc:var(--p${p.index})`;
  const clear = () => { picked = []; aim = null; cubes = 0; };

  // the only possible target in the Attack step, if there is just one
  function sole() {
    if (G.phase !== 4 || !sel || sel.zone === 'none') return null;
    const ts = E.targets(G, actor(), sel.zone === 'attack' ? 'attack' : 'spell');
    return ts.length > 1 ? null : ts.length ? ts[0].id : 'player';
  }

  function action() {
    if (!sel) return null;
    if (sel.zone === 'attack') return { type: 'attack', id: sel.id, target: aim, cubes };
    const t = sel.zone.startsWith('track');
    return { type: t ? 'activate' : sel.zone, id: sel.id, dice: picked, ...(t ? { track: +sel.zone.slice(-1), ...(aim ? { strike: aim } : {}) } : {}) };
  }
  function zonesFor(id) {
    const p = bottom(), u = E.unitOf(p, id);
    if (p.index !== G.current) return [];
    if (G.phase === 1 && !E.canTake(G)) return [];
    if (G.phase === 1) return G.market.includes(id) ? (byId[id].reserve ? ['recruit', 'reserve'] : ['recruit']) : p.reserved.includes(id) ? ['recruit'] : [];
    if (G.phase === 2) return p.hand.includes(id) ? ['summon'] : [];
    if (u && G.phase === 3) return byId[id].tracks.map((_, i) => 'track' + i);
    if (u && G.phase === 4) return [...(E.attackOf(u) ? ['attack'] : []), ...byId[id].tracks.map((t, i) => (t.kind.includes('spell') ? 'track' + i : null)).filter(Boolean)];
    return [];
  }
  const zoneName = (id, z) => ({ recruit: 'Recruit', reserve: 'Reserve', summon: 'Summon', attack: 'Attack' }[z] || (G.phase === 4 ? 'Cast spell' : '') || byId[id].tracks[+z.slice(-1)].kind.map(E.kindName).join(' + '));

  // ------------------------------------------------------------ doing things
  function act(a) {
    const before = JSON.stringify(G), who = G.current, mine = bottom().index, bot = actor().bot;
    const r = E.apply(G, a);
    if (!r.ok) { say(r.error); return false; }
    undo = !bot && JSON.parse(before).rng === G.rng && G.current === who && actor().index === mine && !['endTurn', 'attack'].includes(a.type) && !a.strike && !G.reports.length ? before : null;
    clear(); doing = '';
    if (sel && !zonesFor(sel.id).includes(sel.zone)) { const z = zonesFor(sel.id); sel = z.length && a.type !== 'endTurn' ? { id: sel.id, zone: z[0] } : null; }
    if (a.type === 'endTurn' || a.type === 'nextPhase') sel = null;
    if (G.status === 'playing' && bottom().index !== mine) { sel = null; say(`${actor().name}, your turn.`); }
    G.status === 'over' && !G.reports.length ? store.clear() : store.save();
    render();
    return true;
  }
  function say(t) { $('#live').textContent = t; }

  function runBot() {
    clearTimeout(timer);
    if (!G || G.status !== 'playing' || !actor().bot || G.reports.length || sheet) return;
    timer = setTimeout(() => {
      const n = G.log.length, a = Bot.next(G);
      act(a);
      const l = G.log.slice(n).filter((x) => x.p !== null).pop();
      if (l) { doing = `${G.players[l.p].name} ${l.text}`; const el = $('.doing'); if (el) el.textContent = doing; }
    }, G.pending.length ? 250 : 800);
  }

  // ------------------------------------------------------------ pieces
  const tokens = (p) => `<span class="toks">${['attack', 'defense', 'ward'].map((k) => `<span class="tok ${k}" title="${V.cn[k]} cubes">${ic(k)}${p.tokens[k]}<span class="sr"> ${V.cn[k]} cubes</span></span>`).join('')}</span>`;
  const gloryStat = (p) => { const n = E.promised(p); return `<span class="stat">${ic('laurel')}${p.glory} <small>Glory${n && G.status === 'playing' ? `, +${n} at the end` : ''}</small></span>`; };
  const strengthStat = (p) => `<span class="stat">${ic('fist')}${p.strength} <small>Strength</small></span>`;

  // cards a click would choose right now
  function aimable() {
    if (!myTurn()) return [];
    const q = G.pending[0], me = actor();
    if (q) return q.t === 'time' ? E.timeable(me).map((u) => u.id) : q.t === 'add' ? E.addable(me, q.c).map((u) => u.id) : q.t === 'refresh' ? E.refreshable(me).map((u) => u.id) : q.t === 'break' ? E.breakable(G, me, q.c).map((u) => u.id) : q.t === 'react' ? E.reactions(G, me).map((r) => r.unit.id) : [];
    if (sel && sel.zone === 'attack') return E.targets(G, me, 'attack').map((u) => u.id);
    if (G.phase === 4 && sel && sel.zone.startsWith('track') && byId[sel.id].tracks[+sel.zone.slice(-1)].kind.includes('spell')) return E.targets(G, me, 'spell').map((u) => u.id);
    return [];
  }

  let readyIds = []; // cards that can do something in this step
  function findReady() {
    const p = bottom();
    if (!myTurn() || G.pending.length) return [];
    return [[], [...p.reserved, ...G.market], p.hand, p.units.map((u) => u.id), p.units.map((u) => u.id), []][G.phase].filter((id) => Bot.ready(G, id));
  }

  function cardBtn(id, o = {}) {
    const c = byId[id], can = o.unit && aimable().includes(id), lit = readyIds.includes(id);
    return `<div class="pickcard ${sel && sel.id === id ? 'sel' : ''} ${can ? 'aim' : lit ? 'ready' : ''} ${aim === id ? 'aimed' : ''} ${o.cls || ''}" role="button" tabindex="0" data-act="card" data-id="${id}" data-key="c${id}" aria-label="${esc(c.name)}, ${FACTIONS[c.faction].one}${o.unit ? `, ${o.unit.summon.length} dice left` : `, summon value ${c.summonValue}`}">${o.unit ? V.strip(id, o) : V.card(id)}</div>`;
  }
  const isBack = (u) => E.BACK.includes(byId[u.id].faction);
  const unitCards = (us) => us.map((u) => cardBtn(u.id, { unit: u })).join('');
  const shortName = (id) => byId[id].name.replace(/ (the|of|Master|Keeper|Herald|Guardian) .*/, '');
  const chip = (id, note) => `<button class="chip" style="--f:${FACTIONS[byId[id].faction].color}" data-act="card" data-id="${id}" data-key="h${id}">${ic(byId[id].faction)}${esc(shortName(id))} (${note})</button>`;
  const retiredBy = (p, a) => p.retired.filter((id) => byId[id].age === a);

  // dice in the free pool: blank until their owner's Prepare step
  const waiting = (p, c) => p.free.filter((d) => d.c === c).map(() => `<span class="die d-${c} wait" title="Free pool: rolled in the next Prepare step"></span>`).join('');

  function rivalHTML(p) {
    const groups = E.COLORS.map((c) => `<span>${p.dice.filter((d) => d.c === c).sort((a, b) => a.v - b.v).map((d) => die(d)).join('')}${waiting(p, c)}</span>`).join('');
    const on = actor() === p && G.status === 'playing', front = p.units.filter((u) => !isBack(u)), back = p.units.filter(isBack);
    return `<section class="rival ${on ? 'acting' : ''}" style="${color(p)}" aria-label="Rival">
      <span class="who">${esc(p.name)}</span>${gloryStat(p)}${strengthStat(p)}${tokens(p)}<span class="dots">${groups}</span>
      ${p.hand.length + p.reserved.length ? `<span class="chips">${p.hand.map((id) => chip(id, 'in hand')).join('')}${p.reserved.map((id) => chip(id, 'reserved')).join('')}</span>` : ''}
      ${p.units.length ? `<div class="lineup"><div class="units">${unitCards(front)}</div>${back.length ? `<div class="units back">${unitCards(back)}</div>` : ''}</div>` : ''}
      ${p.retired.length + p.trophies.length ? `<div class="past">${p.retired.length ? `<span>Retired ${p.retired.map(V.lower).join('')}</span>` : ''}${p.trophies.length ? `<span>${ic('skull')}Trophies ${p.trophies.map(V.lower).join('')}</span>` : ''}</div>` : ''}
      ${on && p.bot ? `<span class="doing">${esc(doing || 'Thinking…')}</span>` : ''}</section>`;
  }

  function mainBoard() {
    const cells = [];
    for (let i = 0; i < 70; i++) {
      const [r, c] = i <= 20 ? [1, i + 1] : i <= 35 ? [i - 19, 21] : i <= 55 ? [16, 56 - i] : [71 - i, 1];
      const here = G.players.filter((p) => Math.max(0, p.glory) % 70 === i);
      const mk = here.map((p) => `<span class="mk ${here.length > 1 ? (p.index ? 'b' : 'a') : ''}" style="${color(p)}" title="${esc(p.name)}: ${p.glory} Glory">${p.glory < 0 ? '−' + -p.glory : p.glory >= 70 ? '×' + Math.floor(p.glory / 70) : ''}</span>`).join('');
      cells.push(`<span class="gc" style="grid-area:${r}/${c}">${i % 5 === 0 ? V.laurel(i) : ''}${mk}</span>`);
    }
    const market = Array.from({ length: CFG.marketSize + CFG.secondPlayerExtraCard }, (_, i) => {
      const id = marketSlots[i];
      if (id && G.market.includes(id)) return cardBtn(id, { cls: i >= CFG.marketSize ? 'extra' : '' });
      return `<div class="space">${i >= CFG.marketSize && G.turnOfRound === 0 ? 'Dealt when the second player’s turn starts' : ''}</div>`;
    }).join('');
    const rounds = Array.from({ length: CFG.roundsPerAge }, (_, i) => {
      const n = i + 1;
      return `<span class="rd ${n < G.round ? 'done' : n === G.round ? 'now' : ''}" title="Round ${n}">${n}</span>`;
    }).join('');
    const ages = [1, 2, 3].map((a) => {
      if (a !== G.age) return `<div class="agepad"><em>Age ${'I'.repeat(a)}</em></div>`;
      return `<div class="agepad cur"><em>Age ${'I'.repeat(a)}</em><div class="bons">${G.bonuses.map((b) => {
        const x = AGE_BONUSES.find((y) => y.id === b.id), w = b.claimed;
        return `<div class="bon ${w !== null ? 'got' : ''}" style="${w !== null ? color(G.players[w]) : ''}"><b>${x.name}</b>${w !== null ? `Won by ${esc(G.players[w].name)}` : x.text + (x.type === 'Edict' ? '' : ` +${CFG.ageBonusReward[G.age]} Glory`)}</div>`;
      }).join('')}</div></div>`;
    }).join('');
    return `<section class="mb" aria-label="Main board">${cells.join('')}<div class="inner">
      <div class="market">${market}</div>
      <div class="mid"><div class="rounds"><b>Round ${G.round}</b>${rounds}</div><div class="deck" title="Cards left in this Age">${G.deck.length} in deck</div></div>
      <div class="ages a${G.age}">${ages}</div></div></section>`;
  }
  let marketSlots = [], marketKey = '';
  function trackMarket() { // keep cards in place when one is taken
    const key = `${G.age}.${G.round}`;
    if (key !== marketKey || !G.market.some((id) => marketSlots.includes(id))) { marketKey = key; marketSlots = G.market.slice(0, CFG.marketSize); while (marketSlots.length < CFG.marketSize) marketSlots.push(null); }
    G.market.forEach((id) => { if (!marketSlots.includes(id)) marketSlots[marketSlots.length >= CFG.marketSize ? marketSlots.length : CFG.marketSize] = id; });
  }

  // can this die be clicked right now, and for what?
  function dieMode(d) {
    const q = G.pending[0];
    if (!myTurn()) return 'idle';
    if (q) {
      if (q.t === 'payTime' || q.t === 'exchange') return 'can';
      if (q.t === 'reroll' && q.n > 18) return 'no';
      if (q.t === 'set' || q.t === 'reroll') return E.fits(q.c, d) ? 'can' : 'no';
      if (q.t === 'react') return d.c === 'B' ? 'can' : 'no';
      return 'no';
    }
    if (sel && sel.zone === 'none') return 'no';
    if (sel && sel.zone === 'attack') return 'no';
    if (sel && sel.zone.startsWith('track')) return E.fits(byId[sel.id].abilityDice, d) ? 'ok' : 'no';
    return 'ok';
  }

  const poolDie = (d) => { const m = dieMode(d); return die(d, { act: m !== 'idle', picked: picked.includes(d.id), cls: `${m === 'can' ? 'can' : m === 'no' ? 'no' : ''} ${lastDice[d.id] !== d.v ? 'new' : ''}` }); };
  // the same dice again beside the chosen card, so everything needed is in one place
  const tray = (p) => `<div class="tray" aria-label="Your dice">${E.COLORS.map((c) => `<span>${p.dice.filter((d) => d.c === c).sort((a, b) => a.v - b.v || a.id - b.id).map((d) => poolDie(d).replace('data-key="', 'data-key="t')).join('')}</span>`).join('') || ''}${p.dice.length ? '' : 'You have no dice ready.'}</div>`;

  // laid out like PB.docx: fighters above, Workers and Engineers right, retired cards left, trophies below, hand underneath
  function playerBoard(p) {
    const mine = actor() === p;
    const wells = E.COLORS.map((c) => {
      const all = p.dice.filter((d) => d.c === c).sort((a, b) => a.v - b.v || a.id - b.id);
      const free = p.free.filter((d) => d.c === c).length, out = E.owned(p, c) - all.length - free;
      return `<div class="well ${c}"><div class="row">${all.map(poolDie).join('')}${waiting(p, c)}</div><span class="cnt">${all.length} ready${free ? `, ${free} in free pool` : ''}${out ? `, ${out} on cards` : ''}, max ${p.maxDice[c]}</span></div>`;
    }).join('');
    const marks = CFG.strengthMilestones.map((m) => m[0]);
    const track = Array.from({ length: CFG.maxStrength }, (_, i) => { const n = i + 1; return `<span class="${n === p.strength ? 'at' : n < p.strength ? 'fill' : ''} ${marks.includes(n) ? 'ms' : ''}">${n % 5 === 0 || n === p.strength ? n : ''}</span>`; }).join('');
    const front = p.units.filter((u) => !isBack(u)), eng = p.units.filter((u) => byId[u.id].faction === 'engineer'), wor = p.units.filter((u) => byId[u.id].faction === 'worker');
    const side = (f, us, name) => `<div class="side"><h3>${ic(f)}${name}</h3>${unitCards(us) || '<p class="empty">None in play</p>'}</div>`;
    const ages = [1, 2, 3].map((a) => `<div class="agebox" title="Retired cards of Age ${'I'.repeat(a)}"><em>${'I'.repeat(a)}</em>${retiredBy(p, a).map(V.lower).join('')}</div>`).join('');
    const cards = (ids) => ids.map((id) => cardBtn(id)).join('');
    return `<section class="seat ${mine ? 'mine' : ''}" style="${color(p)}" aria-label="Your table">
      <div class="front"><h3>${['knight', 'mage', 'beast', 'alchemist', 'machine', 'warlord'].map((f) => ic(f)).join('')}</h3><div class="units">${unitCards(front) || '<p class="empty">Knights, Mages, hybrids and Warlords you summon stand here.</p>'}</div></div>
      <div class="retired" aria-label="Retired cards">${ages}</div>
      <div class="pb">
        <div class="pbhead"><span class="who">${esc(p.name)}</span>${mine && G.status === 'playing' ? `<span class="tag">${G.current === p.index ? `Your turn, ${G.turnOfRound ? 'second' : 'first'} this round` : 'You may react'}</span>` : ''}${gloryStat(p)}${strengthStat(p)}${tokens(p)}</div>
        <div class="str" role="img" aria-label="Strength ${p.strength} of ${CFG.maxStrength}">${track}</div>
        <div class="wells">${wells}</div>
        <div class="skulls">${ic('skull')}${p.trophies.map(V.lower).join('') || '<span>Cards you defeat are kept here</span>'}${ic('skull')}</div>
      </div>
      <div class="sides">${side('engineer', eng, 'Engineers')}${side('worker', wor, 'Workers')}</div>
      <div class="handrow"><div class="hand"><h3>Hand</h3><div class="row">${cards(p.hand) || '<p class="empty">Cards you recruit come here until you summon them.</p>'}</div></div>${p.reserved.length ? `<div class="hand"><h3>Reserved</h3><div class="row">${cards(p.reserved)}</div></div>` : ''}</div>
      </section>`;
  }

  // ------------------------------------------------------------ side panel
  const TODO = [
    'Your Workers produce dice. Then everything in your free pool is rolled and joins your active pool.',
    CFG.recruitsPerTurn === 1 ? 'Pay dice to take one card from the market into your hand, or reserve one for later.' : 'Pay dice to take cards from the market into your hand, or reserve a card for later.',
    'Place dice on cards in your hand to bring them into play.',
    'Place dice on your cards in play to get benefits, build, and set up Attack, Defense and Ward.',
    'Attack with your warriors, and strike with your spells.',
    'This happens when you end your turn:',
  ];
  const stepper = () => `<ol class="phases" aria-label="Steps of the turn">${E.PHASES.map((n, i) => `<li class="${i < G.phase ? 'done' : i === G.phase ? 'now' : ''}" ${i === G.phase ? 'aria-current="step"' : ''}><b><span>${i}</span></b>${n}</li>`).join('')}</ol>`;
  function panel() {
    const html = panelBody();
    return G.status === 'over' ? html : html.replace('<aside class="panel">', () => `<aside class="panel">${stepper()}`);
  }
  function panelBody() {
    const p = bottom(), free = myTurn() && !G.pending.length, np = free ? E.nextPhase(G) : null, main = sel ? '' : 'main';
    const end = np !== null ? `<button class="btn ${main}" data-act="next" data-key="end">${G.phase ? `Next: ${E.PHASES[np]}` : p.free.length && !p.units.some((u) => byId[u.id].income) ? `Roll ${count(p.free.length)}` : 'Produce and roll'}</button>` : `<button class="btn ${main}" data-act="end" data-key="end" ${free ? '' : 'disabled'}>End turn</button>`;
    const foot = `<div class="acts">${undo && myTurn() ? '<button class="btn" data-act="undo" data-key="undo">Undo</button>' : ''}${end}</div>`;
    if (G.status === 'over') return `<aside class="panel"><h2>${G.winner === null ? 'A draw' : esc(G.players[G.winner].name) + ' wins'}</h2><button class="btn main" data-act="new">New game</button></aside>`;
    if (myTurn() && G.pending.length) return `<aside class="panel">${choicePanel(G.pending[0])}</aside>`;
    if (!sel) return `<aside class="panel">${guidePanel(p)}${foot}</aside>`;
    const c = byId[sel.id], zones = zonesFor(sel.id), a = action();
    const r = zones.length && myTurn() ? E.check(G, a) : null;
    const dice = picked.map((id) => p.dice.find((d) => d.id === id)).filter(Boolean);
    const owner = E.ownerOf(G, sel.id), unit = owner && E.unitOf(owner, sel.id);
    const big = V.card(sel.id, { zone: zones.length ? sel.zone : null, assigned: r && r.ok && r.plan.order ? r.plan.order : dice, live: zones.length > 0, unit });
    let body = '', why = '';
    if (zones.length) {
      const tabs = zones.length > 1 ? `<div class="tabs">${zones.map((z) => `<button class="btn" data-act="zone" data-zone="${z}" data-key="z${z}" aria-pressed="${z === sel.zone}">${zoneName(sel.id, z)}</button>`).join('')}</div>` : '';
      const attack = sel.zone === 'attack', started = picked.length || cubes || (aim && !sole());
      let msg = '';
      if (r) msg = r.ok ? `<div class="msg good" role="status">${preview(a, r.plan)}</div>` : `<div class="msg ${started ? 'bad' : ''}" role="status">${started || attack || !/^(Needs|Place|Total)/.test(r.error) ? r.error : 'Click your dice to place them on the card.'}</div>`;
      const btns = myTurn() ? `<div class="acts"><button class="btn" data-act="suggest" data-key="sug">Suggest</button>${started ? '<button class="btn" data-act="clear" data-key="clr">Clear</button>' : ''}<button class="btn main" data-act="go" data-key="go" ${r && r.ok ? '' : 'disabled'}>${attack ? 'Attack' : sel.zone.startsWith('track') ? (G.phase === 4 ? 'Cast' : 'Place dice') : zoneName(sel.id, sel.zone)}</button></div>` : '';
      body = `${tabs}${myTurn() ? aimPanel(unit) + (attack ? '' : tray(p)) : ''}${msg}${btns}`;
      why = `<div class="why">${G.phase === 4 && !attack ? '<p>In this step the spell strikes a rival with as many dice as you place in it, and gives no benefits.</p>' : ''}${V.explain(sel.id, sel.zone)}</div>`;
    } else body = `<p class="why">${owner ? `In play for ${esc(owner.name)}. ${E.hasLine(sel.id, ['attack']) ? `Attack ${E.attackOf(unit)}. ` : ''}${['defense', 'ward'].filter((k) => E.hasLine(sel.id, [k])).map((k) => `${V.cn[k]} ${E.valueOf(unit, k)}.`).join(' ')}` : G.market.includes(sel.id) || p.hand.includes(sel.id) || p.reserved.includes(sel.id) ? '' : 'This card is not yours.'}${owner === p || (!owner && !E.ownerOf(G, sel.id)) ? ` ${later(p, sel.id)}` : ''}</p>`;
    return `<aside class="panel"><div class="big">${big}</div><h2>${esc(c.name)}</h2>${body}<div class="acts"><button class="btn" data-act="close" data-key="close">Back</button>${undo && myTurn() ? '<button class="btn" data-act="undo" data-key="undo">Undo</button>' : ''}${end}</div>${why}${c.placeholder ? '<p class="why">Placeholder card: this Warlord still needs your design.</p>' : ''}</aside>`;
  }

  function later(p, id) { // when can a card outside the current step be used?
    const at = G.market.includes(id) || p.reserved.includes(id) ? 1 : p.hand.includes(id) ? 2 : E.unitOf(p, id) ? 3 : -1;
    if (at < 0 || !myTurn()) return '';
    if (at === 1 && G.phase === 1) return 'You have already taken your card for this turn.';
    return at > G.phase ? `You can use it in the ${E.PHASES[at]} step.` : at === 3 && G.phase === 4 ? 'It has nothing to attack with.' : `The ${E.PHASES[at]} step is over for this turn.`;
  }

  const aimBtn = (act, u, text) => `<button class="btn aimbtn" data-act="${act}" data-id="${u.id}" data-key="a${u.id}" aria-pressed="${aim === u.id}" style="--f:${FACTIONS[byId[u.id].faction].color}">${ic(byId[u.id].faction)}<span>${esc(shortName(u.id))}</span><small>${text}</small></button>`;
  function aimPanel(unit) { // whom to attack
    if (!unit) return '';
    const me = actor(), attack = sel.zone === 'attack';
    const foe = G.players[1 - me.index], body = (how) => (aim === 'player' || !E.targets(G, me, how).length ? `<button class="btn aimbtn" data-act="target" data-id="player" data-key="aplayer" aria-pressed="${aim === 'player'}">${ic('fist')}<span>${esc(foe.name)}’s Strength</span><small>nobody defends</small></button>` : '');
    if (attack) {
      if (!E.attackOf(unit)) return '';
      return `<div class="aims">${E.targets(G, me, 'attack').map((u) => aimBtn('target', u, `Defense ${E.guardOf(u, 'attack')}`)).join('')}${body('attack')}</div>${me.tokens.attack ? `<div class="step"><span>Attack cubes: ${cubes} of ${me.tokens.attack}</span><button class="btn" data-act="cube" data-n="-1" data-key="c-" aria-label="One cube fewer" ${cubes ? '' : 'disabled'}>−</button><button class="btn" data-act="cube" data-n="1" data-key="c+" aria-label="One cube more" ${cubes < me.tokens.attack ? '' : 'disabled'}>+</button></div>` : ''}`;
    }
    const t = byId[sel.id].tracks[+sel.zone.slice(-1)];
    return G.phase === 4 && t && t.kind.includes('spell') ? `<div class="aims">${E.targets(G, me, 'spell').map((u) => aimBtn('target', u, `strike, Ward ${E.guardOf(u, 'spell')}`)).join('')}${body('spell')}</div>` : '';
  }

  function preview(a, plan) {
    const out = [];
    const foe = G.players[1 - actor().index], lost = (cube) => Math.min(plan.power, E.lineDice(E.unitOf(foe, a.target || a.strike), [cube]).length), hit = (cube) => (plan.power > plan.guard ? `${plan.power} against ${plan.guard}. Your rival can add up to ${foe.tokens[cube]} ${V.cn[cube]} if that saves the card` : `${plan.power} against ${plan.guard}: ${lost(cube) ? `destroys ${count(lost(cube))}, ` : ''}the card holds`);
    const aimed = a.target || a.strike, cost = plan.glory ? ` ${V.signed(plan.glory)} Glory.` : '';
    if (aimed === 'player') return `${esc(foe.name)} loses ${Math.min(plan.power, foe.strength)} Strength.${cost}`;
    if (a.type === 'attack') return `${hit('defense')}.`;
    if (a.strike) { plan.guard = E.guardOf(E.unitOf(foe, a.strike), 'spell'); return `${hit('ward')}.${cost} No benefits.`; }
    if (a.type === 'summon') out.push(`Total ${plan.total}`, `in play for ${plan.turns + 1} turns`);
    if (a.type === 'recruit') out.push('Joins your hand');
    if (a.type === 'reserve') out.push('Set aside for you');
    if (a.type === 'activate') {
      const u = E.unitOf(actor(), a.id), t = byId[a.id].tracks[a.track], d = plan.order.filter((x, i) => 'kt'.includes(t.slots[plan.start + i].b));
      if (d.length && t.kind.includes('attack')) out.push(`Attack becomes ${E.attackOf(u) + d.length}`);
      else if (d.length && t.kind.some((k) => k === 'defense' || k === 'ward')) out.push(`${t.kind.filter((k) => k === 'defense' || k === 'ward').map((k) => V.cn[k]).join(' and ')} becomes ${E.valueOf(u, t.kind.includes('ward') ? 'ward' : 'defense') + d.length}`);
      else if (!plan.fx.length) out.push(`Places ${plan.order.length} ${plan.order.length > 1 ? 'dice' : 'die'}`);
    }
    if (plan.strength) out.push(`−${-plan.strength} Strength`);
    if (plan.glory) out.push(`${V.signed(plan.glory)} Glory`);
    out.push(...V.sayAll([...(plan.bonus || []), ...(plan.fx || [])]));
    const text = out.join(', ');
    return text.charAt(0).toUpperCase() + text.slice(1) + '.';
  }

  const count = (n) => `${n} ${n === 1 ? 'die' : 'dice'}`;
  const todoRow = (dice, text) => `<li><span class="ds">${dice}</span><span>${text}</span></li>`;
  const blank = (d) => `<span class="die d-${d.c} wait"></span>`;
  function prepareList(p) { // step 0
    const rows = [];
    const workers = E.count(p, 'worker');
    p.units.forEach((u) => {
      const inc = byId[u.id].income; if (!inc) return;
      const n = inc.perWorker ? workers : 1, g = inc.glory ? `+${inc.glory * n} Glory` : '';
      rows.push(todoRow(ic(byId[u.id].faction), `${esc(shortName(u.id))} brings ${[inc.dice ? V.say({ t: 'gain', dice: inc.dice.repeat(n) }).replace('gain ', '') : '', g].filter(Boolean).join(', ')}`));
    });
    if (CFG.prepareDice) rows.push(todoRow(V.mini('*', CFG.prepareDice), `You gain ${count(CFG.prepareDice)} of any colour`));
    if (p.free.length) rows.push(todoRow(E.COLORS.flatMap((c) => p.free.filter((d) => d.c === c)).map(blank).join(''), `${count(p.free.length)} in your free pool${rows.length ? '; everything is rolled together' : ' to roll'}`));
    return `<ul class="plan">${rows.join('')}</ul>`;
  }
  function endList(p) { // step 5
    const x = E.upkeep(p), name = (id) => esc(shortName(id)), rows = [];
    if (x.back.length) rows.push(todoRow(x.back.map((d) => die(d)).join(''), `${count(x.back.length)} on white spaces ${x.back.length > 1 ? 'return' : 'returns'} to your free pool`));
    x.time.forEach((t) => rows.push(todoRow(die(t.die), `${name(t.id)} returns a time die to your free pool. ${t.left ? `${t.left} left` : 'None left: it retires next turn'}`)));
    x.retire.forEach((t) => rows.push(todoRow(ic('hourglass'), `<b>${name(t.id)} retires</b>${t.lost.length ? ` and ${count(t.lost.length)} on it ${t.lost.length > 1 ? 'are' : 'is'} discarded` : ''}`)));
    return `<ul class="plan">${rows.join('')}</ul>`;
  }

  function guidePanel(p) {
    if (!myTurn()) return `<h2>${esc(actor().name)} is playing</h2><p class="why">Click any card to look at it.</p>`;
    const note = (id) => {
      const c = byId[id], u = E.unitOf(p, id);
      if (G.phase === 1) return `${c.recruit.length} ${c.recruit.length > 1 ? 'dice' : 'die'}`;
      if (G.phase === 2) return `total ${c.summonValue}`;
      if (G.phase === 3) return c.tracks.map((t) => t.kind.map(E.kindName).join('+')).join(', ');
      return E.attackOf(u) ? `Attack ${E.attackOf(u)}` : 'spell';
    };
    const none = ['', E.canTake(G) ? 'You cannot pay for any card here.' : 'You have taken your card for this turn.', 'Your dice cannot summon any card in your hand.', 'Your dice do not fit any action.', 'None of your cards can attack.'][G.phase];
    const top = `<h2>${esc(p.name)}: ${E.PHASES[G.phase]}</h2><p class="why">${TODO[G.phase]}</p>`;
    if (!G.phase || G.phase === 5) return top + (G.phase ? endList(p) : prepareList(p));
    return `${top}
      ${readyIds.length ? `<p class="why">Choose a card, here or on the table:</p><div class="aims">${readyIds.map((id) => `<button class="btn aimbtn" data-act="card" data-id="${id}" data-key="r${id}" style="--f:${FACTIONS[byId[id].faction].color}">${ic(byId[id].faction)}<span>${esc(shortName(id))}</span><small>${note(id)}</small></button>`).join('')}</div>` : `<p class="msg">${none}</p>`}`;
  }

  const CHOICE = {
    gain: (q) => (q.on ? ['Choose the time die', `Which colour goes on the next summon space of ${esc(shortName(q.on))}?`] : ['Choose a colour', 'You gain one die. It goes to your free pool and is rolled in your next Prepare step.']),
    time: () => ['Gain Time', 'Choose one of your cards. A die from the common pool goes on its next summon space, so it stays in play one turn longer. A penalty printed on that space is paid.'],
    payTime: (q) => [`Discard a die to gain ${q.times} Time?`, `Click a die to discard it. Then ${q.times > 1 ? `${q.times} dice` : 'one die'} from the common pool ${q.times > 1 ? 'go' : 'goes'} on summon spaces of your cards.`],
    add: (q) => [`Gain one ${V.cn[q.c]}`, `Choose one of your cards. A die from the common pool goes on its next ${V.cn[q.c]} space, with a value that fits. A penalty printed on that space is paid.`],
    value: (q) => [`Choose the ${V.cn[q.c]} value`, `This die goes on ${esc(shortName(q.id))}. The next dice must fit with it.`],
    refresh: () => ['Refresh a Construct', `Choose one of your cards. Its Construct row is emptied, so you can earn its benefits again. The dice go to ${CFG.constructRefresh === 'pool' ? 'your free pool' : 'the common pool'}.`],
    break: (q) => [`Remove one rival ${V.cn[q.c]}`, 'Choose a rival card. The last die of that line goes to the common pool.'],
    set: (q) => [`Set a ${q.c === '*' ? '' : E.COLOR_NAME[q.c] + ' '}die`, 'Click a die in your pool, then its new value.'],
    reroll: (q) => q.n > 18 ? ['Reroll a whole colour', q.c === '*' ? 'Choose one colour. Every die of that colour in your pool is rerolled.' : `Every ${E.COLOR_NAME[q.c]} die in your pool is rerolled.`] : ['Reroll dice', `Click up to ${q.n} ${q.c === '*' ? '' : E.COLOR_NAME[q.c] + ' '}${q.n === 1 ? 'die' : 'dice'}.`],
    exchange: (q) => ['Exchange dice', `${V.say(q).replace(/^d/, 'D')}. Click what you discard. Gained dice go to your free pool.`],
    react: (q) => {
      const b = q.battle;
      if (!b) return [`${esc(actor().name)}, a quick action?`, 'Your rival is about to end their turn. You may place blue dice on a lightning group. They return to your free pool.'];
      const a = E.unitOf(G.players[1 - q.p], b.from), t = E.unitOf(G.players[q.p], b.target), spell = b.how === 'spell';
      const n = spell ? b.power : E.attackOf(a) + b.cubes;
      return [`${esc(actor().name)}, react?`, `${esc(byId[b.from].name)} ${spell ? 'casts at' : 'attacks'} ${t ? `${esc(byId[b.target].name)}: ${n} against ${E.guardOf(t, b.how)}` : `your Strength for ${n}`}. Place blue dice on a lightning group to answer.`];
    },
  };
  function choicePanel(q) {
    const p = bottom(), [h, t] = CHOICE[q.t](q), src = byId[q.src];
    let body = '';
    if (q.t === 'gain') body = `<div class="colors">${(q.colors || E.COLORS).map((c) => `<button class="btn ${c}" data-act="gain" data-c="${c}" data-key="g${c}">${E.COLOR_NAME[c]}</button>`).join('')}</div>`;
    if (q.t === 'reroll' && q.n > 18) body = `<div class="colors">${E.COLORS.filter((c) => E.fits(q.c, { c })).map((c) => { const n = p.dice.filter((d) => d.c === c).length; return `<button class="btn ${c}" data-act="gain" data-c="${c}" data-key="g${c}" ${n ? '' : 'disabled'}>${E.COLOR_NAME[c]} (${n})</button>`; }).join('')}</div>`;
    if (q.t === 'set') body = picked.length ? `<div class="vals">${[1, 2, 3, 4, 5, 6].map((v) => `<button data-act="val" data-v="${v}" data-key="v${v}" aria-label="Set to ${v}">${die({ ...p.dice.find((d) => d.id === picked[0]), v })}</button>`).join('')}</div>` : '';
    if (q.t === 'value') body = `<div class="vals">${q.vals.map((v) => `<button data-act="val" data-v="${v}" data-key="v${v}" aria-label="${v}">${die({ c: { ward: 'B', construct: 'Y' }[q.c] || 'R', v })}</button>`).join('')}</div>`;
    const cost = (x) => `${x.s ? `, −${x.s} Strength` : ''}${x.g ? `, −${x.g} Glory` : ''}`;
    const own = { time: () => [E.timeable(p), (u) => `${u.summon.length} Time left${cost(E.timeCost(u))}`], add: () => [E.addable(p, q.c), (u) => (q.c === 'construct' ? `${E.buildDice(u).length} built` : `${V.cn[q.c]} ${E.valueOf(u, q.c)}`) + cost(E.spot(u, q.c))], refresh: () => [E.refreshable(p), (u) => `${E.buildDice(u).length} of 6 built`] }[q.t];
    if (own) { const [us, note] = own(); body = `<div class="aims">${us.map((u) => aimBtn('pick', u, note(u))).join('')}</div>`; }
    if (q.t === 'break') body = `<div class="aims">${E.breakable(G, p, q.c).map((u) => aimBtn('pick', u, `${V.cn[q.c]} ${E.valueOf(u, q.c)}`)).join('')}</div>`;
    if (q.t === 'react') {
      const rs = E.reactions(G, p); if (!rs.some((x) => x.unit.id === aim)) aim = rs[0].unit.id;
      const now = rs.find((x) => x.unit.id === aim), sl = now.t.slots.slice(now.t.thunder.from), g = sl.reduce((n, x) => n + (x.g || 0), 0);
      body = `<div class="aims">${rs.map((x) => aimBtn('reactor', x.unit, `${x.t.thunder.to - x.t.thunder.from + 1} blue, total ${x.t.thunder.min}+`)).join('')}</div><p class="why">${esc(shortName(aim))}: ${V.sayAll(sl.flatMap((x) => x.fx)).join(', ')}${g ? `, −${g} Glory` : ''}.</p>`;
    }
    if (['set', 'payTime', 'reroll', 'exchange', 'react'].includes(q.t) && !(q.n > 18)) body += tray(p);
    if (['reroll', 'exchange', 'react'].includes(q.t) && !(q.n > 18)) {
      const r = E.check(G, { type: 'choose', dice: picked, id: aim });
      body += `${!r.ok && picked.length ? `<div class="msg bad">${r.error}</div>` : ''}<div class="acts"><button class="btn main" data-act="choose" data-key="cho" ${r.ok ? '' : 'disabled'}>${{ reroll: 'Reroll', exchange: 'Exchange', react: 'React' }[q.t]}</button></div>`;
    }
    return `<h2>${h}</h2><p>${t}</p>${body}${q.t !== 'gain' && q.t !== 'value' ? '<button class="btn" data-act="skip" data-key="skip">' + (q.t === 'react' ? 'Do nothing' : 'Skip') + '</button>' : ''}${src ? `<p class="why">From ${esc(src.name)}${G.pending.length > 1 ? `; ${G.pending.length - 1} more to resolve` : ''}.</p>` : ''}`;
  }

  // ------------------------------------------------------------ sheets
  function reportSheet(r) {
    const [a, b] = G.players;
    if (r.type === 'battle') {
      const by = G.players[r.by], o = G.players[1 - r.by], verb = r.how === 'spell' ? 'struck' : 'attacked';
      if (r.target === 'player') return `<h2>${esc(o.name)} is hit</h2><div class="duel solo">${V.card(r.from)}<div><b>−${r.lost}</b><span>Strength</span></div></div><p>${esc(by.name)} ${verb} with ${esc(byId[r.from].name)}. With no ${r.how === 'spell' ? 'Mage' : 'warrior'} to defend, ${esc(o.name)} drops to ${o.strength} Strength.</p>`;
      const lost = r.dice ? `${r.dice} ${V.cn[r.cube]} ${r.dice > 1 ? 'dice go' : 'die goes'} to the common pool. ` : '';
      return `<h2>${r.dead ? `${esc(shortName(r.target))} is defeated` : `${esc(shortName(r.target))} holds`}</h2><div class="duel">${V.card(r.from)}<div><b>${r.power}</b><span>${r.how === 'spell' ? 'spell' : 'attack'}</span><i>against</i><b>${r.guard}${r.saved ? ` + ${r.saved}` : ''}</b><span>${V.cn[r.cube]}</span></div>${V.card(r.target)}</div>
        <p>${esc(by.name)} ${verb} with ${esc(byId[r.from].name)}. ${lost}${r.dead ? `The card is now ${esc(by.name)}’s trophy, worth ${byId[r.target].glory} Glory at the end. Any time dice left on it return to ${esc(o.name)}’s free pool; the other dice on it are discarded.` : r.saved ? `${esc(o.name)} spent ${r.saved} ${V.cn[r.cube]} ${r.saved > 1 ? 'cubes' : 'cube'} to save it.` : 'The card holds.'}</p>`;
    }
    const names = [...new Set(r.sides.flatMap((s) => s.rows.map((x) => x[0])))];
    const at = (s, n) => { const x = s.rows.find((y) => y[0] === n); return x ? '+' + x[1] : ''; };
    const win = r.final ? (G.winner === null ? 'The game ends in a draw' : `${esc(G.players[G.winner].name)} wins`) : `Age ${'I'.repeat(r.age)} ends`;
    const sources = r.final ? `<h3>Where the Glory came from</h3><table><tbody>${[...new Set(G.players.flatMap((p) => Object.keys(p.gloryFrom)))].map((k) => `<tr><td>${k}</td><td>${a.gloryFrom[k] || 0}</td><td>${b.gloryFrom[k] || 0}</td></tr>`).join('')}</tbody></table>` : '<p>Cards in play stay, with their dice. New cards arrive from the next Age’s deck.</p>';
    return `<h2>${win}</h2><table><thead><tr><th>Scoring</th><th>${esc(a.name)}</th><th>${esc(b.name)}</th></tr></thead><tbody>${names.map((n) => `<tr><td>${n}</td><td>${at(r.sides[0], n)}</td><td>${at(r.sides[1], n)}</td></tr>`).join('')}</tbody><tfoot><tr><td>Total Glory</td><td>${r.sides[0].total}</td><td>${r.sides[1].total}</td></tr></tfoot></table>${sources}`;
  }

  const rulesSheet = () => `<h2>How to play</h2>
    <p>Finish three Ages of eight rounds with the most Glory. You start with nine dice${CFG.prepareDice ? '' : ' and get no free ones'}, so every die counts.</p>
    <h3>Each round</h3><p>${CFG.marketSize} cards are dealt and the first player takes a full turn. Then one more card is dealt and the second player takes a full turn. Cards left over are discarded, and the other player goes first in the next round.</p>
    <h3>Your turn has six steps</h3><p>${CFG.recruitsPerTurn === 1 ? 'Recruit one card at most. In steps 2 to 4,' : 'In steps 1 to 4,'} do as much as you can afford, then go on. You cannot go back. Steps with nothing to do are skipped.</p><ol start="0">
    <li><b>Prepare.</b> Your Workers <b>produce</b>: their dice join your free pool. Then roll the whole free pool into your active pool. It holds ${CFG.maxDicePerColor} dice of each colour; dice that do not fit go to the common pool.${CFG.prepareDice ? ` You also gain ${count(CFG.prepareDice)} of any colour.` : ''}</li>
    <li><b>Recruit.</b> Pay the dice in a card’s white column, any values, to take it into your hand. Extra dice earn Glory. All of them go to the common pool. Or <b>reserve</b> a card: pay the lock dice and lose the printed Glory. Only you can recruit it later, and then you get the benefit under the lock.${CFG.recruitsPerTurn === 1 ? ' You may take <b>only one card</b> each turn, recruited or reserved.' : ''}</li>
    <li><b>Summon.</b> Place dice in the black column of a card in your hand: colours first, reaching the number in the pentagon. Extra dice cost Strength. You get the grey bar’s benefit once for each matching card in play, the new one included.</li>
    <li><b>Actions.</b> Place dice on your cards in play. Follow the signs and the sums between spaces. Dotted spaces are optional.</li>
    <li><b>Attack.</b> Each warrior may attack once, even without dice on its Attack, one after another. Mages and other spell cards strike by placing dice on their spell now, instead of taking its benefits in the Actions step.</li>
    <li><b>End Turn.</b> Dice on white spaces return to your free pool. Then every card of yours gives one time die back to your free pool. A card with no time die left retires under its Age, and the dice still on it are discarded.</li></ol>
    <h3>Where dice go</h3><ul>
    <li><b>Time dice</b> are the dice you summoned a card with. The card spends one each turn, so more dice keep it in play longer. Each one spent returns to your free pool. The hourglass adds one more time die to a card of yours. Retired cards score at the end.</li>
    <li><b>Free pool:</b> returned dice and all dice you gain wait here until your next Prepare step. Unused dice in your active pool keep their values.</li>
    <li><b>White border:</b> the die returns to your free pool at the end of your turn.</li>
    <li><b>Black border:</b> the die is spent. It stays on the card, and goes to the common pool when the card leaves play. You can add more on later turns.</li>
    <li><b>Grey border:</b> a construction space. The die stays until you refresh that row or the card leaves play, and then goes to ${CFG.constructRefresh === 'pool' ? 'your free pool after a refresh, or the common pool' : 'the common pool'}.</li>
    <li><b>Black and white border:</b> shared by both actions of a hybrid. The die is spent, like on black.</li></ul>
    <h3>Cards</h3><ul>
    <li><b>Workers</b> bring dice in your Prepare step.</li>
    <li><b>Knights</b> attack and defend. Each already has 1 Attack and 1 Defense, and dice add more.</li>
    <li><b>Engineers</b> repair for quick benefits, or build a construct over several turns. Refreshing a row empties it, so its benefits can be earned again.</li>
    <li><b>Mages</b> cast for benefits, or strike a rival Mage. Their lightning group is a quick action: once per round, on your own turn or on your rival’s, when they attack or before they end it.</li>
    <li><b>Machines, Beasts and Alchemists</b> mix two of these. <b>Warlords</b> still await their final design.</li></ul>
    <h3>Battle</h3><ul>
    <li>Warriors attack warriors: Knights, Machines, Beasts and Warlords. Spells strike cards with Ward: Mages, Beasts and Alchemists.</li>
    <li>A sword, shield or hand in a black box is printed value: the card already has <b>1</b> Attack, Defense or Ward. Each die on that line adds 1, whatever its number. In play, the box shows the total.</li>
    <li>The coloured spaces show how much more the card can hold. You never have to fill them. Empty ones are free; the others cost what is printed.</li>
    <li>Each point of attack destroys one Defense die (or Ward die, for spells). The printed value is never lost. Destroyed dice go to the common pool.</li>
    <li>If the attack is higher than the Defense or Ward, the card is defeated. It becomes a trophy whose Glory goes to the attacker at the end. Its time dice return to their owner’s free pool, and the other dice on it go to the common pool. With equal numbers the card survives.</li>
    <li>If nobody can defend, the rival loses 1 Strength for each point of attack.</li>
    <li>Cubes are one-use helpers: Attack +1, Defense and Ward −1 when that saves a card. You start with one of each.</li></ul>
    <h3>Scoring</h3><ul><li>At the end: retired cards, cards still in play and trophies.</li>
    <li>After each Age: Strength (${CFG.strengthMilestones.slice().reverse().map(([n, g]) => `${n}+ gives ${g}`).join(', ')}) and Age Bonuses.</li></ul>
    <h3>What each card does</h3><div class="legend">${[['knight', 'Knights', 'Attack, Defense'], ['mage', 'Mages', 'Spell, Ward'], ['engineer', 'Engineers', 'Repair, Construct'], ['worker', 'Workers', 'Rally, Produce']].map(([i, a, b]) => `<div>${ic(i)}<span><b>${a}:</b> ${b}</span></div>`).join('')}</div><p>Machines, Beasts and Alchemists combine the actions of two types.</p>
    <h3>Symbols</h3><div class="legend">
    ${[['antenna', 'Die needed to recruit'], ['lock', 'Reserve the card'], ['anchor', 'Summoning price'], ['hourglass', 'Gain Time: add a time die to one of your cards'], ['bolt', 'Quick action: once per round, on your turn or your rival’s'], ['laurel', 'Glory'], ['fist', 'Strength'], ['summon', 'Bonus when summoned'], ['attack', 'Attack'], ['defense', 'Defense'], ['ward', 'Ward'], ['construct', 'Construct'], ['spell', 'Spell'], ['tool', 'Repair'], ['rally', 'Rally'], ['income', 'Produce: dice in your Prepare step'], ['skull', 'Trophies']].map(([i, t]) => `<div>${ic(i)}${t}</div>`).join('')}
    <div>${V.mini('B', '?')}Set a die to any value</div><div>${V.mini('R', ic('reroll'))}Reroll one die</div><div>${V.mini('R', ic('reroll'), 99)}Reroll every die of that colour (grey: one colour you choose)</div><div>${V.mini('*', '3')}Gain three dice of any colour, to your free pool</div><div>${V.mini('*')}<b>:</b>${V.mini('R')}<b>/</b>${ic('engineer')}Discard one die; gain one red die for each Engineer you have</div>
    <div>${ic('ward', 'silver')}White hand, sword, shield or gears: add one die from the common pool to that line of your card, with a value that fits</div><div>${ic('construct')}${ic('refresh')}Refresh: empty one of your Construct rows</div><div>${ic('ward', 'gold')}Yellow hand, sword or shield: remove one such die from a rival card</div></div>
    <p>Cubes, Age Bonuses and a few details are still provisional. They are listed in docs/RULES.md and can be changed in js/config.js.</p>`;

  const logSheet = () => `<h2>Game log</h2><div class="logl">${G.log.slice().reverse().map((l) => `<div style="${l.p !== null ? color(G.players[l.p]) : ''}">${'I'.repeat(l.age)}.${l.round} ${l.p !== null ? `<b>${esc(G.players[l.p].name)}</b> ` : ''}${esc(l.text)}</div>`).join('')}</div>`;

  function modal() {
    const m = $('#modal');
    let html = '', narrow = false, btn = '<button class="btn main" data-act="shut" data-key="shut">Close</button>';
    if (G && G.reports.length) { html = reportSheet(G.reports[0]); btn = `<button class="btn main" data-act="report" data-key="rep">${G.reports[0].final ? 'See the board' : 'Continue'}</button>`; }
    else if (sheet === 'rules') html = rulesSheet();
    else if (sheet === 'log') html = logSheet();
    else if (sheet === 'new') { narrow = true; html = '<h2>Leave this game?</h2><p>Your saved game will be replaced when you start another.</p>'; btn = '<div class="acts"><button class="btn" data-act="shut">Keep playing</button><button class="btn main" data-act="home">Leave</button></div>'; }
    const was = m.innerHTML !== '';
    m.innerHTML = html ? `<div class="veil"><div class="sheet ${narrow ? 'narrow' : ''}" role="dialog" aria-modal="true">${html}${btn}</div></div>` : '';
    $('#app').inert = !!html;
    if (html && !was) m.querySelector('.btn.main').focus({ preventScroll: true });
  }

  // ------------------------------------------------------------ the story, told on the painting
  // at: the point of the painting to look at (0 to 1), and how close
  const k = (w, c) => `<em style="--k:${c}">${w}</em>`;
  const TALE = [
    { at: [0.5, 0.54, 2.3], text: ['Before kingdoms, before magic, before the rise of civilization, there was the Cardice.'] },
    { at: [0.5, 0.56, 1.45], text: ['An ancient crystalline mystery, its power shaped the world and awakened the forces that would define its future.'] },
    { at: [0.6, 0.5, 1.22], text: ['From its energy emerged four fundamental powers:', `${k('Strength', '#c2362b')}, ${k('Knowledge', '#2b66b8')}, ${k('Creation', '#9a6a00')} and ${k('Unity', '#75655a')}.`] },
    { at: [0.42, 0.84, 1.35], text: ['As civilizations flourished, these powers evolved.', `New alliances and discoveries gave birth to ${k('Machines', '#b95310')}, ${k('Beasts', '#7d3fb0')} and ${k('Alchemists', '#46761f')}, changing the very nature of existence.`] },
    { at: [0.13, 0.46, 2.1], text: ['But the greatest discovery was yet to come.', `When the three fundamental forces were united, the ${k('Warlords', '#2f231c')} emerged, seeking dominion over all that had been created.`] },
    { at: [0.5, 0.5, 1], text: ['Now, across three Ages, eight powers compete to shape the destiny of the world.'] },
    { at: [0.5, 0.6, 1.25], text: ['Recruit your followers. Summon your champions.', 'Develop your civilization. Master the forces of the Cardice.'] },
    { at: [0.5, 0, 1], text: ['History remembers those who shape it.', '<b class="ask">Who will command the Ages of Power?</b>'] },
  ];
  const SEEN = 'cardice-story-seen';
  let beat = -1;
  function story() {
    G = null; beat = 0;
    $('#app').innerHTML = `<main class="story" aria-label="The story of Cardice"><div class="view"><div class="scene"></div></div>
      <div class="tale"><p aria-live="polite"></p><span class="beads" aria-hidden="true">${TALE.map(() => '<i></i>').join('')}</span>
      <nav><button class="btn" data-act="leave">Skip</button><button class="btn main" data-act="beat">Continue</button></nav></div></main>`;
    tell(); $('.tale .main').focus({ preventScroll: true });
  }
  function frame() { // keep the painting covering its frame while looking at the chosen point
    const { clientWidth: W, clientHeight: H } = $('.view'), [x, y, z] = TALE[beat].at, s = Math.max(W / 1672, H / 941) * z, w = 1672 * s, h = 941 * s;
    const hold = (v, lo) => Math.min(0, Math.max(lo, v));
    $('.scene').style.transform = `translate(${hold(W / 2 - x * w, W - w)}px,${hold(H / 2 - y * h, H - h)}px) scale(${s})`;
  }
  function tell() {
    $('.tale p').innerHTML = TALE[beat].text.map((t) => `<span>${t}</span>`).join('');
    document.querySelectorAll('.beads i').forEach((el, i) => el.classList.toggle('on', i <= beat));
    const last = beat === TALE.length - 1;
    $('.tale .main').textContent = last ? 'Enter the game' : 'Continue';
    $('.tale .btn').style.visibility = last ? 'hidden' : '';
    frame();
  }
  window.addEventListener('resize', () => { if (beat >= 0) frame(); });

  // ------------------------------------------------------------ screens
  function home() {
    G = null; sel = null; clear(); undo = null; clearTimeout(timer); document.title = `${CFG.title}: ${CFG.subtitle}`;
    const s = store.load(), can = s && s.version === 6 && s.status === 'playing';
    beat = -1;
    $('#app').innerHTML = `<main class="home"><div class="hero" role="img" aria-label="Cardice: Ages of Power. Eight powers surround a glowing crystal die."></div><form class="sheet" id="start">
      <h1 class="sr">${CFG.title}: ${CFG.subtitle}</h1>
      <div class="seg" role="radiogroup" aria-label="Opponent"><label><input type="radio" name="mode" value="bot" checked>Play the computer</label><label><input type="radio" name="mode" value="two">Two players, one screen</label></div>
      <label class="field">Player 1<input name="a" maxlength="16" value="Player 1"></label>
      <label class="field" id="p2" hidden>Player 2<input name="b" maxlength="16" value="Player 2"></label>
      <div class="acts">${can ? '<button type="button" class="btn" data-act="resume">Resume saved game</button>' : ''}<button type="button" class="btn" data-act="story">The story</button><button type="button" class="btn" data-act="rules">How to play</button><button class="btn main">Start game</button></div></form></main>`;
  }

  function render() {
    if (!G) { home(); return; }
    trackMarket();
    const key = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key : null;
    const keep = $('.panel') ? $('.panel').scrollTop : 0, was = $('.panel') ? $('.panel').dataset.k : '';
    const me = bottom(), other = G.players[1 - me.index];
    if (myTurn() && !G.pending.length && !aim) aim = sole();
    readyIds = findReady();
    $('#app').innerHTML = `<header class="top"><h1>${CFG.title}<small>${CFG.subtitle}</small></h1><span class="sp"></span>
      <button class="btn ghost" data-act="rules" data-key="rules">How to play</button><button class="btn ghost" data-act="log" data-key="log">Log</button><button class="btn ghost" data-act="new" data-key="new">New game</button></header>
      <main class="game"><div class="stage">${rivalHTML(other)}${mainBoard()}${playerBoard(me)}</div>${panel()}</main>`;
    const now = sel ? sel.id : '';
    $('.panel').dataset.k = now; if (now === was) $('.panel').scrollTop = keep;
    if (key) { const el = document.querySelector(`[data-key="${CSS.escape(key)}"]`); if (el) el.focus({ preventScroll: true }); }
    lastDice = {}; me.dice.forEach((d) => { lastDice[d.id] = d.v; });
    modal(); runBot();
  }

  // ------------------------------------------------------------ input
  const ON = {
    card(el) {
      const id = el.dataset.id, q = G.pending[0];
      if (q && myTurn()) { if (aimable().includes(id)) { if (q.t === 'react') { aim = id; render(); } else act({ type: 'choose', id }); } return; }
      if (sel && sel.id !== id && aimable().includes(id)) { aim = aim === id ? null : id; render(); return; }
      const z = zonesFor(id);
      if (!sel || sel.id !== id) { clear(); sel = { id, zone: z[0] || 'none' }; }
      render();
    },
    zone(el) { if (sel && sel.zone !== el.dataset.zone) { sel.zone = el.dataset.zone; clear(); render(); } },
    target(el) { aim = el.dataset.id || null; render(); },
    reactor(el) { aim = el.dataset.id; render(); },
    pick(el) { act({ type: 'choose', id: el.dataset.id }); },
    cube(el) { cubes = Math.max(0, Math.min(actor().tokens.attack, cubes + +el.dataset.n)); render(); },
    die(el) {
      const id = +el.dataset.die, q = G.pending[0];
      if (!myTurn()) return;
      if (q) {
        if (!['payTime', 'set', 'reroll', 'exchange', 'react'].includes(q.t)) return;
        if (q.t === 'payTime') { act({ type: 'choose', die: id }); return; }
        if (q.t === 'set') { picked = [id]; render(); return; }
      } else if (!sel) { say('Choose a card first, then place dice on it.'); return; }
      picked = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id];
      render();
    },
    val(el) { act({ type: 'choose', ...(picked.length ? { die: picked[0] } : {}), value: +el.dataset.v }); },
    gain(el) { act({ type: 'choose', color: el.dataset.c }); },
    choose() { act({ type: 'choose', dice: picked, ...(aim ? { id: aim } : {}) }); },
    skip() { act({ type: 'choose', skip: true }); },
    go() { act(action()); },
    clear() { clear(); render(); },
    close() { sel = null; clear(); render(); },
    suggest() {
      const a = action(), b = Bot.suggest(G, a.type, a.id, a.track);
      if (b) { picked = b.dice || []; aim = b.target || b.strike || null; cubes = b.cubes || 0; render(); } else { const m = $('.panel .msg'); if (m) { m.className = 'msg bad'; m.textContent = 'Nothing legal with your dice right now.'; } }
    },
    undo() { G = JSON.parse(undo); undo = null; clear(); if (sel) { const z = zonesFor(sel.id); sel = z.length ? { id: sel.id, zone: z[0] } : null; } store.save(); render(); },
    next() { act({ type: 'nextPhase' }); },
    end() { act({ type: 'endTurn' }); },
    report() { G.reports.shift(); G.status === 'over' && !G.reports.length ? store.clear() : store.save(); render(); },
    rules() { sheet = 'rules'; modal(); }, log() { sheet = 'log'; modal(); },
    new() { if (G.status === 'over') { home(); modal(); } else { sheet = 'new'; modal(); } },
    home() { sheet = null; home(); modal(); },
    shut() { sheet = null; modal(); runBot(); },
    resume() { G = store.load(); render(); },
    story() { story(); },
    beat() { if (beat < TALE.length - 1) { beat++; tell(); } else ON.leave(); },
    leave() { try { localStorage.setItem(SEEN, '1'); } catch (e) { /* storage may be blocked */ } home(); },
  };
  document.addEventListener('click', (e) => { const el = e.target.closest('[data-act]'); if (el && !el.disabled && ON[el.dataset.act]) ON[el.dataset.act](el); });
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role=button]')) { e.preventDefault(); e.target.click(); }
    if (beat >= 0 && e.key === 'ArrowRight') ON.beat();
    if (beat > 0 && e.key === 'ArrowLeft') { beat--; tell(); }
    if (beat >= 0 && e.key === 'Escape') { ON.leave(); return; }
    if (e.key === 'Escape') { if (sheet) ON.shut(); else if (G && sel && !G.reports.length) ON.close(); }
  });
  document.addEventListener('change', (e) => { if (e.target.name === 'mode') $('#p2').hidden = e.target.value !== 'two'; });
  document.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target), two = f.get('mode') === 'two';
    G = E.newGame({ players: [{ name: f.get('a').trim() || 'Player 1' }, { name: two ? f.get('b').trim() || 'Player 2' : 'Computer', bot: !two }] });
    sel = null; clear(); undo = null; doing = ''; lastDice = {}; store.save(); render();
  });

  window.Cardice = { get state() { return G; } }; // handy in the console while designing
  let seen = false; try { seen = !!localStorage.getItem(SEEN); } catch (e) { /* same */ }
  if (seen) home(); else story();
})();
