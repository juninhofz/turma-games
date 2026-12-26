'use strict';
/**
 * CÉU PARTIDO (pasta ilha-zero) — servidor.
 * Entrega o jogo e cuida das salas online: cada navegador move o próprio boneco e manda a posição;
 * o servidor repassa, confere os golpes, conta quem caiu e decide o vencedor.
 * Os gigantes são simulados pelo dono da sala e repassados aos outros. Voz por WebRTC (só sinalização aqui).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3006;
const PUB = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.glb': 'model/gltf-binary', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/manifest+json' };
const THREE_DIR = path.join(__dirname, 'node_modules', 'three');
const EXTRA = { '/lib/three.module.js': path.join(THREE_DIR, 'build', 'three.module.js') };
const JSM = path.join(THREE_DIR, 'examples', 'jsm');
const server = http.createServer((req, res) => {
  let u;
  try { u = decodeURIComponent(req.url.split('?')[0]); } catch { res.writeHead(400); return res.end(); }
  if (u === '/health') { res.writeHead(200); return res.end('ok'); }
  if (u === '/') u = '/index.html';
  let f = EXTRA[u];
  if (!f && u.startsWith('/lib/jsm/')) { f = path.normalize(path.join(JSM, u.slice(9))); if (!f.startsWith(JSM)) { res.writeHead(403); return res.end(); } }
  const lib = !!f;
  if (!f) f = path.normalize(path.join(PUB, u));
  if (!lib && !f.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (e, d) => {
    if (e) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': lib || u.endsWith('.glb') ? 'max-age=86400' : 'no-cache' });
    res.end(d);
  });
});

// ------------------------------------------------------------------ salas
const wss = new WebSocketServer({ server, maxPayload: 32 * 1024 });
const rooms = new Map();
const MAX = 10;
const COLORS = ['#e8473c', '#2f7de1', '#f2b81f', '#22b573', '#9b5de5', '#f07a1a', '#ef5fa7', '#16b8d4', '#7fc241', '#eaeaea'];
const rid = (n) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const rcode = () => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ'; for (;;) { const c = Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join(''); if (!rooms.has(c)) return c; } };
const send = (ws, o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
const bcast = (room, o, except) => { const s = JSON.stringify(o); for (const p of room.players.values()) if (p !== except && p.ws && p.ws.readyState === 1) p.ws.send(s); };
const clean = (s, n) => String(s || '').replace(/[<>]/g, '').trim().slice(0, n);
const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
const now = () => Date.now() / 1000;

function roomInfo(room) {
  return {
    t: 'room', code: room.code, host: room.host, phase: room.phase,
    players: [...room.players.values()].map((p) => ({ id: p.id, name: p.name, color: p.color, voice: p.voice ? 1 : 0, alive: p.alive ? 1 : 0, kills: p.kills, idx: p.idx, off: p.ws ? 0 : 1 }))
  };
}
const pushRoom = (room) => bcast(room, roomInfo(room));
// dono da sala: se o atual saiu ou está sem conexão, passa para alguém conectado
function pickHost(room) {
  const h = room.players.get(room.host);
  if (h && h.ws) return;
  const on = [...room.players.values()].find((p) => p.ws);
  if (on) room.host = on.id; else if (!h) { const first = room.players.values().next().value; room.host = first ? first.id : null; }
}
const GRACE = 120; // segundos que o lugar fica guardado quando a conexão cai (ex.: foi no WhatsApp mandar o convite)
function checkEnd(room) {
  if (room.phase !== 'play') return;
  const alive = [...room.players.values()].filter((p) => p.alive);
  const solo = room.started <= 1;
  if ((solo && alive.length === 0) || (!solo && alive.length <= 1)) {
    room.phase = 'end';
    const win = alive[0];
    bcast(room, { t: 'end', win: win ? win.id : null, name: win ? win.name : null, kills: [...room.players.values()].map((p) => [p.name, p.kills, p.color]) });
    pushRoom(room);
  }
}
function leave(room, me) {
  if (me.timer) clearTimeout(me.timer);
  if (!room.players.has(me.id)) return;
  room.players.delete(me.id);
  bcast(room, { t: 'bye', id: me.id });
  if (!room.players.size) { rooms.delete(room.code); return; }
  pickHost(room);
  checkEnd(room);
  pushRoom(room);
}

wss.on('connection', (ws) => {
  let room = null, me = null;
  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m.t !== 'string') return;
    if (m.t === 'hello' && m.resume) {
      // volta para a mesma sala, no mesmo lugar
      if (room) return;
      const r = rooms.get(String(m.resume || '').toUpperCase().trim());
      const p = r && r.players.get(String(m.id || ''));
      if (!p || p.key !== m.key) return send(ws, { t: 'err', code: 'gone', msg: 'A sala não existe mais.' });
      if (p.timer) { clearTimeout(p.timer); p.timer = null; }
      if (p.ws && p.ws !== ws) { const old = p.ws; p.ws = null; try { old.terminate(); } catch {} }
      room = r; me = p; me.ws = ws;
      pickHost(room);
      send(ws, { t: 'joined', me: me.id, key: me.key, code: room.code, phase: room.phase, el: room.phase === 'play' ? now() - room.t0 : 0, resumed: true, alive: me.alive ? 1 : 0 });
      pushRoom(room);
      return;
    }
    if (m.t === 'hello') {
      if (room) return;
      const name = clean(m.name, 14) || 'Jogador';
      if (m.create) { room = { code: rcode(), host: null, phase: 'lobby', players: new Map(), started: 0, t0: 0 }; rooms.set(room.code, room); }
      else {
        room = rooms.get(String(m.code || '').toUpperCase().trim());
        if (!room) { room = null; return send(ws, { t: 'err', msg: 'Sala não encontrada. Confira o código.' }); }
        if (room.players.size >= MAX) { room = null; return send(ws, { t: 'err', msg: 'A sala está cheia.' }); }
      }
      const used = new Set([...room.players.values()].map((p) => p.color));
      me = { id: rid(6), key: rid(16), name, ws, color: COLORS.find((c) => !used.has(c)) || COLORS[0], voice: false, alive: room.phase !== 'play', kills: 0, idx: room.players.size, last: null, lastHitT: 0, hitBy: null };
      if (room.phase === 'play') me.alive = false; // entra assistindo
      room.players.set(me.id, me);
      pickHost(room);
      send(ws, { t: 'joined', me: me.id, key: me.key, code: room.code, phase: room.phase, el: room.phase === 'play' ? now() - room.t0 : 0 });
      pushRoom(room);
      return;
    }
    if (!room || !me) return;
    switch (m.t) {
      case 'start': {
        if (me.id !== room.host || room.phase === 'play') return;
        room.phase = 'play'; room.t0 = now(); room.started = room.players.size;
        let i = 0; for (const p of room.players.values()) { p.alive = true; p.kills = 0; p.idx = i++; p.hitBy = null; }
        bcast(room, { t: 'start', order: [...room.players.values()].map((p) => [p.id, p.idx]) });
        pushRoom(room);
        break;
      }
      case 'lobby': if (me.id === room.host && room.phase === 'end') { room.phase = 'lobby'; for (const p of room.players.values()) p.alive = true; pushRoom(room); bcast(room, { t: 'lobby' }); } break;
      case 'st': {
        if (!Array.isArray(m.p) || m.p.length !== 3) return;
        me.last = m.p.map(num);
        bcast(room, { t: 'st', id: me.id, p: me.last, v: Array.isArray(m.v) ? m.v.map(num) : [0, 0, 0], y: num(m.y), a: String(m.a || '').slice(0, 24), h: Array.isArray(m.h) ? m.h.slice(0, 2) : [0, 0], l: num(m.l), b: num(m.b), hp: num(m.hp), sp: num(m.sp) }, me);
        break;
      }
      case 'hit': {
        const to = room.players.get(m.to);
        if (room.phase !== 'play' || !to || to === me || !me.alive || !to.alive || !me.last || !to.last) return;
        const t = now(); if (t - me.lastHitT < 0.45) return;
        const d = Math.hypot(me.last[0] - to.last[0], me.last[1] - to.last[1], me.last[2] - to.last[2]);
        if (d > 10) return;
        me.lastHitT = t; to.hitBy = { id: me.id, t };
        const dir = Array.isArray(m.dir) ? m.dir.map(num) : [0, 0, 1];
        send(to.ws, { t: 'hurt', from: me.id, dir, dmg: 30 });
        bcast(room, { t: 'fx', k: 'hit', p: to.last });
        break;
      }
      case 'dead': {
        if (room.phase !== 'play' || !me.alive) return;
        me.alive = false;
        let by = null;
        if (me.hitBy && now() - me.hitBy.t < 10) { const k = room.players.get(me.hitBy.id); if (k) { k.kills++; by = k.name; } }
        bcast(room, { t: 'feed', who: me.name, by, how: m.how === 'hp' ? 'hp' : m.how === 'giant' ? 'giant' : 'fall' });
        pushRoom(room);
        checkEnd(room);
        break;
      }
      case 'gs': if (me.id === room.host && Array.isArray(m.g)) bcast(room, { t: 'gs', g: m.g.slice(0, 12) }, me); break;
      case 'gk': if (room.phase === 'play' && typeof m.i === 'number') { bcast(room, { t: 'gk', i: m.i | 0, by: me.id, name: me.name }); } break;
      case 'voice': me.voice = !!m.on; pushRoom(room); break;
      case 'leave': leave(room, me); room = null; me = null; break;
      case 'rtc': { const to = room.players.get(m.to); if (to && to.ws && to !== me && m.d && typeof m.d === 'object') send(to.ws, { t: 'rtc', from: me.id, d: m.d }); break; }
    }
  });
  ws.on('close', () => {
    if (!room || !me || me.ws !== ws) return;
    // não tira da sala na hora: guarda o lugar por um tempo para dar tempo de voltar
    me.ws = null;
    const r = room, p = me;
    p.timer = setTimeout(() => { if (!p.ws) leave(r, p); }, GRACE * 1000);
    pickHost(r); pushRoom(r);
  });
});
setInterval(() => { for (const ws of wss.clients) { if (ws.isAlive === false) { ws.terminate(); continue; } ws.isAlive = false; try { ws.ping(); } catch {} } }, 30000);
wss.on('connection', (ws) => { ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; }); });

server.listen(PORT, () => console.log('CÉU PARTIDO em http://localhost:' + PORT));
module.exports = server;
