/* Interface. Asks Engine.check whether something is legal; never decides by itself. */
(function () {
  const E = window.Engine, T = window.Tutorial, Bot = window.Bot, V = window.View, CFG = window.CONFIG;
  const { byId, FACTIONS, AGE_BONUSES } = window.DATA;
  const { ic, esc, die } = V;
  const $ = (s) => document.querySelector(s);
  const SAVE = 'cardice-save-v10';

  let G = null;                 // game state
  let sel = null;               // { id, zone }
  let picked = [];              // dice ids, in the order clicked
  let trade = null;             // a free action waiting for a colour or a die
  let hint = null;              // what Suggest shows: { key, at, list, i }
  let aim = null;               // rival card chosen for an attack or a spell strike, or own card to replace
  let sheet = null;             // 'learn' | 'rules' | 'cards' | 'log' | 'new' | 'credits'
  let page = 0, cat = { tab: 'knight', age: 0, pick: null }, listTop = 0; // what is open in How to play and in the catalog
  let pile = { tab: 'all', open: false }; // the discard pile: which cards are shown, and whether it has opened for this choice
  let undo = null;              // snapshot before the last action that rolled nothing
  let lastDice = {};            // for the roll animation
  let timer = null, doing = '';
  // online play (js/net.js): { host, seat, code, me, friend, S: the host's own copy of the game, seq: its version, lobby: what the waiting screen shows }
  let online = null;

  const store = {
    save() { if (T.on) return; const s = online ? (online.host ? online.S : null) : G; if (s) try { localStorage.setItem(SAVE, JSON.stringify(s)); } catch (e) { /* storage may be blocked */ } }, // online, only the host keeps the game
    load() { try { return JSON.parse(localStorage.getItem(SAVE)); } catch (e) { return null; } },
    clear() { if (T.on) return; try { localStorage.removeItem(SAVE); } catch (e) { /* same */ } },
  };

  // who has to decide now: usually the current player, but a rival may react
  const actor = () => G.players[G.pending.length ? G.pending[0].p : G.current];
  // whose board is at the bottom: the human, or whoever decides
  const bottom = () => { if (T.on) return G.players[0]; if (online) return G.players[online.seat]; return G.players.some((p) => p.bot) ? G.players.find((p) => !p.bot) : actor(); };
  // the rivals, clockwise from the board at the bottom; with several, one of their boards is shown at the top
  const others = () => { const i = bottom().index, n = G.players.length; return G.players.map((_, k) => G.players[(i + 1 + k) % n]).slice(0, n - 1); };
  let view = 0, viewKey = '';
  function topPlayer() {
    const os = others(), me = bottom(), key = `${G.age}.${G.round}.${G.current}.${me.index}`, hit = aim && myTurn() ? E.victim(G, actor(), aim) : null;
    if (key !== viewKey) { viewKey = key; if (G.current !== me.index) view = G.current; } // follow whoever is playing
    return os.find((p) => p === hit) || os.find((p) => p.index === view) || os.find((p) => !p.out) || os[0];
  }
  // every player has a crest too, not only a colour: sun, moon, tower and leaf
  const SIGN = [
    '<circle cx="12" cy="12.5" r="3.8"/><path d="M12 4.3v3M12 17.7v3M3.8 12.5h3M17.2 12.5h3M6.2 6.7l2.1 2.1M15.7 16.2l2.1 2.1M17.8 6.7l-2.1 2.1M8.3 16.2l-2.1 2.1" stroke="#fff" stroke-width="1.9" stroke-linecap="round"/>',
    '<path d="M14.8 5a7.6 7.6 0 1 0 4.2 11.8A6.6 6.6 0 0 1 14.8 5Z"/>',
    '<path d="M6.5 5h2.6v2h1.7V5h2.4v2h1.7V5h2.6v5l-1.7 1.5V18h1.2v2.5H7V18h1.2v-6.5L6.5 10Z"/>',
    '<path d="M12 4c5 3.5 6.5 8 0 13.5C5.5 12 7 7.5 12 4Z"/><path d="M12 9v12" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>',
  ];
  const crest = (p) => `<svg class="crest" viewBox="0 0 24 28" style="${color(p)}" aria-hidden="true"><path class="shield" d="M1.5 1.5h21V14c0 6-4.5 9.8-10.5 12.5C6 23.8 1.5 20 1.5 14Z"/><g fill="#fff">${SIGN[p.index % 4]}</g></svg>`;
  // the marker on the Glory track: a thick disc seen a little from above, with the emblem on its face
  const disc = (p) => `<svg class="disc" viewBox="0 0 44 40" aria-hidden="true"><path class="side" d="M2 16v8.5a20 13.5 0 0 0 40 0V16Z"/><path class="ribs" d="M7 25v7.5M13 28.8v7.7M22 30.5v7.5M31 28.8v7.7M37 25v7.5"/><ellipse class="face" cx="22" cy="16" rx="20" ry="13.5"/><ellipse class="ring" cx="22" cy="16" rx="16.8" ry="11"/><path class="shine" d="M5 13A18 12 0 0 1 30 4.5A26 18 0 0 0 5 13Z"/><g fill="#fff" transform="translate(22 16.2) scale(1.4 1.02) translate(-12 -12.5)">${SIGN[p.index % 4]}</g></svg>`;
  const NTH = ['first', 'second', 'third', 'fourth'];
  const myTurn = () => G.status === 'playing' && (online ? actor().index === online.seat : !actor().bot) && !G.reports.length;
  const color = (p) => `--pc:var(--p${p.index})`;
  const clear = () => { picked = []; aim = null; trade = null; hint = null; };

  const casting = () => !!sel && G.phase === 3 && sel.zone.startsWith('track') && hands(sel.id, +sel.zone.slice(-1)); // this spell attacks
  const hands = (id, k) => { // a yellow hand is still free on this action
    const u = E.unitOf(actor(), id), at = u ? E.firstFree(u.tracks[k]) : 0;
    const t = byId[id].tracks[k], end = (i) => (t.groups.find((g) => i >= g.from && i <= g.to) || { to: i }).to; // a gained die may lie on the hand already: it attacks when its group is complete
    return t.slots.some((s, i) => end(i) >= at && s.fx.some((f) => f.t === 'break' && f.c === 'ward'));
  };

  // the only possible target of an attack or a spell, if there is just one
  function sole() {
    if (!sel || !(sel.zone === 'attack' || casting())) return null;
    const list = E.aims(G, actor(), sel.zone === 'attack' ? 'attack' : 'spell');
    return list.length === 1 ? list[0] : null;
  }

  // summoning into a full area: one of your cards there must make room
  const replacing = () => !!sel && sel.zone === 'summon' && myTurn() && E.full(actor(), sel.id);
  const rivals = () => actor().units.filter((u) => E.area(u.id) === E.area(sel.id));
  function action() {
    if (!sel) return null;
    if (sel.zone === 'attack') return { type: 'attack', id: sel.id, target: aim };
    if (sel.zone === 'summon') return { type: 'summon', id: sel.id, dice: picked, ...(replacing() && aim ? { replace: aim } : {}) };
    const t = sel.zone.startsWith('track');
    return { type: t ? 'activate' : sel.zone, id: sel.id, dice: picked, ...(t ? { track: +sel.zone.slice(-1), ...(aim ? { strike: aim } : {}) } : {}) };
  }
  function zonesFor(id) {
    const p = bottom(), u = E.unitOf(p, id);
    if (p.index !== G.current) return [];
    if (G.phase === 1) return G.market.includes(id) ? [E.canRecruit(G) && 'recruit', E.canReserve(G) && byId[id].reserve && 'reserve'].filter(Boolean) : p.reserved.includes(id) ? ['recruit'] : [];
    if (G.phase === 2) return p.hand.includes(id) ? ['summon'] : [];
    if (u && G.phase === 3) return byId[id].tracks.map((_, i) => 'track' + i);
    if (u && G.phase === 4) return E.attackOf(u) ? ['attack'] : [];
    return [];
  }
  const zoneName = (id, z) => ({ recruit: 'Recruit', reserve: 'Reserve', summon: 'Summon', attack: 'Attack' }[z] || byId[id].tracks[+z.slice(-1)].kind.map(E.kindName).join(' + '));

  // ------------------------------------------------------------ doing things
  function act(a) {
    if (online) return move(a);
    if (T.on && !T.may(a)) return false; // a lesson accepts only its own move
    const shot = Fx.snap(), before = JSON.stringify(G), who = G.current, mine = bottom().index, bot = actor().bot;
    const r = E.apply(G, a); if (bot) G.reports = quiet(G.reports);
    if (!r.ok) { say(r.error); Fx.sound('error'); return false; }
    undo = !bot && (!T.on || T.free) && JSON.parse(before).rng === G.rng && G.current === who && actor().index === mine && !['endTurn', 'attack'].includes(a.type) && !(r.plan && r.plan.strike) && !G.reports.length ? before : null;
    clear(); doing = '';
    if (sel && !zonesFor(sel.id).includes(sel.zone)) { const z = zonesFor(sel.id); sel = z.length && a.type !== 'endTurn' ? { id: sel.id, zone: z[0] } : null; }
    if (a.type === 'endTurn' || a.type === 'nextPhase') sel = null;
    if (G.status === 'playing' && bottom().index !== mine) { sel = null; say(`${actor().name}, your turn.`); }
    G.status === 'over' && !G.reports.length ? store.clear() : store.save();
    render();
    Fx.play(shot, JSON.parse(before), G, bottom().index !== mine);
    if (!bot) tellReceipt(JSON.parse(before).receipt, mine);
    if (T.on) T.did(a);
    return true;
  }
  function say(t) { $('#live').textContent = t; }

  // with several rivals, a battle between two others is only a short notice, not a window to close
  function quiet(reports) {
    if (G.players.length < 3 || !(online || G.players.some((p) => p.bot))) return reports;
    const me = bottom().index;
    return reports.filter((r) => {
      if (r.type !== 'battle' || r.by === me || r.foe === me) return true;
      const by = G.players[r.by].name, foe = G.players[r.foe].name, A = shortName(r.from);
      note(r.target.startsWith('player') ? `${by}: ${A} takes ${r.lost} Strength from ${foe}.` : `${by}: ${A} against ${shortName(r.target)} of ${foe}. ${r.dead && r.fell ? 'Both are defeated.' : r.dead ? `${shortName(r.target)} is defeated.` : r.fell ? `${A} is defeated.` : 'Both hold.'}`);
      return false;
    });
  }

  // ------------------------------------------------------------ online play
  // online.seats: [{ name, id }], the host first; id is the friend's connection, null while they are away
  let noteTimer = 0;
  function note(t) { // a short notice that everyone can see, also read aloud
    say(t); let el = $('#toast'); if (!el) { el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = t; el.className = 'on'; clearTimeout(noteTimer); noteTimer = setTimeout(() => { el.className = ''; }, 6000);
  }
  // dice that arrive without a question, and benefits that nothing could take, are always named
  function tellReceipt(old, me) {
    const r = G.receipt; if (!r || r.p !== me || !byId[r.src]) return;
    const was = old && old.p === r.p && old.src === r.src ? old : { got: '', lost: [] }, got = r.got.slice(was.got.length), lost = r.lost.slice(was.lost.length);
    const parts = [got ? `${V.diceWord(got)} added to your free pool.` : '', lost.length ? `Nothing can use: ${V.sayAll(lost).join(', ')}.` : ''].filter(Boolean);
    if (parts.length) note(`${shortName(r.src)}: ${parts.join(' ')}`);
  }
  // a move: checked here first for a quick answer, then the host applies it to its own copy and sends the game to both screens
  function move(a) {
    if (!myTurn()) return false;
    const r = E.check(G, a);
    if (!r.ok) { note(r.error); Fx.sound('error'); return false; }
    clear(); doing = 'Sending your move…';
    if (online.host) hostMove(online.seat, a);
    else if (!Net.send({ t: 'move', a })) { doing = ''; note('You are not connected to the host. Go back to the start page and choose Rejoin.'); Fx.sound('error'); render(); return false; }
    else render();
    return true;
  }
  function hostMove(seat, a) {
    const S = online.S, who = S.pending.length ? S.pending[0].p : S.current;
    const no = (msg) => { if (seat === online.seat) { doing = ''; note(msg); Fx.sound('error'); render(); } else Net.send({ t: 'error', msg }, online.seats[seat].id); };
    if (who !== seat) { no('It is not your move.'); return; }
    S.reports = []; // battle windows go to each screen once; each player closes their own
    const r = E.apply(S, a);
    if (!r.ok) { no(r.error); return; }
    publish();
  }
  function publish(fresh, only) { // to every friend, or to the one who has just come back
    if (!fresh) online.seq++;
    const g = JSON.stringify(online.S);
    store.save();
    online.seats.forEach((x, seat) => { if (seat && x.id !== null && (only === undefined || only === seat)) Net.send({ t: 'state', seq: online.seq, g, seat, fresh: !!fresh }, x.id); });
    if (!fresh) adopt(g, online.seq);
  }
  // show a game that came from the host (or from this host's own copy)
  function adopt(g, seq, fresh) {
    const s = JSON.parse(g), before = G, shot = before ? Fx.snap() : null, was = before && myTurn();
    const known = online.got && seq <= online.got; online.got = Math.max(online.got || 0, seq);
    s.reports = fresh || !before ? [] : before.reports.concat(known ? [] : s.reports);
    G = s; if (!fresh && before) G.reports = quiet(G.reports); undo = null; clear(); doing = ''; lastDice = lastDice || {};
    if (sel && !zonesFor(sel.id).includes(sel.zone)) { const z = zonesFor(sel.id); sel = z.length ? { id: sel.id, zone: z[0] } : null; }
    if (!myTurn() && !G.reports.length) sel = null;
    if (G.status === 'over' && !online.host) Net.forget();
    render();
    if (before) Fx.play(shot, before, G, false);
    if (before && !fresh) tellReceipt(before.receipt, online.seat);
    if (!was && myTurn()) { note(`${bottom().name}, your turn.`); Fx.sound('page'); }
  }
  function onHost(e) {
    if (!online || !online.host) return;
    if (e.t === 'open') { online.code = e.code; if (online.S) { online.S.online = { code: e.code }; store.save(); if (online.reopen) note(`Room ${e.code} is open again: your friends can rejoin.`); online.reopen = false; render(); } else lobby(); }
    if (e.t === 'joined') {
      const seat = online.seats.findIndex((x, i) => i && x.name === e.name), refuse = (msg) => Net.refuse(e.id, msg);
      if (online.S) { // a friend coming back
        if (seat < 0) { refuse(`This game has begun, with ${online.seats.slice(1).map((x) => x.name).join(', ')}. Join with the same name as before.`); return; }
        const old = online.seats[seat].id; online.seats[seat].id = e.id; if (old !== null && old !== e.id) Net.drop(old);
        publish(true, seat); note(`${e.name} is back online.`); render();
      } else if (e.name === online.me || seat > 0) refuse(`Somebody in this room is already called ${e.name}. Choose another name.`);
      else if (online.seats.length >= online.count) refuse('This room is full.');
      else { online.seats.push({ name: e.name, id: e.id }); lobby(); tellLobby(); }
    }
    const from = online.seats.findIndex((x, i) => i && x.id === e.id);
    if (e.t === 'left' && from > 0) { if (online.S) { online.seats[from].id = null; note(`${online.seats[from].name} lost the connection. They can rejoin with room code ${online.code} and the same name.`); render(); } else { online.seats.splice(from, 1); lobby(); tellLobby(); } }
    if (e.t === 'data' && e.d.t === 'move' && online.S && from > 0) hostMove(from, e.d.a);
    if (e.t === 'error') { if (online.S) note(e.msg); else { online.lobby = e.msg; lobby(); } }
  }
  const tellLobby = () => online.seats.forEach((x, seat) => { if (seat) Net.send({ t: 'lobby', names: online.seats.map((y) => y.name), count: online.count, seat }, x.id); });
  function onGuest(e) {
    if (!online || online.host) return;
    if (e.t === 'connected') { online.lobby = null; if (!G) lobby(); }
    if (e.t === 'retry' && !G) { online.lobby = null; $('#app .lob-wait') && ($('#app .lob-wait').textContent = `Looking for room ${online.code}… (try ${e.n + 1})`); }
    if (e.t === 'data' && e.d.t === 'state' && typeof e.d.g === 'string') { online.seat = e.d.seat || 1; adopt(e.d.g, e.d.seq, e.d.fresh); }
    if (e.t === 'data' && e.d.t === 'lobby' && Array.isArray(e.d.names) && !G) { online.seat = +e.d.seat || 1; online.names = e.d.names.map(String); online.count = +e.d.count || 2; lobby(); }
    if (e.t === 'data' && e.d.t === 'error') { if (e.d.full) { Net.leave(); online.lobby = e.d.msg; online.joinForm = true; lobby(); return; } doing = ''; note(e.d.msg); Fx.sound('error'); render(); }
    if (e.t === 'left') { const code = online.code; Net.leave(); online = null; home(); note(`The connection to the host was lost. Choose Rejoin room ${code} when they are back.`); }
    if (e.t === 'error') { if (G) { note(e.msg); return; } Net.leave(); online.lobby = e.msg; online.joinForm = true; lobby(); }
  }
  const seatList = (names, n, you) => `<ul class="seats">${Array.from({ length: n }, (_, i) => `<li style="--pc:var(--p${i})">${names[i] ? `<b>${esc(names[i])}</b><small>${i === you ? 'you' : i ? 'joined' : 'opened the room'}</small>` : '<i>waiting for a friend…</i>'}</li>`).join('')}</ul>`;
  // the waiting screens: the host's room, joining, and waiting for the host to start
  function lobby() {
    lookOf();
    G = null; const o = online, L = (t) => `<main class="home"><div class="hero" role="img" aria-label="Cardice: Ages of Power"></div><div class="sheet menu lobby">${t}</div></main>`;
    const err = o.lobby ? `<p class="lob-err" role="alert">${esc(o.lobby)}</p>` : '';
    if (o.joinForm) {
      $('#app').innerHTML = L(`<p class="orn"><span>Join a friend's game</span></p>${err}<p class="why">Type the room code your friend sent you, and your name.</p>
        <form class="names" id="joinf"><label class="field"><span>Room code</span><input name="code" maxlength="6" autocomplete="off" class="code" value="${esc(o.code || '')}" placeholder="ABC234"></label><label class="field"><span>Your name</span><input name="name" maxlength="16" value="${esc(o.me || '')}" placeholder="Your name"></label></form>
        <div class="go"><button type="button" class="btn resume" data-act="home">Back</button><button type="submit" form="joinf" class="btn main begin"><span>Join the game</span></button></div>`);
      const c = $('#joinf [name=code]'); if (c && !c.value) c.focus();
      return;
    }
    if (!o.host) { $('#app').innerHTML = L(`<p class="orn"><span>Room ${esc(o.code)}</span></p>${err}<p class="lob-wait">${Net.linked ? `You are in, as <b>${esc(o.me)}</b>. Waiting for your friend to begin the game…` : 'Connecting to your friend…'}</p>${Net.linked && o.names ? seatList(o.names, o.count, o.seat) : ''}<div class="go"><button type="button" class="btn resume" data-act="netLeave">Leave</button></div>`); return; }
    const open = !!o.code;
    $('#app').innerHTML = L(`<p class="orn"><span>Online game</span></p>${err}
      ${open ? `<p class="why">Send this room code to ${o.count > 2 ? `up to ${['', 'one friend', 'two friends', 'three friends'][o.count - 1]}` : 'your friend'}. They open Cardice, choose <b>Join a friend's game</b> and type it in.</p><button type="button" class="roomcode" data-act="copyCode" title="Click to copy">${o.code}</button>` : err ? '' : '<p class="lob-wait">Opening the room…</p>'}
      ${seatList(o.seats.map((x) => x.name), o.count, 0)}
      <div class="go"><button type="button" class="btn resume" data-act="netLeave">Cancel</button><button type="button" class="btn main begin" data-act="netStart" ${o.seats.length > 1 && open ? '' : 'disabled'}><span>${o.seats.length > 1 && o.seats.length < o.count ? `Begin with ${o.seats.length} players` : 'Begin the First Age'}</span></button></div>`);
  }
  function hostStart() {
    const o = online, S = E.newGame({ players: o.seats.map((x) => ({ name: x.name })) });
    S.online = { code: o.code }; o.S = S; o.seq = 0; o.got = 0;
    sel = null; clear(); undo = null; doing = ''; lastDice = {};
    publish(true); adopt(JSON.stringify(S), 0, true);
    Fx.sound('shuffle');
  }

  function runBot() {
    clearTimeout(timer);
    if (T.on || !G || G.status !== 'playing' || !actor().bot || G.reports.length || sheet) return;
    timer = setTimeout(() => {
      const n = G.log.length, a = Bot.next(G);
      act(a);
      const l = G.log.slice(n).filter((x) => x.p !== null).pop();
      if (l) { doing = `${G.players[l.p].name} ${l.text}`; const el = $('.path .doing'); if (el) el.textContent = doing; }
    }, (G.pending.length ? 250 : 800) / [1, 1, 1.5, 2][G.players.filter((p) => p.bot && !p.out).length]); // several computers play faster, so you wait less
  }

  // ------------------------------------------------------------ pieces
  const gloryStat = (p) => { const n = G.status === 'playing' && E.promised(G, p), tip = n ? E.ageGlory(G, p).filter((x) => x[1]).map((x) => `${x[0]} ${x[1]}`).join(', ') : ''; return `<span class="stat" title="${tip && `If Age ${'I'.repeat(G.age)} ended now: ${tip}`}"><span data-stat="g${p.index}">${ic('laurel')}${p.glory}</span> <small>Glory${n ? `, +${n} if the ${G.age === CFG.ages ? 'game' : 'Age'} ended now` : ''}</small></span>`; };
  const strengthStat = (p) => `<span class="stat ${p.strength < 5 ? 'low' : ''}" title="With 0 Strength a player loses the game"><span data-stat="s${p.index}">${ic('fist')}${p.strength}</span> <small>Strength</small></span>`;

  // cards a click would choose right now
  function aimable() {
    if (!myTurn()) return [];
    const q = G.pending[0], me = actor();
    if (q) return q.t === 'time' ? E.timeable(me).map((u) => u.id) : q.t === 'add' ? E.addable(me, q.c).map((u) => u.id) : q.t === 'refresh' ? E.refreshable(me).map((u) => u.id) : q.t === 'break' ? E.breakable(G, me, q.c).map((u) => u.id) : q.t === 'react' ? E.reactions(G, me).map((r) => r.unit.id) : [];
    if (sel && sel.zone === 'attack') return E.targets(G, me, 'attack').map((u) => u.id);
    if (replacing()) return rivals().map((u) => u.id);
    if (casting()) return E.targets(G, me, 'spell').map((u) => u.id);
    return [];
  }

  let readyIds = []; // cards that can do something in this step
  function findReady() {
    const p = bottom();
    if (!myTurn() || G.pending.length) return [];
    return [[], [...p.reserved, ...G.market], p.hand, p.units.map((u) => u.id), p.units.map((u) => u.id), []][G.phase].filter((id) => Bot.ready(G, id));
  }

  const keptOf = (id) => { const p = G.players.find((q) => q.reserved.includes(id)); return p && p.kept ? p.kept[id] : undefined; };
  function cardBtn(id, o = {}) {
    const c = byId[id], can = o.unit && aimable().includes(id), lit = readyIds.includes(id);
    return `<div class="pickcard ${sel && sel.id === id ? 'sel' : ''} ${can ? 'aim' : lit ? 'ready' : ''} ${aim === id ? 'aimed' : ''} ${o.cls || ''}" role="button" tabindex="0" data-act="card" data-id="${id}" data-key="c${id}" aria-label="${esc(c.name)}, ${FACTIONS[c.faction].one}${o.unit ? `, ${o.unit.summon.length} dice left` : `, summon value ${c.summonValue}`}">${o.brief ? foeCard(o.unit) : o.unit ? V.strip(id, o) : V.card(id, { kept: keptOf(id) })}</div>`;
  }
  const isBack = (u) => E.BACK.includes(byId[u.id].faction);
  const unitCards = (us) => us.map((u) => cardBtn(u.id, { unit: u })).join('');
  const shortName = (id) => byId[id].name.replace(/ (the|of|Master|Keeper|Herald|Guardian) .*/, '');
  const chip = (id, note) => `<button class="chip" style="--f:${FACTIONS[byId[id].faction].color}" data-act="card" data-id="${id}" data-key="h${id}">${ic(byId[id].faction)}${esc(shortName(id))} (${note})</button>`;
  const retiredBy = (p, a) => p.retired.filter((id) => p.retiredIn[id] === a);

  // dice in the free pool: blank until their owner's Prepare step
  const waiting = (p) => E.COLORS.map((c) => { const n = p.free.filter((d) => d.c === c).length; return n ? `<span>${`<span class="die d-${c} wait"></span>`.repeat(n)}</span>` : ''; }).join('');
  const freePool = (p) => `<div class="freepool" data-pool="${p.index}" title="Returned and gained dice wait here until the next Prepare step"><b>Free pool</b><span class="fdice">${waiting(p) || '<i>Empty</i>'}</span><small>${p.free.length ? `${count(p.free.length)}, rolled in ${G.phase === 0 && G.current === p.index ? 'this' : 'the next'} Prepare` : 'Returned and gained dice wait here'}</small></div>`;

  // the compact view (the switch in the top line; a wide window only): the whole table is one picture of a fixed height, made larger or smaller to fit (see .fit in css/theme.css)
  const wide = window.matchMedia('(min-width:1200px)'), fitting = () => compact && wide.matches;
  let compact = false; try { compact = localStorage.getItem('cardice-view') === 'compact'; } catch (e) { /* no storage: the standard view */ }
  function fitTable() {
    const W = document.documentElement.clientWidth, H = Math.max(600, window.innerHeight), side = Math.round(Math.max(322, Math.min(370, W * 0.215))), room = W - side - 58;
    let z = Math.min(1.4, (H - 76) / 890, room / 1290); const set = (k, v) => document.documentElement.style.setProperty(k, v);
    if (room / z < 1420) z = Math.min(z, (H - 76) / 970); // the hand lies under the cards in play then, and needs more height
    set('--z', z); set('--side', side + 'px'); set('--sw', room / z + 'px'); set('--sh', (H - 76) / z + 'px');
    document.documentElement.classList.toggle('slim', room / z < 1420); // no room for the retired cards beside the others
  }
  window.addEventListener('resize', () => { if (G) fitTable(); });
  wide.addEventListener('change', () => { if (G) render(); });

  function mainBoard() {
    const cells = [];
    // the Glory track: 100 spaces around the board, so that every space is about square: 32 across and 20 down, or 42 and 10 on the wide board
    const C = fitting() ? 42 : 32, R = fitting() ? 10 : 20, N = 2 * (C + R) - 4;
    for (let i = 0; i < N; i++) {
      const [r, c] = i < C ? [1, i + 1] : i < C + R - 1 ? [i - C + 2, C] : i < 2 * C + R - 2 ? [R, 2 * C + R - 2 - i] : [N - i + 1, 1];
      const here = E.track(G).filter((p) => Math.max(0, p.glory) % N === i).reverse(); // the bottom disc first
      const mk = here.map((p, k) => `<span data-mk="${p.index}" class="mk" style="${color(p)};--k:${k}" title="${esc(p.name)}: ${p.glory} Glory${here.length > 1 ? `. From the top: ${here.slice().reverse().map((x) => esc(x.name)).join(', ')}. The top disc comes first in the player order` : ''}">${disc(p)}${p.glory < 0 ? `<b>−${-p.glory}</b>` : p.glory >= N ? `<b>×${Math.floor(p.glory / N)}</b>` : ''}</span>`).join('');
      cells.push(`<span class="gc ${i % 5 ? '' : 'five'}" style="grid-area:${r}/${c}">${i % 5 === 0 ? V.laurel(i) : ''}${mk}</span>`);
    }
    const market = Array.from({ length: CFG.cardsPerRound }, (_, i) => {
      const id = marketSlots[i];
      if (id && G.market.includes(id)) return cardBtn(id);
      return '<div class="space"></div>';
    }).join('');
    const rounds = Array.from({ length: CFG.roundsPerAge }, (_, i) => {
      const n = i + 1;
      const deal = CFG.ageCardRounds.includes(n); // a new Age Fate is dealt at the start of this round
      return `<span class="rd ${n < G.round ? 'done' : n === G.round ? 'now' : ''} ${deal ? 'deal' : ''}" title="Round ${n}${deal ? ': a new Age Fate is dealt' : ''}">${n}</span>`;
    }).join('');
    const ages = `<ol class="agenow" aria-label="Age">${[1, 2, 3].map((a) => `<li class="${a === G.age ? 'now' : a < G.age ? 'done' : ''}" ${a === G.age ? 'aria-current="true"' : ''} title="Age ${'I'.repeat(a)} – ${CFG.ageNames[a]}"><small>Age</small>${'I'.repeat(a)}</li>`).join('')}</ol>${CFG.ageCardRounds.map((r, i) => {
      const b = G.bonuses[i], w = b && b.claimed;
      if (!b) return `<div class="fateback"><b>Age Fate</b><span>Dealt in round ${r}</span></div>`;
      return `<div class="fateslot" data-age="${b.card}">${Guide.ageCard(b.card, G.age, { small: true, won: w !== null ? { style: color(G.players[w]), text: `Won by ${esc(G.players[w].name)}` } : null })}</div>`;
    }).join('')}`;
    return `<section class="mb" aria-label="Main board">${cells.join('')}<div class="inner">
      <div class="market">${market}</div>
      <div class="mid"><div class="rounds"><b>Round ${G.round}</b>${rounds}${turnOrder()}</div><div class="deck" title="Cards left in this Age">${G.deck.length} in deck<button class="lnk" data-act="pile" data-key="pile" title="Cards nobody took. Mages, Beasts, Alchemists and Warlords bring some of them back. Click to look at them">${G.discard.length} discarded</button></div></div>
      <div class="fates">${ages}</div></div></section>`;
  }
  const line = (id) => AGE_BONUSES.find((y) => y.id === id);
  // the free actions, printed on the player board
  const TRADES = [['strength', 'Glory', 'Strength'], ['die', 'Strength', 'a die in your free pool'], ['card', 'card from your hand', 'dice in your free pool']].filter(([k]) => CFG.trade[k]);
  const anyDie = (n = 1) => V.mini('*', n); // the grey die of the cards: n dice of any colour
  function canTrade(kind) { // null, or why not
    const tries = kind === 'strength' ? [{}] : kind === 'card' ? [{ id: G.players[G.current].hand[0] }] : E.COLORS.map((color) => ({ color }));
    const rs = tries.map((o) => E.check(G, { type: 'trade', kind, ...o }));
    return rs.some((r) => r.ok) ? null : rs[0].error;
  }
  function tradeRow(p, k0 = 'tr') {
    const on = myTurn() && !G.pending.length && G.current === p.index, t = CFG.trade;
    const n = (k, pic) => `<span>${k}${pic}</span>`, face = { strength: [n(t.strength, ic('laurel')), n(1, ic('fist'))], die: [n(t.die, ic('fist')), anyDie()], card: [1, 2, 3].map((a) => `<span class="toss"><span class="cardpic">${'I'.repeat(a)}</span><i>→</i>${anyDie(a * t.card)}</span>`) };
    return `<div class="trades" role="group" aria-label="Free actions"><b>Free actions <small>${CFG.tradesPerTurn ? 'each once per turn' : 'as often as you like'}</small></b>${TRADES.map(([k, a, b]) => { const why = on ? canTrade(k) : 'On your own turn only.', name = k === 'card' ? `Discard 1 card from your hand, get ${CFG.trade.card} ${CFG.trade.card > 1 ? 'dice' : 'die'} for each Age of the card, in the colours of its cost, into your free pool` : `Pay ${t[k]} ${a}, get ${k === 'strength' ? '1 ' : ''}${b}`; return `<button class="btn trade" data-act="trade" data-kind="${k}" data-key="${k0}${k}" aria-pressed="${trade === k}" aria-label="${name}" title="${name}${why ? '. ' + why : ''}" ${why ? 'disabled' : ''}>${k === 'card' ? face[k].join('') : `${face[k][0]}<i>→</i>${face[k][1]}`}</button>`; }).join('')}</div>`;
  }
  function tradePanel(p) {
    if (trade === 'card') return `<h2>Discard a card for dice</h2><p>Choose a card in your hand. You get ${CFG.trade.card === 1 ? '1 die' : `${CFG.trade.card} dice`} for each Age of the card, in the colours of its recruit cost. The dice wait in your free pool and are rolled in your ${G.phase ? 'next' : 'coming'} Prepare step.</p><div class="aims">${p.hand.map((id) => { const x = E.refund(byId[id]); return aimBtn('toss', { id }, `${count(x.n)} ${x.colors.map((c) => `<span class="die d-${c} wait mini" title="${E.COLOR_NAME[c]}"></span>`).join('')}`); }).join('')}</div><div class="acts"><button class="btn" data-act="close" data-key="close">Back</button></div>`;
    const body = `<p>Pay ${CFG.trade.die} Strength. Which colour do you want? The die waits in your free pool and is rolled in your ${G.phase ? 'next' : 'coming'} Prepare step.</p><div class="colors">${E.COLORS.map((c) => `<button class="btn ${c}" data-act="swap" data-c="${c}" data-key="sw${c}">${E.COLOR_NAME[c]}</button>`).join('')}</div>`;
    return `<h2>Buy a die</h2>${body}<div class="acts"><button class="btn" data-act="close" data-key="close">Back</button></div>`;
  }

  const { BADGE } = Guide;
  let marketSlots = [], marketKey = '';
  function trackMarket() { // cards keep their places when one is taken; a new card goes to the first empty place
    const key = `${G.age}.${G.round}`;
    if (key !== marketKey || !G.market.some((id) => marketSlots.includes(id))) { marketKey = key; marketSlots = G.market.slice(); }
    G.market.forEach((id) => { if (marketSlots.includes(id)) return; const free = marketSlots.findIndex((x) => !G.market.includes(x)); marketSlots[free < 0 ? marketSlots.length : free] = id; });
  }

  // can this die be clicked right now, and for what?
  function dieMode(d) {
    const q = G.pending[0];
    if (!myTurn()) return 'idle';
    if (q) {
      if (q.t === 'reroll' && q.n > 18) return 'no';
      if (q.t === 'set' || q.t === 'reroll') return E.fits(q.c, d) ? 'can' : 'no';
      if (q.t === 'react') return d.c === 'B' ? 'can' : 'no';
      return 'no';
    }
    if (trade) return 'no';
    if (sel && sel.zone === 'none') return 'no';
    if (sel && sel.zone === 'attack') return 'no';
    if (sel && sel.zone.startsWith('track')) return E.fits(byId[sel.id].abilityDice, d) ? 'ok' : 'no';
    return 'ok';
  }

  const poolDie = (d) => { const m = dieMode(d); return die(d, { act: m !== 'idle', picked: picked.includes(d.id), cls: `${m === 'can' ? 'can' : m === 'no' ? 'no' : ''} ${lastDice[d.id] !== d.v ? 'new' : ''}` }); };
  // the same dice again beside the chosen card, so everything needed is in one place
  const tray = (p) => `<div class="tray" aria-label="Your dice">${E.COLORS.map((c) => `<span>${p.dice.filter((d) => d.c === c).sort((a, b) => a.v - b.v || a.id - b.id).map((d) => poolDie(d).replace('data-key="', 'data-key="t')).join('')}</span>`).join('') || ''}${p.dice.length ? '' : 'You have no dice ready.'}</div>`;

  // laid out like PB.docx: fighters above, Workers and Engineers right, retired cards left, trophies below, hand underneath
  // the hidden side of a card in hand: only its Age shows
  const cardBack = (id) => `<div class="cardback a${byId[id].age}" role="img" aria-label="A card in hand, Age ${'I'.repeat(byId[id].age)}"><b>Cardice</b><i>${'I'.repeat(byId[id].age)}</i><small>Ages of Power</small></div>`;
  // who goes first, second and so on in this round, beside the round counter
  function turnOrder() {
    return `<ol class="order" aria-label="Player order in this round">${E.order(G).map((p, i) => { const now = p.index === G.current && G.status === 'playing', done = !now && i < G.turnOfRound; return `<li class="${now ? 'now' : done ? 'done' : ''} ${p.out ? 'out' : ''}" style="${color(p)}" ${now ? 'aria-current="true"' : ''} title="${esc(p.name)} goes ${NTH[i]} this round${p.out ? ', but is out of the game' : now ? ' and is playing now' : done ? ' and has played' : ''}">${crest(p)}<span class="sr">${esc(p.name)}</span></li>`; }).join('')}</ol>`;
  }
  // three or four players: every rival in short, and a click shows their board. In the compact view the chosen rival opens in the same line
  function rivalBar(top) {
    return `<nav class="rivals" aria-label="Your rivals">${others().map((p) => { if (fitting() && p === top) return rivalStrip(p); const n = (how) => p.units.filter((u) => E.guardOf(u, how)).length; return `<button class="rivaltab ${p === top ? 'on' : ''} ${p.out ? 'out' : ''} ${actor() === p && G.status === 'playing' ? 'acting' : ''}" style="${color(p)}" data-act="seat" data-n="${p.index}" data-key="seat${p.index}" aria-pressed="${p === top}">${crest(p)}<b>${esc(p.name)}</b>${p.out ? `<small>out of the game</small>${p.tally ? `<span title="Final score">${ic('laurel')}${p.tally.total}</span>` : ''}` : `<span data-stat="g${p.index}" title="Glory">${ic('laurel')}${p.glory}</span><span data-stat="s${p.index}" title="Strength">${ic('fist')}${p.strength}</span><span title="Cards with Attack">${ic('attack')}${p.units.filter((u) => E.attackOf(u)).length}</span><span title="Cards with Defense">${ic('defense')}${n('attack')}</span><span title="Cards with Ward">${ic('ward')}${n('spell')}</span>`}${actor() === p && G.status === 'playing' ? '<small>playing</small>' : ''}</button>`; }).join('')}</nav>`;
  }
  // the rival in short, for the table that fits on one screen; a click on the button shows the whole board
  function foeCard(u) {
    const v = [['attack', E.attackOf(u)], ['defense', E.guardOf(u, 'attack')], ['ward', E.guardOf(u, 'spell')]].filter((x) => x[1]);
    return `<span class="fc" style="--f:${FACTIONS[byId[u.id].faction].color}">${ic(byId[u.id].faction)}<b>${esc(shortName(u.id))}</b>${v.map(([k, n]) => `<span title="${V.cn[k]} ${n}">${ic(k)}${n}</span>`).join('')}<span title="Time dice left">${ic('hourglass')}${u.summon.length}</span></span>`;
  }
  function rivalStrip(p) {
    const mine = actor() === p && G.status === 'playing', units = [...p.units.filter((u) => !isBack(u)), ...p.units.filter(isBack)];
    return `<section class="seat foe brief ${mine ? 'mine' : ''} ${p.out ? 'gone' : ''}" style="${color(p)}" aria-label="${esc(p.name)}’s table">
      <div class="bhead"><p>${crest(p)}<span class="who">${esc(p.name)}</span>${p.out ? '<span class="tag">Out of the game</span>' : mine ? `<span class="tag">${G.current === p.index ? 'Playing' : 'May react'}</span>` : ''}</p><p>${gloryStat(p)}${strengthStat(p)}</p></div>
      <div class="bunits">${units.map((u) => cardBtn(u.id, { unit: u, brief: true })).join('') || '<p class="empty">No cards in play</p>'}</div>
      <div class="bdice" title="Dice this player can use now">${E.COLORS.map((c) => `<span>${p.dice.filter((d) => d.c === c).sort((a, b) => a.v - b.v).map((d) => die(d)).join('')}</span>`).join('')}</div>
      <div class="bmore"><span data-pool="${p.index}" title="Dice in the free pool, rolled in the next Prepare step">${anyDie(p.free.length)} free</span><span title="Cards in hand"><span class="cardpic"></span>${p.hand.length} in hand</span><button class="btn" data-act="foe" data-key="foe">Whole board</button></div></section>`;
  }
  // all players get the same board; a rival's (foe) shows its hand face down and its dice cannot be clicked
  function playerBoard(p, foe = false) {
    const mine = actor() === p && G.status === 'playing', you = !foe;
    const wells = E.COLORS.map((c) => {
      const all = p.dice.filter((d) => d.c === c).sort((a, b) => a.v - b.v || a.id - b.id);
      const out = E.owned(p, c) - all.length - p.free.filter((d) => d.c === c).length;
      return `<div class="well ${c}"><div class="row">${all.map(foe ? (d) => die(d) : poolDie).join('')}</div><span class="cnt">${all.length} ready${out ? `, ${out} on cards` : ''}, max ${p.maxDice[c]}</span></div>`;
    }).join('');
    const track = Array.from({ length: CFG.maxStrength }, (_, i) => { const n = i + 1; const gift = CFG.strengthDice.includes(n), got = gift && (p.marks || []).includes(n); return `<span class="${n === p.strength ? 'at' : n < p.strength ? 'fill' : ''} ${n % 10 ? '' : 'ten'} ${gift ? 'gift' : ''} ${got ? 'taken' : ''}" ${gift ? `title="${got ? 'This die is taken' : `The first time the Strength drops to ${n} or less: gain 1 die of any colour`}"` : ''}>${gift && (!got || n !== p.strength) ? anyDie() : n % 5 === 0 || n === p.strength ? n : ''}</span>`; }).join('');
    const front = p.units.filter((u) => !isBack(u)), eng = p.units.filter((u) => byId[u.id].faction === 'engineer'), wor = p.units.filter((u) => byId[u.id].faction === 'worker');
    const room = (a, n) => (CFG.spaces && CFG.spaces[a] ? `<small class="room ${n >= CFG.spaces[a] ? 'full' : ''}" title="Cards in play of the ${CFG.spaces[a]} spaces">${n}/${CFG.spaces[a]}</small>` : '');
    const side = (f, us, name) => `<div class="side"><h3>${ic(f)}${name}${room(f, us.length)}</h3>${unitCards(us) || '<p class="empty">None in play</p>'}</div>`;
    const turnTag = p.out ? 'Out of the game' : !mine ? '' : G.current !== p.index ? (you ? 'You may react' : 'May react') : `${you ? 'Your' : 'Their'} turn, ${NTH[G.turnOfRound]} this round`;
    const ages = [1, 2, 3].map((a) => `<div class="agebox" title="Cards that retired in Age ${'I'.repeat(a)}"><em>${'I'.repeat(a)}</em>${retiredBy(p, a).map(V.lower).join('')}</div>`).join('');
    const cards = (ids) => ids.map((id) => cardBtn(id)).join('');
    return `<section class="seat ${mine ? 'mine' : ''} ${foe ? 'foe' : ''} ${p.out ? 'gone' : ''}" style="${color(p)}" aria-label="${you ? 'Your table' : `${esc(p.name)}’s table`}">
      <div class="front"><h3>${['knight', 'mage', 'beast', 'alchemist', 'machine', 'warlord'].map((f) => ic(f)).join('')}${room('front', front.length)}</h3><div class="units">${unitCards(front) || `<p class="empty">Knights, Mages, hybrids and Warlords ${you ? 'you summon' : 'summoned'} stand here.</p>`}</div></div>
      <div class="retired" aria-label="Retired cards">${ages}</div>
      <div class="pb">
        <div class="pbhead">${crest(p)}<span class="who">${esc(p.name)}</span>${turnTag ? `<span class="tag">${turnTag}</span>` : ''}${gloryStat(p)}${strengthStat(p)}</div>
        <div class="str ${p.strength < 5 ? 'low' : ''}" role="img" aria-label="Strength ${p.strength} of ${CFG.maxStrength}">${track}</div>
        ${tradeRow(p, foe ? 'ftr' : 'tr')}
        ${freePool(p)}
        <div class="wellhead"><b>Active pool</b><small>Dice you can use now</small></div>
        <div class="wells">${wells}</div>
        <div class="skulls">${ic('skull')}${p.trophies.map(V.lower).join('') || `<span>${you ? 'Cards you defeat' : 'Defeated cards'} are kept here</span>`}${ic('skull')}</div>
      </div>
      <div class="sides">${side('engineer', eng, 'Engineers')}${side('worker', wor, 'Workers')}</div>
      <div class="handrow" style="--n:${p.hand.length + p.reserved.length};--k:${(p.hand.length ? 1 : 0) + (p.reserved.length ? 1 : 0)}"><div class="hand"><h3>Hand</h3><div class="row">${(foe ? p.hand.map(cardBack).join('') : cards(p.hand)) || `<p class="empty">${you ? 'Cards you recruit come here until you summon them.' : 'Recruited cards wait here, face down, until summoned.'}</p>`}</div></div>${p.reserved.length ? `<div class="hand kept"><h3>Reserved <small>face up, its dice on it</small></h3><div class="row">${cards(p.reserved)}</div></div>` : ''}</div>
      </section>`;
  }

  // ------------------------------------------------------------ side panel
  const TODO = {
    0: 'Your Workers produce dice. Then everything in your free pool is rolled and joins your active pool.',
    5: 'This happens when you end your turn:',
  };
  // the path through the turn: the six steps, and the next thing to click
  const GUIDE = [
    (n) => [n ? `Press “${n}”` : ''],
    () => ['Choose a card with a green frame', 'Click dice to pay for it', E.canRecruit(G) && E.canReserve(G) ? 'Press Recruit or Reserve' : E.canReserve(G) ? 'Press Reserve' : 'Press Recruit'],
    () => ['Choose a card in your hand', 'Click dice to place on it', 'Press Summon'],
    () => ['Choose one of your cards in play', 'Click dice to place on it', 'Press Place dice'],
    () => ['Choose one of your fighters', 'Choose its target', 'Press Attack'],
    (n) => [n ? `Press “${n}”` : ''],
  ];
  const DONE = ['', 'Nothing more to recruit', 'Nothing more to summon', 'No more actions to take', 'Nobody left to attack with'];
  function pathBar() {
    if (G.status === 'over') return '';
    const me = actor(), free = myTurn() && !G.pending.length, p = G.players[G.current], np = free ? E.nextPhase(G) : null;
    const pool = p.units.some((u) => byId[u.id].income) ? 'Produce and roll' : p.free.length ? `Roll ${count(p.free.length)}` : 'Start the turn';
    const label = np === null ? 'End turn' : G.phase ? `Next: ${E.PHASES[np]}` : pool;
    const steps = E.PHASES.map((name, i) => {
      return `<li class="st${i} ${i < G.phase ? 'done' : i === G.phase ? 'now' : ''}" ${i === G.phase ? 'aria-current="step"' : ''}><b>${i < G.phase ? '✓' : i}</b><span>${name}</span></li>`;
    }).join('');
    const live = free && sel && sel.zone !== 'none' && zonesFor(sel.id).length, r = live ? E.check(G, action()) : null;
    let todo;
    if (!myTurn()) todo = `<p class="doing">${esc(doing || (online && G.status === 'playing' && !G.reports.length ? `Waiting for ${actor().name}… Their moves appear here as they make them.` : 'Thinking…'))}</p>`;
    else if (G.pending.length) todo = '';
    else {
      const list = GUIDE[G.phase](label);
      if (live) { list[2] = `Press “${doIt()}”`; if (casting()) list[1] = sole() ? 'Click dice to place on it' : 'Choose a target and click dice for the spell'; }
      const at = !live ? 0 : r.ok ? 2 : 1;
      todo = G.phase > 0 && G.phase < 5 && !live && !readyIds.length ? `<ol class="clicks"><li class="on">${DONE[G.phase]}. Press “${label}”</li></ol>`
        : `<ol class="clicks">${list.map((t, i) => `<li class="${i === at || list.length === 1 ? 'on' : i < at ? 'ok' : ''}">${list.length > 1 ? `<b>${i < at ? '✓' : i + 1}</b>` : ''}${t}</li>`).join('')}</ol>`;
    }
    const push = free && !sel && !readyIds.length;
    const wise = myTurn() && (G.phase < 5 || G.pending.length) ? `<button class="btn tip" data-act="suggest" data-key="sug" title="Shows a good move. Press again for another one.">${hint && hint.list.length > 1 ? 'Another idea' : 'Suggest'}</button>` : '';
    const btns = free ? `${hintBox()}<div class="go">${wise}${undo ? '<button class="btn" data-act="undo" data-key="undo">Undo</button>' : ''}${live ? `<button class="btn main ${r.ok ? 'push' : ''}" data-act="go" data-key="go" ${r.ok ? '' : 'disabled'}>${doIt()}</button>` : ''}<button class="btn ${push ? 'main push' : ''}" data-act="${np === null ? 'end' : 'next'}" data-key="end">${label}</button></div>` : wise && `${hintBox()}<div class="go">${wise}</div>`;
    return `<section class="path st${G.phase}" style="${color(me)}" aria-label="Your turn, step by step"><div class="whose"><b>${crest(me)}${esc(me.name)}</b><small>Age ${'I'.repeat(G.age)}, round ${G.round} of ${CFG.roundsPerAge}<em>${CFG.ageNames[G.age]}</em></small></div><ol class="steps6">${steps}</ol><div class="todo2">${todo}${btns}</div></section>`;
  }
  // ------------------------------------------------------------ Suggest
  const did = (a) => `${{ recruit: 'recruit', reserve: 'reserve', summon: 'summon', activate: 'use', attack: 'attack with' }[a.type]} ${esc(shortName(a.id))}`;
  function hintBox() {
    if (!hint) return '';
    const x = hint.list[hint.i], n = hint.list.length;
    return `<div class="hint" role="status"><b>${n > 1 ? `Idea ${hint.i + 1} of ${n}` : 'Suggestion'}</b> ${hintText(x)}${x.action && ['trade', 'choose'].includes(x.action.type) ? '<button class="btn" data-act="doHint" data-key="dohint">Do it</button>' : ''}</div>`;
  }
  function hintText(x) {
    const a = x.action, keep = [...new Set((x.plan || []).map((y) => did(y.action)))].slice(0, 2).join(', then ');
    if (x.say) return x.say;
    if (x.none) return `${x.none}<br>Instead: ${hintText({ ...x, none: '' })}`;
    if (a.type === 'trade') return { strength: 'Trade 2 Glory for 1 Strength. At 0 Strength you lose.', die: `Trade 1 Strength for a ${E.COLOR_NAME[a.color]} die. It is rolled this turn.`, card: a.id ? `Discard ${esc(byId[a.id].name)} for ${count(E.refund(byId[a.id]).n)}. You are unlikely to need this card.` : '' }[a.kind];
    if (a.type === 'nextPhase') return keep ? `Go on to the next step. Keep your dice to ${keep}.` : 'Go on to the next step. Nothing here is worth its dice now.';
    if (a.type === 'endTurn') return 'End your turn. Nothing more is worth doing.';
    if (a.type === 'choose') return a.skip ? 'Skip it. It would not help you now.' : a.cards ? `Take ${a.cards.map((id) => esc(shortName(id))).join(', ')}.` : a.color ? `Take ${E.COLOR_NAME[a.color]}.` : a.value ? (a.die ? `Set the marked die to ${a.value}.` : `Choose ${a.value}.`) : a.id ? `Choose ${esc(shortName(a.id))}.` : 'Use the marked dice.';
    const t = did(a); return `${t.charAt(0).toUpperCase() + t.slice(1)}${a.dice && a.dice.length ? ' with the marked dice' : a.target ? `: target ${/^player/.test(a.target) ? `${esc((E.struck(G, actor(), a.target) || {}).name || 'your rival')}’s Strength` : esc(shortName(a.target))}` : ''}.${x.net < 0 ? ' It costs more than it gives, so you may want to wait.' : ''}`;
  }
  function showHint() { // put the idea on the table; the player still confirms it
    const a = hint.list[hint.i].action; if (!a) return;
    picked = []; aim = null; trade = null;
    if (a.type === 'trade') { sel = null; if (a.kind !== 'strength') trade = a.kind; return; }
    if (a.type === 'choose') { picked = a.cards ? a.cards.slice() : a.dice ? a.dice.slice() : a.die ? [a.die] : []; if (a.id && G.pending[0].t === 'react') aim = a.id; return; }
    if (a.type === 'nextPhase' || a.type === 'endTurn') { sel = null; return; }
    sel = { id: a.id, zone: a.type === 'activate' ? 'track' + a.track : a.type }; picked = (a.dice || []).slice(); aim = a.target || a.strike || a.replace || null;
  }
  function noIdea(a) { // why nothing is possible with this card
    const p = actor(), c = byId[a.id], t = a.type === 'activate' && c.tracks[a.track];
    if (a.type === 'summon') return `Your dice cannot make exactly ${c.summonValue} for this card now. A reroll costs 1 Glory, or keep it for a later turn.`;
    if (t && t.groups.length && p.dice.some((d) => E.fits(c.abilityDice, d))) return `Your dice cannot make exactly ${t.groups[0].sum} here now. A reroll costs 1 Glory.`;
    return 'Nothing is possible here with your dice now.';
  }
  function panel() {
    return panelBody().replace('<aside class="panel">', () => `<aside class="panel">${pathBar()}`);
  }
  function panelBody() {
    const p = bottom();
    if (G.status === 'over') return `<aside class="panel"><h2>${G.winner === null ? 'A draw' : esc(G.players[G.winner].name) + ' wins'}</h2><button class="btn main" data-act="new">New game</button></aside>`;
    if (myTurn() && G.pending.length) return `<aside class="panel">${choicePanel(G.pending[0])}</aside>`;
    if (trade && myTurn()) return `<aside class="panel">${tradePanel(p)}</aside>`;
    if (!sel) return `<aside class="panel">${guidePanel(p)}</aside>`;
    const c = byId[sel.id], zones = zonesFor(sel.id), a = action();
    const r = zones.length && myTurn() ? E.check(G, a) : null;
    const dice = picked.map((id) => p.dice.find((d) => d.id === id)).filter(Boolean);
    const owner = E.ownerOf(G, sel.id), unit = owner && E.unitOf(owner, sel.id);
    const big = V.card(sel.id, { zone: zones.length ? sel.zone : null, assigned: r && r.ok && r.plan.order ? r.plan.order : dice, live: zones.length > 0, unit, kept: keptOf(sel.id) });
    let body = '', why = '';
    if (zones.length) {
      const tabs = zones.length > 1 ? `<div class="tabs">${zones.map((z) => `<button class="btn" data-act="zone" data-zone="${z}" data-key="z${z}" aria-pressed="${z === sel.zone}">${zoneName(sel.id, z)}</button>`).join('')}</div>` : '';
      const attack = sel.zone === 'attack', started = picked.length || (aim && !sole());
      let msg = '';
      if (r) msg = r.ok ? `<div class="msg ${r.plan.back && r.plan.back >= r.plan.own ? 'warn' : 'good'}" role="status">${preview(a, r.plan)}</div>` : `<div class="msg ${started ? 'bad' : ''}" role="status">${started || attack || !/^(Needs|Place|Total)/.test(r.error) ? r.error : 'Click your dice to place them on the card.'}</div>`;
      const btns = myTurn() ? `<div class="acts">${started ? '<button class="btn" data-act="clear" data-key="clr">Clear</button>' : ''}<button class="btn" data-act="close" data-key="close">Back</button></div>` : '';
      body = `${tabs}${myTurn() ? replacePanel() + aimPanel(unit) + (attack ? '' : tray(p)) : ''}${msg}${btns}`;
      why = `<div class="why">${V.explain(sel.id, sel.zone)}</div>`;
    } else body = `<p class="why">${owner ? `In play for ${esc(owner.name)}. ${E.hasLine(sel.id, ['attack']) ? `Attack ${E.attackOf(unit)}. ` : ''}${['defense', 'ward'].filter((k) => E.hasLine(sel.id, [k])).map((k) => `${V.cn[k]} ${E.valueOf(unit, k)}.`).join(' ')}` : G.market.includes(sel.id) || p.hand.includes(sel.id) || p.reserved.includes(sel.id) ? '' : 'This card is not yours.'}${owner === p || (!owner && !E.ownerOf(G, sel.id)) ? ` ${later(p, sel.id)}` : ''}</p>`;
    return `<aside class="panel"><h2>${esc(c.name)} <small class="cno" style="--f:${FACTIONS[c.faction].color}">${c.no}</small></h2>${body}<div class="big">${big}</div>${btnsOf(zones)}${why}${c.placeholder ? '<p class="why">Placeholder card: this Warlord still needs your design.</p>' : ''}</aside>`;
  }

  const btnsOf = (zones) => (zones.length && myTurn() ? '' : '<div class="acts"><button class="btn" data-act="close" data-key="close">Back</button></div>');
  const doIt = () => (sel.zone === 'attack' ? 'Attack' : sel.zone.startsWith('track') ? (casting() && byId[sel.id].tracks[+sel.zone.slice(-1)].kind[0] === 'spell' ? 'Cast' : 'Place dice') : zoneName(sel.id, sel.zone));
  function later(p, id) { // when can a card outside the current step be used?
    const at = G.market.includes(id) || p.reserved.includes(id) ? 1 : p.hand.includes(id) ? 2 : E.unitOf(p, id) ? 3 : -1;
    if (at < 0 || !myTurn()) return '';
    if (at === 1 && G.phase === 1) {
      const held = p.reserved.includes(id), c = byId[id], take = held || E.canRecruit(G) ? 'Your dice cannot pay to recruit it' : 'You have already recruited a market card this turn';
      return take + (held || !c.reserve ? '.' : !E.canReserve(G) ? ', and you have already reserved one.' : `, and reserving it needs ${c.reserve.dice > 1 ? `${c.reserve.dice} dice` : 'a die'}.`);
    }
    return at > G.phase ? `You can use it in the ${E.PHASES[at]} step.` : at === 3 && G.phase === 4 ? 'It has nothing to attack with.' : `The ${E.PHASES[at]} step is over for this turn.`;
  }

  const aimBtn = (act, u, text) => `<button class="btn aimbtn" data-act="${act}" data-id="${u.id}" data-key="a${u.id}" aria-pressed="${aim === u.id}" style="--f:${FACTIONS[byId[u.id].faction].color}">${ic(byId[u.id].faction)}<span>${esc(shortName(u.id))}</span><small>${text}</small></button>`;
  function replacePanel() { // which of your cards retires to make room
    if (!replacing()) return '';
    const a = E.area(sel.id);
    return `<p class="why">All ${E.spacesOf(a)} of your ${E.AREA_NAME[a]} spaces are full. Choose the card to replace: it retires at once. You keep its Glory, and it gives Legacy Glory when the Age ends.</p><div class="aims">${rivals().map((u) => aimBtn('target', u, `${u.summon.length} ${u.summon.length === 1 ? 'turn' : 'turns'} left, ${byId[u.id].glory} Glory`)).join('')}</div>`;
  }
  function aimPanel(unit) { // whom to attack
    if (!unit) return '';
    const me = actor(), attack = sel.zone === 'attack';
    if (attack) return E.attackOf(unit) ? aimList(me, 'attack', 'target') : '';
    return casting() ? aimList(me, 'spell', 'target') : '';
  }
  // everything that may be attacked: the defenders of each rival, or the Strength of a rival who has none
  function aimList(me, how, act) {
    const ids = E.aims(G, me, how), many = G.players.length > 2;
    return `<div class="aims">${E.rivals(G, me).map((o) => {
      const own = ids.filter((id) => E.victim(G, me, id) === o);
      return `${many ? `<p class="whom" style="${color(o)}"><b>${crest(o)}${esc(o.name)}</b> ${o.glory} Glory, ${o.strength} Strength</p>` : ''}${own.map((id) => {
        const u = E.unitOf(o, id);
        if (u) return aimBtn(act, u, how === 'attack' ? `Attack ${E.attackOf(u)}, Defense ${E.guardOf(u, 'attack')}` : `Ward ${E.guardOf(u, 'spell')}`);
        return `<button class="btn aimbtn" data-act="${act}" data-id="${id}" data-key="a${id}" aria-pressed="${aim === id}">${ic('fist')}<span>${esc(o.name)}’s Strength</span><small>nobody defends</small></button>`;
      }).join('')}`;
    }).join('')}</div>`;
  }

  function preview(a, plan) {
    const out = [];
    const aimed = a.target || plan.strike, foe = aimed ? E.victim(G, actor(), aimed) : null, hitsPlayer = /^player/.test(aimed || ''), mine = esc(shortName(a.id));
    const wears = (u, kind, n) => { const k = Math.min(n, E.lineDice(u, [kind]).length); return k ? `loses ${count(k)} and holds` : 'holds'; };
    const hit = (kind) => {
      const t = E.unitOf(foe, a.target || plan.strike), name = esc(shortName(t.id));
      const there = `${plan.power} against ${plan.guard}: ${name} ${plan.power >= plan.guard ? 'is defeated' : wears(t, kind, plan.power)}`;
      return plan.back ? `${there}. It strikes back, ${plan.back} against ${plan.own}: ${mine} ${plan.back >= plan.own ? 'is defeated' : wears(E.unitOf(actor(), a.id), kind, plan.back)}` : there;
    };
    if (hitsPlayer && plan.power >= foe.strength) return `${esc(foe.name)} loses the last Strength${E.rivals(G, actor()).length > 1 ? ' and is out of the game.' : '. You win the game!'}`;
    const blow = !aimed ? '' : hitsPlayer ? `${esc(foe.name)} loses ${plan.power} Strength.` : `${hit(plan.strike ? 'ward' : 'defense')}.`;
    if (a.type === 'attack') return blow;
    if (a.type === 'summon') out.push(plan.added ? `<b>${E.addedText(plan)}</b>` : `Total ${plan.total}`, `in play for ${plan.turns + 1} turns`, ...(a.replace ? [`${esc(shortName(a.replace))} retires to make room`] : []));
    if (a.type === 'recruit') out.push('Joins your hand');
    if (a.type === 'reserve') out.push('Set aside for you');
    if (a.type === 'activate') {
      const u = E.unitOf(actor(), a.id), t = byId[a.id].tracks[a.track], d = plan.order.filter((x, i) => 'kt'.includes(t.slots[plan.start + i].b));
      if (d.length && t.kind.includes('attack')) out.push(`Attack becomes ${E.attackOf(u) + d.length}`);
      else if (d.length && t.kind.some((k) => k === 'defense' || k === 'ward')) out.push(`${t.kind.filter((k) => k === 'defense' || k === 'ward').map((k) => V.cn[k]).join(' and ')} becomes ${E.valueOf(u, t.kind.includes('ward') ? 'ward' : 'defense') + d.length}`);
      else if (!plan.fx.length && !blow) out.push(`Places ${plan.order.length} ${plan.order.length > 1 ? 'dice' : 'die'}`);
    }
    if (a.type === 'activate') { // the last chance for these black spaces
      const t = byId[a.id].tracks[a.track], end = plan.start + plan.order.length;
      if (CFG.blackOnce && E.isBlack(t, end - 1) && E.isBlack(t, end)) out.push('no more dice can be added here later');
    }
    if (plan.strength) out.push(`−${-plan.strength} Strength`);
    if (plan.glory) out.push(`${V.signed(plan.glory)} Glory`);
    out.push(...V.sayAll([...(plan.bonus || []), ...(plan.fx || [])]));
    const text = out.join(', ');
    const rest = text && text.charAt(0).toUpperCase() + text.slice(1) + '.';
    if (!blow) return rest;
    return `${rest ? `${rest} Then the` : 'The'} spell attacks: ${blow}`;
  }

  const count = (n) => `${n} ${n === 1 ? 'die' : 'dice'}`;
  const todoRow = (dice, text) => `<li><span class="ds">${dice}</span><span>${text}</span></li>`;
  const blank = (d) => `<span class="die d-${d.c} wait"></span>`;
  function prepareList(p) { // step 0
    const rows = [];
    p.units.forEach((u) => {
      const inc = byId[u.id].income; if (!inc) return;
      rows.push(todoRow(ic(byId[u.id].faction), `${esc(shortName(u.id))} brings ${V.say({ t: 'gain', dice: inc.dice }).replace('gain ', '')}`));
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
    if (!myTurn()) return `<p class="why">Click any card to look at it.</p>`;
    const note = (id) => {
      const c = byId[id], u = E.unitOf(p, id);
      if (G.phase === 1) return `${c.recruit.length} ${c.recruit.length > 1 ? 'dice' : 'die'}`;
      if (G.phase === 2) return `total ${c.summonValue}${G.bonuses.some((b) => b.id === 'masonry') ? ` or ${c.summonValue - 1}` : ''}`;
      if (G.phase === 3) return c.tracks.map((t) => t.kind.map(E.kindName).join('+')).join(', ');
      return E.attackOf(u) ? `Attack ${E.attackOf(u)}` : 'spell';
    };
    const none = ['', E.canRecruit(G) || E.canReserve(G) ? 'You cannot pay for any card here.' : 'You have recruited and reserved for this turn.', 'Your dice cannot summon any card in your hand.', 'Your dice do not fit any action.', 'None of your cards can attack.'][G.phase];
    const top = `${G.phase % 5 ? '' : `<p class="why">${TODO[G.phase]}</p>`}`;
    const mine = `<h3>Your dice</h3><div class="tray">${E.COLORS.map((c) => `<span>${p.dice.filter((d) => d.c === c).sort((a, b) => a.v - b.v).map((d) => die(d)).join('')}</span>`).join('')}${p.dice.length ? '' : 'No dice ready.'}</div>`;
    if (!G.phase || G.phase === 5) return top + (G.phase ? endList(p) : prepareList(p));
    return `${top}
      ${readyIds.length ? `<h3>Choose a card, here or on the table</h3><div class="aims">${readyIds.map((id) => `<button class="btn aimbtn" data-act="card" data-id="${id}" data-key="r${id}" style="--f:${FACTIONS[byId[id].faction].color}">${ic(byId[id].faction)}<span>${esc(shortName(id))}</span><small>${note(id)}</small></button>`).join('')}</div>` : `<p class="msg">${none}</p>`}${mine}`;
  }

  const more = (t) => { const i = G.pending.findIndex((x) => x.t !== t || x.on), n = i < 0 ? G.pending.length : i; return n > 1 ? ` (${n} left)` : ''; }; // the same choice several times in a row
  const CHOICE = {
    gain: (q) => (q.mark ? ['A die from the Strength track', `Your Strength has dropped to ${q.mark} or less for the first time. Choose a colour: the die goes to your free pool and is rolled in your next Prepare step.`] : q.on ? ['Choose the time die', `Which colour goes on the next summon space of ${esc(shortName(q.on))}?`] : [`Choose a colour${more('gain')}`, 'You gain one die. It goes to your free pool and is rolled in your next Prepare step.']),
    time: () => [`Gain Time${more('time')}`, 'Choose one of your cards. A die from the common pool goes on its next summon space, so it stays in play one turn longer. A penalty printed on that space is paid.'],
    add: (q) => [`Gain one ${V.cn[q.c]}`, `Choose one of your cards. A die from the common pool goes on its next ${V.cn[q.c]} space, with a value that fits. A penalty printed on that space is paid.`],
    value: (q) => [`Choose the ${V.cn[q.c]} value`, `This die goes on ${esc(shortName(q.id))}. The next dice must fit with it.`],
    take: (q) => [`Take ${q.n > 1 ? `up to ${q.n} cards` : 'a card'}`, 'Choose from the discard pile: the cards nobody took. They go to your hand, free of charge.'],
    refresh: () => ['Refresh a Construct', `Choose one of your cards. Its Construct row is emptied, so you can earn its benefits again. Dice on grey spaces go to your free pool; dice on black spaces are spent.`],
    break: (q) => q.c === 'ward' ? ['The yellow hand attacks', 'Choose a rival card. It loses one Ward die; with no Ward dice it is defeated.'] : [`Remove one rival ${V.cn[q.c]}`, 'Choose a rival card. The last die of that line goes to the common pool.'],
    set: (q) => [`Set a ${q.c === '*' ? '' : E.COLOR_NAME[q.c] + ' '}die`, 'Click a die in your pool, then its new value.'],
    reroll: (q) => q.n > 18 ? ['Reroll a whole colour', q.c === '*' ? 'Choose one colour. Every die of that colour in your pool is rerolled.' : `Every ${E.COLOR_NAME[q.c]} die in your pool is rerolled.`] : ['Reroll dice', `Click up to ${q.n} ${q.c === '*' ? '' : E.COLOR_NAME[q.c] + ' '}${q.n === 1 ? 'die' : 'dice'}.`],
    react: (q) => {
      const b = q.battle;
      if (!b) return [`${esc(actor().name)}, a quick action?`, `${esc(G.players[G.current].name)} is about to end their turn. You may place blue dice on a lightning group. They return to your free pool.`];
      const a = E.unitOf(G.players[b.by === undefined ? 1 - q.p : b.by], b.from), t = E.unitOf(G.players[q.p], b.target), spell = b.how === 'spell';
      const n = spell ? b.power : E.attackOf(a);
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
    if (q.t === 'take') body = '<button class="btn main" data-act="pile" data-key="pileb">Choose cards</button>';
    if (q.t === 'break') body = q.c === 'ward' ? aimList(p, 'spell', 'pick') : `<div class="aims">${E.breakable(G, p, q.c).map((u) => aimBtn('pick', u, `${V.cn[q.c]} ${E.valueOf(u, q.c)}`)).join('')}</div>`;
    if (q.t === 'react') {
      const rs = E.reactions(G, p); if (!rs.some((x) => x.unit.id === aim)) aim = rs[0].unit.id;
      const now = rs.find((x) => x.unit.id === aim), sl = now.t.slots.slice(now.t.thunder.from), g = sl.reduce((n, x) => n + (x.g || 0), 0);
      body = `<div class="aims">${rs.map((x) => aimBtn('reactor', x.unit, `${x.t.thunder.to - x.t.thunder.from + 1} blue${x.t.thunder.sum ? `, total exactly ${x.t.thunder.sum}` : ''}`)).join('')}</div><p class="why">${esc(shortName(aim))}: ${V.sayAll(sl.flatMap((x) => x.fx)).join(', ')}${g ? `, −${g} Glory` : ''}.</p>`;
    }
    if (['set', 'reroll', 'react'].includes(q.t) && !(q.n > 18)) body += tray(p);
    if (['reroll', 'react'].includes(q.t) && !(q.n > 18)) {
      const r = E.check(G, { type: 'choose', dice: picked, id: aim });
      body += `${!r.ok && picked.length ? `<div class="msg bad">${r.error}</div>` : ''}<div class="acts"><button class="btn main" data-act="choose" data-key="cho" ${r.ok ? '' : 'disabled'}>${{ reroll: 'Reroll', react: 'React' }[q.t]}</button></div>`;
    }
    const r = G.receipt, got = r && r.p === p.index && r.src === q.src && r.got ? `<p class="msg got">Already added to your free pool: <b>${V.diceWord(r.got)}</b></p>` : '';
    return `<h2>${h}</h2><p>${t}</p>${got}${body}${q.t !== 'gain' && q.t !== 'value' ? '<button class="btn" data-act="skip" data-key="skip">' + (q.t === 'react' ? 'Do nothing' : 'Skip') + '</button>' : ''}${src ? `<p class="why">From ${esc(src.name)}${G.pending.length > 1 ? `; ${G.pending.length - 1} more to resolve` : ''}.</p>` : ''}`;
  }

  // ------------------------------------------------------------ sheets
  // a card in a battle, with the dice it had, and where its numbers come from
  function fighter(id, u, rows) {
    const line = ([name, n, kind, hands = n]) => { const d = kind && kind !== 'hand' ? E.lineDice(u, [kind]).length : 0; return `<span><b>${name} ${n}</b>${kind === 'hand' ? ` = ${hands} yellow hand${hands > 1 ? 's' : ''}` : kind ? ` = 1 printed + ${count(d)}` : ''}</span>`; };
    return `<figure class="fighter">${V.card(id, u ? { unit: u } : {})}<figcaption>${rows.filter(Boolean).map(line).join('')}</figcaption></figure>`;
  }
  function reportSheet(r) {
    if (r.type === 'battle') {
      const by = G.players[r.by], o = G.players[r.foe === undefined ? 1 - r.by : r.foe], verb = r.how === 'spell' ? 'cast a spell' : 'attacked';
      if (r.target.startsWith('player')) return `<h2>${esc(o.name)} is hit</h2><div class="duel solo hit ${r.how === 'spell' ? 'magic' : ''}">${fighter(r.from, r.cards && r.cards.from, [r.how === 'spell' ? ['Spell', r.power, 'hand', r.power / CFG.spellStrength] : ['Attack', r.power, 'attack']])}<div><b>−${r.lost}</b><span>Strength</span></div></div><p>${esc(by.name)} ${verb} with ${esc(byId[r.from].name)}. With no ${r.how === 'spell' ? 'Mage' : 'warrior'} to defend, ${esc(o.name)} ${r.left ? `drops to ${r.left} Strength` : 'has no Strength left'}.</p>`;
      const A = esc(shortName(r.from)), T = esc(shortName(r.target)), kind = V.cn[r.line], how = r.how === 'spell' ? 'Spell' : 'Attack';
      const lost = [[T, r.dead, r.dice], [A, r.fell, r.worn]].filter((x) => !x[1] && x[2]).map((x) => `${x[0]} loses ${count(x[2])} of ${kind}. `).join('');
      const prize = [[r.dead, T, r.target, by], [r.fell, A, r.from, o]].filter((x) => x[0]).map((x) => `${x[1]} is now ${esc(x[3].name)}’s trophy. ${esc((x[3] === by ? o : by).name)} loses its ${byId[x[2]].glory} Glory. `).join('');
      return `<h2>${r.dead && r.fell ? 'Both cards are defeated' : r.dead ? `${T} is defeated` : r.fell ? `${A} is defeated` : 'Both cards hold'}</h2><div class="duel hit ${r.how === 'spell' ? 'magic' : ''} ${r.dead ? 'dead' : ''} ${r.fell ? 'both' : ''}">${fighter(r.from, r.cards && r.cards.from, [r.how === 'spell' ? ['Spell', r.power, 'hand'] : ['Attack', r.power, 'attack'], r.how === 'spell' ? null : [kind, r.own, r.line]])}<div class="clash"><p><span>${how}<b>${r.power}</b></span><i>→</i><span>${kind}<b>${r.guard}</b></span></p>${r.back ? `<p><span>${kind}<b>${r.own}</b></span><i>←</i><span>${how}<b>${r.back}</b></span></p>` : ''}</div>${fighter(r.target, r.cards && r.cards.target, [[kind, r.guard, r.line], r.back ? ['Attack', r.back, 'attack'] : null])}</div>
        <p>${esc(by.name)} ${verb} with ${esc(byId[r.from].name)}.${r.back ? ' Both cards strike at once.' : ''} ${lost}${prize}${prize ? 'Time dice left on a defeated card return to its owner’s free pool; its other dice are discarded.' : ''}</p>`;
    }
    if (r.type === 'fall') {
      const by = esc(G.players[r.by].name), who = esc(G.players[r.who === undefined ? 1 - r.by : r.who].name);
      return r.final ? `<h2>${by} wins</h2><p>${who} has no Strength left and loses the game at once.${G.players.length > 2 ? ` ${by} is the last player standing.` : ''}</p>${r.sides ? `<h3>Total Glory of every player</h3>${scoreTable(r.sides)}<p class="why">For comparison only: the points as if the game had been scored ${G.players.length > 2 ? 'when each player lost, or now for the winner' : 'now'}. They do not change who wins.</p>` : ''}`
        : `<h2>${who} is out of the game</h2><p>${by} took the last Strength of ${who}, who loses at once. The cards of ${who} leave the table. The other players go on.</p>${r.sides ? `<p>Final score of ${who}: <b>${r.sides[0].total} Glory</b>.</p>` : ''}`;
    }
    const win = r.final ? (G.winner === null ? 'The game ends in a draw' : `${esc(G.players[G.winner].name)} wins`) : `Age ${'I'.repeat(r.age)} ends<small class="agename">${CFG.ageNames[r.age]}</small>`;
    const sources = r.final ? `<h3>Where the Glory came from</h3><table><tbody>${[...new Set(G.players.flatMap((p) => Object.keys(p.gloryFrom)))].map((k) => `<tr><td>${k}</td>${G.players.map((p) => `<td>${p.gloryFrom[k] || 0}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '<p>Cards in play stay, with their dice. New cards arrive from the next Age’s deck.</p>';
    return `<h2>${win}</h2>${scoreTable(r.sides)}${sources}`;
  }
  function scoreTable(sides) { // what each player earned, line by line
    const names = [...new Set(sides.flatMap((s) => s.rows.map((x) => x[0])))], at = (s, n) => { const x = s.rows.find((y) => y[0] === n); return x ? '+' + x[1] : ''; };
    return `<table><thead><tr><th>Scoring</th>${G.players.map((p) => `<th>${crest(p)}${esc(p.name)}${p.out || G.fallen === p.index ? ' (defeated)' : ''}</th>`).join('')}</tr></thead><tbody>${sides.some((s) => s.base !== undefined) ? `<tr><td>Glory during the game</td>${sides.map((s) => `<td>${s.base}</td>`).join('')}</tr>` : ''}${names.map((n) => `<tr><td>${n}</td>${sides.map((s) => `<td>${at(s, n)}</td>`).join('')}</tr>`).join('')}</tbody><tfoot><tr><td>Total Glory</td>${sides.map((s) => `<td>${s.total}</td>`).join('')}</tr></tfoot></table>`;
  }

  const logSheet = () => `<h2>Game log</h2><div class="logl">${G.log.slice().reverse().map((l) => `<div style="${l.p !== null ? color(G.players[l.p]) : ''}">${'I'.repeat(l.age)}.${l.round} ${l.p !== null ? `<b>${esc(G.players[l.p].name)}</b> ` : ''}${esc(l.text)}</div>`).join('')}</div>`;

  // The licenses of the pictures ask for this: who made them, where the full list is, and under which terms.
  const link = (url, text) => `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;
  const creditsSheet = () => `<h2>Credits</h2>
    <p><b>Game design and rules:</b> Filip Kochoski.</p>
    <p><b>Card pictures</b> are free works by other artists, cropped and resized for the cards:</p>
    <ul>
      <li>${link('https://www.wesnoth.org/', 'Battle for Wesnoth')} contributors, and the add-ons War of Legends and Bob’s RPG Era: GNU GPL 2 or later, or CC BY-SA 4.0 for newer pictures</li>
      <li>Archaic Era by doofus-01 and contributors, and Era of Magic by inferno8 and contributors: CC BY-SA 4.0</li>
      <li>From ${link('https://opengameart.org/', 'OpenGameArt')}: Dape, Justin Nichol, Ironthunder, Ameilee Sullivan (shared by snowdrop), killyoverdrive, Skorpio, nubux and Gman2099, under GPL, CC BY-SA or CC0</li>
    </ul>
    <p>${link('assets/art/CREDITS.txt', 'Every picture with its artist, source and license')}. License texts: ${link('assets/art/licenses/GPL-2.0.txt', 'GPL 2')}, ${link('assets/art/licenses/GPL-3.0.txt', 'GPL 3')}, ${link('https://creativecommons.org/licenses/by-sa/3.0/', 'CC BY-SA 3.0')}, ${link('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0')}.</p>
    <p><b>Sounds and music</b> (all CC0): Kenney, StarNinjas, rubberduck, JaggedStone, Kistol and RandomMind. ${link('assets/sounds/CREDITS.txt', 'Full list')}.</p>`;

  const taking = () => (G && G.pending.length && G.pending[0].t === 'take' && myTurn() ? G.pending[0] : null);
  function pileSheet() {
    const q = taking(), has = Object.keys(FACTIONS).filter((f) => G.discard.some((id) => byId[id].faction === f)), list = G.discard.map((id) => byId[id]);
    if (!has.includes(pile.tab)) pile.tab = 'all';
    const tabs = ['all', ...has].map((f) => `<button role="tab" aria-selected="${pile.tab === f}" data-act="pileTab" data-tab="${f}" data-key="pt${f}" style="--f:${f === 'all' ? '#a3671f' : FACTIONS[f].color}">${f === 'all' ? '' : ic(f)}<span>${f === 'all' ? 'All' : FACTIONS[f].name}</span><small>${f === 'all' ? list.length : list.filter((c) => c.faction === f).length}</small></button>`).join('');
    const shown = list.filter((c) => pile.tab === 'all' || c.faction === pile.tab).sort((a, b) => b.age - a.age || has.indexOf(a.faction) - has.indexOf(b.faction) || (a.no < b.no ? -1 : 1));
    const grid = shown.map((c) => (q ? `<button class="catcard" data-act="pileCard" data-pick="${c.id}" data-key="pc${c.id}" aria-pressed="${picked.includes(c.id)}" aria-label="${c.no}, ${esc(c.name)}, Age ${'I'.repeat(c.age)}">${V.card(c.id)}</button>` : `<div class="catcard still">${V.card(c.id)}</div>`)).join('');
    const got = picked.filter((id) => G.discard.includes(id));
    return `<h2>${q ? (q.n > 1 ? `Take up to ${q.n} cards` : 'Take a card') : 'Discard pile'}</h2><p class="sub">${q ? `${q.src ? `From ${esc(byId[q.src].name)}. ` : ''}The cards you choose go to your hand, free of charge.` : 'Cards nobody took. The summon bonus of Mages, Beasts, Alchemists and Warlords lets you take some of them into your hand.'}</p>
      <nav class="cattabs" role="tablist">${tabs}</nav><div class="bookbody" data-at="pile${pile.tab}"><div class="catgrid">${grid || '<p class="empty">No cards here yet. Cards left in the market at the end of a round come here.</p>'}</div></div>
      ${q ? `<div class="pilebar"><p aria-live="polite"><b>${got.length} of ${q.n}</b> ${got.map((id) => esc(shortName(id))).join(', ')}</p><button class="btn" data-act="shut" data-key="shut">Look at the table</button><button class="btn main" data-act="takeCards" data-key="take" ${got.length ? '' : 'disabled'}>${got.length > 1 ? `Take ${got.length} cards` : 'Take the card'}</button></div>` : ''}`;
  }
  function modal() {
    const m = $('#modal'), old = m.querySelector('.bookbody'), bar = m.querySelector('.cattabs,.chapters') || { scrollLeft: 0 };
    const at = old ? [old.dataset.at, old.scrollTop, bar.scrollLeft] : ['', 0, 0], was = m.innerHTML !== '', key = m.contains(document.activeElement) && document.activeElement.dataset.key;
    let html = '', size = '', btn = '<button class="btn main" data-act="shut" data-key="shut">Close</button>';
    if (G && G.reports.length) { html = reportSheet(G.reports[0]); btn = `<button class="btn main" data-act="report" data-key="rep">${G.reports[0].final ? 'See the board' : 'Continue'}</button>`; }
    else if (sheet === 'learn') { size = 'wide'; btn = ''; html = Guide.hub(T.progress(), !!online); }
    else if (sheet === 'rules' || sheet === 'cards') { size = 'wide'; btn = ''; html = sheet === 'rules' ? Guide.how(page) : Guide.catalog(cat); }
    else if (sheet === 'pile') { size = 'wide'; html = pileSheet(); if (taking()) btn = ''; }
    else if (sheet === 'foe') { size = 'board'; html = playerBoard(topPlayer(), true); }
    else if (sheet === 'log') html = logSheet();
    else if (sheet === 'credits') html = creditsSheet();
    else if (sheet === 'new') { size = 'narrow'; html = '<h2>Leave this game?</h2><p>Your saved game will be replaced when you start another.</p>'; btn = '<div class="acts"><button class="btn" data-act="shut">Keep playing</button><button class="btn main" data-act="home">Leave</button></div>'; }
    m.innerHTML = html ? `<div class="veil"><div class="sheet ${size}" role="dialog" aria-modal="true">${html}${btn}</div></div>` : '';
    $('#app').inert = !!html;
    if (size === 'wide') { // same page drawn again: stay where the reader was
      const body = m.querySelector('.bookbody');
      if (body.dataset.at === at[0]) body.scrollTop = at[1];
      const strip = m.querySelector('.cattabs,.chapters'); if (strip) strip.scrollLeft = at[2];
      Guide.pins(body);
    }
    const back = key && m.querySelector(`[data-key="${CSS.escape(key)}"]:not(:disabled)`);
    if (back) back.focus({ preventScroll: true });
    else if (html && (!was || key)) { const el = m.querySelector('.btn.main:not(:disabled)') || m.querySelector('.bookbody button, button'); if (el) el.focus({ preventScroll: true }); }
    if (T.on) T.draw();
  }

  // ------------------------------------------------------------ the lessons
  let parked = null; // the game that was open when a lesson began
  const fresh = () => { sel = null; clear(); undo = null; doing = ''; lastDice = {}; view = 0; viewKey = ''; marketKey = ''; marketSlots = []; };
  T.attach({
    get G() { return G; }, get sel() { return sel; }, get picked() { return picked; }, get aim() { return aim; }, get trade() { return trade; }, get waiting() { return !!parked; },
    note, act,
    load(st) { G = st; sheet = null; fresh(); render(); },
    select(id) { clear(); sel = { id, zone: zonesFor(id)[0] || 'none' }; render(); },
    exit(hub) { // back to the game that waited, or to the start screen
      T.stop(); G = parked; parked = null; sheet = null; fresh(); render();
      if (hub) { sheet = 'learn'; modal(); } else if (!G) modal();
      window.scrollTo(0, 0);
    },
  });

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
    lookOf();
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
  function learnBar() { // the way into the lessons, on the start screen
    const p = T.progress(), left = p.total - p.count;
    return `<button type="button" class="learn" data-act="${p.count ? 'rules' : 'lesson'}" data-n="${p.next}"><span class="cap">${ic('ward')}</span><span><b>${!p.count ? 'New to Cardice? Learn by playing' : left ? `Next lesson: ${T.LESSONS[p.next].title}` : 'All lessons complete'}</b><small>${!p.count ? `${p.total} short lessons on the real table, step by step` : left ? `${p.count} of ${p.total} lessons complete` : 'Play any lesson again, or open the rulebook'}</small></span><i aria-hidden="true"></i></button>`;
  }
  function home() {
    lookOf();
    unzoom();
    if (online) { Net.leave(); online = null; }
    G = null; sel = null; clear(); undo = null; clearTimeout(timer); document.title = `${CFG.title}: ${CFG.subtitle}`;
    const s = store.load(), can = s && s.version === 10 && s.status === 'playing', back = Net.remembered();
    beat = -1;
    $('#app').innerHTML = `<main class="home"><div class="hero" role="img" aria-label="Cardice: Ages of Power. Eight powers surround a glowing crystal die."></div><form class="sheet menu" id="start">
      <h1 class="sr">${CFG.title}: ${CFG.subtitle}</h1>
      <p class="orn"><span>Choose your battle</span></p>
      <div class="modes" role="radiogroup" aria-label="Opponent">${[['bot', 'warlord-02', 'Against the Computer', 'Rivals who play by the same rules.'], ['two', 'knight-02', 'On one screen', 'Share this device and take turns.'], ['online', 'mage-03', 'Online with friends', 'Each on their own device, with a room code.']].map(([v, art, name, text], i) => `<label class="mode"><input type="radio" name="mode" value="${v}" ${i ? '' : 'checked'}><span class="mpic" style="${V.pic(art)}"></span><span class="mtxt"><b>${name}</b><small>${text}</small></span><i class="seal" aria-hidden="true"></i></label>`).join('')}</div>
      <div class="howmany" role="radiogroup" aria-label="Number of players"><span>Players</span>${[2, 3, 4].map((n) => `<label><input type="radio" name="count" value="${n}" ${n === 2 ? 'checked' : ''}><b>${n}</b></label>`).join('')}</div>
      <div class="names">${[1, 2, 3, 4].map((n) => `<label class="field" ${n > 1 ? 'hidden' : ''}><span>Player ${n}</span><input name="${'abcd'[n - 1]}" maxlength="16" value="Player ${n}"></label>`).join('')}</div>
      <div class="go">${back ? `<button type="button" class="btn resume" data-act="rejoin">Rejoin<small>room ${esc(back.code)} as ${esc(back.name)}</small></button>` : ''}${can ? `<button type="button" class="btn resume" data-act="resume">Continue<small>${s.online ? `reopens room ${esc(s.online.code)}` : 'your saved game'}</small></button>` : ''}<button class="btn main begin"><span>Begin the First Age</span></button></div>
      ${learnBar()}
      <nav class="links" aria-label="More">${[['joinAsk', 'Join a friend’s game'], ['story', 'The story'], ['rules', 'How to play'], ['cards', 'Card catalog'], ['credits', 'Credits']].map(([k, t]) => `<button type="button" class="lnk" data-act="${k}">${t}</button>`).join('<i class="dot" aria-hidden="true"></i>')}<i class="dot" aria-hidden="true"></i>${Fx.buttons()}</nav>
      </form></main>`;
  }

  // the table, the boards and the light change with the Age (css/world.css); the start screen has its own look
  const lookOf = (age) => { if (age) { document.body.dataset.age = age; loadArt(age); } else delete document.body.dataset.age; };
  // the pictures of an Age are loaded before its cards are dealt, so that a figure never comes later than its card
  const loaded = {};
  function loadArt(age) {
    if (loaded[age]) return;
    const cards = window.DATA.CARDS.filter((c) => c.age === age);
    loaded[age] = [...new Set(cards.flatMap((c) => [`art/${c.art}`, `scenes/${c.faction}-${c.age}`]))].map((f) => { const i = new Image(); i.src = `assets/${f}.webp`; return i; });
  }
  const ageTitle = (age) => { if (!T.on) Fx.title(`Age ${'I'.repeat(age)}`, CFG.ageNames[age], age); };

  function render() {
    if (!G) { home(); return; }
    trackMarket(); unzoom(); fitTable(); lookOf(G.reports[0] && G.reports[0].type === 'age' ? G.reports[0].age : G.age);
    const key = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key : null;
    const keep = $('.panel') ? $('.panel').scrollTop : 0, was = $('.panel') ? $('.panel').dataset.k : '';
    const me = bottom();
    if (myTurn() && !G.pending.length && !aim) aim = sole();
    const top = topPlayer();
    readyIds = findReady();
    const away = online && online.host ? online.seats.filter((x, i) => i && x.id === null) : [];
    $('#app').innerHTML = `<header class="top"><h1>${CFG.title}<small>${CFG.subtitle}</small></h1><span class="sp"></span>
      ${online ? `<button class="btn ghost roomchip ${away.length ? 'away' : ''}" data-act="copyCode" data-key="room" title="Room code of this online game: click to copy it${away.length ? `. Not connected: ${esc(away.map((x) => x.name).join(', '))}.` : online.host ? '. All friends are connected.' : ''}">Room <b>${online.code}</b></button>` : ''}<button class="btn ghost" data-act="rules" data-key="rules">How to play</button><button class="btn ghost" data-act="cards" data-key="cards">Cards</button>${Fx.buttons()}<button class="btn ghost viewbtn" data-act="view" data-key="view" aria-pressed="${compact}" title="${compact ? 'Back to the standard view' : 'Show the whole table on one screen'}"><i class="knob" aria-hidden="true"></i>Compact</button><button class="btn ghost" data-act="log" data-key="log">Log</button><button class="btn ghost" data-act="new" data-key="new">New game</button></header>
      <main class="game ${fitting() ? 'fit' : ''} ${G.players.length > 2 ? 'many' : ''} ${myTurn() && !G.pending.length ? `do${G.phase}` : ''}"><div class="stage">${G.players.length > 2 ? rivalBar(top) : ''}${!fitting() ? playerBoard(top, true) : G.players.length > 2 ? '' : rivalStrip(top)}${mainBoard()}${playerBoard(me)}</div>${panel()}</main>`;
    const now = sel ? sel.id : '';
    $('.panel').dataset.k = now; if (now === was) $('.panel').scrollTop = keep;
    if (key) { const el = document.querySelector(`[data-key="${CSS.escape(key)}"]`); if (el) el.focus({ preventScroll: true }); }
    lastDice = {}; me.dice.forEach((d) => { lastDice[d.id] = d.v; });
    const q = taking();
    if (!q) { if (pile.open && sheet === 'pile') sheet = null; pile.open = false; }
    else if (!pile.open) { pile = { tab: 'all', open: true }; sheet = 'pile'; } // opens by itself, once for each choice
    modal(); runBot();
  }

  // ------------------------------------------------------------ input
  const ON = {
    card(el) {
      const id = el.dataset.id, q = G.pending[0];
      if (sheet === 'foe') sheet = null; // a card on the rival's whole board: back to the table with it
      if (q && myTurn()) { if (aimable().includes(id)) { if (q.t === 'react') { aim = id; render(); } else act({ type: 'choose', id }); } return; }
      if (sel && sel.id !== id && aimable().includes(id)) { aim = aim === id ? null : id; render(); return; }
      if (trade === 'card' && myTurn() && actor().hand.includes(id)) { ON.toss(el); return; }
      const z = zonesFor(id);
      if (!sel || sel.id !== id) { clear(); sel = { id, zone: z[0] || 'none' }; }
      render();
    },
    zone(el) { if (sel && sel.zone !== el.dataset.zone) { sel.zone = el.dataset.zone; clear(); render(); } },
    target(el) { aim = el.dataset.id || null; render(); },
    seat(el) { view = +el.dataset.n; if (aim && E.victim(G, actor(), aim) !== G.players[view]) aim = null; render(); },
    reactor(el) { aim = el.dataset.id; render(); },
    pick(el) { act({ type: 'choose', id: el.dataset.id }); },
    die(el) {
      const id = +el.dataset.die, q = G.pending[0];
      if (!myTurn()) return;
      if (q) {
        if (!['set', 'reroll', 'react'].includes(q.t)) return;
        if (q.t === 'set') { picked = [id]; render(); return; }
      } else if (!sel) { say('Choose a card first, then place dice on it.'); const h = $('.clicks .on'); if (h) { h.classList.remove('nudge'); void h.offsetWidth; h.classList.add('nudge'); } return; }
      hint = null; picked = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id];
      render();
    },
    trade(el) { const k = el.dataset.kind; if (k === 'strength') { act({ type: 'trade', kind: k }); return; } const was = trade; sel = null; clear(); trade = was === k ? null : k; render(); },
    toss(el) { act({ type: 'trade', kind: 'card', id: el.dataset.id }); },
    swap(el) { act({ type: 'trade', kind: trade, color: el.dataset.c }); },
    val(el) { act({ type: 'choose', ...(picked.length ? { die: picked[0] } : {}), value: +el.dataset.v }); },
    gain(el) { act({ type: 'choose', color: el.dataset.c }); },
    choose() { act({ type: 'choose', dice: picked, ...(aim ? { id: aim } : {}) }); },
    skip() { act({ type: 'choose', skip: true }); },
    go() { act(action()); },
    clear() { clear(); render(); },
    close() { sel = null; clear(); render(); },
    suggest() {
      if (T.on && !T.free) { const x = T.suggest(); if (x) { hint = { key: 'lesson', at: '', list: [x], i: 0 }; showHint(); render(); } return; }
      const a = G.pending.length ? null : action(), one = a && zonesFor(a.id).length, key = one ? a.id + sel.zone : 'turn';
      if (hint && hint.at === JSON.stringify(G) && (hint.key === 'turn' || hint.key === key)) hint.i = (hint.i + 1) % hint.list.length; // press again: the next idea
      else {
        let list = one ? Bot.suggest(G, a.type, a.id, a.track) : Bot.ideas(G);
        const none = !list.length && noIdea(a);
        if (none) list = Bot.ideas(G).map((x, i) => (i ? x : { ...x, none })); // say why, then show the best other move
        hint = { key: none ? 'turn' : key, at: JSON.stringify(G), list, i: 0 };
      }
      showHint(); render();
    },
    doHint() { act(hint.list[hint.i].action); },
    undo() { G = JSON.parse(undo); undo = null; clear(); if (sel) { const z = zonesFor(sel.id); sel = z.length ? { id: sel.id, zone: z[0] } : null; } store.save(); render(); },
    next() { act({ type: 'nextPhase' }); },
    end() { act({ type: 'endTurn' }); },
    report() { const old = G.reports.shift(); G.status === 'over' && !G.reports.length ? store.clear() : store.save(); render(); Fx.report(G.reports[0], G); if (old && old.type === 'age' && !old.final) ageTitle(G.age); },
    audio(el) { Fx.toggle(el.dataset.k); document.querySelectorAll('.audio').forEach((x) => { x.outerHTML = Fx.buttons(); }); const b = $(`.audio [data-k=${el.dataset.k}]`); if (b) b.focus({ preventScroll: true }); },
    rules() { sheet = 'learn'; modal(); },
    how(el) { sheet = 'rules'; page = +el.dataset.n; modal(); },
    lesson(el) { if (online) return; if (T.on) T.stop(); else parked = G; clearTimeout(timer); sheet = null; T.begin(+el.dataset.n); window.scrollTo(0, 0); },
    cards() { sheet = 'cards'; modal(); },
    catTab(el) { cat = { tab: el.dataset.tab, age: 0, pick: null }; modal(); },
    catAge(el) { cat.age = +el.dataset.n; modal(); },
    catPick(el) { listTop = $('.bookbody').scrollTop; cat.pick = el.dataset.pick; modal(); $('[data-key=cback]').focus({ preventScroll: true }); },
    catStep(el) { const l = Guide.shown(cat), x = l[l.findIndex((c) => c.id === cat.pick) + +el.dataset.n]; if (x) { cat.pick = x.id; modal(); } },
    catBack() { const was = cat.pick; cat.pick = null; modal(); $('.bookbody').scrollTop = listTop; const el = $(`[data-pick="${was}"]`); if (el) el.focus({ preventScroll: true }); },
    pile() { sheet = 'pile'; modal(); },
    pileTab(el) { pile.tab = el.dataset.tab; modal(); },
    pileCard(el) {
      const id = el.dataset.pick, q = taking(); if (!q) return;
      picked = picked.includes(id) ? picked.filter((x) => x !== id) : [...(q.n === 1 ? [] : picked), id].slice(-q.n); // one too many: the first one goes back
      modal();
    },
    takeCards() { const cards = picked.slice(); sheet = null; act({ type: 'choose', cards }); },
    credits() { sheet = 'credits'; modal(); },
    foe() { sheet = 'foe'; modal(); },
    view() { compact = !compact; try { localStorage.setItem('cardice-view', compact ? 'compact' : 'standard'); } catch (e) { /* not remembered */ } render(); window.scrollTo(0, 0); },
    log() { sheet = 'log'; modal(); },
    new() { if (T.on) { T.leave(); return; } if (G.status === 'over') { home(); modal(); } else { sheet = 'new'; modal(); } },
    home() { sheet = null; home(); modal(); },
    shut() { sheet = null; modal(); runBot(); },
    resume() {
      const s = store.load();
      if (!s.online) { G = s; render(); return; }
      online = { host: true, seat: 0, code: s.online.code, me: s.players[0].name, count: s.players.length, seats: s.players.map((p) => ({ name: p.name, id: null })), S: s, seq: 1, got: 0, reopen: true };
      G = null; adopt(JSON.stringify(s), 1, true); note(`Opening room ${s.online.code} again…`);
      Net.host(onHost, s.online.code).catch((x) => note(`${x.message} The game goes on here, without the room.`));
    },
    joinAsk() { online = { host: false, seat: 1, joinForm: true, me: ($('#start [name=a]') || {}).value || '' }; lobby(); },
    rejoin() { const r = Net.remembered(); online = { host: false, seat: 1 }; joinRoom(r.code, r.name); },
    netLeave() { home(); },
    netStart() { hostStart(); },
    copyCode() { const c = online && online.code; if (!c) return; const ok = () => note(`Room code ${c} copied: paste it to your friends.`); if (navigator.clipboard) navigator.clipboard.writeText(c).then(ok, () => note(`Room code: ${c}`)); else note(`Room code: ${c}`); },
    story() { story(); },
    beat() { if (beat < TALE.length - 1) { beat++; tell(); } else ON.leave(); },
    leave() { try { localStorage.setItem(SEEN, '1'); } catch (e) { /* storage may be blocked */ } home(); },
  };
  const CLICK = { die: 'pick', card: 'pick', rules: 'page', cards: 'page', how: 'page', lesson: 'shuffle', catTab: 'page', pile: 'page', pileTab: 'page', pileCard: 'pick', catPick: 'take', catStep: 'deal', story: 'page', beat: 'page', credits: 'page' };
  document.addEventListener('click', (e) => { const el = e.target.closest('[data-act]'); if (el && !el.disabled && CLICK[el.dataset.act]) Fx.sound(CLICK[el.dataset.act]); if (el && !el.disabled && ON[el.dataset.act]) ON[el.dataset.act](el); });
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role=button]')) { e.preventDefault(); e.target.click(); }
    if (beat >= 0 && e.key === 'ArrowRight') ON.beat();
    if (beat > 0 && e.key === 'ArrowLeft') { beat--; tell(); }
    if (beat >= 0 && e.key === 'Escape') { ON.leave(); return; }
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step && sheet === 'cards' && cat.pick) ON.catStep({ dataset: { n: step } });
    if (step && sheet === 'rules' && page + step >= 0 && page + step < Guide.pages) { page += step; modal(); }
    if (e.key === 'Escape') { if (sheet === 'cards' && cat.pick) ON.catBack(); else if (sheet) ON.shut(); else if (G && sel && !G.reports.length) ON.close(); }
  });
  document.addEventListener('change', (e) => { if (['mode', 'count'].includes(e.target.name)) names(); });
  function names() { // one name for each person at this screen
    const f = new FormData($('#start')), n = f.get('mode') === 'two' ? +f.get('count') : 1;
    document.querySelectorAll('#start .names .field').forEach((el, i) => { el.hidden = i >= n; });
  }
  function joinRoom(code, name) {
    code = String(code || '').trim().toUpperCase(); name = String(name || '').trim().slice(0, 16);
    Object.assign(online, { code, me: name, lobby: null, joinForm: false });
    if (code.length !== 6) { online.lobby = 'The room code has 6 letters.'; online.joinForm = true; lobby(); return; }
    if (!name) { online.lobby = 'Type your name first.'; online.joinForm = true; lobby(); return; }
    lobby();
    Net.join(onGuest, code, name).catch((x) => { online.lobby = x.message; online.joinForm = true; lobby(); });
  }
  document.addEventListener('submit', (e) => {
    e.preventDefault();
    if (e.target.id === 'joinf') { const j = new FormData(e.target); joinRoom(j.get('code'), j.get('name')); return; }
    const f = new FormData(e.target), two = f.get('mode') === 'two', n = +f.get('count') || 2;
    if (f.get('mode') === 'online') { // host a room, then wait for the friend
      online = { host: true, seat: 0, me: f.get('a').trim() || 'Player 1', count: n, seats: [{ name: f.get('a').trim() || 'Player 1', id: null }], code: null, S: null, lobby: null };
      lobby(); Net.host(onHost).catch((x) => { online.lobby = x.message; lobby(); });
      return;
    }
    G = E.newGame({ players: Array.from({ length: n }, (_, i) => (i && !two ? { name: n > 2 ? `Computer ${i}` : 'Computer', bot: true } : { name: f.get('abcd'[i]).trim() || `Player ${i + 1}` })) });
    sel = null; clear(); undo = null; doing = ''; lastDice = {}; store.save(); render();
    Fx.sound('shuffle'); ageTitle(1);
  });

  // a large picture of the card under the mouse, beside it and never in the way of a click
  let zoomed = null, zoomTimer = 0;
  function unzoom() { clearTimeout(zoomTimer); zoomed = null; $('#zoom').className = ''; }
  function zoom(el, id) {
    if (!G || !el.isConnected) return;
    const box = $('#zoom'), ages = el.dataset.age, r = el.getBoundingClientRect(), W = document.documentElement.clientWidth, H = window.innerHeight, gap = 14;
    const owner = !ages && E.ownerOf(G, id), unit = owner && E.unitOf(owner, id);
    const w = Math.min(380, W * 0.4, (H - 2 * gap) * 5 / 7), h = w * 7 / 5, right = r.right + gap + w <= W - gap, left = r.left - gap - w >= gap;
    box.style.width = w + 'px';
    box.style.left = (right && (!left || r.left + r.right < W) ? r.right + gap : left ? r.left - gap - w : r.left + r.right < W ? W - w - gap : gap) + 'px';
    box.style.top = Math.max(gap, Math.min(H - h - gap, (r.top + r.bottom - h) / 2)) + 'px';
    box.innerHTML = ages ? Guide.ageCard(id, G.age) : V.card(id, { unit, kept: keptOf(id) });
    if (ages) box.style.top = Math.max(gap, Math.min(H - box.offsetHeight - gap, (r.top + r.bottom - box.offsetHeight) / 2)) + 'px';
    box.className = 'on';
  }
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const el = e.target.closest && e.target.closest('#app [data-id],#app [data-card],#app [data-age]'), id = el && (el.dataset.id || el.dataset.card || el.dataset.age);
    if (!el || !(byId[id] || el.dataset.age) || $('#modal').firstChild) { if (zoomed) unzoom(); return; }
    if (zoomed === el) return;
    const quick = $('#zoom').className; // already looking at cards: no wait for the next one
    unzoom(); zoomed = el;
    if (quick) zoom(el, id); else zoomTimer = setTimeout(() => zoom(el, id), 150);
  });
  document.addEventListener('pointerdown', unzoom);
  document.addEventListener('scroll', unzoom, true);
  document.documentElement.addEventListener('pointerleave', unzoom);

  window.Cardice = { get state() { return G; }, lesson(n) { ON.lesson({ dataset: { n } }); } }; // handy in the console while designing
  let seen = false; try { seen = !!localStorage.getItem(SEEN); } catch (e) { /* same */ }
  if (seen) home(); else story();
})();
