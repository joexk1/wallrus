// Frostmere Citadel — a hand-painted, tiered winter town in a snowy mountain valley.
// Street level with a frost-tram, a market terrace, the bailey and the keep, crowned by a
// giant snow-owl. Painterly canvas textures + baked lantern light + moonlit shadows.
// Themes: 1 Moonlit · 2 Golden Dusk · 3 Aurora · 4 Blizzard Dawn · Space cycles.
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const meta = {
  title: 'Frostmere Citadel',
  category: 'Nature & Water',
  author: 'Joe',
  description: 'A hand-painted winter citadel in a snowy mountain valley: frost-tram, cable car, market terrace, keep and a giant snow-owl. Four themes.',
  controls: [
    { key: '1', label: 'Moonlit' },
    { key: '2', label: 'Golden Dusk' },
    { key: '3', label: 'Aurora' },
    { key: '4', label: 'Blizzard Dawn' },
    { key: 'Space', label: 'Next theme' },
  ],
};

// ============================================================================ utils
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rnd = mulberry32(1187);
const R = (a, b) => a + (b - a) * rnd();
const RI = (a, b) => Math.floor(R(a, b + 1));
const pick = (a) => a[Math.floor(rnd() * a.length)];
const V3 = THREE.Vector3;
const PI = Math.PI;
const C = (h) => new THREE.Color(h);

// geometry cache
const GC = new Map();
function cached(key, mk) { if (!GC.has(key)) GC.set(key, mk()); return GC.get(key); }
const box = (w, h, d) => cached(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const rbox = (w, h, d, r = 0.05, s = 1) => cached(`r${w},${h},${d},${r},${s}`, () => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3)));
const cyl = (rt, rb, h, seg = 12, open = false) => cached(`c${rt},${rb},${h},${seg},${open}`, () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open));
const cone = (r, h, seg = 10) => cached(`k${r},${h},${seg}`, () => new THREE.ConeGeometry(r, h, seg));
const sph = (r, ws = 12, hs = 8) => cached(`s${r},${ws},${hs}`, () => new THREE.SphereGeometry(r, ws, hs));
const tor = (r, t, rs = 6, ts = 16) => cached(`t${r},${t},${rs},${ts}`, () => new THREE.TorusGeometry(r, t, rs, ts));

// ============================================================================ transform stack
let T = new THREE.Matrix4();
const TS = [];
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new V3(), _p = new V3();
function push(x = 0, y = 0, z = 0, ry = 0) {
  TS.push(T);
  T = T.clone().multiply(new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), _s.set(1, 1, 1)));
}
function pop() { T = TS.pop(); }
const W = (x, y, z) => new V3(x, y, z).applyMatrix4(T);
function worldYaw() { const q = new THREE.Quaternion(); T.decompose(_p, q, _s); return new THREE.Euler().setFromQuaternion(q, 'YXZ').y; }

// baked lights: {p, c, r, i}
const LIGHTS = [];
function lamp(x, y, z, color = '#ffa552', r = 2.2, i = 1) { LIGHTS.push({ p: W(x, y, z), c: C(color), r, i }); }

// ============================================================================ painterly textures
function canvasTex(size, draw, repeat = true) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d');
  draw(g, size);
  const t = new THREE.CanvasTexture(cv);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function wrapDraw(size, x, y, r, fn) {
  for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
    const xx = x + ox, yy = y + oy;
    if (xx + r < 0 || xx - r > size || yy + r < 0 || yy - r > size) continue;
    fn(xx, yy);
  }
}
function stroke(g, size, x, y, len, wid, ang, rgb, a) {
  wrapDraw(size, x, y, len, (xx, yy) => {
    g.save(); g.translate(xx, yy); g.rotate(ang);
    const gr = g.createLinearGradient(-len / 2, 0, len / 2, 0);
    gr.addColorStop(0, `rgba(${rgb},0)`); gr.addColorStop(0.2, `rgba(${rgb},${a})`);
    gr.addColorStop(0.8, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.beginPath(); g.ellipse(0, 0, len / 2, wid / 2, 0, 0, PI * 2); g.fill();
    g.globalAlpha = a * 0.5; g.strokeStyle = `rgba(${rgb},1)`; g.lineWidth = 1;
    for (let k = 0; k < 3; k++) { const o = (k - 1) * wid * 0.25; g.beginPath(); g.moveTo(-len * 0.4, o); g.lineTo(len * 0.4, o + R(-1, 1)); g.stroke(); }
    g.restore();
  });
}
const shade = (v, tint = [0, 0, 0]) => `${Math.round(v + tint[0])},${Math.round(v + tint[1])},${Math.round(v + tint[2])}`;

function texPlaster() {
  return canvasTex(512, (g, s) => {
    g.fillStyle = 'rgb(226,222,214)'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i++) {
      const v = R(196, 250); const t = pick([[4, 0, -6], [-4, -2, 6], [6, 3, -2], [0, 0, 0]]);
      stroke(g, s, R(0, s), R(0, s), R(30, 110), R(8, 26), R(-0.5, 0.5) + (rnd() < 0.3 ? PI / 2 : 0), shade(v, t), R(0.05, 0.16));
    }
  });
}
function texStone() {
  return canvasTex(512, (g, s) => {
    g.fillStyle = 'rgb(118,112,110)'; g.fillRect(0, 0, s, s);
    const rh = 64;
    for (let row = 0; row < s / rh; row++) {
      let x = row % 2 ? -R(20, 60) : 0;
      while (x < s) {
        const bw = R(70, 140); const v = R(178, 232); const t = pick([[6, 2, -4], [-3, 0, 6], [0, 0, 0], [4, 4, 0]]);
        const x0 = x + 3, y0 = row * rh + 3, w = bw - 6, h = rh - 6;
        g.fillStyle = `rgb(${shade(v, t)})`;
        g.beginPath(); g.roundRect(x0, y0, w, h, 9); g.fill();
        if (x0 + w > s) { g.beginPath(); g.roundRect(x0 - s, y0, w, h, 9); g.fill(); }
        for (let k = 0; k < 7; k++) {
          const cx = x0 + R(8, w - 8), cy = y0 + R(8, h - 8);
          g.fillStyle = `rgba(${shade(v + R(-28, 24), t)},0.35)`;
          g.beginPath(); g.ellipse(cx, cy, R(6, 22), R(3, 9), R(-0.4, 0.4), 0, PI * 2); g.fill();
        }
        g.fillStyle = 'rgba(255,250,240,0.28)'; g.fillRect(x0 + 4, y0 + 2, w - 8, 4);
        g.fillStyle = 'rgba(40,34,40,0.22)'; g.fillRect(x0 + 4, y0 + h - 5, w - 8, 5);
        x += bw;
      }
    }
  });
}
function texWood() {
  return canvasTex(512, (g, s) => {
    g.fillStyle = 'rgb(90,70,60)'; g.fillRect(0, 0, s, s);
    const pw = 64;
    for (let i = 0; i < s / pw; i++) {
      const v = R(185, 225);
      g.fillStyle = `rgb(${shade(v, [8, 0, -8])})`; g.fillRect(i * pw + 3, 0, pw - 6, s);
      for (let k = 0; k < 26; k++) {
        g.strokeStyle = `rgba(${shade(v - R(30, 60), [6, 0, -6])},${R(0.15, 0.4)})`; g.lineWidth = R(1, 3);
        const x = i * pw + R(6, pw - 6); g.beginPath(); g.moveTo(x, 0);
        for (let y = 0; y <= s; y += 32) g.lineTo(x + Math.sin(y * 0.03 + k) * R(1, 3), y);
        g.stroke();
      }
      if (rnd() < 0.6) { g.fillStyle = 'rgba(70,50,40,0.5)'; g.beginPath(); g.ellipse(i * pw + R(16, pw - 16), R(0, s), 5, 9, 0, 0, PI * 2); g.fill(); }
      g.fillStyle = 'rgba(255,240,220,0.18)'; g.fillRect(i * pw + 4, 0, 4, s);
    }
  });
}
function texShingle() {
  return canvasTex(512, (g, s) => {
    g.fillStyle = 'rgb(80,82,96)'; g.fillRect(0, 0, s, s);
    const rh = 42, tw = 52;
    for (let row = 0; row < Math.ceil(s / rh) + 1; row++) {
      const off = row % 2 ? tw / 2 : 0;
      for (let x = -tw; x < s + tw; x += tw) {
        const v = R(178, 232); const t = pick([[0, 2, 8], [6, 0, -4], [0, 0, 0]]);
        const x0 = x + off + 2, y0 = row * rh - 6, w = tw - 4, h = rh + 6;
        const gr = g.createLinearGradient(0, y0, 0, y0 + h);
        gr.addColorStop(0, `rgb(${shade(v - 40, t)})`); gr.addColorStop(0.75, `rgb(${shade(v, t)})`); gr.addColorStop(1, `rgb(${shade(v + 14, t)})`);
        g.fillStyle = gr;
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + w, y0); g.lineTo(x0 + w, y0 + h - 12);
        g.quadraticCurveTo(x0 + w, y0 + h, x0 + w / 2, y0 + h); g.quadraticCurveTo(x0, y0 + h, x0, y0 + h - 12); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(30,28,40,0.35)'; g.lineWidth = 2; g.stroke();
      }
    }
  });
}
function texSnow() {
  return canvasTex(512, (g, s) => {
    g.fillStyle = 'rgb(244,246,250)'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 500; i++) stroke(g, s, R(0, s), R(0, s), R(40, 140), R(10, 30), R(-0.3, 0.3), shade(R(222, 255), [-4, 0, 6]), R(0.08, 0.2));
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,255,255,${R(0.3, 0.9)})`; g.fillRect(R(0, s), R(0, s), 1.5, 1.5); }
  });
}
function texCobble() {
  return canvasTex(512, (g, s) => {
    g.fillStyle = 'rgb(96,92,100)'; g.fillRect(0, 0, s, s);
    for (let row = 0; row < 12; row++) for (let i = 0; i < 12; i++) {
      const x = i * 44 + (row % 2) * 22 + R(-4, 4), y = row * 44 + R(-4, 4);
      const v = R(165, 220), t = pick([[6, 2, -4], [-2, 0, 6], [0, 0, 0]]);
      wrapDraw(s, x, y, 30, (xx, yy) => {
        g.fillStyle = `rgb(${shade(v, t)})`; g.beginPath(); g.ellipse(xx, yy, R(17, 21), R(15, 19), R(0, PI), 0, PI * 2); g.fill();
        g.fillStyle = 'rgba(255,250,245,0.28)'; g.beginPath(); g.ellipse(xx - 4, yy - 5, 9, 5, -0.4, 0, PI * 2); g.fill();
      });
    }
  });
}
function texFoliage() {
  return canvasTex(256, (g, s) => {
    g.fillStyle = 'rgb(170,190,170)'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 700; i++) stroke(g, s, R(0, s), R(0, s), R(10, 30), R(3, 7), R(-1.2, 1.2) + PI / 2, shade(R(120, 250), [-10, 8, -6]), R(0.25, 0.6));
  });
}

// ============================================================================ sign textures
function signTex(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'); draw(g, w, h);
  // painterly wash on top
  for (let i = 0; i < 60; i++) {
    g.fillStyle = `rgba(${rnd() < 0.5 ? '255,250,240' : '20,10,30'},${R(0.02, 0.06)})`;
    g.beginPath(); g.ellipse(R(0, w), R(0, h), R(10, w / 4), R(4, h / 6), R(0, PI), 0, PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const SERIF = '"Cinzel","Trajan Pro",Georgia,"DejaVu Serif",serif';
function plank(g, w, h, bg, border) {
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(0,0,0,${R(0.03, 0.08)})`; g.lineWidth = R(1, 3); const y = R(0, h); g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w / 3, y + R(-6, 6), (2 * w) / 3, y + R(-6, 6), w, y + R(-4, 4)); g.stroke(); }
  g.strokeStyle = border; g.lineWidth = Math.max(6, h * 0.05); g.strokeRect(g.lineWidth / 2 + 4, g.lineWidth / 2 + 4, w - g.lineWidth - 8, h - g.lineWidth - 8);
}
function label(g, txt, x, y, size, fill, stroke2) {
  g.font = `700 ${size}px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (stroke2) { g.lineWidth = size * 0.12; g.strokeStyle = stroke2; g.strokeText(txt, x, y); }
  g.fillStyle = fill; g.fillText(txt, x, y);
}
const ICONS = {
  mug(g, x, y, s, c) { g.fillStyle = c; g.beginPath(); g.roundRect(x - s * 0.35, y - s * 0.3, s * 0.55, s * 0.7, s * 0.06); g.fill(); g.lineWidth = s * 0.09; g.strokeStyle = c; g.beginPath(); g.arc(x + s * 0.24, y + s * 0.05, s * 0.17, -PI / 2, PI / 2); g.stroke(); g.fillStyle = '#fff6e6'; g.beginPath(); g.ellipse(x - s * 0.08, y - s * 0.32, s * 0.33, s * 0.12, 0, 0, PI * 2); g.fill(); },
  anvil(g, x, y, s, c) { g.fillStyle = c; g.beginPath(); g.moveTo(x - s * 0.5, y - s * 0.2); g.lineTo(x + s * 0.3, y - s * 0.2); g.quadraticCurveTo(x + s * 0.55, y - s * 0.18, x + s * 0.5, y - s * 0.05); g.lineTo(x + s * 0.15, y); g.lineTo(x + s * 0.12, y + s * 0.2); g.lineTo(x + s * 0.3, y + s * 0.35); g.lineTo(x - s * 0.35, y + s * 0.35); g.lineTo(x - s * 0.15, y + s * 0.2); g.lineTo(x - s * 0.18, y); g.lineTo(x - s * 0.45, y - s * 0.05); g.fill(); },
  potion(g, x, y, s, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y + s * 0.12, s * 0.3, 0, PI * 2); g.fill(); g.fillRect(x - s * 0.09, y - s * 0.38, s * 0.18, s * 0.3); g.fillStyle = '#7dffb0'; g.beginPath(); g.arc(x, y + s * 0.16, s * 0.22, 0.15, PI - 0.15); g.fill(); g.fillStyle = '#a0522d'; g.fillRect(x - s * 0.11, y - s * 0.46, s * 0.22, s * 0.1); },
  bread(g, x, y, s, c) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, s * 0.48, s * 0.26, -0.15, 0, PI * 2); g.fill(); g.strokeStyle = '#fff1d0'; g.lineWidth = s * 0.05; for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(x + i * s * 0.18 - s * 0.06, y - s * 0.16); g.lineTo(x + i * s * 0.18 + s * 0.08, y + s * 0.12); g.stroke(); } },
  raven(g, x, y, s, c) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y + s * 0.05, s * 0.3, s * 0.2, -0.3, 0, PI * 2); g.fill(); g.beginPath(); g.arc(x + s * 0.25, y - s * 0.15, s * 0.13, 0, PI * 2); g.fill(); g.beginPath(); g.moveTo(x + s * 0.36, y - s * 0.17); g.lineTo(x + s * 0.52, y - s * 0.12); g.lineTo(x + s * 0.36, y - s * 0.1); g.fill(); g.beginPath(); g.moveTo(x - s * 0.2, y); g.lineTo(x - s * 0.55, y + s * 0.2); g.lineTo(x - s * 0.15, y + s * 0.18); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + s * 0.28, y - s * 0.17, s * 0.03, 0, PI * 2); g.fill(); },
  dragon(g, x, y, s, c) { g.fillStyle = c; g.beginPath(); g.moveTo(x - s * 0.5, y + s * 0.25); g.quadraticCurveTo(x - s * 0.2, y + s * 0.35, x, y + s * 0.1); g.quadraticCurveTo(x + s * 0.2, y - s * 0.1, x + s * 0.35, y - s * 0.05); g.lineTo(x + s * 0.5, y - s * 0.12); g.lineTo(x + s * 0.38, y + s * 0.02); g.quadraticCurveTo(x + s * 0.15, y + s * 0.1, x + s * 0.05, y + s * 0.28); g.quadraticCurveTo(x - s * 0.25, y + s * 0.45, x - s * 0.5, y + s * 0.25); g.fill(); g.beginPath(); g.moveTo(x - s * 0.05, y + s * 0.05); g.lineTo(x - s * 0.3, y - s * 0.4); g.lineTo(x - s * 0.1, y - s * 0.2); g.lineTo(x + s * 0.02, y - s * 0.42); g.lineTo(x + s * 0.12, y - s * 0.05); g.fill(); g.fillStyle = '#ffd76a'; g.beginPath(); g.arc(x + s * 0.36, y - s * 0.08, s * 0.025, 0, PI * 2); g.fill(); },
  key(g, x, y, s, c) { g.strokeStyle = c; g.lineWidth = s * 0.09; g.beginPath(); g.arc(x - s * 0.25, y, s * 0.16, 0, PI * 2); g.stroke(); g.beginPath(); g.moveTo(x - s * 0.09, y); g.lineTo(x + s * 0.45, y); g.moveTo(x + s * 0.3, y); g.lineTo(x + s * 0.3, y + s * 0.15); g.moveTo(x + s * 0.42, y); g.lineTo(x + s * 0.42, y + s * 0.12); g.stroke(); },
  moon(g, x, y, s, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, s * 0.4, 0, PI * 2); g.fill(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(x + s * 0.18, y - s * 0.1, s * 0.34, 0, PI * 2); g.fill(); g.globalCompositeOperation = 'source-over'; },
  snowflake(g, x, y, s, c) { g.strokeStyle = c; g.lineWidth = s * 0.07; g.lineCap = 'round'; for (let i = 0; i < 6; i++) { const a = (i * PI) / 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * s * 0.45, y + Math.sin(a) * s * 0.45); g.stroke(); const bx = x + Math.cos(a) * s * 0.28, by = y + Math.sin(a) * s * 0.28; for (const d of [-0.6, 0.6]) { g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + Math.cos(a + d) * s * 0.14, by + Math.sin(a + d) * s * 0.14); g.stroke(); } } },
  owl(g, x, y, s, c) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y + s * 0.08, s * 0.3, s * 0.36, 0, 0, PI * 2); g.fill(); g.beginPath(); g.moveTo(x - s * 0.28, y - s * 0.2); g.lineTo(x - s * 0.2, y - s * 0.45); g.lineTo(x - s * 0.05, y - s * 0.25); g.moveTo(x + s * 0.28, y - s * 0.2); g.lineTo(x + s * 0.2, y - s * 0.45); g.lineTo(x + s * 0.05, y - s * 0.25); g.fill(); g.fillStyle = '#fff6d8'; for (const sx of [-1, 1]) { g.beginPath(); g.arc(x + sx * s * 0.12, y - s * 0.08, s * 0.1, 0, PI * 2); g.fill(); } g.fillStyle = '#1d1a2a'; for (const sx of [-1, 1]) { g.beginPath(); g.arc(x + sx * s * 0.12, y - s * 0.08, s * 0.045, 0, PI * 2); g.fill(); } },
};
function makeSignTextures() {
  const T2 = {};
  T2.tavern = signTex(512, 256, (g, w, h) => { plank(g, w, h, '#6b2d2a', '#d8a446'); ICONS.mug(g, 92, h / 2, 130, '#e8b64c'); label(g, 'FROSTED', 300, 92, 58, '#f6dfa8', '#2a1210'); label(g, 'FLAGON', 300, 168, 70, '#f6dfa8', '#2a1210'); });
  T2.smith = signTex(256, 256, (g, w, h) => { g.fillStyle = '#2b2a33'; g.beginPath(); g.arc(128, 128, 124, 0, PI * 2); g.fill(); g.strokeStyle = '#c98b3c'; g.lineWidth = 12; g.stroke(); ICONS.anvil(g, 128, 120, 150, '#f0a04b'); label(g, 'IRON & EMBER', 128, 205, 24, '#f0d6a8'); });
  T2.potion = signTex(160, 512, (g, w, h) => { plank(g, w, h, '#123b39', '#7fe3c4'); ICONS.potion(g, 80, 90, 110, '#cfe9e3'); const runes = ['ᚨ', 'ᛚ', 'ᚲ', 'ᛖ', 'ᛗ']; runes.forEach((r, i) => label(g, r, 80, 190 + i * 62, 54, '#8fffd9', '#06201d')); });
  T2.bakery = signTex(512, 200, (g, w, h) => { plank(g, w, h, '#f3dcb0', '#7a4a26'); ICONS.bread(g, 90, h / 2, 130, '#c97b36'); label(g, 'HEARTHLOAF', 310, h / 2 + 4, 58, '#5a2f17'); });
  T2.post = signTex(512, 200, (g, w, h) => { plank(g, w, h, '#1f2c4a', '#d9b86a'); ICONS.raven(g, 92, h / 2, 140, '#0d0f18'); label(g, 'RAVEN POST', 310, h / 2 + 4, 56, '#f2e2b8', '#0b1020'); });
  T2.inn = signTex(512, 256, (g, w, h) => { plank(g, w, h, '#3a2350', '#e2b85a'); ICONS.dragon(g, 110, h / 2, 170, '#c9475a'); label(g, 'SLEEPING', 320, 92, 52, '#f5e2b2', '#1a0d24'); label(g, 'DRAKE INN', 320, 165, 56, '#f5e2b2', '#1a0d24'); });
  T2.lantern = signTex(512, 200, (g, w, h) => { plank(g, w, h, '#2c4a33', '#e5c27a'); ICONS.key(g, 92, h / 2, 130, '#f1d38a'); label(g, 'CLOCKS & KEYS', 312, h / 2 + 4, 46, '#f6eac6', '#122016'); });
  T2.est = signTex(256, 256, (g) => { g.fillStyle = '#b98a3a'; g.beginPath(); g.arc(128, 128, 122, 0, PI * 2); g.fill(); g.strokeStyle = '#6b4a1c'; g.lineWidth = 10; g.stroke(); g.fillStyle = '#4a3416'; g.fillRect(104, 104, 48, 48); g.fillStyle = '#d8b062'; g.fillRect(112, 112, 32, 32); label(g, 'EST', 128, 62, 34, '#4a3416'); label(g, '1187', 128, 196, 44, '#4a3416'); });
  T2.billboard = signTex(768, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#3a1a78'); gr.addColorStop(0.55, '#7b2fb0'); gr.addColorStop(1, '#ff6fa8'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(255,255,255,${R(0.2, 0.9)})`; g.beginPath(); g.arc(R(0, w), R(0, h), R(1, 3), 0, PI * 2); g.fill(); }
    ICONS.moon(g, 190, 220, 300, '#ffe9a8');
    ICONS.potion(g, 560, 240, 260, '#e9f6ff');
    label(g, 'MOONBREW', w / 2, 425, 96, '#fff3c8', '#2a0e4a');
    label(g, 'elixir of the long night', w / 2, 482, 34, '#ffd6f0');
  });
  T2.tram = signTex(256, 64, (g, w, h) => { g.fillStyle = '#121418'; g.fillRect(0, 0, w, h); label(g, '4 · CITADEL', w / 2, h / 2 + 2, 34, '#ffcf6a'); });
  T2.stop = signTex(256, 256, (g) => { g.fillStyle = '#e9e2cc'; g.beginPath(); g.arc(128, 128, 120, 0, PI * 2); g.fill(); g.strokeStyle = '#b3342e'; g.lineWidth = 22; g.stroke(); ICONS.snowflake(g, 128, 128, 150, '#2b4a7a'); });
  T2.arrow = signTex(512, 128, (g, w, h) => { plank(g, w, h, '#e7dcc0', '#3e2a1c'); label(g, 'CITADEL ⟶', w / 2, h / 2 + 3, 54, '#3e2a1c'); });
  T2.market = signTex(512, 128, (g, w, h) => { plank(g, w, h, '#8a2f2f', '#f0d08a'); label(g, '❄ WINTER MARKET ❄', w / 2, h / 2 + 3, 46, '#fff0c8', '#300c0c'); });
  T2.rose = signTex(512, 512, (g, w, h) => {
    const cx = 256, cy = 256; g.fillStyle = '#1b1226'; g.fillRect(0, 0, w, h);
    const cols = ['#ff5a6a', '#ffb347', '#6ad1ff', '#9c6bff', '#58e0a0', '#ffd86a'];
    for (let ring = 3; ring >= 0; ring--) { const n = 8 + ring * 4; for (let i = 0; i < n; i++) { const a0 = (i / n) * PI * 2, a1 = ((i + 1) / n) * PI * 2; g.fillStyle = cols[(i + ring) % cols.length]; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, 70 + ring * 55, a0 + 0.02, a1 - 0.02); g.closePath(); g.fill(); } }
    g.strokeStyle = '#1b1226'; g.lineWidth = 9; for (let r = 70; r <= 250; r += 55) { g.beginPath(); g.arc(cx, cy, r, 0, PI * 2); g.stroke(); }
    for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * 250, cy + Math.sin(a) * 250); g.stroke(); }
    g.fillStyle = '#fff0b0'; g.beginPath(); g.arc(cx, cy, 46, 0, PI * 2); g.fill(); ICONS.snowflake(g, cx, cy, 80, '#6a4bb0');
    g.globalCompositeOperation = 'destination-in'; g.beginPath(); g.arc(cx, cy, 252, 0, PI * 2); g.fill();
  });
  T2.clock = signTex(512, 512, (g) => {
    g.fillStyle = '#efe4c8'; g.beginPath(); g.arc(256, 256, 250, 0, PI * 2); g.fill(); g.strokeStyle = '#3a2a1a'; g.lineWidth = 18; g.stroke();
    const rn = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    rn.forEach((r, i) => { const a = (i / 12) * PI * 2 - PI / 2; label(g, r, 256 + Math.cos(a) * 195, 256 + Math.sin(a) * 195, 44, '#3a2a1a'); });
    for (let i = 0; i < 60; i++) { const a = (i / 60) * PI * 2; g.strokeStyle = '#3a2a1a'; g.lineWidth = i % 5 ? 3 : 7; g.beginPath(); g.moveTo(256 + Math.cos(a) * 232, 256 + Math.sin(a) * 232); g.lineTo(256 + Math.cos(a) * 244, 256 + Math.sin(a) * 244); g.stroke(); }
    ICONS.owl(g, 256, 300, 120, '#8a6a3a');
    g.globalCompositeOperation = 'destination-in'; g.beginPath(); g.arc(256, 256, 252, 0, PI * 2); g.fill();
  });
  T2.crest = signTex(256, 512, (g, w, h) => {
    g.fillStyle = '#23305e'; g.fillRect(0, 0, w, h); g.fillStyle = '#c8a24a'; g.fillRect(0, 0, w, 26); g.fillRect(16, 0, 10, h); g.fillRect(w - 26, 0, 10, h);
    g.fillStyle = '#23305e'; g.beginPath(); g.moveTo(0, h - 80); g.lineTo(w / 2, h); g.lineTo(w, h - 80); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    ICONS.owl(g, w / 2, 230, 190, '#e9dcc0'); ICONS.snowflake(g, w / 2, 380, 80, '#c8a24a');
  });
  T2.crestRed = signTex(256, 512, (g, w, h) => {
    g.fillStyle = '#7a1f2a'; g.fillRect(0, 0, w, h); g.fillStyle = '#e0b85a'; g.fillRect(0, 0, w, 26);
    ICONS.snowflake(g, w / 2, 200, 150, '#f3e6c4'); ICONS.moon(g, w / 2, 360, 110, '#e0b85a');
  });
  return T2;
}

// ============================================================================ shared uniforms & materials
const U = {
  uTime: { value: 0 },
  uGlowMul: { value: 1 },
  uEmis: { value: 1 },
  uRim: { value: new THREE.Color(0.3, 0.4, 0.8) },
  uWind: { value: 0.6 },
};
const NOISE_GLSL = `
  float h31(vec3 p){ p = fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float vn3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
    return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
const MATS = {};
let TEX = null;
function paintMat(map, { rough = 0.85, metal = 0, side = THREE.FrontSide, cloth = false, rimK = 1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: rough, metalness: metal, side });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aGlow; attribute float aSway; attribute float aPhase;
        varying vec3 vGlow; varying vec3 vWP; uniform float uTime; uniform float uWind;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vGlow = aGlow;
        ${cloth ? `float sw = aSway*aSway;
        transformed.x += (sin(uTime*2.1 + aPhase*6.0 + position.y*1.7)*0.10 + 0.08*uWind) * sw;
        transformed.z += cos(uTime*1.7 + aPhase*4.0 + position.x*1.3)*0.08 * sw;` : ''}`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vGlow; varying vec3 vWP; uniform float uGlowMul; uniform vec3 uRim; ${NOISE_GLSL}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float bn = vn3(vWP*2.1)*0.55 + vn3(vWP*6.3 + 11.0)*0.45;
        diffuseColor.rgb *= 0.86 + 0.26*bn;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += vGlow * uGlowMul * (diffuseColor.rgb*0.9 + 0.1);`)
      .replace('#include <opaque_fragment>', `
        { float fr = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
          outgoingLight += uRim * fr * ${(0.28 * rimK).toFixed(3)}; }
        #include <opaque_fragment>`);
  };
  return m;
}
function glowMat() {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aPhase; varying float vPh;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPh = aPhase;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uEmis; varying float vPh;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float fl = 0.9 + 0.06*sin(uTime*(1.7 + fract(vPh)*2.3) + vPh*7.0) + 0.04*sin(uTime*9.0 + vPh*13.0);
        diffuseColor.rgb *= uEmis * fl;`);
  };
  return m;
}
function MAT(bk) {
  if (MATS[bk]) return MATS[bk];
  const t = TEX;
  const m = {
    plaster: () => paintMat(t.plaster, { rough: 0.92 }),
    stone: () => paintMat(t.stone, { rough: 0.9 }),
    wood: () => paintMat(t.wood, { rough: 0.82 }),
    roof: () => paintMat(t.shingle, { rough: 0.7 }),
    snow: () => paintMat(t.snow, { rough: 0.8, rimK: 1.4 }),
    land: () => paintMat(t.snow, { rough: 0.97, rimK: 0.6 }),
    cobble: () => paintMat(t.cobble, { rough: 0.8 }),
    plain: () => paintMat(t.plaster, { rough: 0.75 }),
    metal: () => paintMat(t.plaster, { rough: 0.38, metal: 0.65 }),
    ice: () => paintMat(t.snow, { rough: 0.12, metal: 0.1, rimK: 2.5 }),
    foliage: () => paintMat(t.foliage, { rough: 0.9 }),
    cloth: () => paintMat(t.plaster, { rough: 0.9, side: THREE.DoubleSide, cloth: true }),
    glow: () => glowMat(),
  }[bk];
  MATS[bk] = m ? m() : paintMat(t.plaster);
  return MATS[bk];
}
const UVS = { plaster: 0.45, stone: 0.5, wood: 0.6, roof: 0.7, snow: 0.18, cobble: 0.55, plain: 0.5, metal: 0.5, ice: 0.4, foliage: 0.8, cloth: 0.5, glow: 0.5 };

function boxUV(g, s) {
  const p = g.attributes.position.array, n = g.attributes.normal.array, uv = g.attributes.uv.array;
  for (let i = 0, c = g.attributes.position.count; i < c; i++) {
    const ax = Math.abs(n[i * 3]), ay = Math.abs(n[i * 3 + 1]), az = Math.abs(n[i * 3 + 2]);
    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
    if (ay >= ax && ay >= az) { uv[i * 2] = x * s; uv[i * 2 + 1] = z * s; }
    else if (ax >= az) { uv[i * 2] = z * s; uv[i * 2 + 1] = y * s; }
    else { uv[i * 2] = x * s; uv[i * 2 + 1] = y * s; }
  }
}

// ============================================================================ Kit: collects parts per material, merges & bakes
class Kit {
  constructor() { this.b = new Map(); }
  add(bk, geo, x, y, z, color, o = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    const n = g.attributes.position.count;
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    if (o.rep) { const a = g.attributes.uv.array; for (let i = 0; i < n; i++) { a[i * 2] *= o.rep[0]; a[i * 2 + 1] *= o.rep[1]; } }
    const m = new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'XYZ')), _s.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1));
    m.premultiply(T);
    g.applyMatrix4(m);
    const pa = g.attributes.position.array;
    let y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i++) { const yy = pa[i * 3 + 1]; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy; }
    const c = color instanceof THREE.Color ? color.clone() : C(color);
    const j = o.jit ?? 0.06;
    if (j) c.multiplyScalar(1 + R(-j, j)).offsetHSL(R(-0.008, 0.008), 0, 0);
    const it = o.i ?? 1, grad = o.grad ?? 0.22;
    const ca = new Float32Array(n * 3), sw = new Float32Array(n);
    const tmp = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const t = (pa[i * 3 + 1] - y0) / (y1 - y0 || 1);
      let cc = c;
      if (o.cfn) cc = o.cfn(pa[i * 3], pa[i * 3 + 1], pa[i * 3 + 2], tmp);
      const f = (1 - grad + grad * 1.3 * t) * it;
      ca[i * 3] = cc.r * f; ca[i * 3 + 1] = cc.g * f; ca[i * 3 + 2] = cc.b * f;
      if (o.sway) sw[i] = (y1 - pa[i * 3 + 1]) / (y1 - y0 || 1);
    }
    g.setAttribute('color', new THREE.BufferAttribute(ca, 3));
    g.setAttribute('aSway', new THREE.BufferAttribute(sw, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(n).fill(o.phase ?? R(0, 6.28)), 1));
    if (!o.rep && o.uv !== 'native') boxUV(g, o.uvs ?? UVS[bk] ?? 0.5);
    if (!this.b.has(bk)) this.b.set(bk, []);
    this.b.get(bk).push(g);
    return g;
  }
  build({ shadows = true } = {}) {
    const grp = new THREE.Group();
    for (const [bk, list] of this.b) {
      const geo = BufferGeometryUtils.mergeGeometries(list, false);
      for (const g of list) g.dispose();
      bakeGlow(geo, bk === 'glow');
      const mesh = new THREE.Mesh(geo, MAT(bk));
      mesh.castShadow = shadows && bk !== 'glow' && bk !== 'snow';
      mesh.receiveShadow = bk !== 'glow';
      if (bk === 'snow') mesh.castShadow = shadows;
      mesh.frustumCulled = false;
      grp.add(mesh);
    }
    this.b.clear();
    return grp;
  }
}
function bakeGlow(geo, skip) {
  const n = geo.attributes.position.count;
  const gl = new Float32Array(n * 3);
  if (!skip) {
    const p = geo.attributes.position.array, nr = geo.attributes.normal.array;
    for (const L of LIGHTS) {
      const lx = L.p.x, ly = L.p.y, lz = L.p.z, r = L.r, r2 = r * r;
      const cr = L.c.r * L.i, cg = L.c.g * L.i, cb = L.c.b * L.i;
      for (let i = 0; i < n; i++) {
        const dx = lx - p[i * 3]; if (dx > r || dx < -r) continue;
        const dz = lz - p[i * 3 + 2]; if (dz > r || dz < -r) continue;
        const dy = ly - p[i * 3 + 1]; if (dy > r || dy < -r) continue;
        const d2 = dx * dx + dy * dy + dz * dz; if (d2 > r2) continue;
        const d = Math.sqrt(d2) + 1e-4;
        const ndl = (dx * nr[i * 3] + dy * nr[i * 3 + 1] + dz * nr[i * 3 + 2]) / d;
        const fall = 1 - d / r;
        const w = Math.max(0.08, ndl * 0.85 + 0.15) * fall * fall;
        gl[i * 3] += cr * w; gl[i * 3 + 1] += cg * w; gl[i * 3 + 2] += cb * w;
      }
    }
  }
  geo.setAttribute('aGlow', new THREE.BufferAttribute(gl, 3));
}

// ============================================================================ palette
const P = {
  timber: '#4a2f24', timberL: '#6b4532', stone: '#9a93a3', stoneW: '#b7aea3', stoneD: '#6f6a7c',
  plaster: ['#efe3c9', '#e7cdb4', '#d9e4d6', '#e9d6c9', '#d8dbe8', '#f0dcc0'],
  roof: ['#46597e', '#3d6b70', '#7a3f3f', '#58467a', '#40566e'],
  shutter: ['#2f6f6a', '#8a3434', '#2c4c7a', '#5b7a3a', '#7a5a2a'],
  snow: '#f4f7ff', ice: '#bfe3ff', iron: '#2d2b33', brass: '#c9973f', warm: '#ffb35c', warmHot: '#ffd08a',
};
const WARM = C('#ffa94d');

// ============================================================================ building blocks
let K = new Kit(); // static world

const SWINGERS = []; // hanging signs
const SIGN_MESHES = [];
function placeObj(obj, x, y, z, ry = 0) {
  const m = new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), _s.set(1, 1, 1)).premultiply(T);
  m.decompose(obj.position, obj.quaternion, obj.scale);
  return obj;
}
let ROOT = null;
function signPlane(tex, w, h, glow = 0) {
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, transparent: true, alphaTest: 0.02, emissiveMap: glow ? tex : null, emissive: glow ? new THREE.Color(1, 1, 1) : new THREE.Color(0, 0, 0), emissiveIntensity: glow });
  mat.userData.baseGlow = glow;
  const me = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  SIGN_MESHES.push(me);
  return me;
}
function wallSign(tex, x, y, z, w, h, glow = 0, ry = 0) {
  K.add('wood', box(w + 0.12, h + 0.12, 0.06), x, y, z, P.timber, { ry });
  const me = signPlane(tex, w, h, glow);
  ROOT.add(placeObj(me, x + Math.sin(ry) * 0.035, y, z + Math.cos(ry) * 0.035, ry));
}
function hangingSign(tex, x, y, z, w, h, armLen = 0.7) {
  // iron bracket arm sticking out of the wall (local +z), sign hangs from it
  K.add('metal', box(0.05, 0.05, armLen), x, y, z + armLen / 2, P.iron);
  K.add('metal', box(0.03, 0.4, 0.03), x, y - 0.2, z + 0.06, P.iron, { rx: 0.9 });
  K.add('metal', sph(0.05, 6, 4), x, y, z + armLen, P.brass);
  const piv = new THREE.Group();
  const s = new THREE.Group();
  const board = new THREE.Mesh(box(0.06, h + 0.1, w + 0.1), MAT('wood'));
  const savedT = T; T = new THREE.Matrix4();
  const kb = new Kit(); kb.add('wood', box(0.06, h + 0.1, w + 0.1), 0, -h / 2 - 0.12, 0, P.timber);
  kb.add('metal', box(0.015, 0.14, 0.015), 0, -0.06, -w * 0.35, P.iron); kb.add('metal', box(0.015, 0.14, 0.015), 0, -0.06, w * 0.35, P.iron);
  s.add(kb.build());
  T = savedT;
  for (const side of [1, -1]) {
    const me = signPlane(tex, w, h, 0.25);
    me.position.set(side * 0.034, -h / 2 - 0.12, 0); me.rotation.y = side * PI / 2;
    s.add(me);
  }
  piv.add(s);
  ROOT.add(placeObj(piv, x, y, z + armLen * 0.78, 0));
  SWINGERS.push({ o: piv, ph: R(0, 6.28), amp: R(0.05, 0.12) });
  void board;
}

function windowUnit(u, y, w, h, o = {}) {
  // in a face frame: x along face, z outward
  const lit = o.lit ?? rnd() < 0.78;
  const frameC = o.frame ?? P.timber;
  const bar = 0.07;
  K.add('wood', box(w + bar * 2, bar, 0.1), u, y + h / 2 + bar / 2, 0.04, frameC, { jit: 0.02 });
  K.add('wood', box(w + bar * 2, bar, 0.1), u, y - h / 2 - bar / 2, 0.04, frameC, { jit: 0.02 });
  K.add('wood', box(bar, h, 0.1), u - w / 2 - bar / 2, y, 0.04, frameC, { jit: 0.02 });
  K.add('wood', box(bar, h, 0.1), u + w / 2 + bar / 2, y, 0.04, frameC, { jit: 0.02 });
  if (lit) {
    const hot = rnd() < 0.3;
    K.add('glow', box(w, h, 0.03), u, y, 0.0, hot ? P.warmHot : P.warm, { i: R(2.2, 3.4), grad: -0.35 });
    lamp(u, y, 0.45, hot ? '#ffc070' : '#ff9d45', 1.9, R(0.75, 1.05));
  } else {
    K.add('plain', box(w, h, 0.03), u, y, 0.0, '#1a2238', { grad: -0.4 });
  }
  // mullions
  K.add('wood', box(0.04, h, 0.06), u, y, 0.05, frameC);
  K.add('wood', box(w, 0.04, 0.06), u, y + h * 0.12, 0.05, frameC);
  // sill + snow
  K.add('wood', box(w + 0.3, 0.07, 0.2), u, y - h / 2 - 0.1, 0.09, frameC);
  K.add('snow', rbox(w + 0.26, 0.08, 0.18, 0.035), u, y - h / 2 - 0.03, 0.1, P.snow, { grad: 0.1 });
  if (o.shutters) {
    const sc = o.shutterC ?? pick(P.shutter);
    for (const s of [-1, 1]) {
      K.add('wood', box(w * 0.5, h + 0.06, 0.05), u + s * (w / 2 + w * 0.25 + 0.1), y, 0.06, sc, { grad: 0.3 });
      K.add('wood', box(w * 0.42, 0.04, 0.03), u + s * (w / 2 + w * 0.25 + 0.1), y + h * 0.25, 0.09, sc);
      K.add('wood', box(w * 0.42, 0.04, 0.03), u + s * (w / 2 + w * 0.25 + 0.1), y - h * 0.25, 0.09, sc);
    }
  }
  if (o.box) {
    K.add('wood', box(w + 0.1, 0.18, 0.22), u, y - h / 2 - 0.25, 0.14, '#6a3e2a');
    K.add('snow', rbox(w + 0.12, 0.12, 0.24, 0.05), u, y - h / 2 - 0.13, 0.14, P.snow);
    for (let k = 0; k < 4; k++) K.add('foliage', sph(0.07, 6, 4), u - w / 2 + 0.1 + k * (w - 0.2) / 3, y - h / 2 - 0.13, 0.2, pick(['#3f7a3a', '#2f5f3a']), { sy: 0.8 });
  }
}
function door(u, y0, w = 0.62, h = 1.05, color = '#5a2f22') {
  K.add('stone', box(w + 0.24, h + 0.18, 0.12), u, y0 + (h + 0.18) / 2, 0.02, P.stoneW);
  K.add('wood', box(w, h - w / 2, 0.08), u, y0 + (h - w / 2) / 2, 0.06, color, { grad: 0.35 });
  K.add('wood', cyl(w / 2, w / 2, 0.08, 14), u, y0 + h - w / 2, 0.06, color, { rx: PI / 2 });
  for (let k = 0; k < 3; k++) K.add('metal', box(w * 0.9, 0.04, 0.03), u, y0 + 0.2 + k * 0.3, 0.11, P.iron);
  K.add('metal', sph(0.035, 6, 4), u + w * 0.3, y0 + 0.5, 0.12, P.brass);
  K.add('stone', box(w + 0.4, 0.1, 0.4), u, y0 + 0.05, 0.2, P.stone);
  K.add('snow', rbox(w + 0.4, 0.06, 0.18, 0.03), u - 0.05, y0 + 0.12, 0.32, P.snow);
  // door lantern
  wallLantern(u + w / 2 + 0.22, y0 + h * 0.85, 0.0);
}
function wallLantern(u, y, z) {
  K.add('metal', box(0.04, 0.04, 0.22), u, y + 0.18, z + 0.11, P.iron);
  K.add('metal', box(0.16, 0.03, 0.16), u, y + 0.1, z + 0.22, P.iron);
  K.add('glow', box(0.11, 0.16, 0.11), u, y, z + 0.22, P.warmHot, { i: 3.2 });
  K.add('metal', cone(0.12, 0.1, 4), u, y + 0.15, z + 0.22, P.iron, { ry: PI / 4 });
  lamp(u, y, z + 0.35, '#ffae55', 2.6, 1.1);
}
function awning(u, y, w, depth = 0.7, cols = ['#b5373b', '#f1e3c4']) {
  const n = Math.max(4, Math.round(w / 0.2));
  const sw = w / n;
  const a = 0.45;
  for (let i = 0; i < n; i++) {
    K.add('cloth', box(sw, 0.03, depth), u - w / 2 + sw * (i + 0.5), y - Math.sin(a) * depth / 2, depth / 2 * Math.cos(a) + 0.02, cols[i % cols.length], { rx: a, grad: 0.1 });
    // scalloped valance
    K.add('cloth', box(sw * 0.96, 0.12, 0.02), u - w / 2 + sw * (i + 0.5), y - Math.sin(a) * depth - 0.06, depth * Math.cos(a) + 0.02, cols[i % cols.length], { sway: true });
  }
  K.add('snow', rbox(w - 0.05, 0.07, depth * 0.85, 0.03), u, y - Math.sin(a) * depth / 2 + 0.05, depth / 2 * Math.cos(a) + 0.02, P.snow, { rx: a });
  K.add('metal', box(w, 0.03, 0.03), u, y, 0.02, P.iron);
}

const FACES = [
  { k: 'pz', at: (w, d) => [0, d / 2, 0, w] },
  { k: 'px', at: (w, d) => [w / 2, 0, PI / 2, d] },
  { k: 'nz', at: (w, d) => [0, -d / 2, PI, w] },
  { k: 'nx', at: (w, d) => [-w / 2, 0, -PI / 2, d] },
];
function onFaces(w, d, keys, fn) {
  for (const f of FACES) {
    if (!keys.includes(f.k)) continue;
    const [x, z, ry, len] = f.at(w, d);
    push(x, 0, z, ry); fn(len, f.k); pop();
  }
}

const SMOKE_EMITTERS = [];
function chimney(x, z, yBase, h) {
  K.add('stone', rbox(0.5, h, 0.5, 0.04), x, yBase + h / 2, z, P.stoneW, { grad: 0.3 });
  K.add('stone', box(0.62, 0.1, 0.62), x, yBase + h, z, P.stoneD);
  K.add('plain', cyl(0.1, 0.12, 0.22, 8), x - 0.1, yBase + h + 0.15, z, '#9a5a3a');
  K.add('plain', cyl(0.09, 0.11, 0.18, 8), x + 0.12, yBase + h + 0.12, z + 0.05, '#9a5a3a');
  K.add('snow', rbox(0.6, 0.1, 0.6, 0.045), x, yBase + h + 0.07, z, P.snow);
  SMOKE_EMITTERS.push(W(x - 0.1, yBase + h + 0.3, z));
}

function roof(W2, D, y, o = {}) {
  // ridge along local x; W2 = length along ridge, D = span
  const ov = o.ov ?? 0.32, a = o.pitch ?? 0.9, th = 0.16;
  const rise = (D / 2) * Math.tan(a);
  const rc = o.color ?? pick(P.roof);
  const L = W2 + ov * 2;
  for (const s of [1, -1]) {
    const ridge = new V3(0, y + rise, 0), eave = new V3(0, y - ov * Math.tan(a), s * (D / 2 + ov));
    const mid = ridge.clone().add(eave).multiplyScalar(0.5);
    const len = ridge.distanceTo(eave) + 0.06;
    const nrm = new V3(0, Math.cos(a), s * Math.sin(a));
    const pc = mid.clone().addScaledVector(nrm, th / 2);
    K.add('roof', box(L, th, len), pc.x, pc.y, pc.z, rc, { rx: s * a, rep: [L * 0.9, len * 0.9], grad: 0.18 });
    const down = eave.clone().sub(ridge).normalize();
    const sp = mid.clone().addScaledVector(nrm, th + 0.07).addScaledVector(down, -len * 0.08);
    K.add('snow', rbox(L - 0.12, 0.2, len * 0.82, 0.09, 2), sp.x, sp.y, sp.z, P.snow, { rx: s * a, grad: 0.12 });
    // eave fascia + icicles
    const ep = eave.clone().addScaledVector(nrm, th / 2);
    K.add('wood', box(L, 0.13, 0.07), 0, ep.y - 0.02, ep.z, P.timber);
    for (let u = -L / 2 + 0.1; u < L / 2 - 0.05; u += R(0.13, 0.26)) {
      if (rnd() < 0.3) continue;
      const il = R(0.12, 0.55);
      K.add('ice', cone(R(0.03, 0.055), il, 5), u, ep.y - 0.08 - il / 2, ep.z, P.ice, { rx: PI, grad: -0.3 });
    }
    // snow overhang lip
    K.add('snow', rbox(L - 0.05, 0.12, 0.16, 0.05), 0, ep.y + 0.1, ep.z + s * 0.02, P.snow);
  }
  K.add('snow', cyl(0.13, 0.13, L, 8), 0, y + rise + th + 0.05, 0, P.snow, { rz: PI / 2 });
  // gable ends
  if (!o.noGable) {
    const shp = new THREE.Shape(); shp.moveTo(-D / 2, 0); shp.lineTo(D / 2, 0); shp.lineTo(0, rise); shp.closePath();
    const gg = cached(`gable${D},${rise}`, () => new THREE.ExtrudeGeometry(shp, { depth: 0.1, bevelEnabled: false }));
    for (const s of [1, -1]) {
      push(s * (W2 / 2 - 0.05), y, 0, s * PI / 2);
      K.add(o.gableMat ?? 'plaster', gg, 0, 0, -0.05, o.gableC ?? pick(P.plaster), { grad: 0.1 });
      K.add('wood', box(D, 0.1, 0.06), 0, 0.05, 0.07, P.timber);
      K.add('wood', box(0.1, rise * 0.9, 0.06), 0, rise * 0.45, 0.07, P.timber);
      if (rise > 0.9) {
        const gy = rise * 0.42;
        if (rnd() < 0.7) { K.add('wood', cyl(0.2, 0.2, 0.08, 14), 0.0, gy, 0.08, P.timber, { rx: PI / 2 }); K.add('glow', cyl(0.15, 0.15, 0.04, 14), 0, gy, 0.1, P.warm, { rx: PI / 2, i: 2.6 }); lamp(0, gy, 0.4, '#ff9d45', 1.4, 0.7); }
        for (const t of [-1, 1]) K.add('wood', box(0.08, rise * 0.55, 0.05), t * D * 0.2, rise * 0.25, 0.07, P.timber, { rz: t * 0.7 });
      }
      pop();
    }
  }
  return rise;
}

// half-timbered house
function house(o) {
  push(o.x, o.y ?? 0, o.z, o.ry ?? 0);
  const faces = o.faces ?? ['pz', 'px', 'nx'];
  let y = 0, jet = 0;
  const pc = o.plaster ?? pick(P.plaster);
  const shut = o.shutter ?? pick(P.shutter);
  if (o.lot) {
    // fit body + jetties + eaves inside the plot so neighbours never intersect
    let jm = 0, jt = 0; o.floors.forEach((f) => { jm = Math.max(jm, jt); jt += f.kind === 'stone' ? 0.04 : 0.07; });
    const ov = 0.2, wtExtra = jt * 2 - 0.14;
    o.w = Math.min(o.w, o.lot - 0.08 - wtExtra - ov * 2, o.lot - 0.08 - jm * 2);
    if (o.dlot) o.d = Math.min(o.d, o.dlot - 0.08 - wtExtra - ov * 2, o.dlot - 0.08 - jm * 2);
    o.ov = ov;
  }
  o.floors.forEach((f, fi) => {
    const w = o.w + jet * 2, d = o.d + jet * 2;
    if (f.kind === 'stone') {
      K.add('stone', rbox(w, f.h, d, 0.05), 0, y + f.h / 2, 0, o.stoneC ?? P.stoneW, { grad: 0.3 });
      K.add('stone', box(w + 0.08, 0.22, d + 0.08), 0, y + 0.11, 0, P.stoneD, { grad: 0.1 });
      // quoins
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let k = 0; k < Math.floor(f.h / 0.3); k++) {
        const big = k % 2 === 0;
        K.add('stone', rbox(big ? 0.3 : 0.2, 0.26, big ? 0.2 : 0.3, 0.03), sx * (w / 2 - (big ? 0.12 : 0.07)), y + 0.15 + k * 0.3, sz * (d / 2 - (big ? 0.07 : 0.12)), '#c9c0b2', { sx: 1.08, sz: 1.08 });
      }
    } else {
      K.add(f.kind === 'wood' ? 'wood' : 'plaster', rbox(w, f.h, d, 0.04), 0, y + f.h / 2, 0, f.kind === 'wood' ? (f.c ?? '#8a5a3a') : (f.c ?? pc), { grad: 0.2 });
      if (fi > 0) {
        K.add('wood', box(w + 0.1, 0.14, d + 0.1), 0, y + 0.07, 0, P.timber);
      }
    }
    onFaces(w, d, faces, (fw, fk) => {
      const front = fk === 'pz';
      if (f.kind === 'stone') {
        if (front && o.shop) shopfront(fw, y, f.h, o);
        else {
          const nw = Math.max(1, Math.floor((fw - 0.4) / 1.4));
          for (let i = 0; i < nw; i++) windowUnit(-fw / 2 + (fw / nw) * (i + 0.5), y + f.h * 0.58, 0.38, 0.55, { frame: '#3a2a26', lit: rnd() < 0.6 });
        }
      } else {
        const nb = Math.max(1, Math.round(fw / 1.05));
        const bw = fw / nb;
        if (f.kind !== 'wood') {
          for (let i = 0; i <= nb; i++) K.add('wood', box(0.1, f.h, 0.05), -fw / 2 + i * bw, y + f.h / 2, 0.02, P.timber, { jit: 0.1 });
          K.add('wood', box(fw + 0.05, 0.1, 0.05), 0, y + f.h - 0.05, 0.02, P.timber);
          K.add('wood', box(fw + 0.05, 0.08, 0.05), 0, y + 0.3, 0.02, P.timber);
        }
        for (let i = 0; i < nb; i++) {
          const u = -fw / 2 + bw * (i + 0.5);
          if (f.kind !== 'wood' && nb >= 3 && rnd() < 0.22) {
            for (const s of [-1, 1]) K.add('wood', box(0.08, Math.hypot(bw, f.h - 0.4) * 0.92, 0.04), u, y + f.h / 2 + 0.1, 0.03, P.timber, { rz: s * Math.atan2(bw, f.h - 0.4) });
          } else {
            windowUnit(u, y + f.h * 0.55, Math.min(0.5, bw * 0.48), Math.min(0.7, f.h * 0.48), { shutters: rnd() < 0.55, shutterC: shut, box: rnd() < 0.3 && front });
          }
        }
        if (front && f.balcony) balcony(fw, y, o);
      }
    });
    y += f.h;
    if (f.kind !== 'stone') jet += 0.07; else jet += 0.04;
  });
  const wt = o.w + jet * 2 - 0.07 * 2, dt = o.d + jet * 2 - 0.07 * 2;
  let rise;
  if (o.ridge === 'z') { push(0, 0, 0, PI / 2); rise = roof(dt, wt, y, { color: o.roofC, pitch: o.pitch, gableC: pc, ov: o.ov }); pop(); }
  else rise = roof(wt, dt, y, { color: o.roofC, pitch: o.pitch, gableC: pc, ov: o.ov });
  if (o.chimney !== false) chimney(o.chx ?? wt * 0.25, o.chz ?? -dt * 0.15, y + rise * 0.3, rise * 0.85 + 0.6);
  if (o.dormer) dormer(o, wt, dt, y, rise);
  o.top = y; o.rise = rise;
  if (o.extra) o.extra(o, y, rise);
  pop();
}
function dormer(o, wt, dt, y, rise) {
  const a = o.pitch ?? 0.9;
  const zf = dt * 0.18;
  const yb = y + (dt / 2 - zf) * Math.tan(a) * 0.55;
  K.add('plaster', rbox(0.8, 0.75, 0.9, 0.03), 0, yb + 0.25, zf + 0.2, o.plaster ?? '#efe3c9');
  push(0, 0, zf + 0.62);
  windowUnit(0, yb + 0.28, 0.36, 0.42, { shutters: false });
  pop();
  push(0, 0, zf + 0.2, PI / 2);
  roof(0.95, 0.85, yb + 0.6, { color: o.roofC, pitch: 0.75, ov: 0.12, noGable: true });
  pop();
}
function balcony(fw, y, o) {
  const bw = Math.min(fw - 0.4, 1.6);
  K.add('wood', box(bw, 0.08, 0.55), 0, y + 0.05, 0.3, P.timberL);
  K.add('snow', rbox(bw - 0.05, 0.06, 0.5, 0.025), 0, y + 0.11, 0.3, P.snow);
  for (let i = 0; i <= 8; i++) K.add('wood', box(0.04, 0.42, 0.04), -bw / 2 + (bw / 8) * i, y + 0.3, 0.55, P.timber);
  K.add('wood', box(bw + 0.05, 0.06, 0.08), 0, y + 0.52, 0.55, P.timber);
  K.add('snow', rbox(bw + 0.02, 0.05, 0.1, 0.02), 0, y + 0.57, 0.55, P.snow);
  for (const s of [-1, 1]) K.add('wood', box(0.06, 0.3, 0.06), s * (bw / 2 - 0.1), y - 0.12, 0.25, P.timber, { rx: 0.7 });
  if (rnd() < 0.7) { K.add('plain', cyl(0.12, 0.09, 0.2, 8), bw / 2 - 0.2, y + 0.2, 0.32, '#8a4a2a'); K.add('foliage', cone(0.14, 0.4, 7), bw / 2 - 0.2, y + 0.48, 0.32, '#2f5a3a'); K.add('snow', cone(0.08, 0.14, 7), bw / 2 - 0.2, y + 0.66, 0.32, P.snow); }
}
function shopfront(fw, y, h, o) {
  const s = o.shop;
  const dw = 0.62;
  const doorU = s.doorLeft ? -fw / 2 + 0.55 : fw / 2 - 0.55;
  door(doorU, y, dw, Math.min(1.15, h - 0.3), s.doorC ?? '#5a2f22');
  const ww = fw - 1.5, wu = s.doorLeft ? doorU + 0.55 + ww / 2 : doorU - 0.55 - ww / 2;
  if (ww > 0.5) {
    const wh = h * 0.48, wy = y + h * 0.48;
    K.add('wood', box(ww + 0.18, wh + 0.18, 0.12), wu, wy, 0.04, s.frameC ?? '#2e3a4a');
    K.add('glow', box(ww, wh, 0.04), wu, wy, 0.08, P.warmHot, { i: 3.0, grad: -0.3 });
    lamp(wu, wy, 0.7, '#ffb460', 3.0, 1.3);
    const nm = Math.max(2, Math.round(ww / 0.35));
    for (let i = 1; i < nm; i++) K.add('wood', box(0.04, wh, 0.05), wu - ww / 2 + (ww / nm) * i, wy, 0.11, s.frameC ?? '#2e3a4a');
    K.add('wood', box(ww + 0.3, 0.1, 0.3), wu, wy - wh / 2 - 0.1, 0.15, s.frameC ?? '#2e3a4a');
    K.add('snow', rbox(ww + 0.25, 0.06, 0.25, 0.03), wu, wy - wh / 2 - 0.03, 0.17, P.snow);
    // display goods silhouettes
    for (let i = 0; i < nm; i++) K.add('plain', sph(0.07, 6, 4), wu - ww / 2 + (ww / nm) * (i + 0.5), wy - wh / 2 + 0.08, 0.1, pick(['#7a3a2a', '#2a4a3a', '#5a3a6a', '#8a6a2a']));
    if (s.awning) awning(wu, wy + wh / 2 + 0.3, ww + 0.3, 0.7, s.awning);
    if (s.fascia) wallSign(s.fascia, wu, y + h - 0.22, 0.08, Math.min(ww + 0.2, 2.0), Math.min(ww + 0.2, 2.0) * s.fasciaR, 0.35);
  }
  if (s.hang) hangingSign(s.hang, s.doorLeft ? fw / 2 - 0.1 : -fw / 2 + 0.1, y + h + 0.5, 0.0, 0.7, 0.7 * (s.hangR ?? 0.5), 0.75);
}

// ============================================================================ props
function barrel(x, y, z) {
  K.add('wood', cyl(0.2, 0.18, 0.5, 10), x, y + 0.25, z, '#7a4a2a', { grad: 0.3, uvs: 1.2 });
  for (const yy of [0.08, 0.42]) K.add('metal', tor(0.195, 0.018, 4, 12), x, y + yy, z, P.iron, { rx: PI / 2 });
  K.add('snow', cyl(0.19, 0.2, 0.06, 10), x, y + 0.52, z, P.snow);
}
function crate(x, y, z, s = 0.42, ry = 0) {
  K.add('wood', box(s, s, s), x, y + s / 2, z, '#9a6a3a', { ry, grad: 0.3 });
  for (const d of [-1, 1]) K.add('wood', box(s + 0.02, 0.05, s + 0.02), x, y + s / 2 + d * s * 0.42, z, '#6a4528', { ry });
  K.add('snow', rbox(s * 0.95, 0.07, s * 0.95, 0.03), x, y + s + 0.02, z, P.snow, { ry });
}
function pine(x, y, z, s = 1, potted = false) {
  if (potted) { K.add('plain', cyl(0.22 * s, 0.17 * s, 0.32 * s, 10), x, y + 0.16 * s, z, '#8a4a2a', { grad: 0.4 }); K.add('snow', cyl(0.2 * s, 0.2 * s, 0.04, 10), x, y + 0.33 * s, z, P.snow); y += 0.3 * s; }
  K.add('wood', cyl(0.06 * s, 0.09 * s, 0.4 * s, 6), x, y + 0.2 * s, z, '#4a3024');
  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const r = (0.55 - i * 0.11) * s, h = (0.6 - i * 0.06) * s, yy = y + (0.35 + i * 0.36) * s;
    K.add('foliage', cone(r, h, 9), x, yy + h / 2, z, pick(['#2f5a46', '#2a5040', '#355f48']), { ry: R(0, 1), grad: 0.45 });
    K.add('snow', cone(r * 0.78, h * 0.42, 9), x + R(-0.02, 0.02), yy + h * 0.62, z + R(-0.02, 0.02), P.snow, { ry: R(0, 1), sy: 0.9 });
  }
  K.add('snow', cone(0.12 * s, 0.22 * s, 7), x, y + (0.35 + tiers * 0.36) * s + 0.08, z, P.snow);
}
function streetLamp(x, y, z, h = 2.1) {
  K.add('metal', cyl(0.05, 0.07, h, 8), x, y + h / 2, z, P.iron);
  K.add('metal', cyl(0.12, 0.14, 0.2, 8), x, y + 0.1, z, P.iron);
  K.add('metal', box(0.24, 0.04, 0.24), x, y + h, z, P.iron);
  K.add('glow', box(0.16, 0.26, 0.16), x, y + h + 0.16, z, P.warmHot, { i: 3.4 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) K.add('metal', box(0.025, 0.28, 0.025), x + sx * 0.09, y + h + 0.16, z + sz * 0.09, P.iron);
  K.add('metal', cone(0.17, 0.16, 4), x, y + h + 0.38, z, P.iron, { ry: PI / 4 });
  K.add('snow', cone(0.13, 0.08, 4), x, y + h + 0.43, z, P.snow, { ry: PI / 4 });
  K.add('metal', sph(0.04, 6, 4), x, y + h + 0.5, z, P.brass);
  lamp(x, y + h + 0.1, z, '#ffb25a', 3.2, 1.25);
}
function bench(x, y, z, ry) {
  push(x, y, z, ry);
  K.add('wood', box(1.0, 0.06, 0.3), 0, 0.38, 0, '#7a4a2a');
  K.add('wood', box(1.0, 0.24, 0.05), 0, 0.58, -0.14, '#7a4a2a');
  for (const s of [-1, 1]) K.add('metal', box(0.05, 0.38, 0.3), s * 0.42, 0.19, 0, P.iron);
  K.add('snow', rbox(0.95, 0.05, 0.26, 0.02), 0, 0.43, 0.01, P.snow);
  pop();
}
function snowman(x, y, z, ry = 0) {
  push(x, y, z, ry);
  K.add('snow', sph(0.34, 14, 10), 0, 0.3, 0, P.snow, { grad: 0.3 });
  K.add('snow', sph(0.25, 14, 10), 0, 0.78, 0, P.snow, { grad: 0.3 });
  K.add('snow', sph(0.18, 14, 10), 0, 1.13, 0, P.snow, { grad: 0.3 });
  K.add('plain', cone(0.035, 0.2, 6), 0, 1.13, 0.25, '#e8742a', { rx: PI / 2 });
  for (const s of [-1, 1]) K.add('plain', sph(0.025, 5, 4), s * 0.07, 1.19, 0.15, '#1a1a22');
  for (let k = 0; k < 3; k++) K.add('plain', sph(0.025, 5, 4), 0, 0.68 + k * 0.1, 0.24, '#1a1a22');
  K.add('cloth', tor(0.17, 0.05, 6, 14), 0, 0.98, 0, '#c23b3b', { rx: PI / 2 });
  K.add('cloth', box(0.08, 0.3, 0.03), 0.1, 0.84, 0.16, '#c23b3b', { rz: 0.2, sway: true });
  K.add('plain', cyl(0.16, 0.16, 0.03, 12), 0, 1.28, 0, '#22222c');
  K.add('plain', cyl(0.11, 0.11, 0.22, 12), 0, 1.4, 0, '#22222c');
  K.add('wood', cyl(0.015, 0.015, 0.5, 4), 0.32, 0.85, 0, '#4a3024', { rz: 1.0 });
  K.add('wood', cyl(0.015, 0.015, 0.5, 4), -0.32, 0.85, 0, '#4a3024', { rz: -1.1 });
  pop();
}
function signpost(x, y, z, ry, tex) {
  push(x, y, z, ry);
  K.add('wood', cyl(0.05, 0.06, 1.9, 6), 0, 0.95, 0, '#5a3a24');
  K.add('snow', sph(0.07, 6, 4), 0, 1.92, 0, P.snow, { sy: 0.6 });
  pop();
  push(x, y, z, ry);
  const me = signPlane(tex, 0.9, 0.22, 0.1);
  ROOT.add(placeObj(me, 0.42, 1.6, 0.04, 0));
  K.add('wood', box(0.95, 0.26, 0.05), 0.42, 1.6, 0, '#3e2a1c');
  pop();
}
function postBox(x, y, z, ry) {
  push(x, y, z, ry);
  K.add('plain', cyl(0.2, 0.2, 0.9, 14), 0, 0.45, 0, '#b3262c', { grad: 0.4 });
  K.add('plain', sph(0.21, 14, 6), 0, 0.92, 0, '#b3262c', { sy: 0.55 });
  K.add('plain', box(0.22, 0.04, 0.05), 0, 0.72, 0.19, '#1a1a1a');
  K.add('plain', cyl(0.23, 0.24, 0.08, 14), 0, 0.04, 0, '#7a1a1e');
  K.add('snow', sph(0.18, 12, 6), 0, 1.0, 0, P.snow, { sy: 0.4 });
  K.add('plain', cyl(0.06, 0.06, 0.01, 10), 0, 0.55, 0.205, '#e0b040', { rx: PI / 2 });
  pop();
}
function cart(x, y, z, ry) {
  push(x, y, z, ry);
  K.add('wood', box(1.2, 0.08, 0.7), 0, 0.42, 0, '#8a5a32');
  for (const s of [-1, 1]) K.add('wood', box(1.2, 0.25, 0.05), 0, 0.56, s * 0.33, '#8a5a32');
  K.add('wood', box(0.05, 0.25, 0.7), 0.6, 0.56, 0, '#8a5a32');
  for (const s of [-1, 1]) { K.add('wood', tor(0.26, 0.04, 5, 14), -0.15, 0.27, s * 0.4, '#5a3a22'); K.add('wood', cyl(0.05, 0.05, 0.06, 6), -0.15, 0.27, s * 0.4, '#3a2416', { rx: PI / 2 }); }
  K.add('wood', box(0.9, 0.05, 0.05), -0.95, 0.4, 0.2, '#6a4224', { rz: 0.15 });
  K.add('wood', box(0.9, 0.05, 0.05), -0.95, 0.4, -0.2, '#6a4224', { rz: 0.15 });
  for (let i = 0; i < 6; i++) K.add('plain', sph(R(0.1, 0.16), 8, 6), R(-0.45, 0.45), 0.6, R(-0.22, 0.22), pick(['#d07a2a', '#c23b3b', '#e0b040']));
  K.add('snow', rbox(1.1, 0.12, 0.62, 0.05), 0, 0.72, 0, P.snow);
  pop();
}
function fence(x0, z0, x1, z1, y, h = 0.5, iron = false) {
  const len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(z1 - z0, x1 - x0);
  const n = Math.max(1, Math.round(len / 0.5));
  const col = iron ? P.iron : '#6a4a32', bk = iron ? 'metal' : 'wood';
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
    K.add(bk, box(0.07, h, 0.07), x, y + h / 2, z, col, { ry: -ang });
    K.add('snow', sph(0.05, 6, 4), x, y + h + 0.02, z, P.snow, { sy: 0.6 });
    if (iron) K.add('metal', cone(0.04, 0.12, 4), x, y + h + 0.06, z, P.brass);
  }
  for (const hh of [h * 0.35, h * 0.85]) K.add(bk, box(len, 0.05, 0.04), (x0 + x1) / 2, y + hh, (z0 + z1) / 2, col, { ry: -ang });
  K.add('snow', box(len, 0.04, 0.07), (x0 + x1) / 2, y + h * 0.85 + 0.045, (z0 + z1) / 2, P.snow, { ry: -ang });
}
function snowDrift(x, y, z, sx, sz, h = 0.25) {
  K.add('snow', sph(1, 14, 8), x, y, z, P.snow, { sx, sy: h, sz, grad: 0.15 });
}
function stairs(x0, y0, z0, dirX, dirZ, run, rise, width, n = 12) {
  const ang = Math.atan2(-dirX, -dirZ); // local -z climbs along (dirX, dirZ)
  push(x0, y0, z0, ang);
  for (let i = 0; i < n; i++) {
    const t = run / n, h = rise / n;
    K.add('stone', box(width, h * (i + 1), t), 0, (h * (i + 1)) / 2, -(i + 0.5) * t, P.stoneW, { grad: 0.2, jit: 0.04 });
    K.add('snow', rbox(width * 0.9, 0.05, t * 0.6, 0.02), R(-0.05, 0.05), h * (i + 1) + 0.02, -(i + 0.5) * t + 0.03, P.snow);
  }
  for (const s of [-1, 1]) {
    // stepped parapet that follows the flight, with a lantern post at the foot
    for (let i = 0; i < n; i += 2) {
      const t = run / n, h = rise / n, hh = h * (i + 2) + 0.35;
      K.add('stone', box(0.22, hh, t * 2), s * (width / 2 + 0.11), hh / 2, -(i + 1) * t, P.stone, { grad: 0.25, jit: 0.05 });
      K.add('snow', rbox(0.26, 0.07, t * 2, 0.03), s * (width / 2 + 0.11), hh + 0.03, -(i + 1) * t, P.snow);
    }
    K.add('stone', rbox(0.32, 0.6, 0.32, 0.04), s * (width / 2 + 0.11), 0.3, 0.05, P.stoneW);
    K.add('snow', rbox(0.34, 0.08, 0.34, 0.04), s * (width / 2 + 0.11), 0.63, 0.05, P.snow);
  }
  K.add('glow', box(0.12, 0.16, 0.12), -(width / 2 + 0.11), 0.76, 0.05, P.warmHot, { i: 3.2 });
  lamp(-(width / 2 + 0.11), 0.8, 0.2, '#ffae55', 2.2, 1.0);
  pop();
}
function crenellate(x0, z0, x1, z1, y, t = 0.32) {
  const len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(z1 - z0, x1 - x0);
  const n = Math.max(2, Math.round(len / 0.55));
  for (let i = 0; i < n; i++) {
    const tt = (i + 0.5) / n, x = x0 + (x1 - x0) * tt, z = z0 + (z1 - z0) * tt;
    K.add('stone', rbox(0.3, 0.38, t, 0.03), x, y + 0.19, z, P.stoneW, { ry: -ang, grad: 0.25 });
    K.add('snow', rbox(0.3, 0.08, t, 0.035), x, y + 0.4, z, P.snow, { ry: -ang });
  }
  K.add('stone', box(len, 0.16, t + 0.08), (x0 + x1) / 2, y - 0.08, (z0 + z1) / 2, P.stoneD, { ry: -ang });
}
const FLAGS = [];
function tower(x, yb, z, r, h, o = {}) {
  const seg = o.seg ?? 14;
  K.add('stone', cyl(r, r * 1.06, h, seg), x, yb + h / 2, z, o.c ?? P.stoneW, { grad: 0.32, uvs: 0.55 });
  for (let yy = 1.2; yy < h - 0.3; yy += 1.6) K.add('stone', cyl(r + 0.05, r + 0.05, 0.12, seg), x, yb + yy, z, P.stoneD);
  // slit windows
  const nw = o.windows ?? 4;
  for (let k = 0; k < Math.floor(h / 1.6); k++) for (let i = 0; i < nw; i++) {
    const a = (i / nw) * PI * 2 + k * 0.4 + (o.wa ?? 0.6);
    const wy = yb + 0.8 + k * 1.6;
    const lit = rnd() < 0.75;
    const px = x + Math.sin(a) * (r + 0.01), pz = z + Math.cos(a) * (r + 0.01);
    K.add(lit ? 'glow' : 'plain', box(0.14, 0.5, 0.06), px, wy, pz, lit ? P.warm : '#1a2238', { ry: a, i: 2.8 });
    K.add('stone', box(0.26, 0.08, 0.12), px, wy + 0.29, pz, P.stoneD, { ry: a });
    K.add('snow', box(0.24, 0.04, 0.1), x + Math.sin(a) * (r + 0.04), wy - 0.27, z + Math.cos(a) * (r + 0.04), P.snow, { ry: a });
    if (lit) LIGHTS.push({ p: new V3(x + Math.sin(a) * (r + 0.4), wy, z + Math.cos(a) * (r + 0.4)), c: C('#ff9d45'), r: 1.5, i: 0.8 });
  }
  const top = yb + h;
  if (o.cone !== false) {
    const ch = o.coneH ?? r * 2.6;
    K.add('stone', cyl(r + 0.12, r + 0.02, 0.3, seg), x, top + 0.05, z, P.stoneD);
    K.add('roof', cone(r + 0.35, ch, 16), x, top + 0.2 + ch / 2, z, o.roofC ?? pick(P.roof), { uv: 'native', rep: [8 * (r + 0.35), ch * 1.6], grad: 0.3 });
    K.add('snow', tor(r + 0.3, 0.11, 6, 18), x, top + 0.25, z, P.snow, { rx: PI / 2 });
    K.add('snow', cone((r + 0.35) * 0.42, ch * 0.4, 16), x, top + 0.2 + ch * 0.8 + 0.02, z, P.snow);
    for (let i = 0; i < 18; i++) { if (rnd() < 0.3) continue; const a = (i / 18) * PI * 2, il = R(0.12, 0.5); K.add('ice', cone(0.04, il, 5), x + Math.sin(a) * (r + 0.32), top + 0.15 - il / 2, z + Math.cos(a) * (r + 0.32), P.ice, { rx: PI }); }
    const fy = top + 0.2 + ch;
    K.add('metal', cyl(0.03, 0.03, 0.9, 5), x, fy + 0.35, z, P.brass);
    K.add('metal', sph(0.07, 8, 6), x, fy + 0.05, z, P.brass);
    FLAGS.push({ p: new V3(x, fy + 0.72, z).applyMatrix4(T), len: 0.75, c: o.flag ?? pick(['#c23b3b', '#2b4a8a', '#d8a83a']) });
  } else {
    crenellateRing(x, top, z, r + 0.08, seg);
  }
}
function crenellateRing(x, y, z, r, seg) {
  K.add('stone', cyl(r + 0.12, r, 0.25, seg), x, y + 0.05, z, P.stoneD);
  const n = Math.round(r * 6);
  for (let i = 0; i < n; i++) { if (i % 2) continue; const a = (i / n) * PI * 2; K.add('stone', rbox(0.3, 0.38, 0.26, 0.03), x + Math.sin(a) * r, y + 0.36, z + Math.cos(a) * r, P.stoneW, { ry: a }); K.add('snow', rbox(0.3, 0.07, 0.26, 0.03), x + Math.sin(a) * r, y + 0.58, z + Math.cos(a) * r, P.snow, { ry: a }); }
  K.add('snow', cyl(r - 0.05, r - 0.05, 0.08, seg), x, y + 0.2, z, P.snow);
}

// ============================================================================ world
const TRAM_PATH = new THREE.CurvePath();
function buildWorld(ctx) {
  // ---------- streets
  const ROAD_Y = 0.04, SIDE_Y = 0.14;
  K.add('cobble', box(68.8, 0.08, 3.8), -25.0, 0.0, 7.5, '#9a95a8', { grad: 0 });
  K.add('cobble', box(3.8, 0.08, 65.0), 7.5, 0.0, -26.9, '#9a95a8', { grad: 0 });
  // sidewalks + curbs
  K.add('stone', box(14.5, 0.14, 0.7), -2.15, 0.07, 5.25, '#b4acb8', { grad: 0.1 });
  K.add('stone', box(0.7, 0.14, 14.6), 5.25, 0.07, -2.15, '#b4acb8', { grad: 0.1 });
  K.add('stone', box(0.7, 0.14, 0.7), 5.25, 0.07, 5.25, '#b4acb8');
  K.add('stone', box(15.2, 0.18, 0.14), -1.8, 0.09, 5.62, '#8f8898');
  K.add('stone', box(0.14, 0.18, 15.2), 5.62, 0.09, -1.8, '#8f8898');
  // outer verge (far side of the road): snowy bank
  K.add('stone', box(68.8, 0.16, 0.5), -25, 0.08, 9.55, '#8f8898'); K.add('stone', box(59.0, 0.16, 0.5), -30.1, 0.08, 5.45, '#8f8898');
  K.add('stone', box(0.5, 0.16, 68.8), 9.55, 0.08, -25, '#8f8898'); K.add('stone', box(0.5, 0.16, 59.0), 5.45, 0.08, -30.1, '#8f8898');
  for (let x = -40; x < 9; x += R(0.8, 1.6)) snowDrift(x, 0.14, 9.6, R(0.5, 0.9), 0.3, R(0.12, 0.22));
  for (let x = -40; x < -10; x += R(0.8, 1.6)) snowDrift(x, 0.14, 5.4, R(0.5, 0.9), 0.3, R(0.12, 0.22));
  for (let z = -40; z < 9; z += R(0.8, 1.6)) snowDrift(9.6, 0.14, z, 0.3, R(0.5, 0.9), R(0.12, 0.22));
  for (let z = -40; z < -10; z += R(0.8, 1.6)) snowDrift(5.4, 0.14, z, 0.3, R(0.5, 0.9), R(0.12, 0.22));
  for (let x = -9; x < 5; x += R(1.2, 2.4)) snowDrift(x, 0.14, 5.55, R(0.3, 0.6), 0.12, R(0.08, 0.14));
  // crosswalk & rune road markings
  for (let i = 0; i < 6; i++) K.add('plain', box(0.28, 0.02, 1.6), 2.6 + i * 0.5, ROAD_Y + 0.01, 7.5, '#e9e4d8', { jit: 0.08 });
  for (let i = 0; i < 6; i++) K.add('plain', box(1.6, 0.02, 0.28), 7.5, ROAD_Y + 0.01, -5.0 + i * 0.5, '#e9e4d8', { jit: 0.08 });
  // tram path + rails
  TRAM_PATH.add(new THREE.LineCurve3(new V3(-40, 0, 7.5), new V3(5.3, 0, 7.5)));
  TRAM_PATH.add(new THREE.QuadraticBezierCurve3(new V3(5.3, 0, 7.5), new V3(7.5, 0, 7.5), new V3(7.5, 0, 5.3)));
  TRAM_PATH.add(new THREE.LineCurve3(new V3(7.5, 0, 5.3), new V3(7.5, 0, -40)));
  const NR = 640;
  for (let i = 0; i < NR; i++) {
    const u0 = i / NR, u1 = (i + 1) / NR;
    const a = TRAM_PATH.getPointAt(u0), b = TRAM_PATH.getPointAt(u1);
    const tg = b.clone().sub(a); const len = tg.length(); tg.normalize();
    const nrm = new V3(-tg.z, 0, tg.x);
    const ang = Math.atan2(tg.x, tg.z);
    for (const s of [-0.36, 0.36]) { const m = a.clone().add(b).multiplyScalar(0.5).addScaledVector(nrm, s); K.add('metal', box(0.07, 0.05, len + 0.01), m.x, ROAD_Y + 0.04, m.z, '#8a8692', { ry: ang, jit: 0 }); }
    if (i % 3 === 0) { const m = a.clone(); K.add('wood', box(0.95, 0.03, 0.14), m.x, ROAD_Y + 0.015, m.z, '#4a3a32', { ry: ang }); }
  }
  // tram wire poles + wire
  const wirePts = [];
  for (let i = 0; i <= 160; i++) { const p = TRAM_PATH.getPointAt(i / 160); wirePts.push(new V3(p.x, 3.15, p.z)); }
  K.add('metal', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wirePts), 320, 0.022, 4, false), 0, 0, 0, '#1a1a22', { jit: 0 });
  for (let pd = 2; pd < TRAM_PATH.getLength(); pd += 5.2) { const u = pd / TRAM_PATH.getLength();
    const p = TRAM_PATH.getPointAt(u), tg = TRAM_PATH.getTangentAt(u);
    const nrm = new V3(tg.z, 0, -tg.x); // points outward (+z / +x side)
    const base = p.clone().addScaledVector(nrm, -1.95);
    K.add('metal', cyl(0.07, 0.1, 3.6, 8), base.x, 1.8, base.z, '#2b3a3a');
    const arm = p.clone().sub(base); const al = arm.length();
    K.add('metal', box(0.05, 0.05, al), (base.x + p.x) / 2, 3.3, (base.z + p.z) / 2, '#2b3a3a', { ry: Math.atan2(arm.x, arm.z) });
    K.add('metal', sph(0.09, 8, 6), base.x, 3.65, base.z, P.brass);
    K.add('snow', sph(0.1, 8, 4), base.x, 3.7, base.z, P.snow, { sy: 0.5 });
  }

  // ---------- terrace (tier 1) and bailey (tier 2) masses
  const T1 = 2.8, T2 = 5.8;
  K.add('stone', box(11.0, T1, 11.0), -4.1, T1 / 2, -4.1, P.stone, { grad: 0.35 });
  K.add('snow', rbox(11.0, 0.12, 11.0, 0.05), -4.1, T1 + 0.02, -4.1, P.snow, { grad: 0.05 });
  // bailey
  K.add('stone', box(7.4, T2 - T1, 7.4), -5.9, T1 + (T2 - T1) / 2, -5.9, P.stone, { grad: 0.4 });
  for (let i = 0; i < 6; i++) { K.add('stone', box(0.4, T2 - T1 - 0.2, 0.5), -9.2 + i * 1.4, T1 + (T2 - T1) / 2 - 0.1, -2.1, P.stoneD); K.add('stone', box(0.5, T2 - T1 - 0.2, 0.4), -2.1, T1 + (T2 - T1) / 2 - 0.1, -9.2 + i * 1.4, P.stoneD); }
  K.add('snow', rbox(7.4, 0.12, 7.4, 0.05), -5.9, T2 + 0.02, -5.9, P.snow);
  crenellate(-9.6, -2.2, -2.2, -2.2, T2 + 0.1);
  crenellate(-2.2, -2.2, -2.2, -9.6, T2 + 0.1);
  // bailey wall lamps
  for (const [x, z, ry] of [[-4, -2.2, 0], [-7.5, -2.2, 0]]) { push(x, 0, z, ry); wallLantern(0, 4.6, 0); pop(); }
  for (const [x, z] of [[-2.2, -4.5], [-2.2, -7.5]]) { push(x, 0, z, PI / 2); wallLantern(0, 4.6, 0); pop(); }
  // stairs: street -> terrace (two), terrace -> bailey (switchback along wall)
  stairs(-6.3, 0.14, 4.9, 0, -1, 3.4, T1 - 0.14, 1.1, 13);
  stairs(4.9, 0.14, -5.3, -1, 0, 3.4, T1 - 0.14, 1.1, 13);
  stairs(-9.0, T1, -1.45, 1, 0, 3.0, T2 - T1, 1.0, 12);
  push(-6.3, 0, 5.15); streetLamp(-1.05, 0.14, 0.0, 1.7); pop();
  K.add('stone', box(1.6, 0.16, 1.2), -5.25, T2 - 0.05, -1.45, P.stoneW);

  // ---------- street-level shops (tier 0): row facing +z then row facing +x
  const S0 = SIDE_Y;
  const T = TEX_SIGNS;
  house({ x: -8.375, lot: 2.45, y: S0, z: 3.25, w: 2.6, d: 3.0, floors: [{ kind: 'stone', h: 1.6 }, { kind: 'plaster', h: 1.3 }, { kind: 'plaster', h: 1.2 }], ridge: 'z', roofC: '#7a3f3f', plaster: '#f0dcc0',
    shop: { fascia: T.bakery, fasciaR: 0.39, awning: ['#c9883a', '#f3e6c4'], doorLeft: false } });
  house({ x: -4.175, lot: 2.55, y: S0, z: 3.25, w: 2.6, d: 3.0, floors: [{ kind: 'stone', h: 1.6 }, { kind: 'plaster', h: 1.35, balcony: true }, { kind: 'wood', h: 1.2, c: '#5a7a72' }], ridge: 'x', roofC: '#3d6b70', plaster: '#d9e4d6', dormer: true,
    shop: { awning: ['#2f6f6a', '#e8f0e0'], doorLeft: true, frameC: '#1f4a46' },
    extra: (o, y) => { const me = signPlane(T.potion, 0.36, 1.15, 0.9); const sx = o.w / 2 + 0.2; ROOT.add(placeObj(me, sx + 0.05, 2.6, 1.3, PI / 2)); K.add('wood', box(0.08, 1.25, 0.46), sx, 2.6, 1.3, P.timber); K.add('metal', box(0.3, 0.04, 0.04), sx - 0.12, 3.3, 1.3, P.iron); lamp(sx + 0.25, 2.6, 1.3, '#7dffcf', 1.6, 0.9); } });
  house({ x: -1.525, lot: 2.75, y: S0, z: 3.25, w: 2.6, d: 3.0, floors: [{ kind: 'stone', h: 1.8 }, { kind: 'plaster', h: 1.35 }], ridge: 'z', roofC: '#46597e', plaster: '#e9d6c9', chx: 0.6, chz: -0.4,
    shop: { doorLeft: true, frameC: '#3a2a22', hang: T.smith, hangR: 1.0 },
    extra: () => {
      // open forge alcove out front
      K.add('stone', box(1.2, 0.9, 0.7), 0.55, 0.45, 1.75, P.stoneD);
      K.add('glow', box(0.8, 0.35, 0.3), 0.55, 0.62, 2.0, '#ff6a20', { i: 4.5 });
      K.add('stone', box(1.0, 0.2, 0.5), 0.55, 0.95, 1.85, '#3a3440');
      K.add('metal', box(0.5, 0.18, 0.2), 1.25, 0.62, 2.35, '#2a2a30');
      K.add('metal', box(0.18, 0.4, 0.18), 1.25, 0.3, 2.35, '#2a2a30');
      lamp(0.6, 0.8, 2.4, '#ff6a20', 3.6, 1.8);
      SPARK_EMITTERS.push(W(0.55, 0.8, 2.0));
      barrel(-0.6, 0, 2.0); crate(-0.95, 0, 1.95, 0.36);
    } });
  house({ x: 0.725, lot: 1.75, y: S0, z: 3.25, w: 1.6, d: 3.0, floors: [{ kind: 'stone', h: 1.5 }, { kind: 'plaster', h: 1.25 }, { kind: 'plaster', h: 1.2 }, { kind: 'wood', h: 1.1, c: '#7a5a8a' }], ridge: 'z', roofC: '#58467a', plaster: '#d8dbe8', chimney: false,
    shop: { doorLeft: false, frameC: '#2a2a3a' } });
  // corner tavern + turret + billboard
  house({ x: 3.25, lot: 3.3, dlot: 3.3, y: S0, z: 3.25, w: 3.2, d: 3.2, faces: ['pz', 'px'], floors: [{ kind: 'stone', h: 1.8 }, { kind: 'plaster', h: 1.4, balcony: true }, { kind: 'plaster', h: 1.3 }], ridge: 'x', roofC: '#7a3f3f', plaster: '#efe3c9', pitch: 0.95,
    shop: { fascia: T.tavern, fasciaR: 0.5, awning: ['#7a2a2a', '#e9c98a'], doorLeft: true, frameC: '#3a1e1a' },
    extra: (o, y, rise) => {
      // corner turret
      tower(o.w / 2 + 0.2, 1.9, o.d / 2 + 0.2, 0.62, y - 1.75, { roofC: '#7a3f3f', windows: 3, wa: 0.2, coneH: 2.0, flag: '#d8a83a' });
      // rooftop billboard
      push(-0.2, y + rise * 0.55, -0.6);
      for (const s of [-1, 1]) K.add('metal', box(0.08, 2.1, 0.08), s * 1.0, 0.6, 0, P.iron);
      K.add('metal', box(2.5, 0.08, 0.08), 0, 0.2, 0, P.iron);
      K.add('metal', rbox(2.5, 1.7, 0.18, 0.06), 0, 1.45, 0, '#1c1a26');
      const bb = signPlane(T.billboard, 2.3, 1.5, 1.4); ROOT.add(placeObj(bb, 0, 1.45, 0.1, 0));
      K.add('snow', rbox(2.5, 0.1, 0.25, 0.04), 0, 2.33, 0, P.snow);
      for (const s of [-1, 1]) { K.add('metal', box(0.04, 0.04, 0.35), s * 0.9, 2.3, 0.2, P.iron); K.add('glow', sph(0.06, 6, 4), s * 0.9, 2.3, 0.38, '#ffd0ff', { i: 3 }); }
      lamp(0, 1.4, 0.9, '#c77dff', 3.2, 1.3);
      pop();
      // EST coin sign
      const es = signPlane(T.est, 0.7, 0.7, 0.2); ROOT.add(placeObj(es, o.w / 2 + 0.3, 3.6, -0.3, PI / 2));
      K.add('metal', cyl(0.38, 0.38, 0.06, 18), o.w / 2 + 0.28, 3.6, -0.3, P.brass, { rz: PI / 2 });
    } });
  // +x row (ry = PI/2 so local +z faces +x)
  house({ x: 3.25, lot: 3.1, y: S0, z: 0.05, ry: PI / 2, w: 3.0, d: 3.2, faces: ['pz'], floors: [{ kind: 'stone', h: 1.6 }, { kind: 'plaster', h: 1.3 }, { kind: 'wood', h: 1.2, c: '#3f5a7a' }], ridge: 'x', roofC: '#40566e', plaster: '#e7cdb4',
    shop: { fascia: T.post, fasciaR: 0.39, doorLeft: false, frameC: '#1f2c4a', awning: ['#1f2c4a', '#d9b86a'] } });
  house({ x: 3.25, lot: 2.95, y: S0, z: -2.975, ry: PI / 2, w: 3.2, d: 3.2, faces: ['pz', 'nx'], floors: [{ kind: 'stone', h: 1.7 }, { kind: 'plaster', h: 1.35, balcony: true }, { kind: 'plaster', h: 1.3 }], ridge: 'z', roofC: '#58467a', plaster: '#e9d6c9',
    shop: { hang: T.inn, hangR: 0.5, doorLeft: true, frameC: '#3a2350', awning: ['#3a2350', '#e2b85a'] } });
  house({ x: 3.25, lot: 3.45, y: S0, z: -7.875, ry: PI / 2, w: 3.4, d: 3.2, faces: ['pz', 'px', 'nz'], floors: [{ kind: 'stone', h: 1.6 }, { kind: 'plaster', h: 1.3 }, { kind: 'plaster', h: 1.25 }], ridge: 'x', roofC: '#3d6b70', plaster: '#f0dcc0', dormer: true,
    shop: { fascia: T.lantern, fasciaR: 0.39, doorLeft: false, frameC: '#2c4a33', awning: ['#2c4a33', '#efe0b0'] } });

  // street furniture
  for (const x of [-9.0, -5.0, -2.9, 1.9]) streetLamp(x, S0, 5.35);
  for (const z of [-8.8, -5.9, -1.5, 2.0]) streetLamp(5.35, S0, z);
  postBox(5.2, S0, 1.6, PI / 2);
  bench(-7.2, S0, 5.1, PI); barrel(-9.3, S0, 4.95); barrel(-9.0, S0, 5.3); crate(-0.3, S0, 5.1, 0.36, 0.3);
  cart(-3.0, ROAD_Y, 9.15, 0.05);
  pine(-9.3, 0.14, 9.5, 0.9); pine(9.4, 0.14, -9.3, 1.0); pine(9.35, 0.14, 9.35, 0.75);
  pine(4.95, S0, 4.95, 0.55, true);
  snowman(8.9, 0.14, 2.5, -0.8);
  signpost(9.1, 0.14, 8.9, -PI / 4, T.arrow);
  // tram stop
  push(-0.5, 0.14, 9.45);
  for (const s of [-1, 1]) K.add('metal', cyl(0.05, 0.05, 1.9, 6), s * 0.9, 0.95, 0, P.iron);
  K.add('metal', rbox(2.2, 0.08, 0.7, 0.03), 0, 1.95, -0.1, '#2b3a3a', { rx: -0.12 });
  K.add('snow', rbox(2.1, 0.1, 0.6, 0.04), 0, 2.03, -0.1, P.snow, { rx: -0.12 });
  bench(0, 0, -0.05, PI);
  K.add('glow', box(0.6, 0.12, 0.05), 0, 1.75, 0.22, '#ffd27a', { i: 2.5 });
  pop();
  const st = signPlane(T.stop, 0.5, 0.5, 0.3); ROOT.add(placeObj(st, 1.65, 2.25, 9.48, PI));
  K.add('metal', cyl(0.04, 0.04, 2.1, 6), 1.65, 1.05, 9.5, P.iron);

  // overhead wires with bunting + lantern strings across the street
  wire(new V3(-8.2, 4.4, 4.95), new V3(-8.0, 3.7, 9.55), true);
  wire(new V3(-3.6, 4.6, 4.95), new V3(-4.2, 3.6, 9.55), true);
  wire(new V3(1.0, 5.6, 4.95), new V3(1.3, 3.7, 9.55), false);
  wire(new V3(4.95, 4.6, -1.3), new V3(9.55, 3.6, -1.2), true);
  wire(new V3(4.95, 4.4, -6.2), new V3(9.55, 3.7, -6.5), true);
  wire(new V3(-9.4, 4.0, 4.95), new V3(4.95, 5.4, 4.95), false, 0.6, 0.05);

  // ---------- terrace (tier 1): plaza, windmill, cottages, chapel
  const TY = T1 + 0.06;
  // plaza cobbles
  K.add('cobble', box(3.4, 0.06, 3.4), -0.3, TY, -0.3, '#a8a2b4', { grad: 0 });
  // market stall
  push(-0.6, TY, 0.4, 0.3);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) K.add('wood', box(0.08, 1.5, 0.08), sx * 0.7, 0.75, sz * 0.4, '#6a4a32');
  K.add('wood', box(1.5, 0.6, 0.9), 0, 0.3, 0, '#8a5a32');
  for (let i = 0; i < 8; i++) K.add('cloth', box(0.2, 0.03, 1.1), -0.7 + i * 0.2, 1.55, 0, i % 2 ? '#f1e3c4' : '#b5373b', { rx: 0.0, rz: 0 });
  K.add('snow', rbox(1.5, 0.08, 1.05, 0.04), 0, 1.6, 0, P.snow);
  for (let i = 0; i < 10; i++) K.add('plain', sph(0.07, 6, 4), R(-0.6, 0.6), 0.66, R(-0.3, 0.3), pick(['#d07a2a', '#c23b3b', '#e0b040', '#7a3a7a']));
  for (let i = 0; i < 4; i++) K.add('glow', cyl(0.05, 0.05, 0.12, 6), -0.5 + i * 0.33, 0.7, 0.35, pick(['#7dffcf', '#ff8ad8', '#ffd27a', '#8ab4ff']), { i: 3 });
  lamp(0, 1.0, 0.7, '#ffcf8a', 2.4, 1.0);
  K.add('glow', box(0.14, 0.2, 0.14), 0.75, 1.2, 0.45, P.warmHot, { i: 3.2 });
  pop();
  const mk = signPlane(T.market, 1.4, 0.35, 0.6); ROOT.add(placeObj(mk, -0.37, TY + 1.95, 0.88, 0.3));
  K.add('wood', box(1.5, 0.42, 0.05), -0.38, TY + 1.95, 0.85, '#5a3a24', { ry: 0.3 });
  // brazier
  K.add('metal', cyl(0.3, 0.18, 0.3, 10), 0.9, TY + 0.55, -1.0, P.iron);
  for (let i = 0; i < 3; i++) K.add('metal', box(0.04, 0.5, 0.04), 0.9 + Math.cos(i * 2.1) * 0.2, TY + 0.25, -1.0 + Math.sin(i * 2.1) * 0.2, P.iron);
  BRAZIERS.push(W(0.9, TY + 0.75, -1.0));
  lamp(0.9, TY + 1.0, -1.0, '#ff8a3a', 3.6, 1.6);
  bench(-0.2, TY, -1.6, 0.2); snowman(-1.6, TY, -0.4, 0.6);
  // well
  push(1.0, TY, 1.0);
  K.add('stone', cyl(0.45, 0.5, 0.55, 14, true), 0, 0.28, 0, P.stoneW, { grad: 0.3 }); K.add('stone', tor(0.47, 0.08, 6, 16), 0, 0.56, 0, P.stoneW, { rx: PI / 2 });
  K.add('snow', tor(0.47, 0.07, 6, 16), 0, 0.62, 0, P.snow, { rx: PI / 2 });
  K.add('ice', cyl(0.42, 0.42, 0.02, 14), 0, 0.45, 0, '#9fd4ff');
  for (const s of [-1, 1]) K.add('wood', box(0.08, 1.1, 0.08), s * 0.45, 0.85, 0, P.timber);
  push(0, 1.45, 0, 0); roof(1.2, 0.9, 0, { color: '#7a3f3f', pitch: 0.7, ov: 0.12, noGable: true }); pop();
  K.add('wood', cyl(0.04, 0.04, 0.9, 6), 0, 1.2, 0, P.timber, { rz: PI / 2 });
  pop();
  // sky-lantern launch point
  SKY_LANTERN_ORIGIN.copy(W(-0.3, TY + 0.4, -0.3));
  // cottages along the terrace arms
  house({ x: -8.3, lot: 2.4, y: TY, z: 0.4, w: 2.2, d: 1.8, faces: ['pz', 'px', 'nx'], floors: [{ kind: 'plaster', h: 1.3 }, { kind: 'plaster', h: 1.15 }], ridge: 'x', roofC: '#46597e', plaster: '#d9e4d6' });
  house({ x: -0.1, lot: 2.4, y: TY, z: -8.3, ry: PI / 2, w: 2.4, d: 2.2, faces: ['pz', 'px'], floors: [{ kind: 'plaster', h: 1.35 }, { kind: 'plaster', h: 1.2 }], ridge: 'z', roofC: '#3d6b70', plaster: '#e7cdb4' });
  // chapel with bell tower on the right arm
  push(-0.4, TY, -4.6, PI / 2);
  K.add('stone', rbox(2.0, 2.4, 3.0, 0.05), 0, 1.2, 0, P.stoneW, { grad: 0.3 });
  onFaces(2.0, 3.0, ['pz', 'px', 'nx'], (fw) => { const n = Math.max(1, Math.round(fw / 1.1)); for (let i = 0; i < n; i++) { const u = -fw / 2 + (fw / n) * (i + 0.5); K.add('glow', box(0.32, 0.95, 0.04), u, 1.35, 0.02, '#ffb070', { i: 2.6 }); K.add('glow', cyl(0.16, 0.16, 0.04, 10, false), u, 1.83, 0.02, '#ffb070', { rx: PI / 2, i: 2.6 }); K.add('stone', box(0.46, 0.08, 0.14), u, 0.84, 0.05, P.stoneD); lamp(u, 1.4, 0.4, '#ffa050', 1.6, 0.8); } });
  roof(2.0 + 0.0, 3.0, 2.4, { color: '#58467a', pitch: 1.0, gableMat: 'stone', gableC: P.stoneW });
  tower(0, 2.4, 0.9, 0.48, 1.9, { roofC: '#58467a', windows: 4, coneH: 1.7, flag: '#2b4a8a' });
  pop();
  // windmill on the far-left arm
  WINDMILL.base = W(-4.7, TY, 0.3);
  // trees and fences on the terrace
  for (const [x, z, s] of [[-2.5, 0.8, 0.8], [-6.6, 0.9, 0.7], [0.9, -3.0, 0.75], [0.9, -6.4, 0.85], [-3.4, -1.2, 0.55], [-9.3, -1.6, 0.9], [-1.4, -9.2, 0.9]]) pine(x, TY, z, s);
  fence(-3.4, 1.3, -1.4, 1.3, TY); fence(1.3, 1.2, 1.3, -1.4, TY); fence(1.3, -6.0, 1.3, -9.4, TY);

  // ---------- bailey (tier 2) towers + keep
  const BY = T2 + 0.06;
  tower(-2.2, T1, -2.2, 1.2, 8.6, { roofC: '#46597e', windows: 4, coneH: 3.2, flag: '#c23b3b', wa: 0.3 });
  tower(-9.3, T1, -2.2, 0.85, 6.0, { roofC: '#3d6b70', windows: 3, coneH: 2.3 });
  tower(-2.2, T1, -9.3, 0.85, 6.4, { roofC: '#3d6b70', windows: 3, coneH: 2.3 });
  tower(-9.2, T1, -9.2, 1.0, 5.4, { cone: false, windows: 3 });
  // gate in the bailey wall
  push(-5.2, T1, -2.2);
  K.add('stone', box(1.5, 2.0, 0.4), 0, 1.0, 0.15, P.stoneW);
  K.add('glow', box(0.8, 1.0, 0.05), 0, 0.8 + 1.0, 0.36, '#ff9a40', { i: 2.2 });
  K.add('glow', cyl(0.4, 0.4, 0.05, 14), 0, 2.3, 0.36, '#ff9a40', { rx: PI / 2, i: 2.2 });
  for (let i = 0; i < 5; i++) K.add('metal', box(0.04, 1.4, 0.04), -0.32 + i * 0.16, 1.8, 0.42, P.iron);
  for (let i = 0; i < 4; i++) K.add('metal', box(0.8, 0.04, 0.04), 0, 1.3 + i * 0.32, 0.42, P.iron);
  lamp(0, 1.9, 0.9, '#ff9a40', 3.0, 1.2);
  pop();
  // keep
  const kx = -6.0, kz = -6.0;
  push(kx, BY, kz);
  // stage 1
  K.add('stone', rbox(4.8, 3.6, 4.8, 0.06), 0, 1.8, 0, '#a89fb0', { grad: 0.35 });
  for (const s of [-1, 1]) for (const f of [0, 1]) { const x = f ? 2.42 : s * 1.2, z = f ? s * 1.2 : 2.42; K.add('stone', box(f ? 0.35 : 0.45, 3.4, f ? 0.45 : 0.35), x, 1.7, z, P.stoneD, { grad: 0.3 }); }
  K.add('stone', box(5.0, 0.2, 5.0), 0, 3.6, 0, P.stoneD);
  // rose window (+z) & clock (+x)
  const rose = signPlane(T.rose, 1.9, 1.9, 1.6); ROOT.add(placeObj(rose, 0, 2.05, 2.43, 0));
  K.add('stone', tor(0.98, 0.1, 6, 28), 0, 2.05, 2.42, P.stoneW);
  lamp(0, 2.0, 3.2, '#ff8ad0', 3.4, 1.2);
  const clk = signPlane(T.clock, 1.5, 1.5, 0.5); ROOT.add(placeObj(clk, 2.43, 2.05, 0, PI / 2));
  K.add('metal', tor(0.78, 0.07, 6, 28), 2.42, 2.05, 0, P.brass, { ry: PI / 2 });
  CLOCK.center = W(2.47, 2.05, 0); CLOCK.yaw = PI / 2;
  // tall lancets on stage 1 sides
  onFaces(4.8, 4.8, ['px', 'pz', 'nx', 'nz'], (fw, fk) => {
    for (const u of fk === 'pz' || fk === 'px' ? [-1.65, 1.65] : [-1.2, 0, 1.2]) { K.add('glow', box(0.32, 1.3, 0.04), u, 2.0, 0.02, '#ffaa55', { i: 2.6 }); K.add('glow', cone(0.16, 0.3, 4), u, 2.8, 0.02, '#ffaa55', { i: 2.6, ry: PI / 4, sz: 0.2 }); K.add('stone', box(0.5, 0.1, 0.14), u, 1.3, 0.06, P.stoneD); lamp(u, 2.0, 0.5, '#ff9a45', 1.7, 0.8); }
  });
  // banners hanging on stage 1 (+z and +x faces)
  BANNERS.push({ p: W(-1.2, 3.35, 2.5), ry: 0, tex: 'crest' }, { p: W(1.2, 3.35, 2.5), ry: 0, tex: 'crestRed' });
  BANNERS.push({ p: W(2.5, 3.35, -1.25), ry: PI / 2, tex: 'crestRed' }, { p: W(2.5, 3.35, 1.25), ry: PI / 2, tex: 'crest' });
  // stage 2
  K.add('stone', rbox(4.0, 3.0, 4.0, 0.06), 0, 3.7 + 1.5, 0, '#b0a8b8', { grad: 0.35 });
  onFaces(4.0, 4.0, ['px', 'pz', 'nx', 'nz'], () => { for (const u of [-0.9, 0.9]) windowUnit(u, 5.4, 0.42, 0.8, { frame: '#3a3040', shutters: false }); });
  // gondola balcony on +x side of stage 2
  K.add('wood', box(1.0, 0.1, 1.4), 2.45, 4.2, 0.0, P.timberL);
  K.add('snow', rbox(0.95, 0.07, 1.35, 0.03), 2.45, 4.27, 0.0, P.snow);
  for (const s of [-1, 1]) K.add('wood', box(0.08, 0.7, 0.08), 2.9, 4.55, s * 0.6, P.timber);
  K.add('metal', cyl(0.18, 0.18, 0.1, 14), 2.9, 5.4, 0, P.iron, { rx: PI / 2 });
  K.add('wood', box(0.12, 1.3, 0.12), 2.9, 4.8, 0, P.timber);
  GONDOLA.a = W(2.95, 5.45, 0);
  // top platform, crenels, corner turrets
  K.add('stone', box(4.4, 0.25, 4.4), 0, 6.75, 0, P.stoneD);
  K.add('snow', rbox(4.2, 0.12, 4.2, 0.05), 0, 6.9, 0, P.snow);
  crenellate(-2.1, 2.1, 2.1, 2.1, 6.9, 0.28); crenellate(2.1, 2.1, 2.1, -2.1, 6.9, 0.28); crenellate(2.1, -2.1, -2.1, -2.1, 6.9, 0.28); crenellate(-2.1, -2.1, -2.1, 2.1, 6.9, 0.28);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) tower(sx * 2.15, 3.7, sz * 2.15, 0.55, 4.2, { roofC: '#46597e', windows: 3, coneH: 2.0, flag: sx > 0 && sz > 0 ? '#d8a83a' : '#c23b3b' });
  OWL.base = W(0, 6.95, 0.3);
  pop();
  // bailey props
  for (const [x, z] of [[-3.0, -3.0], [-8.6, -3.0], [-3.0, -8.6]]) pine(x, BY, z, 0.6);
  barrel(-3.3, BY, -4.5); crate(-3.3, BY, -5.1, 0.35);

  // gondola cable station (front-right corner, street level)
  push(8.7, 0.14, -8.7);
  const GH = 9.8; // tall enough that the cabin clears every roof on its run
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) K.add('wood', box(0.16, GH, 0.16), sx * 0.55, GH / 2, sz * 0.55, '#6a4a32', { rz: -sx * 0.025, rx: sz * 0.025 });
  for (let y = 1; y < GH - 0.2; y += 1.2) { K.add('wood', box(1.2, 0.08, 0.08), 0, y, 0.55, '#5a3a24'); K.add('wood', box(1.2, 0.08, 0.08), 0, y, -0.55, '#5a3a24'); K.add('wood', box(0.08, 0.08, 1.2), 0.55, y, 0, '#5a3a24'); K.add('wood', box(0.08, 0.08, 1.2), -0.55, y, 0, '#5a3a24'); }
  for (let y = 0.4; y < GH - 0.4; y += 1.2) { K.add('wood', box(0.05, 1.55, 0.05), 0, y + 0.6, 0.57, '#5a3a24', { rz: 0.7 }); K.add('wood', box(0.05, 1.55, 0.05), 0.57, y + 0.6, 0, '#5a3a24', { rx: 0.7 }); }
  K.add('wood', box(1.7, 0.14, 1.7), 0, GH + 0.05, 0, P.timberL);
  K.add('snow', rbox(1.65, 0.1, 1.65, 0.04), 0, GH + 0.14, 0, P.snow);
  push(0, GH + 0.1, 0, 0); roof(1.7, 1.5, 0.95, { color: '#7a3f3f', pitch: 0.65, ov: 0.15, noGable: true }); pop();
  for (const s of [-1, 1]) K.add('wood', box(0.1, 0.95, 0.1), s * 0.7, GH + 0.6, 0.65, '#5a3a24');
  for (const s of [-1, 1]) K.add('wood', box(0.1, 0.95, 0.1), s * 0.7, GH + 0.6, -0.65, '#5a3a24');
  K.add('metal', cyl(0.22, 0.22, 0.1, 14), -0.6, GH + 0.65, 0.2, P.iron, { rx: PI / 2, ry: 0.8 });
  wallLanternFree(0.75, GH + 0.4, 0.75);
  wallLanternFree(-0.62, 2.2, 0.62);
  pop();
  GONDOLA.b = new V3(8.2, 0.14 + GH + 0.75, -8.4);
  K.add('metal', new THREE.TubeGeometry(catenary(GONDOLA.a, GONDOLA.b, 0.3), 60, 0.025, 4, false), 0, 0, 0, '#1a1a22', { jit: 0 });
}
function wallLanternFree(x, y, z) {
  K.add('glow', box(0.14, 0.2, 0.14), x, y, z, P.warmHot, { i: 3.2 });
  K.add('metal', cone(0.14, 0.12, 4), x, y + 0.16, z, P.iron, { ry: PI / 4 });
  lamp(x, y, z, '#ffae55', 2.4, 1.0);
}
function catenary(a, b, sag) {
  const pts = [];
  for (let i = 0; i <= 30; i++) { const t = i / 30; const p = a.clone().lerp(b, t); p.y -= Math.sin(t * PI) * sag; pts.push(p); }
  return new THREE.CatmullRomCurve3(pts);
}
function wire(a, b, bunting = true, sag = 0.45, r = 0.018) {
  const cv = catenary(a, b, sag);
  K.add('metal', new THREE.TubeGeometry(cv, 30, r, 4, false), 0, 0, 0, '#16161c', { jit: 0 });
  const cols = ['#c23b3b', '#e0b040', '#2f6f6a', '#f1e3c4', '#58467a'];
  const n = Math.round(a.distanceTo(b) / 0.32);
  for (let i = 1; i < n; i++) {
    const t = i / n, p = cv.getPoint(t);
    if (bunting) {
      const tg = cv.getTangent(t); const ang = Math.atan2(tg.x, tg.z) + PI / 2;
      const shp = new THREE.Shape(); shp.moveTo(-0.11, 0); shp.lineTo(0.11, 0); shp.lineTo(0, -0.26); shp.closePath();
      const fg = cached('flagTri', () => new THREE.ShapeGeometry(shp));
      K.add('cloth', fg, p.x, p.y - 0.01, p.z, cols[i % cols.length], { ry: ang, sway: true, grad: 0.1 });
    } else if (i % 2 === 0) {
      K.add('glow', sph(0.055, 8, 6), p.x, p.y - 0.1, p.z, pick(['#ffd27a', '#ffb35c', '#ffe6a8']), { i: 3.4 });
      if (i % 4 === 0) LIGHTS.push({ p: new V3(p.x, p.y - 0.1, p.z), c: C('#ffb35c'), r: 1.6, i: 0.6 });
    }
  }
}

// moving things filled in by buildWorld
const SPARK_EMITTERS = [];
const BRAZIERS = [];
const SKY_LANTERN_ORIGIN = new V3();
const WINDMILL = {};
const CLOCK = {};
const GONDOLA = {};
const OWL = {};
const BANNERS = [];

// ============================================================================ dynamic actors
function buildTram() {
  const k = new Kit();
  push(0, 0, 0);
  const L = 2.6, Wd = 1.0;
  k.add('plain', rbox(Wd, 0.55, L, 0.12, 2), 0, 0.55, 0, '#2f6f5a', { grad: 0.3 });
  k.add('plain', rbox(Wd, 0.6, L, 0.12, 2), 0, 1.12, 0, '#ecd9a6', { grad: 0.25 });
  k.add('plain', rbox(Wd + 0.06, 0.07, L + 0.04, 0.03), 0, 0.84, 0, P.brass);
  k.add('plain', rbox(Wd + 0.06, 0.18, L + 0.1, 0.09, 2), 0, 1.5, 0, '#26332e');
  k.add('snow', rbox(Wd - 0.05, 0.1, L - 0.1, 0.05, 2), 0, 1.62, 0, P.snow);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) k.add('glow', box(0.03, 0.34, 0.42), s * (Wd / 2 + 0.005), 1.15, -0.85 + i * 0.57, P.warmHot, { i: 2.6 });
    k.add('glow', box(0.7, 0.36, 0.03), 0, 1.15, s * (L / 2 + 0.005), P.warmHot, { i: 2.4 });
    for (const sx of [-1, 1]) k.add('glow', cyl(0.07, 0.07, 0.04, 10), sx * 0.32, 0.55, s * (L / 2 + 0.02), '#fff0c0', { rx: PI / 2, i: 4.5 });
    k.add('metal', box(Wd + 0.1, 0.1, 0.1), 0, 0.28, s * (L / 2 + 0.04), '#2a2a30');
  }
  for (const s of [-1, 1]) for (const z of [-0.8, 0.8]) k.add('metal', cyl(0.17, 0.17, 0.08, 12), s * 0.36, 0.2, z, '#1c1c22', { rz: PI / 2 });
  k.add('metal', box(0.04, 1.4, 0.04), 0, 2.15, 0.2, '#1c1c22', { rx: 0.55 });
  k.add('metal', box(0.4, 0.04, 0.06), 0, 2.72, -0.15, '#1c1c22');
  pop();
  const g = k.build();
  const plate = signPlane(TEX_SIGNS.tram, 0.6, 0.15, 1.2); plate.position.set(0, 1.42, L / 2 + 0.07); g.add(plate);
  const plate2 = signPlane(TEX_SIGNS.tram, 0.6, 0.15, 1.2); plate2.position.set(0, 1.42, -L / 2 - 0.07); plate2.rotation.y = PI; g.add(plate2);
  return g;
}
function buildGondola() {
  const k = new Kit();
  k.add('metal', cyl(0.12, 0.12, 0.06, 12), 0, 0, 0, P.iron, { rx: PI / 2 });
  k.add('metal', box(0.05, 0.9, 0.05), 0, -0.45, 0, P.iron);
  k.add('plain', rbox(0.9, 0.12, 0.7, 0.05), 0, -0.95, 0, '#26332e');
  k.add('snow', rbox(0.8, 0.07, 0.6, 0.03), 0, -0.88, 0, P.snow);
  k.add('plain', rbox(0.85, 0.75, 0.65, 0.08, 2), 0, -1.38, 0, '#b3342e', { grad: 0.3 });
  k.add('plain', rbox(0.88, 0.06, 0.68, 0.03), 0, -1.2, 0, P.brass);
  for (const s of [-1, 1]) { k.add('glow', box(0.6, 0.26, 0.03), 0, -1.32, s * 0.33, P.warmHot, { i: 2.8 }); k.add('glow', box(0.03, 0.26, 0.45), s * 0.43, -1.32, 0, P.warmHot, { i: 2.8 }); }
  k.add('plain', rbox(0.9, 0.08, 0.7, 0.03), 0, -1.78, 0, '#26332e');
  return k.build({ shadows: true });
}
function buildWindmill() {
  const base = WINDMILL.base;
  push(base.x, base.y, base.z, 0.6);
  K.add('stone', cyl(0.75, 0.95, 1.2, 8), 0, 0.6, 0, P.stoneW, { grad: 0.3 });
  K.add('plaster', cyl(0.55, 0.75, 2.4, 8), 0, 2.4, 0, '#efe3c9', { grad: 0.3 });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2 + PI / 8; K.add('wood', box(0.08, 2.4, 0.05), Math.sin(a) * 0.66, 2.4, Math.cos(a) * 0.66, P.timber, { ry: a, rx: -0.08 }); }
  K.add('wood', cyl(0.62, 0.62, 0.12, 8), 0, 3.62, 0, P.timber);
  K.add('roof', cone(0.75, 1.0, 8), 0, 4.18, 0, '#7a3f3f', { uv: 'native', rep: [5, 1.6] });
  K.add('snow', cone(0.45, 0.55, 8), 0, 4.45, 0, P.snow);
  push(0, 0, 0.62); windowUnit(0, 2.6, 0.3, 0.42, { shutters: true }); door(0, 0.0, 0.5, 0.95); pop();
  K.add('metal', cyl(0.07, 0.07, 0.7, 8), 0, 3.6, 0.85, P.iron, { rx: PI / 2 });
  pop();
  const hub = new THREE.Group();
  const k = new Kit();
  k.add('wood', cyl(0.14, 0.14, 0.2, 10), 0, 0, 0, P.timber, { rx: PI / 2 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 2;
    push(0, 0, 0.08, 0);
    const T0 = T; T = T.clone().multiply(new THREE.Matrix4().makeRotationZ(a));
    k.add('wood', box(0.08, 2.0, 0.06), 0, 1.05, 0, P.timber);
    for (let j = 0; j < 6; j++) k.add('wood', box(0.5, 0.04, 0.04), 0.22, 0.4 + j * 0.3, 0, P.timberL);
    k.add('cloth', box(0.42, 1.55, 0.02), 0.24, 1.2, -0.02, '#efe6d6', { grad: 0.1 });
    k.add('snow', box(0.5, 0.05, 0.08), 0.22, 2.0, 0.0, P.snow);
    T = T0;
    pop();
  }
  hub.add(k.build());
  push(base.x, base.y, base.z, 0.6);
  placeObj(hub, 0, 3.6, 1.15, 0);
  pop();
  ROOT.add(hub);
  return hub;
}
function buildOwl() {
  // giant chubby snow-owl sitting on the keep, holding a glowing orb
  const body = new Kit(), head = new Kit();
  const cream = '#f4eee0', grey = '#b8b2c8', dark = '#5a566a';
  body.add('plain', sph(1.25, 28, 20), 0, 1.25, 0, cream, { sx: 1.05, sy: 1.12, sz: 0.95, grad: 0.35 });
  body.add('plain', sph(0.95, 24, 16), 0, 1.15, 0.38, '#fffaf0', { sy: 1.05, sz: 0.7, grad: 0.2 });
  for (let i = 0; i < 26; i++) { const a = R(-1.1, 1.1), yy = R(0.5, 1.9); body.add('plain', sph(0.09, 8, 6), Math.sin(a) * 1.15, yy, Math.cos(a) * 1.08, dark, { sx: 1.4, sy: 0.55, sz: 0.4, ry: a }); }
  for (const s of [-1, 1]) {
    body.add('plain', sph(0.8, 20, 14), s * 1.0, 1.25, -0.1, grey, { sx: 0.45, sy: 1.0, sz: 0.85, rz: s * 0.18, grad: 0.4 });
    for (let k2 = 0; k2 < 4; k2++) body.add('plain', sph(0.3, 10, 8), s * 1.18, 0.6 + k2 * 0.12, -0.35 - k2 * 0.12, dark, { sx: 0.3, sy: 0.9, sz: 0.5 });
    for (let t = -1; t <= 1; t++) body.add('plain', cone(0.07, 0.25, 6), s * 0.38 + t * 0.09, 0.05, 0.85, '#e0a040', { rx: PI / 2 - 0.3 });
  }
  body.add('snow', sph(0.6, 16, 10), 0.3, 2.2, -0.4, P.snow, { sy: 0.35 });
  // scarf
  body.add('cloth', tor(0.9, 0.16, 8, 24), 0, 2.05, 0, '#c23b3b', { rx: PI / 2 + 0.08 });
  body.add('cloth', box(0.28, 0.75, 0.08), 0.45, 1.65, 0.86, '#c23b3b', { rz: 0.25, rx: -0.2, sway: true });
  for (let i = 0; i < 5; i++) body.add('cloth', box(0.05, 0.12, 0.05), 0.34 + i * 0.055, 1.26, 0.97, '#e0b040', { rz: 0.25 });
  // orb cradle
  body.add('metal', tor(0.36, 0.05, 6, 18), 0, 0.85, 1.05, P.brass, { rx: 1.2 });
  body.add('glow', sph(0.32, 20, 14), 0, 1.02, 1.12, '#8afff0', { i: 4.0 });
  // head
  head.add('plain', sph(0.95, 26, 18), 0, 0, 0, cream, { sx: 1.08, sy: 0.95, grad: 0.3 });
  for (const s of [-1, 1]) {
    head.add('plain', sph(0.42, 18, 12), s * 0.36, -0.02, 0.62, '#fffaf2', { sz: 0.45, grad: 0.1 });
    head.add('plain', cone(0.22, 0.55, 7), s * 0.62, 0.78, -0.05, grey, { rz: -s * 0.45, grad: 0.4 });
    head.add('plain', tor(0.24, 0.04, 6, 16), s * 0.36, -0.02, 0.8, P.brass, {});
  }
  head.add('plain', cone(0.1, 0.26, 6), 0, -0.22, 0.86, '#e0a040', { rx: PI / 2 + 0.6 });
  head.add('snow', sph(0.55, 16, 10), -0.15, 0.78, -0.1, P.snow, { sy: 0.35 });
  const bg = body.build(), hg = head.build();
  const owl = new THREE.Group();
  owl.add(bg);
  const headPivot = new THREE.Group(); headPivot.position.set(0, 2.55, 0); headPivot.add(hg); owl.add(headPivot);
  const eyes = [];
  for (const s of [-1, 1]) {
    const em = new THREE.Mesh(new THREE.SphereGeometry(0.19, 18, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.72, 0.2).multiplyScalar(3) }));
    em.position.set(s * 0.36, -0.02, 0.8); em.scale.z = 0.4; hg.add(em);
    const pu = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), new THREE.MeshBasicMaterial({ color: 0x0b0a14 }));
    pu.position.set(s * 0.36, -0.02, 0.87); pu.scale.z = 0.4; hg.add(pu);
    eyes.push(em, pu);
  }
  OWL.head = headPivot; OWL.eyes = eyes; OWL.group = owl;
  return owl;
}
function buildBanners() {
  const grp = new THREE.Group();
  const mats = {};
  for (const b of BANNERS) {
    if (!mats[b.tex]) {
      const m = new THREE.MeshStandardMaterial({ map: TEX_SIGNS[b.tex], roughness: 0.85, side: THREE.DoubleSide });
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, U);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uWind;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            float k = clamp((0.65 - position.y) / 1.3, 0.0, 1.0);
            transformed.z += (sin(uTime*1.3 + position.y*2.5 + position.x*3.0)*0.07 + 0.05*uWind) * k;
            transformed.x += sin(uTime*0.9 + position.y*1.7)*0.03*k;`);
      };
      mats[b.tex] = m;
    }
    const g = new THREE.PlaneGeometry(0.6, 1.3, 4, 12);
    const me = new THREE.Mesh(g, mats[b.tex]);
    me.position.copy(b.p).add(new V3(Math.sin(b.ry) * 0.06, -0.65, Math.cos(b.ry) * 0.06));
    me.rotation.y = b.ry; me.castShadow = true;
    grp.add(me);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.75, 6), MAT('metal'));
    rod.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(rod.geometry.attributes.position.count * 3).fill(0.75), 3));
    rod.geometry.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(rod.geometry.attributes.position.count * 3), 3));
    rod.position.copy(b.p).add(new V3(Math.sin(b.ry) * 0.08, 0.02, Math.cos(b.ry) * 0.08)); rod.rotation.set(0, b.ry, PI / 2);
    grp.add(rod);
  }
  // pennant flags on tower finials
  const fm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
  fm.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uWind; attribute float aPh;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float k = clamp(position.x / 0.75, 0.0, 1.0);
        transformed.z += sin(uTime*3.2 + aPh - position.x*6.0)*0.09*k*(0.6+uWind);
        transformed.y += sin(uTime*2.1 + aPh - position.x*4.0)*0.03*k;`);
  };
  for (const f of FLAGS) {
    const shp = new THREE.Shape(); shp.moveTo(0, 0.14); shp.lineTo(f.len, 0.02); shp.lineTo(0, -0.12); shp.closePath();
    const g = new THREE.ShapeGeometry(shp, 1);
    const pos = g.attributes.position;
    const g2 = new THREE.PlaneGeometry(f.len, 0.26, 10, 1); g2.translate(f.len / 2, 0, 0);
    const p2 = g2.attributes.position;
    for (let i = 0; i < p2.count; i++) { const x = p2.getX(i); const t = x / f.len; p2.setY(i, p2.getY(i) * (1 - t * 0.85)); }
    const c = C(f.c); const cols = new Float32Array(p2.count * 3); for (let i = 0; i < p2.count; i++) { cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b; }
    g2.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    g2.setAttribute('aPh', new THREE.BufferAttribute(new Float32Array(p2.count).fill(R(0, 6)), 1));
    const me = new THREE.Mesh(g2, fm); me.position.copy(f.p); me.rotation.y = R(-0.6, 0.6) - PI * 0.75; me.castShadow = true;
    grp.add(me);
    void pos;
  }
  return grp;
}
function buildBirds() {
  const birds = [];
  const mat = new THREE.MeshStandardMaterial({ color: 0x1a1824, roughness: 0.9, side: THREE.DoubleSide });
  for (let i = 0; i < 7; i++) {
    const g = new THREE.Group();
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), mat); b.scale.set(0.8, 0.7, 1.6); g.add(b);
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.08, 0.38, 0, -0.02, 0, 0, -0.1], 3)); wg.computeVertexNormals();
    const l = new THREE.Mesh(wg, mat), r = new THREE.Mesh(wg, mat); r.scale.x = -1; g.add(l, r);
    birds.push({ g, l, r, rad: R(3.5, 7.5), h: R(12, 17), sp: R(0.18, 0.3) * (rnd() < 0.5 ? 1 : -1), ph: R(0, 6.28), fl: R(7, 10) });
  }
  return birds;
}

// ============================================================================ particles
function pointsMat(frag, { additive = false, uniforms = {}, vert }) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uPix: { value: 1 }, uCol: { value: new THREE.Color(1, 1, 1) }, uAmt: { value: 1 }, uWindAcc: { value: 0 }, ...uniforms },
    vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false,
  });
}
function buildSnow() {
  const n = 3200, pos = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos[i * 3] = R(-17, 17); pos[i * 3 + 1] = R(0, 30); pos[i * 3 + 2] = R(-17, 17); seed[i] = rnd(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const m = pointsMat(`
    varying float vA; uniform vec3 uCol;
    void main(){ vec2 c = gl_PointCoord-0.5; float d = length(c); float a = smoothstep(0.5, 0.1, d); gl_FragColor = vec4(uCol, a*vA); }`, {
    vert: `
      attribute float aSeed; uniform float uTime, uPix, uAmt, uWindAcc; varying float vA;
      void main(){
        vec3 p = position;
        float sp = 0.6 + aSeed*0.9;
        p.y = mod(p.y - uTime*sp*(0.7+uAmt*0.4), 30.0) - 9.0;
        p.x += sin(uTime*0.6 + aSeed*40.0)*0.35 + uWindAcc*(0.6+aSeed*0.6);
        p.z += cos(uTime*0.5 + aSeed*30.0)*0.35 + uWindAcc*0.3*(0.6+aSeed*0.6);
        p.x = mod(p.x + 17.0, 34.0) - 17.0; p.z = mod(p.z + 17.0, 34.0) - 17.0;
        vec4 mv = modelViewMatrix*vec4(p,1.0);
        gl_Position = projectionMatrix*mv;
        gl_PointSize = uPix*(28.0 + aSeed*36.0)/(-mv.z);
        vA = step(aSeed, clamp(uAmt*0.55, 0.0, 1.0)) * (0.55 + 0.45*aSeed);
      }` });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; return pts;
}
function buildSmoke() {
  const per = 16, list = SMOKE_EMITTERS;
  const n = list.length * per;
  const pos = new Float32Array(n * 3), ph = new Float32Array(n);
  list.forEach((e, i) => { for (let k = 0; k < per; k++) { const j = i * per + k; pos[j * 3] = e.x; pos[j * 3 + 1] = e.y; pos[j * 3 + 2] = e.z; ph[j] = k / per + R(0, 0.05); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
  const m = pointsMat(`
    varying float vA; varying float vAge; uniform vec3 uCol;
    void main(){ vec2 c = gl_PointCoord-0.5; float d = length(c); float a = smoothstep(0.5, 0.0, d); a *= a;
      gl_FragColor = vec4(mix(uCol*1.1, uCol*0.8, vAge), a*vA); }`, {
    vert: `
      attribute float aPh; uniform float uTime, uPix, uWind; varying float vA; varying float vAge;
      void main(){
        float age = fract(uTime*0.09 + aPh);
        vec3 p = position;
        p.y += age*3.6;
        p.x += age*age*(1.2 + uWind*2.0) + sin(age*6.0 + aPh*20.0)*0.18;
        p.z += age*0.4 + cos(age*5.0 + aPh*13.0)*0.18;
        vec4 mv = modelViewMatrix*vec4(p,1.0);
        gl_Position = projectionMatrix*mv;
        gl_PointSize = uPix*(80.0 + age*520.0)/(-mv.z);
        vA = smoothstep(0.0, 0.12, age)*(1.0-age)*0.42; vAge = age;
      }` });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; return pts;
}
function buildSparks() {
  const per = 40;
  const src = [...SPARK_EMITTERS, ...BRAZIERS];
  const n = src.length * per;
  const pos = new Float32Array(n * 3), ph = new Float32Array(n);
  src.forEach((e, i) => { for (let k = 0; k < per; k++) { const j = i * per + k; pos[j * 3] = e.x; pos[j * 3 + 1] = e.y; pos[j * 3 + 2] = e.z; ph[j] = rnd(); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
  const m = pointsMat(`
    varying float vA;
    void main(){ vec2 c = gl_PointCoord-0.5; float a = smoothstep(0.5, 0.0, length(c)); gl_FragColor = vec4(vec3(3.0,1.4,0.4)*a*vA, a*vA); }`, {
    additive: true,
    vert: `
      attribute float aPh; uniform float uTime, uPix; varying float vA;
      void main(){
        float age = fract(uTime*0.45 + aPh*7.31);
        vec3 p = position;
        float r = fract(aPh*91.7);
        p.y += age*(1.4 + r*1.4);
        p.x += sin(aPh*50.0 + age*8.0)*0.25*age;
        p.z += cos(aPh*37.0 + age*7.0)*0.25*age;
        vec4 mv = modelViewMatrix*vec4(p,1.0);
        gl_Position = projectionMatrix*mv;
        gl_PointSize = uPix*(14.0)/(-mv.z);
        vA = (1.0-age)*step(0.35, fract(aPh*13.0 + floor(uTime*0.45 + aPh*7.31)*0.37));
      }` });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; return pts;
}
function buildSkyLanterns() {
  const n = 16; const pos = new Float32Array(n * 3), ph = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos[i * 3] = SKY_LANTERN_ORIGIN.x; pos[i * 3 + 1] = SKY_LANTERN_ORIGIN.y; pos[i * 3 + 2] = SKY_LANTERN_ORIGIN.z; ph[i] = i / n + R(0, 0.03); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
  const m = pointsMat(`
    varying float vA; uniform float uEmis;
    void main(){ vec2 c = gl_PointCoord-0.5; float d = length(c);
      float core = smoothstep(0.16, 0.06, max(abs(c.x)*1.25, abs(c.y)));
      float halo = smoothstep(0.5, 0.0, d)*0.35;
      vec3 col = vec3(2.6,1.3,0.45)*core + vec3(1.2,0.55,0.2)*halo;
      gl_FragColor = vec4(col*vA*uEmis, (core+halo)*vA); }`, {
    additive: true,
    vert: `
      attribute float aPh; uniform float uTime, uPix, uWindAcc; varying float vA;
      void main(){
        float age = fract(uTime*0.012 + aPh);
        vec3 p = position;
        float a = aPh*40.0;
        p.y += age*26.0;
        p.x += sin(age*5.0 + a)*(0.6 + age*3.0) + age*age*6.0;
        p.z += cos(age*4.0 + a)*(0.6 + age*3.0) + age*age*2.0;
        vec4 mv = modelViewMatrix*vec4(p,1.0);
        gl_Position = projectionMatrix*mv;
        gl_PointSize = uPix*(70.0)/(-mv.z);
        vA = smoothstep(0.0, 0.05, age)*(1.0 - smoothstep(0.7, 1.0, age))*(0.8+0.2*sin(uTime*6.0 + a));
      }` });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; return pts;
}
function buildClouds() {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { ...U, uCol: { value: new THREE.Color() }, uCol2: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() }, uSunDir: { value: new V3(0, 1, 0) } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `
      uniform vec3 uCol, uCol2, uSunCol, uSunDir; uniform float uTime; varying vec3 vW;
      float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float n2(vec2 x){ vec2 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }
      float fbm(vec2 p){ float s=0.0, a=0.5; mat2 r = mat2(0.8,-0.6,0.6,0.8); for(int i=0;i<6;i++){ s+=a*n2(p); p=r*p*2.02; a*=0.5; } return s; }
      void main(){
        vec2 p = vW.xz*0.045;
        float t = uTime*0.012;
        float a = fbm(p + vec2(t, t*0.6));
        float b = fbm(p*1.9 - vec2(t*1.3, -t) + a*1.4);
        float d = b*0.6 + a*0.55;
        float cov = smoothstep(0.42, 0.78, d);
        float r = length(vW.xz);
        cov *= smoothstep(260.0, 90.0, r);
        // lit tops: compare with a sample towards the sun
        float d2 = fbm((p + uSunDir.xz*0.08)*1.9 - vec2(t*1.3, -t) + a*1.4)*0.6 + a*0.55;
        float lit = clamp(0.55 + (d - d2)*5.0, 0.0, 1.2);
        vec3 col = mix(uCol2, uCol, smoothstep(0.45, 0.85, d)) * (0.75 + 0.45*lit);
        col += uSunCol*0.12*lit;
        gl_FragColor = vec4(col, cov*0.92);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const grp = new THREE.Group();
  for (const [y, sc] of [[-13, 1.0], [-10.5, 0.8]]) {
    const me = new THREE.Mesh(new THREE.PlaneGeometry(560, 560), m.clone());
    me.material.uniforms = { ...m.uniforms, uTime: U.uTime };
    me.rotation.x = -PI / 2; me.position.y = y; me.scale.setScalar(sc); me.frustumCulled = false; me.renderOrder = -1;
    grp.add(me);
  }
  grp.material = m;
  return grp;
}
function buildSky() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { ...U, uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() }, uSunDir: { value: new V3(0, 1, 0) }, uStars: { value: 1 }, uAurora: { value: 0 }, uSunSize: { value: 0.0015 } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: `
      uniform vec3 uTop, uMid, uHor, uSunCol, uSunDir; uniform float uStars, uAurora, uTime, uSunSize; varying vec3 vDir;
      float hh(vec3 p){ p = fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float n2(vec2 x){ vec2 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f); float a=hh(vec3(i,1.0)), b=hh(vec3(i+vec2(1,0),1.0)), c=hh(vec3(i+vec2(0,1),1.0)), d=hh(vec3(i+vec2(1,1),1.0)); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
      float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<5;i++){ s+=a*n2(p); p*=2.03; a*=0.5; } return s; }
      void main(){
        vec3 d = normalize(vDir); float h = d.y;
        vec3 c = mix(uHor, uMid, smoothstep(-0.02, 0.28, h));
        c = mix(c, uTop, smoothstep(0.25, 0.9, h));
        c = mix(c, uHor*0.55, smoothstep(0.0, -0.5, h));
        // painterly cloud bands
        vec2 q = vec2(atan(d.z, d.x)*2.2, h*6.0);
        float cl = fbm(q*vec2(1.0, 2.2) + vec2(uTime*0.004, 0.0));
        float band = smoothstep(0.52, 0.78, cl) * smoothstep(0.55, 0.05, abs(h - 0.12));
        c = mix(c, mix(uHor, uMid, 0.5)*1.25 + uSunCol*0.06, band*0.55);
        // sun / moon
        vec3 sd = normalize(uSunDir);
        float sdot = dot(d, sd);
        float disc = smoothstep(1.0 - uSunSize, 1.0 - uSunSize*0.55, sdot);
        float halo = pow(max(sdot, 0.0), 90.0)*0.7 + pow(max(sdot, 0.0), 10.0)*0.18;
        vec3 sc = uSunCol;
        // moon craters
        float cr = fbm(d.xy*120.0); disc *= 0.85 + 0.15*cr;
        c += sc*(disc*3.0 + halo);
        // stars
        vec3 sp = d*260.0; vec3 ip = floor(sp); float hs = hh(ip);
        float st = step(0.9972, hs)*smoothstep(0.35, 0.0, length(fract(sp)-0.5))*smoothstep(0.02, 0.3, h);
        st *= 0.6 + 0.4*sin(uTime*(1.0+hs*3.0) + hs*90.0);
        c += st*uStars*vec3(0.95, 0.97, 1.1)*2.0;
        // aurora curtains
        if (uAurora > 0.001) {
          float a = 0.0; vec3 acol = vec3(0.0);
          for (int i = 0; i < 4; i++) {
            float fi = float(i);
            vec2 p = d.xz/(max(h, 0.04) + 0.35)*(0.9 + fi*0.22);
            float wav = sin(p.x*1.6 + uTime*0.06*(fi+1.0) + sin(p.y*1.3 + uTime*0.05)*1.8) * 0.35;
            float yy = p.y + wav - 0.6 + fi*0.35;
            float curtain = exp(-yy*yy*7.0);
            float rays = 0.55 + 0.45*sin(p.x*14.0 + uTime*0.25 + fi*3.0);
            float v = curtain*rays*smoothstep(0.04, 0.35, h)*(1.0 - smoothstep(0.75, 1.0, h));
            acol += mix(vec3(0.15, 1.0, 0.55), vec3(0.65, 0.3, 1.0), smoothstep(0.1, 0.6, h + fi*0.05))*v;
          }
          c += acol*uAurora*1.25;
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const me = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 24), m);
  me.frustumCulled = false; me.renderOrder = -10;
  return me;
}


// ============================================================================ landscape
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const h = (a, b) => { const q = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return q - Math.floor(q); };
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return (h(xi, zi) * (1 - u) + h(xi + 1, zi) * u) * (1 - v) + (h(xi, zi + 1) * (1 - u) + h(xi + 1, zi + 1) * u) * v;
}
function fbmJ(x, z, o = 5) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * vnoise(x * f, z * f); f *= 2.03; a *= 0.5; } return s; }
function ridgedJ(x, z, o = 6) { let s = 0, a = 0.55, f = 1, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(vnoise(x * f + i * 7.3, z * f - i * 3.1) * 2 - 1); n *= n; s += a * n * w; w = Math.min(1, n * 1.6); f *= 2.07; a *= 0.48; } return s; }
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function landH(x, z) {
  const d = Math.hypot(x, z);
  let flat = sstep(12.5, 24, Math.max(Math.abs(x), Math.abs(z)));
  if (x < -6) flat *= sstep(2.6, 7, Math.abs(z - 7.5)) * 0.85 + 0.15 * sstep(30, 60, -x);
  if (z < -6) flat *= sstep(2.6, 7, Math.abs(x - 7.5)) * 0.85 + 0.15 * sstep(30, 60, -z);
  const behind = Math.max(0, -(x + z) / (d * 1.4142 + 1e-6));
  const hills = (fbmJ(x * 0.05, z * 0.05) - 0.3) * 7 * sstep(13, 45, d);
  const mtn = Math.pow(ridgedJ(x * 0.0095 + 3.1, z * 0.0095 - 7.7), 1.6) * (55 + 45 * behind) * sstep(60, 150, d);
  const far = Math.pow(ridgedJ(x * 0.005 - 11, z * 0.005 + 4), 1.4) * 120 * sstep(200, 330, d);
  return Math.max(0, flat * (hills + mtn + far)) - 0.03;
}
function buildLand() {
  const NA = 320, NR = 120, RMAX = 520;
  const pos = [], idx = [];
  for (let i = 0; i <= NR; i++) {
    const r = RMAX * Math.pow(i / NR, 1.7);
    for (let a = 0; a <= NA; a++) {
      const th = (a / NA) * PI * 2;
      const x = Math.cos(th) * r, z = Math.sin(th) * r;
      pos.push(x, landH(x, z), z);
    }
  }
  for (let i = 0; i < NR; i++) for (let a = 0; a < NA; a++) {
    const k = i * (NA + 1) + a, k2 = k + NA + 1;
    idx.push(k, k + 1, k2, k + 1, k2 + 1, k2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const n = g.attributes.position.count, nr = g.attributes.normal.array, pa = g.attributes.position.array;
  const col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const snowA = C('#f1f4fb'), snowB = C('#d6def0'), rockA = C('#5b5874'), rockB = C('#7c7088'), pineC = C('#3d5a56');
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const x = pa[i * 3], y = pa[i * 3 + 1], z = pa[i * 3 + 2];
    const ny = nr[i * 3 + 1];
    const rockK = sstep(0.86, 0.6, ny + (vnoise(x * 0.3, z * 0.3) - 0.5) * 0.18);
    c.copy(snowA).lerp(snowB, sstep(0, 1, vnoise(x * 0.08, z * 0.08)) * 0.7);
    c.lerp(c.clone().copy(rockA).lerp(rockB, vnoise(x * 0.15 + y * 0.2, z * 0.15)), rockK * 0.92);
    // dark forested band on the lower slopes
    const d = Math.hypot(x, z);
    const forest = sstep(0.5, 0.62, fbmJ(x * 0.03 + 5, z * 0.03)) * sstep(30, 60, d) * (1 - sstep(10, 26, y)) * sstep(0.8, 0.95, ny);
    c.lerp(pineC, forest * 0.75);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    uv[i * 2] = x * 0.12; uv[i * 2 + 1] = z * 0.12;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const me = new THREE.Mesh(g, MAT('land'));
  me.receiveShadow = true; me.frustumCulled = false;
  return me;
}
function buildForest() {
  const K0 = K, T0 = T; T = new THREE.Matrix4();
  const protos = [];
  // slim spruce
  K = new Kit();
  K.add('wood', cyl(0.07, 0.1, 0.5, 6), 0, 0.25, 0, '#4a3024');
  for (let i = 0; i < 6; i++) { const r = 0.62 - i * 0.09, h = 0.62, y = 0.35 + i * 0.4; K.add('foliage', cone(r, h, 8), 0, y + h / 2, 0, '#2c4d44', { ry: i, grad: 0.5, jit: 0.03 }); K.add('snow', cone(r * 0.8, h * 0.4, 8), 0, y + h * 0.64, 0, P.snow, { ry: i, jit: 0 }); }
  K.add('snow', cone(0.1, 0.25, 6), 0, 2.95, 0, P.snow);
  protos.push(K.build({ shadows: false }));
  // round fir
  K = new Kit();
  K.add('wood', cyl(0.08, 0.12, 0.4, 6), 0, 0.2, 0, '#4a3024');
  for (let i = 0; i < 4; i++) { const r = 0.85 - i * 0.17, h = 0.7, y = 0.3 + i * 0.38; K.add('foliage', cone(r, h, 9), 0, y + h / 2, 0, '#35584a', { ry: i, grad: 0.5, jit: 0.03 }); K.add('snow', cone(r * 0.82, h * 0.42, 9), 0, y + h * 0.63, 0, P.snow, { ry: i, jit: 0 }); }
  protos.push(K.build({ shadows: false }));
  K = K0; T = T0;
  const lists = [[], []];
  const pr = mulberry32(99);
  // clustered groves rather than a carpet
  const groves = [];
  for (let g = 0; g < 46; g++) {
    const a = pr() * PI * 2, r = 22 + Math.pow(pr(), 0.8) * 110;
    const ang = a - PI / 4, da = Math.abs(Math.atan2(Math.sin(ang), Math.cos(ang)));
    if (da < 0.7 && r < 70) continue; // leave the classic view open
    groves.push([Math.cos(a) * r, Math.sin(a) * r, 4 + pr() * 9, 6 + Math.floor(pr() * 22)]);
  }
  groves.push([-17, -16, 6, 22], [14, -19, 5, 14], [-19, 15, 5, 16], [-16, 1, 4, 10], [2, -17, 4, 10]);
  for (const [gx, gz, gr, gn] of groves) for (let k = 0; k < gn; k++) {
    const rr = Math.sqrt(pr()) * gr, aa = pr() * PI * 2;
    const x = gx + Math.cos(aa) * rr, z = gz + Math.sin(aa) * rr;
    if (Math.max(Math.abs(x), Math.abs(z)) < 12.5) continue;
    if (x < -6 && Math.abs(z - 7.5) < 4) continue;
    if (z < -6 && Math.abs(x - 7.5) < 4) continue;
    const y = landH(x, z);
    if (y > 24) continue;
    const sl = Math.abs(landH(x + 1, z) - y) + Math.abs(landH(x, z + 1) - y);
    if (sl > 1.2) continue;
    const edge = 1 - rr / gr;
    const s = (0.7 + pr() * 0.9 + edge * 0.8) * (1 + Math.hypot(x, z) / 160);
    lists[pr() < 0.6 ? 0 : 1].push({ m: new THREE.Matrix4().compose(new V3(x, y - 0.1, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, pr() * 6.28, 0)), new V3(s, s * (0.85 + pr() * 0.4), s)), t: 0.8 + pr() * 0.35 });
  }
  const grp = new THREE.Group();
  const tc = new THREE.Color();
  protos.forEach((proto, pi) => {
    const L = lists[pi];
    for (const m of proto.children) {
      const im = new THREE.InstancedMesh(m.geometry, m.material, L.length);
      L.forEach((e, i) => { im.setMatrixAt(i, e.m); im.setColorAt(i, tc.setRGB(e.t, e.t * (0.97 + pr() * 0.06), e.t)); });
      im.receiveShadow = true; im.castShadow = false; im.frustumCulled = false;
      grp.add(im);
    }
  });
  return grp;
}
function buildHamlets() {
  const pts = [], ph = [];
  const pr = mulberry32(7);
  const centers = [[-60, -25], [-30, -70], [-95, -80], [-140, -30], [-20, -140], [45, -90], [-110, 40], [-170, -150]];
  for (const [cx, cz] of centers) {
    const nn = 6 + Math.floor(pr() * 12);
    for (let i = 0; i < nn; i++) {
      const x = cx + (pr() - 0.5) * 9, z = cz + (pr() - 0.5) * 9;
      pts.push(x, landH(x, z) + 0.6 + pr() * 1.2, z); ph.push(pr());
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setAttribute('aPh', new THREE.Float32BufferAttribute(ph, 1));
  const m = pointsMat(`
    varying float vA; uniform float uEmis;
    void main(){ vec2 c = gl_PointCoord-0.5; float d = length(c); float a = smoothstep(0.5, 0.0, d); a = a*a;
      gl_FragColor = vec4(vec3(2.4,1.25,0.5)*a*vA*uEmis, a*vA); }`, {
    additive: true,
    vert: `
      attribute float aPh; uniform float uTime, uPix; varying float vA;
      void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv;
        gl_PointSize = uPix*(110.0)/(-mv.z) + 2.0; vA = 0.75 + 0.25*sin(uTime*(0.5+aPh) + aPh*30.0); }` });
  m.uniforms.uEmis = U.uEmis;
  const p = new THREE.Points(g, m); p.frustumCulled = false; return p;
}

// ============================================================================ themes
const THEMES = [
  { name: 'Moonlit Night', top: '#05081a', mid: '#14204a', hor: '#4b4b86', sun: '#dfe6ff', sunDir: [-0.45, 0.42, -0.78], sunSize: 0.0016,
    key: '#a9b8ff', keyI: 1.5, hemiS: '#5468b0', hemiG: '#2a1a35', hemiI: 0.95, fog: '#34396e', fogD: 0.0042, exp: 1.05, glow: 1.0, emis: 1.0,
    rim: '#5f74d8', aurora: 0.12, stars: 1.0, snow: 0.55, wind: 0.5, cloud: '#6a74b0', cloud2: '#232a55', smoke: '#9aa0c8', bloom: 0.62 },
  { name: 'Golden Dusk', top: '#1d2c66', mid: '#9a5a8c', hor: '#ffb06a', sun: '#ffd09a', sunDir: [-0.65, 0.16, -0.75], sunSize: 0.0025,
    key: '#ffc690', keyI: 2.6, hemiS: '#a7a6d8', hemiG: '#6a3a44', hemiI: 1.05, fog: '#d99a86', fogD: 0.004, exp: 1.0, glow: 0.62, emis: 0.75,
    rim: '#ffb080', aurora: 0.0, stars: 0.12, snow: 0.2, wind: 0.3, cloud: '#ffc2a0', cloud2: '#8a5a8a', smoke: '#d8b8c0', bloom: 0.5 },
  { name: 'Aurora', top: '#01040c', mid: '#07192a', hor: '#173a4a', sun: '#d0fff0', sunDir: [0.35, 0.5, -0.8], sunSize: 0.0012,
    key: '#a8c8f0', keyI: 1.0, hemiS: '#34507a', hemiG: '#1a1030', hemiI: 0.9, fog: '#142a44', fogD: 0.0038, exp: 1.12, glow: 1.2, emis: 1.25,
    rim: '#46c8b0', aurora: 1.0, stars: 1.25, snow: 0.35, wind: 0.35, cloud: '#3a7a8a', cloud2: '#10203a', smoke: '#8ab8b8', bloom: 0.8 },
  { name: 'Blizzard Dawn', top: '#7088ad', mid: '#aebdd2', hor: '#ead8d0', sun: '#fff1e2', sunDir: [0.75, 0.3, -0.55], sunSize: 0.004,
    key: '#ffe6d0', keyI: 1.7, hemiS: '#c8d6ee', hemiG: '#6c6a80', hemiI: 1.35, fog: '#c6d0de', fogD: 0.011, exp: 0.95, glow: 0.38, emis: 0.55,
    rim: '#e8f0ff', aurora: 0.0, stars: 0.0, snow: 1.7, wind: 1.6, cloud: '#f2f4fa', cloud2: '#a0a8c0', smoke: '#e0e4ee', bloom: 0.32 },
];
function themeState(t) {
  return {
    top: C(t.top), mid: C(t.mid), hor: C(t.hor), sun: C(t.sun), sunDir: new V3(...t.sunDir).normalize(), sunSize: t.sunSize,
    key: C(t.key), keyI: t.keyI, hemiS: C(t.hemiS), hemiG: C(t.hemiG), hemiI: t.hemiI, fog: C(t.fog), fogD: t.fogD, exp: t.exp, glow: t.glow, emis: t.emis,
    rim: C(t.rim), aurora: t.aurora, stars: t.stars, snow: t.snow, wind: t.wind, cloud: C(t.cloud), cloud2: C(t.cloud2), smoke: C(t.smoke), bloom: t.bloom,
  };
}
function lerpState(a, b, k) {
  for (const key of Object.keys(a)) {
    const v = a[key];
    if (v instanceof THREE.Color) v.lerp(b[key], k);
    else if (v instanceof V3) v.lerp(b[key], k).normalize();
    else a[key] = v + (b[key] - v) * k;
  }
}
let TEX_SIGNS = null;

// ============================================================================ setup
export function setup(ctx) {
  const { renderer, scene, camera, controls } = ctx;
  rnd = mulberry32(1187);
  LIGHTS.length = 0; SMOKE_EMITTERS.length = 0; SPARK_EMITTERS.length = 0; BRAZIERS.length = 0; SWINGERS.length = 0; SIGN_MESHES.length = 0; FLAGS.length = 0; BANNERS.length = 0;
  T = new THREE.Matrix4(); TS.length = 0;
  for (const k of Object.keys(MATS)) delete MATS[k];

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  camera.fov = 32; camera.near = 0.5; camera.far = 2000; camera.updateProjectionMatrix();
  camera.position.set(22.5, 9.5, 22.5);
  controls.target.set(-2.6, 5.0, -2.6);
  controls.update();

  TEX = { plaster: texPlaster(), stone: texStone(), wood: texWood(), shingle: texShingle(), snow: texSnow(), cobble: texCobble(), foliage: texFoliage() };
  TEX_SIGNS = makeSignTextures();

  ROOT = new THREE.Group();
  scene.add(ROOT);
  scene.background = null;

  const sky = buildSky(); scene.add(sky);
  const fog = new THREE.FogExp2(0x1e2550, 0.006); scene.fog = fog;

  // lights
  const hemi = new THREE.HemisphereLight(0x5468b0, 0x2a1a35, 1.0); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xa9b8ff, 1.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  const sc = key.shadow.camera; sc.left = -17; sc.right = 17; sc.top = 17; sc.bottom = -17; sc.near = 1; sc.far = 90;
  key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03; key.shadow.radius = 3;
  scene.add(key); scene.add(key.target); key.target.position.set(0, 2, 0);
  const fill = new THREE.DirectionalLight(0xffb07a, 0.25); fill.position.set(20, 8, 25); scene.add(fill);

  // landscape
  ROOT.add(buildForest());
  ROOT.add(buildLand());
  const hamlets = buildHamlets(); ROOT.add(hamlets);
  // build the world
  buildWorld(ctx);
  const windHub = WINDMILL.hub = buildWindmill();
  const world = K.build();
  ROOT.add(world);
  ROOT.add(buildBanners());
  const owl = buildOwl(); owl.position.copy(OWL.base); owl.rotation.y = PI / 4; ROOT.add(owl);
  const tram = buildTram(); ROOT.add(tram);
  const gondola = buildGondola(); ROOT.add(gondola);
  const birds = buildBirds(); birds.forEach((b) => ROOT.add(b.g));
  const snow = buildSnow(); ROOT.add(snow);
  const smoke = buildSmoke(); ROOT.add(smoke);
  const sparks = buildSparks(); ROOT.add(sparks);
  const skyL = buildSkyLanterns(); ROOT.add(skyL);
  // real lights for the hottest sources
  const orbLight = new THREE.PointLight(0x7affea, 6, 9, 1.6); orbLight.position.copy(OWL.base).add(new V3(0.8, 1.1, 0.8)); ROOT.add(orbLight);
  const forgeLight = new THREE.PointLight(0xff6a20, 5, 7, 1.6); forgeLight.position.copy(SPARK_EMITTERS[0] ?? new V3()).add(new V3(0, 0.5, 0.5)); ROOT.add(forgeLight);
  const brazLight = new THREE.PointLight(0xff8a3a, 4, 6, 1.6); brazLight.position.copy(BRAZIERS[0] ?? new V3()).add(new V3(0, 0.6, 0)); ROOT.add(brazLight);
  const tramLight = new THREE.PointLight(0xffd08a, 3, 5, 1.5); tram.add(tramLight); tramLight.position.set(0, 1.0, 1.6);
  // brazier flames
  const flames = [];
  const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.3, 0.35) });
  const flameMat2 = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.5, 2.4, 0.9) });
  for (const b of BRAZIERS) for (let i = 0; i < 5; i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.09 + (i % 2) * 0.04, 0.45, 6), i % 2 ? flameMat : flameMat2); f.position.copy(b).add(new V3(R(-0.1, 0.1), 0.15, R(-0.1, 0.1))); f.userData = { y: f.position.y, ph: R(0, 6) }; ROOT.add(f); flames.push(f); }
  // clock hands
  const handMat = new THREE.MeshStandardMaterial({ color: 0x241a14, roughness: 0.5, metalness: 0.4 });
  const hourH = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 0.02).translate(0, 0.17, 0), handMat);
  const minH = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.6, 0.02).translate(0, 0.27, 0), handMat);
  for (const h of [hourH, minH]) { h.position.copy(CLOCK.center); h.rotation.order = 'YXZ'; h.rotation.y = CLOCK.yaw; ROOT.add(h); }
  minH.position.addScaledVector(new V3(1, 0, 0), 0.01);

  // bloom
  let bloom = null;
  try { bloom = ctx.enableBloom({ strength: 0.6, radius: 0.55, threshold: 0.82 }); } catch (_) { bloom = null; }

  // themes
  let themeIdx = 0;
  const hr = new Date().getHours();
  if (hr >= 7 && hr < 15) themeIdx = 3; else if (hr >= 15 && hr < 18) themeIdx = 1; else if (hr >= 22 || hr < 3) themeIdx = 2; else themeIdx = 0;
  const cur = themeState(THEMES[themeIdx]);
  let target = themeState(THEMES[themeIdx]);
  const setTheme = (i) => { themeIdx = (i + THEMES.length) % THEMES.length; target = themeState(THEMES[themeIdx]); ctx.toast?.(THEMES[themeIdx].name); };
  ctx.onKey((k) => {
    if (k >= '1' && k <= '4') setTheme(Number(k) - 1);
    else if (k === ' ' || k === 'Space') setTheme(themeIdx + 1);
  });
  ctx.onEvent?.((name, payload) => {
    if (name === 'view' && payload && payload.pos) { camera.position.set(...payload.pos); controls.target.set(...payload.target); controls.update(); return; }
    if (name !== 'theme' || !payload) return;
    if (typeof payload.index === 'number') setTheme(payload.index);
    else if (typeof payload.name === 'string') { const i = THEMES.findIndex((t) => t.name.toLowerCase().includes(payload.name.toLowerCase())); if (i >= 0) setTheme(i); }
  });

  // per-frame
  const pr = () => renderer.getPixelRatio() * (renderer.domElement.height / renderer.getPixelRatio()) / 1080;
  let windAcc = 0;
  const tramLen = TRAM_PATH.getLength();
  const up = new V3(0, 1, 0);
  const tmpV = new V3(), tmpV2 = new V3();
  const gCurve = catenary(GONDOLA.a, GONDOLA.b, 0.3);

  ctx.onTick(({ dt, elapsed }) => {
    const t = elapsed;
    U.uTime.value = t;
    lerpState(cur, target, 1 - Math.exp(-dt * 1.6));
    // apply theme
    const su = sky.material.uniforms;
    su.uTop.value.copy(cur.top); su.uMid.value.copy(cur.mid); su.uHor.value.copy(cur.hor); su.uSunCol.value.copy(cur.sun); su.uSunDir.value.copy(cur.sunDir);
    su.uStars.value = cur.stars; su.uAurora.value = cur.aurora; su.uSunSize.value = cur.sunSize;
    sky.position.copy(camera.position);
    key.color.copy(cur.key); key.intensity = cur.keyI;
    key.position.copy(cur.sunDir).multiplyScalar(45).add(key.target.position);
    hemi.color.copy(cur.hemiS); hemi.groundColor.copy(cur.hemiG); hemi.intensity = cur.hemiI;
    fog.color.copy(cur.fog); fog.density = cur.fogD;
    renderer.toneMappingExposure = cur.exp;
    U.uGlowMul.value = cur.glow; U.uEmis.value = cur.emis; U.uRim.value.copy(cur.rim); U.uWind.value = cur.wind;
    windAcc += dt * cur.wind * 1.2;
    for (const p of [snow, smoke, sparks, skyL]) { const u = p.material.uniforms; u.uPix.value = pr(); u.uWindAcc.value = windAcc; }
    snow.material.uniforms.uAmt.value = cur.snow;
    snow.material.uniforms.uCol.value.setRGB(1, 1, 1).lerp(cur.hemiS, 0.15);
    smoke.material.uniforms.uCol.value.copy(cur.smoke);
    hamlets.material.uniforms.uPix.value = pr();
    skyL.material.uniforms.uEmis = U.uEmis;
    if (bloom) bloom.strength = cur.bloom;
    for (const m of SIGN_MESHES) m.material.emissiveIntensity = m.material.userData.baseGlow * cur.emis;
    orbLight.intensity = 6 * cur.emis * (0.85 + 0.15 * Math.sin(t * 1.7));
    forgeLight.intensity = 5 * cur.emis * (0.8 + 0.2 * Math.sin(t * 13) * Math.sin(t * 7.3));
    brazLight.intensity = 4 * cur.emis * (0.8 + 0.2 * Math.sin(t * 11) * Math.sin(t * 5.1));
    tramLight.intensity = 3 * cur.emis;

    // tram: shuttle along the street with dwell at each end
    const cyc = 64, ph = (t % cyc) / cyc;
    let s;
    if (ph < 0.42) s = smootherstep(ph / 0.42); else if (ph < 0.5) s = 1; else if (ph < 0.92) s = 1 - smootherstep((ph - 0.5) / 0.42); else s = 0;
    const u = 0.03 + s * 0.94;
    const tp = TRAM_PATH.getPointAt(u), tg = TRAM_PATH.getTangentAt(u);
    tram.position.set(tp.x, 0.05, tp.z);
    tram.rotation.y = Math.atan2(tg.x, tg.z);
    tram.position.y += Math.sin(t * 9) * 0.006 * (s > 0 && s < 1 ? 1 : 0);
    void tramLen;

    // gondola
    const gp = (t % 48) / 48;
    const gs = gp < 0.45 ? smootherstep(gp / 0.45) : gp < 0.5 ? 1 : gp < 0.95 ? 1 - smootherstep((gp - 0.5) / 0.45) : 0;
    const gpos = gCurve.getPoint(0.06 + gs * 0.88);
    gondola.position.copy(gpos);
    gondola.rotation.y = Math.atan2(GONDOLA.b.x - GONDOLA.a.x, GONDOLA.b.z - GONDOLA.a.z) + PI / 2;
    gondola.rotation.z = Math.sin(t * 1.3) * 0.04;

    // windmill
    if (windHub) windHub.rotateZ(-dt * (0.35 + cur.wind * 0.25));

    // owl: slow look-around + blink
    const look = Math.sin(t * 0.21) * 0.55 + Math.sin(t * 0.07) * 0.25;
    OWL.head.rotation.y = look; OWL.head.rotation.z = Math.sin(t * 0.33) * 0.06;
    const bl = (t % 5.3) < 0.14 ? 0.1 : 1;
    for (const e of OWL.eyes) e.scale.y = bl;
    OWL.group.position.y = OWL.base.y + Math.sin(t * 0.8) * 0.02;

    // swinging signs
    for (const sw of SWINGERS) sw.o.rotation.x = Math.sin(t * 1.4 + sw.ph) * sw.amp * (0.6 + cur.wind * 0.6);

    // birds
    for (const b of birds) {
      const a = t * b.sp + b.ph;
      b.g.position.set(-6 + Math.cos(a) * b.rad, b.h + Math.sin(t * 0.5 + b.ph) * 0.6, -6 + Math.sin(a) * b.rad);
      b.g.rotation.y = -a + (b.sp > 0 ? 0 : PI);
      const f = Math.sin(t * b.fl + b.ph) * 0.7;
      b.l.rotation.z = f; b.r.rotation.z = -f;
    }

    // flames
    for (const f of flames) { const k2 = 0.7 + 0.35 * Math.sin(t * 9 + f.userData.ph) * Math.sin(t * 5.3 + f.userData.ph * 2); f.scale.set(1, k2, 1); f.position.y = f.userData.y + k2 * 0.2; f.rotation.y += dt * 2; }

    // clock: real time
    const now = new Date();
    const hrs = (now.getHours() % 12) + now.getMinutes() / 60, mins = now.getMinutes() + now.getSeconds() / 60;
    hourH.rotation.z = -(hrs / 12) * PI * 2; minH.rotation.z = -(mins / 60) * PI * 2;
    void tmpV; void tmpV2; void up;
  });
}
function smootherstep(x) { x = Math.min(1, Math.max(0, x)); return x * x * x * (x * (x * 6 - 15) + 10); }
