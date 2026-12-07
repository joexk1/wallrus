// Singularity — a serene, sacred-geometry black hole rendered through an ASCII lens.
//
//   1. One fullscreen "world" shader: Schwarzschild geodesic ray-march (lensed starfield, nebula and a flower-of-life
//      sky mandala), a Doppler-beamed accretion disk etched with golden-ratio rings, photon ring glow, a neon grid
//      floor that rises into a ring of wireframe contour mountains, and pulse ripples
//   2. Sacred geometry as screen-space glowing ribbons: merkaba, icosahedron, dodecahedron, a 4D-rotating tesseract,
//      a Metatron's Cube halo and gyroscope rings, each with energy flowing along its edges
//   3. Glyph particles: an accretion spiral of katakana/hex/sigils falling into the hole, Matrix-style data rain
//      columns, and orbiting text rings
//   4. Bloom, then a glyph-cell ASCII pass (luminance -> character ramp) that keeps the core crisp, lets the edges and
//      drifting patches dissolve into text, and sweeps a dissolve wave outward on every pulse
// Palettes are Mistveil's seven light moods, re-read as neon.
//
// The ASCII cell technique follows pmndrs/postprocessing's ASCIIEffect (zlib licence, (c) Raoul van Rüschen).

import * as THREE from 'three';

export const meta = {
  title: 'Singularity',
  category: 'Space & Shaders',
  description: 'A serene black hole wrapped in sacred geometry: lensed stars, a 4D tesseract, neon grid mountains and data rain, dissolving into ASCII. Seven palettes, five busyness levels from Void to Overload, and music-reactive ASCII spectrum and shockwaves (`wallrus send audio {"b":[...]}`).',
  controls: [
    { key: '1', label: 'Rose Dawn' },
    { key: '2', label: 'Golden Hour' },
    { key: '3', label: 'Silver Morning' },
    { key: '4', label: 'Amber Sunset' },
    { key: '5', label: 'Violet Dusk' },
    { key: '6', label: 'Moonlight' },
    { key: '7', label: 'Blue Hour' },
    { key: 'C', label: 'Cycle Palette' },
    { key: 'G', label: 'ASCII Mode' },
    { key: 'V', label: 'Next View' },
    { key: 'B', label: 'Busyness' },
    { key: 'M', label: 'Music Bars' },
    { key: 'Space', label: 'Pulse' },
  ],
};

// ------------------------------------------------------------------ palettes (Mistveil's moods)
const PALETTES = [
  { name: 'Rose Dawn', zen: '#c06a86', hor: '#eea2ac', glow: '#ffb4a4', sun: '#ffa08a', lit: '#ffc4c6', dark: '#a05c78', acc: '#ce949b', grid: '#d4a3ab', lift: '#123036', stars: 0.2, sky: 0.32 },
  { name: 'Golden Hour', zen: '#6487b8', hor: '#ffd6a6', glow: '#ffcf8a', sun: '#ffc27c', lit: '#ffe2b6', dark: '#8a7a82', acc: '#ffd8ac', grid: '#f4d4b2', lift: '#1a2a24', stars: 0.15, sky: 0.3 },
  { name: 'Silver Morning', zen: '#7f9ab8', hor: '#dae2e8', glow: '#ffffff', sun: '#fff4e6', lit: '#ffffff', dark: '#8f98a4', acc: '#f4f6f8', grid: '#d2dce4', lift: '#16282c', stars: 0.1, sky: 0.3 },
  { name: 'Amber Sunset', zen: '#4a508c', hor: '#ff9c5e', glow: '#ff8a42', sun: '#ff7c3c', lit: '#ffa472', dark: '#6a4a6a', acc: '#ffb28a', grid: '#f2a282', lift: '#22202e', stars: 0.3, sky: 0.3 },
  { name: 'Violet Dusk', zen: '#2a2c6c', hor: '#c27cb2', glow: '#ff7ca2', sun: '#ff5c8c', lit: '#e28cc2', dark: '#3a2a5a', acc: '#c28cd2', grid: '#9c82c2', lift: '#141436', stars: 0.6, sky: 0.36 },
  { name: 'Moonlight', zen: '#06102a', hor: '#203050', glow: '#8aa2d2', sun: '#a4bcff', lit: '#5c6c92', dark: '#0c1222', acc: '#7484b2', grid: '#6c84c2', lift: '#060c22', stars: 1.0, sky: 0.8 },
  { name: 'Blue Hour', zen: '#1a2a5c', hor: '#7c8cc2', glow: '#c292b2', sun: '#6a7cff', lit: '#9c9cca', dark: '#2a3052', acc: '#9ca2ca', grid: '#7288b2', lift: '#0c1430', stars: 0.7, sky: 0.45 },
];
const PKEYS = ['zen', 'hor', 'glow', 'sun', 'lit', 'dark', 'acc', 'grid', 'lift'];
const neon = (c) => { const m = Math.max(c.r, c.g, c.b, 1e-3); return c.multiplyScalar(1 / m); };
function prepPal(p) {
  const o = { name: p.name, stars: p.stars, sky: p.sky };
  for (const k of PKEYS) o[k] = new THREE.Color(p[k]);
  for (const k of ['glow', 'sun', 'acc', 'grid']) neon(o[k]);
  return o;
}
const PPALS = PALETTES.map(prepPal);
const clonePal = (p) => { const o = { name: p.name, stars: p.stars, sky: p.sky }; for (const k of PKEYS) o[k] = p[k].clone(); return o; };
function mixPal(out, a, b, t) { for (const k of PKEYS) out[k].copy(a[k]).lerp(b[k], t); out.stars = a.stars + (b.stars - a.stars) * t; out.sky = a.sky + (b.sky - a.sky) * t; }
function approachPal(cur, tgt, k) { for (const key of PKEYS) cur[key].lerp(tgt[key], k); cur.stars += (tgt.stars - cur.stars) * k; cur.sky += (tgt.sky - cur.sky) * k; }
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ------------------------------------------------------------------ glyph atlas
const RAMP = ' .,:;-~=+*xoO#%@';
const HEX = '0123456789ABCDEF';
const KANA = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏ';
const SIGILS = '△▽◇○◎●⊕⊗⊙∴∵∞≡≈∆∇⌬⏣⟁✦✧☉◈◉∮⊛⊚⋈⋇⊿⌖⍟';
function makeAtlas() {
  const glyphs = [...RAMP, ...HEX, ...Array.from(KANA).slice(0, 32), ...Array.from(SIGILS).slice(0, 32)];
  const N = 16, S = 1024, cs = S / N;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, S, S);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  glyphs.forEach((ch, i) => {
    const x = (i % N) * cs + cs / 2, y = Math.floor(i / N) * cs + cs / 2;
    g.font = i < 16 ? `bold ${cs * 0.78}px Menlo, "DejaVu Sans Mono", monospace` : `${cs * 0.62}px Menlo, "Hiragino Sans", "Noto Sans CJK JP", "DejaVu Sans", sans-serif`;
    g.fillText(ch, x, y + cs * 0.04);
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// ------------------------------------------------------------------ shaders
const NOISE = /* glsl */`
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise2(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y);
}
float vnoise3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y);
  float b = mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y);
  return mix(a, b, f.z);
}
float fbm3(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vnoise3(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }
`;

const FS_VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const PAL_UNIFORMS = /* glsl */`
uniform float uTime;
uniform vec3 uZen, uHor, uGlow, uSun, uLit, uDark, uAcc, uGrid, uLift;
uniform float uStars, uSky;
uniform float uPulseT, uPulseA, uBeat;
`;

const WORLD_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
${PAL_UNIFORMS}
uniform vec3 uCamPos;
uniform mat4 uInvVP;
uniform float uGeo;
uniform vec3 uDT, uDN, uDB;
${NOISE}

const float FLOOR_Y = -30.0;
const float LENS_R = 26.0;

// distance to the nearest circle of a flower-of-life lattice (circle radius = lattice spacing)
float flowerDist(vec2 p, float R) {
  vec2 a = vec2(R, 0.0), b = vec2(R * 0.5, R * 0.8660254);
  mat2 toL = inverse(mat2(a, b));
  vec2 l = toL * p;
  vec2 base = floor(l);
  float d = 1e9;
  for (int i = -1; i <= 2; i++) for (int j = -1; j <= 2; j++) {
    vec2 c = (base + vec2(float(i), float(j)));
    vec2 cw = mat2(a, b) * c;
    if (length(cw) > R * 2.01) continue;     // the classic 19-circle flower
    d = min(d, abs(length(p - cw) - R));
  }
  return d;
}

vec3 sky(vec3 d) {
  float h = d.y;
  vec3 col = mix(uHor * 0.55, uZen * 0.35, smoothstep(-0.02, 0.5, h)) * uSky * 0.45;
  col += uGlow * 0.06 * exp(-abs(h) * 9.0);
  // nebula
  vec3 q = d * 2.6 + vec3(0.0, uTime * 0.004, uTime * 0.002);
  float n = fbm3(q);
  float n2 = vnoise3(d * 6.0 - vec3(uTime * 0.003)) * 0.6 + 0.2;
  float neb = smoothstep(0.45, 0.95, n);
  col += uLit * neb * neb * 0.16 + uAcc * pow(n2, 5.0) * 0.35 + uDark * smoothstep(0.5, 0.8, n) * 0.05;
  // stars, twinkling
  vec3 sp = d * 260.0;
  vec3 id = floor(sp);
  float hs = hash13(id);
  float star = step(0.987, hs) * smoothstep(0.32, 0.0, length(fract(sp) - 0.5)) * (0.55 + 0.45 * sin(uTime * (1.0 + hs * 3.0) + hs * 80.0));
  col += mix(vec3(1.0), uAcc, 0.35) * star * (0.4 + uStars * 2.2);
  // a vast flower-of-life mandala drawn on the sky behind the singularity, lensed with everything else
  vec3 toC = normalize(-uCamPos);
  float cz = dot(d, toC);
  if (cz > 0.05 && uGeo > 0.01) {
    vec3 U = normalize(cross(toC, vec3(0.0, 1.0, 0.0)));
    vec3 V = cross(U, toC);
    vec2 p = vec2(dot(d, U), dot(d, V)) / cz;
    float a = uTime * 0.01;
    p = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
    float rr = length(p);
    float fd = flowerDist(p, 0.17);
    float ring = abs(rr - 0.52);
    ring = min(ring, abs(rr - 0.58));
    float ticks = abs(rr - 0.555) < 0.025 ? smoothstep(0.012, 0.0, abs(fract(atan(p.y, p.x) / 6.2831853 * 72.0) - 0.5) * 0.01) : 0.0;
    float m = exp(-fd * 260.0) * 0.6 + exp(-ring * 600.0) * 0.5 + ticks * 0.6;
    col += uAcc * m * 0.22 * smoothstep(0.75, 0.3, rr) * uGeo;
  }
  return col;
}

// height field: flat neon floor that rises into a ring of contour mountains
float terrainH(vec2 xz) {
  float r = length(xz);
  float m = smoothstep(150.0, 330.0, r);
  if (m <= 0.0) return FLOOR_Y;
  vec2 p = xz * 0.0085;
  float h = 0.0, a = 1.0;
  for (int i = 0; i < 4; i++) { float n = 1.0 - abs(vnoise2(p) * 2.0 - 1.0); h += n * n * a; p = p * 2.07 + vec2(3.1, 1.7); a *= 0.5; }
  return FLOOR_Y + m * h * 78.0;
}

vec3 ground(vec3 ro, vec3 rd, out float hitT) {
  hitT = -1.0;
  if (rd.y > 0.2) return vec3(0.0);
  float t = -1.0;
  // analytic floor first
  if (rd.y < -1e-4) {
    float tp = (FLOOR_Y - ro.y) / rd.y;
    vec3 p = ro + rd * tp;
    if (tp > 0.0 && length(p.xz) < 150.0) t = tp;
  }
  if (t < 0.0) {
    // march the mountain ring
    float tt = 0.0;
    float b = dot(ro.xz, rd.xz), xzl = dot(rd.xz, rd.xz);
    float c = dot(ro.xz, ro.xz) - 150.0 * 150.0;
    float disc = b * b - xzl * c;
    if (disc > 0.0 && xzl > 1e-6) tt = max(0.0, (-b + sqrt(disc)) / xzl * (c < 0.0 ? 1.0 : 0.0));
    if (c > 0.0 && disc > 0.0) tt = max(0.0, (-b - sqrt(disc)) / xzl);
    for (int i = 0; i < 56; i++) {
      vec3 p = ro + rd * tt;
      float dh = p.y - terrainH(p.xz);
      if (dh < 0.15) { t = tt; break; }
      tt += max(0.8, dh * 0.55);
      if (tt > 1600.0) break;
    }
  }
  if (t < 0.0) return vec3(0.0);
  hitT = t;
  vec3 p = ro + rd * t;
  float r = length(p.xz);
  vec2 g = p.xz / 6.0;
  vec2 gw = fwidth(g) + 1e-4;
  vec2 gl = abs(fract(g - 0.5) - 0.5) / gw;
  float grid = 1.0 - min(min(gl.x, gl.y), 1.0);
  float hgt = p.y - FLOOR_Y;
  float cw = fwidth(hgt / 5.0) + 1e-4;
  float contour = (1.0 - min(abs(fract(hgt / 5.0 - 0.5) - 0.5) / cw, 1.0)) * smoothstep(0.5, 4.0, hgt);
  float fade = exp(-t * 0.0028);
  vec3 col = uLift * 0.12 + uDark * 0.015;
  col += uGrid * grid * 0.32 * mix(0.35, 1.0, fade) * (1.0 - smoothstep(0.5, 6.0, hgt) * 0.75);
  col += mix(uGrid, uAcc, 0.5) * contour * 0.35;
  // glow of the singularity on the floor, plus slow ripples and a pulse ring
  col += uGlow * exp(-r / 38.0) * 0.35;
  float rip = fract(r / 46.0 - uTime * 0.05);
  col += uGrid * smoothstep(0.96, 1.0, rip) * exp(-r / 140.0) * 1.2;
  float pr = uPulseT * 70.0;
  col += uSun * exp(-pow((r - pr) * 0.18, 2.0)) * uPulseA * 3.0;
  return col;
}

vec4 diskColor(vec3 p, vec3 vdir) {
  float r = length(p);
  vec3 q = vec3(dot(p, uDT), dot(p, uDN), dot(p, uDB));
  float ang = atan(q.z, q.x);
  float omega = 2.2 * pow(r, -1.5);
  float a2 = ang - uTime * omega;
  float n = fbm3(vec3(r * 3.2, cos(a2) * 1.6, sin(a2) * 1.6));
  float n2 = vnoise3(vec3(r * 11.0, cos(a2) * 6.0, sin(a2) * 6.0));
  float temp = smoothstep(11.0, 2.4, r);
  vec3 c = mix(uAcc, uGlow, smoothstep(0.0, 0.6, temp));
  c = mix(c, uSun * 1.4 + 0.25, smoothstep(0.55, 1.0, temp));
  float b = (0.35 + 1.4 * n * n + 0.25 * n2) * pow(temp, 1.25) * 2.6;
  // golden-ratio etched rings and twelve faint spokes
  float lg = log(r / 2.4) / log(1.6180339) * 2.0;
  float etch = exp(-abs(fract(lg) - 0.5) * 30.0 + 0.0) * 0.0 + smoothstep(0.06, 0.0, abs(fract(lg) - 0.5) - 0.44);
  float spokes = smoothstep(0.985, 1.0, cos(ang * 12.0 + uTime * 0.05));
  b *= (1.0 + etch * 0.7 + spokes * 0.35) * (1.0 + uBeat * 0.9);
  // relativistic beaming
  vec3 orb = normalize(cross(uDN, p));
  float dop = 1.0 + 0.62 * dot(orb, -vdir);
  b *= clamp(dop * dop * dop, 0.12, 4.5);
  float a = clamp(b * 0.55, 0.0, 0.94) * smoothstep(2.4, 3.1, r) * smoothstep(11.5, 7.5, r);
  return vec4(c * b, a);
}

void main() {
  vec4 h = uInvVP * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 rd = normalize(h.xyz / h.w - uCamPos);
  vec3 ro = uCamPos;
  vec3 col = vec3(0.0);
  float trans = 1.0;
  float glow = 0.0;
  bool hole = false;
  vec3 pos = ro, vel = rd;
  float b = dot(ro, rd);
  float c = dot(ro, ro) - LENS_R * LENS_R;
  float disc = b * b - c;
  if (disc > 0.0 && -b + sqrt(disc) > 0.0) {
    pos = ro + rd * max(0.0, -b - sqrt(disc));
    vec3 hv = cross(pos, vel);
    float h2 = dot(hv, hv);
    for (int i = 0; i < 120; i++) {
      float r = length(pos);
      float dt = clamp(0.07 * r, 0.025, 1.4);
      vec3 prev = pos;
      vel += -1.5 * h2 * pos / pow(r, 5.0) * dt;
      pos += vel * dt;
      glow += dt * exp(-pow((r - 1.5) * 5.0, 2.0));
      float d0 = dot(prev, uDN), d1 = dot(pos, uDN);
      if (d0 * d1 < 0.0 && trans > 0.02) {
        vec3 hp = mix(prev, pos, d0 / (d0 - d1));
        float hr = length(hp);
        if (hr > 2.3 && hr < 12.0) {
          vec4 dc = diskColor(hp, normalize(vel));
          col += trans * dc.rgb * dc.a;
          trans *= 1.0 - dc.a;
        }
      }
      if (r < 1.0) { hole = true; break; }
      if (r > LENS_R && dot(pos, vel) > 0.0) break;
    }
  }
  vec3 bg = vec3(0.0);
  if (!hole) {
    vec3 d = normalize(vel);
    float gt = -1.0;
    vec3 gcol = uGeo > 0.01 ? ground(pos, d, gt) : vec3(0.0);
    if (gt > 0.0 && uGeo > 0.995) {
      float fog = 1.0 - exp(-gt * 0.0042);
      vec3 fogc = mix(uHor * uSky * 0.22, uGlow * 0.08, 0.2);
      bg = mix(gcol, fogc, fog);
    } else {
      bg = sky(d);
      if (gt > 0.0) bg = mix(bg, mix(gcol, mix(uHor * uSky * 0.22, uGlow * 0.08, 0.2), 1.0 - exp(-gt * 0.0042)), uGeo);
    }
  }
  col += trans * bg;
  glow = min(glow, 2.0) * (hole ? 0.0 : 1.0);
  col += uSun * glow * 0.45 + uGlow * glow * 0.2;
  gl_FragColor = vec4(col, 1.0);
}
`;

const LINE_VERT = /* glsl */`
#define NG 16
attribute vec3 aA;
attribute vec3 aB;
attribute float aG;
attribute float aW;
attribute float aPh;
uniform mat4 uM[NG];
uniform vec3 uGCol[NG];
uniform float uGInt[NG];
uniform vec2 uRes;
uniform float uWidth;
varying float vSide;
varying float vAlong;
varying vec3 vCol;
varying float vPh;
varying float vLen;
void main() {
  int g = int(aG + 0.5);
  mat4 M = uM[g];
  vec4 wa = M * vec4(aA, 1.0), wb = M * vec4(aB, 1.0);
  vec4 ca = projectionMatrix * viewMatrix * wa, cb = projectionMatrix * viewMatrix * wb;
  vCol = uGCol[g] * uGInt[g];
  vPh = aPh;
  vLen = length(wb.xyz - wa.xyz);
  if (ca.w < 0.5 || cb.w < 0.5 || uGInt[g] < 0.002) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 sa = ca.xy / ca.w, sb = cb.xy / cb.w;
  vec2 dpx = (sb - sa) * uRes;
  vec2 dir = length(dpx) > 1e-4 ? normalize(dpx) : vec2(1.0, 0.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  vec4 c = mix(ca, cb, position.x);
  float w = uWidth * aW;
  c.xy += (nrm * position.y + dir * (position.x * 2.0 - 1.0)) * w / uRes * 2.0 * c.w;
  gl_Position = c;
  vSide = position.y;
  vAlong = position.x;
}
`;
const LINE_FRAG = /* glsl */`
uniform float uTime;
varying float vSide;
varying float vAlong;
varying vec3 vCol;
varying float vPh;
varying float vLen;
void main() {
  float s = abs(vSide);
  float core = exp(-s * s * 14.0);
  float halo = (1.0 - s) * (1.0 - s) * 0.35;
  float flow = pow(0.5 + 0.5 * sin((vAlong * vLen * 0.35 - uTime * 2.2 + vPh * 6.2831)), 18.0);
  vec3 col = vCol * (core * (1.0 + flow * 2.6) + halo);
  gl_FragColor = vec4(col, 1.0);
}
`;

const GLYPH_VERT = /* glsl */`
attribute vec4 aSeed;
uniform float uTime;
uniform float uPx;
uniform vec3 uDT, uDN, uDB;
uniform vec3 uSun, uGlow, uAcc, uGrid;
uniform float uPulseA;
uniform float uIntensity;
varying vec3 vCol;
varying float vGlyph;
float h11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
void main() {
  vec4 s = aSeed;
  vec3 wp;
  float size, alpha;
  vec3 col;
  float glyph;
#if MODE == 0
  // accretion spiral
  float sp = 0.6 + s.x * 0.9;
  float u = fract(uTime * 0.018 * sp + s.y);
  float r = mix(26.0, 2.7, pow(u, 0.75));
  float ang = s.z * 6.2831853 + uTime * 3.2 * pow(r, -1.2) + u * 2.5;
  float th = (s.w - 0.5) * r * 0.22 * (1.0 - u * 0.8);
  wp = uDT * (cos(ang) * r) + uDB * (sin(ang) * r) + uDN * th;
  alpha = smoothstep(0.0, 0.12, u) * smoothstep(1.0, 0.86, u);
  col = mix(uAcc, mix(uGlow, uSun, u), u) * (0.35 + 1.6 * u * u);
  size = mix(0.6, 0.32, u);
  glyph = 16.0 + floor(h11(s.x * 911.0 + floor(uTime * (1.5 + s.w * 4.0))) * 80.0);
#elif MODE == 1
  // data rain columns far around the scene
  float ang = s.x * 6.2831853;
  float rad = mix(150.0, 290.0, s.y);
  float speed = 0.5 + h11(s.x * 77.0) * 0.9;
  float head = fract(uTime * 0.011 * speed + h11(s.x * 13.0) * 7.0);
  float yHead = mix(78.0, -36.0, head);
  float y = yHead + s.z * 26.0;
  wp = vec3(cos(ang) * rad, y, sin(ang) * rad);
  alpha = (1.0 - s.z) * (1.0 - s.z) * smoothstep(-34.0, -20.0, y) * smoothstep(78.0, 64.0, y);
  col = s.z < 0.05 ? mix(uAcc, vec3(1.0), 0.5) * 1.6 : uGrid * 0.75;
  size = 2.2;
  glyph = 16.0 + floor(h11(s.x * 331.0 + s.z * 97.0 + floor(uTime * (0.7 + s.w * 2.5))) * 48.0);
#else
  // orbiting text rings
  float ring = floor(s.y * 3.0 + 0.5);
  float R = 40.0 + ring * 4.2;
  float ang = s.x * 6.2831853 + uTime * (0.018 + ring * 0.009) * (ring == 1.0 ? -1.0 : 1.0);
  float tilt = 0.32 + ring * 0.22;
  vec3 a1 = normalize(uDT), a2 = normalize(uDB * cos(tilt) + uDN * sin(tilt));
  if (ring == 2.0) { a1 = normalize(uDT * cos(0.9) + uDN * sin(0.9)); a2 = uDB; }
  wp = (a1 * cos(ang) + a2 * sin(ang)) * R;
  float hl = pow(0.5 + 0.5 * cos(ang * 1.0 - uTime * 0.35 - ring * 2.0), 14.0);
  alpha = 0.32 + hl * 1.4;
  col = mix(uGrid, uSun, hl) * 0.9;
  size = 0.95;
  glyph = 16.0 + floor(h11(s.x * 57.0 + ring * 7.0 + floor(uTime * 0.6 + s.x * 3.0)) * 16.0);
#endif
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(size * uPx / max(-mv.z, 1.0), 1.0, 64.0);
  vCol = col * alpha * uIntensity * (1.0 + uPulseA * 0.8);
  vGlyph = glyph;
}
`;
const GLYPH_FRAG = /* glsl */`
uniform sampler2D uAtlas;
varying vec3 vCol;
varying float vGlyph;
void main() {
  vec2 pc = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y);
  float gx = mod(vGlyph, 16.0), gy = floor(vGlyph / 16.0);
  vec2 auv = vec2((gx + pc.x) / 16.0, 1.0 - (gy + 1.0 - pc.y) / 16.0);
  float m = texture(uAtlas, auv).r;
  if (m < 0.02) discard;
  gl_FragColor = vec4(vCol * m, 1.0);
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
    col *= max(soft, lum - uThresh) / max(lum, 1e-4);
    col = min(col, vec3(30.0));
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
precision highp float;
uniform sampler2D uHDR;
uniform sampler2D uBloom;
uniform sampler2D uAtlas;
uniform float uBloomK;
uniform float uExposure;
uniform vec2 uRes;
uniform vec2 uHoleUV;
uniform float uCell;
uniform float uAsciiMix;
uniform float uAsciiFull;
uniform float uWave;
uniform float uWaveA;
uniform float uTime;
uniform vec3 uAcc;
uniform vec3 uLift;
uniform vec3 uGrid, uSun;
uniform float uEdgeK, uBreakK, uHigh;
uniform float uBands[32];
uniform float uBarsVis;
uniform vec4 uBW, uBA;
varying vec2 vUv;
${NOISE}
float glyphAt(float gi, vec2 gu) {
  float gx = mod(gi, 16.0), gy = floor(gi / 16.0);
  return textureLod(uAtlas, vec2((gx + gu.x) / 16.0, 1.0 - (gy + 1.0 - gu.y) / 16.0), 0.6).r;
}
vec3 neutral(vec3 c) {
  const float start = 0.76, desat = 0.15;
  float x = min(c.r, min(c.g, c.b));
  float off = x < 0.08 ? x - 6.25 * x * x : 0.04;
  c -= off;
  float peak = max(c.r, max(c.g, c.b));
  if (peak < start) return c;
  float d = 1.0 - start;
  float np = 1.0 - d * d / (peak + d - start);
  c *= np / peak;
  float g = 1.0 - 1.0 / (desat * (peak - np) + 1.0);
  return mix(c, vec3(np), g);
}
vec3 toSRGB(vec3 c) { c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
vec3 hdrAt(vec2 uv) { return texture(uHDR, uv).rgb + texture(uBloom, uv).rgb * uBloomK; }
void main() {
  vec2 px = vUv * uRes;
  vec2 dc = vUv - 0.5;
  float ca = 0.0035 * dot(dc, dc) * 4.0;
  vec3 hdr = vec3(texture(uHDR, vUv - dc * ca).r, texture(uHDR, vUv).g, texture(uHDR, vUv + dc * ca).b);
  hdr += texture(uBloom, vUv).rgb * uBloomK;
  vec3 img = neutral(hdr * uExposure);

  // --- glyph cells
  vec2 cs = vec2(uCell, uCell * 1.62);
  vec2 cid = floor(px / cs);
  vec2 cuv = (cid + 0.5) * cs / uRes;
  vec3 ct = neutral((hdrAt(cuv) * 0.6 + hdrAt(cuv + vec2(0.25, 0.3) * cs / uRes) * 0.2 + hdrAt(cuv - vec2(0.25, 0.3) * cs / uRes) * 0.2) * uExposure);
  float L = dot(ct, vec3(0.2126, 0.7152, 0.0722));
  float gi = floor(clamp(pow(L, 0.8) * 1.12, 0.0, 0.999) * 16.0);
  float hc = hash12(cid);
  if (hc > 0.94 - uHigh * 0.12 && L > 0.06) gi = 16.0 + floor(hash12(cid + floor(uTime * (0.5 + hc * 3.0))) * 80.0);
  vec2 f = fract(px / cs);
  vec2 gu = vec2(0.5 + (f.x - 0.5) * 0.66, f.y);
  float gm = glyphAt(gi, gu);
  vec3 asc = ct * gm * 1.75 + ct * 0.05;
  asc = mix(asc, uAcc * gm * (L * 1.6 + 0.04), 0.22);

  // --- where the world turns to text
  float dh = length((vUv - uHoleUV) * vec2(uRes.x / uRes.y, 1.0));
  float m = smoothstep(0.3, 0.95, dh) * uEdgeK;
  float br = smoothstep(0.6, 0.85, vnoise2(vUv * vec2(uRes.x / uRes.y, 1.0) * 2.2 + vec2(uTime * 0.021, -uTime * 0.013)));
  m = max(m, br * uBreakK * smoothstep(0.22, 0.45, dh));
  m *= uAsciiMix;
  m = max(m, uAsciiFull);
  float wave = exp(-pow((dh - uWave) * 7.0, 2.0)) * uWaveA;
  for (int k = 0; k < 4; k++) wave = max(wave, exp(-pow((dh - uBW[k]) * 9.0, 2.0)) * uBA[k]);
  m = clamp(max(m, wave), 0.0, 1.0);
  vec3 col = mix(img, asc, m);
  col += uAcc * wave * 0.08;

  // --- cava-style radial spectrum, drawn in glyph cells around the singularity (bass at the top, mirrored)
  if (uBarsVis > 0.01) {
    vec2 dv = (cuv - uHoleUV) * vec2(uRes.x / uRes.y, 1.0);
    float rc = length(dv);
    float a01 = abs(atan(dv.x, dv.y)) / 3.14159265;
    int bi = int(clamp(a01 * 32.0, 0.0, 31.0));
    float lv = uBands[bi];
    float r0 = 0.27, len = lv * 0.2;
    float fr = (rc - r0) / max(len, 1e-3);
    if (rc > r0 && fr < 1.0 && lv > 0.015) {
      float bg = glyphAt(15.0 - floor(fr * 9.0), gu);
      vec3 bc = mix(uGrid, uSun, fr) * (0.55 + lv * 1.2);
      col = mix(col, col * 0.35, uBarsVis * 0.8) + bc * bg * uBarsVis;
    }
  }

  col *= 0.975 + 0.025 * sin(px.y * 3.14159);
  col *= mix(1.0, smoothstep(1.3, 0.3, length(dc * vec2(1.5, 1.0))), 0.42);
  col += uLift * 0.02;
  col = toSRGB(col);
  col += (hash12(px + fract(uTime) * 91.7) - 0.5) / 255.0 * 2.0;
  gl_FragColor = vec4(col, 1.0);
}
`;

// ------------------------------------------------------------------ geometry builders
function edgesOf(geo) {
  const e = new THREE.EdgesGeometry(geo, 1);
  const p = e.attributes.position.array;
  const segs = [];
  for (let i = 0; i < p.length; i += 6) segs.push([p[i], p[i + 1], p[i + 2]], [p[i + 3], p[i + 4], p[i + 5]]);
  return segs;
}
function circleSegs(cx, cy, r, n, out, z = 0) {
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    out.push([cx + Math.cos(a0) * r, cy + Math.sin(a0) * r, z], [cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, z]);
  }
}

export function setup(ctx) {
  const { renderer, camera, controls } = ctx;
  const atlas = makeAtlas();

  // ---------------- render targets
  const hdrOpts = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
  const sceneRT = new THREE.WebGLRenderTarget(4, 4, { ...hdrOpts, depthBuffer: true, samples: 4 });
  const BL = 6;
  const bloomRT = [];
  for (let i = 0; i < BL; i++) bloomRT.push(new THREE.WebGLRenderTarget(4, 4, hdrOpts));

  // ---------------- shared palette uniforms
  const U = {
    uTime: { value: 0 }, uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() },
    uSun: { value: new THREE.Color() }, uLit: { value: new THREE.Color() }, uDark: { value: new THREE.Color() }, uAcc: { value: new THREE.Color() },
    uGrid: { value: new THREE.Color() }, uLift: { value: new THREE.Color() }, uStars: { value: 0 }, uSky: { value: 0.3 },
    uPulseT: { value: 99 }, uPulseA: { value: 0 }, uBeat: { value: 0 },
    uDT: { value: new THREE.Vector3(1, 0, 0) }, uDN: { value: new THREE.Vector3(0, 1, 0) }, uDB: { value: new THREE.Vector3(0, 0, 1) },
  };

  // ---------------- 3D scene (rendered off-screen)
  const world = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(38, 16 / 9, 0.5, 4000);

  const worldMat = new THREE.ShaderMaterial({
    uniforms: { ...U, uCamPos: { value: new THREE.Vector3() }, uInvVP: { value: new THREE.Matrix4() }, uGeo: { value: 1 } },
    vertexShader: FS_VERT, fragmentShader: WORLD_FRAG, depthTest: false, depthWrite: false,
  });
  // the ray-marched world is the expensive part: render it at reduced resolution, then blit it under the full-res geometry
  const worldRT = new THREE.WebGLRenderTarget(4, 4, hdrOpts);
  const WORLD_SCALE = 0.62;
  const blitMat = new THREE.ShaderMaterial({
    uniforms: { uTex: { value: worldRT.texture } }, vertexShader: FS_VERT, depthTest: false, depthWrite: false,
    fragmentShader: 'uniform sampler2D uTex; varying vec2 vUv; void main() { gl_FragColor = vec4(texture(uTex, vUv).rgb, 1.0); }',
  });
  const worldQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blitMat);
  worldQuad.frustumCulled = false;
  worldQuad.renderOrder = -10;
  world.add(worldQuad);

  // depth-only event horizon so geometry behind the shadow is hidden
  const occluder = new THREE.Mesh(new THREE.SphereGeometry(2.55, 48, 24), new THREE.MeshBasicMaterial({ colorWrite: false }));
  occluder.renderOrder = -5;
  world.add(occluder);

  // ---------------- sacred geometry ribbons
  const NG = 16;
  const groups = []; // { segs, width }
  const G = { MERKABA: 0, ICOSA: 1, DODECA: 2, METATRON: 3, GYRO: 4, FLOWER: 5, TESS: 6, OCTA: 7, TESS2: 8, CUBE: 9, NEURAL: 10, LORENZ: 11, ATT0: 12, ATT1: 13, ATT2: 14, GOLDEN: 15 };
  const segsByGroup = Array.from({ length: NG }, () => []);
  const widthByGroup = new Array(NG).fill(1);
  // merkaba: two interlocked tetrahedra
  {
    const t1 = new THREE.TetrahedronGeometry(12.5, 0);
    const t2 = new THREE.TetrahedronGeometry(12.5, 0);
    t2.rotateX(Math.PI);
    t2.rotateY(Math.PI / 3);
    segsByGroup[G.MERKABA].push(...edgesOf(t1), ...edgesOf(t2));
    widthByGroup[G.MERKABA] = 1.15;
  }
  segsByGroup[G.ICOSA].push(...edgesOf(new THREE.IcosahedronGeometry(17, 0)));
  segsByGroup[G.DODECA].push(...edgesOf(new THREE.DodecahedronGeometry(21.5, 0)));
  segsByGroup[G.OCTA].push(...edgesOf(new THREE.OctahedronGeometry(9, 0)));
  segsByGroup[G.CUBE].push(...edgesOf(new THREE.BoxGeometry(30, 30, 30)));
  widthByGroup[G.DODECA] = 0.85; widthByGroup[G.CUBE] = 0.7;
  // Metatron's cube (13 centres, every pair joined, 13 circles)
  {
    const rr = 7.2;
    const C = [[0, 0]];
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + Math.PI / 6; C.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + Math.PI / 6; C.push([Math.cos(a) * rr * 2, Math.sin(a) * rr * 2]); }
    const out = segsByGroup[G.METATRON];
    for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) out.push([C[i][0], C[i][1], 0], [C[j][0], C[j][1], 0]);
    for (const c of C) circleSegs(c[0], c[1], rr, 56, out);
    circleSegs(0, 0, rr * 3, 160, out);
    widthByGroup[G.METATRON] = 0.8;
  }
  // gyroscope rings with tick marks
  {
    const out = segsByGroup[G.GYRO];
    for (const [R, tilt] of [[31, 0], [34.5, 1.05], [38, -0.6]]) {
      const ring = [];
      circleSegs(0, 0, R, 220, ring);
      for (let k = 0; k < 120; k++) {
        const a = (k / 120) * Math.PI * 2, len = k % 10 === 0 ? 2.4 : k % 5 === 0 ? 1.3 : 0.6;
        ring.push([Math.cos(a) * R, Math.sin(a) * R, 0], [Math.cos(a) * (R - len), Math.sin(a) * (R - len), 0]);
      }
      const m = new THREE.Matrix4().makeRotationX(Math.PI / 2 + tilt);
      for (const p of ring) { const v = new THREE.Vector3(...p).applyMatrix4(m); out.push([v.x, v.y, v.z]); }
    }
    widthByGroup[G.GYRO] = 0.75;
  }
  // flower of life laid in the accretion plane
  {
    const out = segsByGroup[G.FLOWER];
    const R = 4.2;
    const a = [R, 0], b = [R * 0.5, R * 0.8660254];
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
      const x = a[0] * i + b[0] * j, y = a[1] * i + b[1] * j;
      if (Math.hypot(x, y) > R * 2.01) continue;
      circleSegs(x, y, R, 64, out);
    }
    const m = new THREE.Matrix4().makeRotationX(Math.PI / 2);
    for (let i = 0; i < out.length; i++) { const v = new THREE.Vector3(...out[i]).applyMatrix4(m); out[i] = [v.x, v.y, v.z]; }
    widthByGroup[G.FLOWER] = 0.7;
  }
  // tesseract edges (CPU-projected each frame); TESS = outer frame, TESS2 = a smaller echo
  const T4 = [];
  for (let i = 0; i < 16; i++) T4.push([(i & 1) ? 1 : -1, (i & 2) ? 1 : -1, (i & 4) ? 1 : -1, (i & 8) ? 1 : -1]);
  const T4E = [];
  for (let i = 0; i < 16; i++) for (let b = 0; b < 4; b++) { const j = i ^ (1 << b); if (j > i) T4E.push([i, j]); }
  for (const g of [G.TESS, G.TESS2]) for (const [i, j] of T4E) segsByGroup[g].push([0, 0, 0], [0, 0, 0]);
  widthByGroup[G.TESS] = 1.2; widthByGroup[G.TESS2] = 0.8;

  // --- AI & cosmos layer ---------------------------------------------------------------
  // neural mandala: a radial feed-forward net lying on the floor, signals flowing outward layer by layer
  {
    const out = segsByGroup[G.NEURAL], ph = [];
    const rings = [[0, 1], [12, 6], [24, 12], [37, 18], [51, 24], [66, 36]];
    const Y = -29.6;
    const nodes = rings.map(([r, n], li) => Array.from({ length: n }, (_, k) => { const a = (k + (li % 2) * 0.5) / n * Math.PI * 2; return [Math.cos(a) * r, Y, Math.sin(a) * r, a]; }));
    for (let li = 0; li < nodes.length - 1; li++) {
      for (const a of nodes[li]) {
        const nxt = nodes[li + 1].slice().sort((p, q) => Math.abs(Math.atan2(Math.sin(p[3] - a[3]), Math.cos(p[3] - a[3]))) - Math.abs(Math.atan2(Math.sin(q[3] - a[3]), Math.cos(q[3] - a[3]))));
        for (const b of nxt.slice(0, li === 0 ? 6 : 4)) { out.push(a.slice(0, 3), b.slice(0, 3)); }
      }
    }
    for (let li = 1; li < nodes.length; li++) for (const n of nodes[li]) {
      const r = 0.9 + li * 0.15;
      for (let k = 0; k < 10; k++) { const a0 = k / 10 * Math.PI * 2, a1 = (k + 1) / 10 * Math.PI * 2; out.push([n[0] + Math.cos(a0) * r, Y, n[2] + Math.sin(a0) * r], [n[0] + Math.cos(a1) * r, Y, n[2] + Math.sin(a1) * r]); }
    }
    widthByGroup[G.NEURAL] = 0.9;
  }
  const pathPhase = {};
  // transformer attention: 48 tokens on a ring around the hole; each head's attention drawn as arcs rising off the
  // ring (head 0: neighbours, head 1: mid-range, head 2: a few "attention sink" tokens). Heads take turns glowing.
  {
    const N = 48, R = 30;
    const ang = (k) => (k / N) * Math.PI * 2 + Math.PI / 2;
    const r = mulberry32(1234);
    for (let h = 0; h < 3; h++) {
      const out = segsByGroup[G.ATT0 + h];
      for (let q = 0; q < N; q++) {
        const ks = h === 0 ? [q + 1, q + 2] : h === 1 ? [q + 3 + Math.floor(r() * 3)] : (q % 12 === 0 ? [] : [q - (q % 12)]);
        for (const k0 of ks) {
          if (h === 1 && r() < 0.35) continue;
          const a0 = ang(q), a1 = ang(((k0 % N) + N) % N), d = Math.abs(k0 - q);
          let da = a1 - a0; da = Math.atan2(Math.sin(da), Math.cos(da));
          const lift = 1.6 + d * 1.15;
          for (let i = 0; i < 20; i++) {
            const t0 = i / 20, t1 = (i + 1) / 20;
            const p = (t) => { const a = a0 + da * t, rr = R + Math.sin(Math.PI * t) * lift; return [Math.cos(a) * rr, Math.sin(a) * rr, 0]; };
            out.push(p(t0), p(t1));
          }
        }
      }
      for (let q = 0; q < N; q++) { const a = ang(q); circleSegs(Math.cos(a) * R, Math.sin(a) * R, h === 2 && q % 12 === 0 ? 0.9 : 0.4, 8, out); }
      widthByGroup[G.ATT0 + h] = 0.75;
    }
  }

  let nSeg = 0;
  for (const s of segsByGroup) nSeg += s.length / 2;
  const aA = new Float32Array(nSeg * 3), aB = new Float32Array(nSeg * 3), aG = new Float32Array(nSeg), aW = new Float32Array(nSeg), aPh = new Float32Array(nSeg);
  const groupStart = [];
  {
    const rnd = mulberry32(7);
    let k = 0;
    segsByGroup.forEach((segs, g) => {
      groupStart[g] = k;
      for (let i = 0; i < segs.length; i += 2, k++) {
        aA.set(segs[i], k * 3); aB.set(segs[i + 1], k * 3);
        aG[k] = g; aW[k] = widthByGroup[g]; aPh[k] = pathPhase[g] ? pathPhase[g][(k - groupStart[g])] ?? 0 : rnd();
      }
    });
  }
  const lineGeo = new THREE.InstancedBufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
  lineGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const attrA = new THREE.InstancedBufferAttribute(aA, 3), attrB = new THREE.InstancedBufferAttribute(aB, 3);
  attrA.setUsage(THREE.DynamicDrawUsage); attrB.setUsage(THREE.DynamicDrawUsage);
  lineGeo.setAttribute('aA', attrA);
  lineGeo.setAttribute('aB', attrB);
  lineGeo.setAttribute('aG', new THREE.InstancedBufferAttribute(aG, 1));
  lineGeo.setAttribute('aW', new THREE.InstancedBufferAttribute(aW, 1));
  lineGeo.setAttribute('aPh', new THREE.InstancedBufferAttribute(aPh, 1));
  lineGeo.instanceCount = nSeg;
  const lineMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: U.uTime, uM: { value: Array.from({ length: NG }, () => new THREE.Matrix4()) },
      uGCol: { value: Array.from({ length: NG }, () => new THREE.Color()) }, uGInt: { value: new Array(NG).fill(1) },
      uRes: { value: new THREE.Vector2(1920, 1080) }, uWidth: { value: 3 },
    },
    vertexShader: LINE_VERT, fragmentShader: LINE_FRAG,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true,
  });
  const lines = new THREE.Mesh(lineGeo, lineMat);
  lines.frustumCulled = false;
  lines.renderOrder = 1;
  world.add(lines);

  // ---------------- glyph particles
  const glyphMats = [];
  function glyphLayer(mode, n, seedFn, intensity) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
    const s = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) s.set(seedFn(i), i * 4);
    g.setAttribute('aSeed', new THREE.Float32BufferAttribute(s, 4));
    const m = new THREE.ShaderMaterial({
      defines: { MODE: mode },
      uniforms: { ...U, uAtlas: { value: atlas }, uPx: { value: 600 }, uIntensity: { value: intensity } },
      vertexShader: GLYPH_VERT, fragmentShader: GLYPH_FRAG,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true,
    });
    const p = new THREE.Points(g, m);
    p.frustumCulled = false;
    p.renderOrder = 2;
    world.add(p);
    glyphMats.push(m);
    return m;
  }
  const rnd = mulberry32(42);
  const spiralMat = glyphLayer(0, 3600, () => [rnd(), rnd(), rnd(), rnd()], 1.0);
  const COLS = 280, PER = 16;
  const rainMat = glyphLayer(1, COLS * PER, (i) => { const c = Math.floor(i / PER), k = i % PER; const r = mulberry32(c * 7919 + 1); return [r(), r(), k / PER, r()]; }, 0.85);
  const ringMat = glyphLayer(2, 3 * 240, (i) => { const ring = Math.floor(i / 240), k = i % 240; return [k / 240, ring / 2, 0, 0]; }, 0.9);

  // ---------------- equations of the universe (and of minds), drifting in and out of the dark
  const EQS = [
    'e^(iπ) + 1 = 0', 'E = mc²', 'softmax(QKᵀ / √dₖ) V', 'θ ← θ − η ∇L(θ)', 'σ(x) = 1 / (1 + e⁻ˣ)',
    'H(p) = −Σ p log p', 'P(A|B) = P(B|A) P(A) / P(B)', 'φ = (1 + √5) / 2', 'Gμν + Λgμν = 8πG Tμν / c⁴',
    'iℏ ∂ψ/∂t = Ĥψ', 'S = k A / 4ℓₚ²', 'rₛ = 2GM / c²', 'ReLU(x) = max(0, x)', 'KL(P‖Q) = Σ P log(P/Q)',
    'y = W₂ σ(W₁x + b₁) + b₂', 'T = ℏc³ / 8πGMk', '∂L/∂w = ∂L/∂y · ∂y/∂w', 'ds² = −c²dt² + dx²', 'Fₙ = Fₙ₋₁ + Fₙ₋₂', 'p(x) ∝ e^(−E(x)/T)',
  ];
  const eqSprites = [];
  {
    const r = mulberry32(99);
    EQS.forEach((txt, i) => {
      const cv = document.createElement('canvas');
      const g = cv.getContext('2d');
      const fs = 56;
      g.font = `${fs}px Menlo, "DejaVu Sans Mono", "Hiragino Sans", monospace`;
      const w = Math.ceil(g.measureText(txt).width) + 24;
      cv.width = w; cv.height = fs + 24;
      g.font = `${fs}px Menlo, "DejaVu Sans Mono", "Hiragino Sans", monospace`;
      g.fillStyle = '#fff'; g.textBaseline = 'middle';
      g.fillText(txt, 12, cv.height / 2);
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.SpriteMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, opacity: 0 });
      const sp = new THREE.Sprite(m);
      const az = r() * Math.PI * 2, el = lerp(-0.05, 0.55, r()), R = lerp(80, 125, r());
      sp.position.set(Math.cos(az) * Math.cos(el) * R, Math.sin(el) * R, Math.sin(az) * Math.cos(el) * R);
      const hgt = 2.6 * R / 100;
      sp.scale.set(hgt * cv.width / cv.height, hgt, 1);
      sp.renderOrder = 3;
      world.add(sp);
      eqSprites.push({ sp, m, period: 26 + r() * 18, phase: r(), base: sp.position.clone(), col: i % 3 });
    });
  }

  // ---------------- post
  const fsScene = new THREE.Scene();
  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
  fsQuad.frustumCulled = false;
  fsScene.add(fsQuad);
  const downMat = new THREE.ShaderMaterial({ uniforms: { uSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 }, uThresh: { value: 0.9 } }, vertexShader: FS_VERT, fragmentShader: BLOOM_DOWN, depthTest: false, depthWrite: false });
  const upMat = new THREE.ShaderMaterial({ uniforms: { uSrc: { value: null }, uTexel: { value: new THREE.Vector2() } }, vertexShader: FS_VERT, fragmentShader: BLOOM_UP, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, transparent: true });
  const runPass = (mat, target, clear = true) => {
    fsQuad.material = mat;
    renderer.setRenderTarget(target);
    const ac = renderer.autoClear;
    renderer.autoClear = clear;
    renderer.render(fsScene, fsCam);
    renderer.autoClear = ac;
  };
  const finalMat = new THREE.ShaderMaterial({
    uniforms: {
      uHDR: { value: sceneRT.texture }, uBloom: { value: bloomRT[0].texture }, uAtlas: { value: atlas },
      uBloomK: { value: 0.55 }, uExposure: { value: 1.0 }, uRes: { value: new THREE.Vector2(1, 1) }, uHoleUV: { value: new THREE.Vector2(0.5, 0.5) },
      uCell: { value: 9 }, uAsciiMix: { value: 1 }, uAsciiFull: { value: 0 }, uWave: { value: 0 }, uWaveA: { value: 0 },
      uTime: U.uTime, uAcc: U.uAcc, uLift: U.uLift, uGrid: U.uGrid, uSun: U.uSun,
      uEdgeK: { value: 0.8 }, uBreakK: { value: 0.85 }, uHigh: { value: 0 }, uBands: { value: new Array(32).fill(0) }, uBarsVis: { value: 0 },
      uBW: { value: new THREE.Vector4() }, uBA: { value: new THREE.Vector4() },
    },
    vertexShader: FS_VERT, fragmentShader: FINAL_FRAG, depthTest: false, depthWrite: false,
  });
  const display = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), finalMat);
  display.frustumCulled = false;
  display.renderOrder = 1e6;
  ctx.scene.add(display);

  // ---------------- views
  const VIEWS = [
    { name: 'Event Horizon', c: [0, 6, 46], t: [0, 1.5, 0], fov: 40 },
    { name: 'Altar', c: [-44, -19, 66], t: [0, 7, 0], fov: 44 },
    { name: 'Mandala', c: [4, 82, 10], t: [0, 0, 0], fov: 42 },
    { name: 'Far Shore', c: [118, -4, 150], t: [0, 9, 0], fov: 30 },
  ];
  let viewIdx = 0;
  camera.position.set(...VIEWS[0].c);
  controls.target.set(...VIEWS[0].t);
  camera.fov = VIEWS[0].fov;
  camera.near = 0.5; camera.far = 4000;
  camera.updateProjectionMatrix();
  controls.update?.();
  let glide = null;
  function goView(i) {
    viewIdx = ((i % VIEWS.length) + VIEWS.length) % VIEWS.length;
    const v = VIEWS[viewIdx];
    glide = { t: 0, dur: 4.5, c0: camera.position.clone(), t0: controls.target.clone(), f0: camera.fov, c1: new THREE.Vector3(...v.c), t1: new THREE.Vector3(...v.t), f1: v.fov };
    ctx.toast?.(v.name);
  }

  // ---------------- state & controls
  const pal = clonePal(PPALS[0]);
  const palTarget = clonePal(PPALS[0]);
  let lockedPal = -1;
  const CYCLE = 80, HOLD = 0.55;
  let asciiMode = 0; // 0 mixed, 1 full, 2 pure
  const ASCII_NAMES = ['ASCII: dissolve', 'ASCII: full', 'ASCII: off'];
  let pulseT = 99, nextAutoPulse = 25;
  const selectPal = (i) => { lockedPal = i; ctx.toast?.(i < 0 ? 'Palette: cycling' : `Palette: ${PPALS[i].name}`); };
  const pulse = () => { pulseT = 0; };
  // busyness: 0 Void (just the hole), 1 Zen, 2 Calm, 3 Cosmic, 4 Overload. Each group/layer belongs to a tier and fades in at that level.
  const BUSY_NAMES = ['Void', 'Zen', 'Calm', 'Cosmic', 'Overload'];
  let busy = 3;
  const tierW = [1, 1, 1, 1, 0];
  const TIER = { [G.MERKABA]: 1, [G.GYRO]: 1, [G.METATRON]: 1, [G.FLOWER]: 2, [G.ICOSA]: 2, [G.OCTA]: 2, [G.TESS]: 2, [G.NEURAL]: 2, [G.GOLDEN]: 2,
    [G.DODECA]: 3, [G.LORENZ]: 3, [G.ATT0]: 3, [G.ATT1]: 3, [G.ATT2]: 3, [G.TESS2]: 4, [G.CUBE]: 4 };
  const setBusy = (i) => { busy = ((i % 5) + 5) % 5; ctx.toast?.(`Busyness: ${BUSY_NAMES[busy]}`); };
  // music: `wallrus send audio {"b":[...32 levels 0..1]}` (singularity_audio.py streams cava into this)
  const bands = new Float32Array(32), bandsS = new Float32Array(32);
  let audioLast = -99, musicOn = true, nowT = 0, bassSlow = 0, lastBeat = -9, waveI = 0;
  const beatWaves = [[-99, 0], [-99, 0], [-99, 0], [-99, 0]];
  ctx.onKey?.((key) => {
    const k = String(key).toLowerCase();
    if (k.length === 1 && k >= '1' && k <= '7') selectPal(+k - 1);
    else if (k === 'c') selectPal(-1);
    else if (k === 'g') { asciiMode = (asciiMode + 1) % 3; ctx.toast?.(ASCII_NAMES[asciiMode]); }
    else if (k === 'v') goView(viewIdx + 1);
    else if (k === 'b') setBusy(busy + 1);
    else if (k === 'm') { musicOn = !musicOn; ctx.toast?.(musicOn ? 'Music reactive: on' : 'Music reactive: off'); }
    else if (k === ' ' || k === 'space') pulse();
  });
  ctx.onEvent?.((name, payload) => {
    const idx = payload && typeof payload.index === 'number' ? payload.index : null;
    if (name === 'mood' || name === 'palette') selectPal(idx === null ? -1 : Math.max(-1, Math.min(PPALS.length - 1, idx)));
    else if (name === 'view' || name === 'vista') { if (idx !== null) goView(idx); }
    else if (name === 'ascii') { asciiMode = idx === null ? (asciiMode + 1) % 3 : Math.max(0, Math.min(2, idx)); }
    else if (name === 'pulse') pulse();
    else if (name === 'busy') setBusy(idx === null ? busy + 1 : idx);
    else if (name === 'audio' && payload && Array.isArray(payload.b)) {
      const b = payload.b, n = Math.min(32, b.length);
      for (let i = 0; i < 32; i++) bands[i] = Math.max(0, Math.min(1, +b[Math.floor(i * n / 32)] || 0));
      audioLast = nowT;
    }
  });

  // ---------------- per-frame
  const size = new THREE.Vector2();
  let curW = 0, curH = 0, renderScale = 1, dtEma = 1 / 60, slowT = 0, frame = 0;
  const MAX_PIX = 1664 * 936;
  function resize(W, H) {
    const s = Math.min(1, Math.sqrt(MAX_PIX / (W * H))) * renderScale;
    const w = Math.max(64, Math.round(W * s)), h = Math.max(64, Math.round(H * s));
    sceneRT.setSize(w, h);
    worldRT.setSize(Math.max(32, Math.round(w * WORLD_SCALE)), Math.max(32, Math.round(h * WORLD_SCALE)));
    let bw = Math.ceil(w / 2), bh = Math.ceil(h / 2);
    for (let i = 0; i < BL; i++) { bloomRT[i].setSize(Math.max(2, bw), Math.max(2, bh)); bw = Math.ceil(bw / 2); bh = Math.ceil(bh / 2); }
    lineMat.uniforms.uRes.value.set(w, h);
    lineMat.uniforms.uWidth.value = Math.max(1.6, h / 1080 * 2.6);
    finalMat.uniforms.uRes.value.set(W, H);
    finalMat.uniforms.uCell.value = Math.max(6, Math.round(H / 118));
    curW = W; curH = H;
  }

  const ptr = new THREE.Vector2();
  const UPV = new THREE.Vector3(0, 1, 0);
  const off = new THREE.Vector3(), axis = new THREE.Vector3(), tmp = new THREE.Vector3();
  const vp = new THREE.Matrix4();
  const diskN = new THREE.Vector3(), diskT = new THREE.Vector3(), diskB = new THREE.Vector3();
  const qA = new THREE.Quaternion(), mA = new THREE.Matrix4(), mS = new THREE.Matrix4(), eul = new THREE.Euler();
  let drift = 0;

  ctx.onTick(({ dt, elapsed, pointer, interactive }) => {
    dt = Math.min(dt || 0.016, 0.1);
    frame++;
    const t = elapsed;
    U.uTime.value = t;

    // adaptive resolution
    dtEma = lerp(dtEma, dt, 0.05);
    if (dtEma > 1 / 22) slowT += dt; else slowT = 0;
    renderer.getDrawingBufferSize(size);
    let need = size.x !== curW || size.y !== curH;
    if (slowT > 4 && renderScale > 0.55) { renderScale *= 0.9; slowT = 0; need = true; }
    if (need) resize(size.x, size.y);

    // palette timeline
    if (lockedPal >= 0) mixPal(palTarget, PPALS[lockedPal], PPALS[lockedPal], 0);
    else {
      const tl = t / CYCLE, i = Math.floor(tl) % PPALS.length, f = tl - Math.floor(tl);
      mixPal(palTarget, PPALS[i], PPALS[(i + 1) % PPALS.length], sstep(HOLD, 1, f));
    }
    approachPal(pal, palTarget, frame < 3 ? 1 : 1 - Math.exp(-dt / 2.2));
    U.uZen.value.copy(pal.zen); U.uHor.value.copy(pal.hor); U.uGlow.value.copy(pal.glow); U.uSun.value.copy(pal.sun);
    U.uLit.value.copy(pal.lit); U.uDark.value.copy(pal.dark); U.uAcc.value.copy(pal.acc); U.uGrid.value.copy(pal.grid); U.uLift.value.copy(pal.lift);
    U.uStars.value = pal.stars; U.uSky.value = pal.sky;

    // pulses
    if (t > nextAutoPulse) { pulse(); nextAutoPulse = t + 40 + Math.random() * 25; }
    pulseT += dt;
    U.uPulseT.value = pulseT;
    U.uPulseA.value = pulseT < 6 ? Math.exp(-pulseT * 0.7) * sstep(0, 0.15, pulseT) : 0;

    // audio
    nowT = t;
    const live = musicOn && t - audioLast < 1.5;
    for (let i = 0; i < 32; i++) {
      const tg = live ? bands[i] : 0;
      bandsS[i] = lerp(bandsS[i], tg, 1 - Math.exp(-dt * (tg > bandsS[i] ? 28 : 7)));
      finalMat.uniforms.uBands.value[i] = bandsS[i];
    }
    let bass = 0, high = 0;
    for (let i = 0; i < 4; i++) bass += bandsS[i] / 4;
    for (let i = 16; i < 32; i++) high += bandsS[i] / 16;
    bassSlow = lerp(bassSlow, bass, 1 - Math.exp(-dt / 1.2));
    if (live && bass > 0.22 && bass - bassSlow > 0.1 && t - lastBeat > 0.42) {
      lastBeat = t;
      beatWaves[waveI] = [t, Math.min(0.85, 0.3 + (bass - bassSlow) * 2.5)];
      waveI = (waveI + 1) % 4;
    }
    const fu0 = finalMat.uniforms;
    fu0.uBarsVis.value = lerp(fu0.uBarsVis.value, live ? 1 : 0, 1 - Math.exp(-dt * 3));
    fu0.uHigh.value = high;
    for (let k = 0; k < 4; k++) {
      const age = t - beatWaves[k][0];
      fu0.uBW.value.setComponent(k, 0.14 + age * 0.9);
      fu0.uBA.value.setComponent(k, age < 2 ? beatWaves[k][1] * Math.exp(-age * 2.2) * sstep(0, 0.05, age) : 0);
    }
    U.uBeat.value = bass * fu0.uBarsVis.value * 0.6;
    // busyness tiers
    const tk = 1 - Math.exp(-dt * 1.5);
    for (let i = 1; i < 5; i++) tierW[i] = lerp(tierW[i], busy >= i ? 1 : 0, tk);
    fu0.uEdgeK.value = lerp(fu0.uEdgeK.value, [0.12, 0.3, 0.6, 0.8, 0.95][busy], tk);
    fu0.uBreakK.value = lerp(fu0.uBreakK.value, [0, 0, 0.35, 0.85, 1][busy], tk);
    spiralMat.uniforms.uIntensity.value = tierW[1] * (0.5 + 0.5 * tierW[2] + 0.3 * tierW[4]) * (1 + bass * 0.6);
    spiralMat.visible = tierW[1] > 0.01;
    ringMat.uniforms.uIntensity.value = 0.9 * tierW[2];
    rainMat.uniforms.uIntensity.value = 0.85 * tierW[3] + 0.4 * tierW[4];
    rainMat.visible = tierW[3] + tierW[4] > 0.01;
    ringMat.visible = tierW[2] > 0.01;
    worldMat.uniforms.uGeo.value = tierW[1];
    lines.visible = tierW[1] > 0.01;

    // disk orientation with a slow precession
    diskN.set(0.13 + Math.sin(t * 0.021) * 0.05, 1, -0.2 + Math.cos(t * 0.017) * 0.05).normalize();
    diskT.set(1, 0, 0).sub(tmp.copy(diskN).multiplyScalar(diskN.x)).normalize();
    diskB.crossVectors(diskT, diskN).normalize();
    U.uDN.value.copy(diskN); U.uDT.value.copy(diskT); U.uDB.value.copy(diskB);

    // camera: glide, slow drift, cursor parallax
    if (glide) {
      if (pointer?.down) glide = null;
      else {
        glide.t += dt;
        let u = Math.min(1, glide.t / glide.dur);
        u = u * u * u * (u * (u * 6 - 15) + 10);
        camera.position.lerpVectors(glide.c0, glide.c1, u);
        controls.target.lerpVectors(glide.t0, glide.t1, u);
        camera.fov = lerp(glide.f0, glide.f1, u);
        camera.updateProjectionMatrix();
        if (u >= 1) glide = null;
      }
    }
    const isInteractive = interactive ?? ctx.interactive;
    if (!isInteractive) drift += dt * 0.011;
    cam.fov = camera.fov;
    cam.aspect = sceneRT.width / sceneRT.height;
    off.subVectors(camera.position, controls.target).applyAxisAngle(UPV, drift);
    let nx = 0, ny = 0;
    if (pointer && !isInteractive) {
      if (Number.isFinite(pointer.nx) && Number.isFinite(pointer.ny)) { nx = pointer.nx; ny = pointer.ny; }
      else if (Number.isFinite(pointer.x) && Number.isFinite(pointer.y) && Math.abs(pointer.x) <= 1.5) { nx = pointer.x; ny = pointer.y; }
    }
    const pk = 1 - Math.exp(-dt * 2.0);
    ptr.x += (THREE.MathUtils.clamp(nx, -1, 1) - ptr.x) * pk;
    ptr.y += (THREE.MathUtils.clamp(ny, -1, 1) - ptr.y) * pk;
    off.applyAxisAngle(UPV, -ptr.x * 0.05);
    axis.crossVectors(off, UPV).normalize();
    off.applyAxisAngle(axis, -ptr.y * 0.025);
    cam.position.copy(controls.target).add(off);
    cam.up.set(0, 1, 0);
    cam.lookAt(controls.target);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    worldMat.uniforms.uInvVP.value.copy(vp).invert();
    worldMat.uniforms.uCamPos.value.copy(cam.position);
    tmp.set(0, 0, 0).project(cam);
    finalMat.uniforms.uHoleUV.value.set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5);

    // sacred geometry motion
    const M = lineMat.uniforms.uM.value, GC = lineMat.uniforms.uGCol.value, GI = lineMat.uniforms.uGInt.value;
    const breathe = (ph, sp) => 0.75 + 0.25 * Math.sin(t * sp + ph);
    const pulseBoost = 1 + U.uPulseA.value * 1.5;
    const setG = (g, rx, ry, rz, s, col, k) => {
      eul.set(rx, ry, rz, 'YXZ');
      M[g].makeRotationFromEuler(eul).multiply(mS.makeScale(s, s, s));
      GC[g].copy(col);
      GI[g] = k * pulseBoost * 0.55;
    };
    setG(G.MERKABA, t * 0.05, t * 0.11, 0, 1 + 0.03 * Math.sin(t * 0.4), pal.sun, 0.75 * breathe(0, 0.3));
    setG(G.OCTA, -t * 0.09, -t * 0.07, t * 0.05, 1, pal.glow, 0.45 * breathe(1, 0.5));
    setG(G.ICOSA, t * 0.023, -t * 0.041, t * 0.017, 1, pal.acc, 0.3 * breathe(2, 0.23));
    setG(G.DODECA, -t * 0.012, t * 0.019, 0, 1, pal.grid, 0.14 * breathe(3, 0.17));
    setG(G.CUBE, t * 0.008, t * 0.013, t * 0.006, 1, pal.grid, 0.18);
    // metatron halo stands behind the hole, facing the camera, turning slowly
    {
      tmp.subVectors(cam.position, controls.target).normalize();
      qA.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tmp);
      M[G.METATRON].makeRotationFromQuaternion(qA).multiply(mA.makeRotationZ(t * 0.015)).multiply(mS.makeScale(1.65, 1.65, 1.65));
      M[G.METATRON].setPosition(tmp.multiplyScalar(-12));
      GC[G.METATRON].copy(pal.acc); GI[G.METATRON] = 0.1 * breathe(4, 0.13) * pulseBoost;
    }
    // gyro & flower follow the disk plane
    {
      const basis = mA.makeBasis(diskT, diskN, diskB);
      M[G.GYRO].copy(basis).multiply(mS.makeRotationY(t * 0.02));
      GC[G.GYRO].copy(pal.grid); GI[G.GYRO] = 0.1 * pulseBoost;
      M[G.FLOWER].copy(basis).multiply(mS.makeRotationY(-t * 0.03));
      GC[G.FLOWER].copy(pal.sun); GI[G.FLOWER] = 0.07 * breathe(6, 0.4) * pulseBoost;
    }
    // tesseract: rotate in 4D, perspective-project to 3D
    {
      const a = t * 0.13, b = t * 0.087, c = t * 0.051;
      const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
      const P = T4.map(([x, y, z, w]) => {
        let x1 = x * ca - w * sa, w1 = x * sa + w * ca;          // xw
        let y1 = y * cb - w1 * sb, w2 = y * sb + w1 * cb;        // yw
        let z1 = z * cc - x1 * sc, x2 = z * sc + x1 * cc;        // zx
        const k = 1 / (2.6 - w2);
        return [x2 * k, y1 * k, z1 * k];
      });
      for (const [g, s] of [[G.TESS, 19], [G.TESS2, 10]]) {
        let k = groupStart[g];
        for (const [i, j] of T4E) {
          aA[k * 3] = P[i][0] * s; aA[k * 3 + 1] = P[i][1] * s; aA[k * 3 + 2] = P[i][2] * s;
          aB[k * 3] = P[j][0] * s; aB[k * 3 + 1] = P[j][1] * s; aB[k * 3 + 2] = P[j][2] * s;
          k++;
        }
      }
      attrA.needsUpdate = true; attrB.needsUpdate = true;
      M[G.TESS].makeRotationY(t * 0.01); GC[G.TESS].copy(pal.glow); GI[G.TESS] = 0.24 * breathe(7, 0.21) * pulseBoost;
      M[G.TESS2].makeRotationX(-t * 0.02); GC[G.TESS2].copy(pal.acc); GI[G.TESS2] = 0.3 * breathe(8, 0.3) * pulseBoost;
    }

    // AI & cosmos groups
    {
      M[G.NEURAL].makeRotationY(t * 0.006); GC[G.NEURAL].copy(pal.grid); GI[G.NEURAL] = 0.5 * breathe(9, 0.19) * pulseBoost;
      tmp.subVectors(cam.position, controls.target).normalize();
      qA.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tmp);
      for (let h = 0; h < 3; h++) {
        M[G.ATT0 + h].makeRotationFromQuaternion(qA).multiply(mA.makeRotationZ(t * 0.01));
        M[G.ATT0 + h].setPosition(tmp.x * -20, tmp.y * -20, tmp.z * -20);
        const w = 0.5 + 0.5 * Math.cos((t / 14 - h / 3) * Math.PI * 2);
        GC[G.ATT0 + h].copy(h === 1 ? pal.sun : pal.acc);
        GI[G.ATT0 + h] = 0.26 * Math.pow(w, 3) * pulseBoost;
      }
    }
    {
      const beatK = 1 + U.uBeat.value * 0.9;
      for (let g = 0; g < NG; g++) GI[g] *= tierW[TIER[g] ?? 0] * beatK;
    }
    for (const e of eqSprites) {
      const u = ((t / e.period + e.phase) % 1);
      e.m.opacity = Math.pow(Math.sin(Math.PI * sstep(0, 0.45, u)), 2) * 0.55 * (1 + U.uPulseA.value) * tierW[2];
      e.sp.visible = e.m.opacity > 0.002;
      e.m.color.copy(e.col === 0 ? pal.acc : e.col === 1 ? pal.glow : pal.grid);
      e.sp.position.copy(e.base).addScaledVector(UPV, Math.sin(t * 0.05 + e.phase * 6) * 3);
    }

    // glyph layers
    const px = sceneRT.height / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2));
    for (const m of glyphMats) m.uniforms.uPx.value = px;

    // render world
    runPass(worldMat, worldRT);
    renderer.setRenderTarget(sceneRT);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, true, true);
    renderer.render(world, cam);

    // bloom
    let src = sceneRT;
    for (let i = 0; i < BL; i++) {
      downMat.uniforms.uSrc.value = src.texture;
      downMat.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
      downMat.uniforms.uFirst.value = i === 0 ? 1 : 0;
      runPass(downMat, bloomRT[i]);
      src = bloomRT[i];
    }
    for (let i = BL - 2; i >= 0; i--) {
      upMat.uniforms.uSrc.value = bloomRT[i + 1].texture;
      upMat.uniforms.uTexel.value.set(1 / bloomRT[i + 1].width, 1 / bloomRT[i + 1].height);
      runPass(upMat, bloomRT[i], false);
    }
    renderer.setRenderTarget(null);

    // final grade + ASCII
    const fu = finalMat.uniforms;
    fu.uBloomK.value = 0.5 + U.uPulseA.value * 0.8;
    fu.uAsciiMix.value = lerp(fu.uAsciiMix.value, asciiMode === 2 ? 0 : 1, 1 - Math.exp(-dt * 2));
    fu.uAsciiFull.value = lerp(fu.uAsciiFull.value, asciiMode === 1 ? 1 : 0, 1 - Math.exp(-dt * 2));
    fu.uWave.value = pulseT * 0.42;
    fu.uWaveA.value = pulseT < 5 ? sstep(0, 0.2, pulseT) * (1 - sstep(2.5, 5, pulseT)) : 0;
  });
}
