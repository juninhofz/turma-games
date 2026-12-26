/* ILHA ZERO — etapa 1: o mapa.
 * Desenha a ilha gerada por world.js, com boneco em terceira pessoa, avião, queda livre e paraquedas.
 */
'use strict';
(function () {
  const $ = (id) => document.getElementById(id);
  const MOBILE = matchMedia('(pointer: coarse)').matches;
  const QUAL = localStorage.getItem('iz_q') || (MOBILE ? 'baixa' : 'alta');
  const Q = {
    baixa: { pr: Math.min(devicePixelRatio, 1), shadow: 0, grass: 0, gr: 0, trees: 800 },
    media: { pr: Math.min(devicePixelRatio, 1.25), shadow: 1024, grass: 26000, gr: 28, trees: 1200 },
    alta: { pr: Math.min(devicePixelRatio, 2), shadow: 2048, grass: 70000, gr: 42, trees: 2200 }
  }[QUAL];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const lin = (v) => Math.pow(v, 2.2);

  let W;
  const setLoad = (t) => { $('loadTxt').textContent = t; };

  // ---------------- texturas desenhadas ----------------
  function canvasTex(size, draw, rep) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d'); draw(g, size);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    if (rep) t.repeat.set(rep, rep);
    return t;
  }
  function noiseFill(g, s, lo, hi, n) {
    const im = g.getImageData(0, 0, s, s), d = im.data;
    for (let i = 0; i < d.length; i += 4) { const r = lo + Math.random() * (hi - lo); d[i] = d[i] * r; d[i + 1] = d[i + 1] * r; d[i + 2] = d[i + 2] * r; }
    g.putImageData(im, 0, 0);
    for (let k = 0; k < (n || 0); k++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`; g.beginPath(); g.arc(Math.random() * s, Math.random() * s, 4 + Math.random() * 20, 0, 7); g.fill(); }
  }
  const TEX = {};
  function makeTextures() {
    TEX.ground = canvasTex(256, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); noiseFill(g, s, 0.82, 1, 60); });
    TEX.p = canvasTex(256, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); noiseFill(g, s, 0.9, 1, 30); });
    TEX.b = canvasTex(256, (g, s) => {
      g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, s, s);
      const bh = s / 8, bw = s / 4;
      for (let r = 0; r < 8; r++) for (let c = -1; c < 5; c++) { const x = c * bw + (r % 2) * bw / 2; g.fillStyle = `rgb(${235 + Math.random() * 20},${235 + Math.random() * 20},${235 + Math.random() * 20})`; g.fillRect(x + 2, r * bh + 2, bw - 4, bh - 4); }
      noiseFill(g, s, 0.85, 1);
    });
    TEX.w = canvasTex(256, (g, s) => {
      for (let r = 0; r < 8; r++) { const v = 220 + Math.random() * 35; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, r * s / 8, s, s / 8); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, r * s / 8, s, 2); }
      for (let k = 0; k < 120; k++) { g.fillStyle = 'rgba(0,0,0,.05)'; g.fillRect(Math.random() * s, Math.random() * s, 30 + Math.random() * 60, 1); }
      noiseFill(g, s, 0.88, 1);
    });
    TEX.m = canvasTex(256, (g, s) => {
      for (let c = 0; c < 16; c++) { const gr = g.createLinearGradient(c * s / 16, 0, (c + 1) * s / 16, 0); gr.addColorStop(0, '#e6e6e6'); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(1, '#c4c4c4'); g.fillStyle = gr; g.fillRect(c * s / 16, 0, s / 16, s); }
      noiseFill(g, s, 0.9, 1, 20);
    });
    TEX.r = canvasTex(256, (g, s) => {
      g.fillStyle = '#ddd'; g.fillRect(0, 0, s, s);
      for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) { const v = 225 + Math.random() * 30; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.ellipse(c * s / 10 + (r % 2) * s / 20, r * s / 10 + s / 14, s / 21, s / 14, 0, 0, Math.PI); g.fill(); }
      noiseFill(g, s, 0.88, 1);
    });
    const road = (kind) => canvasTex(256, (g, s) => {
      g.fillStyle = kind === 'dirt' ? '#8d7656' : kind === 'runway' ? '#4a4c50' : '#46484c'; g.fillRect(0, 0, s, s);
      noiseFill(g, s, 0.8, 1.08, 40);
      if (kind === 'main') { g.fillStyle = '#e8d36a'; for (let y = 0; y < s; y += 64) g.fillRect(s / 2 - 3, y, 6, 36); g.fillStyle = '#dcdcdc'; g.fillRect(10, 0, 4, s); g.fillRect(s - 14, 0, 4, s); }
      if (kind === 'street') { g.fillStyle = '#e8e8e8'; for (let y = 0; y < s; y += 64) g.fillRect(s / 2 - 2, y, 4, 30); }
      if (kind === 'runway') { g.fillStyle = '#f0f0f0'; for (let y = 0; y < s; y += 128) g.fillRect(s / 2 - 4, y, 8, 70); g.fillRect(6, 0, 5, s); g.fillRect(s - 11, 0, 5, s); }
      if (kind === 'dirt') { g.fillStyle = 'rgba(60,45,30,.3)'; g.fillRect(s * 0.25, 0, s * 0.12, s); g.fillRect(s * 0.63, 0, s * 0.12, s); }
    });
    TEX.roads = { main: road('main'), street: road('street'), runway: road('runway'), dirt: road('dirt') };
    for (const k in TEX.roads) TEX.roads[k].colorSpace = THREE.SRGBColorSpace;
  }

  // ---------------- montador de geometria ----------------
  class GB {
    constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
    v(x, y, z, nx, ny, nz, u, w, col) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, w); this.c.push(col[0], col[1], col[2]); return this.p.length / 3 - 1; }
    quad(a, b, c, d, n, col, uw, vh) {
      const s = this.v(a[0], a[1], a[2], n[0], n[1], n[2], 0, 0, col); this.v(b[0], b[1], b[2], n[0], n[1], n[2], uw, 0, col); this.v(c[0], c[1], c[2], n[0], n[1], n[2], uw, vh, col); this.v(d[0], d[1], d[2], n[0], n[1], n[2], 0, vh, col);
      this.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
    }
    poly(vs, col, sc) {
      const [a, b, c] = vs, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const s = this.p.length / 3;
      for (const q of vs) { const uu = Math.abs(nx) > 0.7 ? q[2] : q[0], vv = Math.abs(ny) > 0.7 ? q[2] : q[1]; this.v(q[0], q[1], q[2], nx, ny, nz, uu / sc, vv / sc, col); }
      for (let k = 1; k < vs.length - 1; k++) this.i.push(s, s + k, s + k + 1);
    }
    box(x0, y0, z0, x1, y1, z1, col, sc) {
      sc = sc || 2.5; const dx = (x1 - x0) / sc, dy = (y1 - y0) / sc, dz = (z1 - z0) / sc;
      this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], col, dx, dy);
      this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], col, dx, dy);
      this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], col, dz, dy);
      this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], col, dz, dy);
      this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], col, dx, dz);
      this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], col, dx, dz);
    }
    prism(x0, y0, z0, x1, y1, z1, axis, col) {
      const sc = 2;
      if (axis === 'x') {
        const zm = (z0 + z1) / 2;
        this.poly([[x1, y0, z0], [x0, y0, z0], [x0, y1, zm], [x1, y1, zm]], col, sc);
        this.poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, zm], [x0, y1, zm]], col, sc);
        this.poly([[x1, y0, z1], [x1, y0, z0], [x1, y1, zm]], col, sc);
        this.poly([[x0, y0, z0], [x0, y0, z1], [x0, y1, zm]], col, sc);
      } else {
        const xm = (x0 + x1) / 2;
        this.poly([[x0, y0, z0], [x0, y0, z1], [xm, y1, z1], [xm, y1, z0]], col, sc);
        this.poly([[x1, y0, z1], [x1, y0, z0], [xm, y1, z0], [xm, y1, z1]], col, sc);
        this.poly([[x0, y0, z1], [x1, y0, z1], [xm, y1, z1]], col, sc);
        this.poly([[x1, y0, z0], [x0, y0, z0], [xm, y1, z0]], col, sc);
      }
    }
    cyl(x, z, r, y0, y1, col, rt, seg) {
      seg = seg || 16; rt = rt == null ? r : rt;
      const s = this.p.length / 3, circ = 2 * Math.PI * r / 2.5, dr = (r - rt) / (y1 - y0);
      for (let k = 0; k <= seg; k++) {
        const a = (k / seg) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), l = Math.hypot(1, dr);
        this.v(x + c * r, y0, z + sn * r, c / l, dr / l, sn / l, (k / seg) * circ, 0, col);
        this.v(x + c * rt, y1, z + sn * rt, c / l, dr / l, sn / l, (k / seg) * circ, (y1 - y0) / 2.5, col);
      }
      for (let k = 0; k < seg; k++) { const a = s + k * 2; this.i.push(a, a + 1, a + 3, a, a + 3, a + 2); }
      const cI = this.v(x, y1, z, 0, 1, 0, 0, 0, col);
      for (let k = 0; k <= seg; k++) { const a = (k / seg) * Math.PI * 2; this.v(x + Math.cos(a) * rt, y1, z + Math.sin(a) * rt, 0, 1, 0, Math.cos(a), Math.sin(a), col); }
      for (let k = 0; k < seg; k++) this.i.push(cI, cI + 2 + k, cI + 1 + k);
    }
    geo() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
      g.setIndex(this.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
      g.computeBoundingSphere();
      return g;
    }
  }
  const hexLin = (h) => [lin(((h >> 16) & 255) / 255), lin(((h >> 8) & 255) / 255), lin((h & 255) / 255)];

  // ---------------- cena ----------------
  let renderer, scene, camera, sun, hemi, clock;
  const U = { time: { value: 0 } };
  const SKY_TOP = new THREE.Color(0x3f7fd0), SKY_HOR = new THREE.Color(0xcfe3f2), FOG = new THREE.Color(0xc4dbea);
  const SUN_DIR = new THREE.Vector3(-0.45, 0.72, 0.52).normalize();
  function initScene() {
    renderer = new THREE.WebGLRenderer({ antialias: !MOBILE, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Q.pr);
    renderer.setSize(innerWidth, innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = !!Q.shadow;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    $('game').appendChild(renderer.domElement);
    scene = new THREE.Scene();
    scene.fog = new THREE.Fog(FOG, 300, 2400);
    scene.background = FOG;
    camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.2, 7000);
    hemi = new THREE.HemisphereLight(0xcfe4ff, 0x6a5a3c, 1.25); scene.add(hemi);
    sun = new THREE.DirectionalLight(0xfff0d8, 2.7);
    if (Q.shadow) {
      sun.castShadow = true; sun.shadow.mapSize.set(Q.shadow, Q.shadow);
      const s = Q.shadow > 1024 ? 95 : 65, c = sun.shadow.camera;
      c.left = -s; c.right = s; c.top = s; c.bottom = -s; c.near = 1; c.far = 900;
      sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
    }
    scene.add(sun); scene.add(sun.target);
    clock = new THREE.Clock();
    addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
  }

  function buildSky() {
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: SKY_TOP }, hor: { value: SKY_HOR }, sun: { value: SUN_DIR }, time: U.time },
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position = p.xyww; }',
      fragmentShader: `uniform vec3 top, hor, sun; uniform float time; varying vec3 vD;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*n(p); p*=2.03; a*=.5; } return s; }
        void main(){
          vec3 d = normalize(vD); float y = max(d.y, 0.);
          vec3 c = mix(hor, top, pow(y, .55));
          if (d.y < 0.) c = mix(hor, vec3(.62,.72,.78), min(1., -d.y*4.));
          float sd = max(dot(d, sun), 0.);
          c += vec3(1., .85, .6) * pow(sd, 18.) * .35 + vec3(1.,.95,.85) * smoothstep(.9994, .9998, sd) * 2.5;
          if (d.y > 0.02) {
            vec2 uv = d.xz / (d.y + .12) * 1.6 + vec2(time*.004, time*.002);
            float cl = smoothstep(.5, .78, fbm(uv));
            c = mix(c, mix(vec3(1.), vec3(.82,.86,.9), smoothstep(.6,.95,fbm(uv*1.7+3.))), cl * smoothstep(.02, .25, d.y) * .9);
          }
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 32, 16), m);
    sky.renderOrder = -1; sky.frustumCulled = false;
    scene.add(sky);
    return sky;
  }

  // textura de altura (meia precisão) e da grama
  let hTex, gTex, cTex;
  function dataTextures() {
    const N = W.N, half = new Uint16Array(N * N);
    for (let k = 0; k < N * N; k++) half[k] = THREE.DataUtils.toHalfFloat(W.H[k]);
    hTex = new THREE.DataTexture(half, N, N, THREE.RedFormat, THREE.HalfFloatType);
    hTex.magFilter = hTex.minFilter = THREE.LinearFilter; hTex.needsUpdate = true;
    gTex = new THREE.DataTexture(W.GRASS, W.GN, W.GN, THREE.RedFormat, THREE.UnsignedByteType);
    gTex.magFilter = gTex.minFilter = THREE.LinearFilter; gTex.needsUpdate = true;
    const cd = new Uint8Array(N * N * 4);
    for (let k = 0; k < N * N; k++) { cd[k * 4] = W.COLS[k * 3] * 255; cd[k * 4 + 1] = W.COLS[k * 3 + 1] * 255; cd[k * 4 + 2] = W.COLS[k * 3 + 2] * 255; cd[k * 4 + 3] = 255; }
    cTex = new THREE.DataTexture(cd, N, N, THREE.RGBAFormat); cTex.colorSpace = THREE.SRGBColorSpace;
    cTex.magFilter = cTex.minFilter = THREE.LinearFilter; cTex.needsUpdate = true;
  }

  // ---------------- terreno ----------------
  const CH = 8, CS = 2048 / CH; // 8x8 pedaços de 256 m
  function terrainGeo(ci, cj, step) {
    const N = W.N, H = W.H, seg = (CS / W.STEP) / step, i0 = ci * (CS / W.STEP), j0 = cj * (CS / W.STEP);
    const pos = [], nor = [], col = [], uv = [], idx = [];
    const vert = (i, j, drop) => {
      const k = j * N + i, x = -W.HALF + i * W.STEP, z = -W.HALF + j * W.STEP;
      const hl = H[j * N + Math.max(0, i - 1)], hr = H[j * N + Math.min(N - 1, i + 1)], hu = H[Math.max(0, j - 1) * N + i], hd = H[Math.min(N - 1, j + 1) * N + i];
      let nx = hl - hr, ny = 2 * W.STEP, nz = hu - hd; const l = Math.hypot(nx, ny, nz);
      pos.push(x, H[k] - (drop || 0), z); nor.push(nx / l, ny / l, nz / l);
      col.push(lin(W.COLS[k * 3]), lin(W.COLS[k * 3 + 1]), lin(W.COLS[k * 3 + 2])); uv.push(x / 7, z / 7);
      return pos.length / 3 - 1;
    };
    const g = [];
    for (let b = 0; b <= seg; b++) { g[b] = []; for (let a = 0; a <= seg; a++) g[b][a] = vert(i0 + a * step, j0 + b * step); }
    for (let b = 0; b < seg; b++) for (let a = 0; a < seg; a++) { const p = g[b][a], q = g[b][a + 1], r = g[b + 1][a], s = g[b + 1][a + 1]; idx.push(p, r, q, q, r, s); }
    // saias para esconder frestas entre níveis de detalhe
    const skirt = (list, flip) => { const d = list.map(([a, b]) => vert(i0 + a * step, j0 + b * step, 6)); for (let k = 0; k < list.length - 1; k++) { const t0 = g[list[k][1]][list[k][0]], t1 = g[list[k + 1][1]][list[k + 1][0]], b0 = d[k], b1 = d[k + 1]; if (flip) idx.push(t0, t1, b0, t1, b1, b0); else idx.push(t0, b0, t1, t1, b0, b1); } };
    const top = [], bot = [], lef = [], rig = [];
    for (let a = 0; a <= seg; a++) { top.push([a, 0]); bot.push([a, seg]); lef.push([0, a]); rig.push([seg, a]); }
    skirt(top, false); skirt(bot, true); skirt(lef, true); skirt(rig, false);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeBoundingSphere();
    return geo;
  }
  function buildTerrain() {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: TEX.ground, roughness: 0.97, metalness: 0 });
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
        .replace('#include <map_fragment>', `vec4 t1 = texture2D(map, vMapUv); vec4 t2 = texture2D(map, vWp.xz/37.); diffuseColor.rgb *= mix(t1.rgb, vec3(1.), .25) * (.86 + .28*t2.r);`);
    };
    for (let cj = 0; cj < CH; cj++) for (let ci = 0; ci < CH; ci++) {
      const lod = new THREE.LOD();
      const hi = new THREE.Mesh(terrainGeo(ci, cj, 1), mat), lo = new THREE.Mesh(terrainGeo(ci, cj, 4), mat);
      hi.receiveShadow = true; lo.receiveShadow = true;
      lod.addLevel(hi, 0); lod.addLevel(lo, 520);
      scene.add(lod);
    }
    // fundo do mar além do mapa
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), new THREE.MeshBasicMaterial({ color: 0x0d3550 }));
    fl.rotation.x = -Math.PI / 2; fl.position.y = -26; scene.add(fl);
  }

  // ---------------- água ----------------
  function buildWater() {
    const m = new THREE.ShaderMaterial({
      uniforms: { time: U.time, hTex: { value: hTex }, sun: { value: SUN_DIR }, sky: { value: SKY_TOP }, hor: { value: SKY_HOR }, fogC: { value: FOG }, fogN: { value: 300 }, fogF: { value: 2400 } },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float time, fogN, fogF; uniform sampler2D hTex; uniform vec3 sun, sky, hor, fogC; varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        void main(){
          vec2 uv = (vW.xz + 1024.) / 2048.;
          float th = texture2D(hTex, clamp(uv, 0., 1.)).r;
          float out_ = step(1., max(abs(vW.x), abs(vW.z)) / 1024.);
          float depth = mix(max(0., -th), 30., out_);
          vec2 p = vW.xz;
          float w1 = n(p*.18 + vec2(time*.35, time*.2)), w2 = n(p*.47 - vec2(time*.5, -time*.3)), w3 = n(p*1.3 + vec2(time*.9, time*.6));
          vec3 nrm = normalize(vec3((w1-.5)*.5 + (w2-.5)*.35 + (w3-.5)*.18, 1., (w2-.5)*.5 + (w3-.5)*.3 - (w1-.5)*.2));
          vec3 V = normalize(cameraPosition - vW);
          float fr = pow(1. - max(dot(nrm, V), 0.), 4.);
          vec3 shallow = vec3(.22,.72,.70), mid = vec3(.05,.42,.55), deep = vec3(.02,.17,.32);
          vec3 c = mix(shallow, mid, smoothstep(0., 3.5, depth));
          c = mix(c, deep, smoothstep(3., 18., depth));
          c = mix(c, mix(hor, sky, .4), fr * .6);
          vec3 R = reflect(-V, nrm);
          c += vec3(1., .92, .8) * pow(max(dot(R, sun), 0.), 140.) * 2.2;
          float foam = (1. - smoothstep(0., 1.1, depth)) * smoothstep(.35, .75, n(p*.9 + vec2(time*.6, 0.)) + .35 * sin(depth*6. - time*2.));
          c = mix(c, vec3(.95), clamp(foam, 0., .85) * (1. - out_));
          float d = length(cameraPosition - vW);
          c = mix(c, fogC, smoothstep(fogN, fogF, d));
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000, 1, 1), m);
    water.rotation.x = -Math.PI / 2; water.position.y = 0;
    scene.add(water);
    return m;
  }

  // ---------------- estradas ----------------
  function buildRoads() {
    const groups = {};
    for (const rd of W.roads) {
      const S = rd.s; if (S.length < 2) continue;
      const g = groups[rd.type] || (groups[rd.type] = { p: [], u: [], i: [] });
      const yOff = rd.type === 'street' ? (rd.axis === 'x' ? 0.1 : 0.13) : rd.type === 'runway' ? 0.12 : 0.09;
      let dist = 0;
      for (let k = 0; k < S.length; k++) {
        const a = S[Math.max(0, k - 1)], b = S[Math.min(S.length - 1, k + 1)];
        const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
        if (k > 0) dist += Math.hypot(S[k].x - S[k - 1].x, S[k].z - S[k - 1].z);
        const p = S[k], w = rd.w;
        for (const sd of [-1, 1]) {
          const x = p.x + nx * w * sd, z = p.z + nz * w * sd;
          const y = p.bridge ? p.h + 0.25 : Math.max(p.h, W.sampleH(x, z), W.sampleH(p.x, p.z)) + yOff;
          g.p.push(x, y, z); g.u.push(sd < 0 ? 0 : 1, dist / (w * 2));
        }
        if (k > 0) { const s = g.p.length / 3 - 4; g.i.push(s, s + 2, s + 1, s + 1, s + 2, s + 3); }
      }
    }
    for (const t in groups) {
      const g = groups[t], geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.u, 2));
      geo.setIndex(g.i); geo.computeVertexNormals();
      const m = new THREE.MeshStandardMaterial({ map: TEX.roads[t], roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; scene.add(mesh);
    }
    // pontes: guarda-corpo, pilares e laje
    const gb = new GB(), cc = hexLin(0x9a968e);
    for (const br of W.bridges) {
      const S = br.s;
      for (let k = 0; k < S.length - 1; k++) {
        const a = S[k], b = S[k + 1], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
        for (const sd of [-1, 1]) {
          const w = br.w + 0.3, ax = a.x + nx * w * sd, az = a.z + nz * w * sd, bx = b.x + nx * w * sd, bz = b.z + nz * w * sd;
          gb.poly([[ax, a.h + 0.2, az], [bx, b.h + 0.2, bz], [bx, b.h + 1.3, bz], [ax, a.h + 1.3, az]].slice(sd < 0 ? 0 : 0), cc, 2);
          gb.poly([[bx, b.h + 0.2, bz], [ax, a.h + 0.2, az], [ax, a.h + 1.3, az], [bx, b.h + 1.3, bz]], cc, 2);
        }
        const w = br.w + 0.3;
        gb.poly([[a.x - nx * w, a.h - 0.6, a.z - nz * w], [a.x + nx * w, a.h - 0.6, a.z + nz * w], [b.x + nx * w, b.h - 0.6, b.z + nz * w], [b.x - nx * w, b.h - 0.6, b.z - nz * w]], hexLin(0x7d7a73), 2);
        gb.poly([[a.x - nx * w, a.h + 0.2, a.z - nz * w], [b.x - nx * w, b.h + 0.2, b.z - nz * w], [b.x + nx * w, b.h + 0.2, b.z + nz * w], [a.x + nx * w, a.h + 0.2, a.z + nz * w]], hexLin(0x6f6d68), 2);
        if (k % 5 === 2) gb.box(a.x - 1, -6, a.z - 1, a.x + 1, a.h - 0.5, a.z + 1, hexLin(0x8a877f));
      }
    }
    const bm = new THREE.Mesh(gb.geo(), new THREE.MeshStandardMaterial({ vertexColors: true, map: TEX.p, roughness: 0.9, side: THREE.DoubleSide }));
    bm.castShadow = bm.receiveShadow = true; scene.add(bm);
  }

  // ---------------- construções e objetos ----------------
  const chunkKey = (x, z) => clamp(Math.floor((x + 1024) / CS), 0, CH - 1) + clamp(Math.floor((z + 1024) / CS), 0, CH - 1) * CH;
  function buildStructures() {
    const per = {};
    const gbFor = (x, z, k) => { const key = chunkKey(x, z) + k; return per[key] || (per[key] = { k, gb: new GB() }); };
    for (const b of W.boxes) gbFor((b[0] + b[3]) / 2, (b[2] + b[5]) / 2, b[7]).gb.box(b[0], b[1], b[2], b[3], b[4], b[5], hexLin(b[6]), b[7] === 'b' ? 3 : 2.5);
    for (const p of W.prisms) gbFor((p[0] + p[3]) / 2, (p[2] + p[5]) / 2, p[8]).gb.prism(p[0], p[1], p[2], p[3], p[4], p[5], p[6], hexLin(p[7]));
    for (const c of W.cyls) gbFor(c[0], c[1], c[6]).gb.cyl(c[0], c[1], c[2], c[3], c[4], hexLin(c[5]), c[7], c[9]);
    props(gbFor);
    const mats = {};
    for (const k of ['p', 'b', 'w', 'm', 'r']) mats[k] = new THREE.MeshStandardMaterial({ vertexColors: true, map: TEX[k], roughness: k === 'm' ? 0.55 : 0.88, metalness: k === 'm' ? 0.35 : 0 });
    mats.dark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    for (const key in per) {
      const { k, gb } = per[key];
      if (!gb.p.length) continue;
      const mesh = new THREE.Mesh(gb.geo(), mats[k] || mats.p);
      mesh.castShadow = true; mesh.receiveShadow = true;
      scene.add(mesh);
    }
  }
  const fx = { smoke: [], blink: [], sock: [] };
  function props(gbFor) {
    for (const pr of W.props) {
      const [t, x, y, z] = pr;
      if (t === 'wheels') {
        const g = gbFor(x, z, 'dark').gb, al = pr[4], c = hexLin(0x1a1a1a);
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const wx = x + (al ? a * 1.4 : a * 0.95), wz = z + (al ? b * 0.95 : b * 1.4); g.box(wx - (al ? 0.35 : 0.15), y, wz - (al ? 0.15 : 0.35), wx + (al ? 0.35 : 0.15), y + 0.7, wz + (al ? 0.15 : 0.35), c); }
      } else if (t === 'cross') { const g = gbFor(x, z, 'm').gb, c = hexLin(0xd4af37); g.box(x - 0.12, y, z - 0.12, x + 0.12, y + 2.2, z + 0.12, c); g.box(x - 0.7, y + 1.3, z - 0.12, x + 0.7, y + 1.55, z + 0.12, c); }
      else if (t === 'fountain') { const g = gbFor(x, z, 'p').gb; g.cyl(x, z, 2.7, y + 0.5, y + 0.62, hexLin(0x4aa8c8), 2.7, 20); g.cyl(x, z, 0.4, y, y + 2.2, hexLin(0xbdb6a8), 0.3, 10); }
      else if (t === 'park') { const g = gbFor(x, z, 'p').gb; g.box(x - pr[4] / 2 + 1, y, z - pr[5] / 2 + 1, x + pr[4] / 2 - 1, y + 0.05, z + pr[5] / 2 - 1, hexLin(0x5f8f3a)); }
      else if (t === 'bench') { const g = gbFor(x, z, 'w').gb, c = hexLin(0x7a5a3c); g.box(x - 1, y + 0.4, z - 0.25, x + 1, y + 0.5, z + 0.25, c); g.box(x - 1, y + 0.5, z + 0.2, x + 1, y + 0.95, z + 0.28, c); g.box(x - 0.9, y, z - 0.2, x - 0.8, y + 0.4, z + 0.2, c); g.box(x + 0.8, y, z - 0.2, x + 0.9, y + 0.4, z + 0.2, c); }
      else if (t === 'smoke') fx.smoke.push([x, y, z]);
      else if (t === 'bollard') { gbFor(x, z, 'm').gb.cyl(x, z, 0.3, y, y + 0.7, hexLin(0x333333), 0.35, 8); }
      else if (t === 'glass') { const g = gbFor(x, z, 'm').gb, c = hexLin(0x6fa7c9); g.box(x - pr[4] / 2, y, z - pr[6] / 2, x + pr[4] / 2, y + 0.05, z + pr[6] / 2, c); }
      else if (t === 'plane') { airplaneMesh(gbFor(x, z, 'm').gb, x, y, z, pr[4] ? 0x2e86c1 : 0xe74c3c, 0.5); }
      else if (t === 'heli') { const g = gbFor(x, z, 'p').gb, c = hexLin(0xf2f2f2); g.box(x - 7, y, z - 0.25, x + 7, y + 0.02, z + 0.25, c); g.box(x - 0.25, y, z - 7, x + 0.25, y + 0.02, z + 7, c); const m = gbFor(x, z, 'm').gb, h = hexLin(0x4b5a3f); m.box(x - 1.3, y + 0.5, z - 2.6, x + 1.3, y + 2.8, z + 2.2, h); m.box(x - 0.4, y + 1.5, z + 2.2, x + 0.4, y + 2.2, z + 8.5, h); m.box(x - 0.1, y + 3, z - 6, x + 0.1, y + 3.1, z + 6, hexLin(0x222222)); m.box(x - 6, y + 3, z - 0.1, x + 6, y + 3.1, z + 0.1, hexLin(0x222222)); m.box(x - 1.4, y, z - 2, x - 1.2, y + 0.5, z + 1.6, hexLin(0x222222)); m.box(x + 1.2, y, z - 2, x + 1.4, y + 0.5, z + 1.6, hexLin(0x222222)); }
      else if (t === 'boat') { const g = gbFor(x, z, 'w').gb, al = pr[4], c = hexLin([0xd35400, 0x2e86c1, 0xf4f6f7][Math.abs(Math.round(x)) % 3]); if (al) { g.box(x - 3.5, -0.3, z - 1.2, x + 3.5, 0.7, z + 1.2, c); g.prism(x + 3.5, -0.3, z - 1.2, x + 5, 0.7, z + 1.2, 'z', c); } else { g.box(x - 1.2, -0.3, z - 3.5, x + 1.2, 0.7, z + 3.5, c); g.prism(x - 1.2, -0.3, z + 3.5, x + 1.2, 0.7, z + 5, 'x', c); } g.box(x - 0.08, 0.7, z - 0.08, x + 0.08, 4.5, z + 0.08, hexLin(0x6e5139)); }
      else if (t === 'rack') { const g = gbFor(x, z, 'w').gb, c = hexLin(0x6e5139); g.box(x - 0.08, y, z - 1.5, x + 0.08, y + 2, z - 1.35, c); g.box(x - 0.08, y, z + 1.35, x + 0.08, y + 2, z + 1.5, c); g.box(x - 0.05, y + 1.8, z - 1.5, x + 0.05, y + 1.9, z + 1.5, c); }
      else if (t === 'silotop') { gbFor(x, z, 'm').gb.cyl(x, z, 3.05, y, y + 1.6, hexLin(0xa9b0b6), 0.4, 18); }
      else if (t === 'windsock') { const g = gbFor(x, z, 'm').gb; g.box(x - 0.08, y, z - 0.08, x + 0.08, y + 6, z + 0.08, hexLin(0xdddddd)); fx.sock.push([x, y + 6, z]); }
      else if (t === 'campfire') { const g = gbFor(x, z, 'p').gb; for (let q = 0; q < 8; q++) { const a = q / 8 * 6.28; g.box(x + Math.cos(a) * 1.2 - 0.25, y, z + Math.sin(a) * 1.2 - 0.25, x + Math.cos(a) * 1.2 + 0.25, y + 0.35, z + Math.sin(a) * 1.2 + 0.25, hexLin(0x777777)); } for (let q = 0; q < 4; q++) { const a = q / 4 * 6.28 + 0.4; const l = gbFor(x, z, 'w').gb; l.box(x + Math.cos(a) * 2.6 - 1, y, z + Math.sin(a) * 2.6 - 0.25, x + Math.cos(a) * 2.6 + 1, y + 0.45, z + Math.sin(a) * 2.6 + 0.25, hexLin(0x6e5139)); } }
      else if (t === 'banner') { const g = gbFor(x, z, 'w').gb; g.box(x - 0.08, y, z - 0.08, x + 0.08, y + 6, z + 0.08, hexLin(0x553322)); g.box(x + 0.08, y + 3.6, z - 0.03, x + 2.6, y + 5.8, z + 0.03, hexLin(0x9b1c1c)); }
      else if (t === 'radio') {
        const g = gbFor(x, z, 'm').gb, c = hexLin(0xc0392b), w2 = hexLin(0xeeeeee);
        for (let s = 0; s < 10; s++) { const y0 = y + s * 4.4, r0 = 2.5 * (1 - s / 11), r1 = 2.5 * (1 - (s + 1) / 11), cc = s % 2 ? w2 : c; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.poly([[x + a * r0 - 0.15, y0, z + b * r0], [x + a * r1 - 0.15, y0 + 4.4, z + b * r1], [x + a * r1 + 0.15, y0 + 4.4, z + b * r1], [x + a * r0 + 0.15, y0, z + b * r0]], cc, 2); g.box(x - r1, y0 + 4.2, z - r1, x + r1, y0 + 4.4, z + r1, cc); }
        g.box(x - 0.1, y + 44, z - 0.1, x + 0.1, y + 52, z + 0.1, w2);
        fx.blink.push([x, y + 52.3, z]);
      }
    }
    // postes
    for (const l of W.lights) {
      if (l[3]) { fx.blink.push([l[0], l[1], l[2]]); continue; }
      const g = gbFor(l[0], l[2], 'm').gb, c = hexLin(0x4a4f55);
      g.cyl(l[0], l[2], 0.09, l[1], l[1] + 6, c, 0.07, 6); g.box(l[0] - 1.2, l[1] + 5.9, l[2] - 0.1, l[0] + 0.05, l[1] + 6.05, l[2] + 0.1, c); g.box(l[0] - 1.25, l[1] + 5.75, l[2] - 0.18, l[0] - 0.6, l[1] + 5.9, l[2] + 0.18, hexLin(0xfff2c0));
    }
  }
  function airplaneMesh(g, x, y, z, color, s) {
    const c = hexLin(color), w = hexLin(0xeeeeee), d = hexLin(0x333a44);
    // corpo ao longo de z
    g.box(x - 1 * s * 2, y + 1.4 * s * 2, z - 6 * s * 2, x + 1 * s * 2, y + 3.2 * s * 2, z + 6 * s * 2, w);
    g.box(x - 0.95 * s * 2, y + 2.6 * s * 2, z - 5.2 * s * 2, x + 0.95 * s * 2, y + 3.1 * s * 2, z - 3.5 * s * 2, d);
    g.box(x - 7 * s * 2, y + 2.1 * s * 2, z - 2 * s * 2, x + 7 * s * 2, y + 2.4 * s * 2, z + 0.2 * s * 2, c);
    g.box(x - 2.6 * s * 2, y + 2.5 * s * 2, z + 5 * s * 2, x + 2.6 * s * 2, y + 2.7 * s * 2, z + 6 * s * 2, c);
    g.box(x - 0.12 * s * 2, y + 2.7 * s * 2, z + 4.8 * s * 2, x + 0.12 * s * 2, y + 4.6 * s * 2, z + 6 * s * 2, c);
    g.box(x - 0.15, y, z - 3 * s * 2, x + 0.15, y + 1.4 * s * 2, z - 2.6 * s * 2, d);
    g.box(x - 1.6 * s * 2, y, z + 0.2, x - 1.3 * s * 2, y + 1.4 * s * 2, z + 0.6, d); g.box(x + 1.3 * s * 2, y, z + 0.2, x + 1.6 * s * 2, y + 1.4 * s * 2, z + 0.6, d);
  }

  // ---------------- árvores e pedras ----------------
  let treeChunks = [];
  function treeGeos() {
    const mk = (fn) => { const g = new GB(); fn(g); return g.geo(); };
    const bark = hexLin(0x6b4a2f), pine = hexLin(0x2f5a2c), pine2 = hexLin(0x3a6a33), leaf = hexLin(0x4f8a35), leaf2 = hexLin(0x5d9a3c), birch = hexLin(0xe8e4da), bush = hexLin(0x4a7f32);
    const ico = (g, x, y, z, r, col, sy) => {
      const ge = new THREE.IcosahedronGeometry(r, 1), p = ge.attributes.position;
      for (let k = 0; k < p.count; k++) { const j = 1 + (Math.sin(k * 12.9898) * 43758.5453 % 1) * 0.22; p.setXYZ(k, p.getX(k) * j, p.getY(k) * j * (sy || 1), p.getZ(k) * j); }
      const ng = ge.toNonIndexed(); ng.computeVertexNormals(); const pp = ng.attributes.position, nn = ng.attributes.normal;
      const s = g.p.length / 3;
      for (let k = 0; k < pp.count; k++) g.v(pp.getX(k) + x, pp.getY(k) + y, pp.getZ(k) + z, nn.getX(k), nn.getY(k), nn.getZ(k), 0, 0, col);
      for (let k = 0; k < pp.count; k++) g.i.push(s + k);
    };
    const cone = (g, y0, y1, r, col) => {
      const seg = 9, s = g.p.length / 3;
      for (let k = 0; k < seg; k++) {
        const a0 = k / seg * 6.283, a1 = (k + 1) / seg * 6.283, am = (a0 + a1) / 2, ny = r / (y1 - y0);
        const l = Math.hypot(1, ny);
        const j0 = 1 + 0.15 * Math.sin(k * 3.7 + y0), j1 = 1 + 0.15 * Math.sin((k + 1) * 3.7 + y0);
        g.v(Math.cos(a1) * r * j1, y0 - 0.3 * j1, Math.sin(a1) * r * j1, Math.cos(am) / l, ny / l, Math.sin(am) / l, 0, 0, col);
        g.v(Math.cos(a0) * r * j0, y0 - 0.3 * j0, Math.sin(a0) * r * j0, Math.cos(am) / l, ny / l, Math.sin(am) / l, 0, 0, col);
        g.v(0, y1, 0, Math.cos(am) / l, ny / l, Math.sin(am) / l, 0, 0, col);
      }
      for (let k = 0; k < seg * 3; k++) g.i.push(s + k);
    };
    return [
      mk((g) => { g.cyl(0, 0, 0.28, -0.5, 3, bark, 0.18, 6); cone(g, 2, 6.5, 2.6, pine); cone(g, 4.2, 8.6, 2.0, pine2); cone(g, 6.4, 10.6, 1.35, pine); }),
      mk((g) => { g.cyl(0, 0, 0.32, -0.5, 3.4, bark, 0.22, 6); ico(g, 0, 4.9, 0, 2.6, leaf, 0.85); ico(g, 1.3, 4.1, 0.7, 1.7, leaf2); ico(g, -1.1, 4.4, -0.8, 1.8, leaf2); ico(g, 0.2, 6.1, -0.3, 1.6, leaf); }),
      mk((g) => { g.cyl(0, 0, 0.18, -0.5, 6.5, birch, 0.1, 6); ico(g, 0, 6.6, 0, 1.7, hexLin(0x7fae45), 1.3); ico(g, 0.5, 5.2, 0.3, 1.2, hexLin(0x8cba4c)); }),
      mk((g) => { ico(g, 0, 0.5, 0, 1.1, bush, 0.75); ico(g, 0.7, 0.4, 0.3, 0.75, hexLin(0x5a8f38)); })
    ];
  }
  function rockGeo() {
    const ge = new THREE.DodecahedronGeometry(1, 1), p = ge.attributes.position;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), j = 0.8 + 0.4 * Math.abs(Math.sin(x * 5.1 + y * 3.3 + z * 7.7)); p.setXYZ(k, x * j, y * j * 0.7, z * j); }
    const ng = ge.toNonIndexed(); ng.computeVertexNormals();
    return ng;
  }
  function windMat(base) {
    base.onBeforeCompile = (s) => {
      s.uniforms.time = U.time;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;').replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        vec2 ip = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
        float sw = max(0., position.y - 1.5) * .035;
        transformed.x += sin(time * 1.3 + ip.x * .07 + ip.y * .05) * sw;
        transformed.z += cos(time * 1.1 + ip.y * .06) * sw * .7;
        #endif`);
    };
    return base;
  }
  function buildTrees() {
    const geos = treeGeos(), rg = rockGeo();
    const tm = windMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }));
    const rm = new THREE.MeshStandardMaterial({ color: 0x8d8a83, roughness: 0.95, flatShading: true, map: TEX.p });
    const byChunk = new Map();
    const add = (k, t, item) => { let c = byChunk.get(k); if (!c) byChunk.set(k, (c = { t: [[], [], [], []], r: [] })); if (t === 'r') c.r.push(item); else c.t[t].push(item); };
    for (const t of W.trees) add(chunkKey(t[0], t[2]), t[3], t);
    for (const r of W.rocks) add(chunkKey(r[0], r[2]), 'r', r);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
    for (const [k, c] of byChunk) {
      const group = new THREE.Group();
      const ci = k % CH, cj = Math.floor(k / CH);
      group.userData.cx = -1024 + (ci + 0.5) * CS; group.userData.cz = -1024 + (cj + 0.5) * CS;
      for (let t = 0; t < 4; t++) {
        const list = c.t[t]; if (!list.length) continue;
        const im = new THREE.InstancedMesh(geos[t], tm, list.length);
        list.forEach((tr, n) => {
          q.setFromAxisAngle(up, tr[5]); v.set(tr[0], tr[1], tr[2]); s.setScalar(tr[4]);
          m4.compose(v, q, s); im.setMatrixAt(n, m4);
          const h = 0.85 + ((n * 7919) % 100) / 330; col.setRGB(h, h * (0.95 + ((n * 31) % 10) / 100), h * 0.9); im.setColorAt(n, col);
        });
        im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere();
        group.add(im);
      }
      if (c.r.length) {
        const im = new THREE.InstancedMesh(rg, rm, c.r.length);
        c.r.forEach((r, n) => { q.setFromAxisAngle(up, r[4]); v.set(r[0], r[1] - r[3] * 0.25, r[2]); s.set(r[3], r[3], r[3] * 0.9); m4.compose(v, q, s); im.setMatrixAt(n, m4); });
        im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere();
        group.add(im);
      }
      scene.add(group); treeChunks.push(group);
    }
  }

  // ---------------- grama ----------------
  let grassMat;
  function buildGrass() {
    if (!Q.grass) return;
    const base = new THREE.BufferGeometry();
    base.setAttribute('position', new THREE.Float32BufferAttribute([-0.05, 0, 0, 0.05, 0, 0, 0.03, 0.3, 0.01, -0.03, 0.3, 0.01, 0, 0.62, 0.04], 3));
    base.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4]);
    const g = new THREE.InstancedBufferGeometry().copy(base);
    g.instanceCount = Q.grass;
    const off = new Float32Array(Q.grass * 4), R2 = Q.gr * 2;
    for (let k = 0; k < Q.grass; k++) { off[k * 4] = Math.random() * R2; off[k * 4 + 1] = Math.random() * R2; off[k * 4 + 2] = Math.random(); off[k * 4 + 3] = Math.random() * 6.283; }
    g.setAttribute('off', new THREE.InstancedBufferAttribute(off, 4));
    grassMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { time: U.time, ctr: { value: new THREE.Vector2() }, R: { value: Q.gr }, hTex: { value: hTex }, gTex: { value: gTex }, cTex: { value: cTex }, sun: { value: SUN_DIR }, fogC: { value: FOG } },
      vertexShader: `uniform float time, R; uniform vec2 ctr; uniform sampler2D hTex, gTex, cTex; attribute vec4 off; varying vec3 vC; varying float vT, vD;
        void main(){
          vec2 p = off.xy; vec2 b = ctr - R;
          p = b + mod(p - b, 2. * R);
          vec2 uv = (p + 1024.) / 2048.;
          float h = texture2D(hTex, uv).r, d = texture2D(gTex, uv).r;
          float dist = length(p - ctr);
          float s = step(off.z, d) * (1. - smoothstep(R * .7, R, dist));
          s *= .7 + off.z * .6;
          float c = cos(off.w), sn = sin(off.w);
          vec3 lp = position * s;
          lp.xz = mat2(c, -sn, sn, c) * lp.xz;
          float bend = position.y * position.y * 2.2;
          lp.x += sin(time * 2. + p.x * .3 + p.y * .2) * .12 * bend;
          lp.z += cos(time * 1.7 + p.x * .2) * .08 * bend;
          vec3 w = vec3(p.x, h, p.y) + lp;
          vC = texture2D(cTex, uv).rgb; vT = position.y / .62;
          vec4 mv = viewMatrix * vec4(w, 1.); vD = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform vec3 fogC; varying vec3 vC; varying float vT, vD;
        void main(){
          vec3 c = vC * mix(.55, 1.25, vT) * vec3(1., 1.04, .9);
          c *= 1.35;
          c = mix(c, fogC, smoothstep(300., 2400., vD));
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    const mesh = new THREE.Mesh(g, grassMat); mesh.frustumCulled = false; scene.add(mesh);
  }

  // ---------------- fumaça e luzes piscando ----------------
  let smokeSys, blinkSys, sockMeshes = [];
  function buildFx() {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    const n = fx.smoke.length * 24, pos = new Float32Array(n * 3);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    smokeSys = new THREE.Points(sg, new THREE.PointsMaterial({ map: tex, size: 16, transparent: true, opacity: 0.45, depthWrite: false, color: 0xdddddd }));
    smokeSys.frustumCulled = false; scene.add(smokeSys);
    const bp = new Float32Array(fx.blink.length * 3); fx.blink.forEach((b, k) => bp.set(b, k * 3));
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(bp, 3));
    blinkSys = new THREE.Points(bg, new THREE.PointsMaterial({ map: tex, size: 6, transparent: true, color: 0xff3b30, depthWrite: false, fog: false }));
    scene.add(blinkSys);
    for (const s of fx.sock) { const m = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.4, 8, 1, true), new THREE.MeshStandardMaterial({ color: 0xff7a1a, side: THREE.DoubleSide })); m.position.set(s[0], s[1], s[2]); m.rotation.z = Math.PI / 2; scene.add(m); sockMeshes.push(m); }
  }
  function updateFx(t) {
    const p = smokeSys.geometry.attributes.position;
    fx.smoke.forEach((s, k) => { for (let q = 0; q < 24; q++) { const ph = ((t * 0.08 + q / 24) % 1), i = k * 24 + q; p.setXYZ(i, s[0] + ph * 30 + Math.sin(q * 7 + t * 0.3) * 3 * ph, s[1] + ph * 40, s[2] + ph * 16 + Math.cos(q * 5) * 3 * ph); } });
    p.needsUpdate = true;
    blinkSys.material.opacity = Math.sin(t * 3) > 0 ? 1 : 0.15;
    for (const m of sockMeshes) { m.rotation.y = Math.sin(t * 0.5) * 0.4 + 0.6; m.rotation.x = Math.sin(t * 3.1) * 0.08; }
  }

  // ---------------- boneco ----------------
  function makeHuman(o) {
    o = o || {};
    const M = (c, r) => new THREE.MeshStandardMaterial({ color: c, roughness: r || 0.8 });
    const skin = M(o.skin || 0xd8a47f, 0.7), shirt = M(o.shirt || 0x3d5a80), pants = M(o.pants || 0x2b2f36), shoe = M(0x1c1c1c), hair = M(o.hair || 0x2a1b12), bag = M(0x5b6b3a), vest = M(0x4b5a3f);
    const cap = (r, l, m) => { const g = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 10), m); g.castShadow = true; return g; };
    const root = new THREE.Group(), hips = new THREE.Group(); hips.position.y = 0.95; root.add(hips);
    const pelvis = cap(0.16, 0.12, pants); pelvis.rotation.z = Math.PI / 2; pelvis.scale.set(1, 1.15, 0.85); hips.add(pelvis);
    const torso = new THREE.Group(); hips.add(torso);
    const chest = cap(0.19, 0.3, shirt); chest.position.y = 0.3; chest.scale.set(1.15, 1, 0.75); torso.add(chest);
    const vestM = cap(0.2, 0.2, vest); vestM.position.y = 0.33; vestM.scale.set(1.16, 1, 0.8); torso.add(vestM);
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.18), bag); pack.position.set(0, 0.34, -0.2); pack.castShadow = true; torso.add(pack);
    const neck = new THREE.Group(); neck.position.y = 0.6; torso.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), skin); head.position.y = 0.13; head.scale.set(0.95, 1.08, 1); head.castShadow = true; neck.add(head);
    const hr = new THREE.Mesh(new THREE.SphereGeometry(0.137, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hair); hr.position.y = 0.145; hr.rotation.x = -0.25; neck.add(hr);
    const eyeM = M(0x111111); for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), eyeM); e.position.set(s * 0.045, 0.15, 0.115); neck.add(e); }
    const limb = (parent, x, y, r, l, m) => { const g = new THREE.Group(); g.position.set(x, y, 0); parent.add(g); const c = cap(r, l, m); c.position.y = -(l / 2 + r * 0.6); g.add(c); return g; };
    const P = { root, hips, torso, neck };
    for (const s of [-1, 1]) {
      const sh = limb(torso, s * 0.25, 0.5, 0.06, 0.2, shirt), el = limb(sh, 0, -0.29, 0.05, 0.18, skin);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), skin); hand.position.y = -0.3; el.add(hand);
      const th = limb(hips, s * 0.1, -0.04, 0.085, 0.3, pants), kn = limb(th, 0, -0.44, 0.07, 0.3, pants);
      const ft = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.26), shoe); ft.position.set(0, -0.45, 0.05); ft.castShadow = true; kn.add(ft);
      P[s < 0 ? 'shL' : 'shR'] = sh; P[s < 0 ? 'elL' : 'elR'] = el; P[s < 0 ? 'thL' : 'thR'] = th; P[s < 0 ? 'knL' : 'knR'] = kn;
    }
    return P;
  }
  function poseHuman(P, st, ph, sp, t) {
    const sin = Math.sin, set = (o, x, y, z) => { o.rotation.x = lerp(o.rotation.x, x, 0.25); o.rotation.y = lerp(o.rotation.y, y || 0, 0.25); o.rotation.z = lerp(o.rotation.z, z || 0, 0.25); };
    let hipsY = 0.95, tl = 0;
    if (st === 'walk' || st === 'idle' || st === 'crouch') {
      const a = clamp(sp / 7, 0, 1), A = 0.25 + a * 0.6;
      const cr = st === 'crouch';
      if (sp > 0.3) {
        set(P.thL, -sin(ph) * A - (cr ? 0.7 : 0), 0, 0); set(P.thR, sin(ph) * A - (cr ? 0.7 : 0), 0, 0);
        set(P.knL, Math.max(0, sin(ph + 1.6)) * A * 1.6 + (cr ? 1.1 : 0.05)); set(P.knR, Math.max(0, -sin(ph + 1.6)) * A * 1.6 + (cr ? 1.1 : 0.05));
        set(P.shL, sin(ph) * A * 0.9, 0, -0.08); set(P.shR, -sin(ph) * A * 0.9, 0, 0.08);
        set(P.elL, -0.3 - a * 0.9); set(P.elR, -0.3 - a * 0.9);
        hipsY = 0.95 - Math.abs(sin(ph)) * 0.05 * a; tl = 0.05 + a * 0.18;
      } else {
        const b = sin(t * 2) * 0.02;
        set(P.thL, cr ? -0.9 : 0, 0, 0); set(P.thR, cr ? -0.9 : 0, 0, 0); set(P.knL, cr ? 1.5 : 0.04); set(P.knR, cr ? 1.5 : 0.04);
        set(P.shL, b, 0, -0.1); set(P.shR, -b, 0, 0.1); set(P.elL, -0.15); set(P.elR, -0.15);
      }
      if (cr) { hipsY -= 0.38; tl += 0.25; }
    } else if (st === 'air') {
      set(P.thL, -0.5); set(P.thR, 0.2); set(P.knL, 0.9); set(P.knR, 0.4); set(P.shL, -0.4, 0, -0.5); set(P.shR, -0.4, 0, 0.5); set(P.elL, -0.6); set(P.elR, -0.6);
    } else if (st === 'fall') {
      const w = sin(t * 7) * 0.08;
      set(P.thL, -0.2, 0, -0.35); set(P.thR, -0.2, 0, 0.35); set(P.knL, 0.6 + w); set(P.knR, 0.6 - w);
      set(P.shL, -0.6, 0, -1.3 + w); set(P.shR, -0.6, 0, 1.3 - w); set(P.elL, -0.4); set(P.elR, -0.4);
      tl = 1.25;
    } else if (st === 'chute') {
      set(P.thL, -0.15); set(P.thR, 0.1); set(P.knL, 0.3); set(P.knR, 0.2); set(P.shL, -2.7, 0, -0.35); set(P.shR, -2.7, 0, 0.35); set(P.elL, -0.3); set(P.elR, -0.3);
    } else if (st === 'swim') {
      set(P.thL, sin(ph) * 0.4); set(P.thR, -sin(ph) * 0.4); set(P.knL, 0.3); set(P.knR, 0.3);
      set(P.shL, -2.4 + sin(ph) * 1.2, 0, -0.4); set(P.shR, -2.4 - sin(ph) * 1.2, 0, 0.4); set(P.elL, -0.2); set(P.elR, -0.2);
      tl = 1.2; hipsY = 0.5;
    } else if (st === 'plane') { set(P.thL, -1.5); set(P.thR, -1.5); set(P.knL, 1.5); set(P.knR, 1.5); hipsY = 0.55; }
    P.hips.position.y = lerp(P.hips.position.y, hipsY, 0.25);
    P.hips.rotation.x = lerp(P.hips.rotation.x, tl, 0.2);
  }

  // ---------------- jogador e física ----------------
  const ME = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: false, mode: 'plane', yaw: 0, crouch: false, ph: 0, t0: 0 };
  const CAM = { yaw: 0, pitch: 0.25, dist: 4.6 };
  const RAD = 0.36, STEPH = 0.55;
  let human, chute, plane, PL = null;
  function headH() { return ME.crouch ? 1.15 : 1.78; }
  function groundAt(x, z, feet) {
    let g = W.sampleH(x, z);
    const bh = W.bridgeH(x, z, feet); if (bh > g) g = bh;
    for (const it of W.near(x, z)) {
      if (it.b) { const b = it.b; if (x > b[0] - 0.12 && x < b[3] + 0.12 && z > b[2] - 0.12 && z < b[5] + 0.12 && b[4] <= feet + STEPH && b[4] > g) g = b[4]; }
      else if (it.c) { const c = it.c; if (c[4] <= feet + STEPH && c[4] > g && Math.hypot(x - c[0], z - c[1]) < c[2] * 0.8) g = c[4]; }
      else { const p = it.p; if (x > p[0] && x < p[3] && z > p[2] && z < p[5]) { const t = p[6] === 'x' ? Math.abs(z - (p[2] + p[5]) / 2) / ((p[5] - p[2]) / 2) : Math.abs(x - (p[0] + p[3]) / 2) / ((p[3] - p[0]) / 2); const h = p[4] - (p[4] - p[1]) * t; if (h <= feet + STEPH && h > g) g = h; } }
    }
    return g;
  }
  function pushOut() {
    const feet = ME.y, head = ME.y + headH();
    for (let pass = 0; pass < 2; pass++) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      for (const it of W.near(ME.x + dx * 0.8, ME.z + dz * 0.8)) {
        if (it.b) {
          const b = it.b; if (b[4] <= feet + STEPH || b[1] >= head) continue;
          const cx = clamp(ME.x, b[0], b[3]), cz = clamp(ME.z, b[2], b[5]);
          let ox = ME.x - cx, oz = ME.z - cz, d = Math.hypot(ox, oz);
          if (d >= RAD) continue;
          if (d < 1e-5) { const px = Math.min(ME.x - b[0], b[3] - ME.x), pz = Math.min(ME.z - b[2], b[5] - ME.z); if (px < pz) { ME.x = ME.x - b[0] < b[3] - ME.x ? b[0] - RAD : b[3] + RAD; ME.vx = 0; } else { ME.z = ME.z - b[2] < b[5] - ME.z ? b[2] - RAD : b[5] + RAD; ME.vz = 0; } continue; }
          ox /= d; oz /= d; ME.x = cx + ox * RAD; ME.z = cz + oz * RAD;
          const vn = ME.vx * ox + ME.vz * oz; if (vn < 0) { ME.vx -= vn * ox; ME.vz -= vn * oz; }
        } else if (it.c) {
          const c = it.c; if (c[4] <= feet + STEPH || c[3] >= head) continue;
          let ox = ME.x - c[0], oz = ME.z - c[1], d = Math.hypot(ox, oz), r = c[2] + RAD;
          if (d >= r || d < 1e-5) continue;
          ox /= d; oz /= d; ME.x = c[0] + ox * r; ME.z = c[1] + oz * r;
          const vn = ME.vx * ox + ME.vz * oz; if (vn < 0) { ME.vx -= vn * ox; ME.vz -= vn * oz; }
        }
      }
    }
  }
  function ceilingAt(x, z, feet) {
    let c = 1e9;
    for (const it of W.near(x, z)) if (it.b) { const b = it.b; if (x > b[0] && x < b[3] && z > b[2] && z < b[5] && b[1] > feet + 0.3 && b[1] < c) c = b[1]; }
    return c;
  }
  const IN = { f: 0, s: 0, run: false, jump: false, jumpHit: false, crouchHit: false };
  function wishDir() {
    let f = IN.f, s = IN.s; const l = Math.hypot(f, s); if (l > 1) { f /= l; s /= l; }
    const sy = Math.sin(CAM.yaw), cy = Math.cos(CAM.yaw);
    return [-sy * f + cy * s, -cy * f - sy * s, Math.min(1, l)];
  }
  function startPlane() {
    const a = Math.random() * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a), off = (Math.random() - 0.5) * 700;
    PL = { x: -dx * 1500 - dz * off, z: -dz * 1500 + dx * off, y: 560, dx, dz, sp: 75, t: 0 };
    ME.mode = 'plane'; ME.t0 = performance.now();
    plane.visible = true; chute.visible = false;
    CAM.yaw = Math.atan2(-dx, -dz); CAM.pitch = 0.32; CAM.dist = 55;
    showTip('Você está no avião. Aperte <b>ESPAÇO</b> (ou PULAR) para saltar onde quiser.');
  }
  function jumpOut() {
    ME.x = PL.x; ME.z = PL.z; ME.y = PL.y - 5; ME.vx = PL.dx * 20; ME.vz = PL.dz * 20; ME.vy = 0;
    ME.mode = 'fall'; ME.t0 = performance.now(); CAM.dist = 9;
    showTip('Queda livre: <b>W</b> mergulha mais rápido. <b>ESPAÇO</b> abre o paraquedas (abre sozinho perto do chão).');
    SND.whoosh();
  }
  function openChute() { ME.mode = 'chute'; chute.visible = true; chute.scale.setScalar(0.1); CAM.dist = 10; SND.chute(); showTip('Paraquedas aberto: guie com <b>W A S D</b>.'); }
  function land() { ME.mode = 'walk'; chute.visible = false; CAM.dist = 4.6; showTip(MOBILE ? 'Ande com o controle da esquerda e olhe arrastando a direita.' : '<b>WASD</b> anda, <b>SHIFT</b> corre, <b>ESPAÇO</b> pula, <b>C</b> agacha, <b>M</b> abre o mapa, <b>F</b> voo livre.'); }
  function teleport(x, z) { ME.x = x; ME.z = z; ME.y = W.sampleH(x, z) + 260; ME.vx = ME.vz = ME.vy = 0; ME.mode = 'fall'; plane.visible = false; chute.visible = false; CAM.dist = 9; ME.t0 = performance.now(); }

  function stepPhysics(dt) {
    const [wx, wz, wl] = wishDir();
    if (ME.mode === 'plane') {
      PL.x += PL.dx * PL.sp * dt; PL.z += PL.dz * PL.sp * dt; PL.t += dt;
      ME.x = PL.x; ME.z = PL.z; ME.y = PL.y;
      if (IN.jumpHit && performance.now() - ME.t0 > 600) jumpOut();
      else if (Math.hypot(PL.x, PL.z) > 1500 && PL.t > 10) jumpOut();
      return;
    }
    if (ME.mode === 'fly') {
      const sp = IN.run ? 160 : 40, cp = Math.cos(CAM.pitch);
      const fx = -Math.sin(CAM.yaw) * cp, fz = -Math.cos(CAM.yaw) * cp, fy = -Math.sin(CAM.pitch);
      ME.x += (fx * IN.f + Math.cos(CAM.yaw) * IN.s) * sp * dt; ME.z += (fz * IN.f - Math.sin(CAM.yaw) * IN.s) * sp * dt; ME.y += (fy * IN.f + (IN.jump ? 1 : 0) - (IN.crouchHold ? 1 : 0)) * sp * dt;
      ME.y = Math.max(ME.y, W.sampleH(ME.x, ME.z) + 1.5);
      return;
    }
    const gH = W.sampleH(ME.x, ME.z);
    if (ME.mode === 'fall') {
      const agl = ME.y - gH, dive = IN.f > 0.3;
      ME.vx = lerp(ME.vx, wx * wl * (dive ? 34 : 22), dt * 1.2); ME.vz = lerp(ME.vz, wz * wl * (dive ? 34 : 22), dt * 1.2);
      ME.vy = lerp(ME.vy, dive ? -62 : -42, dt * 1.5);
      if ((IN.jumpHit && performance.now() - ME.t0 > 900) || agl < 95 || ME.y < 95) openChute();
    } else if (ME.mode === 'chute') {
      ME.vx = lerp(ME.vx, wx * wl * 14 + (wl < 0.1 ? -Math.sin(ME.yaw) * 0 : 0), dt * 1.4); ME.vz = lerp(ME.vz, wz * wl * 14, dt * 1.4);
      ME.vy = lerp(ME.vy, IN.f > 0.3 ? -11 : -7.5, dt * 2);
      if (ME.y < 0.2 && gH < -1.25) { land(); ME.vy = -2; }
      chute.scale.setScalar(Math.min(1, chute.scale.x + dt * 2.5));
    } else {
      // andar / nadar
      const swim = gH < -1.25 && ME.y < -0.9;
      ME.swim = swim;
      let sp = ME.crouch ? 2.3 : IN.run ? 7.6 : 4.6;
      if (swim) sp = IN.run ? 4 : 3;
      if (ME.g && !swim) { const sl = W.slopeAt(ME.x, ME.z); if (sl > 0.9) sp *= 0.55; }
      const acc = ME.g || swim ? 12 : 2.5;
      ME.vx = lerp(ME.vx, wx * wl * sp, Math.min(1, acc * dt)); ME.vz = lerp(ME.vz, wz * wl * sp, Math.min(1, acc * dt));
      if (swim) {
        ME.vy = lerp(ME.vy, (-1.3 - ME.y) * 3 + (IN.jump ? 1.5 : 0), Math.min(1, 4 * dt)); ME.crouch = false;
      } else {
        ME.vy -= 22 * dt;
        if (IN.jumpHit && ME.g && !ME.crouch) { ME.vy = 7.2; ME.g = false; SND.step(1); }
      }
      if (IN.crouchHit && !swim) { if (ME.crouch) { if (ceilingAt(ME.x, ME.z, ME.y) > ME.y + 1.85) ME.crouch = false; } else ME.crouch = true; }
    }
    if (ME.mode === 'fall' && ME.y < 0.2 && gH < -1.25) { land(); ME.vy = -4; }
    // integra
    ME.x += ME.vx * dt; ME.z += ME.vz * dt;
    ME.x = clamp(ME.x, -1020, 1020); ME.z = clamp(ME.z, -1020, 1020);
    pushOut();
    const prevY = ME.y;
    ME.y += ME.vy * dt;
    if (ME.vy > 0) { const c = ceilingAt(ME.x, ME.z, prevY); if (ME.y + headH() > c) { ME.y = c - headH(); ME.vy = 0; } }
    const g = groundAt(ME.x, ME.z, Math.max(prevY, ME.y));
    const wasG = ME.g;
    if (ME.y <= g + (wasG && ME.vy <= 0 && ME.mode === 'walk' && !ME.swim ? 0.35 : 0)) {
      if (ME.mode === 'fall' || ME.mode === 'chute') land();
      ME.y = g; if (ME.vy < 0) ME.vy = 0; ME.g = true;
    } else ME.g = false;
    if (ME.swim) ME.g = false;
  }

  // câmera com desvio de paredes
  const camPos = new THREE.Vector3(), camTgt = new THREE.Vector3();
  function blocked(x, y, z) {
    if (y < W.sampleH(x, z) + 0.25) return true;
    for (const it of W.near(x, z)) if (it.b) { const b = it.b; if (x > b[0] - 0.15 && x < b[3] + 0.15 && z > b[2] - 0.15 && z < b[5] + 0.15 && y > b[1] - 0.15 && y < b[4] + 0.15) return true; }
    return false;
  }
  function updateCamera(dt) {
    if (ME.mode === 'fly') {
      camera.position.set(ME.x, ME.y, ME.z);
      camera.rotation.set(-CAM.pitch, CAM.yaw, 0, 'YXZ');
      return;
    }
    let tx = ME.x, ty = ME.y + (ME.crouch ? 1.2 : 1.62), tz = ME.z;
    if (ME.mode === 'plane') { tx = PL.x; ty = PL.y; tz = PL.z; }
    if (ME.swim) ty = ME.y + 1.2;
    camTgt.set(tx, ty, tz);
    const cp = Math.cos(CAM.pitch), sp = Math.sin(CAM.pitch);
    const dx = -Math.sin(CAM.yaw) * cp, dy = -sp, dz = -Math.cos(CAM.yaw) * cp;
    const rx = Math.cos(CAM.yaw), rz = -Math.sin(CAM.yaw);
    const sh = ME.mode === 'walk' ? 0.55 : 0;
    const ox = tx + rx * sh, oz = tz + rz * sh;
    let d = CAM.dist;
    if (ME.mode === 'walk') for (let s = 0.4; s <= CAM.dist; s += 0.2) if (blocked(ox - dx * s, ty - dy * s, oz - dz * s)) { d = Math.max(0.6, s - 0.3); break; }
    ME.camD = lerp(ME.camD || d, d, d < (ME.camD || d) ? 1 : Math.min(1, dt * 4));
    camera.position.set(ox - dx * ME.camD, ty - dy * ME.camD, oz - dz * ME.camD);
    const gh = W.sampleH(camera.position.x, camera.position.z) + 0.3; if (camera.position.y < gh) camera.position.y = gh;
    camera.lookAt(ox + dx * 10, ty + dy * 10, oz + dz * 10);
  }

  // ---------------- entrada ----------------
  const keys = {};
  function bindInput() {
    const cv = renderer.domElement;
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      keys[e.code] = true;
      if (e.code === 'Space') { IN.jumpHit = true; e.preventDefault(); }
      if (e.code === 'KeyC' || e.code === 'ControlLeft') IN.crouchHit = true;
      if (e.code === 'KeyM' || e.code === 'Tab') { toggleMap(); e.preventDefault(); }
      if (e.code === 'KeyF') toggleFly();
      if (e.code === 'KeyR' && ME.mode === 'walk') startPlane();
      if (e.code === 'KeyH') $('help').classList.toggle('hide');
      if (e.code === 'Escape' && bigOpen) toggleMap();
    });
    addEventListener('keyup', (e) => { keys[e.code] = false; });
    cv.addEventListener('click', () => { if (!MOBILE && !bigOpen && started) cv.requestPointerLock(); });
    addEventListener('mousemove', (e) => { if (document.pointerLockElement === cv) look(e.movementX, e.movementY, 0.0024); });
    addEventListener('wheel', (e) => { if (ME.mode === 'walk') CAM.dist = clamp(CAM.dist + e.deltaY * 0.004, 1.8, 14); else if (ME.mode === 'plane') CAM.dist = clamp(CAM.dist + e.deltaY * 0.03, 25, 120); else CAM.dist = clamp(CAM.dist + e.deltaY * 0.01, 5, 30); }, { passive: true });
    if (MOBILE) touchControls();
  }
  function look(dx, dy, s) { CAM.yaw -= dx * s; CAM.pitch = clamp(CAM.pitch + dy * s, -1.2, 1.35); }
  const TOUCH = { mx: 0, my: 0, mid: null, lid: null, lx: 0, ly: 0, run: false };
  function touchControls() {
    document.body.classList.add('touch');
    const joy = $('joy'), knob = $('knob');
    const R0 = 55;
    addEventListener('touchstart', (e) => {
      for (const t of e.changedTouches) {
        if (t.target.closest('.tb') || t.target.closest('#bigmap') || t.target.closest('.panel')) continue;
        if (t.clientX < innerWidth * 0.42 && TOUCH.mid == null) { TOUCH.mid = t.identifier; TOUCH.cx = t.clientX; TOUCH.cy = t.clientY; joy.style.left = t.clientX - 65 + 'px'; joy.style.top = t.clientY - 65 + 'px'; joy.classList.add('on'); }
        else if (TOUCH.lid == null) { TOUCH.lid = t.identifier; TOUCH.lx = t.clientX; TOUCH.ly = t.clientY; }
      }
    }, { passive: true });
    addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === TOUCH.mid) { let dx = t.clientX - TOUCH.cx, dy = t.clientY - TOUCH.cy; const l = Math.hypot(dx, dy); if (l > R0) { dx *= R0 / l; dy *= R0 / l; } knob.style.transform = `translate(${dx}px,${dy}px)`; TOUCH.mx = dx / R0; TOUCH.my = -dy / R0; }
        if (t.identifier === TOUCH.lid) { look(t.clientX - TOUCH.lx, t.clientY - TOUCH.ly, 0.0055); TOUCH.lx = t.clientX; TOUCH.ly = t.clientY; }
      }
    }, { passive: true });
    const end = (e) => { for (const t of e.changedTouches) { if (t.identifier === TOUCH.mid) { TOUCH.mid = null; TOUCH.mx = TOUCH.my = 0; knob.style.transform = ''; joy.classList.remove('on'); } if (t.identifier === TOUCH.lid) TOUCH.lid = null; } };
    addEventListener('touchend', end); addEventListener('touchcancel', end);
    const btn = (id, f) => $(id).addEventListener('touchstart', (e) => { e.preventDefault(); f(); }, { passive: false });
    btn('bJump', () => { IN.jumpHit = true; TOUCH.jumpHold = performance.now(); });
    $('bJump').addEventListener('touchend', () => { TOUCH.jumpHold = 0; });
    btn('bCrouch', () => { IN.crouchHit = true; });
    btn('bRun', () => { TOUCH.run = !TOUCH.run; $('bRun').classList.toggle('act', TOUCH.run); });
  }
  function readInput() {
    let f = 0, s = 0;
    if (keys.KeyW || keys.ArrowUp) f += 1; if (keys.KeyS || keys.ArrowDown) f -= 1;
    if (keys.KeyD || keys.ArrowRight) s += 1; if (keys.KeyA || keys.ArrowLeft) s -= 1;
    IN.run = !!(keys.ShiftLeft || keys.ShiftRight) || TOUCH.run;
    IN.jump = !!keys.Space || !!TOUCH.jumpHold;
    IN.crouchHold = !!(keys.KeyC || keys.ControlLeft);
    if (TOUCH.mid != null) { f = TOUCH.my; s = TOUCH.mx; if (Math.hypot(f, s) > 0.95 && TOUCH.run) IN.run = true; }
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p) continue;
      const dz = (v) => (Math.abs(v) < 0.15 ? 0 : v);
      if (dz(p.axes[0]) || dz(p.axes[1])) { s = dz(p.axes[0]); f = -dz(p.axes[1]); }
      look(dz(p.axes[2]) * 14, dz(p.axes[3]) * 10, 0.0024 * 60 * 0.016 * 6);
      const b = (i) => p.buttons[i] && p.buttons[i].pressed;
      const pr = ME.padPrev || [];
      if (b(0) && !pr[0]) IN.jumpHit = true; if (b(0)) IN.jump = true;
      if (b(1) && !pr[1]) IN.crouchHit = true;
      if (b(10) || b(4)) IN.run = true;
      if (b(9) && !pr[9]) toggleMap();
      if (b(3) && !pr[3]) toggleFly();
      ME.padPrev = p.buttons.map((x) => x.pressed);
      break;
    }
    IN.f = f; IN.s = s;
  }
  function toggleFly() {
    if (!started || ME.mode === 'plane') return;
    if (ME.mode === 'fly') { ME.mode = 'fall'; ME.vx = ME.vz = ME.vy = 0; ME.t0 = performance.now(); human.root.visible = true; if (ME.y - W.sampleH(ME.x, ME.z) < 120) { ME.mode = 'walk'; } showTip('Voo livre desligado.'); }
    else { ME.mode = 'fly'; ME.y += 1.6; CAM.pitch = 0.2; human.root.visible = false; chute.visible = false; showTip('Voo livre: olhe e aperte <b>W</b> para voar. <b>SHIFT</b> vai rápido. <b>F</b> volta para o boneco.'); }
  }

  // ---------------- som ----------------
  const SND = (() => {
    let ac, wind, windG, sea, seaG;
    const noiseBuf = () => { const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.5; } return b; };
    function init() {
      if (ac) return; ac = new (window.AudioContext || window.webkitAudioContext)();
      const nb = noiseBuf();
      wind = ac.createBufferSource(); wind.buffer = nb; wind.loop = true; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 0.6; windG = ac.createGain(); windG.gain.value = 0; wind.connect(f).connect(windG).connect(ac.destination); wind.start();
      sea = ac.createBufferSource(); sea.buffer = nb; sea.loop = true; sea.playbackRate.value = 0.7; const f2 = ac.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 700; seaG = ac.createGain(); seaG.gain.value = 0; sea.connect(f2).connect(seaG).connect(ac.destination); sea.start();
    }
    function burst(freq, dur, vol, type) {
      if (!ac) return; const s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate); const d = s.buffer.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      const f = ac.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.value = freq; const g = ac.createGain(); g.gain.value = vol; s.connect(f).connect(g).connect(ac.destination); s.start();
    }
    return {
      init, update(spd, alt, coast) { if (!ac) return; windG.gain.setTargetAtTime(clamp(spd / 70, 0, 0.6) + clamp(alt / 500, 0, 0.12), ac.currentTime, 0.3); seaG.gain.setTargetAtTime(coast * 0.22, ac.currentTime, 0.5); },
      step(j) { burst(j ? 600 : 380 + Math.random() * 200, 0.07, j ? 0.25 : 0.12); },
      whoosh() { burst(900, 0.8, 0.4, 'bandpass'); }, chute() { burst(300, 0.35, 0.5); }
    };
  })();

  // ---------------- mapa e HUD ----------------
  let mapImg, bigOpen = false, started = false;
  function buildMapImage() {
    const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
    const im = g.createImageData(S, S), d = im.data;
    for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
      const x = -1024 + px * 2, z = -1024 + py * 2, h = W.sampleH(x, z), o = (py * S + px) * 4;
      if (h < 0) { const t = clamp(-h / 20, 0, 1); d[o] = lerp(70, 20, t); d[o + 1] = lerp(170, 70, t); d[o + 2] = lerp(185, 120, t); }
      else {
        const i = clamp(Math.round((x + 1024) / 4), 0, W.N - 1), j = clamp(Math.round((z + 1024) / 4), 0, W.N - 1), k = (j * W.N + i) * 3;
        const sh = clamp(1 + (W.sampleH(x - 2, z - 2) - W.sampleH(x + 2, z + 2)) * 0.12, 0.6, 1.35);
        d[o] = W.COLS[k] * 255 * sh; d[o + 1] = W.COLS[k + 1] * 255 * sh; d[o + 2] = W.COLS[k + 2] * 255 * sh;
      }
      d[o + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    const P = (x) => (x + 1024) / 2;
    for (const t of W.trees) { if (t[3] === 3) continue; g.fillStyle = 'rgba(30,60,25,.45)'; g.fillRect(P(t[0]) - 1, P(t[2]) - 1, 2.2, 2.2); }
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const rd of W.roads) {
      if (rd.s.length < 2) continue;
      g.strokeStyle = rd.type === 'dirt' ? '#a8916a' : rd.type === 'runway' ? '#555' : '#e9e4d6'; g.lineWidth = rd.type === 'runway' ? 15 : rd.type === 'dirt' ? 2.2 : 3.6;
      g.beginPath(); rd.s.forEach((p, k) => (k ? g.lineTo(P(p.x), P(p.z)) : g.moveTo(P(p.x), P(p.z)))); g.stroke();
    }
    for (const b of W.boxes) { if (b[4] - b[1] < 2 || (b[3] - b[0]) * (b[5] - b[2]) < 1) continue; g.fillStyle = 'rgba(70,64,58,.55)'; g.fillRect(P(b[0]), P(b[2]), Math.max(0.6, (b[3] - b[0]) / 2), Math.max(0.6, (b[5] - b[2]) / 2)); }
    for (const p of W.prisms) { g.fillStyle = 'rgba(120,60,45,.8)'; g.fillRect(P(p[0]), P(p[2]), (p[3] - p[0]) / 2, (p[5] - p[2]) / 2); }
    mapImg = c;
  }
  const mini = () => $('mini'), big = () => $('bigmap');
  function drawMini() {
    const cv = mini(), g = cv.getContext('2d'), S = cv.width, zoom = ME.mode === 'walk' ? 1.6 : 0.55;
    g.save(); g.clearRect(0, 0, S, S);
    g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, 7); g.clip();
    g.fillStyle = '#1b4e6b'; g.fillRect(0, 0, S, S);
    g.translate(S / 2, S / 2); g.rotate(CAM.yaw); g.scale(zoom, zoom);
    g.drawImage(mapImg, -(ME.x + 1024) / 2, -(ME.z + 1024) / 2);
    if (PL && ME.mode === 'plane') { g.strokeStyle = 'rgba(255,255,255,.8)'; g.setLineDash([6, 6]); g.lineWidth = 2 / zoom; g.beginPath(); g.moveTo((PL.x - ME.x - PL.dx * 3000) / 2, (PL.z - ME.z - PL.dz * 3000) / 2); g.lineTo((PL.x - ME.x + PL.dx * 3000) / 2, (PL.z - ME.z + PL.dz * 3000) / 2); g.stroke(); g.setLineDash([]); }
    g.restore();
    // seta do jogador
    g.save(); g.translate(S / 2, S / 2); g.rotate(CAM.yaw - (ME.mode === 'walk' ? ME.yaw + Math.PI : CAM.yaw));
    g.fillStyle = '#ffb02e'; g.strokeStyle = '#000'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 7); g.lineTo(0, 3); g.lineTo(-6, 7); g.closePath(); g.fill(); g.stroke(); g.restore();
    // N
    g.save(); g.translate(S / 2, S / 2); g.rotate(CAM.yaw); g.translate(0, -S / 2 + 12); g.rotate(-CAM.yaw); g.fillStyle = '#fff'; g.font = 'bold 12px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', 0, 0); g.restore();
    g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 2; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, 7); g.stroke();
  }
  function drawBig() {
    const cv = big(), g = cv.getContext('2d'), dpr = Math.min(devicePixelRatio, 2);
    const S = Math.min(innerWidth, innerHeight) * 0.92; cv.style.width = S + 'px'; cv.style.height = S + 'px';
    if (cv.width !== Math.round(S * dpr)) { cv.width = cv.height = Math.round(S * dpr); }
    const k = cv.width / 1024;
    g.fillStyle = '#1b4e6b'; g.fillRect(0, 0, cv.width, cv.height);
    g.drawImage(mapImg, 0, 0, cv.width, cv.height);
    // grade
    g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 1;
    for (let q = 1; q < 8; q++) { g.beginPath(); g.moveTo(q * cv.width / 8, 0); g.lineTo(q * cv.width / 8, cv.height); g.stroke(); g.beginPath(); g.moveTo(0, q * cv.height / 8); g.lineTo(cv.width, q * cv.height / 8); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,.55)'; g.font = `${11 * dpr}px system-ui`;
    for (let q = 0; q < 8; q++) { g.fillText('ABCDEFGH'[q], q * cv.width / 8 + 5 * dpr, 13 * dpr); g.fillText(String(q + 1), 4 * dpr, q * cv.height / 8 + 26 * dpr); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const p of W.places) {
      const x = (p.x + 1024) / 2 * k, y = (p.z + 1024) / 2 * k;
      g.font = `700 ${13 * dpr}px system-ui`;
      const w = g.measureText(p.name.toUpperCase()).width + 12 * dpr;
      g.fillStyle = 'rgba(10,14,20,.72)'; g.fillRect(x - w / 2, y - 11 * dpr, w, 22 * dpr);
      g.fillStyle = '#fff'; g.fillText(p.name.toUpperCase(), x, y + 1);
    }
    if (PL && ME.mode === 'plane') { g.strokeStyle = 'rgba(255,255,255,.9)'; g.setLineDash([8 * dpr, 8 * dpr]); g.lineWidth = 2.5 * dpr; g.beginPath(); g.moveTo((PL.x - PL.dx * 3000 + 1024) / 2 * k, (PL.z - PL.dz * 3000 + 1024) / 2 * k); g.lineTo((PL.x + PL.dx * 3000 + 1024) / 2 * k, (PL.z + PL.dz * 3000 + 1024) / 2 * k); g.stroke(); g.setLineDash([]); }
    const x = (ME.x + 1024) / 2 * k, y = (ME.z + 1024) / 2 * k;
    g.save(); g.translate(x, y); g.rotate(-(ME.mode === 'walk' ? ME.yaw + Math.PI : CAM.yaw)); g.scale(dpr * 1.4, dpr * 1.4);
    g.fillStyle = '#ffb02e'; g.strokeStyle = '#000'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 7); g.lineTo(0, 3); g.lineTo(-6, 7); g.closePath(); g.fill(); g.stroke(); g.restore();
  }
  function toggleMap() { bigOpen = !bigOpen; $('mapWrap').classList.toggle('hide', !bigOpen); if (bigOpen) { document.exitPointerLock && document.exitPointerLock(); drawBig(); } }
  let lastPlace = null, bannerT = 0;
  function placeNow() {
    let best = null, bd = 1e9;
    for (const p of W.places) { const d = W.placeDist(p, ME.x, ME.z); if (d < 20 && d < bd) { bd = d; best = p; } }
    return best;
  }
  function showTip(h) { $('tip').innerHTML = h; $('tip').classList.add('on'); clearTimeout(showTip.t); showTip.t = setTimeout(() => $('tip').classList.remove('on'), 7000); }
  function hud(dt) {
    const deg = ((-CAM.yaw * 180 / Math.PI) % 360 + 360) % 360;
    const strip = $('compStrip'); strip.style.transform = `translateX(${-deg * 3}px)`;
    $('compDeg').textContent = Math.round(deg) + '°';
    const pl = ME.mode === 'walk' ? placeNow() : null;
    if (pl !== lastPlace) { lastPlace = pl; if (pl) { $('banner').textContent = pl.name.toUpperCase(); $('banner').classList.add('on'); bannerT = 3.2; } }
    if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('banner').classList.remove('on'); }
    const agl = ME.y - W.sampleH(ME.x, ME.z);
    let st = '';
    if (ME.mode === 'plane') st = 'NO AVIÃO · altura ' + Math.round(PL.y) + ' m';
    else if (ME.mode === 'fall') st = 'QUEDA LIVRE · ' + Math.round(agl) + ' m do chão · ' + Math.round(-ME.vy * 3.6) + ' km/h';
    else if (ME.mode === 'chute') st = 'PARAQUEDAS · ' + Math.round(agl) + ' m do chão';
    else if (ME.mode === 'fly') st = 'VOO LIVRE · ' + Math.round(agl) + ' m do chão';
    else if (ME.swim) st = 'NADANDO';
    $('status').textContent = st; $('status').classList.toggle('on', !!st);
    const sq = 'ABCDEFGH'[clamp(Math.floor((ME.x + 1024) / 256), 0, 7)] + (clamp(Math.floor((ME.z + 1024) / 256), 0, 7) + 1);
    $('pos').textContent = `${sq} · x ${Math.round(ME.x)} · z ${Math.round(ME.z)} · alt ${Math.round(ME.y)} m`;
    $('bJump').textContent = ME.mode === 'plane' ? 'SALTAR' : ME.mode === 'fall' ? 'ABRIR' : 'PULAR';
    drawMini();
    if (bigOpen) drawBig();
  }

  // ---------------- laço ----------------
  let water, fpsT = 0, fpsN = 0, stepAcc = 0;
  function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, clock.getDelta());
    U.time.value += dt;
    readInput();
    if (started) {
      let n = Math.ceil(dt / 0.017), h = dt / n;
      for (let k = 0; k < n; k++) { stepPhysics(h); IN.jumpHit = false; IN.crouchHit = false; }
    }
    // boneco
    const hs = Math.hypot(ME.vx, ME.vz);
    if (ME.mode === 'walk' && hs > 0.4) { const ty = Math.atan2(ME.vx, ME.vz); let d = ty - ME.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); ME.yaw += d * Math.min(1, dt * 12); }
    else if (ME.mode === 'fall' || ME.mode === 'chute') { const ty = hs > 1 ? Math.atan2(ME.vx, ME.vz) : CAM.yaw + Math.PI; let d = ty - ME.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); ME.yaw += d * Math.min(1, dt * 3); }
    ME.ph += dt * (hs * 1.45 + (ME.swim ? 3 : 0));
    if (ME.mode === 'walk' && ME.g && hs > 1) { stepAcc += dt * hs; if (stepAcc > (IN.run ? 2.2 : 1.6)) { stepAcc = 0; SND.step(); } }
    const st = ME.mode === 'plane' ? 'plane' : ME.mode === 'fall' ? 'fall' : ME.mode === 'chute' ? 'chute' : ME.swim ? 'swim' : !ME.g && ME.vy > -12 ? 'air' : ME.crouch ? 'crouch' : 'walk';
    poseHuman(human, st, ME.ph, hs, U.time.value);
    human.root.position.set(ME.x, ME.swim ? ME.y + 0.1 : ME.y, ME.z);
    human.root.rotation.y = ME.yaw;
    human.root.visible = ME.mode !== 'plane' && ME.mode !== 'fly';
    if (chute.visible) { chute.position.set(ME.x, ME.y + 2.2, ME.z); chute.rotation.y = ME.yaw; chute.rotation.z = Math.sin(U.time.value * 1.3) * 0.05 - IN.s * 0.15; chute.rotation.x = IN.f * 0.12; }
    if (PL && plane.visible) { plane.position.set(PL.x, PL.y - 4, PL.z); plane.rotation.y = Math.atan2(PL.dx, PL.dz); plane.rotation.z = Math.sin(U.time.value * 0.7) * 0.03; if (ME.mode !== 'plane') { PL.x += PL.dx * PL.sp * dt; PL.z += PL.dz * PL.sp * dt; if (Math.hypot(PL.x, PL.z) > 2400) plane.visible = false; } plane.userData.prop.forEach((p) => (p.rotation.z += dt * 40)); }
    updateCamera(dt);
    // sombra acompanha
    const fx0 = ME.mode === 'plane' ? PL.x : ME.x, fz0 = ME.mode === 'plane' ? PL.z : ME.z, fy0 = W.sampleH(fx0, fz0);
    sun.target.position.set(Math.round(fx0), fy0, Math.round(fz0)); sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, 400);
    // neblina conforme altura
    const alt = Math.max(0, camera.position.y - 40);
    scene.fog.near = 260 + alt * 1.2; scene.fog.far = 2300 + alt * 3; water.uniforms.fogN.value = scene.fog.near; water.uniforms.fogF.value = scene.fog.far;
    // árvores distantes somem
    const td = Q.trees + alt * 2;
    for (const c of treeChunks) c.visible = Math.hypot(c.userData.cx - camera.position.x, c.userData.cz - camera.position.z) < td + 180;
    if (grassMat) grassMat.uniforms.ctr.value.set(ME.mode === 'fly' ? camera.position.x : ME.x, ME.mode === 'fly' ? camera.position.z : ME.z);
    updateFx(U.time.value);
    if (started) {
      let coast = 0; for (const [a, b] of [[25, 0], [-25, 0], [0, 25], [0, -25], [0, 0]]) if (W.sampleH(ME.x + a, ME.z + b) < 0) coast += 0.2;
      SND.update(ME.mode === 'fall' ? -ME.vy : ME.mode === 'chute' ? 18 : ME.mode === 'plane' ? 35 : hs, ME.y - W.sampleH(ME.x, ME.z), coast);
      hud(dt);
    }
    renderer.render(scene, camera);
    fpsN++; fpsT += dt; if (fpsT > 0.5) { $('fps').textContent = Math.round(fpsN / fpsT) + ' fps'; fpsN = 0; fpsT = 0; }
  }

  function buildActors() {
    human = makeHuman({ shirt: 0x3d5a80, pants: 0x3b3f2f });
    scene.add(human.root);
    // paraquedas
    chute = new THREE.Group();
    const cg = new THREE.SphereGeometry(4.2, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.32);
    const cols = []; const pos = cg.attributes.position;
    for (let k = 0; k < pos.count; k++) { const a = Math.atan2(pos.getZ(k), pos.getX(k)); const s = Math.floor(((a + Math.PI) / (Math.PI * 2)) * 8) % 2; const c = new THREE.Color(s ? 0xff7a1a : 0xf4f4f4); cols.push(c.r, c.g, c.b); }
    cg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const can = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 })); can.scale.set(1, 0.55, 0.75); can.position.y = 2.6; can.castShadow = true; chute.add(can);
    const lm = new THREE.LineBasicMaterial({ color: 0x333333 }), lp = [];
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; lp.push(0, -0.4, 0, Math.cos(a) * 3.6, 3.4, Math.sin(a) * 2.7); }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); chute.add(new THREE.LineSegments(lg, lm));
    chute.visible = false; scene.add(chute);
    // avião de transporte
    plane = new THREE.Group();
    const body = new THREE.MeshStandardMaterial({ color: 0x5d6b78, roughness: 0.45, metalness: 0.35, map: TEX.p }), dark = new THREE.MeshStandardMaterial({ color: 0x2a313a, roughness: 0.5, metalness: 0.4 }), glass = new THREE.MeshStandardMaterial({ color: 0x1c2833, roughness: 0.1, metalness: 0.8 });
    const add = (geo, m, x, y, z, rx, ry, rz, sx, sy, sz) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx || 0, ry || 0, rz || 0); if (sx) o.scale.set(sx, sy, sz); o.castShadow = true; plane.add(o); return o; };
    add(new THREE.CylinderGeometry(2.6, 2.6, 26, 20), body, 0, 0, 0, Math.PI / 2);
    add(new THREE.SphereGeometry(2.6, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), body, 0, 0, 13, Math.PI / 2, 0, 0, 1, 1.6, 1);
    add(new THREE.CylinderGeometry(2.6, 0.7, 12, 20), body, 0, 0.9, -19, Math.PI / 2 + 0.12);
    add(new THREE.BoxGeometry(3.4, 0.9, 1.6), glass, 0, 1.4, 15.4, -0.5);
    add(new THREE.BoxGeometry(40, 0.6, 5.5), body, 0, 1.9, 2);
    add(new THREE.BoxGeometry(14, 0.4, 3.2), body, 0, 2.2, -23.5);
    add(new THREE.BoxGeometry(0.5, 7, 4.2), body, 0, 5, -23.2, 0.25);
    add(new THREE.BoxGeometry(5.5, 0.15, 0.6), new THREE.MeshStandardMaterial({ color: 0xffb02e }), 0, 1.5, -23.5, 0, 0, 0);
    plane.userData.prop = [];
    for (const s2 of [-1, 1]) for (const e of [7, 14]) {
      add(new THREE.CylinderGeometry(1, 1.1, 5, 14), dark, s2 * e, 1.2, 5.2, Math.PI / 2);
      const pr = add(new THREE.BoxGeometry(0.35, 6.5, 0.2), dark, s2 * e, 1.2, 7.9); plane.userData.prop.push(pr);
    }
    scene.add(plane);
  }

  async function boot() {
    const tick = () => new Promise((r) => setTimeout(r, 30));
    setLoad('Gerando a ilha...'); await tick();
    W = WORLD.generate(1907);
    setLoad('Montando o terreno...'); await tick();
    initScene(); makeTextures(); dataTextures();
    buildSky(); buildTerrain(); water = buildWater();
    setLoad('Erguendo construções...'); await tick();
    buildRoads(); buildStructures();
    setLoad('Plantando árvores...'); await tick();
    buildTrees(); buildGrass(); buildFx(); buildActors();
    setLoad('Desenhando o mapa...'); await tick();
    buildMapImage();
    bindInput();
    ME.x = 180; ME.z = 40; ME.y = W.sampleH(180, 40); PL = { x: 0, z: 0, y: 560, dx: 1, dz: 0, sp: 75, t: 0 };
    frame();
    $('load').classList.add('hide'); $('start').classList.remove('hide');
    $('qual').value = QUAL;
  }

  window.IZ = {
    start(drop) {
      SND.init(); started = true; $('start').classList.add('hide'); $('hud').classList.remove('hide');
      if (drop) startPlane(); else { plane.visible = false; const p = W.P.cidade; ME.x = 180; ME.z = 13; ME.y = groundAt(180, 13, 50); ME.mode = 'walk'; CAM.yaw = 0; CAM.dist = 4.6; land(); }
      if (!MOBILE) renderer.domElement.requestPointerLock();
      setTimeout(() => $('help').classList.add('hide'), 30000);
    },
    quality(v) { localStorage.setItem('iz_q', v); location.reload(); },
    map: () => toggleMap(), fly: () => toggleFly(), drop: () => { if (ME.mode !== 'plane') startPlane(); },
    bigClick(e) {
      const r = big().getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2048 - 1024, z = (e.clientY - r.top) / r.height * 2048 - 1024;
      if (ME.mode === 'plane') return;
      teleport(x, z); toggleMap();
      showTip('Indo para lá: você cai de paraquedas.');
    },
    _chute() { openChute(); chute.scale.setScalar(1); },
    get W() { return W; }, get ME() { return ME; }, get CAM() { return CAM; }, get R() { return renderer; }
  };
  boot().catch((e) => { setLoad('Erro: ' + e.message); console.error(e); });
})();
