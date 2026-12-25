/* Movement and sound. It only watches what changed between two states of the game and shows it:
   nothing here can change the game. Sounds are CC0 recordings, see assets/sounds/CREDITS.txt. */
(function (root) {
  const V = root.View;
  const still = root.matchMedia ? root.matchMedia('(prefers-reduced-motion:reduce)') : { matches: false };

  // ------------------------------------------------------------ sound
  const SOUNDS = { // name: [volume, files]; one of the files is chosen each time
    roll: [0.75, 'roll-1', 'roll-2', 'roll-3'], die: [0.6, 'die-1', 'die-2'], pick: [0.4, 'pick-1', 'pick-2'],
    deal: [0.5, 'deal-1', 'deal-2', 'deal-3'], shuffle: [0.6, 'shuffle'], take: [0.55, 'take'], summon: [0.75, 'summon-1', 'summon-2'], page: [0.45, 'page'],
    coins: [0.35, 'coins-1', 'coins-2'], build: [0.4, 'build'], retire: [0.5, 'retire'], error: [0.25, 'error'],
    sword: [0.4, 'sword-1', 'sword-2', 'sword-3'], block: [0.45, 'block'], defeat: [0.6, 'defeat'], spell: [0.75, 'spell-1', 'spell-2'],
    challenge: [0.55, 'challenge'], age: [0.6, 'age'], win: [0.7, 'win'], lose: [0.65, 'lose'],
  };
  const pool = {}, set = { sound: true, music: true };
  for (const k in set) try { set[k] = localStorage.getItem('cardice-' + k) !== 'off'; } catch (e) { /* storage may be blocked */ }
  function sound(name, wait = 0) {
    if (!set.sound) return;
    if (wait) { setTimeout(() => sound(name), wait); return; }
    const [volume, ...files] = SOUNDS[name], f = files[Math.floor(Math.random() * files.length)], list = pool[f] || (pool[f] = []);
    let a = list.find((x) => x.paused || x.ended);
    if (!a) { if (list.length > 3) return; a = new Audio(`assets/sounds/${f}.ogg`); list.push(a); }
    a.volume = volume; a.currentTime = 0;
    const p = a.play(); if (p) p.catch(() => { /* no sound before the first click, or an old browser */ });
  }
  function toggle(k) {
    set[k] = !set[k];
    try { localStorage.setItem('cardice-' + k, set[k] ? 'on' : 'off'); } catch (e) { /* same */ }
    if (k === 'sound') sound('coins'); else music();
  }

  // quiet background music: two calm pieces in turn. Browsers allow it only after the first click.
  const TUNES = ['music-1', 'music-2'], LOUD = 0.22, REST = 4000;
  let tune = null, piece = 0, fade = 0, rest = 0;
  function music() {
    clearInterval(fade);
    const want = set.music && !document.hidden;
    if (!tune) {
      if (!want) return;
      tune = new Audio(`assets/sounds/${TUNES[piece]}.ogg`); tune.volume = 0;
      tune.onended = () => { piece = (piece + 1) % TUNES.length; tune = null; clearTimeout(rest); rest = setTimeout(() => { rest = 0; music(); }, REST); };
    }
    const t = tune;
    if (want) { const p = t.play(); if (p) p.catch(() => { /* waits for a click */ }); }
    fade = setInterval(() => { // comes and goes softly
      const v = Math.max(0, Math.min(LOUD, t.volume + (want ? 0.01 : -0.04))); t.volume = v;
      if (v === (want ? LOUD : 0)) { clearInterval(fade); if (!want) t.pause(); }
    }, 60);
  }
  document.addEventListener('visibilitychange', music);
  const wake = () => { if (set.music && (!tune || tune.paused) && !rest) music(); };
  ['pointerup', 'keyup'].forEach((e) => document.addEventListener(e, wake));

  // the two buttons, for the header and the start screen
  const PIC = { sound: '<path d="M4 9v6h4l5 4V5L8 9z"/><path class="on" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/><path class="off" d="m16 9.5 5 5m0-5-5 5"/>', music: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/><path class="off" d="M3 4l18 17"/>' };
  const NAME = { sound: 'Effects', music: 'Music' };
  const buttons = () => `<span class="audio">${['sound', 'music'].map((k) => `<button type="button" class="btn ghost snd ${set[k] ? '' : 'mute'}" data-act="audio" data-k="${k}" data-key="${k}" aria-pressed="${set[k]}" title="${NAME[k]}: ${set[k] ? 'on' : 'off'}"><svg viewBox="0 0 24 24" aria-hidden="true">${PIC[k]}</svg>${NAME[k]}</button>`).join('')}</span>`;

  function report(r, G) { // the sound of the report on screen
    if (!r) return;
    const lost = () => G.winner !== null && G.players[G.winner].bot;
    if (r.type === 'battle') {
      sound(r.how === 'spell' ? 'spell' : 'sword');
      sound(r.target.startsWith('player') || r.dead || r.fell ? 'defeat' : 'block', 420);
    } else if (r.type === 'fall') sound(r.final ? (lost() ? 'lose' : 'win') : G.players[r.who].bot ? 'defeat' : 'lose');
    else sound(r.final ? (lost() ? 'lose' : 'win') : 'age');
  }

  // ------------------------------------------------------------ where everything is
  const rect = (el) => { const r = el && el.getBoundingClientRect(); return r && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width } : null; };
  const all = (sel, key) => { const m = new Map(); document.querySelectorAll(sel).forEach((el) => { const k = el.dataset[key]; if (!m.has(k)) m.set(k, el); }); return m; };
  const CARD = '.stage .pickcard[data-id],.stage .chip[data-id],.stage .lower[data-card]';
  function look() {
    const cards = new Map(); document.querySelectorAll(CARD).forEach((el) => cards.set(el.dataset.id || el.dataset.card, el));
    return { dice: all('.stage [data-d]', 'd'), pools: all('.stage [data-pool]', 'pool'), marks: all('.stage [data-mk]', 'mk'), deck: document.querySelector('.deck'), cards };
  }
  function snap() { // before a change
    const l = look(), r = (m) => new Map([...m].map(([k, el]) => [k, rect(el)]));
    return { dice: r(l.dice), pools: r(l.pools), marks: r(l.marks), cards: r(l.cards), deck: rect(l.deck) };
  }
  function diceOf(G) {
    const m = new Map();
    G.players.forEach((p) => {
      p.free.forEach((d) => m.set(String(d.id), { d, at: 'free', p: p.index }));
      p.dice.forEach((d) => m.set(String(d.id), { d, at: 'active', p: p.index }));
      p.units.forEach((u) => [u.summon, ...u.tracks].forEach((row, i) => row.forEach((d) => d && m.set(String(d.id), { d, at: 'card ' + u.id, p: p.index, unit: u, row: i }))));
    });
    return m;
  }
  function cardsOf(G) {
    const m = new Map();
    G.market.forEach((id) => m.set(id, { at: 'market' }));
    G.players.forEach((p) => {
      p.hand.concat(p.reserved).forEach((id) => m.set(id, { at: 'hand', p: p.index }));
      p.units.forEach((u) => m.set(u.id, { at: 'play', p: p.index, unit: u }));
      p.retired.forEach((id) => m.set(id, { at: 'retired', p: p.index })); p.trophies.forEach((id) => m.set(id, { at: 'trophy', p: p.index }));
    });
    return m;
  }

  // ------------------------------------------------------------ movement
  const layer = () => document.getElementById('fly');
  const seen = (r) => r && r.y > -80 && r.y < root.innerHeight + 80;
  function hide(el, ms) { if (el) el.animate([{ opacity: 0 }, { opacity: 0 }], { duration: ms }); }
  function fly(html, from, to, o) { // a picture travels in an arc from one place to another
    if (!from || !to || !(seen(from) || seen(to))) return;
    const w = Math.max(from.w, to.w), box = document.createElement('div');
    box.className = 'flyer'; box.style.width = w + 'px'; box.innerHTML = html; layer().append(box);
    const at = (r, dy, spin) => `translate(${r.x}px,${r.y + dy}px) translate(-50%,-50%) rotate(${spin}deg) scale(${r.w / w})`;
    const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, w: (from.w + to.w) / 2 * 1.12 };
    const t = box.animate([{ transform: at(from, 0, 0) }, { transform: at(mid, -(o.arc || 24), (o.spin || 0) * 0.6) }, { transform: at(to, 0, o.spin || 0), opacity: o.fade ? 0 : 1 }], { duration: o.ms, delay: o.wait || 0, easing: 'cubic-bezier(.35,.1,.25,1)', fill: 'both' });
    const gone = () => box.remove(); t.onfinish = gone; t.oncancel = gone;
    setTimeout(gone, o.ms + (o.wait || 0) + 400); // also when the page sleeps in the background
  }
  function pop(where, text, good) { // +3 rises from a number
    const r = rect(where); if (!seen(r)) return;
    const b = document.createElement('b'); b.className = `pop ${good ? 'good' : 'bad'}`; b.textContent = text; b.style.left = r.x + 'px'; b.style.top = r.y + 'px'; layer().append(b);
    setTimeout(() => b.remove(), 1500);
  }

  // ------------------------------------------------------------ big moments: a picture over the whole width, gone after two seconds or at a click
  let show = null;
  function stage(html, cls, ms) {
    if (still.matches || document.hidden) return;
    if (show) show.remove();
    const box = document.createElement('div'); box.className = `moment ${cls}`; box.setAttribute('aria-hidden', 'true'); box.innerHTML = html; document.body.append(box); show = box;
    const gone = () => { box.remove(); if (show === box) show = null; };
    box.addEventListener('pointerdown', gone); setTimeout(gone, ms);
  }
  const title = (big, small, age) => stage(`<div class="agecard a${age}"><i></i><b>${big}</b><span>${small}</span><i></i></div>`, `newage a${age}`, 2300);
  function entrance(id, p) {
    const c = root.DATA.byId[id];
    stage(`<div class="lordband"><i><u style="background-image:url(assets/scenes/${c.faction}-${c.age}.webp)"></u></i><img src="assets/art/${c.art}.webp" alt=""><p><small>${V.esc(p.name)} summons a Warlord</small><b>${V.esc(c.name)}</b></p></div>`, 'lord', 2600);
    sound('age', 250);
  }

  /* shot: snap() taken before; A, B: the state before and after; turned: the table was turned to the other player */
  function play(shot, A, B, turned) {
    const da = diceOf(A), db = diceOf(B), ca = cardsOf(A), cb = cardsOf(B), shown = B.reports.length > A.reports.length;
    const moves = []; // [die, from, to]
    db.forEach((n, id) => { const w = da.get(id); if (!w || w.at !== n.at) moves.push([id, w, n]); });
    da.forEach((w, id) => { if (!db.has(id)) moves.push([id, w, null]); });
    const rolled = moves.filter(([, w, n]) => n && n.at === 'active'), placed = moves.filter(([, w, n]) => n && w && w.at === 'active' && n.at.startsWith('card'));
    const dealt = B.market.filter((id) => !A.market.includes(id)), changed = [...cb].filter(([id, n]) => ca.has(id) && ca.get(id).at !== n.at), drawn = [...cb].filter(([id, n]) => n.at === 'hand' && !ca.has(id));

    // sound
    if (shown) report(B.reports[A.reports.length], B);
    else {
      const went = (at) => changed.some(([, n]) => n.at === at);
      if (rolled.length) sound('roll');
      else if (went('play')) sound('summon');
      else if (went('hand') || drawn.length) sound('take');
      else if (placed.length) {
        placed.slice(0, 3).forEach((_, i) => sound('die', i * 90));
        if (placed.some(([, , n]) => n.row && root.DATA.byId[n.unit.id].tracks[n.row - 1].kind.includes('construct'))) sound('build', 260);
      } else if (moves.some(([, w, n]) => !w && n)) sound('die');
      else if (A.phase !== B.phase && !dealt.length) sound('page');
      if (went('retired')) sound('retire', 120);
      if (B.players.some((p, i) => p.dice.some((d) => { const w = A.players[i].dice.find((x) => x.id === d.id); return w && w.v !== d.v; }))) sound('die');
      if (B.players.some((p, i) => p.glory > A.players[i].glory)) sound('coins', 160);
      if (B.bonuses.some((b) => b.claimed !== null && A.bonuses.some((x) => x.id === b.id && x.claimed === null))) sound('challenge', 350);
    }
    if (B.age > A.age) sound('shuffle', shown ? 1100 : 0);
    if (!shown) dealt.slice(0, 5).forEach((_, i) => sound('deal', 150 + i * 110));

    // movement
    if (still.matches || document.hidden || !layer() || !layer().animate) return;
    const now = look(), poolAt = (p) => rect(now.pools.get(String(p)));
    dealt.forEach((id, i) => { // from the deck to the market
      const el = now.cards.get(id), to = rect(el), from = rect(now.deck), z = el.currentCSSZoom || 1; if (!to || !from) return;
      el.animate([{ transform: `translate(${(from.x - to.x) / z}px,${(from.y - to.y) / z}px) rotate(-14deg) scale(.25)`, opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: 'none' }], { duration: 480, delay: i * 110, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' });
    });
    B.players.forEach((p, i) => {
      const w = A.players[i], g = p.glory - w.glory, s = p.strength - w.strength, find = (k) => document.querySelector(`.stage [data-stat="${k}${i}"]`);
      if (g) pop(find('g'), `${g > 0 ? '+' : '−'}${Math.abs(g)}`, g > 0);
      if (s) pop(find('s'), `${s > 0 ? '+' : '−'}${Math.abs(s)}`, s > 0);
      const el = now.marks.get(String(i)), a = shot.marks.get(String(i)), b = rect(el), z = (el && el.currentCSSZoom) || 1;
      if (g && a && b) el.animate([{ translate: `${(a.x - b.x) / z}px ${(a.y - b.y) / z}px`, zIndex: 5 }, { translate: `${(a.x - b.x) / z / 2}px ${(a.y - b.y) / z / 2 - 22}px`, zIndex: 5 }, { translate: '0 0', zIndex: 5 }], { duration: 700, easing: 'ease-in-out' });
    });
    const lord = changed.find(([id, n]) => n.at === 'play' && root.DATA.byId[id].faction === 'warlord');
    if (lord && !shown) entrance(lord[0], B.players[lord[1].p]);
    if (turned || shown) return;
    changed.forEach(([id, n]) => {
      const w = ca.get(id), el = now.cards.get(id), small = n.at === 'retired' || n.at === 'trophy';
      fly(w.unit ? V.strip(id, { unit: w.unit }) : V.card(id), shot.cards.get(id), rect(el), { ms: 520, arc: 46, fade: small || n.at === 'play' });
      if (!small) hide(el, n.at === 'play' ? 330 : 500);
    });
    drawn.forEach(([id], i) => { const el = now.cards.get(id); fly(V.card(id), rect(now.deck), rect(el), { ms: 520, arc: 46, wait: i * 90 }); hide(el, 500 + i * 90); }); // from the discard pile
    moves.slice(0, 30).forEach(([id, w, n], i) => {
      const el = n && n.at !== 'free' ? now.dice.get(id) : null, roll = n && n.at === 'active' && (!w || w.at === 'free'), wait = roll ? i * 35 : i * 22, ms = roll ? 620 : 430;
      const from = w ? (w.at === 'free' ? shot.pools.get(String(w.p)) : shot.dice.get(id)) : rect(now.deck), to = n ? (n.at === 'free' ? poolAt(n.p) : rect(el)) : rect(now.deck);
      if (!from || !to) return;
      const size = (r, at) => ({ ...r, w: at ? Math.min(r.w, 34) : 14 });
      fly(V.die({ c: (n || w).d.c, v: (n || w).d.v || 1 }), size(from, w), size(to, n), { ms, wait, spin: roll ? 540 : 0, arc: roll ? 60 : 26, fade: !n });
      hide(el, wait + ms - 20);
    });
  }

  root.Fx = { sound, toggle, buttons, report, snap, play, title };
})(window);
