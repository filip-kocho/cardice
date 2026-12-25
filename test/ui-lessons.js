/* Plays every lesson on the real screen, only by clicking what the lesson marks.
   Paste it into the page (or inject it), then: lessons().then(console.log) */
async function lessons(from = 0, to = 99) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), $ = (s) => document.querySelector(s), T = window.Tutorial, out = [], bad = [];
  // the floating helper must be on the screen and must not cover the place to click
  const clear = async (el) => {
    let why = '';
    for (let k = 0; k < 60; k++) {
      const h = $('#helper').getBoundingClientRect(), r = el.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      why = h.left < 0 || h.top < 0 || h.right > innerWidth + 1 || h.bottom > innerHeight + 1 ? 'helper outside the screen'
        : !top ? 'place outside the screen' : top.closest('#helper') && !el.closest('#helper') ? 'helper covers the place' : '';
      if (!why) return;
      await wait(50);
    }
    bad.push(`${why}: lesson ${T.at[0] + 1}, step ${T.at[1] + 1}: ${T.LESSONS[T.at[0]].steps[T.at[1]].t} / ${($('.lesson .clicks') || {}).textContent}`);
  };
  const err = (e) => bad.push(String(e.message || e.reason)); window.addEventListener('error', err); window.addEventListener('unhandledrejection', err);
  for (let n = from; n < Math.min(to, T.LESSONS.length); n++) {
    window.Cardice.lesson(n);
    let was = '', stuck = 0, clicks = 0;
    for (let i = 0; i < 1500; i++) {
      await wait(25);
      if (T.at[0] === n && T.at[1] >= T.LESSONS[n].steps.length) break;
      const step = T.LESSONS[n].steps[T.at[1]], key = T.at.join() + ($('.lesson') || {}).textContent + document.querySelectorAll('[aria-pressed=true]').length;
      stuck = key === was ? stuck + 1 : 0; was = key;
      if (stuck > 90) { bad.push(`stuck in lesson ${n + 1}, step ${T.at[1] + 1}: ${step.t} / ${($('.lesson .clicks') || {}).textContent}`); break; }
      if (stuck > 0 && stuck % 12) continue;
      const nextBtn = $('.lesson [data-coach=next]');
      if (step.quiz && !nextBtn) { const b = $(`.lesson [data-coach=answer][data-n="${step.quiz.ok}"]`); if (b) { b.click(); clicks++; } continue; }
      if (nextBtn) {
        await wait(40);
        if (step.at && !document.querySelector('#spot i')) { await wait(1500); if (!document.querySelector('#spot i')) bad.push(`no light in lesson ${n + 1}, step ${T.at[1] + 1}: ${step.t}`); }
        await clear(nextBtn); nextBtn.click(); clicks++; continue;
      }
      if (step.free) { const b = $('.hint [data-act=doHint]') || $('.panel [data-key=go]:not(:disabled)') || $('#modal [data-key=rep]') || $('.panel [data-key=cho]:not(:disabled), .panel .vals button, .panel .colors button, .panel [data-act=pick]') || $('.panel [data-key=end]') || $('.panel [data-key=skip]'); if (b) { b.click(); clicks++; } continue; }
      const place = T.places()[0]; if (place) { await clear(place); if (!place.isConnected) continue; (place.matches('.vals,.colors') ? place.querySelector('button') : place).click(); clicks++; }
    }
    out.push(`${n + 1} ${T.LESSONS[n].title}: ${T.at[1] >= T.LESSONS[n].steps.length ? 'complete' : 'NOT complete'}, ${clicks} clicks`);
  }
  window.removeEventListener('error', err); window.removeEventListener('unhandledrejection', err);
  return { out, bad };
}
