/* The interactive tutorial. It plays the lessons of js/lessons.js on the normal table, with the normal interface:
   the words of each step stand in a small window that floats above the game (#helper) and can be dragged.
   It prepares a position, marks the place to look at, accepts only the move of the lesson, and goes on.
   js/ui.js gives it a host: the state, the choices on the screen, and act(). */
(function (root) {
  const { LESSONS, PARTS, rig, resolve, matches, fortune, find } = root.Lessons, E = root.Engine, V = root.View;
  const KEY = 'cardice-lessons';
  const $ = (s) => document.querySelector(s), all = (s) => [...document.querySelectorAll(s)];
  let host = null, on = false, n = 0, s = 0, shots = [], answer = null, auto = false, busy = 0, token = 0, seen = '', loop = 0, pressed = '';

  // ------------------------------------------------------------ progress, kept in this browser
  const read = () => { try { const x = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(x) ? x : []; } catch (e) { return []; } };
  const progress = () => { const done = read(); return { done, count: LESSONS.filter((l) => done.includes(l.id)).length, total: LESSONS.length, next: Math.max(0, LESSONS.findIndex((l) => !done.includes(l.id))) }; };
  function finish(id) { const d = read(); if (!d.includes(id)) try { localStorage.setItem(KEY, JSON.stringify([...d, id])); } catch (e) { /* storage may be blocked */ } }

  // pictures in the words: {attack} {ward.gold} {R4} {Y?} {B*} {*3} {cards2}
  const fmt = (t) => t.replace(/\{([^}]+)\}/g, (m, k) => {
    if (/^[RBY][1-6]$/.test(k)) return `<span class="say">${V.die({ c: k[0], v: +k[1] })}</span>`;
    if (/^[RBY]\?$/.test(k)) return V.mini(k[0], '?');
    if (/^[RBY]\*$/.test(k)) return V.mini(k[0], V.ic('reroll'), 99);
    if (/^\*\d$/.test(k)) return V.mini('*', k[1]);
    if (/^cards\d$/.test(k)) return V.cards(+k[5]);
    if (/\.(silver|gold)$/.test(k)) return `<span class="tok">${V.ic(...k.split('.'))}</span>`; // on dark, as on the cards
    return V.ic(...k.split('.'));
  });

  const lesson = () => LESSONS[n], step = () => lesson().steps[s] || null; // null: the lesson is complete
  const free = () => on && !!step() && !!step().free;

  // ------------------------------------------------------------ moving through a lesson
  function begin(i) { on = true; n = i; shots = []; go(0); if (!loop) loop = requestAnimationFrame(frame); }
  function stop() { on = false; token++; cancelAnimationFrame(loop); loop = 0; $('#spot').innerHTML = ''; $('#helper').innerHTML = ''; $('#helper').dataset.now = ''; shape = ''; placed = ''; moved = false; }
  function go(i, back) {
    const x = lesson().steps[i]; s = i; answer = null; seen = ''; token++; busy = 0;
    if (!x) { finish(lesson().id); root.Fx.sound('challenge'); draw(); return; }
    if (back) host.load(JSON.parse(shots[i])); // the table as it was at this step
    else {
      if (x.set) host.load(rig(x.set));
      shots[i] = JSON.stringify(host.G);
    }
    const tapped = lesson().steps.slice(0, i).reverse().find((y) => y.tap);
    if (tapped && !x.set && x.at && String(x.at).includes('.big') && !host.sel) host.select(find(tapped.tap).id);
    if (x.foe) { busy = 1; const t = token; setTimeout(() => foe(x, t, 0), 1100); }
    draw();
  }
  function foe(x, t, i) { // the rival moves by itself, one move after the other
    if (!on || t !== token) return;
    auto = true; host.act(resolve(host.G, x.foe[i])); auto = false;
    if (x.foe[i + 1]) setTimeout(() => foe(x, t, i + 1), 1100); else { busy = 0; draw(); }
  }
  const next = () => go(s + 1);

  // js/ui.js asks before every move, and tells when it is done
  function may(a) {
    const x = step();
    if (auto || (x && x.free)) return true;
    if (x && x.do && matches(host.G, x.do, a)) { fortune(host.G, x); return true; }
    host.note(!x || !x.do ? 'First read this step, then press Continue.' : 'That is a legal idea, but not the move of this lesson. Look at the marked place, or press Suggest.');
    const el = $('.lesson .clicks .on'); if (el) { el.classList.remove('nudge'); void el.offsetWidth; el.classList.add('nudge'); }
    return false;
  }
  function did() { if (!auto && !free()) next(); else draw(); }
  function suggest() { // the Suggest button: the move of this step, put on the table; the player confirms it
    const x = step(); if (!x || busy) return null;
    if (x.tap) { host.select(find(x.tap).id); return null; }
    if (!x.do) { host.note('Read this step, then press Continue.'); return null; }
    return { action: resolve(host.G, x.do), say: 'This is the move of the lesson. Now confirm it.' };
  }

  // ------------------------------------------------------------ where to click now
  const CSSid = (k) => CSS.escape(k);
  function aimed() { // [the words, the places]
    const x = step(), G = host.G; if (!x) return ['', []];
    const get = (sel) => all(sel).filter((e) => e.offsetParent !== null || e.closest('#modal'));
    if (x.report) return ['Read the result, then close the window', get('#modal [data-key=rep]')];
    if (x.tap) { const id = find(x.tap).id; return [`Click ${x.tap}`, get(`.stage [data-act=card][data-id="${id}"]`).slice(0, 1)]; }
    if (!x.do || x.free) return ['', (x.at ? [].concat(typeof x.at === 'function' ? x.at() : x.at) : []).flatMap(get)];
    const w = x.do, a = resolve(G, w), sel = host.sel, key = (k) => get(`[data-key="${CSSid(k)}"]`), label = (els) => (els[0] ? els[0].textContent.trim() : '');
    const name = (id) => root.DATA.byId[id].name.split(' ').slice(0, /^(Sir|Dame|Lord|Warlord)/.test(root.DATA.byId[id].name) ? 2 : 1).join(' ');
    const needDice = () => { // dice still to click, or a wrong one to give back
      if (!a.dice) return null;
      const p = G.players[0], got = host.picked.map((id) => p.dice.find((d) => d.id === id)).filter(Boolean), left = w.dice.trim().split(/\s+/);
      const fits = (d, t) => (t[0] === '*' || t[0] === d.c) && (!t[1] || +t[1] === d.v);
      const wrong = got.filter((d) => { let i = left.findIndex((t) => t.length > 1 && fits(d, t)); if (i < 0) i = left.findIndex((t) => fits(d, t)); if (i < 0) return true; left.splice(i, 1); return false; });
      const tray = (ds) => ds.flatMap((d) => get(`.panel .tray [data-die="${d.id}"]`).slice(0, 1));
      if (wrong.length) return ['One of these dice is not for this move. Click it again to take it back', tray(wrong)];
      if (!left.length) return null;
      const open = p.dice.filter((d) => !host.picked.includes(d.id)), marks = open.filter((d) => left.some((t) => fits(d, t)));
      return [left.length > 1 ? `Click ${w.dice.match(/[RBY]\d/) ? 'the marked dice' : `${left.length} dice`}${w.card === 'Ironfang' ? ' from left to right' : ''}` : 'Click a marked die', tray(w.card === 'Ironfang' ? marks.filter((d) => fits(d, left[0])).slice(0, 1) : marks)];
    };
    if (w.type === 'nextPhase' || w.type === 'endTurn') { const e = key('end'); return [`Press “${label(e)}”`, e]; }
    if (w.type === 'trade') {
      if (w.kind === 'strength' || host.trade !== w.kind) { const e = get(`.seat:not(.foe) [data-act=trade][data-kind=${w.kind}]`); return ['Click this trade on your board', e]; }
      return w.kind === 'die' ? ['Choose the colour', get(`.panel [data-act=swap][data-c=${w.color}]`)] : [`Choose ${w.card}`, get(`.panel [data-act=toss][data-id="${a.id}"]`)];
    }
    if (w.type === 'choose') {
      if (w.cards) {
        if (!$('#modal .catgrid')) return ['Open the discard pile', key('pileb')];
        const miss = a.cards.filter((id) => !host.picked.includes(id));
        return miss.length ? [`Choose ${miss.map(name).join(' and ')}`, miss.flatMap((id) => get(`#modal [data-pick="${id}"]`))] : ['Take the card', key('take')];
      }
      if (w.die) return host.picked[0] === a.die || (w.any && host.picked.length) ? ['Choose the new value', w.any ? get('.panel .vals') : key('v' + w.value)] : ['Click the marked die', get(`.panel .tray [data-die="${a.die}"]`)];
      if (w.color) return ['Choose the colour', w.any ? get('.panel .colors') : key('g' + w.color)];
      if (w.dice) return needDice() || ['Confirm it', key('cho')];
      if (w.value) return ['Choose the value', key('v' + w.value)];
      if (w.card) return [`Choose ${name(a.id)}`, get(`.panel [data-act=pick][data-id="${a.id}"]`)];
      return ['', []];
    }
    const zone = w.type === 'activate' ? 'track' + w.track : w.type;
    if (!sel || sel.id !== a.id) return [`Click ${name(a.id)}`, get(`.stage [data-act=card][data-id="${a.id}"]`).slice(0, 1)];
    if (sel.zone !== zone) { const e = get(`.panel .tabs [data-zone=${zone}]`); return [`Choose ${label(e)}`, e]; }
    const t = a.target || a.strike || a.replace;
    if (t && host.aim !== t) return [a.replace ? `Choose the card to replace: ${name(t)}` : `Choose the target${t.startsWith('player') ? '' : `: ${name(t)}`}`, get(`.panel [data-act=target][data-id="${t}"]`)];
    const d = needDice(); if (d) return d;
    const e = key('go'); return [`Press “${label(e)}”`, e];
  }

  // ------------------------------------------------------------ the picture
  function draw() {
    if (!on) return;
    const G = host.G, L = lesson(), x = step();
    if (x && x.report && !G.reports.length) { next(); return; }
    if (x && x.tap && host.sel && host.sel.id === find(x.tap).id) { next(); return; }
    if (x && x.free && x.until(G)) { next(); return; }
    const box = $('#helper');
    const [now] = aimed(), right = x && x.quiz && answer === x.quiz.ok, wait = x && (x.do || x.tap || x.report || (x.quiz && !right) || busy);
    const btn = (what, text, main) => `<button type="button" class="btn ${main ? 'main' : ''}" data-coach="${what}" data-key="c-${what}">${text}</button>`;
    const top = `<p class="where"><span>Lesson ${n + 1}: ${L.title}</span><span>${x ? `${s + 1} of ${L.steps.length}` : 'complete'}</span>${x && s && shots[s - 1] && !busy ? '<button type="button" class="lnk" data-coach="back" data-key="c-back">Back</button>' : ''}<button type="button" class="lnk" data-coach="leave" data-key="c-leave">Leave</button></p>`;
    const html = x ? `${top}<div class="words"><h3>${x.t}</h3>${x.x ? `<div>${fmt(x.x)}</div>` : ''}
      ${x.tasks ? `<ul class="tasks">${x.tasks.map(([t, f]) => `<li class="${f(G) ? 'ok' : ''}">${t}</li>`).join('')}</ul>` : ''}
      ${x.quiz ? `<p class="ask">${fmt(x.quiz.q)}</p><div class="answers">${x.quiz.a.map((t, i) => `<button type="button" class="btn ${answer === i ? (i === x.quiz.ok ? 'yes' : 'nope') : ''}" data-coach="answer" data-n="${i}" data-key="c-answer${i}" ${right ? 'disabled' : ''}>${fmt(t)}</button>`).join('')}</div>${answer === null ? '' : `<p class="msg ${right ? 'good' : 'bad'}" role="status">${right ? `Correct. ${fmt(x.quiz.why)}` : 'Not yet. Try another answer.'}</p>`}` : ''}</div>
      ${busy || now ? `<ol class="clicks"><li class="on">${busy ? 'Your rival is thinking…' : now}</li></ol>` : ''}
      ${wait || x.free ? '' : `<div class="go">${btn('next', 'Continue', true)}</div>`}`
      : `${top}<div class="words"><h3>Lesson complete</h3><ul class="tasks">${L.sum.map((t) => `<li class="ok">${t}</li>`).join('')}</ul></div>
      <div class="go">${n < LESSONS.length - 1 ? btn('on', `Next lesson: ${LESSONS[n + 1].title}`, true) : btn('play', host.waiting ? 'Back to your game' : 'Play your first game', true)}${btn('leave', 'All lessons').replace('c-leave', 'c-all')}</div>`;
    if (box.dataset.now !== html) {
      const w = box.querySelector('.words'), at = w ? w.scrollTop : 0, same = seen === `${n}.${s}`;
      box.innerHTML = html; box.dataset.now = html;
      if (same) box.querySelector('.words').scrollTop = at;
      if (pressed && (document.activeElement === document.body || !document.activeElement)) { const f = box.querySelector(`[data-key="${pressed}"]:not(:disabled)`) || box.querySelector('.main') ; if (f) f.focus({ preventScroll: true }); }
    }
    seen = `${n}.${s}`;
  }

  // the marks follow their places on every frame, because the table scrolls and moves
  let shape = '', looked = '', since = 0;
  function frame() { if (on) { loop = requestAnimationFrame(frame); light(); } }
  setInterval(() => { if (on) light(); }, 200); // also where a browser pauses its frames
  function light() {
    const x = step(), modal = !!$('#modal').firstChild, els = aimed()[1].filter((e) => !modal || e.closest('#modal')), reading = x && !x.do && !x.tap && !x.free;
    const W = document.documentElement.clientWidth, H = window.innerHeight, box = els.map((e) => { const r = e.getBoundingClientRect(), panel = e.closest('.panel'), c = panel ? inside(panel, e) : { top: 0, bottom: H }, m = e.matches('.die,button') ? 4 : 6; const y = Math.max(r.top - m, c.top), b = Math.min(r.bottom + m, c.bottom); return b - y < 6 ? null : [r.left - m, y, r.width + 2 * m, b - y].map(Math.round); }).filter(Boolean);
    const at = `${n}.${s}.${els.map((e) => e.dataset.key || e.className).join()}`;
    if (at !== looked) { looked = at; since = Date.now(); if (els[0] && !modal) bring(els[0], H); }
    else if (since && Date.now() - since > 900) { since = 0; if (els[0] && !modal) bring(els[0], H, true); } // still not there: jump
    const now = JSON.stringify([box, reading, modal, W, H]);
    if (now === shape) { place(box, W, H, modal); return; } // the table stands still: is the helper in the way?
    shape = now;
    $('#spot').innerHTML = box.map(([l, t, w, h]) => `<i class="${reading ? 'still' : ''}" style="left:${l}px;top:${t}px;width:${w}px;height:${h}px"></i>`).join('');
  }
  // the helper floats beside the marked place, never on it, and stays where the player drags it
  let placed = '', moved = false;
  function place(box, W, H, modal) {
    const el = $('#helper'), sheet = modal && $('#modal .sheet'), room = sheet ? sheet.getBoundingClientRect().left - 24 : 0;
    el.style.width = room >= 230 && room < 370 ? Math.floor(room) + 'px' : ''; // narrower, to fit beside an open window
    const x = step(), w = el.offsetWidth, h = el.offsetHeight, g = 12, key = `${n}.${s}.${modal}`; if (!w) return;
    const cover = (a, b) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));
    const now = [el.offsetLeft, el.offsetTop, w, h], hit = box.some((b) => cover(now, b) > 0), out = now[0] < 0 || now[1] < 0 || now[0] + w > W || now[1] + h > H;
    if (placed && !hit && !out && (placed === key || moved)) { placed = key; return; }
    const side = $(modal ? '#modal .sheet' : '.panel'), sr = side && side.getBoundingClientRect(), busyArea = sr && (modal || (x && (x.do || x.tap))) ? [sr.left, sr.top, sr.width, sr.height] : null;
    const b = box.length ? [Math.min(...box.map((q) => q[0])), Math.min(...box.map((q) => q[1])), 0, 0] : null;
    if (b) { b[2] = Math.max(...box.map((q) => q[0] + q[2])) - b[0]; b[3] = Math.max(...box.map((q) => q[1] + q[3])) - b[1]; }
    const spots = [[g, H - h - g], [W - w - g, H - h - g], [g, g], [W - w - g, g], [(W - w) / 2, H - h - g], [(W - w) / 2, (H - h) / 2]];
    if (b) { const mx = b[0] + b[2] / 2 - w / 2, my = b[1] + b[3] / 2 - h / 2; spots.unshift([b[0] + b[2] + g, my], [b[0] - w - g, my], [mx, b[1] + b[3] + g], [mx, b[1] - h - g]); }
    const best = spots.map(([l, t]) => [Math.max(g, Math.min(W - w - g, l)), Math.max(g, Math.min(H - h - g, t))]).map(([l, t]) => {
      const a = [l, t, w, h], far = b ? Math.hypot(l + w / 2 - b[0] - b[2] / 2, t + h / 2 - b[1] - b[3] / 2) : 0;
      return [box.reduce((k, q) => k + cover(a, q), 0) * 50 + (busyArea ? cover(a, busyArea) * 0.05 : 0) + far, l, t];
    }).reduce((p, q) => (q[0] < p[0] ? q : p));
    el.style.left = Math.round(best[1]) + 'px'; el.style.top = Math.round(best[2]) + 'px'; placed = key; moved = false;
  }
  document.addEventListener('pointerdown', (e) => { // drag it by its top line
    const el = $('#helper'); if (!e.target.closest('#helper .where') || e.target.closest('button')) return;
    const dx = e.clientX - el.offsetLeft, dy = e.clientY - el.offsetTop; e.preventDefault(); el.classList.add('drag');
    const go = (m) => { moved = true; el.style.left = Math.max(0, Math.min(window.innerWidth - el.offsetWidth, m.clientX - dx)) + 'px'; el.style.top = Math.max(0, Math.min(window.innerHeight - el.offsetHeight, m.clientY - dy)) + 'px'; };
    const end = () => { el.classList.remove('drag'); document.removeEventListener('pointermove', go); document.removeEventListener('pointerup', end); document.removeEventListener('pointercancel', end); };
    document.addEventListener('pointermove', go); document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  });
  function inside(panel, el) { // the free part of the panel: the path stays on top of the rest
    const r = panel.getBoundingClientRect(), path = panel.querySelector('.path');
    return { top: path && !path.contains(el) && getComputedStyle(path).position === 'sticky' ? Math.max(r.top, path.getBoundingClientRect().bottom) : r.top, bottom: r.bottom };
  }
  function bring(el, H, jump) { // scroll so that the place is in the free part of the window
    const slow = jump || matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', panel = el.closest('.panel');
    if (panel) { const r = el.getBoundingClientRect(), p = inside(panel, el); if (r.top < p.top + 4 || r.bottom > p.bottom - 4) panel.scrollBy({ top: r.top - p.top - Math.max(8, (p.bottom - p.top - r.height) / 2), behavior: slow }); return; }
    const small = window.innerWidth <= 900, side = $('.panel'), top = 0, bottom = small && side ? side.getBoundingClientRect().top : H;
    const r = el.getBoundingClientRect(), room = bottom - top;
    if (r.top >= top + 8 && r.bottom <= bottom - 8) return;
    window.scrollBy({ top: r.top - top - Math.max(14, (room - r.height) / 2), behavior: slow });
  }

  const PRESS = {
    next, back: () => go(s - 1, true), on: () => begin(n + 1), leave: () => host.exit(true), play: () => host.exit(false),
    answer: (el) => { answer = +el.dataset.n; root.Fx.sound(answer === step().quiz.ok ? 'take' : 'error'); draw(); if (answer === step().quiz.ok) { const b = $('.lesson .main'); if (b) b.focus({ preventScroll: true }); } },
  };
  document.addEventListener('click', (e) => { const el = e.target.closest('[data-coach]'); if (el && !el.disabled && on) { pressed = el.dataset.key; if (el.dataset.coach === 'next' || el.dataset.coach === 'back') root.Fx.sound('page'); PRESS[el.dataset.coach](el); } });

  root.Tutorial = {
    get on() { return on; }, get free() { return free(); }, get at() { return [n, s]; },
    begin, stop, may, did, draw, suggest, progress, LESSONS, PARTS,
    leave() { host.exit(true); }, attach(h) { host = h; }, places: () => aimed()[1],
  };
})(window);
