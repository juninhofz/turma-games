// CÉU PARTIDO — etapa 1: teste de movimento (ganchos duplos, gás, balanço)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const $ = (id) => document.getElementById(id);
const TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
let QUALITY = +(localStorage.getItem('cp_q') ?? (TOUCH ? 0 : 1));

// ---------------------------------------------------------------- utilidades
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const R = rng(7741);
const rr = (a, b) => a + (b - a) * R();
function hash2(x, y) { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
function fbm(x, y) { return vnoise(x, y) * 0.55 + vnoise(x * 2.1, y * 2.1) * 0.3 + vnoise(x * 4.3, y * 4.3) * 0.15; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const V = () => new THREE.Vector3();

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

function applyQuality() {
  const dpr = devicePixelRatio || 1;
  renderer.setPixelRatio(Math.min(dpr, [TOUCH ? 0.8 : 1, 1.25, 2][QUALITY]));
  renderer.shadowMap.enabled = QUALITY > 0;
  if (sun) { sun.castShadow = QUALITY > 0; const s = QUALITY > 1 ? 2048 : 1024; if (sun.shadow.mapSize.x !== s) { sun.shadow.mapSize.set(s, s); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } }
  if (grassMesh) grassMesh.visible = QUALITY > 0;
  scene.fog.far = [1100, 1500, 1900][QUALITY];
  document.querySelectorAll('.q button').forEach(b => b.classList.toggle('sel', +b.dataset.q === QUALITY));
  resize();
}
function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);

// toon: 3 faixas de luz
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

// luz
const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x7a6a8a, 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
const SUN_DIR = new THREE.Vector3(0.55, 0.75, 0.35).normalize();
sun.shadow.camera.left = sun.shadow.camera.bottom = -45; sun.shadow.camera.right = sun.shadow.camera.top = 45;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 260; sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.06;
scene.add(sun, sun.target);
let grassMesh = null;

// céu
{
  const g = new THREE.SphereGeometry(3000, 32, 16);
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
  const sky = new THREE.Mesh(g, m); sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);
  scene.userData.sky = sky;
}

// ---------------------------------------------------------------- mundo
const ISL = [];      // ilhas
const CYL = [];      // cilindros verticais {x,z,y0,y1,r}
const SPH = [];      // esferas {c, r}
const HOOK = [];     // malhas que o gancho prende
const RINGS = [];
const BALLOONS = [];
let SPAWN = new THREE.Vector3(0, 0, 0);

function edgeR(I, a) { return I.R * (1 + 0.11 * Math.sin(3 * a + I.s1) + 0.07 * Math.sin(5 * a + I.s2) + 0.035 * Math.sin(11 * a + I.s3)); }
function topY(I, x, z, t) { const hill = (fbm(x * 0.025 + I.s1 * 10, z * 0.025 + I.s2 * 10) - 0.35) * I.amp; return I.c.y + hill * (1 - t * t) - 0.8 * Math.pow(t, 10); }
function botY(I, t) { return I.c.y - 3.2 - I.D * Math.pow(Math.max(0, 1 - t), 1.25); }

const islMat = toon(0xffffff, { vertexColors: true });
function addIsland(x, y, z, Rad, D, amp) {
  const I = { c: new THREE.Vector3(x, y, z), R: Rad, D, amp, s1: R() * 6.28, s2: R() * 6.28, s3: R() * 6.28 };
  ISL.push(I);
  const NS = 64, NT = 16, pos = [], col = [], rows = [];
  const grassA = new THREE.Color().setHSL(0.28 + R() * 0.04, 0.5, 0.3), grassB = new THREE.Color().setHSL(0.22, 0.55, 0.38);
  const dirt = new THREE.Color('#9a6a46'), rockA = new THREE.Color('#8a7f95'), rockB = new THREE.Color('#5e5675'), rockC = new THREE.Color('#b19b8a');
  const tmp = new THREE.Color();
  const ring = (fn) => { const row = []; for (let i = 0; i <= NS; i++) { const a = (i / NS) * Math.PI * 2; const [px, py, pz, c] = fn(a, i); row.push(pos.length / 3); pos.push(px, py, pz); col.push(c.r, c.g, c.b); } rows.push(row); };
  // topo (do centro para a borda)
  for (let k = 0; k <= NT; k++) {
    const t = k / NT;
    ring((a) => { const re = edgeR(I, a) * t; const px = x + Math.cos(a) * re, pz = z + Math.sin(a) * re; const n = fbm(px * 0.06, pz * 0.06); tmp.copy(grassA).lerp(grassB, clamp(n * 1.3 - 0.2, 0, 1)); if (t > 0.94) tmp.lerp(grassB, 0.5); return [px, topY(I, px, pz, t), pz, tmp]; });
  }
  // parede (anel repetido com cor de terra)
  const wall = [[1.0, 0, dirt], [1.03, -1.2, dirt], [1.0, -3.2, rockC]];
  for (const [m, dy, c] of wall) ring((a) => { const re = edgeR(I, a) * m; const px = x + Math.cos(a) * re, pz = z + Math.sin(a) * re; const yy = dy === 0 ? topY(I, px, pz, 1) : y + dy - 0.8; return [px, yy, pz, c]; });
  // parte de baixo, pontuda
  const NB = 12;
  for (let k = 1; k <= NB; k++) {
    const t = 1 - k / NB;
    ring((a, i) => { const jag = k === NB ? 0 : 0.82 + 0.3 * hash2(i * 7 + k * 131, Math.round(I.s1 * 100)); const re = edgeR(I, a) * t * jag; const px = x + Math.cos(a) * re, pz = z + Math.sin(a) * re; const yy = botY(I, t) + (k === NB ? 0 : (hash2(i, k) - 0.5) * 2.5); const band = 0.5 + 0.5 * Math.sin(yy * 0.35 + I.s2); tmp.copy(rockA).lerp(rockB, band * 0.8).lerp(rockC, k < 3 ? 0.35 : 0); return [px, yy, pz, tmp]; });
  }
  const idx = [];
  for (let r = 0; r < rows.length - 1; r++) {
    if (r === NT) continue; // costura topo/parede: vértices duplicados para a borda ficar nítida
    for (let i = 0; i < NS; i++) { const a = rows[r][i], b = rows[r][i + 1], c = rows[r + 1][i], d = rows[r + 1][i + 1]; idx.push(a, b, c, b, d, c); }
  }
  // liga a borda do topo à parede (mesma posição; triângulos de grau zero não aparecem) -> usa o 1º anel da parede
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, islMat); mesh.castShadow = true; mesh.receiveShadow = true;
  scene.add(mesh); HOOK.push(mesh); I.mesh = mesh;
  return I;
}
function islandTop(I, x, z) { const dx = x - I.c.x, dz = z - I.c.z, r = Math.hypot(dx, dz), re = edgeR(I, Math.atan2(dz, dx)); if (r > re * 0.98) return null; return topY(I, x, z, r / re); }

// árvores gigantes, pilares e pedras (instanciados)
const trunkGeo = new THREE.CylinderGeometry(0.62, 1, 1, 9, 4).translate(0, 0.5, 0);
{ const p = trunkGeo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); const s = 1 + (hash2(i, 3) - 0.5) * 0.12 + (y < 0.08 ? 0.35 : 0); p.setX(i, p.getX(i) * s); p.setZ(i, p.getZ(i) * s); } trunkGeo.computeVertexNormals(); }
const leafGeo = new THREE.IcosahedronGeometry(1, 1);
const spireGeo = (() => { const g = new THREE.CylinderGeometry(0.72, 1, 1, 8, 10).translate(0, 0.5, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); const k = 1 + (hash2(i * 3, Math.round(y * 10)) - 0.5) * 0.28; if (y > 0.01 && y < 0.99) { p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } } g.computeVertexNormals(); return g; })();
const capGeo = new THREE.CylinderGeometry(1.08, 0.95, 1, 10).translate(0, 0.5, 0);
const rockGeo = new THREE.DodecahedronGeometry(1, 0);
const TR = [], LF = [], SP = [], CP = [], RK = [];
function addTree(x, z, I) {
  const y = islandTop(I, x, z); if (y == null) return;
  const h = rr(38, 72), r = rr(1.8, 3.2);
  TR.push({ x, y: y - 1, z, h: h + 1, r, ry: R() * 6.28 });
  CYL.push({ x, z, y0: y - 2, y1: y + h * 0.82, r: r * 0.85 });
  const nL = 4 + (R() * 3 | 0);
  for (let i = 0; i < nL; i++) {
    const a = R() * 6.28, d = i === 0 ? 0 : rr(4, 9), rad = i === 0 ? rr(11, 15) : rr(7, 11);
    const c = new THREE.Vector3(x + Math.cos(a) * d, y + h * (i === 0 ? 0.92 : rr(0.68, 0.95)), z + Math.sin(a) * d);
    LF.push({ c, r: rad, hue: R() }); SPH.push({ c, r: rad * 0.86 });
  }
}
function addSpire(x, z, y1, r, cap) {
  const y0 = -260;
  SP.push({ x, y0, z, h: y1 - y0, r, ry: R() * 6.28 });
  CYL.push({ x, z, y0, y1, r: r * 0.78 });
  if (cap) CP.push({ x, y: y1 - 0.5, z, r: r * 0.74, h: 1.6 });
}
function addRock(x, y, z, r) { RK.push({ x, y, z, r, rot: [R() * 6, R() * 6, R() * 6] }); SPH.push({ c: new THREE.Vector3(x, y, z), r: r * 0.85 }); }

function buildWorld() {
  // ilha principal
  const home = addIsland(0, 0, 0, 52, 70, 6);
  SPAWN.set(-18, 0, 26); SPAWN.y = islandTop(home, SPAWN.x, SPAWN.z) + 0.1;
  addTree(6, -8, home); addTree(-26, -10, home);
  // anel interno
  const N1 = 9;
  for (let i = 0; i < N1; i++) {
    const a = i / N1 * Math.PI * 2 + rr(-0.15, 0.15), d = rr(150, 230);
    const I = addIsland(Math.cos(a) * d, rr(-25, 70), Math.sin(a) * d, rr(18, 34), rr(30, 55), rr(2, 5));
    const nt = I.R > 26 ? 2 : 1; for (let k = 0; k < nt; k++) { const aa = R() * 6.28, dd = R() * I.R * 0.45; addTree(I.c.x + Math.cos(aa) * dd, I.c.z + Math.sin(aa) * dd, I); }
  }
  // anel externo, ilhas grandes e altas
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 + 0.6 + rr(-0.2, 0.2), d = rr(380, 450);
    const I = addIsland(Math.cos(a) * d, rr(40, 120), Math.sin(a) * d, rr(45, 62), rr(60, 90), rr(4, 8));
    for (let k = 0; k < 3; k++) { const aa = R() * 6.28, dd = R() * I.R * 0.55; addTree(I.c.x + Math.cos(aa) * dd, I.c.z + Math.sin(aa) * dd, I); }
  }
  // pilares de pedra que sobem das nuvens
  let tries = 0;
  while (SP.length < 34 && tries++ < 900) {
    const a = R() * 6.28, d = rr(70, 470), x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (ISL.some(I => Math.hypot(x - I.c.x, z - I.c.z) < I.R * 1.25 + 12)) continue;
    if (SP.some(s => Math.hypot(x - s.x, z - s.z) < 45)) continue;
    addSpire(x, z, rr(40, 190), rr(5, 10), R() < 0.6);
  }
  // pedras soltas
  for (let i = 0; i < 46; i++) {
    const a = R() * 6.28, d = rr(60, 480), x = Math.cos(a) * d, z = Math.sin(a) * d, y = rr(-10, 170), r = rr(2.5, 7);
    if (ISL.some(I => Math.hypot(x - I.c.x, z - I.c.z) < I.R + r + 6 && y < I.c.y + 30 && y > I.c.y - I.D - 10)) continue;
    addRock(x, y, z, r);
  }
  // instâncias
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = V(), p = V(), col = new THREE.Color();
  const inst = (geo, mat, list, fill) => { const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((o, i) => { fill(o); m4.compose(p, q, s); im.setMatrixAt(i, m4); }); im.castShadow = true; im.receiveShadow = false; im.computeBoundingSphere(); scene.add(im); HOOK.push(im); return im; };
  inst(trunkGeo, toon('#7b5236'), TR, (o) => { p.set(o.x, o.y, o.z); q.setFromEuler(e.set(0, o.ry, 0)); s.set(o.r, o.h, o.r); });
  const leaves = inst(leafGeo, toon(0xffffff, { flatShading: true }), LF, (o) => { p.copy(o.c); q.setFromEuler(e.set(o.hue * 3, o.hue * 5, 0)); s.set(o.r, o.r * 0.82, o.r); });
  LF.forEach((o, i) => leaves.setColorAt(i, col.setHSL(0.24 + o.hue * 0.12, 0.55, 0.36 + o.hue * 0.12)));
  inst(spireGeo, toon('#8c829c', { flatShading: true }), SP, (o) => { p.set(o.x, o.y0, o.z); q.setFromEuler(e.set(0, o.ry, 0)); s.set(o.r, o.h, o.r); });
  inst(capGeo, toon('#79b84f'), CP, (o) => { p.set(o.x, o.y, o.z); q.identity(); s.set(o.r, o.h, o.r); });
  inst(rockGeo, toon('#9a8fa8', { flatShading: true }), RK, (o) => { p.set(o.x, o.y, o.z); q.setFromEuler(e.set(...o.rot)); s.set(o.r, o.r * 0.8, o.r); });
  // tufos de grama nas ilhas
  const tufts = [];
  for (const I of ISL) { const n = Math.round(I.R * I.R * 0.22); for (let i = 0; i < n; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * I.R * 0.92, x = I.c.x + Math.cos(a) * d, z = I.c.z + Math.sin(a) * d, y = islandTop(I, x, z); if (y != null) tufts.push([x, y, z, rr(0.35, 0.7), R()]); } }
  const tg = new THREE.ConeGeometry(0.18, 1, 3).translate(0, 0.5, 0);
  grassMesh = new THREE.InstancedMesh(tg, toon(0xffffff), tufts.length);
  tufts.forEach((t, i) => { p.set(t[0], t[1] - 0.1, t[2]); q.setFromEuler(e.set((t[4] - 0.5) * 0.4, t[4] * 6, 0)); s.set(t[3], t[3] * 1.4, t[3]); m4.compose(p, q, s); grassMesh.setMatrixAt(i, m4); grassMesh.setColorAt(i, col.setHSL(0.24 + t[4] * 0.08, 0.55, 0.3 + t[4] * 0.12)); });
  grassMesh.receiveShadow = true; scene.add(grassMesh);
  // ruínas na ilha principal (pilares para treinar)
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + 0.3, x = Math.cos(a) * 34, z = Math.sin(a) * 34, y = islandTop(home, x, z); if (y == null) continue; const h = rr(9, 18); const m = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.7, h, 8).translate(0, h / 2, 0), toon('#d8cfc0', { flatShading: true })); m.position.set(x, y - 0.5, z); m.castShadow = m.receiveShadow = true; scene.add(m); HOOK.push(m); CYL.push({ x, z, y0: y - 1, y1: y - 0.5 + h, r: 1.6 }); }
  // anéis de impulso
  const ringGeo = new THREE.TorusGeometry(7, 0.9, 10, 36);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x6ff6ff });
  const ringIn = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
  for (let i = 0; i < 12; i++) {
    const A = ISL[1 + (i % (ISL.length - 1))], B = ISL[(2 + i * 3) % ISL.length]; if (A === B) continue;
    const c = A.c.clone().lerp(B.c, rr(0.35, 0.65)); c.y = Math.max(A.c.y, B.c.y) + rr(15, 45);
    if (SP.some(s2 => Math.hypot(c.x - s2.x, c.z - s2.z) < s2.r + 10)) continue;
    const ring = new THREE.Mesh(ringGeo, ringMat); ring.position.copy(c);
    const dir = B.c.clone().sub(A.c).setY(0).normalize(); ring.lookAt(c.clone().add(dir));
    const disc = new THREE.Mesh(new THREE.CircleGeometry(6.2, 28), ringIn); ring.add(disc);
    scene.add(ring); RINGS.push({ mesh: ring, c, n: dir, cool: 0 });
  }
  // balões
  const balGeo = new THREE.SphereGeometry(1.5, 16, 12); balGeo.scale(1, 1.18, 1);
  const balMat = toon(0xffffff, { emissive: 0x000000 });
  const balM = new THREE.InstancedMesh(balGeo, balMat, 30), balO = new THREE.InstancedMesh(balGeo, outlineMat(0.09), 30);
  const hues = [0.98, 0.08, 0.14, 0.55, 0.78, 0.33];
  tries = 0;
  while (BALLOONS.length < 30 && tries++ < 4000) {
    let c;
    const k = R();
    if (k < 0.45 && SP.length) { const s2 = SP[R() * SP.length | 0]; const a = R() * 6.28; c = new THREE.Vector3(s2.x + Math.cos(a) * (s2.r + rr(6, 16)), rr(-20, s2.y0 + s2.h + 10), s2.z + Math.sin(a) * (s2.r + rr(6, 16))); }
    else if (k < 0.75 && TR.length) { const t = TR[R() * TR.length | 0]; const a = R() * 6.28; c = new THREE.Vector3(t.x + Math.cos(a) * rr(16, 26), t.y + t.h * rr(0.35, 0.8), t.z + Math.sin(a) * rr(16, 26)); }
    else { const I = ISL[R() * ISL.length | 0]; const a = R() * 6.28; c = new THREE.Vector3(I.c.x + Math.cos(a) * (I.R + rr(5, 20)), I.c.y + rr(-15, 25), I.c.z + Math.sin(a) * (I.R + rr(5, 20))); }
    if (BALLOONS.some(b => b.c.distanceTo(c) < 25)) continue;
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
  // nuvens fofas
  const puffs = [];
  for (let i = 0; i < 70; i++) { const a = R() * 6.28, d = rr(80, 1300), cx = Math.cos(a) * d, cz = Math.sin(a) * d, cy = R() < 0.7 ? rr(-165, -130) : rr(180, 320); const n = 4 + (R() * 5 | 0), sc = rr(12, 30); for (let k = 0; k < n; k++) puffs.push([cx + rr(-2, 2) * sc, cy + rr(-0.3, 0.5) * sc, cz + rr(-1.2, 1.2) * sc, sc * rr(0.6, 1.1)]); }
  const pm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), toon('#ffffff', { emissive: 0x8090b0, emissiveIntensity: 0.25 }), puffs.length);
  puffs.forEach((u, i) => { p.set(u[0], u[1], u[2]); q.identity(); s.set(u[3], u[3] * 0.7, u[3]); m4.compose(p, q, s); pm.setMatrixAt(i, m4); });
  scene.add(pm);
}

// ---------------------------------------------------------------- colisão
function solidAt(c, pad) {
  for (const I of ISL) { const dx = c.x - I.c.x, dz = c.z - I.c.z, r = Math.hypot(dx, dz); const re = edgeR(I, Math.atan2(dz, dx)) + pad; if (r < re && c.y < I.c.y + I.amp + pad && c.y > botY(I, r / re) - pad) return true; }
  for (const s of CYL) if (Math.hypot(c.x - s.x, c.z - s.z) < s.r + pad && c.y > s.y0 && c.y < s.y1 + pad) return true;
  for (const s of SPH) if (c.distanceTo(s.c) < s.r + pad) return true;
  return false;
}
const BODY_R = 0.5, BODY_H = 1.7;
const _c = V(), _n = V();
// resolve a posição dos pés p e a velocidade v; devolve true se está no chão
function collide(p, v) {
  let ground = false;
  for (const I of ISL) {
    const dx = p.x - I.c.x, dz = p.z - I.c.z, r2 = dx * dx + dz * dz, lim = I.R * 1.3 + 2;
    if (r2 > lim * lim || p.y > I.c.y + I.amp + 4 || p.y < I.c.y - I.D - 8) continue;
    const r = Math.sqrt(r2), a = Math.atan2(dz, dx), re = edgeR(I, a);
    const t = Math.min(r / re, 1), ty = topY(I, p.x, p.z, t);
    if (r < re) {
      if (p.y <= ty + 0.02 && p.y > ty - 2.4) { p.y = ty; if (v.y < 0) v.y = 0; ground = true; continue; }
      const by = botY(I, r / re);
      if (p.y + BODY_H > by && p.y < ty) {
        const dDown = p.y + BODY_H - by, dSide = re - r + BODY_R;
        if (dDown < dSide) { p.y = by - BODY_H; if (v.y > 0) v.y = 0; }
        else { const k = (re + BODY_R) / Math.max(r, 0.01); p.x = I.c.x + dx * k; p.z = I.c.z + dz * k; const nx = dx / r, nz = dz / r, vn = v.x * nx + v.z * nz; if (vn < 0) { v.x -= nx * vn; v.z -= nz * vn; } }
      }
    } else if (r < re + BODY_R) {
      const edgeTop = topY(I, p.x, p.z, 1);
      if (p.y < edgeTop - 0.3 && p.y + BODY_H > I.c.y - 3.2) { const k = (re + BODY_R) / r; p.x = I.c.x + dx * k; p.z = I.c.z + dz * k; const nx = dx / r, nz = dz / r, vn = v.x * nx + v.z * nz; if (vn < 0) { v.x -= nx * vn; v.z -= nz * vn; } }
    }
  }
  for (const s of CYL) {
    const dx = p.x - s.x, dz = p.z - s.z, rr2 = s.r + BODY_R;
    if (dx * dx + dz * dz > rr2 * rr2 || p.y > s.y1 + 0.05 || p.y + BODY_H < s.y0) continue;
    const r = Math.hypot(dx, dz);
    if (r < s.r && p.y > s.y1 - 2.2) { p.y = s.y1; if (v.y < 0) v.y = 0; ground = true; continue; }
    const k = rr2 / Math.max(r, 0.01); p.x = s.x + dx * k; p.z = s.z + dz * k;
    const nx = dx / r, nz = dz / r, vn = v.x * nx + v.z * nz; if (vn < 0) { v.x -= nx * vn; v.z -= nz * vn; }
  }
  for (const s of SPH) {
    _c.set(p.x, p.y + BODY_H * 0.5, p.z);
    const d = _c.distanceTo(s.c), lim = s.r + BODY_R + 0.4;
    if (d >= lim) continue;
    _n.subVectors(_c, s.c).divideScalar(d || 1);
    _c.copy(s.c).addScaledVector(_n, lim);
    p.set(_c.x, _c.y - BODY_H * 0.5, _c.z);
    const vn = v.dot(_n); if (vn < 0) v.addScaledVector(_n, -vn);
    if (_n.y > 0.65) ground = true;
  }
  return ground;
}

// ---------------------------------------------------------------- personagem
const player = {
  p: V(), v: V(), grounded: false, yaw: 0, model: null, mixer: null, actions: {}, cur: null, bones: {},
  gas: 100, runB: 0, landT: 0, slashT: 0, slashN: 0, lean: 0, bank: 0, lastYaw: 0, airT: 0,
};
const hooks = [mkHook(-1), mkHook(1)];
function mkHook(side) {
  const ropeMat = new THREE.MeshBasicMaterial({ color: 0x1a2340 });
  const rope = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1).translate(0, 0, 0.5), ropeMat);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 6).rotateX(Math.PI / 2), toon('#d9dde6'));
  rope.visible = head.visible = false; rope.frustumCulled = false; scene.add(rope, head);
  return { side, state: 'idle', held: false, from: V(), head: head.position, target: V(), dir: V(), L: 0, rope, headM: head, travel: 0, back: 0 };
}

async function loadHero() {
  const ld = new GLTFLoader(); ld.setMeshoptDecoder(MeshoptDecoder);
  const [hero, base] = await Promise.all([ld.loadAsync('models/hero.glb'), ld.loadAsync('models/base.glb')]);
  const root = hero.scene;
  const suit = toon('#2a3f66'), joints = toon('#e8b48a');
  root.traverse((o) => {
    if (o.isBone) player.bones[o.name] = o;
    if (o.isSkinnedMesh) {
      o.castShadow = true; o.frustumCulled = false;
      const nm = (o.material && o.material.name) || '';
      o.material = /Joint/i.test(nm) ? joints : suit;
    }
  });
  const skinned = []; root.traverse(o => { if (o.isSkinnedMesh) skinned.push(o); });
  for (const o of skinned) { const ol = new THREE.SkinnedMesh(o.geometry, outlineMat(0.022)); ol.bind(o.skeleton, o.bindMatrix); ol.frustumCulled = false; o.parent.add(ol); }
  // equipamento: tanques de gás e lâminas
  const gear = new THREE.Group();
  const tankM = toon('#c9ced8'), darkM = toon('#3a3f4c');
  for (const sd of [-1, 1]) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.55, 10).rotateX(Math.PI / 2), tankM); tank.position.set(sd * 0.17, 1.0, -0.26); tank.rotation.x = -0.45; gear.add(tank);
    const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.12, 8).rotateX(-Math.PI / 2), darkM); nozzle.position.set(sd * 0.17, 0.89, -0.5); nozzle.rotation.x = -0.45; gear.add(nozzle);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.15, 0.5), darkM); box.position.set(sd * 0.27, 0.86, -0.05); box.rotation.x = -0.25; gear.add(box);
  }
  root.add(gear);
  player.gear = gear;
  const bladeM = toon('#eef4ff', { emissive: 0x334455 });
  player.blades = [];
  for (const nm of ['hand_l', 'hand_r']) { const b = player.bones[nm]; if (!b) continue; const bl = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.95).translate(0, 0, 0.5), bladeM); b.add(bl); player.blades.push(bl); }
  // animações: tira prefixo, corrige escala das que vieram em cm, remove movimento da raiz
  const clips = [];
  const fix = (clip, fromBase) => {
    clip.name = clip.name.replace(/^.*\|/, '');
    const rm = /_RM$/.test(clip.name);
    clip.tracks = clip.tracks.filter((t) => { const [node, prop] = t.name.split('.'); if (prop === 'scale') return false; if (!player.bones[node] || node === 'root') return false; if (prop === 'position' && node !== 'pelvis') return false; return true; });
    for (const t of clip.tracks) if (t.name === 'pelvis.position') { const v = t.values; if (fromBase) for (let i = 0; i < v.length; i++) v[i] *= 100; if (rm) { const x0 = v[0], y0 = v[1]; for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 1] = y0; } } }
    clips.push(clip);
  };
  hero.animations.forEach(c => fix(c, false)); base.animations.forEach(c => fix(c, true));
  const mixer = new THREE.AnimationMixer(root);
  for (const c of clips) player.actions[c.name] = mixer.clipAction(c);
  for (const nm of ['Jump_Land', 'Roll', 'Sword_Regular_A', 'Sword_Regular_B', 'Sword_Regular_C', 'NinjaJump_Land', 'Jump_Start', 'Hit_Knockback']) { const a = player.actions[nm]; if (a) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } }
  player.mixer = mixer;
  const holder = new THREE.Group(); holder.add(root); scene.add(holder);
  player.model = holder; player.inner = root;
  play('Idle_Loop', 0);
}
function play(name, fade = 0.18, speed = 1) {
  const a = player.actions[name]; if (!a) return;
  a.timeScale = speed;
  if (player.cur === name) return;
  const old = player.actions[player.cur];
  a.reset(); a.enabled = true; a.setEffectiveWeight(1);
  if (old) a.crossFadeFrom(old, fade, false);
  a.play(); player.cur = name;
}

// ---------------------------------------------------------------- entrada
const input = { f: 0, b: 0, l: 0, r: 0, jx: 0, jy: 0, jump: false, jumpEdge: false, gas: false, sprint: false };
let camYaw = Math.PI * 0.75, camPitch = -0.12, locked = false;
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.code;
  if (k === 'KeyW' || k === 'ArrowUp') input.f = 1; if (k === 'KeyS' || k === 'ArrowDown') input.b = 1;
  if (k === 'KeyA' || k === 'ArrowLeft') input.l = 1; if (k === 'KeyD' || k === 'ArrowRight') input.r = 1;
  if (k === 'Space') { input.jump = true; input.jumpEdge = true; e.preventDefault(); }
  if (k === 'ShiftLeft' || k === 'ShiftRight') input.sprint = true;
  if (k === 'KeyQ') fireHook(0); if (k === 'KeyE') fireHook(1);
  if (k === 'KeyR') respawn(); if (k === 'KeyH') $('tips').classList.toggle('hide');
});
addEventListener('keyup', (e) => {
  const k = e.code;
  if (k === 'KeyW' || k === 'ArrowUp') input.f = 0; if (k === 'KeyS' || k === 'ArrowDown') input.b = 0;
  if (k === 'KeyA' || k === 'ArrowLeft') input.l = 0; if (k === 'KeyD' || k === 'ArrowRight') input.r = 0;
  if (k === 'Space') input.jump = false;
  if (k === 'ShiftLeft' || k === 'ShiftRight') input.sprint = false;
  if (k === 'KeyQ') releaseHook(0); if (k === 'KeyE') releaseHook(1);
});
const cvs = renderer.domElement;
cvs.addEventListener('contextmenu', e => e.preventDefault());
cvs.addEventListener('mousedown', (e) => {
  if (TOUCH || !running) return;
  if (!locked) { cvs.requestPointerLock && cvs.requestPointerLock(); return; }
  if (e.button === 0) fireHook(0); if (e.button === 2) fireHook(1);
});
addEventListener('mouseup', (e) => { if (TOUCH) return; if (e.button === 0) releaseHook(0); if (e.button === 2) releaseHook(1); });
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === cvs; });
addEventListener('mousemove', (e) => { if (!locked) return; camYaw -= e.movementX * 0.0024; camPitch = clamp(camPitch - e.movementY * 0.0022, -1.35, 1.2); });

// toque
if (TOUCH) {
  const joy = $('joy'), K = $('joyK'); let jid = null, jc = null;
  joy.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; jid = t.identifier; const r = joy.getBoundingClientRect(); jc = [r.left + r.width / 2, r.top + r.height / 2]; e.preventDefault(); }, { passive: false });
  const look = {}; // id -> [x,y]
  addEventListener('touchmove', (e) => {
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
  btn('bHL', () => fireHook(0), () => releaseHook(0));
  btn('bHR', () => fireHook(1), () => releaseHook(1));
  btn('bGas', () => { input.gas = true; }, () => { input.gas = false; });
  btn('bJump', () => { input.jump = true; input.jumpEdge = true; }, () => { input.jump = false; });
  btn('bReset', () => respawn());
}

// ---------------------------------------------------------------- mira e ganchos
const ray = new THREE.Raycaster(); ray.far = 140;
const RANGE = 150;
const _fwd = V(), _right = V(), _up = V(), _tmp = V(), _tmp2 = V();
function camBasis() { camera.getWorldDirection(_fwd); _right.crossVectors(_fwd, camera.up).normalize(); _up.crossVectors(_right, _fwd).normalize(); }
function castFrom(o, d) { ray.set(o, d); ray.far = RANGE + camDist; const h = ray.intersectObjects(HOOK, false); for (const x of h) if (x.distance > camDist + 0.5) return x.point; return null; }
let aimPoint = null;
function findAim() {
  camBasis();
  let p = castFrom(camera.position, _fwd);
  if (p) return p;
  // ajuda na mira: procura em volta do centro
  const n = TOUCH ? 12 : 8, angs = TOUCH ? [0.05, 0.1, 0.16, 0.22] : [0.04, 0.08, 0.12];
  for (const a of angs) for (let i = 0; i < n; i++) {
    const t = i / n * Math.PI * 2;
    _tmp.copy(_fwd).addScaledVector(_right, Math.cos(t) * a).addScaledVector(_up, Math.sin(t) * a).normalize();
    p = castFrom(camera.position, _tmp); if (p) return p;
  }
  return null;
}
function hookOrigin(h, out) {
  const b = player.bones.pelvis; if (b) b.getWorldPosition(out); else out.copy(player.p).setY(player.p.y + 1);
  _tmp2.set(-Math.cos(player.yaw), 0, Math.sin(player.yaw)); // lado direito do boneco
  return out.addScaledVector(_tmp2, h.side * 0.3);
}
function fireHook(i) {
  if (!running) return;
  const h = hooks[i]; h.held = true;
  const aim = findAim();
  camBasis();
  hookOrigin(h, h.from);
  if (aim) {
    // cada gancho vai um pouco para o seu lado, como os dois cabos se abrindo
    _tmp.copy(aim).addScaledVector(_right, h.side * 1.4).sub(camera.position).normalize();
    const p2 = castFrom(camera.position, _tmp);
    h.target.copy(p2 && p2.distanceTo(aim) < 8 ? p2 : aim);
    h.state = 'fly'; h.miss = false;
  } else {
    h.target.copy(camera.position).addScaledVector(_fwd, RANGE * 0.8);
    h.state = 'fly'; h.miss = true;
  }
  h.head.copy(h.from); h.dir.subVectors(h.target, h.from).normalize(); h.travel = 0;
  h.rope.visible = h.headM.visible = true;
  sfx('shoot');
}
function releaseHook(i) {
  const h = hooks[i]; h.held = false;
  if (h.state === 'att' || h.state === 'fly') { h.state = 'back'; h.back = 0; }
}
function updateHooks(dt) {
  for (const h of hooks) {
    hookOrigin(h, h.from);
    if (h.state === 'fly') {
      const tot = h.from.distanceTo(h.target);
      h.travel += 260 * dt;
      if (h.travel >= tot) {
        h.head.copy(h.target);
        if (h.miss) { h.state = 'back'; h.back = 0; }
        else if (!h.held) { h.state = 'back'; h.back = 0; }
        else { h.state = 'att'; h.L = Math.min(tot, RANGE); sfx('clank'); shake = Math.max(shake, 0.15); }
      } else h.head.copy(h.from).addScaledVector(_tmp.subVectors(h.target, h.from).normalize(), h.travel);
    } else if (h.state === 'back') {
      h.back += dt * 5;
      h.head.lerp(h.from, Math.min(1, h.back));
      if (h.back >= 1 || h.head.distanceTo(h.from) < 1) { h.state = 'idle'; h.rope.visible = h.headM.visible = false; }
    } else if (h.state === 'att') h.head.copy(h.target);
    if (h.rope.visible) {
      const d = h.from.distanceTo(h.head);
      h.rope.position.copy(h.from); h.rope.lookAt(h.head); h.rope.scale.set(1, 1, Math.max(d, 0.01));
      h.headM.lookAt(_tmp.copy(h.head).add(_tmp2.subVectors(h.head, h.from)));
    }
  }
}

// ---------------------------------------------------------------- física
const G = 27, RUN = 9.5, SPRINT = 15, JUMP = 10.5;
let running = false, timeScale = 1, hitstop = 0, shake = 0, camDist = 6;
const _move = V(), _cf = V(), _cr = V();
function physics(dt) {
  const P = player, p = P.p, v = P.v;
  _cf.set(-Math.sin(camYaw), 0, -Math.cos(camYaw)); _cr.set(-_cf.z, 0, _cf.x);
  const mx = clamp(input.r - input.l + input.jx, -1, 1), mz = clamp(input.f - input.b + input.jy, -1, 1);
  _move.set(0, 0, 0).addScaledVector(_cf, mz).addScaledVector(_cr, mx); if (_move.lengthSq() > 1) _move.normalize();
  const att = hooks.filter(h => h.state === 'att');
  const gasOn = (input.gas || (input.jump && !P.grounded) || (input.sprint && att.length > 0)) && P.gas > 0;
  if (P.grounded && att.length === 0) {
    // embalo: quanto mais tempo correndo reto para a frente, mais rápido (até ~2,7x)
    const hsp = Math.hypot(v.x, v.z), ml = _move.length();
    const reto = hsp > 3 && ml > 0.5 ? (v.x * _move.x + v.z * _move.z) / (hsp * ml) : 0;
    if (ml > 0.5 && reto > 0.85) P.runB = Math.min(1, P.runB + dt / (input.sprint ? 2.6 : 3.8));
    else if (ml > 0.5 && reto > 0.4) P.runB = Math.max(0, P.runB - dt * 0.4);
    else P.runB = Math.max(0, P.runB - dt * (ml > 0.5 ? 1.5 : 2.5));
    const sp = (input.sprint ? SPRINT : RUN) * (1 + P.runB * 1.7);
    const tx = _move.x * sp, tz = _move.z * sp, k = 1 - Math.exp(-dt * (_move.lengthSq() > 0.01 ? (P.runB > 0.3 ? 5 : 12) : 9));
    v.x += (tx - v.x) * k; v.z += (tz - v.z) * k;
    if (input.jumpEdge) { v.y = JUMP; P.grounded = false; P.airT = 0; sfx('jump'); }
  } else {
    // controle no ar: ajuda a mirar a direção, mas não acelera sem parar
    const along = v.x * _move.x + v.z * _move.z;
    if (along < 16) v.addScaledVector(_move, 11 * dt);
  }
  input.jumpEdge = false;
  v.y -= G * dt;
  // ganchos: cabo com comprimento máximo que vai encolhendo (puxa e deixa balançar)
  if (att.length) {
    _tmp.set(0, 0, 0);
    for (const h of att) {
      _c.set(p.x, p.y + 1, p.z);
      _n.subVectors(h.target, _c); const d = _n.length(); _n.divideScalar(d || 1);
      const reel = gasOn ? 30 : 7;
      h.L = Math.max(1.5, Math.min(h.L, d) - reel * dt);
      v.addScaledVector(_n, (gasOn ? 26 : 9) * dt / att.length * (att.length > 1 ? 1.3 : 1));
      if (d > h.L) { const vr = v.dot(_n); if (vr < 0) v.addScaledVector(_n, -vr); p.addScaledVector(_n, Math.min(d - h.L, 30 * dt)); }
      _tmp.add(_n);
      if (d < 2.6) { h.state = 'back'; h.back = 0; v.addScaledVector(_n, -2); v.y += 4; }
    }
    if (gasOn) { _tmp.normalize(); v.addScaledVector(_fwd, 8 * dt); }
  } else if (gasOn && !P.grounded) {
    camBasis();
    _tmp.copy(_fwd); _tmp.y = Math.max(_tmp.y, -0.2); _tmp.y += 0.35; _tmp.normalize();
    v.addScaledVector(_tmp, 34 * dt);
  }
  if (gasOn && !P.grounded) { P.gas = Math.max(0, P.gas - 13 * dt); P.gasFx = true; } else P.gasFx = false;
  if (P.grounded) P.gas = Math.min(100, P.gas + 40 * dt); else P.gas = Math.min(100, P.gas + 2.5 * dt);
  // atrito do ar e limite
  if (!P.grounded) { const sp = v.length(); v.multiplyScalar(1 - (0.03 + sp * 0.0012) * dt); if (sp > 85) v.multiplyScalar(85 / sp); }
  const vyBefore = v.y;
  p.addScaledVector(v, dt);
  const wasG = P.grounded;
  P.grounded = collide(p, v);
  if (P.grounded && !wasG) {
    if (vyBefore < -14 || P.airT > 0.6) { const hs = Math.hypot(v.x, v.z); P.landT = hs > 11 ? 0.75 : 0.35; P.landRoll = hs > 11; sfx('land'); if (vyBefore < -25) shake = Math.max(shake, 0.25); }
  }
  if (!P.grounded) P.airT += dt; else P.airT = 0;
  if (p.y < -150) respawn();
}

// balões e anéis
let popped = 0, t0 = 0, tEnd = 0, combo = 0, comboT = 0;
const shards = [];
function popBalloon(b, i) {
  b.alive = false; popped++;
  const [m, o] = scene.userData.bal; const m4 = new THREE.Matrix4().makeScale(0, 0, 0); m.setMatrixAt(i, m4); o.setMatrixAt(i, m4); m.instanceMatrix.needsUpdate = o.instanceMatrix.needsUpdate = true;
  player.gas = Math.min(100, player.gas + 20);
  combo = comboT > 0 ? combo + 1 : 1; comboT = 3.2;
  const c = $('combo'); c.textContent = combo > 1 ? `CORTE x${combo}` : 'CORTE!'; c.style.opacity = 1;
  hitstop = 0.07; shake = Math.max(shake, 0.2);
  player.slashT = 0.45; player.slashN = (player.slashN + 1) % 3;
  burst(b.c, b.hue);
  sfx('pop');
  $('bal').textContent = `${popped}/${BALLOONS.length}`;
  if (popped >= BALLOONS.length) finish();
}
const shardMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.35), new THREE.MeshBasicMaterial({ color: 0xffffff }), 160);
shardMesh.frustumCulled = false; scene.add(shardMesh);
const puffMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.12, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false }), 90);
puffMesh.frustumCulled = false; scene.add(puffMesh);
const puffs = [];
function burst(c, hue) { const col = new THREE.Color().setHSL(hue, 0.9, 0.6); for (let i = 0; i < 26; i++) shards.push({ p: c.clone(), v: new THREE.Vector3(rr(-1, 1), rr(-0.6, 1.2), rr(-1, 1)).normalize().multiplyScalar(rr(6, 18)), t: rr(0.5, 0.9), col, r: rr(0, 6) }); while (shards.length > 160) shards.shift(); }
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = V(), _e = new THREE.Euler();
function updateFx(dt) {
  shards.forEach((s) => { s.t -= dt; s.v.y -= 20 * dt; s.p.addScaledVector(s.v, dt); s.r += dt * 9; });
  for (let i = shards.length - 1; i >= 0; i--) if (shards[i].t <= 0) shards.splice(i, 1);
  for (let i = 0; i < 160; i++) { const s = shards[i]; if (s) { _q.setFromEuler(_e.set(s.r, s.r * 1.3, 0)); _s.setScalar(Math.min(1, s.t * 2)); _m4.compose(s.p, _q, _s); shardMesh.setColorAt(i, s.col); } else _m4.makeScale(0, 0, 0); shardMesh.setMatrixAt(i, _m4); }
  shardMesh.instanceMatrix.needsUpdate = true; if (shardMesh.instanceColor) shardMesh.instanceColor.needsUpdate = true;
  // fumaça de gás
  if (player.gasFx && player.bones.pelvis) { for (let k = 0; k < 2; k++) { player.bones.pelvis.getWorldPosition(_tmp); puffs.push({ p: _tmp.clone().addScaledVector(player.v, -0.03).add(new THREE.Vector3(rr(-0.2, 0.2), rr(-0.3, 0), rr(-0.2, 0.2))), v: player.v.clone().multiplyScalar(0.6).add(new THREE.Vector3(rr(-1.5, 1.5), rr(-1.5, 0.5), rr(-1.5, 1.5))), t: 0.5 }); } }
  while (puffs.length > 90) puffs.shift();
  for (let i = puffs.length - 1; i >= 0; i--) { const u = puffs[i]; u.t -= dt; if (u.t <= 0) { puffs.splice(i, 1); continue; } u.p.addScaledVector(u.v, dt); }
  for (let i = 0; i < 90; i++) { const u = puffs[i]; if (u) { _s.setScalar(1 + (0.5 - u.t) * 6); _m4.compose(u.p, _q.identity(), _s); } else _m4.makeScale(0, 0, 0); puffMesh.setMatrixAt(i, _m4); }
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
    const d = b.c.distanceTo(_c);
    if (d < 3.2 + Math.min(sp * 0.03, 1.5)) popBalloon(b, i);
  });
  m.instanceMatrix.needsUpdate = o.instanceMatrix.needsUpdate = true;
  for (const r of RINGS) {
    r.mesh.rotateZ(dt * 0.8); r.cool -= dt;
    if (r.cool <= 0 && r.c.distanceTo(_c) < 7.2) {
      const side = _tmp.subVectors(_c, r.c).dot(r.n);
      if (Math.abs(side) < 3) { const dir = player.v.dot(r.n) >= 0 ? 1 : -1; player.v.addScaledVector(r.n, dir * 26); player.v.y += 3; player.gas = Math.min(100, player.gas + 25); r.cool = 1.5; shake = Math.max(shake, 0.18); sfx('ring'); flashMsg('IMPULSO!'); }
    }
  }
  if (comboT > 0) { comboT -= dt; if (comboT <= 0) { $('combo').style.opacity = 0; combo = 0; } }
}
let msgT = 0; function flashMsg(t) { const m = $('msg'); m.textContent = t; m.style.opacity = 1; msgT = 1.2; }

// ---------------------------------------------------------------- animação do boneco
function animate(dt) {
  const P = player; if (!P.model) return;
  const hs = Math.hypot(P.v.x, P.v.z), sp = P.v.length();
  const att = hooks.some(h => h.state === 'att');
  // virar
  let wantYaw = P.yaw;
  if (P.grounded && hs > 0.6) wantYaw = Math.atan2(P.v.x, P.v.z);
  else if (!P.grounded && hs > 2.5) wantYaw = Math.atan2(P.v.x, P.v.z);
  let dy = wantYaw - P.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
  const turn = dy * (1 - Math.exp(-dt * (P.grounded ? 14 : 7)));
  P.yaw += turn;
  // inclinar no ar (para a frente na velocidade e de lado nas curvas)
  const wantLean = P.grounded ? 0 : clamp(Math.atan2(-P.v.y, Math.max(hs, 1)) * 0.6 + (sp > 20 ? 0.35 : 0), -0.6, 1.0);
  P.lean += (wantLean - P.lean) * (1 - Math.exp(-dt * 6));
  const wantBank = P.grounded ? 0 : clamp(-turn / Math.max(dt, 1e-3) * 0.12, -0.7, 0.7);
  P.bank += (wantBank - P.bank) * (1 - Math.exp(-dt * 5));
  P.model.position.copy(P.p);
  P.model.rotation.set(0, 0, 0); P.model.rotateY(P.yaw); P.model.rotateZ(-P.bank); P.model.rotateX(P.lean);
  // escolher animação
  if (P.slashT > 0) { P.slashT -= dt; play(['Sword_Regular_A', 'Sword_Regular_B', 'Sword_Regular_C'][P.slashN], 0.08, 1.6); }
  else if (P.landT > 0) { P.landT -= dt; play(P.landRoll ? 'Roll' : 'Jump_Land', 0.1, P.landRoll ? 1.25 : 1.4); }
  else if (P.grounded) {
    if (hs < 0.7) play('Idle_Loop'); else if (hs < 11) play('Jog_Fwd_Loop', 0.2, clamp(hs / 7, 0.7, 1.5)); else play('Sprint_Loop', 0.2, clamp(hs / 13, 0.8, 1.9));
  } else if (att || P.gasFx || sp > 18) play('NinjaJump_Idle_Loop', 0.25);
  else play('Jump_Loop', 0.25);
  P.mixer.update(dt);
}

// ---------------------------------------------------------------- câmera
const camTarget = V(), _cp = V();
let camInit = false;
function updateCamera(dt) {
  const P = player, sp = P.v.length();
  _tmp.set(P.p.x, P.p.y + 1.55, P.p.z);
  if (!camInit) { camTarget.copy(_tmp); camInit = true; }
  camTarget.lerp(_tmp, 1 - Math.exp(-dt * 22));
  const wantD = 5.2 + clamp(sp * 0.045, 0, 3.6);
  camDist += (wantD - camDist) * (1 - Math.exp(-dt * 3));
  const cp = Math.cos(camPitch);
  _fwd.set(-Math.sin(camYaw) * cp, Math.sin(camPitch), -Math.cos(camYaw) * cp);
  _cp.copy(camTarget).addScaledVector(_fwd, -camDist);
  _right.set(Math.cos(camYaw), 0, -Math.sin(camYaw)); _cp.addScaledVector(_right, 0.55);
  // não deixar a câmera entrar no chão das ilhas
  for (const I of ISL) { const y = islandTop(I, _cp.x, _cp.z); if (y != null && _cp.y < y + 0.6 && _cp.y > y - 8) _cp.y = y + 0.6; }
  camera.position.copy(_cp);
  if (shake > 0) { shake = Math.max(0, shake - dt); const k = shake * 0.6; camera.position.x += (Math.random() - 0.5) * k; camera.position.y += (Math.random() - 0.5) * k; }
  camera.lookAt(_tmp.copy(camTarget).addScaledVector(_right, 0.55).addScaledVector(_fwd, 4));
  const fov = 70 + clamp((sp - 12) * 0.45, 0, 24);
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * 4)); camera.updateProjectionMatrix(); }
  // sombra acompanha o jogador
  sun.position.copy(P.p).addScaledVector(SUN_DIR, 120); sun.target.position.copy(P.p);
  scene.userData.sky.position.copy(camera.position);
}

// linhas de velocidade
const SL = 70;
const slGeo = new THREE.BufferGeometry(); slGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(SL * 6), 3));
const slMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
const speedLines = new THREE.LineSegments(slGeo, slMat); speedLines.frustumCulled = false; camera.add(speedLines); scene.add(camera);
const slData = Array.from({ length: SL }, () => ({ a: R() * 6.28, r: rr(2.5, 6), z: rr(-40, -2), len: rr(2, 6) }));
function updateSpeedLines(dt) {
  const sp = player.v.length(); const k = clamp((sp - 24) / 40, 0, 0.55);
  slMat.opacity += (k - slMat.opacity) * (1 - Math.exp(-dt * 6)); speedLines.visible = slMat.opacity > 0.02;
  if (!speedLines.visible) return;
  const arr = slGeo.attributes.position.array;
  slData.forEach((s, i) => { s.z += sp * dt * 1.4; if (s.z > 1) { s.z = rr(-45, -20); s.a = R() * 6.28; s.r = rr(2.5, 6); } const x = Math.cos(s.a) * s.r, y = Math.sin(s.a) * s.r * 0.65; arr.set([x, y, s.z, x, y, s.z - s.len * (0.5 + sp / 60)], i * 6); });
  slGeo.attributes.position.needsUpdate = true;
}

// ---------------------------------------------------------------- som (gerado, sem arquivos)
let AC = null, windG = null, gasG = null;
function audioInit() {
  if (AC) return; try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  const len = AC.sampleRate * 2, buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  AC.noise = buf;
  const loop = (freq, q) => { const s = AC.createBufferSource(); s.buffer = buf; s.loop = true; const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; const g = AC.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(AC.destination); s.start(); return g; };
  windG = loop(500, 0.6); gasG = loop(2400, 0.9);
}
function sfx(k) {
  if (!AC) return; const t = AC.currentTime;
  const tone = (f0, f1, dur, vol, type = 'sine') => { const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur); };
  const noise = (freq, dur, vol) => { const s = AC.createBufferSource(); s.buffer = AC.noise; const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; const g = AC.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f).connect(g).connect(AC.destination); s.start(t, Math.random()); s.stop(t + dur); };
  if (k === 'shoot') { noise(3000, 0.18, 0.35); tone(900, 300, 0.12, 0.08, 'square'); }
  if (k === 'clank') { tone(420, 120, 0.12, 0.25, 'triangle'); noise(1400, 0.08, 0.3); }
  if (k === 'pop') { tone(700, 90, 0.25, 0.35); noise(5000, 0.15, 0.25); tone(1800, 2600, 0.12, 0.08, 'sawtooth'); }
  if (k === 'jump') noise(900, 0.12, 0.15);
  if (k === 'land') { tone(160, 60, 0.18, 0.3); noise(400, 0.15, 0.2); }
  if (k === 'ring') { tone(500, 1500, 0.35, 0.2, 'triangle'); tone(750, 2200, 0.35, 0.12); }
}
function updateAudio() {
  if (!AC) return; const sp = player.v.length();
  windG.gain.setTargetAtTime(clamp((sp - 6) / 70, 0, 0.5), AC.currentTime, 0.1);
  gasG.gain.setTargetAtTime(player.gasFx ? 0.22 : 0, AC.currentTime, 0.04);
}

// ---------------------------------------------------------------- jogo
function respawn() {
  const f = $('fade'); f.style.opacity = 0.9; setTimeout(() => (f.style.opacity = 0), 250);
  player.p.copy(SPAWN); player.v.set(0, 0, 0); player.gas = 100;
  hooks.forEach(h => { h.state = 'idle'; h.held = false; h.rope.visible = h.headM.visible = false; });
  camYaw = Math.PI * 0.75; camPitch = -0.12;
}
function finish() {
  tEnd = performance.now(); const s = (tEnd - t0) / 1000;
  const best = +(localStorage.getItem('cp_best') || 0);
  const nb = !best || s < best; if (nb) localStorage.setItem('cp_best', s.toFixed(1));
  $('endT').textContent = 'TEMPO ' + fmt(s);
  $('endS').textContent = nb ? 'Novo recorde neste aparelho!' : 'Recorde: ' + fmt(best);
  setTimeout(() => { $('end').classList.remove('hide'); document.exitPointerLock && document.exitPointerLock(); }, 900);
}
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
$('again').onclick = () => { location.reload(); };

let last = performance.now(), fpsN = 0, fpsT = 0, aimTick = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min((now - last) / 1000, 0.05); last = now;
  fpsN++; fpsT += dt; if (fpsT >= 0.5) { $('fps').textContent = Math.round(fpsN / fpsT) + ' FPS'; fpsN = 0; fpsT = 0; }
  if (running) {
    if (hitstop > 0) { hitstop -= dt; dt *= 0.15; }
    const steps = Math.ceil(dt / (1 / 120)), h = dt / steps;
    for (let i = 0; i < steps; i++) physics(h);
    updateHooks(dt);
    updateWorld(dt, now / 1000);
    animate(dt);
    updateCamera(dt);
    updateSpeedLines(dt);
    updateFx(dt);
    updateAudio();
    if (++aimTick % 3 === 0) { aimPoint = findAim(); $('cross').classList.toggle('ok', !!aimPoint); }
    $('cL').classList.toggle('on', hooks[0].state === 'att'); $('cR').classList.toggle('on', hooks[1].state === 'att');
    const g = Math.round(player.gas); $('gasFill').style.width = g + '%'; $('gasFill').classList.toggle('low', g < 25); $('gasPct').textContent = g;
    $('spd').textContent = Math.round(player.v.length() * 3.6);
    if (!tEnd) $('tm').textContent = fmt((performance.now() - t0) / 1000);
    if (msgT > 0) { msgT -= dt; if (msgT <= 0) $('msg').style.opacity = 0; }
    scene.userData.sea.material.uniforms.t.value = now / 1000;
  }
  renderer.render(scene, camera);
}

// início
document.querySelectorAll('.q button').forEach(b => b.onclick = () => { QUALITY = +b.dataset.q; localStorage.setItem('cp_q', QUALITY); applyQuality(); });
buildWorld();
applyQuality();
player.p.copy(SPAWN);
updateCamera(0.016);
requestAnimationFrame(frame);
loadHero().then(() => {
  $('load').textContent = '';
  animate(0.016);
}).catch((e) => { $('load').textContent = 'Erro ao carregar o boneco: ' + e.message; console.error(e); });
$('play').onclick = () => {
  if (!player.model) return;
  audioInit();
  $('menu').classList.add('hide'); $('hud').classList.remove('hide'); if (TOUCH) $('touch').classList.remove('hide');
  running = true; t0 = performance.now(); last = performance.now();
  $('bal').textContent = `0/${BALLOONS.length}`;
  if (!TOUCH) { cvs.requestPointerLock && cvs.requestPointerLock(); setTimeout(() => $('tips').classList.add('hide'), 25000); }
  if (TOUCH && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
};

// para testes automáticos
window.CP = { player, hooks, fireHook, releaseHook, input, respawn, BALLOONS, ISL, RINGS, scene, camera, renderer,
  setCam: (y, p) => { camYaw = y; camPitch = p; }, get running() { return running; }, findAim };
