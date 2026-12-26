// CÉU PARTIDO — ganchos duplos, gás, deslizar, correr na parede, gigantes, ilhas que caem e online com voz
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const $ = (id) => document.getElementById(id);
const TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
let QUALITY = +(localStorage.getItem('cp_q') ?? (TOUCH ? 0 : 1));
const BASE = location.pathname.startsWith('/ilha') ? '/ilha' : '';

// ---------------------------------------------------------------- utilidades
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const R = rng(7741);
const rr = (a, b) => a + (b - a) * R();
const rnd = (a, b) => a + (b - a) * Math.random();
function hash2(x, y) { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
function fbm(x, y) { return vnoise(x, y) * 0.55 + vnoise(x * 2.1, y * 2.1) * 0.3 + vnoise(x * 4.3, y * 4.3) * 0.15; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const V = () => new THREE.Vector3();
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

// ---------------------------------------------------------------- render
const renderer = new THREE.WebGLRenderer({ antialias: !TOUCH, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.3, 4000);
const HORIZON = new THREE.Color('#cfe6ff');
scene.fog = new THREE.Fog(HORIZON, 260, 1500);
let grassMesh = null;

const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x7a6a8a, 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
const SUN_DIR = new THREE.Vector3(0.55, 0.75, 0.35).normalize();
sun.shadow.camera.left = sun.shadow.camera.bottom = -45; sun.shadow.camera.right = sun.shadow.camera.top = 45;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 260; sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.06;
scene.add(sun, sun.target);

function applyQuality() {
  const dpr = devicePixelRatio || 1;
  renderer.setPixelRatio(Math.min(dpr, [TOUCH ? 0.8 : 1, 1.25, 2][QUALITY]));
  renderer.shadowMap.enabled = QUALITY > 0;
  sun.castShadow = QUALITY > 0; const s = QUALITY > 1 ? 2048 : 1024;
  if (sun.shadow.mapSize.x !== s) { sun.shadow.mapSize.set(s, s); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  if (grassMesh) grassMesh.visible = QUALITY > 0;
  scene.fog.far = [1100, 1500, 1900][QUALITY];
  document.querySelectorAll('.q button[data-q]').forEach(b => b.classList.toggle('sel', +b.dataset.q === QUALITY));
  resize();
}
function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);

const gradTex = (() => { const d = new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]); const t = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: gradTex, ...extra });
function outlineMat(w, color = 0x15203a) {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      #ifdef USE_SKINNING
        vec3 oN = objectNormal;
      #else
        vec3 oN = normal;
      #endif
      vec3 nV = normalize(normalMatrix * oN);
      mvPosition.xyz += nV * ${w.toFixed(4)} * (1.0 + 0.012 * max(0.0, -mvPosition.z));
      gl_Position = projectionMatrix * mvPosition;`);
  };
  return m;
}

// céu
{
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sunDir: { value: SUN_DIR } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*p; gl_Position.z = gl_Position.w; }',
    fragmentShader: `varying vec3 vD; uniform vec3 sunDir;
      void main(){ float h = vD.y;
        vec3 zen = vec3(0.20,0.45,0.92), hor = vec3(0.81,0.90,1.0), low = vec3(0.98,0.86,0.80);
        vec3 c = mix(hor, zen, smoothstep(0.0, 0.55, h));
        c = mix(c, low, smoothstep(0.05, -0.25, h));
        float s = max(dot(vD, sunDir), 0.0);
        c += vec3(1.0,0.85,0.6) * pow(s, 18.0) * 0.45 + vec3(1.0,0.97,0.9) * smoothstep(0.9985, 0.9993, s);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 16), m); sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);
  scene.userData.sky = sky;
}

// ---------------------------------------------------------------- mundo
const ISL = [], CYL = [], SPH = [], HOOK = [], RINGS = [], BALLOONS = [], FALL = [];
const IM = {};
const SPAWN = V();

function edgeR(I, a) { return I.R * (1 + 0.11 * Math.sin(3 * a + I.s1) + 0.07 * Math.sin(5 * a + I.s2) + 0.035 * Math.sin(11 * a + I.s3)); }
function topY(I, x, z, t) { const hill = (fbm(x * 0.025 + I.s1 * 10, z * 0.025 + I.s2 * 10) - 0.35) * I.amp; return I.c.y + hill * (1 - t * t) - 0.8 * Math.pow(t, 10); }
function botY(I, t) { return I.c.y - 3.2 - I.D * Math.pow(Math.max(0, 1 - t), 1.25); }
function islandTop(I, x, z) { const dx = x - I.c.x, dz = z - I.c.z, r = Math.hypot(dx, dz), re = edgeR(I, Math.atan2(dz, dx)); if (r > re * 0.98) return null; return topY(I, x, z, r / re); }

const islMat = toon(0xffffff, { vertexColors: true });
function addIsland(x, y, z, Rad, D, amp) {
  const I = { c: new THREE.Vector3(x, y, z), c0y: y, R: Rad, D, amp, s1: R() * 6.28, s2: R() * 6.28, s3: R() * 6.28, trees: [], leaves: [], tufts: [], cyls: [], sphs: [], meshes: [], idx: ISL.length };
  ISL.push(I);
  const NS = 64, NT = 16, pos = [], col = [], rows = [];
  const grassA = new THREE.Color().setHSL(0.28 + R() * 0.04, 0.5, 0.3), grassB = new THREE.Color().setHSL(0.22, 0.55, 0.38);
  const dirt = new THREE.Color('#9a6a46'), rockA = new THREE.Color('#8a7f95'), rockB = new THREE.Color('#5e5675'), rockC = new THREE.Color('#b19b8a');
  const tmp = new THREE.Color();
  const ring = (fn) => { const row = []; for (let i = 0; i <= NS; i++) { const a = (i / NS) * Math.PI * 2; const [px, py, pz, c] = fn(a, i); row.push(pos.length / 3); pos.push(px, py, pz); col.push(c.r, c.g, c.b); } rows.push(row); };
  for (let k = 0; k <= NT; k++) {
    const t = k / NT;
    ring((a) => { const re = edgeR(I, a) * t; const px = x + Math.cos(a) * re, pz = z + Math.sin(a) * re; const n = fbm(px * 0.06, pz * 0.06); tmp.copy(grassA).lerp(grassB, clamp(n * 1.3 - 0.2, 0, 1)); if (t > 0.94) tmp.lerp(grassB, 0.5); return [px, topY(I, px, pz, t), pz, tmp]; });
  }
  const wall = [[1.0, 0, dirt], [1.03, -1.2, dirt], [1.0, -3.2, rockC]];
  for (const [m, dy, c] of wall) ring((a) => { const re = edgeR(I, a) * m; const px = x + Math.cos(a) * re, pz = z + Math.sin(a) * re; const yy = dy === 0 ? topY(I, px, pz, 1) : y + dy - 0.8; return [px, yy, pz, c]; });
  const NB = 12;
  for (let k = 1; k <= NB; k++) {
    const t = 1 - k / NB;
    ring((a, i) => { const jag = k === NB ? 0 : 0.82 + 0.3 * hash2(i * 7 + k * 131, Math.round(I.s1 * 100)); const re = edgeR(I, a) * t * jag; const px = x + Math.cos(a) * re, pz = z + Math.sin(a) * re; const yy = botY(I, t) + (k === NB ? 0 : (hash2(i, k) - 0.5) * 2.5); const band = 0.5 + 0.5 * Math.sin(yy * 0.35 + I.s2); tmp.copy(rockA).lerp(rockB, band * 0.8).lerp(rockC, k < 3 ? 0.35 : 0); return [px, yy, pz, tmp]; });
  }
  const idx = [];
  for (let r = 0; r < rows.length - 1; r++) {
    if (r === NT) continue;
    for (let i = 0; i < NS; i++) { const a = rows[r][i], b = rows[r][i + 1], c = rows[r + 1][i], d = rows[r + 1][i + 1]; idx.push(a, b, c, b, d, c); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, islMat); mesh.castShadow = true; mesh.receiveShadow = true;
  scene.add(mesh); HOOK.push(mesh); I.mesh = mesh;
  return I;
}

const trunkGeo = new THREE.CylinderGeometry(0.62, 1, 1, 9, 4).translate(0, 0.5, 0);
{ const p = trunkGeo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); const s = 1 + (hash2(i, 3) - 0.5) * 0.12 + (y < 0.08 ? 0.35 : 0); p.setX(i, p.getX(i) * s); p.setZ(i, p.getZ(i) * s); } trunkGeo.computeVertexNormals(); }
const leafGeo = new THREE.IcosahedronGeometry(1, 1);
const spireGeo = (() => { const g = new THREE.CylinderGeometry(0.72, 1, 1, 8, 10).translate(0, 0.5, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); const k = 1 + (hash2(i * 3, Math.round(y * 10)) - 0.5) * 0.28; if (y > 0.01 && y < 0.99) { p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } } g.computeVertexNormals(); return g; })();
const capGeo = new THREE.CylinderGeometry(1.08, 0.95, 1, 10).translate(0, 0.5, 0);
const rockGeo = new THREE.DodecahedronGeometry(1, 0);
const TR = [], LF = [], SP = [], CP = [], RK = [];
function addCyl(o) { o.y0b = o.y0; o.y1b = o.y1; CYL.push(o); return o; }
function addSph(c, r) { const o = { c, r, cb: c.y }; SPH.push(o); return o; }
function addTree(x, z, I) {
  const y = islandTop(I, x, z); if (y == null) return;
  const h = rr(38, 72), r = rr(1.8, 3.2);
  I.trees.push(TR.length); TR.push({ x, y: y - 1, z, h: h + 1, r, ry: R() * 6.28 });
  I.cyls.push(addCyl({ x, z, y0: y - 2, y1: y + h * 0.82, r: r * 0.85 }));
  const nL = 4 + (R() * 3 | 0);
  for (let i = 0; i < nL; i++) {
    const a = R() * 6.28, d = i === 0 ? 0 : rr(4, 9), rad = i === 0 ? rr(11, 15) : rr(7, 11);
    const c = new THREE.Vector3(x + Math.cos(a) * d, y + h * (i === 0 ? 0.92 : rr(0.68, 0.95)), z + Math.sin(a) * d);
    I.leaves.push(LF.length); LF.push({ c, r: rad, hue: R() }); I.sphs.push(addSph(c, rad * 0.86));
  }
}
function addSpire(x, z, y1, r, cap) {
  const y0 = -260;
  const o = { x, y0, z, h: y1 - y0, r, ry: R() * 6.28, cap: -1, i: SP.length };
  o.cyl = addCyl({ x, z, y0, y1, r: r * 0.78 });
  if (cap) { o.cap = CP.length; CP.push({ x, y: y1 - 0.5, z, r: r * 0.74, h: 1.6 }); }
  SP.push(o);
  FALL.push({ kind: 'sp', ref: o, dist: Math.hypot(x, z) });
}
function addRock(x, y, z, r) { const o = { x, y, z, r, rot: [R() * 6, R() * 6, R() * 6], i: RK.length }; o.sph = addSph(new THREE.Vector3(x, y, z), r * 0.85); RK.push(o); FALL.push({ kind: 'rk', ref: o, dist: Math.hypot(x, z) }); }

function solidAt(c, pad) {
  for (const I of ISL) { const dx = c.x - I.c.x, dz = c.z - I.c.z, r = Math.hypot(dx, dz); const re = edgeR(I, Math.atan2(dz, dx)) + pad; if (r < re && c.y < I.c.y + I.amp + pad && c.y > botY(I, r / re) - pad) return true; }
  for (const s of CYL) if (Math.hypot(c.x - s.x, c.z - s.z) < s.r + pad && c.y > s.y0 && c.y < s.y1 + pad) return true;
  for (const s of SPH) if (c.distanceTo(s.c) < s.r + pad) return true;
  return false;
}

const SPAWN_ISL = [];
function buildWorld() {
  // mapa grande: ilha central + 4 anéis de ilhas + ilhas altas no céu
  const home = addIsland(0, 0, 0, 58, 72, 6);
  SPAWN.set(-18, 0, 26); SPAWN.y = islandTop(home, SPAWN.x, SPAWN.z) + 0.1;
  addTree(6, -8, home); addTree(-26, -10, home); addTree(30, 22, home);
  const free = (x, z, r, pad = 30) => !ISL.some(I => Math.hypot(x - I.c.x, z - I.c.z) < I.R + r + pad);
  const ringOf = (n, d0, d1, y0, y1, r0, r1, trees, off, tag) => {
    for (let i = 0; i < n; i++) {
      for (let t = 0; t < 30; t++) {
        const a = (i + off) / n * Math.PI * 2 + rr(-0.18, 0.18), d = rr(d0, d1), rad = rr(r0, r1), x = Math.cos(a) * d, z = Math.sin(a) * d;
        if (!free(x, z, rad)) continue;
        const I = addIsland(x, rr(y0, y1), z, rad, rad * rr(1.3, 1.8), rr(2, 4 + rad * 0.06)); I.ring = tag;
        const nt = typeof trees === 'function' ? trees(I) : trees;
        for (let k = 0; k < nt; k++) { const aa = R() * 6.28, dd = Math.sqrt(R()) * I.R * 0.6; addTree(I.c.x + Math.cos(aa) * dd, I.c.z + Math.sin(aa) * dd, I); }
        if (tag === 'B') SPAWN_ISL.push(I);
        break;
      }
    }
  };
  ringOf(8, 120, 175, -20, 40, 14, 22, 1, 0.5, 'A');                        // degraus perto da central
  ringOf(10, 240, 340, -30, 80, 20, 34, (I) => I.R > 26 ? 2 : 1, 0, 'B');   // anel do meio
  ringOf(7, 440, 550, 20, 130, 44, 60, 3, 0.3, 'C');                        // ilhas grandes
  ringOf(6, 690, 790, -10, 150, 70, 90, (I) => 6 + (R() * 3 | 0), 0.7, 'D'); // borda: ilhas enormes com floresta
  for (let i = 0; i < 5; i++) ringOf(1, 200, 560, 210, 270, 13, 19, 1, i * 1.4 + 0.2, 'S'); // ilhas altas no céu
  for (const I of ISL) FALL.push({ kind: 'isl', ref: I, dist: I.idx === 0 ? 0 : Math.hypot(I.c.x, I.c.z) });
  let tries = 0;
  while (SP.length < 78 && tries++ < 3000) {
    const a = R() * 6.28, d = rr(80, 860), x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (ISL.some(I => Math.hypot(x - I.c.x, z - I.c.z) < I.R * 1.25 + 12)) continue;
    if (SP.some(s => Math.hypot(x - s.x, z - s.z) < 45)) continue;
    addSpire(x, z, rr(40, d > 600 ? 230 : 190), rr(5, d > 600 ? 12 : 10), R() < 0.6);
  }
  for (let i = 0; i < 120; i++) {
    const a = R() * 6.28, d = rr(70, 860), x = Math.cos(a) * d, z = Math.sin(a) * d, y = rr(-10, 230), r = rr(2.5, 8);
    if (ISL.some(I => Math.hypot(x - I.c.x, z - I.c.z) < I.R + r + 6 && y < I.c.y + 30 && y > I.c.y - I.D - 10)) continue;
    addRock(x, y, z, r);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = V(), p = V(), col = new THREE.Color();
  const inst = (geo, mat, list, fill, hook = true) => { const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)); im.count = list.length; list.forEach((o, i) => { fill(o); m4.compose(p, q, s); im.setMatrixAt(i, m4); }); im.castShadow = true; im.computeBoundingSphere(); im.userData.base = im.instanceMatrix.array.slice(); im.frustumCulled = false; scene.add(im); if (hook) HOOK.push(im); return im; };
  IM.trunk = inst(trunkGeo, toon('#7b5236'), TR, (o) => { p.set(o.x, o.y, o.z); q.setFromEuler(e.set(0, o.ry, 0)); s.set(o.r, o.h, o.r); });
  IM.leaf = inst(leafGeo, toon(0xffffff, { flatShading: true }), LF, (o) => { p.copy(o.c); q.setFromEuler(e.set(o.hue * 3, o.hue * 5, 0)); s.set(o.r, o.r * 0.82, o.r); });
  LF.forEach((o, i) => IM.leaf.setColorAt(i, col.setHSL(0.24 + o.hue * 0.12, 0.55, 0.36 + o.hue * 0.12)));
  IM.spire = inst(spireGeo, toon('#8c829c', { flatShading: true }), SP, (o) => { p.set(o.x, o.y0, o.z); q.setFromEuler(e.set(0, o.ry, 0)); s.set(o.r, o.h, o.r); });
  IM.cap = inst(capGeo, toon('#79b84f'), CP, (o) => { p.set(o.x, o.y, o.z); q.identity(); s.set(o.r, o.h, o.r); });
  IM.rock = inst(rockGeo, toon('#9a8fa8', { flatShading: true }), RK, (o) => { p.set(o.x, o.y, o.z); q.setFromEuler(e.set(...o.rot)); s.set(o.r, o.r * 0.8, o.r); });
  // grama
  const tufts = [];
  for (const I of ISL) { const n = Math.min(Math.round(I.R * I.R * 0.22), 760); for (let i = 0; i < n; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * I.R * 0.92, x = I.c.x + Math.cos(a) * d, z = I.c.z + Math.sin(a) * d, y = islandTop(I, x, z); if (y != null) { I.tufts.push(tufts.length); tufts.push([x, y, z, rr(0.35, 0.7), R()]); } } }
  const tg = new THREE.ConeGeometry(0.18, 1, 3).translate(0, 0.5, 0);
  grassMesh = new THREE.InstancedMesh(tg, toon(0xffffff), tufts.length);
  tufts.forEach((t, i) => { p.set(t[0], t[1] - 0.1, t[2]); q.setFromEuler(e.set((t[4] - 0.5) * 0.4, t[4] * 6, 0)); s.set(t[3], t[3] * 1.4, t[3]); m4.compose(p, q, s); grassMesh.setMatrixAt(i, m4); grassMesh.setColorAt(i, col.setHSL(0.24 + t[4] * 0.08, 0.55, 0.3 + t[4] * 0.12)); });
  grassMesh.receiveShadow = true; grassMesh.frustumCulled = false; grassMesh.userData.base = grassMesh.instanceMatrix.array.slice(); scene.add(grassMesh); IM.grass = grassMesh;
  // ruínas na ilha principal
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + 0.3, x = Math.cos(a) * 34, z = Math.sin(a) * 34, y = islandTop(home, x, z); if (y == null) continue; const h = rr(9, 18); const m = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.7, h, 8).translate(0, h / 2, 0), toon('#d8cfc0', { flatShading: true })); m.position.set(x, y - 0.5, z); m.userData.by = m.position.y; m.castShadow = m.receiveShadow = true; scene.add(m); HOOK.push(m); home.meshes.push(m); home.cyls.push(addCyl({ x, z, y0: y - 1, y1: y - 0.5 + h, r: 1.6 })); }
  // anéis de impulso
  const ringGeo = new THREE.TorusGeometry(7, 0.9, 10, 36);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x6ff6ff });
  const ringIn = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
  for (let i = 0; i < 26; i++) {
    const A = ISL[1 + (i % (ISL.length - 1))];
    let B = null, bd = 1e9; for (const J of ISL) { if (J === A) continue; const d = Math.hypot(J.c.x - A.c.x, J.c.z - A.c.z) + (i % 2 ? R() * 120 : 0); if (d < bd) { bd = d; B = J; } }
    if (!B) continue;
    const c = A.c.clone().lerp(B.c, rr(0.35, 0.65)); c.y = Math.max(A.c.y, B.c.y) + rr(15, 45);
    if (SP.some(s2 => Math.hypot(c.x - s2.x, c.z - s2.z) < s2.r + 10)) continue;
    const ring = new THREE.Mesh(ringGeo, ringMat); ring.position.copy(c);
    const dir = B.c.clone().sub(A.c).setY(0).normalize(); ring.lookAt(c.clone().add(dir));
    ring.add(new THREE.Mesh(new THREE.CircleGeometry(6.2, 28), ringIn));
    scene.add(ring); RINGS.push({ mesh: ring, c, n: dir, cool: 0, dist: Math.hypot(c.x, c.z) });
  }
  // balões
  const balGeo = new THREE.SphereGeometry(1.5, 16, 12); balGeo.scale(1, 1.18, 1);
  const balM = new THREE.InstancedMesh(balGeo, toon(0xffffff), 50), balO = new THREE.InstancedMesh(balGeo, outlineMat(0.09), 50);
  const hues = [0.98, 0.08, 0.14, 0.55, 0.78, 0.33];
  tries = 0;
  while (BALLOONS.length < 50 && tries++ < 6000) {
    let c; const k = R();
    if (k < 0.45 && SP.length) { const s2 = SP[R() * SP.length | 0]; const a = R() * 6.28; c = new THREE.Vector3(s2.x + Math.cos(a) * (s2.r + rr(6, 16)), rr(-20, s2.y0 + s2.h + 10), s2.z + Math.sin(a) * (s2.r + rr(6, 16))); }
    else if (k < 0.75 && TR.length) { const t = TR[R() * TR.length | 0]; const a = R() * 6.28; c = new THREE.Vector3(t.x + Math.cos(a) * rr(16, 26), t.y + t.h * rr(0.35, 0.8), t.z + Math.sin(a) * rr(16, 26)); }
    else { const I = ISL[R() * ISL.length | 0]; const a = R() * 6.28; c = new THREE.Vector3(I.c.x + Math.cos(a) * (I.R + rr(5, 20)), I.c.y + rr(-15, 25), I.c.z + Math.sin(a) * (I.R + rr(5, 20))); }
    if (BALLOONS.some(b => b.c.distanceTo(c) < 30)) continue;
    if (solidAt(c, 3)) continue;
    const i = BALLOONS.length;
    BALLOONS.push({ c, base: c.y, ph: R() * 6.28, alive: true, hue: hues[i % hues.length] });
    balM.setColorAt(i, col.setHSL(hues[i % hues.length], 0.85, 0.58));
  }
  balM.count = balO.count = BALLOONS.length;
  balM.castShadow = true; scene.add(balM, balO);
  scene.userData.bal = [balM, balO];
  // mar de nuvens
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    fog: true, uniforms: { t: { value: 0 }, ...THREE.UniformsLib.fog },
    vertexShader: `varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vec4 mvPosition = viewMatrix*w; gl_Position = projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `varying vec3 vW; uniform float t;
      #include <fog_pars_fragment>
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){ vec2 p = vW.xz*0.006 + vec2(t*0.01, t*0.004);
        float v = n(p)*0.5 + n(p*2.3)*0.3 + n(p*5.1)*0.2;
        vec3 c = mix(vec3(0.83,0.82,0.93), vec3(1.0,0.98,0.96), smoothstep(0.35,0.7,v));
        gl_FragColor = vec4(c,1.);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  }));
  sea.position.y = -170; scene.add(sea); scene.userData.sea = sea;
  const puffs = [];
  for (let i = 0; i < 100; i++) { const a = R() * 6.28, d = rr(80, 1800), cx = Math.cos(a) * d, cz = Math.sin(a) * d, cy = R() < 0.7 ? rr(-165, -130) : rr(180, 320); const n = 4 + (R() * 5 | 0), sc = rr(12, 30); for (let k = 0; k < n; k++) puffs.push([cx + rr(-2, 2) * sc, cy + rr(-0.3, 0.5) * sc, cz + rr(-1.2, 1.2) * sc, sc * rr(0.6, 1.1)]); }
  const pm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), toon('#ffffff', { emissive: 0x8090b0, emissiveIntensity: 0.25 }), puffs.length);
  puffs.forEach((u, i) => { p.set(u[0], u[1], u[2]); q.identity(); s.set(u[3], u[3] * 0.7, u[3]); m4.compose(p, q, s); pm.setMatrixAt(i, m4); });
  scene.add(pm);
}

// ---------------------------------------------------------------- ilhas que caem
// fases: 0 = de fora, 1 = anel do meio, 2 = de dentro, 3 = ilha central
const WARN = [45, 105, 165, 225, 285], WARN_LEN = 10;
const PH_NAME = ['As ilhas da borda', 'As ilhas grandes', 'O anel do meio', 'As ilhas de dentro', 'A ILHA CENTRAL'];
const phaseD = (d) => d > 620 ? 0 : d > 400 ? 1 : d > 205 ? 2 : 3;
function phaseOf(f) { if (f.kind === 'isl' && f.ref.idx === 0) return 4; return phaseD(f.dist); }
const dirtyIM = new Set();
function dropInst(im, i, dy, sx = 0, sz = 0) { if (!im || i < 0) return; const a = im.instanceMatrix.array, b = im.userData.base, k = i * 16; a[k + 12] = b[k + 12] + sx; a[k + 13] = b[k + 13] + dy; a[k + 14] = b[k + 14] + sz; dirtyIM.add(im); }
const warnRingMat = new THREE.MeshBasicMaterial({ color: 0xff3b2f, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
function applyDrop(f, dy, sx, sz) {
  const o = f.ref;
  if (f.kind === 'isl') {
    o.c.y = o.c0y + dy; o.mesh.position.set(sx, dy, sz);
    for (const i of o.trees) dropInst(IM.trunk, i, dy, sx, sz);
    for (const i of o.leaves) dropInst(IM.leaf, i, dy, sx, sz);
    for (const i of o.tufts) dropInst(IM.grass, i, dy, sx, sz);
    for (const c of o.cyls) { c.y0 = c.y0b + dy; c.y1 = c.y1b + dy; }
    for (const s of o.sphs) s.c.y = s.cb + dy;
    for (const m of o.meshes) m.position.set(m.position.x, m.userData.by + dy, m.position.z);
    if (o.warnRing) o.warnRing.position.y = o.c.y + 0.4;
  } else if (f.kind === 'sp') {
    dropInst(IM.spire, o.i, dy, sx, sz); dropInst(IM.cap, o.cap, dy, sx, sz); o.cyl.y0 = o.cyl.y0b + dy; o.cyl.y1 = o.cyl.y1b + dy;
  } else { dropInst(IM.rock, o.i, dy, sx, sz); o.sph.c.y = o.sph.cb + dy; }
}
let fallOn = false, lastPhaseMsg = -1;
function resetFalls() {
  for (const f of FALL) { f.state = 0; f.ph = phaseOf(f); applyDrop(f, 0, 0, 0); if (f.ref.warnRing) f.ref.warnRing.visible = false; }
  for (const im of dirtyIM) im.instanceMatrix.needsUpdate = true; dirtyIM.clear();
  for (const r of RINGS) r.mesh.visible = true;
  lastPhaseMsg = -1;
}
function updateFalls(el, dt) {
  if (!fallOn) return;
  for (let ph = 0; ph < WARN.length; ph++) if (el >= WARN[ph] && lastPhaseMsg < ph) { lastPhaseMsg = ph; flashMsg(`${PH_NAME[ph]} ${ph === 4 ? 'VAI' : 'vão'} cair em ${WARN_LEN} segundos!`, true, 3); sfx('rumble'); }
  for (const f of FALL) {
    if (f.state === 3) continue;
    const w = WARN[f.ph], fa = w + WARN_LEN;
    if (el < w) continue;
    if (el < fa) {
      f.state = 1;
      const k = 0.12 + 0.5 * ((el - w) / WARN_LEN);
      applyDrop(f, 0, Math.sin(el * 47 + f.dist) * k, Math.cos(el * 39 + f.dist) * k);
      if (f.kind === 'isl') {
        const I = f.ref;
        if (!I.warnRing) { I.warnRing = new THREE.Mesh(new THREE.RingGeometry(I.R * 1.06, I.R * 1.16, 48).rotateX(-Math.PI / 2), warnRingMat); I.warnRing.position.set(I.c.x, I.c.y + 0.4, I.c.z); scene.add(I.warnRing); }
        I.warnRing.visible = true;
        if (Math.random() < dt * 6) dust(I);
      }
    } else {
      f.state = 2;
      const t = el - fa, dy = -0.5 * 7 * t * t;
      applyDrop(f, dy, 0, 0);
      if (f.kind === 'isl' && f.ref.warnRing) f.ref.warnRing.visible = false;
      if (dy < -700) f.state = 3;
    }
  }
  warnRingMat.opacity = 0.3 + 0.3 * Math.sin(el * 8);
  for (const im of dirtyIM) im.instanceMatrix.needsUpdate = true; dirtyIM.clear();
  for (const r of RINGS) { const ph = phaseD(r.dist); r.mesh.visible = el < WARN[ph] + WARN_LEN; }
}
function nextFallIn(el) { for (let ph = 0; ph < WARN.length; ph++) if (el < WARN[ph] + WARN_LEN) return WARN[ph] + WARN_LEN - el; return 0; }

// ---------------------------------------------------------------- colisão
const BODY_R = 0.5, BODY_H = 1.7;
const GSPH = []; // esferas dos gigantes (mudam todo quadro)
const _c = V(), _n = V();
const wall = { hit: false, n: V() };
function setWall(nx, ny, nz) { wall.hit = true; wall.n.set(nx, ny, nz); }
function collide(p, v) {
  let ground = false; wall.hit = false;
  for (const I of ISL) {
    const dx = p.x - I.c.x, dz = p.z - I.c.z, r2 = dx * dx + dz * dz, lim = I.R * 1.3 + 2;
    if (r2 > lim * lim || p.y > I.c.y + I.amp + 4 || p.y < I.c.y - I.D - 8) continue;
    const r = Math.sqrt(r2), a = Math.atan2(dz, dx), re = edgeR(I, a);
    const t = Math.min(r / re, 1), ty = topY(I, p.x, p.z, t);
    if (r < re) {
      if (p.y <= ty + 0.02 && p.y > ty - 2.4) { p.y = ty; if (v.y < 0) v.y = 0; ground = true; P_gIsl = I; continue; }
      const by = botY(I, r / re);
      if (p.y + BODY_H > by && p.y < ty) {
        const dDown = p.y + BODY_H - by, dSide = re - r + BODY_R;
        if (dDown < dSide) { p.y = by - BODY_H; if (v.y > 0) v.y = 0; }
        else { const k = (re + BODY_R) / Math.max(r, 0.01); p.x = I.c.x + dx * k; p.z = I.c.z + dz * k; const nx = dx / r, nz = dz / r, vn = v.x * nx + v.z * nz; if (vn < 0) { v.x -= nx * vn; v.z -= nz * vn; } setWall(nx, 0, nz); }
      }
    } else if (r < re + BODY_R) {
      const edgeTop = topY(I, p.x, p.z, 1);
      if (p.y < edgeTop - 0.3 && p.y + BODY_H > I.c.y - 3.2) { const k = (re + BODY_R) / r; p.x = I.c.x + dx * k; p.z = I.c.z + dz * k; const nx = dx / r, nz = dz / r, vn = v.x * nx + v.z * nz; if (vn < 0) { v.x -= nx * vn; v.z -= nz * vn; } setWall(nx, 0, nz); }
    }
  }
  for (const s of CYL) {
    const dx = p.x - s.x, dz = p.z - s.z, rr2 = s.r + BODY_R;
    if (dx * dx + dz * dz > rr2 * rr2 || p.y > s.y1 + 0.05 || p.y + BODY_H < s.y0) continue;
    const r = Math.hypot(dx, dz);
    if (r < s.r && p.y > s.y1 - 2.2) { p.y = s.y1; if (v.y < 0) v.y = 0; ground = true; P_gIsl = null; continue; }
    const k = rr2 / Math.max(r, 0.01); p.x = s.x + dx * k; p.z = s.z + dz * k;
    const nx = dx / r, nz = dz / r, vn = v.x * nx + v.z * nz; if (vn < 0) { v.x -= nx * vn; v.z -= nz * vn; }
    setWall(nx, 0, nz);
  }
  const sph = (s) => {
    _c.set(p.x, p.y + BODY_H * 0.5, p.z);
    const d = _c.distanceTo(s.c), lim = s.r + BODY_R + 0.4;
    if (d >= lim) return;
    _n.subVectors(_c, s.c).divideScalar(d || 1);
    _c.copy(s.c).addScaledVector(_n, lim);
    p.set(_c.x, _c.y - BODY_H * 0.5, _c.z);
    const vn = v.dot(_n); if (vn < 0) v.addScaledVector(_n, -vn);
    if (_n.y > 0.65) { ground = true; P_gIsl = null; } else if (Math.abs(_n.y) < 0.5) setWall(_n.x, 0, _n.z);
  };
  for (const s of SPH) sph(s);
  for (const s of GSPH) sph(s);
  return ground;
}
let P_gIsl = null;

// ---------------------------------------------------------------- personagem
const player = {
  p: V(), v: V(), grounded: false, yaw: 0, model: null, mixer: null, actions: {}, cur: null, bones: {},
  gas: 100, hp: 100, hurtT: 9, runB: 0, landT: 0, slashT: 0, slashN: 0, lean: 0, bank: 0, airT: 0,
  sliding: false, wallrun: false, wallT: 0, wallCool: 0, spinT: 0, spinCool: 0, spinHit: new Set(), alive: true, gasFx: false, lastHitBy: null,
};
let HERO = null, CLIPS = [];
const hooks = [mkHook(0)];
function mkHook(side) {
  const rope = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: 0x1a2340 }));
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 6).rotateX(Math.PI / 2), toon('#d9dde6'));
  rope.visible = head.visible = false; rope.frustumCulled = false; scene.add(rope, head);
  return { side, state: 'idle', held: false, from: V(), head: head.position, target: V(), L: 0, rope, headM: head, travel: 0, back: 0, obj: null, inst: -1, off: V(), local: V(), miss: false };
}

function fixClips(hero, base, bones) {
  const clips = [];
  const fix = (clip, fromBase) => {
    clip.name = clip.name.replace(/^.*\|/, '');
    const rm = /_RM$/.test(clip.name);
    clip.tracks = clip.tracks.filter((t) => { const [node, prop] = t.name.split('.'); if (prop === 'scale') return false; if (!bones[node] || node === 'root') return false; if (prop === 'position' && node !== 'pelvis') return false; return true; });
    for (const t of clip.tracks) if (t.name === 'pelvis.position') { const v = t.values; if (fromBase) for (let i = 0; i < v.length; i++) v[i] *= 100; if (rm) { const x0 = v[0], y0 = v[1]; for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 1] = y0; } } }
    clips.push(clip);
  };
  hero.animations.forEach(c => fix(c, false)); base.animations.forEach(c => fix(c, true));
  return clips;
}
const ONCE = ['Jump_Land', 'Roll', 'Sword_Regular_A', 'Sword_Regular_B', 'Sword_Regular_C', 'NinjaJump_Land', 'Jump_Start', 'Hit_Knockback', 'Sword_Attack', 'Death01', 'Hit_Chest', 'Slide_Start', 'Slide_Exit'];
function makeAnimator(root) {
  const mixer = new THREE.AnimationMixer(root), actions = {};
  for (const c of CLIPS) actions[c.name] = mixer.clipAction(c);
  for (const nm of ONCE) { const a = actions[nm]; if (a) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } }
  return { mixer, actions, cur: null };
}
function playOn(an, name, fade = 0.18, speed = 1) {
  const a = an.actions[name]; if (!a) return;
  a.timeScale = speed;
  if (an.cur === name) return;
  const old = an.actions[an.cur];
  a.reset(); a.enabled = true; a.setEffectiveWeight(1);
  if (old) a.crossFadeFrom(old, fade, false);
  a.play(); an.cur = name;
}
const play = (name, fade, speed) => playOn(player.an, name, fade, speed);

async function loadHero() {
  const ld = new GLTFLoader(); ld.setMeshoptDecoder(MeshoptDecoder);
  const [hero, base] = await Promise.all([ld.loadAsync('models/hero.glb'), ld.loadAsync('models/base.glb')]);
  const root = hero.scene;
  const suit = toon('#2a3f66'), joints = toon('#e8b48a');
  suit.userData.suit = true;
  root.traverse((o) => {
    if (o.isBone) player.bones[o.name] = o;
    if (o.isSkinnedMesh) { o.castShadow = true; o.frustumCulled = false; const nm = (o.material && o.material.name) || ''; o.material = /Joint/i.test(nm) ? joints : suit; }
  });
  const skinned = []; root.traverse(o => { if (o.isSkinnedMesh) skinned.push(o); });
  for (const o of skinned) { const ol = new THREE.SkinnedMesh(o.geometry, outlineMat(0.022)); ol.bind(o.skeleton, o.bindMatrix); ol.frustumCulled = false; ol.userData.outline = true; o.parent.add(ol); }
  const gear = new THREE.Group(); gear.userData.gear = true;
  const tankM = toon('#c9ced8'), darkM = toon('#3a3f4c');
  for (const sd of [-1, 1]) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.55, 10).rotateX(Math.PI / 2), tankM); tank.position.set(sd * 0.17, 1.0, -0.26); tank.rotation.x = -0.45; gear.add(tank);
    const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.12, 8).rotateX(-Math.PI / 2), darkM); nozzle.position.set(sd * 0.17, 0.89, -0.5); nozzle.rotation.x = -0.45; gear.add(nozzle);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.15, 0.5), darkM); box.position.set(sd * 0.27, 0.86, -0.05); box.rotation.x = -0.25; gear.add(box);
  }
  root.add(gear);
  const bladeM = toon('#eef4ff', { emissive: 0x334455 });
  for (const nm of ['hand_l', 'hand_r']) { const b = player.bones[nm]; if (!b) continue; const bl = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.95).translate(0, 0, 0.5), bladeM); bl.userData.gear = true; b.add(bl); }
  CLIPS = fixClips(hero, base, player.bones);
  HERO = root;
  // o boneco do jogador é uma cópia, para o original servir de molde
  const mine = cloneChar(0x2a3f66);
  player.model = mine.holder; player.inner = mine.root; player.bones = mine.bones; player.an = mine.an;
  scene.add(player.model);
  play('Idle_Loop', 0);
}
// cópia do boneco com outra cor (jogadores online e gigantes)
function cloneChar(color, giant = false, gc = ['#b98068', '#7d4c3c']) {
  const root = SkeletonUtils.clone(HERO);
  const bones = {}, kill = [];
  const suit = toon(giant ? gc[0] : color), joints = toon(giant ? gc[1] : '#e8b48a');
  root.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
    if (giant && o.userData.gear) kill.push(o);
    if (o.isSkinnedMesh) {
      if (o.userData.outline) { if (giant) o.material = outlineMat(0.09, 0x2a1410); }
      else o.material = o.material.userData.suit ? suit : joints;
    }
  });
  kill.forEach(o => o.parent && o.parent.remove(o));
  const holder = new THREE.Group(); holder.add(root);
  return { holder, root, bones, an: makeAnimator(root) };
}

// ---------------------------------------------------------------- entrada
const input = { f: 0, b: 0, l: 0, r: 0, jx: 0, jy: 0, jump: false, jumpEdge: false, gas: false, sprint: false, slide: false, spinEdge: false };
let camYaw = Math.PI * 0.75, camPitch = -0.12, locked = false;
addEventListener('keydown', (e) => {
  if (e.target && e.target.tagName === 'INPUT') return;
  const k = e.code;
  if (k === 'Space' || k === 'Tab' || k === 'ControlLeft') e.preventDefault();
  if (e.repeat) return;
  if (k === 'KeyW' || k === 'ArrowUp') input.f = 1; if (k === 'KeyS' || k === 'ArrowDown') input.b = 1;
  if (k === 'KeyA' || k === 'ArrowLeft') input.l = 1; if (k === 'KeyD' || k === 'ArrowRight') input.r = 1;
  if (k === 'Space') { input.jump = true; input.jumpEdge = true; }
  if (k === 'ShiftLeft' || k === 'ShiftRight') input.sprint = true;
  if (k === 'ControlLeft' || k === 'ControlRight' || k === 'KeyC') input.slide = true;
  if (k === 'KeyF') input.spinEdge = true;
  if (k === 'KeyM' && MODE === 'online') micClick();
  if (k === 'KeyQ' || k === 'KeyE') fireHook();
  if (k === 'KeyR' && MODE === 'treino') respawn(); if (k === 'KeyH') $('tips').classList.toggle('hide');
});
addEventListener('keyup', (e) => {
  const k = e.code;
  if (k === 'KeyW' || k === 'ArrowUp') input.f = 0; if (k === 'KeyS' || k === 'ArrowDown') input.b = 0;
  if (k === 'KeyA' || k === 'ArrowLeft') input.l = 0; if (k === 'KeyD' || k === 'ArrowRight') input.r = 0;
  if (k === 'Space') input.jump = false;
  if (k === 'ShiftLeft' || k === 'ShiftRight') input.sprint = false;
  if (k === 'ControlLeft' || k === 'ControlRight' || k === 'KeyC') input.slide = false;
  if (k === 'KeyQ' || k === 'KeyE') releaseHook();
});
addEventListener('blur', () => { Object.assign(input, { f: 0, b: 0, l: 0, r: 0, jump: false, sprint: false, slide: false, gas: false }); releaseHook(); });
const cvs = renderer.domElement;
cvs.addEventListener('contextmenu', e => e.preventDefault());
cvs.addEventListener('mousedown', (e) => {
  if (TOUCH || !running) return;
  if (!locked) { cvs.requestPointerLock && cvs.requestPointerLock(); return; }
  if (e.button === 0) fireHook(); if (e.button === 2) input.gas = true; if (e.button === 1) { input.spinEdge = true; e.preventDefault(); }
});
addEventListener('mouseup', (e) => { if (TOUCH) return; if (e.button === 0) releaseHook(); if (e.button === 2) input.gas = false; });
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === cvs; });
addEventListener('mousemove', (e) => { if (!locked) return; camYaw -= e.movementX * 0.0024; camPitch = clamp(camPitch - e.movementY * 0.0022, -1.35, 1.2); });

if (TOUCH) {
  const joy = $('joy'), K = $('joyK'); let jid = null, jc = null;
  joy.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; jid = t.identifier; const r = joy.getBoundingClientRect(); jc = [r.left + r.width / 2, r.top + r.height / 2]; e.preventDefault(); }, { passive: false });
  const look = {};
  addEventListener('touchmove', (e) => {
    if (!running) return;
    for (const t of e.changedTouches) {
      if (t.identifier === jid) { let dx = (t.clientX - jc[0]) / 60, dy = (t.clientY - jc[1]) / 60; const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; } input.jx = dx; input.jy = -dy; K.style.transform = `translate(${dx * 44}px,${dy * 44}px)`; }
      else if (look[t.identifier]) { const l = look[t.identifier]; camYaw -= (t.clientX - l[0]) * 0.0065; camPitch = clamp(camPitch - (t.clientY - l[1]) * 0.0055, -1.35, 1.2); l[0] = t.clientX; l[1] = t.clientY; }
    }
    e.preventDefault();
  }, { passive: false });
  const end = (e) => { for (const t of e.changedTouches) { if (t.identifier === jid) { jid = null; input.jx = input.jy = 0; K.style.transform = ''; } delete look[t.identifier]; } };
  addEventListener('touchend', end); addEventListener('touchcancel', end);
  cvs.addEventListener('touchstart', (e) => { for (const t of e.changedTouches) look[t.identifier] = [t.clientX, t.clientY]; e.preventDefault(); }, { passive: false });
  const btn = (id, down, up) => { const b = $(id); b.addEventListener('touchstart', (e) => { b.classList.add('on'); down(); e.preventDefault(); e.stopPropagation(); for (const t of e.changedTouches) look[t.identifier] = [t.clientX, t.clientY]; }, { passive: false }); b.addEventListener('touchend', (e) => { b.classList.remove('on'); up && up(); e.preventDefault(); }); b.addEventListener('touchcancel', () => { b.classList.remove('on'); up && up(); }); };
  btn('bHook', () => fireHook(), () => releaseHook());
  btn('bJump', () => { input.jump = true; input.jumpEdge = true; }, () => { input.jump = false; });
  btn('bSpin', () => { input.spinEdge = true; });
  btn('bSlide', () => { input.slide = true; }, () => { input.slide = false; });
  btn('bReset', () => { if (MODE === 'treino') respawn(); else leaveToMenu(); });
}

// ---------------------------------------------------------------- mira e ganchos
const ray = new THREE.Raycaster();
const RANGE = 150;
const _fwd = V(), _right = V(), _up = V(), _tmp = V(), _tmp2 = V(), _tmp3 = V();
let camDist = 6;
function camBasis() { camera.getWorldDirection(_fwd); _right.crossVectors(_fwd, camera.up).normalize(); _up.crossVectors(_right, _fwd).normalize(); }
let HOOK_ALL = HOOK;
function castFrom(o, d) { ray.set(o, d); ray.far = RANGE + camDist; const h = ray.intersectObjects(HOOK_ALL, false); for (const x of h) if (x.distance > camDist + 0.5) return x; return null; }
// trava a mira em inimigos (nuca do gigante ou outro jogador) que estejam perto do centro da tela
const LOCK_ANG = TOUCH ? 0.36 : 0.27;
const _lp = V(), _ld = V();
function lockPos(l, out) {
  if (l.kind === 'giant') return out.copy(l.ref.weak);
  return out.copy(l.ref.dp).setY(l.ref.dp.y + 1.1);
}
function lockAlive(l) { return l.kind === 'giant' ? l.ref.alive : (l.ref.alive && REM.has(l.ref.id)); }
function findLock() {
  camBasis();
  let best = null, bs = Infinity;
  const consider = (kind, ref) => {
    lockPos({ kind, ref }, _lp);
    _ld.subVectors(_lp, camera.position); const d = _ld.length();
    if (d < camDist + 2 || d > RANGE + camDist) return;
    _ld.divideScalar(d); const ang = Math.acos(clamp(_ld.dot(_fwd), -1, 1));
    if (ang > LOCK_ANG) return;
    const s = ang * 4 + d / RANGE; if (s < bs) { bs = s; best = { kind, ref, d }; }
  };
  for (const g of GIANTS) if (g.alive) consider('giant', g);
  if (MODE === 'online') for (const r of REM.values()) if (r.alive && r.seen) consider('player', r);
  if (!best) return null;
  // nada de parede no meio
  lockPos(best, _lp); _ld.subVectors(_lp, camera.position).normalize();
  ray.set(camera.position, _ld); ray.far = best.d - 2.5;
  const block = ray.intersectObjects(HOOK, false).find(x => x.distance > camDist + 0.5);
  return block ? null : best;
}
function findAim() {
  const l = findLock(); if (l) return { lock: l };
  camBasis();
  let h = castFrom(camera.position, _fwd);
  if (h) return h;
  // ajuda de mira barata: acha a árvore/pilar/pedra mais perto do centro da tela pela esfera de cada um,
  // e só então dispara UM raio até ela (antes eram dezenas de raios, o que engasgava o jogo)
  const C = aimCands(), cam = camera.position, maxA = TOUCH ? 0.24 : 0.16;
  const top = [];
  for (let j = 0; j < C.length; j++) {
    const c = C[j]; candCenter(c, _tmp2);
    const x = _tmp2.x - cam.x, y = _tmp2.y - cam.y, z = _tmp2.z - cam.z;
    const d = Math.sqrt(x * x + y * y + z * z); if (d < camDist + 2 || d > RANGE + camDist + c.r) continue;
    const dot = (x * _fwd.x + y * _fwd.y + z * _fwd.z) / d; if (dot < 0.75) continue;
    const ang = Math.max(0, Math.acos(Math.min(1, dot)) - Math.asin(Math.min(1, c.r / d)));
    if (ang > maxA) continue;
    top.push([ang + d * 0.0004, j]);
  }
  top.sort((p, q) => p[0] - q[0]);
  for (let n = 0; n < Math.min(3, top.length); n++) {
    const c = C[top[n][1]]; candCenter(c, _tmp);
    if (c.tall) {
      // tronco/pilar: mira no ponto do eixo vertical mais perto da linha da mira
      const fx = _fwd.x, fz = _fwd.z, hh = fx * fx + fz * fz;
      if (hh > 1e-4) { const t = ((_tmp.x - cam.x) * fx + (_tmp.z - cam.z) * fz) / hh; if (t > 0) _tmp.y = clamp(cam.y + _fwd.y * t, _tmp.y - c.h * 0.95, _tmp.y + c.h * 0.95); }
    }
    _tmp.sub(cam).normalize();
    h = castFrom(cam, _tmp); if (h) return h;
  }
  return null;
}
function candCenter(c, out) {
  if (c.i < 0) { c.o.updateWorldMatrix(true, false); return out.set(c.cx, c.cy, c.cz).applyMatrix4(c.o.matrixWorld); }
  const a = c.o.instanceMatrix.array, k = c.i * 16;
  return out.set(a[k] * c.cx + a[k + 4] * c.cy + a[k + 8] * c.cz + a[k + 12], a[k + 1] * c.cx + a[k + 5] * c.cy + a[k + 9] * c.cz + a[k + 13], a[k + 2] * c.cx + a[k + 6] * c.cy + a[k + 10] * c.cz + a[k + 14]);
}
let AIMC = null;
function aimCands() {
  if (AIMC) return AIMC;
  AIMC = [];
  for (const o of HOOK) {
    if (!o.isInstancedMesh) continue;
    o.geometry.computeBoundingSphere(); const gs = o.geometry.boundingSphere, a = o.instanceMatrix.array;
    for (let i = 0; i < o.count; i++) {
      const k = i * 16, sc = Math.max(Math.hypot(a[k], a[k + 1], a[k + 2]), Math.hypot(a[k + 4], a[k + 5], a[k + 6]), Math.hypot(a[k + 8], a[k + 9], a[k + 10]));
      const bb = o.geometry.boundingBox || (o.geometry.computeBoundingBox(), o.geometry.boundingBox);
      const sx = Math.hypot(a[k], a[k + 1], a[k + 2]), sy = Math.hypot(a[k + 4], a[k + 5], a[k + 6]);
      const tall = (bb.max.y - bb.min.y) * sy > 2.2 * (bb.max.x - bb.min.x) * sx;
      AIMC.push({ o, i, r: gs.radius * sc * 0.75, cx: gs.center.x, cy: gs.center.y, cz: gs.center.z, tall, h: (bb.max.y - bb.min.y) * sy * 0.5 });
    }
  }
  // pilares das ruínas (malhas soltas, não instanciadas); as ilhas ficam de fora (são enormes)
  for (const o of HOOK) {
    if (o.isInstancedMesh || ISL.some(I => I.mesh === o)) continue;
    o.geometry.computeBoundingSphere(); o.geometry.computeBoundingBox();
    const gs = o.geometry.boundingSphere, bb = o.geometry.boundingBox;
    AIMC.push({ o, i: -1, r: gs.radius * 0.75, cx: gs.center.x, cy: gs.center.y, cz: gs.center.z, tall: true, h: (bb.max.y - bb.min.y) * 0.5 });
  }
  return AIMC;
}
function hookOrigin(h, out) {
  const b = player.bones.pelvis; if (b) b.getWorldPosition(out); else out.copy(player.p).setY(player.p.y + 1);
  _tmp2.set(-Math.cos(player.yaw), 0, Math.sin(player.yaw));
  return out.addScaledVector(_tmp2, h.side * 0.3);
}
function instPos(im, i, out) { const a = im.instanceMatrix.array, k = i * 16; return out.set(a[k + 12], a[k + 13], a[k + 14]); }
function setTrack(h, hit) {
  h.obj = hit.object; h.inst = hit.instanceId ?? -1;
  if (h.obj.isInstancedMesh) h.off.copy(hit.point).sub(instPos(h.obj, h.inst, _tmp3));
  else { h.obj.updateWorldMatrix(true, false); h.local.copy(h.obj.worldToLocal(hit.point.clone())); }
}
function trackTarget(h) {
  if (h.lock) { if (!lockAlive(h.lock)) { h.lock = null; h.state = 'back'; h.back = 0; return; } lockPos(h.lock, h.target); return; }
  if (!h.obj) return;
  if (h.obj.isInstancedMesh) h.target.copy(instPos(h.obj, h.inst, _tmp3)).add(h.off);
  else { h.obj.updateWorldMatrix(true, false); h.target.copy(h.local).applyMatrix4(h.obj.matrixWorld); }
}
// um gancho só: segura para prender e ser puxado, solta para sair voando com o embalo
function fireHook() {
  if (!running || !player.alive) return;
  const h = hooks[0]; h.held = true;
  const aim = findAim();
  camBasis();
  hookOrigin(h, h.from);
  h.obj = null; h.lock = null; h.stuck = 0;
  if (aim && aim.lock) { h.lock = aim.lock; lockPos(h.lock, h.target); h.miss = false; }
  else if (aim) { h.target.copy(aim.point); setTrack(h, aim); h.miss = false; }
  else { h.target.copy(camera.position).addScaledVector(_fwd, RANGE * 0.8); h.miss = true; }
  h.state = 'fly'; h.head.copy(h.from); h.travel = 0;
  h.rope.visible = h.headM.visible = true;
  sfx('shoot');
}
function releaseHook() {
  const h = hooks[0]; h.held = false;
  if (h.state === 'att') { const v = player.v, s = v.length(); if (s > 12 && s < 70) v.multiplyScalar(1.08); v.y += 2; } // impulso ao soltar
  if (h.state === 'att' || h.state === 'fly') { h.state = 'back'; h.back = 0; }
  h.lock = null;
}
function clearHooks() { hooks.forEach(h => { h.state = 'idle'; h.held = false; h.obj = null; h.lock = null; h.rope.visible = h.headM.visible = false; }); }
function drawRope(rope, head, from, to) {
  const d = from.distanceTo(to);
  rope.position.copy(from); rope.lookAt(to); rope.scale.set(1, 1, Math.max(d, 0.01));
  if (head) { head.position.copy(to); head.lookAt(_tmp.copy(to).add(_tmp2.subVectors(to, from))); }
}
function updateHooks(dt) {
  for (const h of hooks) {
    hookOrigin(h, h.from);
    if (h.state !== 'idle' && !h.miss) trackTarget(h);
    if (h.state === 'fly') {
      const tot = h.from.distanceTo(h.target);
      h.travel += 430 * dt;
      if (h.travel >= tot) {
        h.head.copy(h.target);
        if (h.miss || !h.held) { h.state = 'back'; h.back = 0; }
        else { h.state = 'att'; h.kick = true; h.L = Math.min(tot, RANGE); sfx('clank'); shake = Math.max(shake, 0.15); tutFlag('hook'); }
      } else h.head.copy(h.from).addScaledVector(_tmp.subVectors(h.target, h.from).normalize(), h.travel);
    } else if (h.state === 'back') {
      h.back += dt * 5; h.head.lerp(h.from, Math.min(1, h.back));
      if (h.back >= 1 || h.head.distanceTo(h.from) < 1) { h.state = 'idle'; h.rope.visible = h.headM.visible = false; }
    } else if (h.state === 'att') h.head.copy(h.target);
    if (h.rope.visible) drawRope(h.rope, null, h.from, h.head), h.headM.lookAt(_tmp.copy(h.head).add(_tmp2.subVectors(h.head, h.from)));
  }
}

// ---------------------------------------------------------------- física
const G = 27, RUN = 9.5, SPRINT = 15, JUMP = 10.5;
let running = false, hitstop = 0, shake = 0;
const _move = V(), _cf = V(), _cr = V();
const stats = { slideT: 0, gasT: 0, wallT: 0, spins: 0 };
function groundNormal(I, x, z, out) { const e = 0.6; const a = islandTop(I, x - e, z), b = islandTop(I, x + e, z), c = islandTop(I, x, z - e), d = islandTop(I, x, z + e); if (a == null || b == null || c == null || d == null) return out.set(0, 1, 0); return out.set(a - b, 2 * e, c - d).normalize(); }
function physics(dt) {
  const P = player, p = P.p, v = P.v;
  if (!P.alive) return;
  _cf.set(-Math.sin(camYaw), 0, -Math.cos(camYaw)); _cr.set(-_cf.z, 0, _cf.x);
  const mx = clamp(input.r - input.l + input.jx, -1, 1), mz = clamp(input.f - input.b + input.jy, -1, 1);
  _move.set(0, 0, 0).addScaledVector(_cf, mz).addScaledVector(_cr, mx); if (_move.lengthSq() > 1) _move.normalize();
  const att = hooks.filter(h => h.state === 'att');
  const gasOn = (input.gas || (input.jump && !P.grounded && !P.wallrun) || (input.sprint && att.length > 0)) && P.gas > 0;
  const hsp = Math.hypot(v.x, v.z), ml = _move.length();
  P.wallCool -= dt;
  // ---- no chão
  if (P.grounded && att.length === 0) {
    if (input.slide && (hsp > 7 || P.sliding)) {
      if (!P.sliding) { P.sliding = true; v.x *= 1.12; v.z *= 1.12; sfx('slide'); }
    } else P.sliding = false;
    if (P.sliding) {
      // desliza: quase sem atrito, desce ladeira ganhando velocidade, dá para virar um pouco
      if (P_gIsl) { groundNormal(P_gIsl, p.x, p.z, _n); v.x += _n.x * G * 1.1 * dt; v.z += _n.z * G * 1.1 * dt; }
      const s = Math.hypot(v.x, v.z), drop = Math.max(0, s - 1.6 * dt) / Math.max(s, 0.001); v.x *= drop; v.z *= drop;
      if (ml > 0.3 && s > 1) { const a = Math.atan2(v.x, v.z), b = Math.atan2(_move.x, _move.z); let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; const na = a + clamp(d, -1.6 * dt, 1.6 * dt); v.x = Math.sin(na) * s; v.z = Math.cos(na) * s; }
      if (s < 3) P.sliding = false;
      stats.slideT += dt;
      if (input.jumpEdge) { v.y = JUMP + 1.5; v.x *= 1.08; v.z *= 1.08; P.grounded = false; P.sliding = false; P.airT = 0; sfx('jump'); }
    } else {
      // embalo: quanto mais tempo correndo reto para a frente, mais rápido (até ~2,7x)
      const reto = hsp > 3 && ml > 0.5 ? (v.x * _move.x + v.z * _move.z) / (hsp * ml) : 0;
      if (ml > 0.5 && reto > 0.85) P.runB = Math.min(1, P.runB + dt / (input.sprint ? 2.6 : 3.8));
      else if (ml > 0.5 && reto > 0.4) P.runB = Math.max(0, P.runB - dt * 0.4);
      else P.runB = Math.max(0, P.runB - dt * (ml > 0.5 ? 1.5 : 2.5));
      const sp = (input.sprint ? SPRINT : RUN) * (1 + P.runB * 1.7);
      const tx = _move.x * sp, tz = _move.z * sp, k = 1 - Math.exp(-dt * (ml > 0.1 ? (P.runB > 0.3 ? 5 : 12) : 9));
      v.x += (tx - v.x) * k; v.z += (tz - v.z) * k;
      if (input.jumpEdge) { v.y = JUMP; P.grounded = false; P.airT = 0; sfx('jump'); }
    }
  } else {
    P.sliding = false;
    const along = v.x * _move.x + v.z * _move.z;
    if (along < 16) v.addScaledVector(_move, 11 * dt);
  }
  // ---- correr na parede
  if (wall.hit) P.wallGrace = 0.2; else P.wallGrace = (P.wallGrace || 0) - dt;
  if (!P.grounded && (wall.hit || (P.wallrun && P.wallGrace > 0)) && att.length === 0 && hsp > 8 && P.wallCool <= 0 && P.wallT < 1.7) {
    if (!P.wallrun) { P.wallrun = true; if (v.y < 0) v.y *= 0.3; sfx('jump'); if (hsp > 14) chainAdd(15, 'PAREDE'); }
    P.wallT += dt; stats.wallT += dt;
    if (wall.hit) P.wallN = (P.wallN || V()).copy(wall.n);
    wall.n.copy(P.wallN);
    const vn = v.dot(wall.n); if (vn > -3) v.addScaledVector(wall.n, -3 - vn); // fica grudado, até em pilar redondo
    if (_move.dot(wall.n) > 0.6) { P.wallrun = false; P.wallCool = 0.3; v.addScaledVector(wall.n, 4); }
    v.y += G * 0.82 * dt;                          // quase sem gravidade
    v.y += (1.5 - v.y) * Math.min(1, dt * 2.5);    // sobe de leve
    const s = Math.hypot(v.x, v.z); if (s < 18) { v.x *= 1 + dt * 0.5; v.z *= 1 + dt * 0.5; }
    if (input.jumpEdge) { v.addScaledVector(wall.n, 12); v.y = 10.5; P.wallrun = false; P.wallCool = 0.35; sfx('jump'); }
  } else P.wallrun = false;
  if (P.grounded) { P.wallT = 0; P.wallrun = false; }
  if (P.wallT >= 1.7) P.wallrun = false;
  input.jumpEdge = false;
  v.y -= G * dt;
  // ---- ganchos: cabo com comprimento máximo que vai encolhendo
  if (att.length) {
    for (const h of att) {
      _c.set(p.x, p.y + 1, p.z);
      _n.subVectors(h.target, _c); const d = _n.length(); _n.divideScalar(d || 1);
      if (h.kick) { h.kick = false; v.addScaledVector(_n, h.lock ? 14 : 9); if (P.grounded) { v.y = Math.max(v.y, 8); P.grounded = false; } } // tranco de saída: tira do chão na hora
      if (h.lock) {
        // travado num inimigo: puxa direto até ele e corta sozinho ao chegar
        const want = (h.lock.kind === 'giant' ? 46 : 38) + (gasOn ? 14 : 0);
        _tmp.copy(_n).multiplyScalar(Math.max(want, v.dot(_n)));
        v.lerp(_tmp, 1 - Math.exp(-dt * 7));
        v.y += G * dt; // sem cair enquanto é puxado
        if (d < 4.6) {
          player.spinCool = 0; input.spinEdge = true;
          h.state = 'back'; h.back = 0; h.lock = null; v.multiplyScalar(0.55); v.y += 7;
        }
        continue;
      }
      // cabo que vai encolhendo sozinho; com gás puxa bem mais forte
      const reel = gasOn ? 32 : 15;
      h.L = Math.max(1.5, Math.min(h.L, d) - reel * dt);
      v.addScaledVector(_n, (gasOn ? 30 : 17) * dt);
      if (d > h.L) {
        // mola suave em vez de tranco: tira só a parte que estica o cabo e corrige a posição aos poucos
        const vr = v.dot(_n); if (vr < 0) v.addScaledVector(_n, -vr * Math.min(1, dt * 40));
        p.addScaledVector(_n, Math.min(d - h.L, 18 * dt));
      }
      // empurrar para o lado enquanto pendura dá balanço
      if (ml > 0.2) { _tmp.copy(_move).addScaledVector(_n, -_move.dot(_n)); v.addScaledVector(_tmp, 9 * dt); }
      // encostou numa parede puxado pelo cabo: escorrega para cima em vez de travar
      if (wall.hit) { v.y += 30 * dt; v.addScaledVector(wall.n, 6 * dt); }
      if (v.length() < 3 && d > 4) h.stuck += dt; else h.stuck = 0;
      if (h.stuck > 0.5 || d < 2.8) { h.state = 'back'; h.back = 0; v.addScaledVector(_n, -1.5); v.y += 6; }
    }
    if (gasOn) { camBasis(); v.addScaledVector(_fwd, 8 * dt); }
  } else if (gasOn && !P.grounded) {
    camBasis();
    _tmp.copy(_fwd); _tmp.y = Math.max(_tmp.y, -0.2); _tmp.y += 0.35; _tmp.normalize();
    v.addScaledVector(_tmp, 34 * dt);
  }
  if (gasOn && att.length) tutFlag('hookgas');
  if (gasOn && !P.grounded) { P.gas = Math.max(0, P.gas - 13 * dt); P.gasFx = true; stats.gasT += dt; } else P.gasFx = false;
  if (P.grounded) P.gas = Math.min(100, P.gas + 40 * dt); else P.gas = Math.min(100, P.gas + 2.5 * dt);
  // vida volta devagar
  P.hurtT += dt; if (P.hurtT > 4 && P.hp < 100) P.hp = Math.min(100, P.hp + 6 * dt);
  if (!P.grounded && !P.wallrun) { const sp = v.length(); v.multiplyScalar(1 - (0.03 + sp * 0.0012) * dt); if (sp > 85) v.multiplyScalar(85 / sp); }
  const vyBefore = v.y;
  p.addScaledVector(v, dt);
  const wasG = P.grounded;
  P_gIsl = null;
  P.grounded = collide(p, v);
  P.gIsl = P_gIsl;
  if (P.grounded && !wasG) {
    if (vyBefore < -14 || P.airT > 0.6) { const hs = Math.hypot(v.x, v.z); P.landT = hs > 11 && !input.slide ? 0.75 : 0.35; P.landRoll = hs > 11; sfx('land'); if (vyBefore < -25) shake = Math.max(shake, 0.25); }
    if (input.slide && Math.hypot(v.x, v.z) > 7) P.landT = 0;
  }
  if (!P.grounded) P.airT += dt; else P.airT = 0;
  if (p.y < -150) die('fall');
}

// ---------------------------------------------------------------- golpe giratório e dano
const spinFx = new THREE.Mesh(new THREE.RingGeometry(1.2, 4.6, 40, 1, 0, Math.PI * 1.7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
spinFx.frustumCulled = false; scene.add(spinFx);
function trySpin() {
  const P = player;
  if (!input.spinEdge) return; input.spinEdge = false;
  if (!P.alive || P.spinCool > 0) return;
  P.spinT = 0.38; P.spinCool = 0.75; P.parryT = 0.5; P.spinHit.clear(); stats.spins++;
  P.gas = Math.max(0, P.gas - 3);
  if (!P.grounded) { camBasis(); P.v.addScaledVector(_fwd, 6); }
  P.slashT = 0.4; P.slashN = 2;
  sfx('spin');
}
function updateSpin(dt) {
  const P = player;
  P.spinCool -= dt; P.parryT = (P.parryT || 0) - dt;
  trySpin();
  if (P.spinT > 0) {
    P.spinT -= dt;
    const k = 1 - P.spinT / 0.38;
    spinFx.material.opacity = 0.75 * Math.sin(Math.PI * clamp(k, 0, 1));
    spinFx.position.set(P.p.x, P.p.y + 1.1, P.p.z); spinFx.rotation.y = P.yaw + k * Math.PI * 2.2;
    _c.set(P.p.x, P.p.y + 1, P.p.z);
    // balões
    BALLOONS.forEach((b, i) => { if (b.alive && b.c.distanceTo(_c) < 5.5) popBalloon(b, i); });
    // gigantes: só o cristal da nuca
    for (const g of GIANTS) if (g.alive && !P.spinHit.has(g) && g.weak.distanceTo(_c) < 5.2) { P.spinHit.add(g); killGiant(g, true); }
    // outros jogadores
    if (MODE === 'online') for (const r of REM.values()) {
      if (!r.alive || P.spinHit.has(r)) continue;
      _tmp.copy(r.p); _tmp.y += 1;
      if (_tmp.distanceTo(_c) < 5) { P.spinHit.add(r); const dir = _tmp.sub(_c).normalize(); netSend({ t: 'hit', to: r.id, dir: [dir.x, dir.y, dir.z].map(n => +n.toFixed(2)) }); hitSparks(r.p); hitstop = 0.06; sfx('hit'); }
    }
  } else spinFx.material.opacity = 0;
}
function hurt(dmg, dir, how, byId) {
  const P = player; if (!P.alive) return;
  P.hp -= dmg; P.hurtT = 0; P.lastHow = how;
  P.v.addScaledVector(dir, 24); P.v.y += 9; P.grounded = false;
  clearHooks();
  shake = Math.max(shake, 0.4); hitstop = 0.08;
  const h = $('hurt'); h.style.opacity = 0.8; setTimeout(() => (h.style.opacity = 0), 250);
  sfx('hurt');
  if (P.hp <= 0) { P.hp = 0; die(how === 'giant' ? 'giant' : 'hp'); }
}
function die(how) {
  const P = player; if (!P.alive) return;
  if (MODE === 'treino') { flashMsg(how === 'fall' ? 'Caiu no vazio!' : 'Você foi derrubado!', true, 1.5); respawn(); return; }
  P.alive = false; clearHooks(); P.v.set(0, 0, 0); P.model.visible = false;
  sfx('down');
  if (MODE === 'sobre') { endSurvival(how); return; }
  netSend({ t: 'dead', how: how === 'fall' ? 'fall' : how });
  flashMsg(how === 'fall' ? 'Você caiu no vazio!' : 'Você foi derrubado!', true, 3);
}

// ---------------------------------------------------------------- gigantes
const GIANTS = [];
const weakMat = new THREE.MeshBasicMaterial({ color: 0xff8a1e });
const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe27a });
const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
// três tipos: o comum, o corredor (pequeno, rápido, persegue de longe) e o bruto (enorme, lento, bate forte)
const GTYPE = [
  { nome: 'GIGANTE', S: 7.8, w: 1, cor: ['#b98068', '#7d4c3c'], walk: 0.32, chase: 0.5, alcance: 75, dano: 35, anim: 0.62, area: 1, pts: 100 },
  { nome: 'CORREDOR', S: 5.6, w: 0.82, cor: ['#8d9c64', '#56613a'], walk: 0.5, chase: 1.05, alcance: 115, dano: 25, anim: 0.85, area: 0.9, pts: 150 },
  { nome: 'BRUTO', S: 10.8, w: 1.3, cor: ['#9c6f93', '#5d3a57'], walk: 0.24, chase: 0.36, alcance: 70, dano: 50, anim: 0.5, area: 1.35, pts: 200 },
];
const warnAtkMat = new THREE.MeshBasicMaterial({ color: 0xff1a0a, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
function makeGiant(i) {
  const T = GTYPE[i % 3];
  const c = cloneChar(0, true, T.cor);
  const S = T.S;
  c.root.scale.set(S * T.w, S, S * T.w);
  c.holder.traverse(o => { if (o.isMesh) o.castShadow = true; });
  scene.add(c.holder);
  // partes que o gancho prende (presas nos ossos)
  const proxies = [];
  for (const [b, r] of [['spine_03', 0.3], ['spine_01', 0.28], ['pelvis', 0.26], ['Head', 0.18], ['thigh_l', 0.13], ['thigh_r', 0.13], ['calf_l', 0.1], ['calf_r', 0.1], ['upperarm_l', 0.1], ['upperarm_r', 0.1]]) {
    const bone = c.bones[b]; if (!bone) continue;
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), proxyMat); bone.add(m); proxies.push(m);
  }
  const weakM = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), weakMat);
  const weakO = new THREE.Mesh(weakM.geometry, outlineMat(0.08, 0x5a1a00)); weakM.add(weakO);
  const eyeM = eyeMat.clone();
  const eyes = new THREE.Group(); for (const sd of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), eyeM); e.position.set(sd * 0.45, 0, 0); eyes.add(e); }
  // aviso do soco: mancha vermelha no chão onde o golpe vai cair
  const warnM = new THREE.Mesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), warnAtkMat.clone()); warnM.visible = false; warnM.renderOrder = 2;
  const warnEdge = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff1a0a, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false })); warnEdge.position.y = 0.02; warnM.add(warnEdge);
  scene.add(weakM, eyes, warnM);
  const g = { i, S, T, eyeM, warnM, stunT: 0, ...c, proxies, weakM, eyes, weak: V(), p: V(), yaw: 0, isl: null, alive: false, state: 'idle', t: 0, atkT: 0, hitDone: false, tgt: V(), deadT: 0, net: null };
  GIANTS.push(g);
  return g;
}
function giantIslands() {
  const all = giantIslandsAll(), tg = giantTargets();
  if (!tg.length) return all;
  // metade das vezes nasce numa ilha perto de alguém; senão em qualquer lugar do mapa
  const lim = Math.random() < 0.6 ? 280 : 420;
  const near = all.filter(I => tg.some(t => { const d = Math.hypot(t.x - I.c.x, t.z - I.c.z); return d < lim && d > I.R + 20; }));
  return near.length >= 2 ? near : all;
}
function giantIslandsAll() { return ISL.filter((I, k) => k > 0 && I.R >= 17 && I.ring !== 'S' && FALL.find(f => f.ref === I).state === 0 && (!fallOn || WARN[phaseOf(FALL.find(f => f.ref === I))] - matchEl() > 15)); }
function spawnGiant(g) {
  const list = giantIslands(); if (!list.length) { g.alive = false; g.holder.visible = g.weakM.visible = g.eyes.visible = g.warnM.visible = false; return; }
  const I = list[(g.i * 7 + Math.floor(Math.random() * list.length)) % list.length];
  const a = Math.random() * 6.28, d = Math.random() * I.R * 0.4;
  g.isl = I; g.p.set(I.c.x + Math.cos(a) * d, 0, I.c.z + Math.sin(a) * d); g.p.y = islandTop(I, g.p.x, g.p.z) ?? I.c.y;
  g.alive = true; g.state = 'idle'; g.t = 0; g.stunT = 0; g.yaw = Math.random() * 6.28; g.holder.visible = g.weakM.visible = g.eyes.visible = true;
  g.holder.position.copy(g.p);
  playOn(g.an, 'Idle_Loop', 0, 0.5);
}
const SIM = () => MODE !== 'online' || NET.me === NET.host;
function giantTargets() { const out = []; if (player.alive) out.push(player.p); if (MODE === 'online') for (const r of REM.values()) if (r.alive) out.push(r.p); return out; }
function updateGiant(g, dt) {
  if (!g.holder.visible) return;
  const sim = SIM();
  if (sim) {
    if (!g.alive) {
      g.deadT += dt;
      if (g.deadT > 2.5) g.p.y -= dt * g.deadT * 2;
      if (g.deadT > 9) spawnGiant(g);
    } else {
      g.t += dt;
      if (!g.isl) { let bd = 1e9; for (const J of ISL) { const d = Math.hypot(J.c.x - g.p.x, J.c.z - g.p.z); if (d < bd) { bd = d; g.isl = J; } } }
      const I = g.isl, y = islandTop(I, g.p.x, g.p.z);
      if (I.c.y < -120 || y == null) { g.alive = false; g.deadT = 3; }
      else {
        g.p.y = y;
        // escolhe alvo: jogador perto, senão passeia
        const Tg = g.T, af = Tg.anim / 0.62, fase = fallOn ? 1 + 0.12 * Math.max(0, lastPhaseMsg + 1) : 1;
        let best = null, bd = Tg.alcance;
        for (const t of giantTargets()) { const d = Math.hypot(t.x - g.p.x, t.z - g.p.z); if (d < bd && t.y < g.p.y + g.S * 3) { bd = d; best = t; } }
        if (g.state === 'stun') {
          g.stunT -= dt; if (g.stunT <= 0) { g.state = 'idle'; g.t = 0; }
        } else if (g.state === 'atk') {
          g.atkT += dt * af;
          if (g.atkT > 2.3) { g.state = 'walk'; g.t = 0; }
        } else {
          if (best) { g.tgt.set(best.x, 0, best.z); if (bd < g.S * 1.35 && Math.abs(best.y - (g.p.y + g.S)) < g.S * 1.2) { g.state = 'atk'; g.atkT = 0; g.hitDone = false; } else g.state = 'walk'; }
          else if (g.t > 6 || g.state === 'idle' && g.t > 3) { const a = Math.random() * 6.28, d = Math.random() * I.R * 0.6; g.tgt.set(I.c.x + Math.cos(a) * d, 0, I.c.z + Math.sin(a) * d); g.state = 'walk'; g.t = 0; }
          if (g.state === 'walk') {
            // não sai da ilha
            const dx = g.tgt.x - I.c.x, dz = g.tgt.z - I.c.z, dl = Math.hypot(dx, dz), lim = I.R * 0.7; if (dl > lim) { g.tgt.x = I.c.x + dx / dl * lim; g.tgt.z = I.c.z + dz / dl * lim; }
            const tx = g.tgt.x - g.p.x, tz = g.tgt.z - g.p.z, td = Math.hypot(tx, tz);
            if (td < 2) { g.state = 'idle'; g.t = 0; }
            else {
              const want = Math.atan2(tx, tz); let d = want - g.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
              g.yaw += clamp(d, -dt * (0.9 + (Tg.chase > 0.8 ? 0.8 : 0)), dt * (0.9 + (Tg.chase > 0.8 ? 0.8 : 0)));
              const sp = (best ? Tg.chase : Tg.walk) * g.S * fase;
              if (Math.abs(d) < 1.2) { g.p.x += Math.sin(g.yaw) * sp * dt; g.p.z += Math.cos(g.yaw) * sp * dt; }
              g.spd = sp;
            }
          }
          if (g.state === 'atk' && best) g.yaw = Math.atan2(best.x - g.p.x, best.z - g.p.z);
        }
      }
    }
  } else if (g.net) {
    // posição vinda do dono da sala
    const n = g.net; g.p.x += (n[0] - g.p.x) * Math.min(1, dt * 6); g.p.y += (n[1] - g.p.y) * Math.min(1, dt * 6); g.p.z += (n[2] - g.p.z) * Math.min(1, dt * 6);
    let d = n[3] - g.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; g.yaw += d * Math.min(1, dt * 6);
    const st = ['idle', 'walk', 'atk', 'dead', 'stun'][n[4]] || 'idle';
    if (st === 'atk' && g.state !== 'atk') { g.atkT = 0; g.hitDone = false; }
    if (st === 'atk') g.atkT += dt * g.T.anim / 0.62;
    g.state = st; g.alive = n[5] === 1; g.spd = (st === 'walk' ? g.T.chase : 0.3) * g.S;
  }
  // animação
  if (!g.alive) playOn(g.an, 'Death01', 0.3, 0.6);
  else if (g.state === 'stun') playOn(g.an, 'Hit_Chest', 0.2, 0.35);
  else if (g.state === 'atk') playOn(g.an, 'Sword_Attack', 0.25, g.T.anim);
  else if (g.state === 'walk') playOn(g.an, 'Walk_Loop', 0.4, clamp((g.spd || 2.5) / (1.3 * g.S) * 1.6, 0.2, 0.9));
  else playOn(g.an, 'Idle_Loop', 0.4, 0.5);
  g.an.mixer.update(dt);
  g.holder.position.copy(g.p); g.holder.rotation.set(0, g.yaw, 0);
  g.holder.updateMatrixWorld(true);
  // cristal da nuca e olhos
  const neck = g.bones.neck_01 || g.bones.Head, head = g.bones.Head;
  neck.getWorldPosition(g.weak);
  const bx = -Math.sin(g.yaw), bz = -Math.cos(g.yaw);
  g.weak.x += bx * g.S * 0.13; g.weak.z += bz * g.S * 0.13; g.weak.y += g.S * 0.02;
  g.weakM.position.copy(g.weak); g.weakM.rotation.y += dt * 2; g.weakM.scale.setScalar(1 + 0.15 * Math.sin(performance.now() / 150));
  g.weakM.visible = g.alive;
  if (g.state === 'stun') g.weakM.scale.setScalar(1.7 + 0.3 * Math.sin(performance.now() / 90));
  const prep = g.alive && g.state === 'atk' && g.atkT < 1.5;
  g.eyeM.color.setHex(prep ? 0xff2a1a : g.state === 'stun' ? 0x9ad8ff : 0xffe27a);
  g.warnM.visible = prep;
  if (prep) {
    const r = g.S * 1.05 * g.T.area, fx = Math.sin(g.yaw), fz = Math.cos(g.yaw);
    const gy = (g.isl && islandTop(g.isl, g.p.x + fx * g.S * 0.9, g.p.z + fz * g.S * 0.9)) ?? g.p.y;
    g.warnM.position.set(g.p.x + fx * g.S * 0.9, gy + 0.25, g.p.z + fz * g.S * 0.9); g.warnM.scale.setScalar(r * (0.4 + 0.6 * Math.min(1, g.atkT / 0.95)));
    g.warnM.material.opacity = g.atkT < 0.95 ? 0.3 + 0.15 * Math.sin(g.atkT * 30) : 0.55;
  }
  if (head) { head.getWorldPosition(g.eyes.position); g.eyes.position.x -= bx * g.S * 0.11; g.eyes.position.z -= bz * g.S * 0.11; g.eyes.position.y += g.S * 0.03; g.eyes.rotation.y = g.yaw; g.eyes.scale.setScalar(g.S / 8); g.eyes.visible = g.alive; }
  // golpe do gigante contra o meu boneco
  if (g.alive && g.state === 'atk' && !g.hitDone && g.atkT > 0.95 && g.atkT < 1.5 && player.alive) {
    // área do golpe: na frente do gigante, até a altura do peito dele
    const hand = g.bones.hand_r; hand.getWorldPosition(_tmp);
    _c.set(player.p.x, player.p.y + 1, player.p.z);
    const rx = _c.x - g.p.x, rz = _c.z - g.p.z, fw = rx * Math.sin(g.yaw) + rz * Math.cos(g.yaw), lat = rx * Math.cos(g.yaw) - rz * Math.sin(g.yaw), up = _c.y - g.p.y;
    const A = g.T.area, inArc = fw > 0 && fw < g.S * 1.7 * A && Math.abs(lat) < g.S * A && up < g.S * 1.25;
    if (inArc || _tmp.distanceTo(_c) < g.S * 0.55) {
      g.hitDone = true;
      if (player.spinT > 0 || player.parryT > 0) {
        // defendeu com o giro: sem dano e o gigante fica tonto, com a nuca exposta
        hitstop = 0.18; shake = Math.max(shake, 0.4); sfx('parry'); burst(_tmp, 0.55, 24);
        if (SIM()) { g.state = 'stun'; g.stunT = 3; }
        flashMsg('DEFENDEU! O gigante ficou tonto', false, 1.6); chainAdd(50, 'DEFESA');
        const dir = new THREE.Vector3(-Math.sin(g.yaw), 0.6, -Math.cos(g.yaw)).normalize(); player.v.addScaledVector(dir, 8);
      } else { const dir = new THREE.Vector3(Math.sin(g.yaw), 0.35, Math.cos(g.yaw)).normalize(); hurt(g.T.dano, dir, 'giant'); flashMsg(g.T.nome === 'GIGANTE' ? 'O gigante te acertou!' : `O ${g.T.nome.toLowerCase()} te acertou!`, true, 1.2); }
    }
  }
}
function updateGiantSpheres() {
  GSPH.length = 0;
  for (const g of GIANTS) {
    if (!g.alive || !g.holder.visible) continue;
    for (const [b, k] of [['spine_03', 0.24], ['pelvis', 0.22], ['Head', 0.13]]) { const bone = g.bones[b]; if (!bone) continue; const c = bone.getWorldPosition(new THREE.Vector3()); GSPH.push({ c, r: g.S * k }); }
  }
}
let score = 0, giantKills = 0;
function killGiant(g, mine) {
  if (!g.alive) return;
  if (MODE === 'online' && !SIM()) { netSend({ t: 'gk', i: g.i }); g.alive = false; }
  else { g.alive = false; g.deadT = 0; g.state = 'dead'; if (MODE === 'online') netSend({ t: 'gk', i: g.i }); }
  g.warnM.visible = false;
  if (mine) {
    giantKills++; tutFlag('giant');
    const pts = chainAdd(g.T.pts, g.T.nome);
    player.gas = 100; hitstop = 0.14; shake = Math.max(shake, 0.5);
    flashMsg(`${g.T.nome} DERRUBADO! +${pts}`, false, 1.6);
    sfx('kill');
  }
  burst(g.weak, 0.07, 40);
}

// ---------------------------------------------------------------- balões, anéis e efeitos
let popped = 0, t0 = 0, tEnd = 0, combo = 0, comboT = 0;
const shards = [];
// combo: cada ação seguida (balão, anel, gigante, defesa, parede) aumenta o multiplicador.
// Ficar parado no chão por mais de 1 segundo encerra o combo.
let chainN = 0, chainT = 0, chainGround = 0, chainPts = 0, bestChain = 0;
function chainAdd(pts, label) {
  chainN++; chainT = 5; chainGround = 0;
  const mult = Math.min(1 + (chainN - 1) * 0.5, 5);
  const got = Math.round(pts * mult); score += got; chainPts += got;
  bestChain = Math.max(bestChain, chainN);
  const c = $('combo'); c.innerHTML = chainN > 1 ? `${esc(label)} <span>x${mult.toFixed(1).replace('.0', '')}</span><small>COMBO ${chainN} · +${chainPts}</small>` : `${esc(label)} <small>+${got}</small>`; c.style.opacity = 1;
  c.classList.remove('pulse'); void c.offsetWidth; c.classList.add('pulse');
  return got;
}
function updateChain(dt) {
  if (chainT <= 0) return;
  chainT -= dt;
  if (player.grounded && !player.sliding) chainGround += dt; else chainGround = 0;
  if (chainT <= 0 || chainGround > 1 || !player.alive) {
    if (chainN >= 3) flashMsg(`COMBO DE ${chainN}! +${chainPts}`, false, 1.4);
    chainN = 0; chainT = 0; chainPts = 0; $('combo').style.opacity = 0;
  }
}
function popBalloon(b, i) {
  if (!b.alive) return;
  b.alive = false; popped++;
  const [m, o] = scene.userData.bal; const m4 = new THREE.Matrix4().makeScale(0, 0, 0); m.setMatrixAt(i, m4); o.setMatrixAt(i, m4); m.instanceMatrix.needsUpdate = o.instanceMatrix.needsUpdate = true;
  player.gas = Math.min(100, player.gas + 20);
  hitstop = 0.07; shake = Math.max(shake, 0.2);
  player.slashT = Math.max(player.slashT, 0.45); player.slashN = (player.slashN + 1) % 3;
  burst(b.c, b.hue); sfx('pop');
  chainAdd(10, 'CORTE'); tutFlag('balloon');
  if (MODE === 'treino' && popped >= BALLOONS.length) finishTreino();
}
const shardMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.35), new THREE.MeshBasicMaterial({ color: 0xffffff }), 220);
shardMesh.frustumCulled = false; scene.add(shardMesh);
const puffMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.12, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false }), 120);
puffMesh.frustumCulled = false; scene.add(puffMesh);
const puffs = [];
function burst(c, hue, n = 26) { const col = new THREE.Color().setHSL(hue, 0.9, 0.6); for (let i = 0; i < n; i++) shards.push({ p: c.clone(), v: new THREE.Vector3(rnd(-1, 1), rnd(-0.6, 1.2), rnd(-1, 1)).normalize().multiplyScalar(rnd(6, 18)), t: rnd(0.5, 0.9), col, r: rnd(0, 6) }); while (shards.length > 220) shards.shift(); }
function hitSparks(p) { burst(_tmp3.set(p.x, p.y + 1, p.z).clone(), 0.12, 14); }
function dust(I) { const a = Math.random() * 6.28, r = I.R * Math.random(); for (let k = 0; k < 3; k++) puffs.push({ p: new THREE.Vector3(I.c.x + Math.cos(a) * r, I.c.y - 4 - Math.random() * 6, I.c.z + Math.sin(a) * r), v: new THREE.Vector3(rnd(-1, 1), -6, rnd(-1, 1)), t: 1.2, big: 14 }); }
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = V(), _e = new THREE.Euler();
function updateFx(dt) {
  shards.forEach((s) => { s.t -= dt; s.v.y -= 20 * dt; s.p.addScaledVector(s.v, dt); s.r += dt * 9; });
  for (let i = shards.length - 1; i >= 0; i--) if (shards[i].t <= 0) shards.splice(i, 1);
  for (let i = 0; i < 220; i++) { const s = shards[i]; if (s) { _q.setFromEuler(_e.set(s.r, s.r * 1.3, 0)); _s.setScalar(Math.min(1, s.t * 2)); _m4.compose(s.p, _q, _s); shardMesh.setColorAt(i, s.col); } else _m4.makeScale(0, 0, 0); shardMesh.setMatrixAt(i, _m4); }
  shardMesh.instanceMatrix.needsUpdate = true; if (shardMesh.instanceColor) shardMesh.instanceColor.needsUpdate = true;
  const P = player;
  if ((P.gasFx || P.sliding) && P.bones.pelvis && P.alive) {
    const fromFeet = P.sliding && !P.gasFx;
    for (let k = 0; k < 2; k++) { if (fromFeet) _tmp.copy(P.p); else P.bones.pelvis.getWorldPosition(_tmp); puffs.push({ p: _tmp.clone().addScaledVector(P.v, -0.03).add(new THREE.Vector3(rnd(-0.2, 0.2), rnd(-0.3, 0), rnd(-0.2, 0.2))), v: P.v.clone().multiplyScalar(fromFeet ? 0.2 : 0.6).add(new THREE.Vector3(rnd(-1.5, 1.5), rnd(-1.5, 0.5) + (fromFeet ? 2 : 0), rnd(-1.5, 1.5))), t: 0.5 }); }
  }
  while (puffs.length > 120) puffs.shift();
  for (let i = puffs.length - 1; i >= 0; i--) { const u = puffs[i]; u.t -= dt; if (u.t <= 0) { puffs.splice(i, 1); continue; } u.p.addScaledVector(u.v, dt); }
  for (let i = 0; i < 120; i++) { const u = puffs[i]; if (u) { _s.setScalar((u.big || 1) * (1 + (0.5 - Math.min(u.t, 0.5)) * 6)); _m4.compose(u.p, _q.identity(), _s); } else _m4.makeScale(0, 0, 0); puffMesh.setMatrixAt(i, _m4); }
  puffMesh.instanceMatrix.needsUpdate = true;
}
function updateWorld(dt, now) {
  const [m, o] = scene.userData.bal;
  _c.set(player.p.x, player.p.y + 1, player.p.z);
  const sp = player.v.length();
  BALLOONS.forEach((b, i) => {
    if (!b.alive) return;
    b.c.y = b.base + Math.sin(now * 1.3 + b.ph) * 0.8;
    _q.setFromEuler(_e.set(Math.sin(now + b.ph) * 0.1, 0, Math.cos(now * 0.8 + b.ph) * 0.1)); _s.setScalar(1); _m4.compose(b.c, _q, _s); m.setMatrixAt(i, _m4); o.setMatrixAt(i, _m4);
    if (player.alive && b.c.distanceTo(_c) < 3.2 + Math.min(sp * 0.03, 1.5)) popBalloon(b, i);
  });
  m.instanceMatrix.needsUpdate = o.instanceMatrix.needsUpdate = true;
  for (const r of RINGS) {
    if (!r.mesh.visible) continue;
    r.mesh.rotateZ(dt * 0.8); r.cool -= dt;
    if (player.alive && r.cool <= 0 && r.c.distanceTo(_c) < 7.2) {
      const side = _tmp.subVectors(_c, r.c).dot(r.n);
      if (Math.abs(side) < 3) { const dir = player.v.dot(r.n) >= 0 ? 1 : -1; player.v.addScaledVector(r.n, dir * 26); player.v.y += 3; player.gas = Math.min(100, player.gas + 25); r.cool = 1.5; shake = Math.max(shake, 0.18); sfx('ring'); chainAdd(20, 'IMPULSO'); }
    }
  }
  // cortar o cristal passando bem rápido também vale
  if (player.alive && sp > 22) for (const g of GIANTS) if (g.alive && g.weak.distanceTo(_c) < 3.4) killGiant(g, true);
  updateChain(dt);
}
let msgT = 0;
function flashMsg(t, red = false, dur = 1.2) { const m = $('msg'); m.textContent = t; m.classList.toggle('red', red); m.style.opacity = 1; msgT = dur; }

// ---------------------------------------------------------------- animação do meu boneco
function animate(dt) {
  const P = player; if (!P.model) return;
  const hs = Math.hypot(P.v.x, P.v.z), sp = P.v.length();
  const att = hooks.some(h => h.state === 'att');
  let wantYaw = P.yaw;
  if ((P.grounded && hs > 0.6) || (!P.grounded && hs > 2.5)) wantYaw = Math.atan2(P.v.x, P.v.z);
  let dy = wantYaw - P.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
  const turn = dy * (1 - Math.exp(-dt * (P.grounded ? 14 : 7)));
  P.yaw += turn;
  const wantLean = P.grounded || P.wallrun ? 0 : clamp(Math.atan2(-P.v.y, Math.max(hs, 1)) * 0.6 + (sp > 20 ? 0.35 : 0), -0.6, 1.0);
  P.lean += (wantLean - P.lean) * (1 - Math.exp(-dt * 6));
  let wantBank = P.grounded ? 0 : clamp(-turn / Math.max(dt, 1e-3) * 0.12, -0.7, 0.7);
  if (P.wallrun && P.wallN) { const side = Math.sign(P.wallN.x * Math.cos(P.yaw) - P.wallN.z * Math.sin(P.yaw)); wantBank = -side * 0.75; }
  P.bank += (wantBank - P.bank) * (1 - Math.exp(-dt * 8));
  P.model.position.copy(P.p);
  const spin = P.spinT > 0 ? (1 - P.spinT / 0.38) * Math.PI * 2 : 0;
  P.model.rotation.set(0, 0, 0); P.model.rotateY(P.yaw + spin); P.model.rotateZ(-P.bank); P.model.rotateX(P.lean);
  if (P.slashT > 0) { P.slashT -= dt; play(['Sword_Regular_A', 'Sword_Regular_B', 'Sword_Regular_C'][P.slashN], 0.08, 1.6); }
  else if (P.sliding) play('Slide_Loop', 0.12);
  else if (P.wallrun) play('Sprint_Loop', 0.15, 1.5);
  else if (P.landT > 0) { P.landT -= dt; play(P.landRoll ? 'Roll' : 'Jump_Land', 0.1, P.landRoll ? 1.25 : 1.4); }
  else if (P.grounded) { if (hs < 0.7) play('Idle_Loop'); else if (hs < 11) play('Jog_Fwd_Loop', 0.2, clamp(hs / 7, 0.7, 1.5)); else play('Sprint_Loop', 0.2, clamp(hs / 13, 0.8, 1.9)); }
  else if (att || P.gasFx || sp > 18) play('NinjaJump_Idle_Loop', 0.25);
  else play('Jump_Loop', 0.25);
  P.an.mixer.update(dt);
}

// ---------------------------------------------------------------- câmera
const camTarget = V(), _cp = V();
let camInit = false, specId = null;
function updateCamera(dt) {
  let tp = player.p, sp = player.v.length(), sliding = player.sliding;
  if (!player.alive && MODE === 'online') {
    const alive = [...REM.values()].filter(r => r.alive);
    if (!alive.find(r => r.id === specId)) specId = alive[0] ? alive[0].id : null;
    const r = specId && REM.get(specId);
    if (r) { tp = r.dp; sp = 10; $('spec').textContent = `Assistindo ${r.name}`; $('spec').classList.remove('hide'); }
  } else $('spec').classList.add('hide');
  _tmp.set(tp.x, tp.y + (sliding ? 1.0 : 1.55), tp.z);
  if (!camInit) { camTarget.copy(_tmp); camInit = true; }
  camTarget.lerp(_tmp, 1 - Math.exp(-dt * 22));
  const wantD = 5.2 + clamp(sp * 0.045, 0, 3.6);
  camDist += (wantD - camDist) * (1 - Math.exp(-dt * 3));
  const cp = Math.cos(camPitch);
  _fwd.set(-Math.sin(camYaw) * cp, Math.sin(camPitch), -Math.cos(camYaw) * cp);
  _cp.copy(camTarget).addScaledVector(_fwd, -camDist);
  _right.set(Math.cos(camYaw), 0, -Math.sin(camYaw)); _cp.addScaledVector(_right, 0.55);
  for (const I of ISL) { const y = islandTop(I, _cp.x, _cp.z); if (y != null && _cp.y < y + 0.6 && _cp.y > y - 8) _cp.y = y + 0.6; }
  camera.position.copy(_cp);
  if (shake > 0) { shake = Math.max(0, shake - dt); const k = shake * 0.6; camera.position.x += (Math.random() - 0.5) * k; camera.position.y += (Math.random() - 0.5) * k; }
  camera.lookAt(_tmp.copy(camTarget).addScaledVector(_right, 0.55).addScaledVector(_fwd, 4));
  const fov = 70 + clamp((sp - 12) * 0.45, 0, 24);
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * 4)); camera.updateProjectionMatrix(); }
  sun.position.copy(tp).addScaledVector(SUN_DIR, 120); sun.target.position.copy(tp);
  scene.userData.sky.position.copy(camera.position);
}
const SL = 70;
const slGeo = new THREE.BufferGeometry(); slGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(SL * 6), 3));
const slMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
const speedLines = new THREE.LineSegments(slGeo, slMat); speedLines.frustumCulled = false; camera.add(speedLines); scene.add(camera);
const slData = Array.from({ length: SL }, () => ({ a: Math.random() * 6.28, r: rnd(2.5, 6), z: rnd(-40, -2), len: rnd(2, 6) }));
function updateSpeedLines(dt) {
  const sp = player.alive ? player.v.length() : 0; const k = clamp((sp - 24) / 40, 0, 0.55);
  slMat.opacity += (k - slMat.opacity) * (1 - Math.exp(-dt * 6)); speedLines.visible = slMat.opacity > 0.02;
  if (!speedLines.visible) return;
  const arr = slGeo.attributes.position.array;
  slData.forEach((s, i) => { s.z += sp * dt * 1.4; if (s.z > 1) { s.z = rnd(-45, -20); s.a = Math.random() * 6.28; s.r = rnd(2.5, 6); } const x = Math.cos(s.a) * s.r, y = Math.sin(s.a) * s.r * 0.65; arr.set([x, y, s.z, x, y, s.z - s.len * (0.5 + sp / 60)], i * 6); });
  slGeo.attributes.position.needsUpdate = true;
}

// ---------------------------------------------------------------- som
let AC = null, windG = null, gasG = null, slideG = null;
function audioInit() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return AC; }
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
  const len = AC.sampleRate * 2, buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  AC.noise = buf;
  const loop = (freq, q) => { const s = AC.createBufferSource(); s.buffer = buf; s.loop = true; const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; const g = AC.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(AC.destination); s.start(); return g; };
  windG = loop(500, 0.6); gasG = loop(2400, 0.9); slideG = loop(250, 1.2);
  return AC;
}
function sfx(k) {
  if (!AC) return; const t = AC.currentTime;
  const tone = (f0, f1, dur, vol, type = 'sine') => { const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur); };
  const noise = (freq, dur, vol) => { const s = AC.createBufferSource(); s.buffer = AC.noise; const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; const g = AC.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f).connect(g).connect(AC.destination); s.start(t, Math.random()); s.stop(t + dur); };
  if (k === 'shoot') { noise(3000, 0.18, 0.35); tone(900, 300, 0.12, 0.08, 'square'); }
  if (k === 'clank') { tone(420, 120, 0.12, 0.25, 'triangle'); noise(1400, 0.08, 0.3); }
  if (k === 'pop') { tone(700, 90, 0.25, 0.35); noise(5000, 0.15, 0.25); tone(1800, 2600, 0.12, 0.08, 'sawtooth'); }
  if (k === 'jump') noise(900, 0.12, 0.15);
  if (k === 'slide') noise(300, 0.3, 0.25);
  if (k === 'land') { tone(160, 60, 0.18, 0.3); noise(400, 0.15, 0.2); }
  if (k === 'ring') { tone(500, 1500, 0.35, 0.2, 'triangle'); tone(750, 2200, 0.35, 0.12); }
  if (k === 'spin') { noise(2200, 0.3, 0.3); tone(300, 1200, 0.25, 0.06, 'sawtooth'); }
  if (k === 'hit') { tone(220, 70, 0.2, 0.4, 'square'); noise(2000, 0.12, 0.3); }
  if (k === 'hurt') { tone(160, 50, 0.35, 0.45, 'square'); noise(600, 0.3, 0.35); }
  if (k === 'kill') { tone(90, 30, 0.9, 0.6); noise(300, 0.7, 0.4); tone(900, 1800, 0.5, 0.12, 'triangle'); }
  if (k === 'parry') { tone(1200, 2400, 0.3, 0.25, 'triangle'); tone(600, 300, 0.25, 0.3, 'square'); noise(4000, 0.2, 0.3); }
  if (k === 'down') { tone(400, 60, 1.0, 0.3, 'triangle'); }
  if (k === 'rumble') { tone(55, 35, 2.2, 0.5); noise(150, 2.2, 0.5); }
}
function updateAudio() {
  if (!AC || !windG) return; const sp = player.alive ? player.v.length() : 0;
  windG.gain.setTargetAtTime(clamp((sp - 6) / 70, 0, 0.5), AC.currentTime, 0.1);
  gasG.gain.setTargetAtTime(player.gasFx ? 0.22 : 0, AC.currentTime, 0.04);
  slideG.gain.setTargetAtTime(player.sliding ? 0.3 : 0, AC.currentTime, 0.05);
}

// ---------------------------------------------------------------- tutorial
const TUT = [
  ['Segure W para correr. Correndo reto, você pega embalo e fica cada vez mais rápido.', 'Empurre o joystick para a frente. Correndo reto, você pega embalo.', () => player.runB > 0.6],
  ['Correndo rápido, segure Ctrl (ou C) para deslizar. Em descida, ganha velocidade.', 'Correndo rápido, segure DESLIZA.', () => stats.slideT > 0.8],
  ['Mire num tronco ou pilar e segure o botão esquerdo do mouse: o gancho prende e te puxa. Solte para sair voando.', 'Mire num tronco ou pilar e segure GANCHO: ele prende e te puxa. Solte para sair voando.', () => T.hook],
  ['Pendurado no gancho, segure Shift (ou o botão direito) para ser puxado bem mais rápido.', 'Pendurado no gancho, segure PULO/JATO para ser puxado mais rápido.', () => T.hookgas],
  ['No ar, segure Espaço para soltar o gás e voar.', 'No ar, segure PULO/JATO: o jato de gás te faz voar.', () => stats.gasT > 1],
  ['Voando rápido, encoste de lado num pilar ou tronco para correr na parede. Espaço pula dela.', 'Voando rápido, encoste de lado num pilar para correr na parede.', () => stats.wallT > 0.5],
  ['Aperte F para dar o giro com corte.', 'Toque em CORTE para dar o giro.', () => stats.spins > 0],
  ['Corte um balão passando por ele.', 'Corte um balão passando por ele.', () => T.balloon],
  ['Olhe para um gigante: quando o círculo laranja travar na nuca, segure o gancho. Ele te leva até lá e corta sozinho.', 'Olhe para um gigante: quando o círculo laranja travar, segure GANCHO. Ele te leva e corta sozinho.', () => T.giant],
];
const T = {}; let tutOn = false, tutI = 0, tutDoneT = 0;
function tutFlag(k) { T[k] = true; }
function startTutorial() { tutOn = true; tutI = 0; for (const k in T) delete T[k]; stats.slideT = stats.gasT = stats.wallT = stats.spins = 0; $('tut').classList.remove('hide', 'done'); showTut(); }
function showTut() { const s = TUT[tutI]; $('tutN').textContent = `TUTORIAL ${tutI + 1}/${TUT.length}`; $('tutX').textContent = TOUCH ? s[1] : s[0]; $('tutP').style.width = (tutI / TUT.length * 100) + '%'; }
function updateTut(dt) {
  if (!tutOn) { if (tutDoneT > 0) { tutDoneT -= dt; if (tutDoneT <= 0) $('tut').classList.add('hide'); } return; }
  if (TUT[tutI][2]()) {
    tutI++; sfx('ring');
    if (tutI >= TUT.length) { tutOn = false; localStorage.setItem('cp_tut', '1'); $('tutN').textContent = 'TUTORIAL COMPLETO'; $('tutX').textContent = 'Você aprendeu tudo! Agora é só treinar ou jogar com a turma.'; $('tutP').style.width = '100%'; $('tut').classList.add('done'); tutDoneT = 6; }
    else showTut();
  }
}

// ---------------------------------------------------------------- online e microfone
const NET = { ws: null, me: null, host: null, code: null, room: null, phase: 'lobby' };
const REM = new Map();
let MODE = 'treino', matchT0 = 0;
const matchEl = () => (performance.now() - matchT0) / 1000;
function netSend(o) { if (NET.ws && NET.ws.readyState === 1) NET.ws.send(JSON.stringify(o)); }
// ---- conexão que volta sozinha: o celular corta a internet da página quando você vai em outro app
// (ex.: mandar o convite no WhatsApp). O servidor guarda o lugar por 2 minutos e o jogo reconecta ao voltar.
const RC = { on: false, t: 0, tries: 0, timer: null };
const inRoom = () => !!NET.key && (MODE === 'online' || !$('lobby').classList.contains('hide') || !$('end').classList.contains('hide') || RC.on);
function saveSess() { try { sessionStorage.setItem('cp_sess', JSON.stringify({ code: NET.code, id: NET.me, key: NET.key, t: Date.now() })); } catch {} }
function clearSess() { try { sessionStorage.removeItem('cp_sess'); } catch {} NET.key = null; }
function connect(hello) {
  if (NET.ws) { const w = NET.ws; NET.ws = null; try { w.close(); } catch {} }
  const sock = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + BASE + '/ws');
  NET.ws = sock;
  sock.onopen = () => sock.send(JSON.stringify(hello));
  sock.onmessage = (ev) => { if (NET.ws !== sock) return; let m; try { m = JSON.parse(ev.data); } catch { return; } onNet(m); };
  sock.onclose = () => { if (NET.ws !== sock) return; NET.ws = null; if (inRoom()) startReconnect(); };
}
function showRc(on, txt) { const e = $('rc'); e.classList.toggle('hide', !on); if (txt) $('rcT').textContent = txt; }
function startReconnect() {
  if (!RC.on) { RC.on = true; RC.t = Date.now(); RC.tries = 0; }
  showRc(true, 'Conexão caiu. Voltando para a sala...');
  tryReconnect();
}
function tryReconnect() {
  clearTimeout(RC.timer);
  if (!RC.on || (NET.ws && NET.ws.readyState <= 1)) return;
  if (Date.now() - RC.t > 115000) { RC.on = false; showRc(false); clearSess(); alert('Não deu para voltar para a sala.'); leaveToMenu(); return; }
  if (document.visibilityState === 'hidden') { RC.timer = setTimeout(tryReconnect, 1500); return; }
  RC.tries++;
  connect({ t: 'hello', resume: NET.code, id: NET.me, key: NET.key });
  RC.timer = setTimeout(tryReconnect, Math.min(1000 + RC.tries * 700, 5000));
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  // voltou para o jogo: se a conexão caiu enquanto estava fora, reconecta já
  if (inRoom() && (!NET.ws || NET.ws.readyState > 1)) startReconnect();
});
addEventListener('online', () => { if (RC.on) tryReconnect(); });
function onNet(m) {
  switch (m.t) {
    case 'err':
      if (m.code === 'gone') { RC.on = false; showRc(false); clearSess(); if (NET.ws) { const w = NET.ws; NET.ws = null; try { w.close(); } catch {} } alert('A sala não existe mais (todos saíram).'); leaveToMenu(); break; }
      $('oErr').textContent = m.msg; break;
    case 'joined':
      NET.me = m.me; NET.code = m.code; NET.key = m.key; saveSess(); history.replaceState(null, '', location.pathname + '?sala=' + m.code);
      if (m.resumed) {
        RC.on = false; clearTimeout(RC.timer); showRc(false); flashMsg('Voltou para a sala!', false, 1.5);
        if (VC.on) netSend({ t: 'voice', on: true });
        if (m.phase === 'play') { if (!(running && MODE === 'online')) beginOnline(!m.alive, m.el); }
        else if (running && MODE === 'online') { stopRun(); showScreen('lobby'); }
        else if ($('end').classList.contains('hide')) showScreen('lobby');
        break;
      }
      if (m.phase === 'play') { beginOnline(true, m.el); } else showScreen('lobby');
      break;
    case 'room': {
      NET.room = m; NET.host = m.host; NET.phase = m.phase;
      $('code').textContent = m.code;
      $('plist').innerHTML = m.players.map(p => `<span data-pid="${p.id}"><i style="background:${p.color}"></i>${esc(p.name)}${p.id === m.host ? ' (dono)' : ''}${p.id === NET.me ? ' (você)' : ''}${p.off ? ' <em>(voltando...)</em>' : ''}${p.voice ? MIC_ON : ''}</span>`).join('');
      const iHost = m.host === NET.me;
      $('lStart').classList.toggle('hide', !iHost); $('lWait').textContent = iHost ? (m.players.length < 2 ? 'Chame a turma pelo convite, ou comece sozinho para testar.' : '') : 'Esperando o dono da sala começar...';
      for (const p of m.players) if (p.id !== NET.me) { const r = REM.get(p.id) || addRemote(p); r.name = p.name; if (NET.phase !== 'play') r.alive = true; else if (!p.alive) setRemoteDead(r); }
      for (const id of [...REM.keys()]) if (!m.players.find(p => p.id === id)) removeRemote(id);
      voiceSync();
      break;
    }
    case 'start': beginOnline(false, 0, m.order); break;
    case 'st': { const r = REM.get(m.id); if (!r) break; r.p.fromArray(m.p); r.v.fromArray(m.v); r.yaw = m.y; r.anim = m.a; r.h = m.h; r.lean = m.l; r.bank = m.b; r.hp = m.hp; r.recv = performance.now(); r.spinT = m.sp; if (!r.seen) { r.dp.copy(r.p); r.seen = true; } break; }
    case 'hurt': { const dir = new THREE.Vector3().fromArray(m.dir); hurt(m.dmg, dir, 'hp', m.from); break; }
    case 'fx': if (m.k === 'hit') { hitSparks(new THREE.Vector3().fromArray(m.p)); sfx('hit'); } break;
    case 'feed': feed(m.how === 'fall' ? (m.by ? `${m.by} jogou ${m.who} no vazio` : `${m.who} caiu no vazio`) : m.how === 'giant' ? `Um gigante derrubou ${m.who}` : `${m.by || 'Alguém'} derrubou ${m.who}`); break;
    case 'gs': if (!SIM()) m.g.forEach((n, i) => { const g = GIANTS[i]; if (!g) return; if (!g.holder.visible) { g.holder.visible = true; g.p.set(n[0], n[1], n[2]); } g.net = n; }); break;
    case 'gk': { const g = GIANTS[m.i]; if (g) { if (SIM() && g.alive) { g.alive = false; g.deadT = 0; g.state = 'dead'; } else g.alive = false; } if (m.by !== NET.me) feed(`${m.name} derrubou um gigante`); break; }
    case 'end': onlineEnd(m); break;
    case 'lobby': if (!$('end').classList.contains('hide') || MODE === 'online') { stopRun(); showScreen('lobby'); } break;
    case 'bye': removeRemote(m.id); break;
    case 'rtc': onRtc(m.from, m.d); break;
  }
}
function feed(t) { const d = document.createElement('div'); d.textContent = t; $('feed').prepend(d); setTimeout(() => d.remove(), 6200); while ($('feed').children.length > 5) $('feed').lastChild.remove(); }
function makeTag(name, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
  x.font = 'bold 34px system-ui, sans-serif'; x.textAlign = 'center'; x.lineWidth = 7; x.strokeStyle = '#0b1f3d'; x.strokeText(name, 128, 44); x.fillStyle = color; x.fillText(name, 128, 44);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true })); sp.scale.set(2.6, 0.65, 1); sp.renderOrder = 10; return sp;
}
function addRemote(p) {
  const c = cloneChar(p.color); scene.add(c.holder);
  const tag = makeTag(p.name, p.color); scene.add(tag);
  const ropes = [0, 1].map(() => { const r = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: 0x1a2340 })); r.visible = false; r.frustumCulled = false; scene.add(r); return r; });
  const r = { id: p.id, name: p.name, color: p.color, ...c, tag, ropes, p: V(), v: V(), dp: V(), yaw: 0, anim: 'Idle_Loop', h: [0, 0], lean: 0, bank: 0, hp: 100, alive: true, recv: 0, seen: false, spinT: 0 };
  c.holder.visible = false; tag.visible = false;
  REM.set(p.id, r); return r;
}
function setRemoteDead(r) { r.alive = false; r.holder.visible = false; r.tag.visible = false; r.ropes.forEach(x => x.visible = false); }
function removeRemote(id) { const r = REM.get(id); if (!r) return; scene.remove(r.holder, r.tag, ...r.ropes); REM.delete(id); closePeer(id); }
function updateRemotes(dt) {
  for (const r of REM.values()) {
    const show = MODE === 'online' && r.alive && r.seen;
    r.holder.visible = show; r.tag.visible = show;
    if (!show) { r.ropes.forEach(x => x.visible = false); continue; }
    const age = Math.min((performance.now() - r.recv) / 1000, 0.25);
    _tmp.copy(r.p).addScaledVector(r.v, age);
    r.dp.lerp(_tmp, 1 - Math.exp(-dt * 14));
    r.holder.position.copy(r.dp);
    r.holder.rotation.set(0, 0, 0); r.holder.rotateY(r.yaw + (r.spinT > 0 ? performance.now() / 60 : 0)); r.holder.rotateZ(-r.bank); r.holder.rotateX(r.lean);
    playOn(r.an, r.anim || 'Idle_Loop', 0.2);
    r.an.mixer.update(dt);
    r.tag.position.set(r.dp.x, r.dp.y + 2.4, r.dp.z);
    const pel = r.bones.pelvis; if (pel) pel.getWorldPosition(_tmp2); else _tmp2.copy(r.dp);
    r.ropes.forEach((rope, i) => { const h = r.h && r.h[i]; rope.visible = !!h; if (h) drawRope(rope, null, _tmp2, _tmp3.fromArray(h)); });
  }
}
let stT = 0, gsT = 0;
function netTick(dt) {
  if (MODE !== 'online') return;
  stT += dt; gsT += dt;
  if (stT > 1 / 15 && player.alive) {
    stT = 0; const P = player, r2 = (n) => Math.round(n * 100) / 100;
    netSend({ t: 'st', p: [r2(P.p.x), r2(P.p.y), r2(P.p.z)], v: [r2(P.v.x), r2(P.v.y), r2(P.v.z)], y: r2(P.yaw), a: player.an.cur, l: r2(P.lean), b: r2(P.bank), hp: Math.round(P.hp), sp: P.spinT > 0 ? 1 : 0, h: hooks.map(h => h.state === 'att' || h.state === 'fly' ? [r2(h.head.x), r2(h.head.y), r2(h.head.z)] : 0) });
  }
  if (SIM() && gsT > 0.12) { gsT = 0; netSend({ t: 'gs', g: GIANTS.map(g => [Math.round(g.p.x * 10) / 10, Math.round(g.p.y * 10) / 10, Math.round(g.p.z * 10) / 10, Math.round(g.yaw * 100) / 100, !g.alive ? 3 : g.state === 'stun' ? 4 : g.state === 'atk' ? 2 : g.state === 'walk' ? 1 : 0, g.alive ? 1 : 0]) }); }
}
// voz
const MIC_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3" fill="#2BD98A"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
const MIC_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3" fill="#ffffff33"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/><path d="M4 3l16 18" stroke="#ff5a4e" stroke-width="2.8"/></svg>';
const VC = { on: false, stream: null, track: null, muted: false, peers: new Map(), selfAn: null, talk: new Map() };
const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] };
function mkAnalyser(stream) { try { const a = audioInit(); const an = a.createAnalyser(); an.fftSize = 512; a.createMediaStreamSource(stream).connect(an); return { an, buf: new Uint8Array(512) }; } catch (e) { return null; } }
function levelOf(x) { if (!x) return 0; x.an.getByteTimeDomainData(x.buf); let m = 0; for (let i = 0; i < x.buf.length; i += 4) { const d = Math.abs(x.buf[i] - 128); if (d > m) m = d; } return m / 128; }
async function voiceJoin() {
  if (VC.on) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.RTCPeerConnection) { flashMsg('Este navegador não deixa usar o microfone.', true, 3); return; }
  try { VC.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) { alert('O microfone foi bloqueado. Libere o microfone para este site.'); return; }
  audioInit();
  VC.track = VC.stream.getAudioTracks()[0]; VC.on = true; VC.muted = false;
  VC.selfAn = mkAnalyser(VC.stream);
  netSend({ t: 'voice', on: true }); voiceSync(); updMic();
}
function voiceLeave() {
  if (!VC.on) return;
  for (const id of [...VC.peers.keys()]) closePeer(id);
  if (VC.stream) VC.stream.getTracks().forEach((t) => t.stop());
  VC.on = false; VC.stream = null; VC.track = null; netSend({ t: 'voice', on: false }); updMic();
}
function closePeer(id) { const P = VC.peers.get(id); if (!P) return; try { P.pc.close(); } catch (e) {} if (P.audio) { P.audio.srcObject = null; P.audio.remove(); } VC.peers.delete(id); }
function makePeer(id, initiator) {
  const pc = new RTCPeerConnection(ICE), P = { pc, id, audio: null, an: null, pend: [] };
  VC.peers.set(id, P);
  pc.addTrack(VC.track, VC.stream);
  pc.onicecandidate = (e) => { if (e.candidate) netSend({ t: 'rtc', to: id, d: { c: e.candidate.toJSON() } }); };
  pc.ontrack = (e) => {
    const st = e.streams[0] || new MediaStream([e.track]);
    if (!P.audio) { P.audio = document.createElement('audio'); P.audio.autoplay = true; P.audio.playsInline = true; document.body.appendChild(P.audio); }
    P.audio.srcObject = st; P.audio.play().catch(() => {});
    P.an = mkAnalyser(st);
  };
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') { closePeer(id); setTimeout(voiceSync, 2000); } };
  if (initiator) pc.createOffer().then((o) => pc.setLocalDescription(o)).then(() => netSend({ t: 'rtc', to: id, d: { sdp: pc.localDescription.toJSON() } })).catch(() => {});
  return P;
}
async function onRtc(from, d) {
  if (!VC.on || !d) return;
  let P = VC.peers.get(from);
  if (d.sdp && d.sdp.type === 'offer' && P && P.pc.signalingState !== 'stable') { closePeer(from); P = null; }
  if (!P) { if (!d.sdp || d.sdp.type !== 'offer') return; P = makePeer(from, false); }
  const pc = P.pc;
  try {
    if (d.sdp) {
      await pc.setRemoteDescription(d.sdp);
      if (d.sdp.type === 'offer') { const a = await pc.createAnswer(); await pc.setLocalDescription(a); netSend({ t: 'rtc', to: from, d: { sdp: pc.localDescription.toJSON() } }); }
      for (const c of P.pend) await pc.addIceCandidate(c); P.pend = [];
    } else if (d.c) { if (!pc.remoteDescription) P.pend.push(d.c); else await pc.addIceCandidate(d.c); }
  } catch (e) { console.warn('voz:', e); }
}
function voiceSync() {
  if (!VC.on || !NET.room) return;
  const want = new Set(NET.room.players.filter((p) => p.voice && p.id !== NET.me).map((p) => p.id));
  for (const id of [...VC.peers.keys()]) if (!want.has(id)) closePeer(id);
  for (const id of want) if (!VC.peers.has(id) && NET.me < id) makePeer(id, true);
}
setInterval(voiceSync, 5000);
const talking = (id) => VC.talk.has(id) && performance.now() - VC.talk.get(id) < 350;
function updMic() {
  for (const b of document.querySelectorAll('.micBtn')) {
    b.classList.toggle('on', VC.on && !VC.muted); b.classList.toggle('mute', VC.on && VC.muted);
    b.innerHTML = (VC.on && !VC.muted ? MIC_ON : MIC_OFF) + '<span>' + (!VC.on ? 'LIGAR MICROFONE' : VC.muted ? 'MUDO' : 'MICROFONE LIGADO') + '</span>';
  }
}
function micClick() { audioInit(); if (!VC.on) voiceJoin(); else { VC.muted = !VC.muted; updMic(); } }
document.querySelectorAll('.micBtn').forEach(b => { b.addEventListener('click', micClick); b.addEventListener('touchstart', (e) => { e.stopPropagation(); }, { passive: true }); });
setInterval(() => {
  if (VC.on && VC.track) VC.track.enabled = !VC.muted;
  for (const P of VC.peers.values()) if (P.an && levelOf(P.an) > 0.07) VC.talk.set(P.id, performance.now());
  if (VC.on && !VC.muted && levelOf(VC.selfAn) > 0.07) VC.talk.set(NET.me, performance.now());
  document.querySelectorAll('[data-pid]').forEach((el) => el.classList.toggle('talk', talking(el.dataset.pid)));
  for (const b of document.querySelectorAll('.micBtn')) b.classList.toggle('talk', talking(NET.me));
  for (const r of REM.values()) r.tag.material.color.set(talking(r.id) ? 0x7dffb0 : 0xffffff);
}, 120);
updMic();

// ---------------------------------------------------------------- modos e telas
const SCREENS = ['menu', 'online', 'lobby', 'end'];
function showScreen(id) { SCREENS.forEach(s => $(s).classList.toggle('hide', s !== id)); if (id) { $('hud').classList.add('hide'); $('touch').classList.add('hide'); if (document.exitPointerLock) document.exitPointerLock(); } }
function respawn(at) {
  const f = $('fade'); f.style.opacity = 0.9; setTimeout(() => (f.style.opacity = 0), 250);
  player.p.copy(at || SPAWN); player.v.set(0, 0, 0); player.gas = 100; player.hp = 100; player.alive = true; player.model.visible = true; player.runB = 0; player.sliding = false; player.wallrun = false;
  clearHooks();
  camYaw = Math.PI * 0.75; camPitch = -0.12; camInit = false;
}
function resetBalloons() { const [m, o] = scene.userData.bal; BALLOONS.forEach((b) => { b.alive = true; }); popped = 0; m.instanceMatrix.needsUpdate = o.instanceMatrix.needsUpdate = true; }
function setupGiants(n) {
  for (const g of GIANTS) { g.alive = false; g.holder.visible = g.weakM.visible = g.eyes.visible = g.warnM.visible = false; g.net = null; }
  while (GIANTS.length < n) makeGiant(GIANTS.length);
  for (let i = 0; i < n; i++) if (SIM()) spawnGiant(GIANTS[i]);
}
function startRun() {
  audioInit();
  showScreen(null); $('hud').classList.remove('hide'); if (TOUCH) $('touch').classList.remove('hide');
  running = true; last = performance.now(); score = 0; giantKills = 0; combo = 0; tEnd = 0; chainN = 0; chainT = 0; chainPts = 0; bestChain = 0; $('combo').style.opacity = 0;
  if (!TOUCH) { cvs.requestPointerLock && cvs.requestPointerLock(); setTimeout(() => $('tips').classList.add('hide'), 25000); $('tips').classList.remove('hide'); }
  if (TOUCH && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
}
function stopRun() { running = false; clearHooks(); tutOn = false; $('tut').classList.add('hide'); }
function startSolo(mode, tut) {
  MODE = mode; fallOn = mode === 'sobre';
  tutOn = false; tutDoneT = 0; $('tut').classList.add('hide');
  resetFalls(); resetBalloons();
  matchT0 = t0 = performance.now();
  respawn();
  setupGiants(mode === 'sobre' ? 9 : 8);
  startRun();
  $('c3').classList.toggle('hide', mode !== 'sobre'); $('c1').classList.toggle('hide', mode !== 'treino'); $('c4').classList.toggle('hide', mode !== 'sobre'); $('micHud').classList.add('hide');
  $('bReset').textContent = mode === 'treino' ? 'VOLTAR' : 'SAIR';
  if (tut || (mode === 'treino' && !localStorage.getItem('cp_tut'))) startTutorial();
}
function beginOnline(spectate, el, order) {
  MODE = 'online'; fallOn = true;
  tutOn = false; tutDoneT = 0; $('tut').classList.add('hide');
  resetFalls(); resetBalloons();
  matchT0 = performance.now() - (el || 0) * 1000; t0 = matchT0;
  let idx = 0; if (order) { const o = order.find(x => x[0] === NET.me); if (o) idx = o[1]; }
  const I = SPAWN_ISL[idx % SPAWN_ISL.length], a = idx * 2.4;
  const at = new THREE.Vector3(I.c.x + Math.cos(a) * I.R * 0.3, 0, I.c.z + Math.sin(a) * I.R * 0.3); at.y = (islandTop(I, at.x, at.z) ?? I.c.y) + 0.2;
  respawn(at); camYaw = Math.atan2(I.c.x, I.c.z); // olhando para o centro
  for (const r of REM.values()) { r.alive = true; r.seen = false; }
  setupGiants(9);
  startRun();
  if (spectate) { player.alive = false; player.model.visible = false; }
  $('c3').classList.remove('hide'); $('c1').classList.add('hide'); $('c4').classList.remove('hide'); $('micHud').classList.remove('hide');
  $('bReset').textContent = 'SAIR';
}
function finishTreino() {
  tEnd = performance.now(); const s = (tEnd - t0) / 1000;
  const best = +(localStorage.getItem('cp_best') || 0);
  const nb = !best || s < best; if (nb) localStorage.setItem('cp_best', s.toFixed(1));
  setTimeout(() => { stopRun(); showScreen('end'); $('endH').firstChild.textContent = 'CONSEGUIU!'; $('endT').textContent = 'TEMPO ' + fmt(s); $('endS').textContent = nb ? 'Novo recorde neste aparelho!' : 'Recorde: ' + fmt(best); $('endList').innerHTML = ''; $('again').textContent = 'DE NOVO'; }, 900);
}
function endSurvival(how) {
  const s = matchEl();
  const best = +(localStorage.getItem('cp_sbest') || 0), pts = score + Math.floor(s) * 2;
  const nb = pts > best; if (nb) localStorage.setItem('cp_sbest', pts);
  setTimeout(() => { stopRun(); showScreen('end'); $('endH').firstChild.textContent = how === 'fall' ? 'CAIU NO VAZIO' : 'DERRUBADO'; $('endT').textContent = `${pts} PONTOS`; $('endS').textContent = `Aguentou ${fmt(s)}, derrubou ${giantKills} gigante${giantKills === 1 ? '' : 's'} e cortou ${popped} balões. ` + (nb ? 'Novo recorde!' : `Recorde: ${best}`); $('endList').innerHTML = ''; $('again').textContent = 'DE NOVO'; }, 1200);
}
function onlineEnd(m) {
  const won = m.win === NET.me;
  setTimeout(() => {
    stopRun(); showScreen('end');
    $('endH').firstChild.textContent = won ? 'VOCÊ VENCEU!' : m.name ? `${m.name} VENCEU` : 'FIM DA PARTIDA';
    $('endT').textContent = 'CADA UM POR SI';
    $('endS').textContent = won ? 'O último no céu é você!' : 'Bora mais uma?';
    $('endList').innerHTML = m.kills.sort((a, b) => b[1] - a[1]).map(k => `<div><b style="color:${k[2]}">${esc(k[0])}</b>: ${k[1]} derrubada${k[1] === 1 ? '' : 's'}</div>`).join('');
    $('again').textContent = NET.host === NET.me ? 'VOLTAR PARA A SALA' : 'ESPERANDO O DONO...';
  }, 1500);
}
function leaveToMenu() {
  stopRun(); MODE = 'treino';
  RC.on = false; clearTimeout(RC.timer); showRc(false);
  if (NET.ws) { const w = NET.ws; NET.ws = null; try { if (w.readyState === 1) w.send(JSON.stringify({ t: 'leave' })); w.close(); } catch {} }
  clearSess();
  voiceLeave(); for (const id of [...REM.keys()]) removeRemote(id); NET.room = null;
  for (const g of GIANTS) { g.holder.visible = g.weakM.visible = g.eyes.visible = g.warnM.visible = false; g.alive = false; }
  history.replaceState(null, '', location.pathname);
  showScreen('menu');
}
$('again').onclick = () => {
  if (MODE === 'online') { if (NET.host === NET.me) netSend({ t: 'lobby' }); return; }
  startSolo(MODE);
};
$('toMenu').onclick = leaveToMenu;
$('mTreino').onclick = () => { if (player.model) startSolo('treino'); };
$('mSobre').onclick = () => { if (player.model) startSolo('sobre'); };
$('mTut').onclick = () => { if (player.model) startSolo('treino', true); };
$('mOnline').onclick = () => { if (!player.model) return; showScreen('online'); $('nm').value = localStorage.getItem('cp_nm') || ''; };
$('oBack').onclick = () => showScreen('menu');
const myName = () => { const n = $('nm').value.trim().slice(0, 14) || 'Jogador'; localStorage.setItem('cp_nm', n); return n; };
$('oCreate').onclick = () => { $('oErr').textContent = ''; audioInit(); connect({ t: 'hello', name: myName(), create: true }); };
$('oJoin').onclick = () => { $('oErr').textContent = ''; const c = $('cd').value.trim().toUpperCase(); if (c.length !== 4) { $('oErr').textContent = 'O código tem 4 letras.'; return; } audioInit(); connect({ t: 'hello', name: myName(), code: c }); };
$('lStart').onclick = () => netSend({ t: 'start' });
$('lLeave').onclick = leaveToMenu;
$('rcX').onclick = () => { RC.on = false; leaveToMenu(); };
$('lShare').onclick = () => { const url = location.origin + location.pathname + '?sala=' + NET.code; const t = `Bora jogar CÉU PARTIDO! Sala ${NET.code}: ${url}`; if (navigator.share) navigator.share({ text: t }).catch(() => {}); else navigator.clipboard.writeText(t).then(() => ($('lShare').textContent = 'COPIADO!')).catch(() => {}); };
{ const s = new URLSearchParams(location.search).get('sala'); if (s) { $('cd').value = s.toUpperCase().slice(0, 4); } }

// ---------------------------------------------------------------- laço principal
let last = performance.now(), fpsN = 0, fpsT = 0, aimTick = 0;
let aimLock = null; const _sp = V();
// minimapa: gira junto com a câmera; ilhas (vermelhas quando vão cair), gigantes, balões, anéis e jogadores
const MINI_R = 330;
function drawMini() {
  const cv = $('mini'), x = cv.getContext('2d'), W = cv.width, H = W / 2, k = H / MINI_R;
  x.clearRect(0, 0, W, W); x.save(); x.beginPath(); x.arc(H, H, H, 0, 6.29); x.clip();
  const px = player.alive ? player.p.x : camera.position.x, pz = player.alive ? player.p.z : camera.position.z;
  const cs = Math.cos(camYaw), sn = Math.sin(camYaw);
  const to = (wx, wz) => { const dx = wx - px, dz = wz - pz; return [H + (dx * cs - dz * sn) * k, H + (dx * sn + dz * cs) * k]; };
  const el = MODE === 'treino' ? 0 : matchEl();
  for (const I of ISL) {
    const f = I.fall || (I.fall = FALL.find(q => q.ref === I));
    if (f && f.state >= 2) continue;
    const [sx, sy] = to(I.c.x, I.c.z), r = I.R * k; if (sx < -r || sy < -r || sx > W + r || sy > W + r) continue;
    const warn = f && f.state === 1;
    x.fillStyle = warn ? (Math.sin(el * 10) > 0 ? '#ff4a3d' : '#8a2a24') : (I.c.y > player.p.y + 25 ? '#6f9a55' : '#86b866');
    x.beginPath(); x.arc(sx, sy, Math.max(2, r), 0, 6.29); x.fill();
  }
  if (MODE === 'treino') { x.fillStyle = '#ff7b93'; for (const b of BALLOONS) if (b.alive) { const [sx, sy] = to(b.c.x, b.c.z); x.fillRect(sx - 1.5, sy - 1.5, 3, 3); } }
  x.strokeStyle = '#6ff6ff'; x.lineWidth = 2; for (const r of RINGS) if (r.mesh.visible) { const [sx, sy] = to(r.c.x, r.c.z); x.beginPath(); x.arc(sx, sy, 3, 0, 6.29); x.stroke(); }
  for (const g of GIANTS) if (g.alive && g.holder.visible) {
    let [sx, sy] = to(g.p.x, g.p.z); const dd = Math.hypot(sx - H, sy - H), edge = dd > H - 7;
    if (edge) { sx = H + (sx - H) / dd * (H - 7); sy = H + (sy - H) / dd * (H - 7); }
    x.fillStyle = g.state === 'stun' ? '#9ad8ff' : g.state === 'atk' ? '#ff3b2f' : '#ff9a3d'; x.strokeStyle = '#2a1410'; x.lineWidth = 1.5;
    x.beginPath(); x.arc(sx, sy, (edge ? 3.5 : 3 + g.T.S * 0.35), 0, 6.29); x.fill(); x.stroke();
  }
  if (MODE === 'online') for (const r of REM.values()) if (r.alive && r.seen) { const [sx, sy] = to(r.dp.x, r.dp.z); x.fillStyle = r.color || '#fff'; x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.beginPath(); x.arc(sx, sy, 4.5, 0, 6.29); x.fill(); x.stroke(); }
  x.restore();
  // eu: seta no meio apontando para onde a câmera olha
  x.fillStyle = '#fff'; x.strokeStyle = '#0b1f3d'; x.lineWidth = 2; x.beginPath(); x.moveTo(H, H - 9); x.lineTo(H + 6, H + 6); x.lineTo(H, H + 2); x.lineTo(H - 6, H + 6); x.closePath(); x.fill(); x.stroke();
}
// círculo laranja em cima do inimigo travado (ou do que o gancho está puxando)
function drawLock() {
  const el = $('lock'), h = hooks[0];
  const l = (h.lock && (h.state === 'fly' || h.state === 'att')) ? h.lock : aimLock;
  if (!l || !lockAlive(l) || !player.alive) { el.classList.remove('on'); return; }
  lockPos(l, _sp).project(camera);
  if (_sp.z > 1) { el.classList.remove('on'); return; }
  el.classList.add('on'); el.classList.toggle('pull', l === h.lock);
  el.style.transform = `translate(${(_sp.x * 0.5 + 0.5) * innerWidth}px,${(-_sp.y * 0.5 + 0.5) * innerHeight}px)`;
}
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min((now - last) / 1000, 0.05); last = now;
  fpsN++; fpsT += dt; if (fpsT >= 0.5) { $('fps').textContent = Math.round(fpsN / fpsT) + ' FPS'; fpsN = 0; fpsT = 0; }
  if (running) {
    if (hitstop > 0) { hitstop -= dt; dt *= 0.15; }
    const el = matchEl();
    updateFalls(el, dt);
    updateGiantSpheres();
    const steps = Math.ceil(dt / (1 / 120)), h = dt / steps;
    for (let i = 0; i < steps; i++) physics(h);
    updateSpin(dt);
    updateHooks(dt);
    updateWorld(dt, now / 1000);
    animate(dt);
    for (const g of GIANTS) updateGiant(g, dt);
    updateRemotes(dt);
    updateCamera(dt);
    updateSpeedLines(dt);
    updateFx(dt);
    updateAudio();
    updateTut(dt);
    netTick(dt);
    if (++aimTick % 3 === 0) { const a = player.alive && findAim(); $('cross').classList.toggle('ok', !!a); $('cross').classList.toggle('weak', !!a && (!!a.lock || a.object.material === proxyMat)); aimLock = a && a.lock ? a.lock : null; }
    drawLock();
    if (TOUCH) { const gp = Math.round(player.gas), bj = $('bJump'); bj.style.setProperty('--g', gp); bj.classList.toggle('low', gp < 25); $('bSpin').classList.toggle('cd', player.spinCool > 0); $('bHook').classList.toggle('lock', !!aimLock && hooks[0].state === 'idle'); $('bHook').classList.toggle('att', hooks[0].state === 'att'); }
    if (aimTick % 3 === 1) drawMini();
    { const on = hooks[0].state === 'att'; $('cL').classList.toggle('on', on); $('cR').classList.toggle('on', on); }
    const g = Math.round(player.gas); $('gasFill').style.width = g + '%'; $('gasFill').classList.toggle('low', g < 25); $('gasPct').textContent = g;
    const hp = Math.round(player.hp); $('hpFill').style.width = hp + '%'; $('hpFill').classList.toggle('low', hp < 35); $('hpPct').textContent = hp;
    $('spd').textContent = Math.round(player.alive ? player.v.length() * 3.6 : 0);
    if (MODE === 'treino') { $('c3t').textContent = score; $('c1t').textContent = `${popped}/${BALLOONS.length}`; if (!tEnd) $('c2t').textContent = fmt((performance.now() - t0) / 1000); }
    else {
      $('c2t').textContent = fmt(el);
      if (MODE === 'sobre') $('c3t').textContent = score + Math.floor(el) * 2;
      else $('c3t').textContent = `${[...REM.values()].filter(r => r.alive).length + (player.alive ? 1 : 0)} vivos`;
      const nf = nextFallIn(el); $('c4t').textContent = nf > 0 ? 'Queda ' + fmt(nf) : 'Tudo caiu'; $('c4').classList.toggle('red', nf > 0 && nf <= WARN_LEN);
    }
    if (msgT > 0) { msgT -= dt; if (msgT <= 0) $('msg').style.opacity = 0; }
    scene.userData.sea.material.uniforms.t.value = now / 1000;
  } else if (player.model) { animate(dt); updateCamera(dt); }
  renderer.render(scene, camera);
}

// início
document.querySelectorAll('.q button[data-q]').forEach(b => b.onclick = () => { QUALITY = +b.dataset.q; localStorage.setItem('cp_q', QUALITY); applyQuality(); });
buildWorld();
applyQuality();
resetFalls();
player.p.copy(SPAWN);
requestAnimationFrame(frame);
loadHero().then(() => {
  HOOK_ALL = HOOK.slice();
  for (let i = 0; i < 9; i++) { const g = makeGiant(i); g.holder.visible = g.weakM.visible = g.eyes.visible = g.warnM.visible = false; HOOK_ALL.push(...g.proxies); }
  $('load').textContent = '';
  player.model.position.copy(SPAWN);
  if (new URLSearchParams(location.search).get('sala')) {
    showScreen('online'); $('nm').value = localStorage.getItem('cp_nm') || '';
    let ss = null; try { ss = JSON.parse(sessionStorage.getItem('cp_sess') || 'null'); } catch {}
    const sc = new URLSearchParams(location.search).get('sala').toUpperCase();
    if (ss && ss.code === sc && Date.now() - ss.t < 115000) { NET.code = ss.code; NET.me = ss.id; NET.key = ss.key; RC.on = true; RC.t = Date.now(); RC.tries = 0; showRc(true, 'Voltando para a sala...'); audioInit(); tryReconnect(); }
  }
}).catch((e) => { $('load').textContent = 'Erro ao carregar o boneco: ' + e.message; console.error(e); });

// para testes automáticos
window.CP = { ray, HOOK, wall, CYL, player, hooks, fireHook, releaseHook, input, respawn, BALLOONS, ISL, RINGS, GIANTS, REM, NET, scene, camera, renderer, findAim, startSolo, stats, T,
  setCam: (y, p) => { camYaw = y; camPitch = p; }, get running() { return running; }, get MODE() { return MODE; }, matchEl, setMatchEl: (s) => { matchT0 = performance.now() - s * 1000; }, killGiant, get score() { return score; } };
