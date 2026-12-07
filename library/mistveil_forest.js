// Mistveil — a living, photoreal misty conifer forest.
//
// Custom deferred-ish pipeline on top of the Wallrus contract:
//   1. Sun/moon shadow map (texel-snapped ortho cascade around the view)
//   2. HDR MSAA forest pass: ~120k procedural firs in 3 LODs (needle cards -> sparse cards -> baked impostors),
//      alpha-to-coverage foliage, crown-volume normals, translucency, wind sway
//   3. Half-res raymarched volumetric mist (3D Perlin-Worley noise, ground-hugging wisps, upper stratus veil,
//      shadowed sun shafts, self-shadowing, Henyey-Greenstein phase) + temporal reprojection
//   4. Full-res resolve: analytic sky (streaked stratus, sun, moon, stars), depth-aware mist upsample,
//      height-exponential aerial perspective
//   5. Physically-based bloom chain, neutral tonemap, grade, chromatic fringe, grain
// A slow day cycle blends 7 hand-graded light moods. 6 camera vistas. Birds, drifting motes, wind gusts.

import * as THREE from 'three';

export const meta = {
  title: 'Mistveil — Living Misty Forest',
  category: 'Nature',
  description: 'Photoreal volumetric mist rolling through an endless fir forest, with a slow day cycle of seven light moods, sun shafts, birds and six explorable vistas.',
  controls: [
    { key: '1', label: 'Rose Dawn' },
    { key: '2', label: 'Golden Hour' },
    { key: '3', label: 'Silver Morning' },
    { key: '4', label: 'Amber Sunset' },
    { key: '5', label: 'Violet Dusk' },
    { key: '6', label: 'Moonlight' },
    { key: '7', label: 'Blue Hour' },
    { key: 'C', label: 'Cycle Light' },
    { key: 'V', label: 'Next Vista' },
    { key: 'T', label: 'Auto Tour' },
    { key: 'M', label: 'Mist Level' },
    { key: 'B', label: 'Birds' },
    { key: 'Space', label: 'Wind Gust' },
  ],
};

// ------------------------------------------------------------------ utils
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// ------------------------------------------------------------------ light moods
// colours are sRGB hex, converted to linear; [hex, intensity] pairs are HDR.
const MOODS = [
  { name: 'Rose Dawn', el: 3, az: 78, disk: 1, moon: 0, stars: 0,
    sun: ['#ffa08a', 1.5], zen: ['#c06a86', 0.7], hor: ['#eea2ac', 1.0], glow: ['#ffb4a4', 0.5],
    cloudLit: ['#ffc4c6', 1.15], cloudDark: ['#a05c78', 0.55], cloud: 0.62,
    ambSky: ['#c2ced0', 0.95], ambGround: ['#24383c', 0.35],
    mistLow: ['#bdc4c5', 0.90], mistHi: ['#ce949b', 0.90], haze: ['#d4a3ab', 0.85], hazeD: 0.00014,
    mist: 1.0, mistTop: 88, upper: 1.0, exposure: 1.0, sat: 0.97, contrast: 0.03, lift: '#123036', bloom: 0.0 },
  { name: 'Golden Hour', el: 10, az: 104, disk: 1, moon: 0, stars: 0,
    sun: ['#ffc27c', 4.6], zen: ['#6487b8', 0.62], hor: ['#ffd6a6', 1.0], glow: ['#ffcf8a', 1.5],
    cloudLit: ['#ffe2b6', 1.45], cloudDark: ['#8a7a82', 0.55], cloud: 0.42,
    ambSky: ['#aebdd2', 0.62], ambGround: ['#3a3a26', 0.34],
    mistLow: ['#e2d8ca', 0.78], mistHi: ['#ffd8ac', 0.98], haze: ['#f4d4b2', 0.9], hazeD: 0.00030,
    mist: 0.85, mistTop: 74, upper: 0.6, exposure: 0.92, sat: 1.06, contrast: 0.16, lift: '#1a2a24', bloom: 0.08 },
  { name: 'Silver Morning', el: 30, az: 150, disk: 1, moon: 0, stars: 0,
    sun: ['#fff4e6', 3.0], zen: ['#7f9ab8', 0.72], hor: ['#dae2e8', 1.0], glow: ['#ffffff', 0.35],
    cloudLit: ['#ffffff', 1.2], cloudDark: ['#8f98a4', 0.7], cloud: 0.72,
    ambSky: ['#c8d4de', 0.92], ambGround: ['#3c4638', 0.38],
    mistLow: ['#e6eaec', 0.92], mistHi: ['#f4f6f8', 1.0], haze: ['#d2dce4', 0.95], hazeD: 0.00034,
    mist: 0.75, mistTop: 62, upper: 0.8, exposure: 0.92, sat: 0.92, contrast: 0.1, lift: '#16282c', bloom: 0.04 },
  { name: 'Amber Sunset', el: 4, az: 250, disk: 1, moon: 0, stars: 0,
    sun: ['#ff7c3c', 3.6], zen: ['#4a508c', 0.48], hor: ['#ff9c5e', 0.92], glow: ['#ff8a42', 1.6],
    cloudLit: ['#ffa472', 1.35], cloudDark: ['#6a4a6a', 0.42], cloud: 0.52,
    ambSky: ['#c28e92', 0.56], ambGround: ['#3a2c28', 0.3],
    mistLow: ['#d8b8a8', 0.74], mistHi: ['#ffb28a', 0.94], haze: ['#f2a282', 0.86], hazeD: 0.00038,
    mist: 0.92, mistTop: 82, upper: 0.9, exposure: 0.98, sat: 1.06, contrast: 0.14, lift: '#22202e', bloom: 0.08 },
  { name: 'Violet Dusk', el: -3, az: 268, disk: 0, moon: 0, stars: 0.15,
    sun: ['#ff5c8c', 0.5], zen: ['#2a2c6c', 0.34], hor: ['#c27cb2', 0.58], glow: ['#ff7ca2', 0.65],
    cloudLit: ['#e28cc2', 0.62], cloudDark: ['#3a2a5a', 0.28], cloud: 0.55,
    ambSky: ['#8c7cba', 0.46], ambGround: ['#1c1c30', 0.26],
    mistLow: ['#8c92ba', 0.52], mistHi: ['#c28cd2', 0.62], haze: ['#9c82c2', 0.56], hazeD: 0.00042,
    mist: 1.1, mistTop: 96, upper: 1.1, exposure: 1.3, sat: 1.0, contrast: 0.12, lift: '#141436', bloom: 0.06 },
  { name: 'Moonlight', el: 36, az: 205, disk: 0, moon: 1, stars: 1,
    sun: ['#a4bcff', 0.30], zen: ['#06102a', 1.0], hor: ['#203050', 1.0], glow: ['#8aa2d2', 0.12],
    cloudLit: ['#5c6c92', 0.4], cloudDark: ['#0c1222', 1.0], cloud: 0.38,
    ambSky: ['#4a5a8c', 0.15], ambGround: ['#0a0e18', 1.0],
    mistLow: ['#56668c', 0.26], mistHi: ['#7484b2', 0.3], haze: ['#2c3c62', 0.3], hazeD: 0.00040,
    mist: 1.15, mistTop: 90, upper: 0.9, exposure: 1.9, sat: 0.82, contrast: 0.1, lift: '#060c22', bloom: 0.1 },
  { name: 'Blue Hour', el: -7, az: 66, disk: 0, moon: 0, stars: 0.35,
    sun: ['#6a7cff', 0.12], zen: ['#1a2a5c', 0.42], hor: ['#7c8cc2', 0.52], glow: ['#c292b2', 0.38],
    cloudLit: ['#9c9cca', 0.42], cloudDark: ['#2a3052', 0.32], cloud: 0.6,
    ambSky: ['#6c82ba', 0.42], ambGround: ['#141a28', 0.3],
    mistLow: ['#7c8caa', 0.48], mistHi: ['#9ca2ca', 0.52], haze: ['#7288b2', 0.52], hazeD: 0.00044,
    mist: 1.2, mistTop: 100, upper: 1.1, exposure: 1.4, sat: 0.95, contrast: 0.1, lift: '#0c1430', bloom: 0.06 },
];
const COLOR_KEYS = ['sun', 'zen', 'hor', 'glow', 'cloudLit', 'cloudDark', 'ambSky', 'ambGround', 'mistLow', 'mistHi', 'haze', 'lift'];
const NUM_KEYS = ['el', 'az', 'disk', 'moon', 'stars', 'cloud', 'hazeD', 'mist', 'mistTop', 'upper', 'exposure', 'sat', 'contrast', 'bloom'];
function prepMood(m) {
  const o = { name: m.name };
  for (const k of COLOR_KEYS) {
    const v = m[k];
    o[k] = Array.isArray(v) ? new THREE.Color(v[0]).multiplyScalar(v[1]) : new THREE.Color(v);
  }
  for (const k of NUM_KEYS) o[k] = m[k];
  return o;
}
const PMOODS = MOODS.map(prepMood);
function cloneMood(m) {
  const o = { name: m.name };
  for (const k of COLOR_KEYS) o[k] = m[k].clone();
  for (const k of NUM_KEYS) o[k] = m[k];
  return o;
}
function mixMoodInto(out, a, b, t) {
  for (const k of COLOR_KEYS) out[k].copy(a[k]).lerp(b[k], t);
  for (const k of NUM_KEYS) out[k] = lerp(a[k], b[k], t);
}
function approachMood(cur, tgt, k) {
  for (const key of COLOR_KEYS) cur[key].lerp(tgt[key], k);
  for (const key of NUM_KEYS) cur[key] = lerp(cur[key], tgt[key], k);
}

// ------------------------------------------------------------------ 3D tileable Perlin-Worley noise
function makeNoise3D(N, seed) {
  const rng = mulberry32(seed);
  const perlin = (P) => {
    const g = new Float32Array(P * P * P * 3);
    for (let i = 0; i < P * P * P; i++) {
      const th = rng() * Math.PI * 2, z = rng() * 2 - 1, r = Math.sqrt(1 - z * z);
      g[i * 3] = r * Math.cos(th); g[i * 3 + 1] = r * Math.sin(th); g[i * 3 + 2] = z;
    }
    const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    return (x, y, z) => {
      const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
      const xf = x - xi, yf = y - yi, zf = z - zi;
      const u = fade(xf), v = fade(yf), w = fade(zf);
      let res = 0;
      for (let c = 0; c < 8; c++) {
        const dx = c & 1, dy = (c >> 1) & 1, dz = (c >> 2) & 1;
        const ix = ((xi + dx) % P + P) % P, iy = ((yi + dy) % P + P) % P, iz = ((zi + dz) % P + P) % P;
        const gi = ((ix * P + iy) * P + iz) * 3;
        const d = g[gi] * (xf - dx) + g[gi + 1] * (yf - dy) + g[gi + 2] * (zf - dz);
        res += d * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
      }
      return res;
    };
  };
  const worley = (P) => {
    const pts = new Float32Array(P * P * P * 3);
    for (let i = 0; i < pts.length; i++) pts[i] = rng();
    return (x, y, z) => {
      const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
      let md = 9;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const cx = xi + a, cy = yi + b, cz = zi + c;
        const ix = (cx % P + P) % P, iy = (cy % P + P) % P, iz = (cz % P + P) % P;
        const pi = ((ix * P + iy) * P + iz) * 3;
        const dx = cx + pts[pi] - x, dy = cy + pts[pi + 1] - y, dz = cz + pts[pi + 2] - z;
        const d = dx * dx + dy * dy + dz * dz;
        if (d < md) md = d;
      }
      return Math.min(1, Math.sqrt(md));
    };
  };
  const p4 = perlin(4), p8 = perlin(8), p16 = perlin(16);
  const w4 = worley(4), w8 = worley(8), w16 = worley(16), w32 = worley(32);
  const data = new Uint8Array(N * N * N * 4);
  const cl = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  let o = 0;
  for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) / N, y = (j + 0.5) / N, z = (k + 0.5) / N;
    let pf = p4(x * 4, y * 4, z * 4) + 0.5 * p8(x * 8, y * 8, z * 8) + 0.25 * p16(x * 16, y * 16, z * 16);
    pf = Math.min(1, Math.max(0, 0.5 + pf * 0.62));
    const a4 = 1 - w4(x * 4, y * 4, z * 4), a8 = 1 - w8(x * 8, y * 8, z * 8);
    const a16 = 1 - w16(x * 16, y * 16, z * 16), a32 = 1 - w32(x * 32, y * 32, z * 32);
    const wf = a4 * 0.625 + a8 * 0.25 + a16 * 0.125;
    // perlin-worley: perlin remapped by worley
    const pw = Math.min(1, Math.max(0, (pf - (wf - 1)) / (1 - (wf - 1)) * 1.0 - 0.0));
    const pwr = Math.min(1, Math.max(0, (pw - 0.45) * 1.8 + 0.5));
    data[o++] = cl(pwr);
    data[o++] = cl(wf);
    data[o++] = cl(a8 * 0.625 + a16 * 0.25 + a32 * 0.125);
    data[o++] = cl(pf);
  }
  const tex = new THREE.Data3DTexture(data, N, N, N);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping;
  tex.unpackAlignment = 1;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

// ------------------------------------------------------------------ needle frond texture
function makeNeedleTexture(rng) {
  const W = 256, Hh = 512, SS = 2; // drawn in 256x512 units at 2x resolution
  const cv = document.createElement('canvas');
  cv.width = W * SS; cv.height = Hh * SS;
  const g = cv.getContext('2d');
  g.scale(SS, SS);
  g.lineCap = 'round';
  const widthAt = (v) => Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(v, 0.72))), 0.85) * W * 0.47;
  const stemX = (v) => W / 2 + Math.sin(v * 3.1) * 5;
  const col = (v, dark) => {
    const f = 0.78 + rng() * 0.44;
    const fresh = Math.max(0, (v - 0.72) / 0.28) * (0.4 + rng() * 0.6);
    let r = lerp(22, 54, fresh) * f, gg = lerp(44, 82, fresh) * f, b = lerp(38, 58, fresh) * f;
    if (dark) { r *= 0.7; gg *= 0.7; b *= 0.7; }
    return `rgba(${r | 0},${gg | 0},${b | 0},${(0.86 + rng() * 0.14).toFixed(2)})`;
  };
  // central stem
  g.strokeStyle = 'rgb(58,44,30)'; g.lineWidth = 3.2;
  g.beginPath(); g.moveTo(stemX(0), 0);
  for (let v = 0; v <= 1.0; v += 0.02) g.lineTo(stemX(v), v * Hh * 0.98);
  g.stroke();
  for (const side of [-1, 1]) {
    for (let v = 0.03; v < 0.97; v += 0.026 + rng() * 0.014) {
      const y0 = v * Hh, x0 = stemX(v);
      const L = widthAt(v) * (0.78 + rng() * 0.3);
      const ang0 = 0.5 + rng() * 0.3;
      const dx = Math.cos(ang0) * side, dy = Math.sin(ang0) * 0.75;
      const dl = Math.hypot(dx, dy);
      const ux = dx / dl, uy = dy / dl;
      const ex = x0 + ux * L, ey = y0 + uy * L;
      g.strokeStyle = 'rgba(46,40,30,0.95)'; g.lineWidth = 1.0;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(ex, ey); g.stroke();
      const tAng = Math.atan2(uy, ux);
      const n = Math.max(5, Math.floor(L / 1.25));
      for (let k = 0; k < n; k++) {
        const t = (k + rng() * 0.5) / n;
        const px = lerp(x0, ex, t), py = lerp(y0, ey, t);
        for (const s of [-1, 1]) {
          if (rng() < 0.18) continue;
          const a = tAng + s * (0.7 + rng() * 0.9) * (1 - t * 0.35) + (rng() - 0.5) * 0.3;
          const len = (6 + rng() * 7) * (1 - t * 0.45);
          g.lineWidth = 0.7 + rng() * 0.45;
          g.strokeStyle = col(v, rng() < 0.35);
          g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len); g.stroke();
        }
      }
    }
  }
  // needles on the stem itself, plus a dense tip
  for (let k = 0; k < 520; k++) {
    const v = rng();
    const px = stemX(v), py = v * Hh;
    const a = Math.PI / 2 + (rng() - 0.5) * 2.6;
    const len = 9 + rng() * 8;
    g.lineWidth = 0.8; g.strokeStyle = col(v, rng() < 0.3);
    g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len); g.stroke();
  }
  const img = g.getImageData(0, 0, W * SS, Hh * SS).data;
  // dilate colour into transparent texels so mips don't darken at the edges
  for (let i = 0; i < img.length; i += 4) {
    if (img[i + 3] < 12) { img[i] = 28; img[i + 1] = 48; img[i + 2] = 40; }
  }
  const tex = new THREE.DataTexture(new Uint8Array(img), W * SS, Hh * SS, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

// ------------------------------------------------------------------ procedural fir geometry (height 1)
const CROWN_BASE = 0.2, CROWN_R = 0.2;
function buildTree(rng, opt) {
  const pos = [], nrm = [], uvs = [], info = [], idx = [];
  const rAt = (hf) => {
    const t = Math.max(0, (1 - hf) / (1 - CROWN_BASE));
    return CROWN_R * Math.pow(t, 0.88) * (1 - 0.18 * Math.pow(t, 5));
  };
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const tmp = new THREE.Vector3();
  function card(start, dir, side, L, Wd, curv, hf, rnd, segs) {
    const n = tmp.copy(side).cross(dir).normalize().clone();
    const base = pos.length / 3;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const cx = start.x + dir.x * L * t, cy = start.y + dir.y * L * t - curv * L * t * t, cz = start.z + dir.z * L * t;
      const hw = Wd * 0.5 * (0.35 + 0.65 * Math.min(1, t * 2.2));
      for (const e of [-1, 1]) {
        pos.push(cx + side.x * hw * e, cy + side.y * hw * e, cz + side.z * hw * e);
        nrm.push(n.x, n.y, n.z);
        uvs.push(e * 0.5 + 0.5, t);
        info.push(hf, t, 0, rnd);
      }
    }
    for (let s = 0; s < segs; s++) {
      const a = base + s * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const W = opt.whorls;
  for (let i = 0; i < W; i++) {
    const hf = CROWN_BASE + (0.975 - CROWN_BASE) * (i + 0.3 + rng() * 0.5) / W;
    const r = rAt(hf);
    const k = Math.max(3, Math.round(opt.k * (0.55 + 0.45 * r / CROWN_R)));
    for (let j = 0; j < k; j++) {
      const a = (j / k) * Math.PI * 2 + i * 2.39996 + (rng() - 0.5) * 0.7;
      const droop = 0.18 + 0.42 * (1 - hf) + (rng() - 0.5) * 0.15;
      const dir = v3(Math.cos(a) * Math.cos(droop), -Math.sin(droop), Math.sin(a) * Math.cos(droop));
      const L = r * (0.8 + 0.4 * rng()) / Math.cos(droop) + 0.012;
      const start = v3(Math.cos(a) * 0.006, hf, Math.sin(a) * 0.006);
      const side0 = v3(-Math.sin(a), 0, Math.cos(a));
      const tilt = (0.25 + rng() * 0.85) * (rng() < 0.5 ? -1 : 1);
      const crossv = dir.clone().cross(side0);
      const side = side0.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(crossv, Math.sin(tilt)).normalize();
      const Wd = L * opt.width;
      const curv = 0.12 + 0.25 * rng();
      const rnd = rng();
      card(start, dir, side, L, Wd, curv, hf, rnd, opt.segs);
      if (opt.cross) {
        const side2 = side0.clone().multiplyScalar(Math.cos(tilt + 1.5708)).addScaledVector(crossv, Math.sin(tilt + 1.5708)).normalize();
        card(start, dir, side2, L * 0.92, Wd * 0.8, curv, hf, rnd, opt.segs);
      }
    }
  }
  // solid inner crown core (dense foliage mass behind the feathery cards)
  if (opt.core) {
    const S = opt.core, rings = 9, base = pos.length / 3;
    for (let s = 0; s <= rings; s++) {
      const hf = CROWN_BASE + 0.03 + (0.93 - CROWN_BASE) * s / rings;
      const rr = rAt(hf) * (opt.coreR || 0.5);
      for (let j = 0; j <= S; j++) {
        const a = (j / S) * Math.PI * 2 + s * 0.4;
        const jag = 0.8 + 0.4 * rng();
        pos.push(Math.cos(a) * rr * jag, hf - rr * 0.35, Math.sin(a) * rr * jag);
        nrm.push(Math.cos(a), 0.5, Math.sin(a));
        uvs.push(j / S, hf);
        info.push(hf, 0.55, 3, rng());
      }
    }
    for (let s = 0; s < rings; s++) for (let j = 0; j < S; j++) {
      const a = base + s * (S + 1) + j, b = a + S + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  // leader tip
  for (const a of [0, Math.PI / 2]) {
    const side = v3(Math.cos(a), 0, Math.sin(a));
    card(v3(0, 0.9, 0), v3(0, 1, 0), side, 0.12, 0.07, 0, 0.97, rng(), 1);
  }
  // trunk
  if (opt.trunkSides) {
    const S = opt.trunkSides, R = 0.0135, segs = 5;
    const base = pos.length / 3;
    for (let s = 0; s <= segs; s++) {
      const y = -0.03 + (0.95 * s) / segs;
      const rr = R * (1 - 0.85 * (s / segs)) * (s === 0 ? 1.35 : 1);
      for (let j = 0; j <= S; j++) {
        const a = (j / S) * Math.PI * 2;
        pos.push(Math.cos(a) * rr, y, Math.sin(a) * rr);
        nrm.push(Math.cos(a), 0, Math.sin(a));
        uvs.push(j / S, y);
        info.push(Math.max(0, y), 0, 1, 0);
      }
    }
    for (let s = 0; s < segs; s++) for (let j = 0; j < S; j++) {
      const a = base + s * (S + 1) + j, b = a + S + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4));
  geo.setIndex(idx);
  return geo;
}
const IMP_W = 0.27, IMP_B = -0.03, IMP_T = 1.05;
function buildImpostor() {
  const pos = [], nrm = [], uvs = [], info = [];
  for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    pos.push((u * 2 - 1) * IMP_W, lerp(IMP_B, IMP_T, v), 0);
    nrm.push(0, 0, 1); uvs.push(u, v);
    info.push(Math.max(0, lerp(IMP_B, IMP_T, v)), 1, 2, u * 2 - 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4));
  geo.setIndex([0, 1, 2, 1, 3, 2]);
  return geo;
}

// ------------------------------------------------------------------ GLSL
const GLSL_COMMON = /* glsl */`
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uSkyAmb;
uniform vec3 uGroundAmb;
uniform vec3 uCamPos;
uniform sampler2D uShadowMap;
uniform mat4 uShadowMat;
uniform float uShadowTexel;
uniform sampler3D uNoise;
uniform sampler2D uWorld;
uniform vec2 uWindDir;
uniform float uGust;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
const vec2 POIS[6] = vec2[6](vec2(-0.613, 0.617), vec2(0.17, -0.04), vec2(-0.299, -0.87), vec2(0.645, 0.493), vec2(-0.651, -0.172), vec2(0.421, -0.792));
float shadowAt(vec3 wp, vec3 n, float soft, float jit) {
  vec3 p = wp + n * 0.45 + uSunDir * 0.6;
  vec4 sc = uShadowMat * vec4(p, 1.0);
  vec3 s = sc.xyz / sc.w;
  if (s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0 || s.z > 1.0) return 1.0;
  float r = jit * 6.2831;
  float c = cos(r), si = sin(r);
  mat2 rot = mat2(c, si, -si, c);
  float acc = 0.0;
  for (int i = 0; i < 6; i++) {
    vec2 o = rot * POIS[i] * uShadowTexel * soft;
    acc += step(s.z - 0.00012, texture(uShadowMap, s.xy + o).r);
  }
  float fadeEdge = smoothstep(0.0, 0.06, min(min(s.x, 1.0 - s.x), min(s.y, 1.0 - s.y)));
  return mix(1.0, acc / 6.0, fadeEdge);
}
float hgPhase(float mu, float g) {
  float g2 = g * g;
  return (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * mu, 1e-4), 1.5);
}
`;

const TREE_VERT = /* glsl */`
${GLSL_COMMON}
attribute vec4 aInfo;
attribute vec4 aInst;
uniform vec3 uLodCam;
uniform vec4 uLod;
varying vec2 vUv;
varying vec3 vWP;
varying vec3 vN;
varying vec4 vInfo;
varying vec2 vFade;
varying vec3 vTint;
varying vec3 vRight;
varying vec3 vFwd;
varying vec3 vRotX;
varying vec3 vRotZ;
void main() {
  mat4 im = mat4(1.0);
  #ifdef USE_INSTANCING
  im = instanceMatrix;
  #endif
  vec3 origin = (modelMatrix * im[3]).xyz;
  float dist = distance(origin, uLodCam);
  float a = uLod.y > uLod.x ? smoothstep(uLod.x, uLod.y, dist) : 1.0;
  float b = uLod.w > uLod.z ? smoothstep(uLod.z, uLod.w, dist) : 0.0;
  vFade = vec2(1.0 - a, 1.0 - b);
  #ifndef BAKE
  if (a <= 0.0 || b >= 1.0) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); return; }
  #endif
  float hf = aInfo.x;
  vRight = vec3(1.0, 0.0, 0.0); vFwd = vec3(0.0, 0.0, 1.0);
  vRotX = normalize(im[0].xyz + 1e-6); vRotZ = normalize(im[2].xyz + 1e-6);
  #ifdef FAR
  float sw = length(im[0].xyz), shh = length(im[1].xyz);
  #ifdef SHADOW
  vec2 toV = uSunDir.xz + 1e-4;
  #else
  vec2 toV = uCamPos.xz - origin.xz;
  #endif
  vec3 fwdH = vec3(toV.x, 0.0, toV.y) / max(length(toV), 1e-3);
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), fwdH));
  vec4 wp = vec4(origin + right * position.x * sw + vec3(0.0, position.y * shh, 0.0), 1.0);
  vec2 lx = normalize(im[0].xz + 1e-5), lz = normalize(im[2].xz + 1e-5);
  float ang = atan(dot(fwdH.xz, lx), dot(fwdH.xz, lz));
  float tile = mod(floor(ang / 6.2831853 * 4.0 + 0.5) + 4.0, 4.0);
  vUv = vec2((tile + uv.x) * 0.25, uv.y);
  vRight = right; vFwd = fwdH; vN = fwdH;
  #else
  vec4 wp = modelMatrix * im * vec4(position, 1.0);
  #if !defined(BAKE) && !defined(SHADOW)
  float ph = aInst.y * 6.2831;
  float gustN = texture(uNoise, vec3(origin.xz * 0.0013 - uTime * 0.045 * uWindDir, 0.37)).a;
  float sway = sin(uTime * 0.75 + ph) * 0.45 + sin(uTime * 1.83 + ph * 1.7) * 0.18 + (gustN - 0.5) * 2.2;
  sway *= (0.0035 + 0.011 * uGust) * aInst.z;
  wp.xz += uWindDir * sway * hf * hf;
  wp.y += sin(uTime * 2.4 + aInfo.w * 50.0 + ph) * 0.05 * aInfo.y * (0.4 + uGust);
  #endif
  mat3 m3 = mat3(modelMatrix * im);
  vec3 cardN = normalize(m3 * normal);
  vec3 radial = vec3(position.x, 0.0, position.z);
  float rl = length(radial);
  vec3 crownN = normalize(m3 * (radial / max(rl, 1e-4) + vec3(0.0, 0.55, 0.0)));
  if (rl < 1e-4) crownN = vec3(0.0, 1.0, 0.0);
  vN = aInfo.z > 0.5 && aInfo.z < 1.5 ? cardN : normalize(mix(crownN, cardN * sign(dot(cardN, crownN) + 1e-4), 0.28));
  vUv = uv;
  #endif
  vWP = wp.xyz;
  vInfo = aInfo;
  vTint = mix(vec3(0.9, 1.0, 1.02), vec3(1.08, 1.06, 0.9), aInst.x) * aInst.w * 1.2;
  #ifdef BAKE
  vTint = vec3(1.0);
  #endif
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const TREE_FRAG = /* glsl */`
${GLSL_COMMON}
uniform sampler2D uTex;
uniform sampler2D uTexN;
varying vec2 vUv;
varying vec3 vWP;
varying vec3 vN;
varying vec4 vInfo;
varying vec2 vFade;
varying vec3 vTint;
varying vec3 vRight;
varying vec3 vFwd;
varying vec3 vRotX;
varying vec3 vRotZ;
void main() {
  #ifndef BAKE
  float dn = ign(gl_FragCoord.xy + 0.5);
  if (dn < vFade.x || dn >= vFade.y) discard;
  #endif
  bool trunk = vInfo.z > 0.5 && vInfo.z < 1.5;
  vec4 tx;
  if (trunk) {
    float bn = texture(uNoise, vec3(vUv.x * 2.0, vUv.y * 0.6, 0.31)).g;
    float st = texture(uNoise, vec3(vUv.x * 6.0, vUv.y * 0.15, 0.71)).b;
    tx = vec4(vec3(0.075, 0.042, 0.03) * (0.55 + 0.9 * bn) * (0.75 + 0.5 * st), 1.0);
  } else if (vInfo.z > 2.5) {
    float cn = texture(uNoise, vec3(vUv.x * 3.0, vUv.y * 9.0, 0.53)).g;
    tx = vec4(vec3(0.026, 0.046, 0.034) * (0.6 + 0.8 * cn), 1.0);
  } else {
    tx = texture(uTex, vUv);
  }
  #if defined(SHADOW) || defined(BAKE)
  if (tx.a < 0.42) discard;
  #endif
  float cov = clamp((tx.a - 0.42) / max(fwidth(tx.a), 1e-4) + 0.5, 0.0, 1.0);
  #if !defined(SHADOW) && !defined(BAKE)
  if (cov < 0.02) discard;
  #endif
  #ifdef SHADOW
  gl_FragColor = vec4(1.0);
  #else
  float aoRaw = trunk ? mix(0.35, 0.7, smoothstep(0.0, 0.25, vInfo.x)) : mix(0.3, 1.0, smoothstep(0.0, 1.0, vInfo.y)) * mix(0.5, 1.0, vInfo.x);
  #ifdef BAKE
  #ifdef BAKE_N
  gl_FragColor = vec4(normalize(vN) * 0.5 + 0.5, 1.0);
  #else
  gl_FragColor = vec4(tx.rgb * mix(0.55, 1.0, aoRaw), 1.0);
  #endif
  #else
  #ifdef FAR
  float ao = mix(0.3, 1.0, pow(clamp(vInfo.x, 0.0, 1.0), 0.6));
  float fu = vUv.x * 4.0;
  float u = clamp((fu - floor(fu)) * 2.0 - 1.0, -1.0, 1.0);
  vec3 cyl = normalize(vRight * u + vFwd * sqrt(max(0.0, 1.0 - u * u)) + vec3(0.0, 0.45, 0.0));
  vec3 bn = texture(uTexN, vUv).xyz * 2.0 - 1.0;
  vec3 N = normalize(mix(normalize(vRotX * bn.x + vec3(0.0, 1.0, 0.0) * bn.y + vRotZ * bn.z), cyl, 0.25));
  #else
  float ao = aoRaw;
  vec3 N = normalize(vN);
  #endif
  vec3 alb = tx.rgb * vTint;
  vec3 V = normalize(uCamPos - vWP);
  #ifdef FAR
  float sh = shadowAt(vWP, N, 0.0, 0.0);
  #else
  float sh = shadowAt(vWP, N, 1.4, ign(gl_FragCoord.xy));
  #endif
  float diff = clamp((dot(N, uSunDir) + 0.5) / 1.5, 0.0, 1.0);
  float back = pow(clamp(dot(-V, uSunDir), 0.0, 1.0), 5.0) * (trunk ? 0.0 : 1.0);
  float openness = mix(0.52, 1.0, ao);
  vec3 skyFill = mix(uGroundAmb, uSkyAmb, clamp(0.45 + 0.55 * N.y, 0.0, 1.0));
  vec3 col = alb * (skyFill * openness + uSunCol * sh * (0.78 * diff + 0.22 * back));
  gl_FragColor = vec4(col, cov);
  #endif
  #endif
}
`;

const TERRAIN_VERT = /* glsl */`
varying vec3 vWP;
varying vec3 vN;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWP = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
const TERRAIN_FRAG = /* glsl */`
${GLSL_COMMON}
uniform float uWorldSize;
uniform float uForestR;
varying vec3 vWP;
varying vec3 vN;
void main() {
  #ifdef SHADOW
  gl_FragColor = vec4(1.0);
  return;
  #else
  vec4 W = texture(uWorld, vWP.xz / uWorldSize + 0.5);
  float canopy = W.g;
  float r = length(vWP.xz);
  float fake = smoothstep(uForestR - 500.0, uForestR + 100.0, r);
  vec3 N = normalize(vN);
  float dist = length(uCamPos - vWP);
  vec4 n1 = texture(uNoise, vec3(vWP.xz * 0.011, 0.21));
  vec4 n2 = texture(uNoise, vec3(vWP.xz * 0.0019, 0.63));
  vec4 n3 = texture(uNoise, vec3(vWP.xz * 0.06, 0.47));
  float slope = 1.0 - N.y;
  vec4 n4 = texture(uNoise, vec3(vWP.xz * 0.37, 0.83));
  float litter = n4.g * 0.6 + n3.r * 0.4;
  vec3 dirt = mix(vec3(0.03, 0.022, 0.016), vec3(0.052, 0.038, 0.024), litter);
  dirt = mix(dirt, vec3(0.03, 0.045, 0.025), smoothstep(0.55, 0.8, n1.r) * 0.8);
  vec3 grass = mix(vec3(0.055, 0.065, 0.035), vec3(0.09, 0.085, 0.05), n2.a) * (0.7 + 0.5 * litter);
  N = normalize(N + vec3(n4.b - 0.5, 0.0, n4.a - 0.5) * 0.35 * (1.0 - smoothstep(60.0, 200.0, dist)));
  vec3 rock = vec3(0.13, 0.13, 0.12) * (0.7 + 0.6 * n3.b);
  vec3 alb = mix(grass, dirt, smoothstep(0.15, 0.6, canopy));
  alb = mix(alb, rock, smoothstep(0.55, 0.8, slope + (n1.g - 0.5) * 0.3));
  // distant / outer slopes read as unbroken forest canopy
  float canopyLook = max(max(fake, smoothstep(0.55, 0.95, canopy) * smoothstep(150.0, 400.0, dist)), smoothstep(220.0, 520.0, dist));
  vec3 crown = vec3(0.028, 0.05, 0.04) * (0.6 + 0.9 * n1.g) * (0.8 + 0.4 * n2.r);
  alb = mix(alb, crown, canopyLook * (1.0 - smoothstep(0.75, 0.95, slope)));
  vec3 bumpN = normalize(N + vec3(n1.g - 0.5, 0.0, n1.b - 0.5) * 1.4 * canopyLook);
  N = normalize(mix(N, bumpN, canopyLook));
  float sh = shadowAt(vWP, N, 1.8, ign(gl_FragCoord.xy));
  float diff = max(dot(N, uSunDir), 0.0);
  float under = mix(1.0, 0.35, smoothstep(0.2, 0.9, canopy) * (1.0 - fake));
  float ao = mix(1.0, 0.55 + 0.45 * n1.g, canopyLook);
  vec3 amb = mix(uGroundAmb, uSkyAmb, N.y * 0.5 + 0.5);
  vec3 col = alb * (uSunCol * sh * diff * under + amb * under * ao);
  gl_FragColor = vec4(col, 1.0);
  #endif
}
`;

const FS_VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const CAM_COMMON = /* glsl */`
uniform sampler2D uDepth;
uniform mat4 uInvProj;
uniform mat4 uCamWorld;
uniform float uNear;
uniform float uFar;
vec3 viewDir(vec2 uv) {
  vec4 v = uInvProj * vec4(uv * 2.0 - 1.0, 1.0, 1.0);
  return normalize(v.xyz / v.w);
}
float viewZ(float d) { return uNear * uFar / (uFar - d * (uFar - uNear)); }
`;

const FOG_FRAG = /* glsl */`
${GLSL_COMMON}
${CAM_COMMON}
uniform float uFrame;
uniform vec3 uMistLow;
uniform vec3 uMistHi;
uniform float uMistDensity;
uniform float uMistTopY;
uniform float uFloorY;
uniform float uUpperY;
uniform float uUpperD;
uniform vec3 uMistOff;
uniform float uWorldSize;
varying vec2 vUv;

float mistD(vec3 p) {
  float ground = texture(uWorld, p.xz / uWorldSize + 0.5).r;
  float n = texture(uNoise, vec3((p.xz + uMistOff.xz) * 0.00055, 0.31 + uTime * 0.0006)).a;
  float top = uMistTopY + 45.0 * (n - 0.5);
  float billow = texture(uNoise, (p + uMistOff) * 0.0021 + vec3(0.0, uTime * 0.004, 0.0)).r;
  float wisp = texture(uNoise, (p + uMistOff * 1.6) * 0.0063 + vec3(uTime * 0.006, 0.0, 0.0)).g;
  float topB = top + (billow - 0.5) * 60.0 + (wisp - 0.5) * 22.0;
  float bank = (1.0 - smoothstep(topB - 70.0, topB + 30.0, p.y)) * smoothstep(0.0, 9.0, p.y - ground);
  bank *= 0.6 + 0.7 * billow;
  float h = (p.y - uUpperY - 55.0 * (n - 0.5)) / 60.0;
  return uMistDensity * (bank * (0.78 + 0.35 * n) + 0.055 * uUpperD * exp(-h * h) * smoothstep(0.0, 12.0, p.y - ground));
}

void main() {
  float dz = texture(uDepth, vUv).r;
  vec3 vd = viewDir(vUv);
  float dist = dz >= 0.999999 ? 1e6 : viewZ(dz) / max(-vd.z, 1e-4);
  vec3 rd = normalize((uCamWorld * vec4(vd, 0.0)).xyz);
  vec3 ro = uCamPos;
  float slabMin = uFloorY - 60.0;
  float slabMax = max(uMistTopY + 120.0, uUpperY + 200.0);
  float t0 = 0.0, t1 = 0.0;
  if (abs(rd.y) < 1e-5) {
    if (ro.y > slabMin && ro.y < slabMax) { t0 = 0.0; t1 = 1e6; }
  } else {
    float ta = (slabMin - ro.y) / rd.y, tb = (slabMax - ro.y) / rd.y;
    t0 = max(min(ta, tb), 0.0); t1 = max(ta, tb);
  }
  t1 = min(t1, min(dist, 7000.0));
  if (t1 <= t0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float jit = fract(ign(gl_FragCoord.xy) + uFrame * 0.61803398875);
  const int STEPS = 20;
  float span = t1 - t0;
  float k = t0 < 1.0 ? 1.8 : 1.15;
  float mu = dot(rd, uSunDir);
  float sunUp = smoothstep(-0.06, 0.02, uSunDir.y);
  vec3 sunTerm = 0.08 * uSunCol * min(hgPhase(mu, 0.30), 2.0) * sunUp;
  vec3 scat = vec3(0.0);
  float T = 1.0;
  for (int i = 0; i < STEPS; i++) {
    float ta = t0 + span * pow(float(i) / float(STEPS), k);
    float tb = t0 + span * pow((float(i) + 1.0) / float(STEPS), k);
    float t = t0 + span * pow((float(i) + jit) / float(STEPS), k);
    float dt = tb - ta;
    vec3 p = ro + rd * t;
    float sig = mistD(p);
    if (sig > 1e-6) {
      float veil = smoothstep(uMistTopY + 35.0, uUpperY - 20.0, p.y);
      vec3 source = mix(uMistLow, uMistHi, veil) + sunTerm;
      float tr = exp(-sig * dt);
      scat += T * (1.0 - tr) * source;
      T *= tr;
      if (T < 0.01) break;
    }
  }
  gl_FragColor = vec4(scat, T);
}
`;

const TAA_FRAG = /* glsl */`
${CAM_COMMON}
uniform sampler2D uCur;
uniform sampler2D uHist;
uniform mat4 uPrevVP;
uniform vec3 uCamPos;
uniform vec2 uTexel;
uniform float uHistW;
varying vec2 vUv;
void main() {
  vec4 c0 = texture(uCur, vUv);
  vec4 mn = c0, mx = c0, c = c0 * 4.0;
  float cw = 4.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    if (x == 0 && y == 0) continue;
    vec4 s = texture(uCur, vUv + vec2(float(x), float(y)) * uTexel);
    mn = min(mn, s); mx = max(mx, s);
    float w = (x == 0 || y == 0) ? 2.0 : 1.0;
    c += s * w; cw += w;
  }
  c /= cw;
  float dz = texture(uDepth, vUv).r;
  vec3 vd = viewDir(vUv);
  float dist = dz >= 0.999999 ? 1e6 : viewZ(dz) / max(-vd.z, 1e-4);
  vec3 rd = normalize((uCamWorld * vec4(vd, 0.0)).xyz);
  vec3 wp = uCamPos + rd * min(dist, 900.0);
  vec4 clip = uPrevVP * vec4(wp, 1.0);
  vec2 puv = clip.xy / clip.w * 0.5 + 0.5;
  if (uHistW <= 0.0 || puv.x < 0.0 || puv.y < 0.0 || puv.x > 1.0 || puv.y > 1.0 || clip.w <= 0.0) {
    gl_FragColor = c; return;
  }
  vec4 h = clamp(texture(uHist, puv), mn, mx);
  gl_FragColor = mix(c, h, uHistW);
}
`;

const RESOLVE_FRAG = /* glsl */`
${GLSL_COMMON}
${CAM_COMMON}
uniform sampler2D uScene;
uniform sampler2D uFog;
uniform vec2 uFogSize;
uniform vec3 uZen;
uniform vec3 uHor;
uniform vec3 uGlow;
uniform vec3 uCloudLit;
uniform vec3 uCloudDark;
uniform float uCloud;
uniform float uDisk;
uniform float uMoon;
uniform float uStars;
uniform vec3 uHazeCol;
uniform vec3 uHazeLow;
uniform float uHazeD;
uniform float uHazeY0;
uniform vec2 uCloudOff;
varying vec2 vUv;

float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }

vec3 sky(vec3 rd) {
  float y = rd.y;
  float yy = max(y, 0.0);
  vec3 col = mix(uHor, uZen, pow(yy, 0.55));
  col = mix(col, uHor * 0.85, smoothstep(0.0, -0.25, y));
  float mu = dot(rd, uSunDir);
  float g = max(mu, 0.0);
  col += uGlow * (pow(g, 5.0) * 0.45 + pow(g, 42.0) * 1.1) * (0.35 + 0.65 * exp(-yy * 3.5));
  float c = 0.0;
  if (y > 0.0) {
    vec2 cp = rd.xz / (y + 0.07) * 0.32 + uCloudOff;
    vec2 wd = uWindDir;
    vec2 cq = vec2(dot(cp, wd) * 0.3, dot(cp, vec2(-wd.y, wd.x)) * 1.4);
    float n = texture(uNoise, vec3(cq * 0.45, uTime * 0.0015)).r * 0.58
            + texture(uNoise, vec3(cq * 1.55, uTime * 0.003 + 0.3)).g * 0.3
            + texture(uNoise, vec3(cq * 4.8, 0.61)).b * 0.12;
    c = smoothstep(1.0 - uCloud, 1.0 - uCloud + 0.38, n) * smoothstep(0.0, 0.14, y);
    float lit = clamp(0.3 + 0.7 * n + 0.5 * pow(g, 4.0), 0.0, 1.0);
    vec3 cc = mix(uCloudDark, uCloudLit, lit) + uGlow * pow(g, 10.0) * 1.6 * (1.0 - c * 0.6);
    col = mix(col, cc, c * 0.88);
  }
  float sd = smoothstep(0.99955, 0.99975, mu) * uDisk * smoothstep(-0.03, 0.01, uSunDir.y);
  col += uSunCol * sd * 14.0 * (1.0 - c * 0.85);
  if (uMoon > 0.0) {
    float md = smoothstep(0.99935, 0.99952, mu);
    vec3 mp = rd - uSunDir;
    float crater = texture(uNoise, vec3(mp.xy * 40.0, 0.5)).g;
    col += vec3(0.9, 0.93, 1.0) * md * (0.9 + 0.5 * crater) * 2.2 * uMoon * (1.0 - c * 0.7);
    col += vec3(0.5, 0.6, 0.85) * pow(g, 180.0) * 0.6 * uMoon;
  }
  if (uStars > 0.0 && y > 0.0) {
    vec3 sp = rd * 420.0;
    vec3 id = floor(sp);
    float h = hash13(id);
    if (h > 0.9965) {
      vec3 f = fract(sp) - 0.5;
      float s = smoothstep(0.28, 0.0, length(f)) * (0.5 + 0.5 * sin(uTime * (1.0 + h * 3.0) + h * 80.0));
      col += vec3(0.85, 0.9, 1.0) * s * uStars * (h - 0.9965) * 900.0 * (1.0 - c) * smoothstep(0.02, 0.2, y);
    }
  }
  return col;
}

float linAt(vec2 uv) { return viewZ(texture(uDepth, uv).r); }

void main() {
  float dz = texture(uDepth, vUv).r;
  vec3 vd = viewDir(vUv);
  vec3 rd = normalize((uCamWorld * vec4(vd, 0.0)).xyz);
  bool isSky = dz >= 0.999999;
  float z0 = viewZ(dz);
  float dist = isSky ? 60000.0 : z0 / max(-vd.z, 1e-4);
  vec3 col = isSky ? sky(rd) : texture(uScene, vUv).rgb;

  // depth-aware upsample of the half-res mist
  vec2 c = vUv * uFogSize - 0.5;
  vec2 b = floor(c);
  vec2 f = c - b;
  vec4 acc = vec4(0.0); float wsum = 0.0;
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
    vec2 tuv = (b + vec2(float(i), float(j)) + 0.5) / uFogSize;
    float zi = linAt(tuv);
    float wb = (i == 0 ? 1.0 - f.x : f.x) * (j == 0 ? 1.0 - f.y : f.y);
    float w = wb * exp(-abs(zi - z0) / max(z0, 1.0) * 40.0) + 1e-6;
    acc += texture(uFog, tuv) * w; wsum += w;
  }
  vec4 fog = acc / wsum;

  // aerial perspective: height-exponential haze, integrated analytically
  float kH = 1.0 / 420.0;
  float a0 = uHazeD * exp(-(uCamPos.y - uHazeY0) * kH);
  float bb = rd.y * kH;
  float od = abs(bb) < 1e-6 ? a0 * dist : a0 * (1.0 - exp(-bb * dist)) / bb;
  float T = exp(-od);
  float mu = dot(rd, uSunDir);
  vec3 hazeIn = mix(uHazeLow, uHazeCol, smoothstep(-0.06, 0.06, rd.y)) + uSunCol * hgPhase(mu, 0.76) * 0.035 * smoothstep(-0.08, 0.03, uSunDir.y);
  col = col * T + hazeIn * (1.0 - T);
  col = col * fog.a + fog.rgb;
  gl_FragColor = vec4(col, 1.0);
}
`;

const BLOOM_DOWN = /* glsl */`
uniform sampler2D uSrc;
uniform vec2 uTexel;
uniform float uFirst;
uniform float uThresh;
varying vec2 vUv;
vec3 s(vec2 o) { return texture(uSrc, vUv + o * uTexel).rgb; }
void main() {
  vec3 a = s(vec2(-2.0, 2.0)), b = s(vec2(0.0, 2.0)), c = s(vec2(2.0, 2.0));
  vec3 d = s(vec2(-2.0, 0.0)), e = s(vec2(0.0)), f = s(vec2(2.0, 0.0));
  vec3 g = s(vec2(-2.0, -2.0)), h = s(vec2(0.0, -2.0)), i = s(vec2(2.0, -2.0));
  vec3 j = s(vec2(-1.0, 1.0)), k = s(vec2(1.0, 1.0)), l = s(vec2(-1.0, -1.0)), m = s(vec2(1.0, -1.0));
  vec3 col = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
  if (uFirst > 0.5) {
    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float knee = uThresh * 0.6;
    float soft = clamp(lum - uThresh + knee, 0.0, 2.0 * knee);
    soft = soft * soft / (4.0 * knee + 1e-4);
    float w = max(soft, lum - uThresh) / max(lum, 1e-4);
    col *= w;
    col = min(col, vec3(40.0));
  }
  gl_FragColor = vec4(col, 1.0);
}
`;
const BLOOM_UP = /* glsl */`
uniform sampler2D uSrc;
uniform vec2 uTexel;
varying vec2 vUv;
vec3 s(vec2 o) { return texture(uSrc, vUv + o * uTexel).rgb; }
void main() {
  vec3 col = s(vec2(0.0)) * 4.0
    + (s(vec2(-1.0, 0.0)) + s(vec2(1.0, 0.0)) + s(vec2(0.0, -1.0)) + s(vec2(0.0, 1.0))) * 2.0
    + s(vec2(-1.0, -1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0, 1.0));
  gl_FragColor = vec4(col / 16.0, 1.0);
}
`;

const FINAL_FRAG = /* glsl */`
uniform sampler2D uHDR;
uniform sampler2D uBloom;
uniform float uBloomK;
uniform float uExposure;
uniform float uSat;
uniform float uContrast;
uniform vec3 uLift;
uniform float uTime;
uniform vec2 uRes;
uniform vec2 uSrcTexel;
varying vec2 vUv;
vec3 neutral(vec3 color) {
  const float startCompression = 0.76;
  const float desaturation = 0.15;
  float x = min(color.r, min(color.g, color.b));
  float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  color -= 0.35 * offset;
  float peak = max(color.r, max(color.g, color.b));
  if (peak < startCompression) return color;
  const float d = 1.0 - startCompression;
  float newPeak = 1.0 - d * d / (peak + d - startCompression);
  color *= newPeak / peak;
  float g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
  return mix(color, vec3(newPeak), g);
}
vec3 srgb(vec3 c) {
  c = max(c, 0.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main() {
  vec2 cuv = vUv - 0.5;
  float r2 = dot(cuv, cuv);
  vec3 col = texture(uHDR, vUv).rgb;
  // gentle sharpen to recover detail lost to render scaling
  vec3 nb = texture(uHDR, vUv + vec2(uSrcTexel.x, 0.0)).rgb + texture(uHDR, vUv - vec2(uSrcTexel.x, 0.0)).rgb
          + texture(uHDR, vUv + vec2(0.0, uSrcTexel.y)).rgb + texture(uHDR, vUv - vec2(0.0, uSrcTexel.y)).rgb;
  col = max(col + (col - nb * 0.25) * 0.06, 0.0);
  col += texture(uBloom, vUv).rgb * uBloomK;
  col *= uExposure;
  col = neutral(col);
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(lum), col, uSat);
  col = mix(col, col * col * (3.0 - 2.0 * col), uContrast);
  col += uLift * pow(1.0 - clamp(lum, 0.0, 1.0), 3.0) * 0.12;
  float vig = 1.0 - 0.32 * pow(r2 * 2.1, 1.25);
  col *= vig;
  vec3 outc = srgb(col);
  float gr = hash12(gl_FragCoord.xy + fract(uTime * 7.31) * 913.0) - 0.5;
  outc += gr * (1.0 / 255.0);
  gl_FragColor = vec4(outc, 1.0);
}
`;

const BIRD_VERT = /* glsl */`
attribute float aWing;
attribute float aPhase;
uniform float uTime;
varying float vShade;
void main() {
  vec3 p = position;
  float flap = sin(uTime * 7.5 + aPhase * 6.2831);
  float glide = smoothstep(0.2, 0.8, sin(uTime * 0.35 + aPhase * 9.0) * 0.5 + 0.5);
  float ang = flap * mix(0.75, 0.08, glide) + mix(0.0, 0.12, glide);
  p.y += abs(p.x) * sin(ang) * abs(aWing);
  p.x *= mix(1.0, cos(ang), abs(aWing));
  vShade = 0.6 + 0.4 * abs(aWing);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0);
}
`;
const BIRD_FRAG = /* glsl */`
uniform vec3 uSkyAmb;
varying float vShade;
void main() { gl_FragColor = vec4(uSkyAmb * 0.03 * vShade, 1.0); }
`;

const MOTE_VERT = /* glsl */`
${GLSL_COMMON}
attribute float aSeed;
uniform float uPx;
varying float vB;
void main() {
  vec3 drift = vec3(uTime * 0.6 * uWindDir.x, sin(uTime * 0.2 + aSeed * 30.0) * 1.5, uTime * 0.6 * uWindDir.y);
  vec3 rel = mod(position + drift - uCamPos + 30.0, 60.0) - 30.0;
  vec3 wp = uCamPos + rel;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  float d = -mv.z;
  float mu = dot(normalize(rel), uSunDir);
  float sh = 1.0;
  vec4 sc = uShadowMat * vec4(wp, 1.0);
  vec3 s = sc.xyz / sc.w;
  if (s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0) sh = step(s.z - 0.0002, texture(uShadowMap, s.xy).r);
  vB = (hgPhase(mu, 0.8) * 0.02 * sh * length(uSunCol) + 0.02 * length(uSkyAmb)) * smoothstep(1.0, 4.0, d) * (1.0 - smoothstep(18.0, 30.0, d));
  gl_PointSize = clamp(uPx * (0.6 + aSeed) / max(d, 0.1), 1.0, 9.0);
  gl_Position = projectionMatrix * mv;
}
`;
const MOTE_FRAG = /* glsl */`
uniform vec3 uSunCol;
varying float vB;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.0, length(c));
  gl_FragColor = vec4(normalize(uSunCol + 0.001) * vB * a, 1.0);
}
`;

// ------------------------------------------------------------------ setup
export function setup(ctx) {
  const { renderer, camera, controls, noise } = ctx;
  renderer.toneMapping = THREE.NoToneMapping;
  const rng = mulberry32(20261207);

  // ---------------- terrain height
  const zc = (x) => 150 * Math.sin(x * 0.0013 + 0.4) + 70 * Math.sin(x * 0.0034 + 1.3);
  const H = (x, z) => {
    const dz = z - zc(x);
    const v = 1 - Math.exp(-(dz * dz) / (430 * 430));
    let h = v * 240;
    h += noise.ridged2D(x * 0.00105 + 3.1, z * 0.00105 - 1.7, 5) * 190 * (0.25 + 0.9 * v);
    h += noise.fbm2D(x * 0.0042 + 11, z * 0.0042 - 5, 4) * 34;
    h += noise.fbm2D(x * 0.018, z * 0.018, 2) * 3.5;
    const far = sstep(800, 3200, Math.abs(dz));
    h += far * (250 + 240 * noise.fbm2D(x * 0.0005 + 7, z * 0.0005 - 2, 4)) + far * noise.ridged2D(x * 0.0021 - 4, z * 0.0021 + 9, 4) * 70;
    return h;
  };
  let floorY = 0;
  { let s = 0, n = 0; for (let x = -2000; x <= 2000; x += 50) { s += H(x, zc(x)); n++; } floorY = s / n; }

  // ---------------- vistas
  const VISTA_DEFS = [
    { name: 'Ridge Overlook', c: [-450, -820, 70, 'abs'], t: [480, 430, 90], fov: 23 },
    { name: 'Into the Mist', c: [-640, 0, 5, 'valley'], t: [-330, 40, 30, 'valley'], fov: 58, clear: true },
    { name: 'Sea of Clouds', c: [0, -300, 260, 'mist'], t: [700, 260, 0, 'mist'], fov: 46 },
    { name: 'Above the Fog', c: [-120, -330, 75, 'valley'], t: [500, 60, 20, 'floor'], fov: 34 },
    { name: 'Long Valley', c: [-1350, -160, 70, 'valley'], t: [300, 0, 40, 'floor'], fov: 38 },
    { name: 'Treetop Glide', c: [520, 300, 70, 'valley'], t: [940, 160, 40, 'valley'], fov: 50 },
  ];
  const resolvePt = (x, dz, off, mode, mistTop) => {
    const z = (mode === 'abs' ? zc(x) + dz : zc(x) + dz);
    let y;
    if (mode === 'mist') y = floorY + mistTop + off;
    else if (mode === 'floor') y = floorY + off;
    else y = H(x, z) + off;
    return new THREE.Vector3(x, y, z);
  };
  const VISTAS = VISTA_DEFS.map((v) => ({
    name: v.name, fov: v.fov, clear: !!v.clear,
    pos: resolvePt(v.c[0], v.c[1], v.c[2], v.c[3], 88),
    target: resolvePt(v.t[0], v.t[1], v.t[2], v.t[3] || 'abs', 88),
  }));

  // ---------------- textures
  const noiseTex = makeNoise3D(64, 7);
  const needleTex = makeNeedleTexture(rng);

  // ---------------- trees
  const FOREST_R = 1800, OUTER_R = 4300, SP = 8.0, SP_OUT = 12.5;
  const trees = [];
  // inner forest (full LOD chain) + outer ring of larger, sparser firs that clothe the far ridges
  for (const [R0, R1, sp] of [[0, FOREST_R, SP], [FOREST_R, OUTER_R, SP_OUT]])
  for (let gx = -R1; gx <= R1; gx += sp) {
    for (let gz = -R1; gz <= R1; gz += sp) {
      const x = gx + (rng() - 0.5) * sp * 0.95, z = gz + (rng() - 0.5) * sp * 0.95;
      const r = Math.hypot(x, z);
      if (r > R1 || r < R0) continue;
      const dn = noise.fbm2D(x * 0.0034 + 40, z * 0.0034, 3);
      let p = sstep(-0.62, -0.38, dn) * (1 - sstep(OUTER_R - 500, OUTER_R, r));
      if (rng() > p * 0.94) continue;
      let near = false;
      for (const v of VISTAS) {
        const dxv = v.target.x - v.pos.x, dzv2 = v.target.z - v.pos.z;
        const L = Math.hypot(dxv, dzv2) || 1;
        const t = Math.max(0, Math.min(v.clear ? 160 : 0, ((x - v.pos.x) * dxv + (z - v.pos.z) * dzv2) / L));
        const d = Math.hypot(v.pos.x + dxv / L * t - x, v.pos.z + dzv2 / L * t - z);
        if (d < (v.clear ? 16 + t * 0.12 : 14)) near = true;
      }
      if (near) continue;
      const h = H(x, z);
      const dzv = z - zc(x);
      const valley = Math.exp(-(dzv * dzv) / (500 * 500));
      trees.push({
        x, y: h - 0.8, z,
        hgt: (22 + 22 * Math.pow(rng(), 1.4)) * (0.9 + 0.25 * valley) * (r > FOREST_R ? 1.25 : 1),
        w: 0.82 + 0.38 * rng(), rot: rng() * Math.PI * 2,
        tint: rng(), phase: rng(), bright: 0.62 + 0.7 * rng() * rng() + 0.15 * rng(),
        lx: (rng() - 0.5) * 0.05, lz: (rng() - 0.5) * 0.05,
      });
    }
  }
  const TSEG_ = 512, TS_ = 5200;
  const tMap = (u) => 0.25 * u + 0.75 * u * u * u;
  const tInv = (x) => { let lo = -1, hi = 1; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (tMap(m) < x) lo = m; else hi = m; } return (lo + hi) / 2; };
  const meshH = (x, z) => {
    const cell = (w) => { const u = tInv(w / TS_); const i = Math.min(TSEG_ - 1, Math.max(0, Math.floor((u + 1) / 2 * TSEG_))); const u0 = -1 + 2 * i / TSEG_, u1 = u0 + 2 / TSEG_; const w0 = TS_ * tMap(u0), w1 = TS_ * tMap(u1); return [w0, w1, (w - w0) / (w1 - w0)]; };
    const [x0, x1, fx] = cell(x), [z0, z1, fz] = cell(z);
    return lerp(lerp(H(x0, z0), H(x1, z0), fx), lerp(H(x0, z1), H(x1, z1), fx), fz);
  };
  for (const t of trees) t.y = meshH(t.x, t.z) - 0.6;
  const NT = trees.length;
  const treeMat = new Float32Array(NT * 16);
  const treeInst = new Float32Array(NT * 4);
  const treePos = new Float32Array(NT * 3);
  {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
    trees.forEach((t, i) => {
      e.set(t.lx, t.rot, t.lz);
      q.setFromEuler(e);
      s.set(t.hgt * t.w, t.hgt, t.hgt * t.w);
      p.set(t.x, t.y, t.z);
      m.compose(p, q, s);
      m.toArray(treeMat, i * 16);
      treeInst.set([t.tint, t.phase, t.hgt, t.bright], i * 4);
      treePos.set([t.x, t.y + t.hgt * 0.5, t.z], i * 3);
    });
  }

  // ---------------- world texture (height + canopy density)
  const WORLD_SIZE = 6000, WT = 512;
  const worldData = new Uint16Array(WT * WT * 4);
  {
    const canopy = new Float32Array(WT * WT);
    for (const t of trees) {
      const i = Math.floor((t.x / WORLD_SIZE + 0.5) * WT), j = Math.floor((t.z / WORLD_SIZE + 0.5) * WT);
      if (i >= 0 && j >= 0 && i < WT && j < WT) canopy[j * WT + i] += 1;
    }
    const tmp = new Float32Array(WT * WT);
    for (let pass = 0; pass < 2; pass++) {
      for (let j = 0; j < WT; j++) for (let i = 0; i < WT; i++) {
        let s = 0, n = 0;
        for (let d = -1; d <= 1; d++) { const ii = i + d; if (ii >= 0 && ii < WT) { s += canopy[j * WT + ii]; n++; } }
        tmp[j * WT + i] = s / n;
      }
      for (let j = 0; j < WT; j++) for (let i = 0; i < WT; i++) {
        let s = 0, n = 0;
        for (let d = -1; d <= 1; d++) { const jj = j + d; if (jj >= 0 && jj < WT) { s += tmp[jj * WT + i]; n++; } }
        canopy[j * WT + i] = s / n;
      }
    }
    const expected = (WORLD_SIZE / WT) ** 2 / (SP * SP) * 0.9;
    for (let j = 0; j < WT; j++) for (let i = 0; i < WT; i++) {
      const x = ((i + 0.5) / WT - 0.5) * WORLD_SIZE, z = ((j + 0.5) / WT - 0.5) * WORLD_SIZE;
      const o = (j * WT + i) * 4;
      worldData[o] = THREE.DataUtils.toHalfFloat(H(x, z));
      worldData[o + 1] = THREE.DataUtils.toHalfFloat(Math.min(1, canopy[j * WT + i] / expected));
      worldData[o + 2] = 0; worldData[o + 3] = THREE.DataUtils.toHalfFloat(1);
    }
  }
  const worldTex = new THREE.DataTexture(worldData, WT, WT, THREE.RGBAFormat, THREE.HalfFloatType);
  worldTex.minFilter = THREE.LinearFilter; worldTex.magFilter = THREE.LinearFilter;
  worldTex.wrapS = worldTex.wrapT = THREE.ClampToEdgeWrapping;
  worldTex.needsUpdate = true;

  // ---------------- shared uniforms
  const U = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0, 0.1, 1).normalize() },
    uSunCol: { value: new THREE.Color() },
    uSkyAmb: { value: new THREE.Color() },
    uGroundAmb: { value: new THREE.Color() },
    uCamPos: { value: new THREE.Vector3() },
    uShadowMap: { value: null },
    uShadowMat: { value: new THREE.Matrix4() },
    uShadowTexel: { value: 1 / 2048 },
    uNoise: { value: noiseTex },
    uWorld: { value: worldTex },
    uWindDir: { value: new THREE.Vector2(0.86, 0.5).normalize() },
    uGust: { value: 0 },
  };

  // ---------------- materials
  const makeTreeMat = (defines, tex) => {
    const m = new THREE.ShaderMaterial({
      uniforms: { ...U, uTex: { value: tex }, uTexN: { value: null }, uLodCam: { value: new THREE.Vector3() }, uLod: { value: new THREE.Vector4() } },
      vertexShader: TREE_VERT, fragmentShader: TREE_FRAG, defines, side: THREE.DoubleSide,
    });
    m.uniforms.uLodCam = { value: U.uCamPos.value };
    return m;
  };
  const HI_R = 95, HI_F = 12, MID_R = 285, MID_F = 25;

  const world = new THREE.Scene();
  const shadowScene = new THREE.Scene();

  const hiGeo = buildTree(rng, { whorls: 30, k: 8, cross: true, segs: 2, width: 0.95, trunkSides: 8, core: 10, coreR: 0.5 });
  const midGeo = buildTree(mulberry32(99), { whorls: 15, k: 6, cross: false, segs: 1, width: 1.1, trunkSides: 0, core: 7, coreR: 0.55 });
  const farGeo = buildImpostor();

  const HI_CAP = 6000, MID_CAP = 40000;
  const hiInst = new THREE.InstancedBufferAttribute(new Float32Array(HI_CAP * 4), 4);
  const midInst = new THREE.InstancedBufferAttribute(new Float32Array(MID_CAP * 4), 4);
  const farInst = new THREE.InstancedBufferAttribute(new Float32Array(NT * 4), 4);
  hiGeo.setAttribute('aInst', hiInst);
  midGeo.setAttribute('aInst', midInst);
  farGeo.setAttribute('aInst', farInst);

  // bake impostor texture from the hi tree
  const bakeRT = new THREE.WebGLRenderTarget(1024, 512, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, samples: 0 });
  const bakeNRT = new THREE.WebGLRenderTarget(1024, 512, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, samples: 0 });
  {
    hiInst.array.set([0.5, 0, 30, 1], 0);
    const bakeMat = makeTreeMat({ BAKE: '' }, needleTex);
    const bakeNMat = makeTreeMat({ BAKE: '', BAKE_N: '' }, needleTex);
    const bm = new THREE.InstancedMesh(hiGeo, bakeMat, 1);
    bm.setMatrixAt(0, new THREE.Matrix4());
    bm.frustumCulled = false;
    const bs = new THREE.Scene(); bs.add(bm);
    const bc = new THREE.OrthographicCamera(-IMP_W, IMP_W, IMP_T, IMP_B, 0.1, 10);
    const prevCC = new THREE.Color(); renderer.getClearColor(prevCC); const prevCA = renderer.getClearAlpha();
    renderer.setClearColor(new THREE.Color(0.02, 0.04, 0.03), 0);
    for (const [rt, mat, cc] of [[bakeRT, bakeMat, new THREE.Color(0.02, 0.04, 0.03)], [bakeNRT, bakeNMat, new THREE.Color(0.5, 0.75, 0.5)]]) {
      bm.material = mat;
      renderer.setClearColor(cc, 0);
      rt.scissorTest = true;
      for (let k = 0; k < 4; k++) {
        rt.viewport.set(k * 256, 0, 256, 512);
        rt.scissor.set(k * 256, 0, 256, 512);
        renderer.setRenderTarget(rt);
        renderer.clear();
        const a = k * Math.PI / 2;
        bc.position.set(Math.sin(a) * 5, 0, Math.cos(a) * 5); bc.lookAt(0, bc.position.y, 0);
        renderer.render(bs, bc);
      }
      rt.scissorTest = false;
      rt.viewport.set(0, 0, 1024, 512); rt.scissor.set(0, 0, 1024, 512);
    }
    bakeNMat.dispose();
    renderer.setRenderTarget(null);
    renderer.setClearColor(prevCC, prevCA);
    bakeMat.dispose();
  }

  const hiMat = makeTreeMat({}, needleTex);
  hiMat.uniforms.uLod.value.set(0, 0, HI_R - HI_F, HI_R);
  const midMat = makeTreeMat({}, needleTex);
  midMat.uniforms.uLod.value.set(HI_R - HI_F, HI_R, MID_R - MID_F, MID_R);
  const farMat = makeTreeMat({ FAR: '' }, bakeRT.texture);
  farMat.uniforms.uLod.value.set(MID_R - MID_F, MID_R, 0, 0);
  farMat.uniforms.uTexN.value = bakeNRT.texture;
  for (const m of [hiMat, midMat, farMat]) m.alphaToCoverage = true;
  const shadowMats = [hiMat, midMat, farMat].map((m, i) => {
    const s = makeTreeMat({ SHADOW: '', ...(i === 2 ? { FAR: '' } : {}) }, i === 2 ? bakeRT.texture : needleTex);
    s.uniforms.uLod = m.uniforms.uLod;
    return s;
  });

  const hiMesh = new THREE.InstancedMesh(hiGeo, hiMat, HI_CAP);
  const midMesh = new THREE.InstancedMesh(midGeo, midMat, MID_CAP);
  const farMesh = new THREE.InstancedMesh(farGeo, farMat, NT);
  hiMesh.count = 0; midMesh.count = 0; farMesh.count = 0;
  const treeMeshes = [hiMesh, midMesh, farMesh];
  const shadowTreeMeshes = treeMeshes.map((m, i) => {
    const s = new THREE.InstancedMesh(m.geometry, shadowMats[i], 1);
    s.instanceMatrix = m.instanceMatrix;
    s.count = m.count;
    s.frustumCulled = false;
    shadowScene.add(s);
    return s;
  });
  treeMeshes.forEach((m, i) => { m.frustumCulled = false; m.renderOrder = i; world.add(m); });

  // terrain with grid densified around the centre
  const TSEG = 512, TS = 5200;
  const tGeo = new THREE.PlaneGeometry(2, 2, TSEG, TSEG);
  tGeo.rotateX(-Math.PI / 2);
  {
    const p = tGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i), v = p.getZ(i);
      const x = TS * tMap(u), z = TS * tMap(v);
      p.setXYZ(i, x, H(x, z), z);
    }
    tGeo.computeVertexNormals();
    tGeo.computeBoundingSphere();
  }
  const terrainMat = new THREE.ShaderMaterial({
    uniforms: { ...U, uWorldSize: { value: WORLD_SIZE }, uForestR: { value: FOREST_R } },
    vertexShader: TERRAIN_VERT, fragmentShader: TERRAIN_FRAG,
  });
  const terrain = new THREE.Mesh(tGeo, terrainMat);
  terrain.frustumCulled = false;
  terrain.renderOrder = 5; // after trees so early-z rejects hidden ground
  world.add(terrain);
  const terrainShadow = new THREE.Mesh(tGeo, new THREE.ShaderMaterial({
    uniforms: { ...U, uWorldSize: { value: WORLD_SIZE }, uForestR: { value: FOREST_R } },
    vertexShader: TERRAIN_VERT, fragmentShader: TERRAIN_FRAG, defines: { SHADOW: '' }, side: THREE.DoubleSide,
  }));
  terrainShadow.frustumCulled = false;
  shadowScene.add(terrainShadow);

  // birds
  const NB = 22;
  const birdGeo = new THREE.BufferGeometry();
  {
    const P = [
      0, 0, 0.45, -0.06, 0, -0.1, 0.06, 0, -0.1, 0, 0, -0.45,  // body
      -0.06, 0, 0.12, -0.8, 0, -0.08, -0.06, 0, -0.14, -0.85, 0, -0.22, // left wing
      0.06, 0, 0.12, 0.8, 0, -0.08, 0.06, 0, -0.14, 0.85, 0, -0.22, // right wing
    ];
    const Wg = [0, 0, 0, 0, 0.2, 1, 0.2, 1, 0.2, 1, 0.2, 1];
    birdGeo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    birdGeo.setAttribute('aWing', new THREE.Float32BufferAttribute(Wg, 1));
    birdGeo.setIndex([0, 1, 2, 1, 3, 2, 4, 5, 6, 5, 7, 6, 8, 10, 9, 9, 10, 11]);
    const ph = new Float32Array(NB); for (let i = 0; i < NB; i++) ph[i] = rng();
    birdGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(ph, 1));
  }
  const birdMat = new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uSkyAmb: U.uSkyAmb }, vertexShader: BIRD_VERT, fragmentShader: BIRD_FRAG, side: THREE.DoubleSide });
  const birds = new THREE.InstancedMesh(birdGeo, birdMat, NB);
  birds.frustumCulled = false;
  birds.visible = false;
  world.add(birds);
  const flock = { active: false, t: 0, origin: new THREE.Vector3(), dir: new THREE.Vector3(), offs: [] };
  for (let i = 0; i < NB; i++) flock.offs.push(new THREE.Vector3((rng() - 0.5) * 40, (rng() - 0.5) * 12, (rng() - 0.5) * 30));

  // motes
  const NM = 1600;
  const moteGeo = new THREE.BufferGeometry();
  {
    const P = new Float32Array(NM * 3), S = new Float32Array(NM);
    for (let i = 0; i < NM; i++) { P[i * 3] = rng() * 60; P[i * 3 + 1] = rng() * 60; P[i * 3 + 2] = rng() * 60; S[i] = rng(); }
    moteGeo.setAttribute('position', new THREE.BufferAttribute(P, 3));
    moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(S, 1));
  }
  const moteMat = new THREE.ShaderMaterial({
    uniforms: { ...U, uPx: { value: 400 } }, vertexShader: MOTE_VERT, fragmentShader: MOTE_FRAG,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  world.add(motes);

  // ---------------- render targets
  const shadowSize = 2048;
  const shadowRT = new THREE.WebGLRenderTarget(shadowSize, shadowSize, {
    format: THREE.RedFormat, depthBuffer: true,
    depthTexture: new THREE.DepthTexture(shadowSize, shadowSize, THREE.FloatType),
  });
  shadowRT.depthTexture.minFilter = THREE.NearestFilter;
  shadowRT.depthTexture.magFilter = THREE.NearestFilter;
  U.uShadowMap.value = shadowRT.depthTexture;
  U.uShadowTexel.value = 1 / shadowSize;
  const shadowCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 10, 8000);

  const hdrOpts = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
  const sceneRT = new THREE.WebGLRenderTarget(4, 4, { ...hdrOpts, depthBuffer: true, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
  sceneRT.depthTexture.minFilter = THREE.NearestFilter;
  sceneRT.depthTexture.magFilter = THREE.NearestFilter;
  const fogRT = new THREE.WebGLRenderTarget(4, 4, hdrOpts);
  const histRT = [new THREE.WebGLRenderTarget(4, 4, hdrOpts), new THREE.WebGLRenderTarget(4, 4, hdrOpts)];
  const hdrRT = new THREE.WebGLRenderTarget(4, 4, hdrOpts);
  const BL = 6;
  const bloomRT = [];
  for (let i = 0; i < BL; i++) bloomRT.push(new THREE.WebGLRenderTarget(4, 4, hdrOpts));

  // ---------------- fullscreen passes
  const fsScene = new THREE.Scene();
  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
  fsQuad.frustumCulled = false;
  fsScene.add(fsQuad);
  const camUniforms = { uDepth: { value: sceneRT.depthTexture }, uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uNear: { value: 0.5 }, uFar: { value: 14000 } };
  const passMat = (frag, extra) => new THREE.ShaderMaterial({ uniforms: { ...U, ...camUniforms, ...extra }, vertexShader: FS_VERT, fragmentShader: frag, depthTest: false, depthWrite: false });
  const fogMat = passMat(FOG_FRAG, {
    uFrame: { value: 0 }, uMistLow: { value: new THREE.Color() }, uMistHi: { value: new THREE.Color() },
    uMistDensity: { value: 0.02 }, uMistTopY: { value: floorY + 88 }, uFloorY: { value: floorY },
    uUpperY: { value: floorY + 260 }, uUpperD: { value: 1 }, uMistOff: { value: new THREE.Vector3() }, uWorldSize: { value: WORLD_SIZE },
  });
  const taaMat = passMat(TAA_FRAG, { uCur: { value: fogRT.texture }, uHist: { value: null }, uPrevVP: { value: new THREE.Matrix4() }, uTexel: { value: new THREE.Vector2() }, uHistW: { value: 0 } });
  const resolveMat = passMat(RESOLVE_FRAG, {
    uScene: { value: sceneRT.texture }, uFog: { value: null }, uFogSize: { value: new THREE.Vector2() },
    uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() },
    uCloudLit: { value: new THREE.Color() }, uCloudDark: { value: new THREE.Color() }, uCloud: { value: 0.5 },
    uDisk: { value: 1 }, uMoon: { value: 0 }, uStars: { value: 0 }, uHazeCol: { value: new THREE.Color() }, uHazeLow: { value: new THREE.Color() },
    uHazeD: { value: 0.0004 }, uHazeY0: { value: floorY }, uCloudOff: { value: new THREE.Vector2() },
  });
  const downMat = new THREE.ShaderMaterial({ uniforms: { uSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 }, uThresh: { value: 1.4 } }, vertexShader: FS_VERT, fragmentShader: BLOOM_DOWN, depthTest: false, depthWrite: false });
  const upMat = new THREE.ShaderMaterial({ uniforms: { uSrc: { value: null }, uTexel: { value: new THREE.Vector2() } }, vertexShader: FS_VERT, fragmentShader: BLOOM_UP, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, transparent: true });
  const finalMat = new THREE.ShaderMaterial({
    uniforms: {
      uHDR: { value: hdrRT.texture }, uBloom: { value: bloomRT[0].texture }, uBloomK: { value: 0.05 }, uExposure: { value: 1 },
      uSat: { value: 1 }, uContrast: { value: 0.1 }, uLift: { value: new THREE.Color() }, uTime: U.uTime,
      uRes: { value: new THREE.Vector2() }, uSrcTexel: { value: new THREE.Vector2() },
    },
    vertexShader: FS_VERT, fragmentShader: FINAL_FRAG, depthTest: false, depthWrite: false,
  });
  const display = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), finalMat);
  display.frustumCulled = false;
  display.renderOrder = 1e6;
  ctx.scene.add(display);

  const runPass = (mat, target, clear = true) => {
    fsQuad.material = mat;
    renderer.setRenderTarget(target);
    const ac = renderer.autoClear;
    renderer.autoClear = clear;
    renderer.render(fsScene, fsCam);
    renderer.autoClear = ac;
  };

  // ---------------- camera
  const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 14000);
  let vistaIdx = 0;
  const v0 = VISTAS[0];
  camera.fov = v0.fov;
  camera.position.copy(v0.pos);
  camera.updateProjectionMatrix();
  controls.target.copy(v0.target);
  controls.update();

  // ---------------- state
  const mood = cloneMood(PMOODS[0]);
  const moodTarget = cloneMood(PMOODS[0]);
  let lockedMood = -1;
  const CYCLE_PER_MOOD = 80, HOLD = 0.55;
  const mistLevels = [1, 1.6, 0.55];
  const mistNames = ['Normal', 'Thick', 'Light'];
  let mistLevel = 0, mistMul = 1;
  let gust = 0;
  const mistOff = new THREE.Vector3();
  const cloudOff = new THREE.Vector2();
  let tour = false, tourTimer = 0;
  let glide = null;
  let nextBirds = 25 + rng() * 40;
  let frame = 0;
  let renderScale = 1;
  let dtEma = 1 / 60, slowT = 0, fastT = 0;
  const lastLodPos = new THREE.Vector3(1e9, 0, 0);
  const prevVP = new THREE.Matrix4();
  let histIdx = 0, histValid = false;
  const size = new THREE.Vector2();
  let curW = 0, curH = 0;

  const MAX_PIX = 1536 * 864;
  function resize(W, Hh) {
    const s = Math.min(1, Math.sqrt(MAX_PIX / (W * Hh))) * renderScale * (DBG.scale || 1);
    const w = Math.max(64, Math.round(W * s)), h = Math.max(64, Math.round(Hh * s));
    sceneRT.setSize(w, h);
    hdrRT.setSize(w, h);
    const fw = Math.ceil(w / 2), fh = Math.ceil(h / 2);
    fogRT.setSize(fw, fh);
    histRT[0].setSize(fw, fh); histRT[1].setSize(fw, fh);
    let bw = Math.ceil(w / 2), bh = Math.ceil(h / 2);
    for (let i = 0; i < BL; i++) { bloomRT[i].setSize(Math.max(2, bw), Math.max(2, bh)); bw = Math.ceil(bw / 2); bh = Math.ceil(bh / 2); }
    resolveMat.uniforms.uFogSize.value.set(fw, fh);
    taaMat.uniforms.uTexel.value.set(1 / fw, 1 / fh);
    finalMat.uniforms.uRes.value.set(W, Hh);
    finalMat.uniforms.uSrcTexel.value.set(1 / w, 1 / h);
    moteMat.uniforms.uPx.value = h * 0.9;
    histValid = false;
    curW = W; curH = Hh;
  }

  const frustum = new THREE.Frustum();
  const projView = new THREE.Matrix4();
  const lastLodQuat = new THREE.Quaternion();
  let lastLodFov = 0;
  function rebuildLOD(cp) {
    let nh = 0, nm = 0, nf = 0;
    projView.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projView);
    const pl = frustum.planes;
    const hiR = HI_R + 20, midLo = Math.max(0, HI_R - HI_F - 20), midR = MID_R + 30, farLo = MID_R - MID_F - 30;
    const hA = hiMesh.instanceMatrix.array, mA = midMesh.instanceMatrix.array, fA = farMesh.instanceMatrix.array;
    const hI = hiInst.array, mI = midInst.array, fI = farInst.array;
    for (let i = 0; i < NT; i++) {
      const x = treePos[i * 3], y = treePos[i * 3 + 1], z = treePos[i * 3 + 2];
      const rad = treeInst[i * 4 + 2] * 0.65 + 12;
      let inside = true;
      for (let k = 0; k < 6; k++) { const P = pl[k]; if (P.normal.x * x + P.normal.y * y + P.normal.z * z + P.constant < -rad) { inside = false; break; } }
      if (!inside) continue;
      const dx = x - cp.x, dy = y - cp.y, dz = z - cp.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const mo = i * 16, io = i * 4;
      if (d < hiR && nh < HI_CAP) { hA.set(treeMat.subarray(mo, mo + 16), nh * 16); hI.set(treeInst.subarray(io, io + 4), nh * 4); nh++; }
      if (d > midLo && d < midR && nm < MID_CAP) { mA.set(treeMat.subarray(mo, mo + 16), nm * 16); mI.set(treeInst.subarray(io, io + 4), nm * 4); nm++; }
      if (d > farLo) { fA.set(treeMat.subarray(mo, mo + 16), nf * 16); fI.set(treeInst.subarray(io, io + 4), nf * 4); nf++; }
    }
    hiMesh.count = nh; midMesh.count = nm; farMesh.count = nf;
    shadowTreeMeshes[0].count = nh; shadowTreeMeshes[1].count = nm; shadowTreeMeshes[2].count = nf;
    for (const m of treeMeshes) m.instanceMatrix.needsUpdate = true;
    hiInst.needsUpdate = true; midInst.needsUpdate = true; farInst.needsUpdate = true;
    lastLodPos.copy(cp); lastLodQuat.copy(cam.quaternion); lastLodFov = cam.fov;
  }

  function spawnBirds(from) {
    const fwd = new THREE.Vector3(); cam.getWorldDirection(fwd);
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    const side = rng() < 0.5 ? -1 : 1;
    const dist = 160 + rng() * 140;
    const center = cam.position.clone().addScaledVector(fwd, dist);
    if (from) center.copy(from).add(new THREE.Vector3(0, 25, 0));
    else center.addScaledVector(right, -side * dist * 0.75);
    center.y = Math.max(center.y, H(center.x, center.z) + 45, floorY + mood.mistTop + 30);
    flock.origin.copy(center);
    flock.dir.copy(right).multiplyScalar(side).addScaledVector(fwd, (rng() - 0.5) * 0.6).normalize();
    flock.dir.y = 0.04;
    flock.t = 0; flock.active = true; birds.visible = true;
  }
  const dummy = new THREE.Object3D();
  function updateBirds(dt, el) {
    if (!flock.active) return;
    flock.t += dt;
    const sp = 15;
    for (let i = 0; i < NB; i++) {
      const o = flock.offs[i];
      const lag = o.z * 0.05;
      const tt = Math.max(0, flock.t - lag);
      dummy.position.copy(flock.origin).addScaledVector(flock.dir, tt * sp)
        .add(new THREE.Vector3(o.x + Math.sin(el * 0.7 + i) * 4, o.y + Math.sin(el * 0.9 + i * 2.1) * 2.5, o.z));
      dummy.lookAt(dummy.position.clone().add(flock.dir));
      dummy.scale.setScalar(1.25 + (i % 5) * 0.08);
      dummy.updateMatrix();
      birds.setMatrixAt(i, dummy.matrix);
    }
    birds.instanceMatrix.needsUpdate = true;
    if (flock.t > 70) { flock.active = false; birds.visible = false; }
  }

  // ---------------- controls / events
  const selectMood = (i) => {
    lockedMood = i;
    ctx.toast?.(i < 0 ? 'Light: cycling through the day' : `Light: ${PMOODS[i].name}`);
  };
  const goVista = (i) => {
    vistaIdx = ((i % VISTAS.length) + VISTAS.length) % VISTAS.length;
    const v = VISTAS[vistaIdx];
    glide = { pos: v.pos.clone(), target: v.target.clone(), fov: v.fov, p0: camera.position.clone(), t0: controls.target.clone(), f0: camera.fov, t: 0 };
    ctx.toast?.(`Vista ${vistaIdx + 1}/${VISTAS.length}: ${v.name}`);
  };
  const cycleMist = () => {
    mistLevel = (mistLevel + 1) % mistLevels.length;
    ctx.toast?.(`Mist: ${mistNames[mistLevel]}`);
  };
  const doGust = () => { gust = 1; ctx.toast?.('Wind gust'); };
  ctx.onKey?.((key) => {
    const k = String(key).toLowerCase();
    if (k >= '1' && k <= '7' && k.length === 1) selectMood(+k - 1);
    else if (k === 'c') selectMood(-1);
    else if (k === 'v') goVista(vistaIdx + 1);
    else if (k === 't') { tour = !tour; tourTimer = 0; ctx.toast?.(tour ? 'Auto tour on' : 'Auto tour off'); }
    else if (k === 'm') cycleMist();
    else if (k === 'b') spawnBirds(null);
    else if (k === ' ' || k === 'space') doGust();
  });
  ctx.onClick?.(({ raycaster }) => {
    if (!raycaster) return;
    const r = raycaster.ray;
    for (let t = 5; t < 6000; t += 8) {
      const p = r.at(t, new THREE.Vector3());
      if (p.y < H(p.x, p.z)) { spawnBirds(p); return; }
    }
  });
  const DBG = { fog: 1, shadow: 1, trees: 1, terrain: 1, scale: 1 };
  ctx.onEvent?.((name, payload) => {
    if (name === 'dbg') { Object.assign(DBG, payload || {}); curW = 0; return; }
    const idx = payload && typeof payload.index === 'number' ? payload.index : null;
    if (name === 'mood') selectMood(idx === null ? -1 : Math.max(-1, Math.min(PMOODS.length - 1, idx)));
    else if (name === 'vista' && idx !== null) goVista(idx);
    else if (name === 'mist') { if (payload && typeof payload.value === 'number') mistMul = payload.value; else cycleMist(); }
    else if (name === 'gust') doGust();
    else if (name === 'birds') spawnBirds(null);
    else if (name === 'tour') tour = !!(payload && payload.on);
  });

  // ---------------- per-frame
  const sunDir = new THREE.Vector3();
  const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();
  const lightR = new THREE.Vector3(), lightU = new THREE.Vector3();
  const biasM = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const vpM = new THREE.Matrix4();
  const S_BOX = 1000;
  let lastShadowFrame = -1e9;
  const lastShadowCenter = new THREE.Vector3(1e9, 0, 0), lastShadowSun = new THREE.Vector3();

  const ptr = new THREE.Vector2();
  const parOff = new THREE.Vector3(), parAxis = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0);
  ctx.onTick(({ dt, elapsed, pointer, interactive }) => {
    dt = Math.min(dt || 0.016, 0.1);
    frame++;
    U.uTime.value = elapsed;

    // --- adaptive resolution
    dtEma = lerp(dtEma, dt, 0.05);
    if (dtEma > 1 / 22) { slowT += dt; fastT = 0; } else if (dtEma < 1 / 28) { fastT += dt; slowT = 0; } else { slowT = 0; fastT = 0; }
    renderer.getDrawingBufferSize(size);
    let needResize = size.x !== curW || size.y !== curH;
    if (slowT > 4 && renderScale > 0.6) { renderScale *= 0.9; slowT = 0; needResize = true; }
    if (false) { renderScale = Math.min(1, renderScale * 1.06); fastT = 0; needResize = true; }
    if (needResize) resize(size.x, size.y);

    // --- mood timeline
    if (lockedMood >= 0) {
      mixMoodInto(moodTarget, PMOODS[lockedMood], PMOODS[lockedMood], 0);
    } else {
      const tl = elapsed / CYCLE_PER_MOOD;
      const i = Math.floor(tl) % PMOODS.length;
      const f = tl - Math.floor(tl);
      const w = sstep(HOLD, 1, f);
      mixMoodInto(moodTarget, PMOODS[i], PMOODS[(i + 1) % PMOODS.length], w);
    }
    approachMood(mood, moodTarget, frame < 3 ? 1 : 1 - Math.exp(-dt / 2.5));
    mistMul = lerp(mistMul, mistLevels[mistLevel], 1 - Math.exp(-dt / 3));

    const el = THREE.MathUtils.degToRad(mood.el), az = THREE.MathUtils.degToRad(mood.az);
    sunDir.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)).normalize();
    U.uSunDir.value.copy(sunDir);
    const sunFade = sstep(-0.06, 0.03, sunDir.y);
    U.uSunCol.value.copy(mood.sun).multiplyScalar(mood.moon > 0.5 ? 1 : lerp(0.15, 1, sunFade));
    U.uSkyAmb.value.copy(mood.ambSky);
    U.uGroundAmb.value.copy(mood.ambGround);

    // --- wind & mist motion
    gust = Math.max(0, gust - dt * 0.12);
    U.uGust.value = gust;
    const wd = U.uWindDir.value;
    const windSpeed = 3.2 + gust * 14;
    mistOff.x -= wd.x * windSpeed * dt; mistOff.z -= wd.y * windSpeed * dt;
    mistOff.y -= dt * 0.25;
    cloudOff.x -= wd.x * dt * 0.0018 * (1 + gust * 3); cloudOff.y -= wd.y * dt * 0.0018 * (1 + gust * 3);

    // --- camera glide / tour
    if (tour) { tourTimer += dt; if (tourTimer > 75) { tourTimer = 0; goVista(vistaIdx + 1); } }
    if (glide && pointer && pointer.down) glide = null; // user grabbed the camera
    if (glide) {
      glide.t = Math.min(1, glide.t + dt / 4.0);
      const e = glide.t * glide.t * glide.t * (glide.t * (glide.t * 6 - 15) + 10);
      camera.position.lerpVectors(glide.p0, glide.pos, e);
      controls.target.lerpVectors(glide.t0, glide.target, e);
      camera.fov = lerp(glide.f0, glide.fov, e);
      camera.updateProjectionMatrix();
      controls.update();
      if (glide.t >= 1) glide = null;
    }

    // --- render camera
    camera.updateMatrixWorld();
    cam.position.copy(camera.position);
    cam.quaternion.copy(camera.quaternion);
    cam.fov = camera.fov;
    cam.aspect = sceneRT.width / sceneRT.height;
    cam.near = 0.5; cam.far = 14000;
    // cursor parallax: the engine's rig never reaches this off-screen render, so orbit the view ourselves
    let nx = 0, ny = 0;
    if (pointer && !(interactive ?? ctx.interactive)) {
      if (Number.isFinite(pointer.nx) && Number.isFinite(pointer.ny)) { nx = pointer.nx; ny = pointer.ny; }
      else if (Number.isFinite(pointer.x) && Number.isFinite(pointer.y) && Math.abs(pointer.x) <= 1.5) { nx = pointer.x; ny = pointer.y; }
    }
    const pk = 1 - Math.exp(-dt * 2.2);
    ptr.x += (THREE.MathUtils.clamp(nx, -1, 1) - ptr.x) * pk;
    ptr.y += (THREE.MathUtils.clamp(ny, -1, 1) - ptr.y) * pk;
    if (Math.abs(ptr.x) + Math.abs(ptr.y) > 1e-4) {
      parOff.subVectors(cam.position, controls.target);
      parOff.applyAxisAngle(UPV, -ptr.x * 0.018);
      parAxis.crossVectors(parOff, UPV).normalize();
      parOff.applyAxisAngle(parAxis, -ptr.y * 0.009);
      cam.position.copy(controls.target).add(parOff);
      cam.up.set(0, 1, 0);
      cam.lookAt(controls.target);
    }
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    U.uCamPos.value.copy(cam.position);

    if (cam.position.distanceTo(lastLodPos) > 15 || cam.quaternion.angleTo(lastLodQuat) > 0.04 || Math.abs(cam.fov - lastLodFov) > 1) rebuildLOD(cam.position);

    // --- birds
    nextBirds -= dt;
    if (nextBirds < 0 && !flock.active) { spawnBirds(null); nextBirds = 80 + rng() * 120; }
    updateBirds(dt, elapsed);

    // --- shadow map
    const fwd = cam.getWorldDirection(tmpV);
    const center = tmpV2.copy(cam.position).addScaledVector(fwd.setY(0).normalize(), S_BOX * 0.38);
    center.y = H(center.x, center.z);
    const upRef = Math.abs(sunDir.y) > 0.95 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    lightR.crossVectors(upRef, sunDir).normalize();
    lightU.crossVectors(sunDir, lightR).normalize();
    const texel = S_BOX / shadowSize;
    const cr = Math.round(center.dot(lightR) / texel) * texel, cu = Math.round(center.dot(lightU) / texel) * texel, cd = center.dot(sunDir);
    center.copy(lightR).multiplyScalar(cr).addScaledVector(lightU, cu).addScaledVector(sunDir, cd);
    shadowCam.left = -S_BOX / 2; shadowCam.right = S_BOX / 2; shadowCam.top = S_BOX / 2; shadowCam.bottom = -S_BOX / 2;
    shadowCam.near = 10; shadowCam.far = 7000;
    shadowCam.up.copy(upRef);
    shadowCam.position.copy(center).addScaledVector(sunDir, 3500);
    shadowCam.lookAt(center);
    shadowCam.updateProjectionMatrix();
    shadowCam.updateMatrixWorld();
    const lightUp = sunDir.y > -0.05;
    const shadowDirty = frame - lastShadowFrame > 150 || center.distanceTo(lastShadowCenter) > 40 || sunDir.angleTo(lastShadowSun) > 0.004;
    treeMeshes.forEach((m, i) => { m.visible = !!DBG.trees && DBG['t' + i] !== 0; });
    terrain.visible = !!DBG.terrain;
    if (lightUp && DBG.shadow && shadowDirty) {
      lastShadowFrame = frame; lastShadowCenter.copy(center); lastShadowSun.copy(sunDir);
      U.uShadowMat.value.copy(biasM).multiply(shadowCam.projectionMatrix).multiply(shadowCam.matrixWorldInverse);
      renderer.setRenderTarget(shadowRT);
      renderer.setClearColor(0xffffff, 1);
      renderer.clear();
      renderer.render(shadowScene, shadowCam);
    }

    // --- forest pass
    renderer.setRenderTarget(sceneRT);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.render(world, cam);

    // --- camera uniforms for screen passes
    camUniforms.uInvProj.value.copy(cam.projectionMatrixInverse);
    camUniforms.uCamWorld.value.copy(cam.matrixWorld);
    camUniforms.uNear.value = cam.near; camUniforms.uFar.value = cam.far;

    // --- volumetric mist
    const fu = fogMat.uniforms;
    fu.uFrame.value = frame % 64;
    fu.uMistLow.value.copy(mood.mistLow);
    fu.uMistHi.value.copy(mood.mistHi);
    fu.uMistDensity.value = 0.010 * mood.mist * mistMul;
    fu.uMistTopY.value = floorY + mood.mistTop * (0.75 + 0.25 * mistMul) + Math.sin(elapsed * 0.021) * 14;
    fu.uUpperY.value = floorY + 430 + Math.sin(elapsed * 0.013 + 1) * 30;
    fu.uUpperD.value = mood.upper * Math.min(1.4, mistMul);
    fu.uMistOff.value.copy(mistOff);
    if (DBG.fog) runPass(fogMat, fogRT); else { renderer.setRenderTarget(fogRT); renderer.setClearColor(0x000000, 1); renderer.clear(); }

    vpM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    taaMat.uniforms.uHist.value = histRT[histIdx].texture;
    taaMat.uniforms.uPrevVP.value.copy(prevVP);
    taaMat.uniforms.uHistW.value = histValid ? (glide ? 0.55 : 0.88) : 0;
    runPass(taaMat, histRT[1 - histIdx]);
    histIdx = 1 - histIdx;
    histValid = true;
    prevVP.copy(vpM);

    // --- resolve: sky + mist + aerial perspective
    const ru = resolveMat.uniforms;
    ru.uFog.value = histRT[histIdx].texture;
    ru.uZen.value.copy(mood.zen); ru.uHor.value.copy(mood.hor); ru.uGlow.value.copy(mood.glow);
    ru.uCloudLit.value.copy(mood.cloudLit); ru.uCloudDark.value.copy(mood.cloudDark);
    ru.uCloud.value = mood.cloud; ru.uDisk.value = mood.disk; ru.uMoon.value = mood.moon; ru.uStars.value = mood.stars;
    ru.uHazeCol.value.copy(mood.haze); ru.uHazeLow.value.copy(mood.mistLow).lerp(mood.ambSky, 0.3).multiplyScalar(0.72); ru.uHazeD.value = mood.hazeD * (0.7 + 0.3 * mistMul);
    ru.uCloudOff.value.copy(cloudOff);
    runPass(resolveMat, hdrRT);

    // --- bloom
    let src = hdrRT;
    const bloomOn = mood.bloom > 0.005;
    for (let i = 0; i < (bloomOn ? BL : 0); i++) {
      downMat.uniforms.uSrc.value = src.texture;
      downMat.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
      downMat.uniforms.uFirst.value = i === 0 ? 1 : 0;
      runPass(downMat, bloomRT[i]);
      src = bloomRT[i];
    }
    for (let i = bloomOn ? BL - 2 : -1; i >= 0; i--) {
      upMat.uniforms.uSrc.value = bloomRT[i + 1].texture;
      upMat.uniforms.uTexel.value.set(1 / bloomRT[i + 1].width, 1 / bloomRT[i + 1].height);
      runPass(upMat, bloomRT[i], false);
    }
    renderer.setRenderTarget(null);

    // --- grade
    const fm = finalMat.uniforms;
    fm.uBloomK.value = mood.bloom;
    fm.uExposure.value = mood.exposure;
    fm.uSat.value = mood.sat;
    fm.uContrast.value = mood.contrast;
    fm.uLift.value.copy(mood.lift);
  });
}
