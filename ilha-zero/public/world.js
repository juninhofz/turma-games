/* ILHA ZERO — gerador do mapa.
 * Gera sempre a mesma ilha a partir da semente (servidor e navegadores chegam no mesmo mapa).
 * Ilha de 2 km x 2 km: montanhas ao norte, lago e rio no meio, estradas, pontes e 11 lugares com construções.
 * Coordenadas: x para leste, z para o sul (norte = z negativo), y para cima. 1 unidade = 1 metro.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WORLD = factory();
})(this, function () {
  'use strict';
  const SIZE = 2048, HALF = 1024, STEP = 4, N = SIZE / STEP + 1;

  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function makeNoise(seed) {
    const r = rng(seed), perm = [];
    for (let i = 0; i < 256; i++) perm[i] = i;
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
    const p = new Uint8Array(512);
    for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
    const GX = [1, -1, 1, -1, 1.41, -1.41, 0, 0], GY = [1, 1, -1, -1, 0, 0, 1.41, -1.41];
    const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;
    return function (x, y) {
      const s = (x + y) * F2, i = Math.floor(x + s), j = Math.floor(y + s), t = (i + j) * G2;
      const x0 = x - (i - t), y0 = y - (j - t);
      const i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
      const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
      const ii = i & 255, jj = j & 255;
      let n = 0, g;
      let t0 = 0.5 - x0 * x0 - y0 * y0;
      if (t0 > 0) { g = p[ii + p[jj]] & 7; t0 *= t0; n += t0 * t0 * (GX[g] * x0 + GY[g] * y0); }
      let t1 = 0.5 - x1 * x1 - y1 * y1;
      if (t1 > 0) { g = p[ii + i1 + p[jj + j1]] & 7; t1 *= t1; n += t1 * t1 * (GX[g] * x1 + GY[g] * y1); }
      let t2 = 0.5 - x2 * x2 - y2 * y2;
      if (t2 > 0) { g = p[ii + 1 + p[jj + 1]] & 7; t2 *= t2; n += t2 * t2 * (GX[g] * x2 + GY[g] * y2); }
      return 70 * n;
    };
  }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  function smooth(e0, e1, x) { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }
  function segDist(px, pz, ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    let t = l2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0; t = clamp(t, 0, 1);
    const qx = ax + dx * t - px, qz = az + dz * t - pz;
    return Math.sqrt(qx * qx + qz * qz);
  }
  function polyDist(px, pz, pts) {
    let d = 1e9;
    for (let i = 0; i < pts.length - 1; i++) { const v = segDist(px, pz, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]); if (v < d) d = v; }
    return d;
  }

  // ---------- cores (sRGB) ----------
  const COL = {
    sand: [0.85, 0.78, 0.57], wetSand: [0.66, 0.6, 0.45], grass: [0.42, 0.6, 0.26], grass2: [0.5, 0.64, 0.28], forest: [0.3, 0.46, 0.2],
    dry: [0.64, 0.62, 0.36], rock: [0.53, 0.51, 0.47], rock2: [0.42, 0.4, 0.37], snow: [0.94, 0.95, 0.97], dirt: [0.52, 0.42, 0.3],
    pave: [0.6, 0.59, 0.55], gravel: [0.56, 0.52, 0.44], field1: [0.8, 0.68, 0.32], field2: [0.47, 0.62, 0.22], field3: [0.5, 0.38, 0.26]
  };
  const PLASTER = [0xe8dcc4, 0xd9c7a6, 0xc9d2d6, 0xe3c8b0, 0xb9c7a3, 0xefe6d8, 0xd6b49a, 0xcfd9e6, 0xe6d3a3];
  const ROOFS = [0x8c3b2e, 0x5b5f66, 0x3f4a55, 0x7a4a32, 0x9a5a3a];
  const CONT = [0xb8432f, 0x2f6fb8, 0x3c8f4a, 0xd49a2a, 0x7a3fa0, 0xc9c9c9, 0x2b8f8f];

  function generate(seed) {
    seed = seed || 1907;
    const R = rng(seed * 3 + 1);
    const n1 = makeNoise(seed), n2 = makeNoise(seed + 11), n3 = makeNoise(seed + 23), n4 = makeNoise(seed + 37), n5 = makeNoise(seed + 53);
    const fbm = (nz, x, y, o) => { let s = 0, a = 0.5, f = 1, nm = 0; for (let i = 0; i < o; i++) { s += a * nz(x * f, y * f); nm += a; a *= 0.5; f *= 2.03; } return s / nm; };
    const ridged = (nz, x, y, o) => { let s = 0, a = 0.5, f = 1, nm = 0; for (let i = 0; i < o; i++) { let v = 1 - Math.abs(nz(x * f, y * f)); v *= v; s += a * v; nm += a; a *= 0.5; f *= 2.1; } return s / nm; };
    const coastR = (x, z) => { const ang = Math.atan2(z, x); return 850 + 85 * n2(Math.cos(ang) * 1.4 + 3.1, Math.sin(ang) * 1.4 - 1.7) + 45 * n3(x / 170, z / 170); };
    function rawH(x, z) {
      const r = Math.hypot(x, z), cr = coastR(x, z);
      const c = smooth(cr + 30, cr - 100, r);
      let land = 4 + 8 * (fbm(n1, x / 420, z / 420, 4) * 0.5 + 0.5);
      land += 15 * Math.max(0, fbm(n1, x / 240 + 7.3, z / 240 - 3.1, 4));
      const mm = smooth(-170, -600, z) * (1 - smooth(520, 820, Math.abs(x)));
      if (mm > 0) land += mm * (25 + 170 * ridged(n4, x / 330, z / 330, 5) * (0.55 + 0.45 * smooth(-380, -800, z)));
      return lerp(-24, land, c);
    }

    const H = new Float32Array(N * N);
    const gx = (i) => -HALF + i * STEP;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = rawH(gx(i), gx(j));
    function sampleH(x, z) {
      const fx = clamp((x + HALF) / STEP, 0, N - 1.001), fz = clamp((z + HALF) / STEP, 0, N - 1.001);
      const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * N + i;
      return lerp(lerp(H[k], H[k + 1], u), lerp(H[k + N], H[k + N + 1], u), v);
    }
    // aplica f(x,z,h)->h só nas células dentro do retângulo
    function forArea(x0, z0, x1, z1, f) {
      const i0 = clamp(Math.floor((x0 + HALF) / STEP), 0, N - 1), i1 = clamp(Math.ceil((x1 + HALF) / STEP), 0, N - 1);
      const j0 = clamp(Math.floor((z0 + HALF) / STEP), 0, N - 1), j1 = clamp(Math.ceil((z1 + HALF) / STEP), 0, N - 1);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * N + i; H[k] = f(gx(i), gx(j), H[k], k); }
    }
    function coastPoint(ang, inland) {
      for (let r = 300; r < 1020; r += 2) {
        const x = Math.cos(ang) * r, z = Math.sin(ang) * r;
        if (rawH(x, z) < 0.6) return { x: Math.cos(ang) * (r - inland), z: Math.sin(ang) * (r - inland), cx: x, cz: z };
      }
      return { x: Math.cos(ang) * 700, z: Math.sin(ang) * 700, cx: Math.cos(ang) * 760, cz: Math.sin(ang) * 760 };
    }

    // ---------- lugares ----------
    const vila = coastPoint(Math.atan2(660, -110), 58);
    const porto = coastPoint(Math.atan2(90, 720), 75);
    const P = {
      cidade: { name: 'Cidade Nova', x: 180, z: 10, rect: [30, -110, 330, 130], blend: 70, minT: 4 },
      usina: { name: 'Usina Velha', x: 340, z: -185, r: 85, blend: 55 },
      pedreira: { name: 'Pedreira', x: 480, z: -440, r: 80, blend: 50 },
      porto: { name: 'Porto Ferro', x: porto.x, z: porto.z, r: 100, blend: 50, T: 3.2, coast: porto },
      aero: { name: 'Aeródromo', x: 460, z: 410, rect: [280, 360, 640, 462], blend: 60 },
      vila: { name: 'Vila do Pescador', x: vila.x, z: vila.z, r: 72, blend: 40, T: 2.8, coast: vila },
      fazenda: { name: 'Fazenda Sol', x: -430, z: 400, r: 125, blend: 60 },
      base: { name: 'Base Militar', x: -620, z: -40, rect: [-700, -130, -540, 50], blend: 60 },
      cabanas: { name: 'Cabanas do Lago', x: -335, z: -175, r: 55, blend: 40 },
      ruinas: { name: 'Ruínas do Forte', x: -420, z: -390, r: 50, blend: 35, hill: 30 },
      pico: { name: 'Pico Gelado', x: 0, z: -700, r: 16, blend: 26 }
    };
    // pico: ponto mais alto ao norte
    { let best = -1e9; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = gx(i), z = gx(j); if (z < -450 && z > -900 && Math.abs(x) < 520 && H[j * N + i] > best) { best = H[j * N + i]; P.pico.x = x; P.pico.z = z; } } P.pico.T = best - 3; }
    for (const id in P) P[id].id = id;
    function placeDist(p, x, z) {
      if (p.rect) {
        const cx = (p.rect[0] + p.rect[2]) / 2, cz = (p.rect[1] + p.rect[3]) / 2, hx = (p.rect[2] - p.rect[0]) / 2, hz = (p.rect[3] - p.rect[1]) / 2;
        const dx = Math.abs(x - cx) - hx, dz = Math.abs(z - cz) - hz;
        return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0);
      }
      return Math.hypot(x - p.x, z - p.z) - p.r;
    }
    // morro das ruínas
    { const p = P.ruinas; forArea(p.x - 200, p.z - 200, p.x + 200, p.z + 200, (x, z, h) => h + p.hill * Math.exp(-((x - p.x) ** 2 + (z - p.z) ** 2) / (75 * 75))); }
    // aplaina os lugares
    for (const id in P) {
      const p = P[id];
      if (p.T == null) {
        let s = 0, c = 0;
        for (let k = 0; k < 60; k++) {
          let x, z;
          if (p.rect) { x = lerp(p.rect[0], p.rect[2], R()); z = lerp(p.rect[1], p.rect[3], R()); } else { const a = R() * 6.283, rr = Math.sqrt(R()) * p.r; x = p.x + Math.cos(a) * rr; z = p.z + Math.sin(a) * rr; }
          s += sampleH(x, z); c++;
        }
        p.T = Math.max(p.minT || 3, s / c);
      }
      const ext = (p.rect ? Math.max(p.rect[2] - p.rect[0], p.rect[3] - p.rect[1]) / 2 : p.r) + p.blend + 10;
      forArea(p.x - ext - 200, p.z - ext - 200, p.x + ext + 200, p.z + ext + 200, (x, z, h) => {
        const d = placeDist(p, x, z);
        if (d > p.blend) return h;
        return lerp(p.T, h, smooth(0, p.blend, d));
      });
    }
    // lago e rio (no nível do mar: a água do oceano preenche)
    const LAKE = { x: -170, z: -128, r: 95 };
    const RIVER = [[-112, -66], [-60, 40], [-82, 160], [0, 262], [90, 330], [122, 452], [220, 562], [262, 700], [330, 910]];
    forArea(-560, -440, 500, 1020, (x, z, h) => {
      const a = Math.atan2(z - LAKE.z, x - LAKE.x);
      const dl = Math.hypot(x - LAKE.x, z - LAKE.z) / (LAKE.r * (1 + 0.22 * n3(Math.cos(a) + 4, Math.sin(a) + 4)));
      if (dl < 1.45) h = lerp(-4.5, h, smooth(0.82, 1.45, dl));
      const dr = polyDist(x, z, RIVER) + 5 * n5(x / 40, z / 40);
      if (dr < 170) {
        h = lerp(Math.min(h, 2.5 + (h - 2.5) * 0.35), h, smooth(20, 170, dr));
        h = lerp(-3.2, h, smooth(8, 34, dr));
      }
      return h;
    });
    // pedreira: degraus escavados
    { const p = P.pedreira; forArea(p.x - 70, p.z - 70, p.x + 70, p.z + 70, (x, z, h) => { const d = Math.hypot(x - p.x, z - p.z); if (d > 52) return h; const depth = Math.floor((1 - d / 52) * 4.999) * 3.6; return Math.min(h, p.T - depth); }); }

    // ---------- estradas ----------
    const roads = [];
    const RW = { main: 4.5, dirt: 3, street: 5, runway: 15 };
    function roadLine(type, ctrl, opt) {
      // subdivide com curvinhas e suaviza
      const pts = [];
      for (let c = 0; c < ctrl.length - 1; c++) {
        const [ax, az] = ctrl[c], [bx, bz] = ctrl[c + 1];
        const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 55)), px = -(bz - az) / L, pz = (bx - ax) / L;
        for (let k = 0; k < n; k++) {
          const t = k / n, tg = c === 0 && k === 0 ? 0 : 1;
          const amp = opt && opt.straight ? 0 : 16 * tg * Math.sin(Math.PI * Math.min(1, (c + t) / (ctrl.length - 1)) * 1) ;
          const o = amp * n2(ax / 90 + t * L / 90 + c * 3.3, az / 90 + 1.7);
          pts.push([ax + (bx - ax) * t + px * o, az + (bz - az) * t + pz * o]);
        }
      }
      pts.push(ctrl[ctrl.length - 1].slice());
      // Catmull-Rom a cada ~3 m
      const S = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
        const L = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), n = Math.max(1, Math.round(L / 3));
        for (let k = 0; k < n; k++) {
          const t = k / n, t2 = t * t, t3 = t2 * t;
          const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
          S.push({ x: f(p0[0], p1[0], p2[0], p3[0]), z: f(p0[1], p1[1], p2[1], p3[1]) });
        }
      }
      S.push({ x: pts[pts.length - 1][0], z: pts[pts.length - 1][1] });
      return { type, w: RW[type], s: S };
    }
    const at = (id) => [P[id].x, P[id].z];
    const ROADS = [
      ['main', [at('cidade'), at('usina')]],
      ['main', [at('usina'), at('pedreira')]],
      ['main', [at('cidade'), [450, 50], at('porto')]],
      ['main', [at('cidade'), [330, 250], at('aero')]],
      ['main', [at('aero'), [640, 300], at('porto')]],
      ['main', [at('cidade'), [60, 300], [-40, 470], at('vila')]],
      ['main', [at('vila'), [-280, 560], at('fazenda')]],
      ['main', [at('fazenda'), [-610, 210], at('base')]],
      ['main', [at('base'), [-480, -105], at('cabanas')]],
      ['dirt', [at('cabanas'), at('ruinas')]],
      ['main', [at('cabanas'), [-230, 5], [-20, 30], at('cidade')]],
      ['dirt', [at('pedreira'), [300, -560], [120, -640], at('pico')]],
      ['dirt', [at('fazenda'), [-200, 330], [-120, 210], [-82, 70]]]
    ];
    for (const [t, c] of ROADS) roads.push(roadLine(t, c));
    // corta as estradas dentro da cidade (lá tem as ruas próprias) e no aeródromo
    const insideRect = (r, x, z, m) => x > r[0] - m && x < r[2] + m && z > r[1] - m && z < r[3] + m;
    for (const rd of roads) rd.s = rd.s.filter((p) => !insideRect(P.cidade.rect, p.x, p.z, -2) && !insideRect(P.aero.rect, p.x, p.z, -12));
    // altura de cada ponto: terreno suavizado, com ponte onde passa água
    const bridges = [];
    for (const rd of roads) {
      const S = rd.s, n = S.length;
      for (const p of S) { p.t = sampleH(p.x, p.z); p.wet = p.t < 1.3 || polyDist(p.x, p.z, RIVER) < 24; }
      const sm = S.map((p, i) => { let s = 0, c = 0; for (let k = -9; k <= 9; k++) { const q = S[clamp(i + k, 0, n - 1)]; if (!q.wet) { s += q.t; c++; } } return c ? s / c : 3; });
      for (let i = 0; i < n; i++) S[i].h = Math.max(1.6, sm[i]);
      // pontes
      let i = 0;
      while (i < n) {
        if (!S[i].wet) { i++; continue; }
        let a = i; while (i < n && S[i].wet) i++;
        let b = Math.min(n - 1, i + 2); a = Math.max(0, a - 2);
        const ha = Math.max(3, S[a].h), hb = Math.max(3, S[b].h);
        for (let k = a; k <= b; k++) { S[k].h = lerp(ha, hb, (k - a) / Math.max(1, b - a)); S[k].bridge = 1; }
        bridges.push({ w: rd.w, s: S.slice(a, b + 1).map((p) => ({ x: p.x, z: p.z, h: p.h })) });
      }
    }
    // ruas da cidade
    const C = P.cidade, XS = [30, 90, 150, 210, 270, 330], ZS = [-110, -50, 10, 70, 130];
    const street = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 3), s = []; for (let k = 0; k <= n; k++) s.push({ x: lerp(x0, x1, k / n), z: lerp(z0, z1, k / n), h: C.T }); roads.push({ type: 'street', w: RW.street, s, axis: x0 === x1 ? 'z' : 'x' }); };
    for (const x of XS) street(x, ZS[0] - 5, x, ZS[ZS.length - 1] + 5);
    for (const z of ZS) street(XS[0] - 5, z, XS[XS.length - 1] + 5, z);
    // pista do aeródromo
    { const A = P.aero, s = []; for (let x = 300; x <= 620; x += 4) s.push({ x, z: 430, h: A.T }); roads.push({ type: 'runway', w: RW.runway, s, axis: 'x' }); }
    // carimba as estradas no terreno
    const roadW = new Float32Array(N * N), roadT = new Float32Array(N * N), roadM = new Uint8Array(N * N);
    for (const rd of roads) {
      const hw = rd.w;
      for (const p of rd.s) {
        if (p.bridge) continue;
        const ext = hw + 10;
        const i0 = clamp(Math.floor((p.x - ext + HALF) / STEP), 0, N - 1), i1 = clamp(Math.ceil((p.x + ext + HALF) / STEP), 0, N - 1);
        const j0 = clamp(Math.floor((p.z - ext + HALF) / STEP), 0, N - 1), j1 = clamp(Math.ceil((p.z + ext + HALF) / STEP), 0, N - 1);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const k = j * N + i, d = Math.hypot(gx(i) - p.x, gx(j) - p.z);
          const w = 1 - smooth(hw + 1, hw + 10, d);
          if (w > roadW[k]) { roadW[k] = w; roadT[k] = p.h; }
          const m = Math.round(255 * (1 - smooth(hw - 0.5, hw + 3, d)));
          if (m > roadM[k]) roadM[k] = m;
        }
      }
    }
    for (let k = 0; k < N * N; k++) if (roadW[k] > 0) H[k] = lerp(H[k], roadT[k], roadW[k]);
    // índice rápido de pontos de estrada (para não construir em cima)
    const RG = new Map(), RCELL = 24;
    for (const rd of roads) for (const p of rd.s) { const key = Math.floor(p.x / RCELL) + ',' + Math.floor(p.z / RCELL); let a = RG.get(key); if (!a) RG.set(key, (a = [])); a.push([p.x, p.z, rd.w]); }
    function roadNear(x0, z0, x1, z1, m) {
      for (let cx = Math.floor((x0 - 20) / RCELL); cx <= Math.floor((x1 + 20) / RCELL); cx++) for (let cz = Math.floor((z0 - 20) / RCELL); cz <= Math.floor((z1 + 20) / RCELL); cz++) {
        const a = RG.get(cx + ',' + cz); if (!a) continue;
        for (const [x, z, w] of a) if (x > x0 - w - m && x < x1 + w + m && z > z0 - w - m && z < z1 + w + m) return true;
      }
      return false;
    }

    // ---------- construções ----------
    const boxes = [], prisms = [], cyls = [], props = [], foot = [], lights = [];
    const box = (x0, y0, z0, x1, y1, z1, c, k, nc) => boxes.push([Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), c, k || 'p', nc ? 1 : 0]);
    const prism = (x0, y0, z0, x1, y1, z1, axis, c, k) => prisms.push([x0, y0, z0, x1, y1, z1, axis, c, k || 'r']);
    const cyl = (x, z, r, y0, y1, c, k, rt, nc, seg) => cyls.push([x, z, r, y0, y1, c, k || 'p', rt == null ? r : rt, nc ? 1 : 0, seg || 16]);
    const pick = (a) => a[Math.floor(R() * a.length)];
    function footFree(x0, z0, x1, z1, m) {
      for (const f of foot) if (x0 < f[2] + m && x1 > f[0] - m && z0 < f[3] + m && z1 > f[1] - m) return false;
      return true;
    }
    function groundSpan(x0, z0, x1, z1) {
      let mn = 1e9, mx = -1e9;
      for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) { const h = sampleH(lerp(x0, x1, a / 4), lerp(z0, z1, b / 4)); if (h < mn) mn = h; if (h > mx) mx = h; }
      return [mn, mx];
    }
    // parede com aberturas: axis 'x' = parede corre ao longo de x (fica entre c0..c1 em z)
    function wall(axis, a0, a1, c0, c1, y0, y1, ops, c, k) {
      const solid = (a, b, ya, yb) => { if (b - a < 0.01 || yb - ya < 0.01) return; if (axis === 'x') box(a, ya, c0, b, yb, c1, c, k); else box(c0, ya, a, c1, yb, b, c, k); };
      ops = ops.filter((o) => o.a > a0 + 0.1 && o.b < a1 - 0.1).sort((p, q) => p.a - q.a);
      let cur = a0;
      for (const o of ops) {
        if (o.a < cur) continue;
        solid(cur, o.a, y0, y1);
        if (o.lo > 0) solid(o.a, o.b, y0, y0 + o.lo);
        if (y0 + o.hi < y1) solid(o.a, o.b, y0 + o.hi, y1);
        cur = o.b;
      }
      solid(cur, a1, y0, y1);
    }
    const FH = 3.2, WT = 0.25;
    // casa / prédio: w ao longo de x, d ao longo de z; face da porta: 0=-z 1=+z 2=-x 3=+x
    function house(cx, cz, w, d, fl, o) {
      o = o || {};
      const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
      const [gmn, gmx] = groundSpan(x0, z0, x1, z1);
      const base = gmx + 0.25;
      const col = o.c != null ? o.c : pick(PLASTER), k = o.k || 'p', face = o.face || 0;
      foot.push([x0, z0, x1, z1]);
      box(x0 - 0.25, gmn - 1.5, z0 - 0.25, x1 + 0.25, base, z1 + 0.25, 0x8f8a80, 'p');
      const winW = o.shop ? 2.6 : 1.2;
      const ops = (a0, a1, f, isFront, isBack) => {
        const r = [], mid = (a0 + a1) / 2;
        if (f === 0 && isFront) r.push({ a: mid - 0.7, b: mid + 0.7, lo: 0, hi: 2.3 });
        if (f === 0 && isBack && (a1 - a0) > 7) r.push({ a: a0 + 1.6, b: a0 + 2.9, lo: 0, hi: 2.3 });
        const n = Math.floor((a1 - a0 - 1.6) / (o.shop && f === 0 ? 4.2 : 3.1));
        for (let q = 0; q < n; q++) {
          const c = a0 + 0.8 + (q + 0.5) * ((a1 - a0 - 1.6) / n);
          if (r.some((e) => c + winW / 2 + 0.3 > e.a && c - winW / 2 - 0.3 < e.b)) continue;
          if (o.shop && f === 0 && isFront) r.push({ a: c - 1.3, b: c + 1.3, lo: 0.5, hi: 2.7 });
          else r.push({ a: c - 0.6, b: c + 0.6, lo: 0.95, hi: 2.25 });
        }
        return r;
      };
      // escadas: alternam entre duas faixas junto à parede +x
      const SR = 16, sRise = FH / SR, sRun = 0.3, sLen = SR * sRun;
      const laneX = (f) => (f % 2 === 0 ? [x1 - WT - 1.15, x1 - WT] : [x1 - WT - 2.3, x1 - WT - 1.15]);
      const sz0 = z0 + WT + 0.7;
      const stairs = fl > 1 && w >= 7 && d >= sLen + 2;
      if (!stairs) fl = Math.min(fl, 1);
      for (let f = 0; f < fl; f++) {
        const y0 = base + f * FH, y1 = y0 + FH;
        wall('x', x0, x1, z0, z0 + WT, y0, y1, ops(x0, x1, f, face === 0, face === 1), col, k);
        wall('x', x0, x1, z1 - WT, z1, y0, y1, ops(x0, x1, f, face === 1, face === 0), col, k);
        wall('z', z0 + WT, z1 - WT, x0, x0 + WT, y0, y1, ops(z0 + WT, z1 - WT, f, face === 2, face === 3), col, k);
        wall('z', z0 + WT, z1 - WT, x1 - WT, x1, y0, y1, ops(z0 + WT, z1 - WT, f, face === 3, face === 2), col, k);
        // piso interno
        box(x0 + WT, y0 - 0.02, z0 + WT, x1 - WT, y0 + 0.02, z1 - WT, o.floorC || 0xb79b74, 'w', 1);
        if (f > 0) {
          const [hx0, hx1] = laneX(f - 1);
          const hz0 = sz0, hz1 = sz0 + sLen;
          const sy0 = y0 - 0.22, sy1 = y0;
          box(x0 + WT, sy0, z0 + WT, x1 - WT, sy1, hz0, 0xcfc8bb, 'p');
          box(x0 + WT, sy0, hz1, x1 - WT, sy1, z1 - WT, 0xcfc8bb, 'p');
          box(x0 + WT, sy0, hz0, hx0, sy1, hz1, 0xcfc8bb, 'p');
          if (hx1 < x1 - WT - 0.01) box(hx1, sy0, hz0, x1 - WT, sy1, hz1, 0xcfc8bb, 'p');
        }
        if (stairs && f < fl - 1) {
          const [lx0, lx1] = laneX(f);
          const dir = f % 2 === 0 ? 1 : -1;
          for (let s = 0; s < SR; s++) {
            const za = dir > 0 ? sz0 + s * sRun : sz0 + sLen - (s + 1) * sRun;
            box(lx0, y0, za, lx1, y0 + (s + 1) * sRise, za + sRun, 0x9c8d78, 'w');
          }
        }
        // parede interna com porta
        if (w >= 10 && d >= 8) {
          const wx = x0 + (w - (stairs ? 2.6 : 0)) * 0.5;
          wall('z', z0 + WT, z1 - WT, wx - 0.1, wx + 0.1, y0, y1, [{ a: (z0 + z1) / 2 - 0.6 + (f % 2) * 1.5, b: (z0 + z1) / 2 + 0.6 + (f % 2) * 1.5, lo: 0, hi: 2.25 }], 0xe8e2d6, 'p');
        }
      }
      const top = base + fl * FH;
      if (o.roof === 'flat' || (o.roof == null && fl >= 3)) {
        box(x0, top, z0, x1, top + 0.3, z1, 0x9a968e, 'p');
        box(x0, top + 0.3, z0, x1, top + 1.0, z0 + 0.3, col, k); box(x0, top + 0.3, z1 - 0.3, x1, top + 1.0, z1, col, k);
        box(x0, top + 0.3, z0 + 0.3, x0 + 0.3, top + 1.0, z1 - 0.3, col, k); box(x1 - 0.3, top + 0.3, z0 + 0.3, x1, top + 1.0, z1 - 0.3, col, k);
      } else if (o.roof !== 'none') {
        box(x0 + WT, top, z0 + WT, x1 - WT, top + 0.2, z1 - WT, 0xcfc8bb, 'p');
        const rc = o.rc != null ? o.rc : pick(ROOFS), ax = w >= d ? 'x' : 'z', rh = Math.min(w, d) * 0.38;
        prism(x0 - 0.5, top, z0 - 0.5, x1 + 0.5, top + rh, z1 + 0.5, ax, rc, 'r');
      }
      return { x0, z0, x1, z1, base, top };
    }
    // galpão grande com portão
    function shed(cx, cz, w, d, h, o) {
      o = o || {};
      const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
      const [gmn, gmx] = groundSpan(x0, z0, x1, z1), base = gmx + 0.15, T = 0.4;
      const col = o.c != null ? o.c : 0x8a949c, k = o.k || 'm';
      foot.push([x0, z0, x1, z1]);
      box(x0, gmn - 1.5, z0, x1, base, z1, 0x8a877f, 'p');
      const gate = Math.min(w * 0.55, 12), gh = Math.min(h - 1.5, 7);
      const face = o.face || 0;
      const hi = (len) => { const r = []; for (let a = 2; a < len - 3; a += 5) r.push({ lo: h - 2.6, hi: h - 1.2, w: 2.4, a }); return r; };
      const mk = (a0, a1, front) => { const r = []; const mid = (a0 + a1) / 2; if (front) r.push({ a: mid - gate / 2, b: mid + gate / 2, lo: 0, hi: gh }); else r.push({ a: a0 + 2, b: a0 + 3.3, lo: 0, hi: 2.3 }); for (const q of hi(a1 - a0)) { const c = a0 + q.a; if (!r.some((e) => c + 1.5 > e.a && c - 1.5 < e.b)) r.push({ a: c - 1.1, b: c + 1.1, lo: q.lo, hi: q.hi }); } return r; };
      wall('x', x0, x1, z0, z0 + T, base, base + h, mk(x0, x1, face === 0), col, k);
      wall('x', x0, x1, z1 - T, z1, base, base + h, mk(x0, x1, face === 1), col, k);
      wall('z', z0 + T, z1 - T, x0, x0 + T, base, base + h, face === 2 ? mk(z0 + T, z1 - T, true) : [], col, k);
      wall('z', z0 + T, z1 - T, x1 - T, x1, base, base + h, face === 3 ? mk(z0 + T, z1 - T, true) : [], col, k);
      box(x0, base + h, z0, x1, base + h + 0.3, z1, 0x6c737a, 'm');
      if (o.roof !== 'flat') prism(x0 - 0.3, base + h + 0.3, z0 - 0.3, x1 + 0.3, base + h + Math.min(w, d) * 0.22, z1 + 0.3, w >= d ? 'x' : 'z', o.rc != null ? o.rc : 0x6f7880, 'm');
      // caixas dentro (cobertura)
      const n = Math.floor(w * d / 90);
      for (let q = 0; q < n; q++) {
        const bx = lerp(x0 + 2.5, x1 - 2.5, R()), bz = lerp(z0 + 2.5, z1 - 2.5, R()), s = 1 + R() * 0.6;
        const fz = face === 0 ? z0 : face === 1 ? z1 : null;
        if (fz != null && Math.abs(bz - fz) < 5 && Math.abs(bx - cx) < gate / 2 + 1) continue;
        box(bx - s, base, bz - s, bx + s, base + s * 1.6, bz + s, pick([0xa07850, 0x8c6a45, 0x6e7f5a]), 'w');
        if (R() < 0.4) box(bx - s * 0.7, base + s * 1.6, bz - s * 0.7, bx + s * 0.4, base + s * 2.6, bz + s * 0.4, 0x9a7a52, 'w');
      }
      return { x0, z0, x1, z1, base, top: base + h };
    }
    function container(x, y, z, alongX, c) {
      const hw = alongX ? 3 : 1.2, hd = alongX ? 1.2 : 3;
      box(x - hw, y, z - hd, x + hw, y + 2.6, z + hd, c != null ? c : pick(CONT), 'm');
    }
    function stairsUp(x, z, y0, y1, dir, wdt, c) { // escada externa: dir 0:+z 1:-z 2:+x 3:-x
      const n = Math.ceil((y1 - y0) / 0.25), rise = (y1 - y0) / n, run = 0.35;
      for (let s = 0; s < n; s++) {
        const a = s * run, top = y0 + (s + 1) * rise;
        if (dir === 0) box(x - wdt / 2, y0 - 0.5, z + a, x + wdt / 2, top, z + a + run, c, 'p');
        else if (dir === 1) box(x - wdt / 2, y0 - 0.5, z - a - run, x + wdt / 2, top, z - a, c, 'p');
        else if (dir === 2) box(x + a, y0 - 0.5, z - wdt / 2, x + a + run, top, z + wdt / 2, c, 'p');
        else box(x - a - run, y0 - 0.5, z - wdt / 2, x - a, top, z + wdt / 2, c, 'p');
      }
      return n * run;
    }
    function tower(x, z, h, c) { // torre de vigia com escada
      const g = sampleH(x, z), s = 2.2;
      foot.push([x - s - 1, z - s - 10, x + s + 1, z + s + 1]);
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(x + a * s - 0.2, g - 1, z + b * s - 0.2, x + a * s + 0.2, g + h, z + b * s + 0.2, 0x5d5a52, 'm');
      box(x - s - 0.4, g + h, z - s - 0.4, x + s + 0.4, g + h + 0.25, z + s + 0.4, 0x7a6a50, 'w');
      const py0 = g + h + 0.25, py1 = g + h + 1.3, e = s + 0.4;
      box(x - e, py0, z + s - 0.15, x + e, py1, z + e, 0x6b5e48, 'w');
      box(x - e, py0, z - s + 0.15, x - s + 0.15, py1, z + s - 0.15, 0x6b5e48, 'w');
      box(x + s - 0.15, py0, z - s + 0.15, x + e, py1, z + s - 0.15, 0x6b5e48, 'w');
      // lado norte com abertura para a escada
      box(x - e, py0, z - e, x - 0.6, py1, z - s + 0.15, 0x6b5e48, 'w');
      box(x + 0.6, g + h + 0.25, z - s - 0.4, x + s + 0.4, g + h + 1.3, z - s + 0.15, 0x6b5e48, 'w');
      prism(x - s - 0.8, g + h + 3.2, z - s - 0.8, x + s + 0.8, g + h + 4.4, z + s + 0.8, 'x', 0x4b5a3f, 'm');
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(x + a * s - 0.1, g + h + 1.3, z + b * s - 0.1, x + a * s + 0.1, g + h + 3.2, z + b * s + 0.1, 0x5d5a52, 'm', 1);
      stairsUp(x, z - s - 0.4, g, g + h + 0.25, 1, 1.2, 0x6b5e48);
    }
    function car(x, z, alongX, c) {
      const g = sampleH(x, z) + 0.05, hw = alongX ? 2.2 : 0.95, hd = alongX ? 0.95 : 2.2;
      box(x - hw, g + 0.35, z - hd, x + hw, g + 1.05, z + hd, c, 'm');
      const cw = alongX ? 1.3 : 0.85, cd = alongX ? 0.85 : 1.3;
      box(x - cw + (alongX ? -0.2 : 0), g + 1.05, z - cd + (alongX ? 0 : -0.2), x + cw + (alongX ? -0.2 : 0), g + 1.65, z + cd + (alongX ? 0 : -0.2), 0x2a3440, 'm');
      props.push(['wheels', x, g, z, alongX ? 1 : 0]);
    }
    function fence(x0, z0, x1, z1, c) {
      const g = Math.min(sampleH(x0, z0), sampleH(x1, z1));
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 6));
      for (let q = 0; q < n; q++) {
        const ax = lerp(x0, x1, q / n), az = lerp(z0, z1, q / n), bx = lerp(x0, x1, (q + 1) / n), bz = lerp(z0, z1, (q + 1) / n);
        const gg = Math.min(sampleH(ax, az), sampleH(bx, bz));
        box(Math.min(ax, bx) - 0.06, gg - 0.4, Math.min(az, bz) - 0.06, Math.max(ax, bx) + 0.06, gg + 1.1, Math.max(az, bz) + 0.06, c || 0x8b6b46, 'w');
      }
    }
    const tryHouse = (x, z, w, d, fl, o, m) => {
      const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
      if (!footFree(x0, z0, x1, z1, m == null ? 3 : m) || roadNear(x0, z0, x1, z1, 1.5)) return null;
      const [mn, mx] = groundSpan(x0, z0, x1, z1);
      if (mx - mn > 3.5 || mn < 1.2) return null;
      return house(x, z, w, d, fl, o);
    };
    const faceTo = (x, z, tx, tz) => (Math.abs(tx - x) > Math.abs(tz - z) ? (tx > x ? 3 : 2) : (tz > z ? 1 : 0));

    // --- Cidade Nova ---
    {
      const T = C.T;
      for (let bi = 0; bi < XS.length - 1; bi++) for (let bj = 0; bj < ZS.length - 1; bj++) {
        const bx0 = XS[bi] + 5.5, bx1 = XS[bi + 1] - 5.5, bz0 = ZS[bj] + 5.5, bz1 = ZS[bj + 1] - 5.5;
        // calçada
        box(bx0, T - 0.3, bz0, bx1, T + 0.15, bz1, 0xa9a59c, 'p');
        const cb = bi === 2 && bj === 1, park = bi === 2 && bj === 2;
        if (cb) { // praça e igreja
          const cx = (bx0 + bx1) / 2, cz = (bz0 + bz1) / 2;
          const ch = house(cx, cz - 6, 16, 26, 1, { face: 1, c: 0xf1ead8, rc: 0x7a3d30 });
          // nave alta da igreja
          boxes.length;
          box(cx - 3, ch.top, cz + 4, cx + 3, ch.top + 12, cz + 9, 0xf1ead8, 'p');
          prism(cx - 3.4, ch.top + 12, cz + 3.6, cx + 3.4, ch.top + 17, cz + 9.4, 'z', 0x7a3d30, 'r');
          props.push(['cross', cx, ch.top + 17.2, cz + 6.5]);
          props.push(['fountain', cx, T + 0.15, cz + 17]);
          cyl(cx, cz + 17, 3.2, T + 0.15, T + 0.75, 0xbdb6a8, 'p', 3.2, 0, 20);
          continue;
        }
        if (park) {
          const cx = (bx0 + bx1) / 2, cz = (bz0 + bz1) / 2;
          props.push(['park', cx, T + 0.15, cz, (bx1 - bx0), (bz1 - bz0)]);
          for (let q = 0; q < 6; q++) props.push(['bench', cx + (q % 3 - 1) * 12, T + 0.15, cz + (q < 3 ? -9 : 9)]);
          continue;
        }
        const central = Math.abs(bi - 2) + Math.abs(bj - 1.5) < 2;
        for (let li = 0; li < 2; li++) for (let lj = 0; lj < 2; lj++) {
          const lx0 = lerp(bx0, bx1, li / 2), lx1 = lerp(bx0, bx1, (li + 1) / 2), lz0 = lerp(bz0, bz1, lj / 2), lz1 = lerp(bz0, bz1, (lj + 1) / 2);
          if (R() < 0.13) { // estacionamento
            for (let q = 0; q < 3; q++) car(lerp(lx0 + 4, lx1 - 4, q / 2), (lz0 + lz1) / 2 + (R() - 0.5) * 6, false, pick([0xc0392b, 0x2e86c1, 0xf4f6f7, 0x1c2833, 0xd4ac0d, 0x7d8c8e]));
            continue;
          }
          const w = 12 + Math.floor(R() * 7), d = 11 + Math.floor(R() * 7);
          const fl = central ? 2 + Math.floor(R() * 3) : 1 + Math.floor(R() * 3);
          const face = R() < 0.5 ? (li === 0 ? 2 : 3) : (lj === 0 ? 0 : 1);
          const ox = face === 2 ? lx0 + 1.5 + w / 2 : face === 3 ? lx1 - 1.5 - w / 2 : (lx0 + lx1) / 2 + (R() - 0.5) * 2;
          const oz = face === 0 ? lz0 + 1.5 + d / 2 : face === 1 ? lz1 - 1.5 - d / 2 : (lz0 + lz1) / 2 + (R() - 0.5) * 2;
          house(ox, oz, w, d, fl, { face, shop: fl <= 2 && R() < 0.35, roof: fl >= 3 || R() < 0.4 ? 'flat' : null });
        }
      }
      // carros nas ruas
      for (let q = 0; q < 22; q++) {
        const alongZ = R() < 0.5;
        if (alongZ) car(pick(XS) + (R() < 0.5 ? -2.6 : 2.6), lerp(ZS[0], ZS[ZS.length - 1], R()), false, pick([0xc0392b, 0x2e86c1, 0xf4f6f7, 0x1c2833, 0xd4ac0d, 0x7d8c8e, 0x27ae60]));
        else car(lerp(XS[0], XS[XS.length - 1], R()), pick(ZS) + (R() < 0.5 ? -2.6 : 2.6), true, pick([0xc0392b, 0x2e86c1, 0xf4f6f7, 0x1c2833, 0xd4ac0d, 0x7d8c8e, 0x27ae60]));
      }
      foot.push([C.rect[0] - 6, C.rect[1] - 6, C.rect[2] + 6, C.rect[3] + 6]);
      // postes
      for (const x of XS) for (let z = ZS[0]; z <= ZS[ZS.length - 1]; z += 30) lights.push([x + 5.2, T, z + 15]);
    }
    // --- Usina Velha ---
    {
      const p = P.usina, x = p.x, z = p.z;
      shed(x - 10, z + 5, 46, 26, 13, { face: 1, c: 0x9a8f7f, k: 'b', roof: 'flat' });
      for (const [dx, dz] of [[22, -30], [32, -30]]) cyl(x + dx, z + dz, 3.2, p.T - 1, p.T + 48, 0xa8a196, 'b', 2.4, 0, 18);
      props.push(['smoke', x + 22, p.T + 48, z - 30]); props.push(['smoke', x + 32, p.T + 48, z - 30]);
      cyl(x - 40, z - 38, 17, p.T - 1, p.T + 30, 0xc9c4b8, 'p', 12, 0, 28);
      for (let q = 0; q < 3; q++) cyl(x + 40, z + 10 + q * 15, 6, p.T - 0.5, p.T + 8, 0xd2d5d8, 'm', 6, 0, 18);
      tryHouse(x + 20, z + 40, 14, 10, 2, { face: 0, c: 0xd8d1c0 });
      fence(x - 70, z + 62, x + 60, z + 62, 0x777b80);
      for (let q = 0; q < 4; q++) container(x + 52, p.T, z - 48 + q * 5.2, true);
    }
    // --- Pedreira ---
    {
      const p = P.pedreira;
      shed(p.x + 50, p.z + 40, 22, 14, 7, { face: 2, c: 0x9a8a6c });
      shed(p.x - 55, p.z + 35, 18, 12, 6, { face: 3, c: 0x7f8a8e });
      tryHouse(p.x + 15, p.z + 62, 10, 8, 1, { face: 0, c: 0xc9b99a });
      for (let q = 0; q < 14; q++) { const a = R() * 6.28, rr = 20 + R() * 28; props.push(['rockpile', p.x + Math.cos(a) * rr, 0, p.z + Math.sin(a) * rr, 1.5 + R() * 2.5]); }
      for (let q = 0; q < 3; q++) { const tx = p.x - 30 + q * 14, tz = p.z + 60; const g = sampleH(tx, tz); box(tx - 1.4, g + 0.6, tz - 3.5, tx + 1.4, g + 2.6, tz + 1, 0xd4a017, 'm'); box(tx - 1.4, g + 0.6, tz + 1, tx + 1.4, g + 3.2, tz + 3.5, 0xc98f12, 'm'); }
    }
    // --- Porto Ferro ---
    {
      const p = P.porto, T = p.T, cxw = p.coast.cx; // costa ~ em x = cxw
      const dx0 = cxw - 12, dx1 = cxw + 48, dz0 = p.z - 70, dz1 = p.z + 70;
      box(dx0, -8, dz0, dx1, T, dz1, 0x8d8a84, 'p');
      foot.push([dx0, dz0, dx1, dz1]);
      for (let q = 0; q < 5; q++) { const cz = lerp(dz0 + 12, dz1 - 12, q / 4); box(dx1 - 9, T, cz - 4, dx1 - 7.5, T + 26, cz - 2.5, 0xd9a21b, 'm'); box(dx1 - 1.5, T, cz - 4, dx1, T + 26, cz - 2.5, 0xd9a21b, 'm'); box(dx1 - 9, T, cz + 2.5, dx1 - 7.5, T + 26, cz + 4, 0xd9a21b, 'm'); box(dx1 - 1.5, T, cz + 2.5, dx1, T + 26, cz + 4, 0xd9a21b, 'm'); box(dx1 - 10, T + 26, cz - 4.5, dx1 + 22, T + 29, cz + 4.5, 0xe0aa22, 'm', 1); if (q % 2 === 0) break; }
      for (let r0 = 0; r0 < 4; r0++) for (let c0 = 0; c0 < 6; c0++) {
        if (R() < 0.2) continue;
        const x = dx0 + 8 + r0 * 7.5, z = dz0 + 10 + c0 * 7 + (r0 % 2) * 2;
        if (z > dz1 - 8) continue;
        const st = 1 + Math.floor(R() * 3);
        for (let s = 0; s < st; s++) container(x, T + s * 2.6, z, false);
      }
      // navio atracado
      const sx0 = dx1 + 4, sx1 = dx1 + 26, sz0 = p.z - 48, sz1 = p.z + 42;
      box(sx0, -6, sz0, sx1, 6, sz1, 0x26425e, 'm');
      prism(sx0, -6, sz1, sx1, 6, sz1 + 14, 'z', 0x26425e, 'm');
      box(sx0 + 0.6, 6, sz0 + 0.6, sx1 - 0.6, 6.3, sz1 - 0.6, 0x7a4a32, 'w');
      box(sx0 + 3, 6.3, sz0 + 2, sx1 - 3, 15, sz0 + 14, 0xeeeeee, 'p');
      box(sx0 + 6, 15, sz0 + 4, sx1 - 6, 19, sz0 + 12, 0xdcdcdc, 'p');
      for (let q = 0; q < 6; q++) { const z = sz0 + 22 + q * 9.5; container(sx0 + 6, 6.3, z, false); container(sx1 - 6, 6.3, z, false); if (q % 2) container(sx0 + 6, 8.9, z, false); }
      stairsUp(dx1 + 2, p.z + 5, T, 6.3, 2, 1.6, 0x6b6b6b);
      box(dx1, T - 0.2, p.z + 3.8, dx1 + 4.1, T, p.z + 6.2, 0x6b6b6b, 'm');
      // armazéns em terra
      const lx = cxw - 50;
      shed(lx - 8, p.z - 35, 34, 22, 10, { face: 3, c: 0x7b8f99 });
      shed(lx - 8, p.z + 30, 34, 22, 10, { face: 3, c: 0x9b6f55, k: 'm' });
      tryHouse(lx - 50, p.z, 12, 10, 3, { face: 3, c: 0xcfd9e6, roof: 'flat' });
      for (let q = 0; q < 6; q++) props.push(['bollard', dx1 - 0.6, T, dz0 + 8 + q * 24]);
    }
    // --- Aeródromo ---
    {
      const A = P.aero, T = A.T;
      box(300, T - 0.4, 362, 620, T + 0.05, 402, 0x8e8c86, 'p', 1);
      shed(345, 382, 34, 30, 11, { face: 1, c: 0xb8bec4, rc: 0x8d949a });
      shed(395, 382, 34, 30, 11, { face: 1, c: 0xb8bec4, rc: 0x8d949a });
      const ct = house(452, 378, 9, 9, 3, { face: 1, c: 0xe8e8e8, roof: 'none' });
      box(ct.x0 - 0.8, ct.top, ct.z0 - 0.8, ct.x1 + 0.8, ct.top + 0.3, ct.z1 + 0.8, 0x777777, 'p');
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(452 + a * 5 - 0.15, ct.top + 0.3, 378 + b * 5 - 0.15, 452 + a * 5 + 0.15, ct.top + 3.3, 378 + b * 5 + 0.15, 0x444444, 'm');
      props.push(['glass', 452, ct.top + 0.3, 378, 10, 3, 10]);
      box(ct.x0 - 0.8, ct.top + 3.3, ct.z0 - 0.8, ct.x1 + 0.8, ct.top + 3.7, ct.z1 + 0.8, 0x666666, 'p');
      tryHouse(500, 376, 16, 10, 1, { face: 1, c: 0xdedede, roof: 'flat' }, 1);
      props.push(['plane', 470, T + 0.05, 398, 0]); props.push(['plane', 560, T + 0.05, 385, 1]);
      for (let q = 0; q < 4; q++) cyl(590 + q * 9, 372, 3.5, T, T + 6, 0xe5e5e5, 'm', 3.5, 0, 16);
      props.push(['windsock', 630, T, 405]);
      foot.push([290, 360, 640, 462]);
    }
    // --- Vila do Pescador ---
    {
      const p = P.vila, T = p.T, cx = p.coast.cx, cz = p.coast.cz;
      let placed = 0;
      for (let q = 0; q < 120 && placed < 10; q++) {
        const a = R() * 6.283, rr = 12 + R() * 52, x = p.x + Math.cos(a) * rr, z = p.z + Math.sin(a) * rr;
        const w = 7 + Math.floor(R() * 4), d = 6 + Math.floor(R() * 3);
        if (tryHouse(x, z, w, d, R() < 0.3 ? 2 : 1, { face: faceTo(x, z, p.x, p.z), k: R() < 0.6 ? 'w' : 'p', c: pick([0x6f9fb8, 0xd98c5f, 0xe8d9b0, 0x9ab87a, 0xe3c8b0, 0xb07a5a]) }, 2.5)) placed++;
      }
      // píer para o mar (ao longo de +z)
      const px = cx, pz0 = cz - 18, pz1 = cz + 55;
      box(px - 2, 1.6, pz0, px + 2, 1.9, pz1, 0x8b6b46, 'w');
      box(px - 9, 1.6, pz1 - 6, px + 9, 1.9, pz1, 0x8b6b46, 'w');
      for (let z = pz0; z < pz1; z += 5) { box(px - 2, -4, z, px - 1.7, 1.6, z + 0.3, 0x5a4530, 'w', 1); box(px + 1.7, -4, z, px + 2, 1.6, z + 0.3, 0x5a4530, 'w', 1); }
      foot.push([px - 9, pz0, px + 9, pz1]);
      props.push(['boat', px + 7, 0, pz1 - 18, 0]); props.push(['boat', px - 7, 0, pz1 - 26, 1]); props.push(['boat', px + 14, 0, pz1 + 10, 0]);
      for (let q = 0; q < 4; q++) props.push(['rack', p.x + 20 + q * 3, sampleH(p.x + 20 + q * 3, p.z - 20), p.z - 20]);
    }
    // --- Fazenda Sol ---
    {
      const p = P.fazenda, x = p.x, z = p.z, T = p.T;
      house(x - 6, z - 10, 14, 10, 2, { face: 1, c: 0xf1e3c4, rc: 0x8c3b2e });
      shed(x + 22, z - 8, 24, 16, 8, { face: 2, c: 0xa8342a, k: 'w', rc: 0x5b4636 });
      for (let q = 0; q < 3; q++) cyl(x + 44, z - 20 + q * 8, 3, T - 0.5, T + 14, 0xc9cfd4, 'm', 3, 0, 18);
      for (let q = 0; q < 3; q++) props.push(['silotop', x + 44, T + 14, z - 20 + q * 8]);
      shed(x - 30, z + 18, 12, 9, 4.5, { face: 3, c: 0x8b6b46, k: 'w' });
      for (let q = 0; q < 10; q++) { const a = R() * 6.28, rr = 14 + R() * 24; const bx = x + Math.cos(a) * rr, bz = z + 22 + Math.sin(a) * 10; const g = sampleH(bx, bz); box(bx - 0.8, g - 0.2, bz - 0.6, bx + 0.8, g + 1.1, bz + 0.6, 0xd6b45a, 'w'); }
      fence(x - 120, z - 45, x + 120, z - 45); fence(x - 120, z + 50, x + 120, z + 50);
      fence(x - 60, z - 45, x - 60, z - 110); fence(x + 70, z + 50, x + 70, z + 115);
      box(x + 10, T, z + 14, x + 13, T + 1.8, z + 16, 0x2e6b3a, 'm'); // trator simples
      box(x + 9.4, T + 1.8, z + 14.5, x + 11.6, T + 3.2, z + 15.8, 0x2e6b3a, 'm');
      props.push(['wheels', x + 11.5, T, z + 15, 1]);
    }
    // --- Base Militar ---
    {
      const p = P.base, r = p.rect, T = p.T, G = 0x6f7560;
      // muro com portões onde as estradas entram
      const gates = [];
      for (const rd of roads) for (let i = 1; i < rd.s.length; i++) {
        const a = rd.s[i - 1], b = rd.s[i];
        const ins = (q) => q.x > r[0] && q.x < r[2] && q.z > r[1] && q.z < r[3];
        if (ins(a) !== ins(b)) gates.push([b.x, b.z]);
      }
      const side = (axis, fixed, a0, a1) => {
        const ops = [];
        for (const [gx2, gz2] of gates) { const along = axis === 'x' ? gx2 : gz2, other = axis === 'x' ? gz2 : gx2; if (Math.abs(other - fixed) < 8) ops.push({ a: along - 7, b: along + 7, lo: 0, hi: 99 }); }
        wall(axis, a0, a1, fixed - 0.35, fixed + 0.35, T - 1, T + 3.2, ops, 0x8c8a7c, 'p');
      };
      side('x', r[1], r[0], r[2]); side('x', r[3], r[0], r[2]); side('z', r[0], r[1] + 0.35, r[3] - 0.35); side('z', r[2], r[1] + 0.35, r[3] - 0.35);
      tower(r[0] + 6, r[1] + 6, 7, G); tower(r[2] - 6, r[1] + 6, 7, G); tower(r[0] + 6, r[3] - 6, 7, G); tower(r[2] - 6, r[3] - 6, 7, G);
      tryHouse(p.x + 10, p.z - 20, 20, 14, 3, { face: 1, c: 0xb4b59c, roof: 'flat' }, 2);
      for (let q = 0; q < 4; q++) tryHouse(r[0] + 30 + q * 15, r[1] + 22, 9, 22, 1, { face: 1, c: 0x9aa083, rc: 0x4b5a3f }, 1.5);
      shed(r[2] - 34, r[3] - 30, 34, 26, 10, { face: 2, c: G, rc: 0x56604a });
      box(r[0] + 22, T - 0.2, r[3] - 42, r[0] + 46, T + 0.08, r[3] - 18, 0x6d6d6a, 'p', 1);
      props.push(['heli', r[0] + 34, T + 0.08, r[3] - 30]);
      for (let q = 0; q < 10; q++) { const sx = lerp(r[0] + 18, r[2] - 18, R()), sz = lerp(r[1] + 50, r[3] - 50, R()); if (!footFree(sx - 3, sz - 1, sx + 3, sz + 1, 1) || roadNear(sx - 3, sz - 1, sx + 3, sz + 1, 0)) continue; const al = R() < 0.5; box(sx - (al ? 3 : 0.6), T, sz - (al ? 0.6 : 3), sx + (al ? 3 : 0.6), T + 1.1, sz + (al ? 0.6 : 3), 0xa0916a, 'w'); foot.push([sx - 3, sz - 3, sx + 3, sz + 3]); }
      for (let q = 0; q < 5; q++) { const cx2 = r[2] - 20, cz2 = r[1] + 20 + q * 6; if (!roadNear(cx2 - 3, cz2 - 1.2, cx2 + 3, cz2 + 1.2, 0)) { container(cx2, T, cz2, true, 0x4f6b4a); if (q % 2) container(cx2, T + 2.6, cz2, true, 0x5a7350); } }
      for (let q = 0; q < 3; q++) { const tx = r[0] + 70 + q * 9, tz = p.z + 30; if (!roadNear(tx - 1.5, tz - 4, tx + 1.5, tz + 4, 0)) { const g = sampleH(tx, tz); box(tx - 1.4, g + 0.7, tz - 3.6, tx + 1.4, g + 2.4, tz + 3.6, 0x4b5a3f, 'm'); box(tx - 1.3, g + 2.4, tz - 3.4, tx + 1.3, g + 3.4, tz + 0.8, 0x56604a, 'm'); } }
    }
    // --- Cabanas do Lago ---
    {
      const p = P.cabanas;
      let placed = 0;
      for (let q = 0; q < 90 && placed < 6; q++) {
        const a = R() * 6.283, rr = 12 + R() * 38, x = p.x + Math.cos(a) * rr, z = p.z + Math.sin(a) * rr;
        if (tryHouse(x, z, 8, 6, 1, { face: faceTo(x, z, p.x, p.z), k: 'w', c: pick([0x8a6a4a, 0x7a5a3c, 0x9a7650]), rc: 0x4a3a2c }, 3)) placed++;
      }
      // trapiche no lago
      let sx = p.x + 20; while (sx < p.x + 140 && sampleH(sx, p.z + 10) > 0.4) sx += 2;
      box(sx - 6, 1.2, p.z + 8, sx + 22, 1.45, p.z + 12, 0x8b6b46, 'w');
      for (let x = sx - 6; x < sx + 22; x += 5) box(x, -4, p.z + 8, x + 0.3, 1.2, p.z + 8.3, 0x5a4530, 'w', 1);
      props.push(['boat', sx + 18, 0, p.z + 16, 1]);
      props.push(['campfire', p.x, sampleH(p.x, p.z), p.z]);
    }
    // --- Ruínas do Forte ---
    {
      const p = P.ruinas, T = p.T, s = 30, st = 0x9b958a;
      const broken = (axis, fixed, a0, a1, inner) => {
        const ops = [];
        for (let a = a0 + 8; a < a1 - 8; a += 12) if (R() < 0.45) ops.push({ a, b: a + 3 + R() * 4, lo: R() < 0.5 ? 0 : 2 + R() * 3, hi: 99 });
        if (inner) ops.push({ a: (a0 + a1) / 2 - 2.5, b: (a0 + a1) / 2 + 2.5, lo: 0, hi: 4.5 });
        wall(axis, a0, a1, fixed - 1.2, fixed + 1.2, T - 1, T + 7, ops, st, 'b');
      };
      broken('x', p.z - s, p.x - s, p.x + s, false); broken('x', p.z + s, p.x - s, p.x + s, true);
      broken('z', p.x - s, p.z - s + 1.2, p.z + s - 1.2, false); broken('z', p.x + s, p.z - s + 1.2, p.z + s - 1.2, false);
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { box(p.x + a * s - 4, T - 1, p.z + b * s - 4, p.x + a * s + 4, T + 11, p.z + b * s + 4, 0x8f897d, 'b'); for (let q = 0; q < 4; q++) { const ox = p.x + a * s + (q % 2 ? 3 : -3), oz = p.z + b * s + (q < 2 ? 3 : -3); box(ox - 0.8, T + 11, oz - 0.8, ox + 0.8, T + 12.2, oz + 0.8, 0x8f897d, 'b'); } }
      stairsUp(p.x - 12, p.z - s + 1.2, T, T + 7, 0, 2, st);
      stairsUp(p.x + s - 1.2, p.z + 6, T, T + 7, 3, 2, st);
      house(p.x + 2, p.z - 2, 16, 12, 2, { face: 1, c: 0xa59e90, k: 'b', roof: 'none' });
      foot.push([p.x - s - 5, p.z - s - 5, p.x + s + 5, p.z + s + 5]);
      props.push(['banner', p.x + s, T + 12.2, p.z - s]);
    }
    // --- Pico Gelado ---
    {
      const p = P.pico, T = p.T;
      const hx = p.x, hz = p.z;
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(hx + a * 2.5 - 0.25, T - 1, hz + b * 2.5 - 0.25, hx + a * 2.5 + 0.25, T + 2, hz + b * 2.5 + 0.25, 0x8a8f96, 'm');
      props.push(['radio', hx, T, hz]);
      lights.push([hx, T + 44, hz, 1]);
      house(hx + 9, hz + 3, 7, 6, 1, { face: 2, c: 0xb8c2cc, rc: 0x5b5f66 });
    }
    // casas soltas pela beira das estradas
    for (const rd of roads) {
      if (rd.type !== 'main') continue;
      for (let i = 20; i < rd.s.length - 20; i += 30 + Math.floor(R() * 25)) {
        const a = rd.s[i], b = rd.s[i + 1];
        let near = false; for (const id in P) if (placeDist(P[id], a.x, a.z) < 45) near = true;
        if (near || a.bridge || R() < 0.45) continue;
        const L = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L, sd = R() < 0.5 ? 1 : -1, off = rd.w + 9 + R() * 5;
        const x = a.x + nx * off * sd, z = a.z + nz * off * sd;
        tryHouse(x, z, 8 + Math.floor(R() * 4), 7 + Math.floor(R() * 3), R() < 0.4 ? 2 : 1, { face: faceTo(x, z, a.x, a.z) }, 3);
      }
    }
    // posto de gasolina
    {
      const rd = roads[3], q = rd.s[Math.floor(rd.s.length * 0.45)], x = q.x + 18, z = q.z;
      if (!roadNear(x - 12, z - 9, x + 12, z + 9, 1) && footFree(x - 12, z - 9, x + 12, z + 9, 2)) {
        const g = groundSpan(x - 12, z - 9, x + 12, z + 9)[1] + 0.1;
        box(x - 12, g - 1.2, z - 9, x + 12, g, z + 9, 0x9a978f, 'p');
        for (const [a, b] of [[-8, -4], [8, -4], [-8, 4], [8, 4]]) box(x + a - 0.3, g, z + b - 0.3, x + a + 0.3, g + 5, z + b + 0.3, 0xeeeeee, 'm');
        box(x - 11, g + 5, z - 7, x + 3, g + 5.6, z + 7, 0xd6302a, 'm', 1);
        box(x - 4, g, z - 1, x - 2.5, g + 1.6, z + 1, 0x2e86c1, 'm'); box(x + 2.5, g, z - 1, x + 4, g + 1.6, z + 1, 0x2e86c1, 'm');
        foot.push([x - 12, z - 9, x + 12, z + 9]);
        house(x + 8, z + 3, 7, 9, 1, { face: 2, c: 0xf2f2f2, roof: 'flat', shop: true });
      }
    }

    // ---------- máscaras para cores, grama e árvores ----------
    const fieldAt = (x, z) => { const p = P.fazenda, d = Math.hypot(x - p.x, z - p.z); if (d > 190 || d < 48) return -1; const s = Math.floor((x * 0.8 + z * 0.6) / 14); return ((s % 3) + 3) % 3; };
    function color(i, j) {
      const k = j * N + i, x = gx(i), z = gx(j), h = H[k];
      const hl = H[j * N + Math.max(0, i - 1)], hr = H[j * N + Math.min(N - 1, i + 1)], hu = H[Math.max(0, j - 1) * N + i], hd = H[Math.min(N - 1, j + 1) * N + i];
      const nx = hl - hr, nz = hu - hd, ny = 2 * STEP, nl = Math.hypot(nx, ny, nz), up = ny / nl;
      let c;
      const fo = fbm(n1, x / 300 + 9, z / 300 + 9, 3), dr = n3(x / 160, z / 160);
      c = COL.grass.slice();
      const mix = (t, cc) => { if (t <= 0) return; t = Math.min(1, t); c[0] = lerp(c[0], cc[0], t); c[1] = lerp(c[1], cc[1], t); c[2] = lerp(c[2], cc[2], t); };
      mix(0.5 + 0.5 * n5(x / 60, z / 60), COL.grass2);
      mix(smooth(0.0, 0.35, fo), COL.forest);
      mix(smooth(0.25, 0.6, dr) * 0.7, COL.dry);
      const f = fieldAt(x, z); if (f >= 0) mix(0.85, f === 0 ? COL.field1 : f === 1 ? COL.field2 : COL.field3);
      mix(smooth(3.2, 1.4, h), COL.sand);
      mix(smooth(0.2, -1.5, h), COL.wetSand);
      mix(smooth(0.86, 0.7, up), COL.rock); mix(smooth(0.7, 0.55, up), COL.rock2);
      mix(smooth(60, 95, h) * 0.6, COL.rock);
      mix(smooth(105, 135, h) * smooth(0.72, 0.85, up), COL.snow);
      for (const id of ['cidade', 'base', 'aero', 'porto', 'usina']) { const pd = placeDist(P[id], x, z); if (pd < 4) mix(id === 'base' ? 0.7 : 0.85, id === 'base' ? COL.dirt : COL.pave); }
      for (const id of ['pedreira', 'vila', 'cabanas', 'ruinas', 'pico']) { const pd = placeDist(P[id], x, z); if (pd < 0) mix(0.55 * smooth(0, -20, pd), id === 'pedreira' ? COL.rock : COL.dirt); }
      mix(roadM[k] / 255, COL.gravel);
      return c;
    }
    const COLS = new Float32Array(N * N * 3);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const c = color(i, j), k = (j * N + i) * 3; COLS[k] = c[0]; COLS[k + 1] = c[1]; COLS[k + 2] = c[2]; }

    // índice de pegadas (árvores e grama)
    const FG = new Map(), FCELL = 32;
    for (const f of foot) for (let cx = Math.floor(f[0] / FCELL); cx <= Math.floor(f[2] / FCELL); cx++) for (let cz = Math.floor(f[1] / FCELL); cz <= Math.floor(f[3] / FCELL); cz++) { const key = cx + ',' + cz; let a = FG.get(key); if (!a) FG.set(key, (a = [])); a.push(f); }
    const inFoot = (x, z, m) => { const a = FG.get(Math.floor(x / FCELL) + ',' + Math.floor(z / FCELL)); if (!a) return false; for (const f of a) if (x > f[0] - m && x < f[2] + m && z > f[1] - m && z < f[3] + m) return true; return false; };
    function slopeAt(x, z) { const e = 2; return Math.hypot(sampleH(x + e, z) - sampleH(x - e, z), sampleH(x, z + e) - sampleH(x, z - e)) / (2 * e); }

    // ---------- árvores, arbustos e pedras ----------
    const trees = [], rocks = [];
    for (let z = -HALF + 5; z < HALF; z += 9) for (let x = -HALF + 5; x < HALF; x += 9) {
      const tx = x + (R() - 0.5) * 8, tz = z + (R() - 0.5) * 8;
      const h = sampleH(tx, tz);
      if (h < 2.6 || h > 128) continue;
      const sl = slopeAt(tx, tz);
      const fo = fbm(n1, tx / 300 + 9, tz / 300 + 9, 3);
      let dens = fo > 0.05 ? 0.75 : fo > -0.15 ? 0.22 : 0.05;
      if (h > 70) dens *= 0.6;
      let pd = 1e9; for (const id in P) pd = Math.min(pd, placeDist(P[id], tx, tz));
      if (pd < 0) dens *= (P.cabanas && placeDist(P.cabanas, tx, tz) < 0) ? 0.6 : 0.03;
      else if (pd < 25) dens *= 0.3;
      if (fieldAt(tx, tz) >= 0) dens = 0.01;
      const k = Math.round((tz + HALF) / STEP) * N + Math.round((tx + HALF) / STEP);
      if (roadM[k] > 10 || inFoot(tx, tz, 3)) continue;
      if (sl > 0.75) { if (R() < 0.08) rocks.push([tx, h, tz, 1.5 + R() * 3, R() * 6.28]); continue; }
      if (R() > dens) { if (R() < 0.05) trees.push([tx, h, tz, 3, 0.7 + R() * 0.6, R() * 6.28]); else if (R() < 0.015) rocks.push([tx, h, tz, 0.6 + R() * 1.6, R() * 6.28]); continue; }
      const pine = h > 45 || n4(tx / 200, tz / 200) > 0.15;
      const type = pine ? 0 : R() < 0.2 ? 2 : 1; // 0 pinheiro, 1 árvore redonda, 2 bétula
      trees.push([tx, h, tz, type, 0.75 + R() * 0.6, R() * 6.28]);
    }
    // árvores da praça
    for (const pr of props) if (pr[0] === 'park') for (let q = 0; q < 10; q++) { const x = pr[1] + (R() - 0.5) * (pr[4] - 8), z = pr[3] + (R() - 0.5) * (pr[5] - 26); trees.push([x, pr[2], z, 1, 0.6 + R() * 0.3, R() * 6.28]); }
    // pedras de montanha extra
    for (let q = 0; q < 900; q++) { const x = (R() - 0.5) * 1700, z = -200 - R() * 760, h = sampleH(x, z); if (h > 20 && !inFoot(x, z, 2)) rocks.push([x, h, z, 1 + R() * 4, R() * 6.28]); }
    for (const pr of props) if (pr[0] === 'rockpile') { pr[2] = sampleH(pr[1], pr[3]); rocks.push([pr[1], pr[2], pr[3], pr[4], R() * 6.28]); }

    // grama: densidade por célula de 2 m
    const GN = 1025, GRASS = new Uint8Array(GN * GN);
    for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
      const x = -HALF + i * 2, z = -HALF + j * 2;
      const h = sampleH(x, z);
      if (h < 2.2 || h > 100) continue;
      const k = Math.round((z + HALF) / STEP) * N + Math.round((x + HALF) / STEP);
      if (roadM[k] > 30 || inFoot(x, z, 0.5) || slopeAt(x, z) > 0.8) continue;
      let pd = 1e9; for (const id of ['cidade', 'base', 'aero', 'porto', 'usina', 'pedreira']) pd = Math.min(pd, placeDist(P[id], x, z));
      if (pd < 2) continue;
      const v = fieldAt(x, z) === 1 ? 255 : 150 + 105 * (0.5 + 0.5 * n5(x / 30, z / 30));
      GRASS[j * GN + i] = v * smooth(2.2, 4, h);
    }

    // ---------- colisão ----------
    const colBoxes = boxes.filter((b) => !b[8]);
    for (const p of prisms) if (p[7] !== 'nc') { /* telhado: só visual */ }
    const circles = [];
    for (const c of cyls) if (!c[8]) circles.push([c[0], c[1], Math.max(c[2], c[7]), c[3], c[4]]);
    for (const t of trees) if (t[3] !== 3) circles.push([t[0], t[2], 0.35 * t[4] + 0.15, t[1] - 1, t[1] + 8 * t[4]]);
    for (const r of rocks) circles.push([r[0], r[2], r[3] * 0.85, r[1] - 2, r[1] + r[3] * 0.9]);
    const CG = new Map(), CC = 8;
    const addCell = (x0, z0, x1, z1, item) => { for (let cx = Math.floor(x0 / CC); cx <= Math.floor(x1 / CC); cx++) for (let cz = Math.floor(z0 / CC); cz <= Math.floor(z1 / CC); cz++) { const key = cx * 4096 + cz; let a = CG.get(key); if (!a) CG.set(key, (a = [])); a.push(item); } };
    for (const b of colBoxes) addCell(b[0], b[2], b[3], b[5], { b });
    for (const c of circles) addCell(c[0] - c[2], c[1] - c[2], c[0] + c[2], c[1] + c[2], { c });
    for (const p of prisms) addCell(p[0], p[2], p[3], p[5], { p });
    function near(x, z) { return CG.get(Math.floor(x / CC) * 4096 + Math.floor(z / CC)) || EMPTY; }
    const EMPTY = [];
    function bridgeH(x, z, feet) {
      let best = -1e9;
      for (const br of bridges) {
        const s = br.s;
        if (x < Math.min(s[0].x, s[s.length - 1].x) - 15 || x > Math.max(s[0].x, s[s.length - 1].x) + 15 || z < Math.min(s[0].z, s[s.length - 1].z) - 15 || z > Math.max(s[0].z, s[s.length - 1].z) + 15) continue;
        for (let i = 0; i < s.length - 1; i++) {
          const d = segDist(x, z, s[i].x, s[i].z, s[i + 1].x, s[i + 1].z);
          if (d < br.w + 0.6) { const h = (s[i].h + s[i + 1].h) / 2 + 0.25; if (h <= feet + 0.6 && h > best) best = h; }
        }
      }
      return best;
    }

    return {
      seed, SIZE, HALF, STEP, N, H, COLS, GRASS, GN, roadM, places: Object.values(P), P, LAKE, RIVER,
      roads, bridges, boxes, prisms, cyls, props, trees, rocks, lights, circles,
      sampleH, slopeAt, placeDist, near, bridgeH, fieldAt
    };
  }
  return { generate, makeNoise, rng, SIZE, HALF };
});
