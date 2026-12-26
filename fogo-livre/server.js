'use strict';
/**
 * FOGO LIVRE — tabuleiro picante para casal (+18), online.
 * Sala com código e senha, no máximo 2 pessoas. Nada fica guardado: as salas somem quando ficam vazias.
 * Fotos são mandadas pelo WhatsApp do casal; o servidor só passa texto e a ligação de voz.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const { CARDS, WISH, PRIZES } = require('./cards');

const PORT = process.env.PORT || 3007;
const PUB = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/manifest+json' };

// casas do tabuleiro: S início, E chegada, P/F/V/C/D cartas, W vontade do par, B avança, X volta, T troca, R surpresa
const BOARD = ['S',
  'P', 'F', 'C', 'V', 'D', 'B', 'P', 'F', 'W', 'C',
  'X', 'V', 'P', 'F', 'T', 'D', 'C', 'R', 'P', 'F',
  'V', 'B', 'D', 'P', 'X', 'F', 'C', 'W', 'V', 'P',
  'R', 'F', 'D', 'T', 'C', 'P', 'X', 'F',
  'E'];
const LAST = BOARD.length - 1;
const WRITE = ['P', 'C', 'W']; // cartas respondidas escrevendo no jogo

const server = http.createServer((req, res) => {
  let u;
  try { u = decodeURIComponent(req.url.split('?')[0]); } catch { res.writeHead(400); return res.end(); }
  if (u === '/health') { res.writeHead(200); return res.end('ok'); }
  if (u === '/') u = '/index.html';
  const f = path.normalize(path.join(PUB, u));
  if (!f.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (e, d) => {
    if (e) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Robots-Tag': 'noindex, nofollow' });
    res.end(d);
  });
});
const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 });

const rooms = new Map();
const COLORS = ['#ff3b5c', '#ffb02e'];
const rid = (n) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const rcode = () => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ'; for (;;) { const c = Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join(''); if (!rooms.has(c)) return c; } };
const send = (ws, o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
const clean = (s, n) => String(s || '').replace(/[<>]/g, '').trim().slice(0, n);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

function view(room) {
  return {
    code: room.code, host: room.host, phase: room.phase, level: room.level, turn: room.turn, seq: room.seq,
    players: room.order.map((id) => { const p = room.players.get(id); return { id, name: p.name, color: p.color, pos: p.pos, voice: p.voice ? 1 : 0, online: p.ws && p.ws.readyState === 1 ? 1 : 0 }; }),
    card: room.card, last: room.last, winner: room.winner, prizes: room.winner ? PRIZES[room.level] : null, board: BOARD,
    hist: room.hist.slice(-40)
  };
}
function push(room) { const v = view(room); for (const p of room.players.values()) send(p.ws, { t: 'state', you: p.id, room: v }); }

function draw(room, type, level) {
  const deck = type === 'W' ? WISH : CARDS[level][type];
  const key = level + type;
  let used = room.used[key] || (room.used[key] = []);
  if (used.length >= deck.length) used = room.used[key] = [];
  let i; do { i = Math.floor(Math.random() * deck.length); } while (used.includes(i));
  used.push(i);
  return deck[i];
}
function other(room, id) { return room.order.find((x) => x !== id); }
function nextTurn(room) { room.turn = other(room, room.turn) || room.turn; room.card = null; }

function roll(room, me) {
  const d = 1 + Math.floor(Math.random() * 6);
  const steps = [];
  const from = me.pos;
  me.pos = Math.min(LAST, me.pos + d);
  steps.push({ who: me.id, to: me.pos });
  let note = null, cardType = null, level = room.level;
  const sq = BOARD[me.pos];
  if (sq === 'B') { me.pos = Math.min(LAST, me.pos + 2); steps.push({ who: me.id, to: me.pos }); note = 'Pimenta extra: avançou 2 casas'; }
  else if (sq === 'X') { me.pos = Math.max(0, me.pos - 3); steps.push({ who: me.id, to: me.pos }); note = 'Prenda: voltou 3 casas'; }
  else if (sq === 'T') { const o = room.players.get(other(room, me.id)); if (o && o.pos !== me.pos) { const a = me.pos; me.pos = o.pos; o.pos = a; steps.push({ who: me.id, to: me.pos }, { who: o.id, to: o.pos }); note = 'Troca: vocês trocaram de lugar'; } }
  const land = BOARD[me.pos];
  if ('PFVCDW'.includes(land)) cardType = land;
  else if (land === 'R') { cardType = pick(['P', 'F', 'V', 'C', 'D']); level = Math.min(3, room.level + 1); note = 'Surpresa: carta de um nível acima'; }
  room.seq++;
  room.last = { dice: d, who: me.id, from, steps, note };
  if (me.pos >= LAST) { room.phase = 'end'; room.winner = me.id; room.card = null; return; }
  if (cardType) room.card = { type: cardType, level, text: draw(room, cardType, level), who: me.id };
  else nextTurn(room);
}

wss.on('connection', (ws) => {
  let room = null, me = null;
  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m.t !== 'string') return;
    if (m.t === 'hello') {
      if (!m.adult) return send(ws, { t: 'err', msg: 'Confirme que vocês têm mais de 18 anos.' });
      const name = clean(m.name, 16) || 'Sem nome', pass = clean(m.pass, 24);
      if (m.create) {
        if (pass.length < 3) return send(ws, { t: 'err', msg: 'Crie uma senha com pelo menos 3 letras ou números.' });
        const code = rcode();
        room = { code, pass, players: new Map(), order: [], host: null, phase: 'lobby', level: 1, turn: null, card: null, last: null, winner: null, seq: 0, used: {}, empty: 0, hist: [] };
        rooms.set(code, room);
      } else {
        const r = rooms.get(clean(m.code, 4).toUpperCase());
        if (!r) return send(ws, { t: 'err', msg: 'Sala não encontrada. Confira o código.' });
        if (r.pass !== pass) return send(ws, { t: 'err', msg: 'Senha errada.' });
        room = r;
      }
      // volta de quem caiu
      if (m.pid && room.players.has(m.pid)) { me = room.players.get(m.pid); if (me.ws && me.ws !== ws) try { me.ws.close(); } catch {} me.ws = ws; me.name = name; }
      else {
        if (room.players.size >= 2) { const gone = [...room.players.values()].find((p) => !p.ws || p.ws.readyState !== 1); if (gone && room.phase === 'lobby') { room.players.delete(gone.id); room.order = room.order.filter((x) => x !== gone.id); } else { room = null; return send(ws, { t: 'err', msg: 'Essa sala já tem duas pessoas.' }); } }
        me = { id: rid(8), name, ws, pos: 0, voice: false, color: COLORS[room.order.length % 2] };
        if (room.order.length && room.players.get(room.order[0]).color === me.color) me.color = COLORS[1];
        room.players.set(me.id, me); room.order.push(me.id);
        if (!room.host || !room.players.has(room.host)) room.host = me.id;
      }
      send(ws, { t: 'joined', code: room.code, pid: me.id });
      return push(room);
    }
    if (!room || !me) return;
    switch (m.t) {
      case 'level':
        if (me.id === room.host && [1, 2, 3].includes(m.level)) { room.level = m.level; push(room); }
        return;
      case 'start':
        if (me.id !== room.host || room.players.size < 2) return;
        for (const p of room.players.values()) p.pos = 0;
        room.phase = 'play'; room.turn = pick(room.order); room.card = null; room.last = null; room.winner = null; room.seq++;
        return push(room);
      case 'roll':
        if (room.phase !== 'play' || room.turn !== me.id || room.card) return;
        roll(room, me); return push(room);
      case 'ans': { // resposta escrita no próprio jogo (pergunta e frase: quem tirou a carta; vontade do par: a outra pessoa escreve o pedido)
        const c = room.card; if (room.phase !== 'play' || !c) return;
        const writer = c.type === 'W' ? other(room, c.who) : c.who;
        if (!WRITE.includes(c.type) || me.id !== writer) return;
        const txt = clean(m.text, 500); if (!txt) return;
        c.ans = txt; c.ansBy = me.id; return push(room);
      }
      case 'typing': { const o = room.players.get(other(room, me.id)); if (o) send(o.ws, { t: 'typing' }); return; }
      case 'ping': return send(ws, { t: 'pong' });
      case 'done': // o par confirma que cumpriu
        if (room.phase !== 'play' || !room.card || room.card.who === me.id) return;
        if (WRITE.includes(room.card.type) && !room.card.ans) return;
        { const c = room.card; room.hist.push({ type: c.type, level: c.level, q: c.text, a: c.ans || null, who: c.who, by: c.ansBy || null }); if (room.hist.length > 80) room.hist.shift(); }
        room.seq++; room.last = { who: room.card.who, steps: [], note: 'Cumpriu', ok: 1 };
        nextTurn(room); return push(room);
      case 'skip': { // fugiu: volta 3 casas
        if (room.phase !== 'play' || !room.card) return;
        const p = room.players.get(room.card.who); if (!p) return;
        if (me.id !== p.id && me.id !== other(room, p.id)) return;
        p.pos = Math.max(0, p.pos - 3); room.seq++;
        room.last = { who: p.id, steps: [{ who: p.id, to: p.pos }], note: 'Fugiu do desafio: voltou 3 casas' };
        nextTurn(room); return push(room);
      }
      case 'again':
        if (me.id !== room.host) return;
        room.phase = 'lobby'; room.winner = null; room.card = null; room.last = null; room.used = {};
        for (const p of room.players.values()) p.pos = 0;
        return push(room);
      case 'voice':
        me.voice = !!m.on; return push(room);
      case 'rtc': {
        const to = room.players.get(m.to);
        if (to && to.ws && to !== me && m.d && typeof m.d === 'object') send(to.ws, { t: 'rtc', from: me.id, d: m.d });
        return;
      }
    }
  });
  ws.on('close', () => { if (room && me && me.ws === ws) { me.voice = false; push(room); } });
});
// mantém a conexão viva (o provedor derruba conexão parada)
setInterval(() => { for (const c of wss.clients) { if (c.isAlive === false) { try { c.terminate(); } catch {} continue; } c.isAlive = false; try { c.ping(); } catch {} } }, 25000);
wss.on('connection', (c) => { c.isAlive = true; c.on('pong', () => { c.isAlive = true; }); c.on('message', () => { c.isAlive = true; }); });
// salas vazias somem depois de 15 minutos
setInterval(() => {
  for (const [c, r] of rooms) {
    const on = [...r.players.values()].some((p) => p.ws && p.ws.readyState === 1);
    r.empty = on ? 0 : r.empty + 1;
    if (r.empty >= 15) rooms.delete(c);
  }
}, 60000);
server.listen(PORT, () => console.log('FOGO LIVRE em http://localhost:' + PORT));
module.exports = server;
