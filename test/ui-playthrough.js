/* Paste into the browser console on the start screen:
     await playthrough('two')   or   await playthrough('bot')      three or four players:   await playthrough('two', 0, 4)
   A saved game, after you continue it:   await playthrough('resume')
   Online, in each of the two browsers once the game has begun:   await playthrough('online', seat)   (seat 0 hosts, 1 joined)
   Plays a whole game by clicking the real interface, and reports anything that went wrong. */
window.playthrough = async function (mode, seat, count = 2) {
  const errors = [], seen = {}, real = window.setTimeout;
  window.onerror = (m) => { errors.push(String(m)); };
  window.setTimeout = (f, ms) => real(f, Math.min(ms, 1)); // hurry the computer along
  const tick = () => new Promise((r) => real(r, 0));
  const q = (s) => document.querySelector(s);
  const click = (s, what) => { const el = q(s); if (!el) throw new Error(`missing ${what || s}`); if (el.disabled) throw new Error(`disabled ${what || s}`); el.click(); };
  const hit = (k) => { seen[k] = (seen[k] || 0) + 1; };
  if (q('[data-act=leave]')) q('[data-act=leave]').click(); // the story
  if (mode !== 'online' && mode !== 'resume') { q(`input[value=${mode}]`).click(); q(`input[name=count][value="${count}"]`).click(); q('#start').requestSubmit(); }
  const wait = (ms) => new Promise((r) => real(r, ms));
  let steps = 0, idle = 0;
  try {
    for (; steps < 6000; steps++) {
      const G = window.Cardice.state;
      if (G.reports.length) { hit('report ' + G.reports[0].type); click('[data-act=report]'); continue; }
      if (G.status === 'over') break;
      if (G.players[G.pending.length ? G.pending[0].p : G.current].bot) { await tick(); continue; }
      if (mode === 'online' && (G.pending.length ? G.pending[0].p : G.current) !== seat) { // the friend's move: wait for it to arrive
        if (++idle > 1500) throw new Error('nothing arrived for 45 seconds'); await wait(30); continue;
      }
      idle = 0;
      const a = window.Bot.next(G), before = JSON.stringify(G);
      if (a.type === 'endTurn') click('[data-act=end]', 'End turn');
      else if (a.type === 'nextPhase') { hit('next phase'); click('[data-act=next]', 'Next phase'); }
      else if (a.type === 'trade') {
        hit('trade ' + a.kind); click(`.seat:not(.foe) [data-act=trade][data-kind=${a.kind}]`, 'trade ' + a.kind);
        if (a.kind === 'card') click(steps % 2 ? `[data-act=toss][data-id="${a.id}"]` : `.handrow [data-act=card][data-id="${a.id}"]`, 'card to discard');
        if (a.color) click(`[data-act=swap][data-c=${a.color}]`, 'colour');
      } else if (a.type === 'choose') {
        const t = G.pending[0].t; hit('choice ' + t);
        if (a.skip) click('[data-act=skip]');
        else if (a.color) click(`.panel [data-act=gain][data-c=${a.color}]`);
        else if (t === 'value') click(`[data-act=val][data-v="${a.value}"]`);
        else if (t === 'react') { if (q(`[data-act=reactor][data-id="${a.id}"]`).getAttribute('aria-pressed') !== 'true') click(`[data-act=reactor][data-id="${a.id}"]`); a.dice.forEach((d) => click(`button[data-die="${d}"]`)); click('[data-act=choose]'); }
        else if (a.id) steps % 2 || !q(`.stage .pickcard.aim[data-id="${a.id}"]`) ? click(`[data-act=pick][data-id="${a.id}"]`) : click(`.stage .pickcard.aim[data-id="${a.id}"]`);
        else if (a.cards) { if (!q('.pilebar')) click('[data-act=pile]'); a.cards.forEach((id) => click(`[data-act=pileCard][data-pick="${id}"]`, 'pile card')); click('[data-act=takeCards]'); }
        else if (a.dice) { a.dice.forEach((d) => click(`[data-die="${d}"]`)); click('[data-act=choose]'); }
        else { click(`[data-die="${a.die}"]`); if (a.value) click(`[data-act=val][data-v="${a.value}"]`); }
      } else {
        hit(a.type);
        click(`[data-act=card][data-id="${a.id}"]`, 'card ' + a.id);
        const zone = a.type === 'activate' ? 'track' + a.track : a.type;
        if (a.strike) hit('strike'); if (/^player/.test(a.strike || a.target || '')) hit('hit Strength');
        if (q('.panel .tabs')) click(`.panel [data-act=zone][data-zone=${zone}]`, 'zone ' + zone); // a lone choice has no tab
        if (q('[data-act=clear]')) click('[data-act=clear]');
        (a.dice || []).forEach((d) => click(`button[data-die="${d}"]`, 'die ' + d));
        if (a.target || a.strike || a.replace) click(`[data-act=target][data-id="${a.target || a.strike || a.replace}"]`, 'target');
        if (a.replace) hit('replace');
        click('[data-act=go]', 'confirm ' + JSON.stringify(a));
        if (q('[data-act=undo]') && steps % 7 === 0) { // undo, then do it again
          click('[data-act=undo]'); hit('undo');
          if (JSON.stringify(window.Cardice.state) !== before) throw new Error('undo did not restore the position');
        }
      }
      if (mode === 'online') { for (let k = 0; k < 250 && JSON.stringify(window.Cardice.state) === before; k++) await wait(20); } // the host's answer
      if (steps % 25 === 0) await tick();
    }
  } catch (e) { errors.push(`${e.message} (step ${steps})`); }
  window.setTimeout = real;
  const G = window.Cardice.state;
  return { mode, count, steps, out: G.players.map((p) => !!p.out), status: G.status, glory: G.players.map((p) => p.glory), seen, errors };
};
