/* Online play with a friend, as in Hesperia.
   The host's browser keeps the game; the friend joins with a 6-letter room code. The two browsers talk
   directly (WebRTC through the free PeerJS service, loaded only when someone plays online).
   The friend sends only their moves; the host checks each one with the rules engine and sends the new game back.
   This file only carries messages; js/ui.js decides what they mean. */
(function () {
  const LIB = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
  const REJOIN = 'cardice-rejoin';
  const peerId = (code) => 'cardice-game-' + code.toLowerCase();
  const N = { peer: null, conn: null, code: null, host: false, on: null };

  function load() {
    return new Promise((res, rej) => {
      if (window.Peer) { res(); return; }
      const s = document.createElement('script'); s.src = LIB; s.onload = () => res();
      s.onerror = () => rej(new Error('Could not load the online connection. Check your internet connection.'));
      document.head.appendChild(s);
    });
  }
  const newCode = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; return Array.from({ length: 6 }, () => A[Math.floor(Math.random() * A.length)]).join(''); };
  const tell = (e) => { if (N.on) N.on(e); };
  // the service that introduces the two browsers can drop; a link already made between them goes on, so only reconnect quietly
  const minor = (e) => /network|socket|server|disconnected/.test(e.type) && N.conn && N.conn.open;
  function keep(peer) { peer.on('disconnected', () => { if (peer === N.peer && !peer.destroyed) setTimeout(() => { try { if (peer === N.peer && !peer.destroyed) peer.reconnect(); } catch (x) { /* try again later */ } }, 1500); }); }
  const why = (e) => (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error' ? 'Cannot reach the online service. Check your internet connection.' : `Online error: ${e.type}`);

  function leave() {
    const p = N.peer; Object.assign(N, { peer: null, conn: null, code: null, host: false, on: null });
    try { if (p) p.destroy(); } catch (e) { /* already gone */ }
  }
  function send(msg) { try { if (N.conn && N.conn.open) { N.conn.send(msg); return true; } } catch (e) { /* the friend has gone */ } return false; }

  // ---------- hosting: open a room (a new code, or the code of a saved online game) ----------
  async function host(on, code, tries = 0) {
    await load();
    if (!tries) leave();
    N.on = on; N.host = true; N.code = code || newCode();
    const peer = new Peer(peerId(N.code)); N.peer = peer; keep(peer);
    peer.on('open', () => tell({ t: 'open', code: N.code }));
    peer.on('error', (e) => {
      if (peer !== N.peer || minor(e)) return;
      if (e.type === 'unavailable-id') { // the code is taken, or the service still holds the old room for a moment
        peer.destroy();
        if (code && tries < 4) { setTimeout(() => host(on, code, tries + 1), 3000); return; }
        host(on, null, tries + 1).catch((x) => tell({ t: 'error', msg: x.message })); return;
      }
      tell({ t: 'error', msg: why(e) });
    });
    peer.on('connection', (conn) => {
      conn.on('data', (d) => {
        if (!d || typeof d !== 'object') return;
        if (d.t === 'hello') { // one friend only: a newcomer replaces a lost connection
          if (N.conn && N.conn !== conn) { try { N.conn.close(); } catch (e) { /* ignore */ } }
          N.conn = conn; tell({ t: 'joined', name: String(d.name || '').trim().slice(0, 16) || 'Friend' }); return;
        }
        if (conn === N.conn) tell({ t: 'data', d });
      });
      conn.on('close', () => { if (conn === N.conn) { N.conn = null; tell({ t: 'left' }); } });
    });
  }

  // ---------- joining ----------
  async function join(on, code, name, tries = 0) {
    await load();
    leave();
    Object.assign(N, { on, host: false, code });
    const peer = new Peer(); N.peer = peer; keep(peer);
    peer.on('error', (e) => {
      if (peer !== N.peer || minor(e)) return;
      // the host's room may be away for a moment while the service reconnects it: try again a few times
      if (e.type === 'peer-unavailable' && tries < 4) { tell({ t: 'retry', n: tries + 1 }); setTimeout(() => { if (peer === N.peer) join(on, code, name, tries + 1).catch((x) => tell({ t: 'error', msg: x.message })); }, 2500); return; }
      tell({ t: 'error', msg: e.type === 'peer-unavailable' ? `Room ${code} is not open. Check the code; if your friend closed the game, ask them to choose Continue, then try again.` : why(e) });
    });
    peer.on('open', () => {
      const conn = peer.connect(peerId(code), { reliable: true }); N.conn = conn;
      conn.on('open', () => { remember(code, name); send({ t: 'hello', name }); tell({ t: 'connected' }); });
      conn.on('data', (d) => { if (d && typeof d === 'object') tell({ t: 'data', d }); });
      conn.on('close', () => { if (conn === N.conn) tell({ t: 'left' }); });
    });
  }

  // a friend's device remembers the room and the name for a week, so closing the game by accident is no problem
  function remember(code, name) { try { localStorage.setItem(REJOIN, JSON.stringify({ code, name, t: Date.now() })); } catch (e) { /* storage blocked */ } }
  function forget() { try { localStorage.removeItem(REJOIN); } catch (e) { /* same */ } }
  function remembered() { try { const r = JSON.parse(localStorage.getItem(REJOIN)); return r && r.code && r.name && Date.now() - r.t < 7 * 864e5 ? r : null; } catch (e) { return null; } }

  window.Net = { host, join, leave, send, forget, remembered, get code() { return N.code; }, get linked() { return !!(N.conn && N.conn.open); } };
})();
