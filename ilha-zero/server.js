'use strict';
/**
 * ILHA ZERO — servidor. Por enquanto só entrega o mapa (etapa 1).
 * O mapa é gerado igual em todo navegador a partir da mesma semente (public/world.js).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3006;
const PUB = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/manifest+json' };
const EXTRA = { '/three.min.js': path.join(__dirname, 'node_modules', 'three', 'build', 'three.min.js') };
const server = http.createServer((req, res) => {
  let u;
  try { u = decodeURIComponent(req.url.split('?')[0]); } catch { res.writeHead(400); return res.end(); }
  if (u === '/health') { res.writeHead(200); return res.end('ok'); }
  if (u === '/') u = '/index.html';
  const f = EXTRA[u] || path.normalize(path.join(PUB, u));
  if (!EXTRA[u] && !f.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (e, d) => {
    if (e) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': u === '/three.min.js' ? 'max-age=86400' : 'no-cache' });
    res.end(d);
  });
});
server.listen(PORT, () => console.log('ILHA ZERO em http://localhost:' + PORT));
module.exports = server;
