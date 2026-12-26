'use strict';
/**
 * CÉU PARTIDO (pasta ilha-zero) — servidor. Etapa 1: teste de movimento com ganchos.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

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
server.listen(PORT, () => console.log('CÉU PARTIDO em http://localhost:' + PORT));
module.exports = server;
