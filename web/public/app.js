import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { runLiveSceneStagingCheck, validateSceneSource, SCENE_LIMITS } from '/vendor/scene-checker.js';

window.THREE = THREE;

const CATEGORIES = [
  'All',
  'Featured Hosted',
  'Community',
  'Space & Shaders',
  'Nature & Water',
  'Cyber & Sci-Fi',
  'Particles & Simulation',
  'Three.js Classics',
];

const state = {
  catalog: null,
  hosted: [],
  community: [],
  official: [],
  category: 'All',
  query: '',
  activeSlug: null,
  activeIsCommunity: false,
  interactiveMode: true,
  parallaxStrength: 1.0,
};

// --- Theme Setup ---
function initTheme() {
  const saved = localStorage.getItem('wallrus-theme');
  if (saved !== 'light') {
    document.documentElement.classList.add('dark');
  }
  const toggle = () => {
    const isDark = document.documentElement.classList.toggle('dark');
    localStorage.setItem('wallrus-theme', isDark ? 'dark' : 'light');
  };
  document.getElementById('theme-toggle')?.addEventListener('click', toggle);
  document.getElementById('theme-toggle-mobile')?.addEventListener('click', toggle);
}

// --- Clipboard Helper ---
let copyToastTimer = null;
function copyText(text, label = 'Copied to clipboard') {
  navigator.clipboard?.writeText(text).catch(() => {});
  const el = document.getElementById('copy-toast');
  if (!el) return;
  el.textContent = `${label}: ${text.length > 52 ? text.slice(0, 52) + '…' : text}`;
  el.classList.add('visible');
  clearTimeout(copyToastTimer);
  copyToastTimer = setTimeout(() => el.classList.remove('visible'), 2100);
}

// --- Fallback SVG Data URI for Thumbnails ---
function makeFallbackSvg(title, category) {
  const safeTitle = String(title || '').replace(/[<>&"]/g, '').slice(0, 36);
  const safeCat = String(category || '').replace(/[<>&"]/g, '').slice(0, 28);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 250">
    <rect width="400" height="250" fill="#0b101b"/>
    <path d="M0 190 L 400 190" stroke="#272b34" stroke-width="1"/>
    <text x="20" y="170" fill="#e4e4e7" font-family="monospace" font-size="14" font-weight="600">${safeTitle}</text>
    <text x="20" y="214" fill="#71717a" font-family="monospace" font-size="11">${safeCat}</text>
  </svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

// --- Seeded Noise Toolkit (Identical to Wallrus Rust Host Runtime!) ---
function createNoiseToolkit(seed = 20261125) {
  const perm = new Uint8Array(512);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let s = seed >>> 0;
  for (let i = 255; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = p[i]; p[i] = p[j]; p[j] = tmp;
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];

  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (a, b, t) => a + t * (b - a);
  const grad2 = (hash, x, y) => {
    const h = hash & 7;
    const u = h < 4 ? x : y;
    const v = h < 4 ? y : x;
    return ((h & 1) ? -u : u) + ((h & 2) ? -2.0 * v : 2.0 * v);
  };
  const grad3 = (hash, x, y, z) => {
    const h = hash & 15;
    const u = h < 8 ? x : y;
    const v = h < 4 ? y : (h === 12 || h === 14 ? x : z);
    return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
  };

  function noise2D(x, y) {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255;
    x -= Math.floor(x); y -= Math.floor(y);
    const u = fade(x), v = fade(y);
    const A = perm[X] + Y, B = perm[X + 1] + Y;
    return lerp(
      lerp(grad2(perm[A], x, y), grad2(perm[B], x - 1, y), u),
      lerp(grad2(perm[A + 1], x, y - 1), grad2(perm[B + 1], x - 1, y - 1), u),
      v
    ) * 0.45;
  }

  function noise3D(x, y, z) {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
    x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
    const u = fade(x), v = fade(y), w = fade(z);
    const A = perm[X] + Y, AA = perm[A] + Z, AB = perm[A + 1] + Z;
    const B = perm[X + 1] + Y, BA = perm[B] + Z, BB = perm[B + 1] + Z;
    return lerp(
      lerp(lerp(grad3(perm[AA], x, y, z), grad3(perm[BA], x - 1, y, z), u),
           lerp(grad3(perm[AB], x, y - 1, z), grad3(perm[BB], x - 1, y - 1, z), u), v),
      lerp(lerp(grad3(perm[AA + 1], x, y, z - 1), grad3(perm[BA + 1], x - 1, y, z - 1), u),
           lerp(grad3(perm[AB + 1], x, y - 1, z - 1), grad3(perm[BB + 1], x - 1, y - 1, z - 1), u), v),
      w
    );
  }

  function fbm2D(x, y, octaves = 5, lacunarity = 2.02, gain = 0.5) {
    let sum = 0, amp = 0.5, freq = 1.0, norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * noise2D(x * freq, y * freq);
      norm += amp;
      freq *= lacunarity;
      amp *= gain;
    }
    return sum / (norm || 1);
  }

  function ridged2D(x, y, octaves = 5, lacunarity = 2.1, gain = 0.52) {
    let sum = 0, amp = 0.5, freq = 1.0, weight = 1.0;
    for (let i = 0; i < octaves; i++) {
      let n = 1.0 - Math.abs(noise2D(x * freq, y * freq) * 1.65);
      n = Math.max(0, n);
      n = n * n * weight;
      weight = Math.min(1.0, Math.max(0.0, n * 1.8));
      sum += n * amp;
      freq *= lacunarity;
      amp *= gain;
    }
    return sum;
  }

  return { noise2D, noise3D, fbm2D, ridged2D };
}

const noiseToolkit = createNoiseToolkit(20261125);

// =========================================================
// Full-Viewport WebGL2 Live Preview Engine (+ WASD & 3D Parallax!)
// =========================================================
let renderer = null;
let activeInstance = null;
let rafId = 0;
let lastTime = performance.now();
let viewerToastTimer = null;
const heldKeys = new Set();

const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _focal = new THREE.Vector3();
const _offset = new THREE.Vector3();
const _qYaw = new THREE.Quaternion();
const _qPitch = new THREE.Quaternion();
const _qOrbit = new THREE.Quaternion();

const pointer = {
  x: window.innerWidth * 0.5,
  y: window.innerHeight * 0.5,
  nx: 0,
  ny: 0,
  rawSmoothX: 0,
  rawSmoothY: 0,
  smoothX: 0,
  smoothY: 0,
  vx: 0,
  vy: 0,
  down: false,
};

function showViewerToast(msg, ms = 1900) {
  const el = document.getElementById('viewer-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('visible');
  clearTimeout(viewerToastTimer);
  viewerToastTimer = setTimeout(() => el.classList.remove('visible'), ms);
}

function restoreViewerBaseCamera(inst) {
  if (!inst || !inst.rigApplied) return;
  inst.camera.position.copy(inst.rigBasePos);
  inst.camera.quaternion.copy(inst.rigBaseQuat);
  inst.camera.updateMatrixWorld(true);
  inst.rigApplied = false;
}

function applyViewer3DParallax(inst) {
  if (!inst || pointer.down || state.parallaxStrength <= 0.001) return;
  const cam = inst.camera;
  const rx = pointer.rawSmoothX;
  const ry = pointer.rawSmoothY;
  const softX = rx * (1.12 - 0.12 * rx * rx);
  const softY = ry * (1.12 - 0.12 * ry * ry);
  const modeScale = state.interactiveMode ? 0.65 : 1.0;
  const alpha = softX * 0.072 * state.parallaxStrength * modeScale;
  const beta = softY * 0.045 * state.parallaxStrength * modeScale;
  if (Math.abs(alpha) < 1e-6 && Math.abs(beta) < 1e-6) return;

  inst.rigBasePos.copy(cam.position);
  inst.rigBaseQuat.copy(cam.quaternion);
  inst.rigApplied = true;

  cam.updateMatrixWorld();
  _fwd.set(0, 0, -1).applyQuaternion(cam.quaternion).normalize();
  _right.set(1, 0, 0).applyQuaternion(cam.quaternion).normalize();
  _up.set(0, 1, 0).applyQuaternion(cam.quaternion).normalize();
  const upAxis = Math.abs(_fwd.y) > 0.92 ? _up : _worldUp;

  const D = Math.min(45, Math.max(0.5, cam.position.distanceTo(inst.controls.target))) * 1.42;
  _focal.copy(cam.position).addScaledVector(_fwd, D);
  _offset.copy(cam.position).sub(_focal);

  _qYaw.setFromAxisAngle(upAxis, alpha);
  _qPitch.setFromAxisAngle(_right, -beta);
  _qOrbit.multiplyQuaternions(_qYaw, _qPitch);

  _offset.applyQuaternion(_qOrbit);
  cam.position.copy(_focal).add(_offset);
  if (inst.rigBasePos.y > 0.05 && inst.rigBasePos.y < D * 0.28) {
    const minY = inst.rigBasePos.y * 0.45;
    if (cam.position.y < minY) cam.position.y = minY;
  }
  cam.quaternion.premultiply(_qOrbit);
  cam.updateMatrixWorld(true);
}

function stepViewerWasd(inst, dt) {
  if (!state.interactiveMode || heldKeys.size === 0 || !inst) return;
  const fwdIn = (heldKeys.has('w') ? 1 : 0) - (heldKeys.has('s') ? 1 : 0);
  const strIn = (heldKeys.has('d') ? 1 : 0) - (heldKeys.has('a') ? 1 : 0);
  const upIn  = (heldKeys.has('e') ? 1 : 0) - (heldKeys.has('q') ? 1 : 0);
  if (!fwdIn && !strIn && !upIn) return;

  const cam = inst.camera;
  const ctrl = inst.controls;
  const dist = Math.max(1.5, cam.position.distanceTo(ctrl.target));
  const boost = heldKeys.has('shift') ? 2.5 : 1.0;
  const step = dist * 0.85 * boost * dt;

  _fwd.set(0, 0, -1).applyQuaternion(cam.quaternion).normalize();
  _right.set(1, 0, 0).applyQuaternion(cam.quaternion).normalize();

  const delta = new THREE.Vector3()
    .addScaledVector(_fwd, fwdIn * step)
    .addScaledVector(_right, strIn * step);
  delta.y += upIn * step;

  cam.position.add(delta);
  ctrl.target.add(delta);
  ctrl.update();
}

function ensureRenderer() {
  if (renderer) return renderer;
  const wrap = document.getElementById('viewer-canvas-wrap');
  renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
    stencil: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  wrap.appendChild(renderer.domElement);

  renderer.domElement.addEventListener('pointerdown', (e) => {
    pointer.down = true;
    if (activeInstance) {
      activeInstance.downPos = { x: e.clientX, y: e.clientY };
      activeInstance.dragDistance = 0;
    }
  });

  renderer.domElement.addEventListener('pointermove', (e) => {
    if (activeInstance && pointer.down && activeInstance.downPos) {
      activeInstance.dragDistance = Math.hypot(
        e.clientX - activeInstance.downPos.x,
        e.clientY - activeInstance.downPos.y
      );
    }
  });

  renderer.domElement.addEventListener('click', (e) => {
    if (!activeInstance || activeInstance.dragDistance > 6) return;
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, activeInstance.camera);
    for (const fn of activeInstance.clickHandlers) {
      try { fn({ raycaster, ndc, pointerEvent: e }); } catch (err) { console.error(err); }
    }
  });

  return renderer;
}

window.addEventListener('pointermove', (e) => {
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  const nx = (e.clientX / w) * 2 - 1;
  const ny = -((e.clientY / h) * 2 - 1);
  pointer.vx = nx - pointer.nx;
  pointer.vy = ny - pointer.ny;
  pointer.x = e.clientX;
  pointer.y = e.clientY;
  pointer.nx = Math.max(-1, Math.min(1, nx));
  pointer.ny = Math.max(-1, Math.min(1, ny));
});
window.addEventListener('pointerup', () => { pointer.down = false; });
window.addEventListener('blur', () => heldKeys.clear());

function disposeSceneHierarchy(scene) {
  scene.traverse((obj) => {
    if (obj.geometry && typeof obj.geometry.dispose === 'function') obj.geometry.dispose();
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        for (const v of Object.values(m)) {
          if (v && typeof v.dispose === 'function') v.dispose();
        }
        if (typeof m.dispose === 'function') m.dispose();
      }
    }
  });
}

function triggerSceneKey(key, rawEvent = null) {
  if (!activeInstance) return;
  if (key === 'r' || key === 'R') {
    restoreViewerBaseCamera(activeInstance);
    if (activeInstance.initialCamPos && activeInstance.initialTarget) {
      activeInstance.camera.position.copy(activeInstance.initialCamPos);
      activeInstance.controls.target.copy(activeInstance.initialTarget);
      activeInstance.controls.update();
      showViewerToast('Camera view reset');
    }
    return;
  }
  for (const fn of activeInstance.keyHandlers) {
    try { fn(key, rawEvent); } catch (err) { console.error(err); }
  }
}

// Build null-origin sandboxed srcdoc for untrusted community .js scenes (NEVER runs on wallrus.pages.dev origin!)
function buildCommunitySandboxSrcdoc(sceneUrl) {
  const origin = window.location.origin;
  const safeSceneUrl = JSON.stringify(sceneUrl);
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body,canvas{margin:0;padding:0;width:100vw;height:100vh;overflow:hidden;background:#060913;display:block;}</style>
<script type="importmap">{"imports":{"three":"${origin}/vendor/three.module.min.js","three/addons/":"${origin}/vendor/addons/","three/examples/jsm/":"${origin}/vendor/addons/"}}<\/script>
</head><body><script type="module">
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
window.THREE = THREE;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x060913);
const camera = new THREE.PerspectiveCamera(55, innerWidth / Math.max(1, innerHeight), 0.1, 1800);
camera.position.set(0, 4, 14);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
const tickFns = [];
let composer = null;
const pointer = { x: 0, y: 0, nx: 0, ny: 0, smoothX: 0, smoothY: 0, vx: 0, vy: 0, down: false };
addEventListener('pointermove', (e) => { pointer.nx = (e.clientX / innerWidth) * 2 - 1; pointer.ny = -((e.clientY / innerHeight) * 2 - 1); });
const ctx = {
  THREE, scene, camera, renderer, controls, pointer,
  noise: { noise2D: () => 0, noise3D: () => 0, fbm2D: () => 0, ridged2D: () => 0 },
  system: { cpu_load: 0.15, mem_percent: 30, hour: 12, minute: 0, second: 0, day_progress: 0.5, is_night: false },
  get width() { return innerWidth; }, get height() { return innerHeight; }, get aspect() { return innerWidth / Math.max(1, innerHeight); },
  interactive: true, dt: 0.016, elapsed: 0,
  enableBloom(o = {}) {
    composer = new EffectComposer(renderer);
    composer.setSize(innerWidth, innerHeight);
    composer.addPass(new RenderPass(scene, camera));
    const b = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), o.strength ?? 0.5, o.radius ?? 0.42, o.threshold ?? 0.72);
    composer.addPass(b); composer.addPass(new OutputPass()); return b;
  },
  onTick(fn) { tickFns.push(fn); }, onKey() {}, onClick() {}, onEvent() {}, onResize() {}, toast() {},
};
addEventListener('resize', () => { camera.aspect = innerWidth / Math.max(1, innerHeight); camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); if (composer) composer.setSize(innerWidth, innerHeight); });
const src = await (await fetch(${safeSceneUrl})).text();
const blobUrl = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
const mod = await import(blobUrl);
const setup = mod.setup || mod.default?.setup || (typeof mod.default === 'function' ? mod.default : null);
if (setup) await setup(ctx);
if (mod.tick) tickFns.push(mod.tick);
const t0 = performance.now() * 0.001; let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) * 0.001); last = now;
  pointer.smoothX += (pointer.nx - pointer.smoothX) * 0.1; pointer.smoothY += (pointer.ny - pointer.smoothY) * 0.1;
  ctx.dt = dt; ctx.elapsed = now * 0.001 - t0; controls.update();
  for (const fn of tickFns) fn(ctx);
  if (composer) composer.render(dt); else renderer.render(scene, camera);
}
requestAnimationFrame(loop);
<\/script></body></html>`;
}

function openCommunityScene(item) {
  state.activeSlug = `community:${item.id}`;
  state.activeIsCommunity = true;
  if (activeInstance) {
    activeInstance.dispose();
    activeInstance = null;
  }
  const overlay = document.getElementById('viewer-overlay');
  const wrap = document.getElementById('viewer-canvas-wrap');
  const sbFrame = document.getElementById('viewer-sandbox-frame');
  const loading = document.getElementById('viewer-loading');
  overlay.hidden = false;
  wrap.style.display = 'none';
  loading.hidden = true;
  document.body.classList.add('viewer-open');

  document.getElementById('vp-title').textContent = item.title;
  document.getElementById('vp-category').textContent = item.category;
  document.getElementById('vp-desc').textContent = item.description || '';
  document.getElementById('vp-cmd-text').textContent = item.cli;

  const authorLink = document.getElementById('vp-author-link');
  authorLink.hidden = false;
  authorLink.href = `https://github.com/${encodeURIComponent(item.github)}`;
  authorLink.textContent = `by @${item.github} ↗`;

  const rawLink = document.getElementById('vp-raw-link');
  rawLink.href = item.path;
  const dlLink = document.getElementById('vp-download-link');
  dlLink.href = item.path;
  dlLink.setAttribute('download', `${item.id}.${item.kind}`);
  document.getElementById('vp-presets').innerHTML = '';

  document.getElementById('vp-copy-cmd').onclick = () => {
    copyText(item.cli, 'Copied CLI command');
    const lbl = document.getElementById('vp-copy-label');
    lbl.textContent = 'Copied!';
    setTimeout(() => { lbl.textContent = 'Copy CLI'; }, 1400);
  };

  if (item.kind === 'js') {
    sbFrame.hidden = false;
    sbFrame.srcdoc = buildCommunitySandboxSrcdoc(`${window.location.origin}${item.path}`);
  } else {
    sbFrame.hidden = true;
    loading.hidden = false;
    document.getElementById('viewer-loading-text').textContent = `HTML scene — run locally with: ${item.cli}`;
  }
}

// Standalone hosted HTML wallpapers: shown in the sandboxed iframe (scripts only, no same-origin access)
function openHostedHtmlScene(item, pushHash = true) {
  state.activeSlug = item.slug;
  state.activeIsCommunity = false;
  if (pushHash) history.replaceState(null, '', `#${item.slug}`);
  if (activeInstance) {
    activeInstance.dispose();
    activeInstance = null;
  }
  const overlay = document.getElementById('viewer-overlay');
  const wrap = document.getElementById('viewer-canvas-wrap');
  const sbFrame = document.getElementById('viewer-sandbox-frame');
  const loading = document.getElementById('viewer-loading');
  overlay.hidden = false;
  wrap.style.display = 'none';
  loading.hidden = true;
  document.body.classList.add('viewer-open');
  renderSidebarIndex();

  document.getElementById('vp-title').textContent = item.title;
  document.getElementById('vp-category').textContent = item.category;
  document.getElementById('vp-desc').textContent = item.description || '';
  document.getElementById('vp-cmd-text').textContent = item.cli;
  document.getElementById('vp-author-link').hidden = true;
  const rawLink = document.getElementById('vp-raw-link');
  rawLink.href = item.path;
  const dlLink = document.getElementById('vp-download-link');
  dlLink.href = item.path;
  dlLink.setAttribute('download', `${item.slug}.html`);
  document.getElementById('vp-presets').innerHTML = '';
  document.getElementById('vp-copy-cmd').onclick = () => {
    copyText(item.cli, 'Copied CLI command');
    const lbl = document.getElementById('vp-copy-label');
    lbl.textContent = 'Copied!';
    setTimeout(() => { lbl.textContent = 'Copy CLI'; }, 1400);
  };
  sbFrame.removeAttribute('srcdoc');
  sbFrame.src = item.path;
  sbFrame.hidden = false;
}

async function openHostedScene(slug, pushHash = true) {
  const item = state.hosted.find((s) => s.slug === slug);
  if (!item) return;
  if (item.kind === 'html') { openHostedHtmlScene(item, pushHash); return; }

  state.activeSlug = slug;
  state.activeIsCommunity = false;
  if (pushHash) {
    history.replaceState(null, '', `#${slug}`);
  }

  const overlay = document.getElementById('viewer-overlay');
  const wrap = document.getElementById('viewer-canvas-wrap');
  const sbFrame = document.getElementById('viewer-sandbox-frame');
  const loading = document.getElementById('viewer-loading');
  sbFrame.hidden = true;
  sbFrame.srcdoc = '';
  wrap.style.display = 'block';
  overlay.hidden = false;
  loading.hidden = false;
  document.getElementById('viewer-loading-text').textContent = 'Compiling WebGL2 shaders...';
  document.body.classList.add('viewer-open');
  renderSidebarIndex();

  const glRenderer = ensureRenderer();
  glRenderer.setSize(window.innerWidth, window.innerHeight);
  glRenderer.toneMappingExposure = 1.05;

  const cliCmd = `wallrus set https://wallrus.pages.dev/scenes/${slug}.js`;

  document.getElementById('vp-title').textContent = item.title;
  document.getElementById('vp-category').textContent = item.category;
  document.getElementById('vp-desc').textContent = item.description || '';
  document.getElementById('vp-cmd-text').textContent = cliCmd;
  document.getElementById('vp-author-link').hidden = true;

  const rawLink = document.getElementById('vp-raw-link');
  rawLink.href = `/scenes/${slug}.js`;
  const dlLink = document.getElementById('vp-download-link');
  dlLink.href = `/scenes/${slug}.js`;
  dlLink.setAttribute('download', `${slug}.js`);

  document.getElementById('vp-copy-cmd').onclick = () => {
    copyText(cliCmd, 'Copied CLI command');
    const lbl = document.getElementById('vp-copy-label');
    lbl.textContent = 'Copied!';
    setTimeout(() => { lbl.textContent = 'Copy CLI'; }, 1400);
  };

  if (activeInstance) {
    activeInstance.dispose();
    activeInstance = null;
  }

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x060913);
  const camera = new THREE.PerspectiveCamera(
    55,
    window.innerWidth / Math.max(1, window.innerHeight),
    0.1,
    1800
  );
  camera.position.set(0, 4, 14);

  const controls = new OrbitControls(camera, glRenderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.rotateSpeed = 0.72;
  controls.zoomSpeed = 0.85;
  controls.panSpeed = 0.65;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.minDistance = 1.0;
  controls.maxDistance = 300.0;
  controls.enabled = state.interactiveMode;

  const nowDate = new Date();
  const systemState = {
    cpu_load: 0.18,
    mem_percent: 34,
    hour: nowDate.getHours(),
    minute: nowDate.getMinutes(),
    second: nowDate.getSeconds(),
    day_progress: (nowDate.getHours() * 60 + nowDate.getMinutes()) / 1440,
    is_night: nowDate.getHours() >= 20 || nowDate.getHours() < 6,
  };

  const instance = {
    slug,
    scene,
    camera,
    controls,
    composer: null,
    cleanupFn: null,
    tickFns: [],
    keyHandlers: [],
    clickHandlers: [],
    eventHandlers: [],
    resizeHandlers: [],
    initialCamPos: null,
    initialTarget: null,
    rigApplied: false,
    rigBasePos: new THREE.Vector3(),
    rigBaseQuat: new THREE.Quaternion(),
    startTime: performance.now() * 0.001,
    dragDistance: 0,
    downPos: null,
    dispose() {
      try { if (typeof this.cleanupFn === 'function') this.cleanupFn(); } catch (_) {}
      try { this.controls.dispose(); } catch (_) {}
      try { if (this.composer) this.composer.dispose(); } catch (_) {}
      disposeSceneHierarchy(this.scene);
    },
  };

  const ctx = {
    THREE,
    scene,
    camera,
    renderer: glRenderer,
    controls,
    noise: noiseToolkit,
    pointer,
    system: systemState,
    get width() { return window.innerWidth; },
    get height() { return window.innerHeight; },
    get aspect() { return window.innerWidth / Math.max(1, window.innerHeight); },
    get interactive() { return state.interactiveMode; },
    dt: 0.016,
    elapsed: 0,
    enableBloom(opts = {}) {
      const strength = opts.strength ?? 0.5;
      const radius = opts.radius ?? 0.42;
      const threshold = opts.threshold ?? 0.72;
      const composer = new EffectComposer(glRenderer);
      composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      composer.setSize(window.innerWidth, window.innerHeight);
      composer.addPass(new RenderPass(scene, camera));
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        strength,
        radius,
        threshold
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
      instance.composer = composer;
      return bloomPass;
    },
    onTick(fn) { instance.tickFns.push(fn); },
    onKey(fn) { instance.keyHandlers.push(fn); },
    onClick(fn) { instance.clickHandlers.push(fn); },
    onEvent(fn) { instance.eventHandlers.push(fn); },
    onResize(fn) { instance.resizeHandlers.push(fn); },
    toast: showViewerToast,
  };

  instance.ctx = ctx;

  try {
    const mod = await import(`/scenes/${slug}.js`);
    const meta = mod.meta || mod.default?.meta || {};
    const setupFn = mod.setup || mod.default?.setup || (typeof mod.default === 'function' ? mod.default : null);
    if (setupFn) {
      const cleanup = await setupFn(ctx);
      if (typeof cleanup === 'function') instance.cleanupFn = cleanup;
    }
    if (mod.tick) instance.tickFns.push(mod.tick);

    instance.initialCamPos = camera.position.clone();
    instance.initialTarget = controls.target.clone();
    controls.update();

    const presetsEl = document.getElementById('vp-presets');
    presetsEl.innerHTML = '';
    const controlsList = meta.controls || item.controls || [];
    for (const c of controlsList) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vp-chip';
      const kbd = document.createElement('kbd');
      kbd.textContent = c.key;
      const sp = document.createElement('span');
      sp.textContent = c.label;
      btn.append(kbd, sp);
      btn.addEventListener('click', () => {
        const k = c.key.toLowerCase() === 'space' ? ' ' : c.key;
        triggerSceneKey(k);
      });
      presetsEl.appendChild(btn);
    }
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'vp-chip';
    resetBtn.innerHTML = `<kbd>R</kbd><span>Reset</span>`;
    resetBtn.addEventListener('click', () => triggerSceneKey('r'));
    presetsEl.appendChild(resetBtn);

    activeInstance = instance;
    loading.hidden = true;

    if (!rafId) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(renderLoop);
    }
  } catch (err) {
    console.error('Failed to load scene:', err);
    loading.hidden = false;
    document.getElementById('viewer-loading-text').textContent = `Error loading ${slug}: ${err.message || err}`;
  }
}

function closeViewer() {
  heldKeys.clear();
  const overlay = document.getElementById('viewer-overlay');
  const sbFrame = document.getElementById('viewer-sandbox-frame');
  overlay.hidden = true;
  sbFrame.hidden = true;
  sbFrame.srcdoc = '';
  document.body.classList.remove('viewer-open');
  if (activeInstance) {
    activeInstance.dispose();
    activeInstance = null;
  }
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  state.activeSlug = null;
  state.activeIsCommunity = false;
  if (window.location.hash) {
    history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  renderSidebarIndex();
}

function stepHostedScene(delta) {
  if (!state.hosted.length || !state.activeSlug || state.activeIsCommunity) return;
  const idx = state.hosted.findIndex((s) => s.slug === state.activeSlug);
  const nextIdx = (idx + delta + state.hosted.length) % state.hosted.length;
  openHostedScene(state.hosted[nextIdx].slug);
}

function renderLoop(now) {
  if (!activeInstance) {
    rafId = 0;
    return;
  }
  rafId = requestAnimationFrame(renderLoop);

  const rawDt = (now - lastTime) * 0.001;
  lastTime = now;
  const dt = Math.min(0.05, Math.max(0.0001, rawDt));

  const smoothRate = 1.0 - Math.exp(-dt * 7.5);
  pointer.rawSmoothX += (pointer.nx - pointer.rawSmoothX) * smoothRate;
  pointer.rawSmoothY += (pointer.ny - pointer.rawSmoothY) * smoothRate;
  pointer.smoothX = pointer.rawSmoothX * state.parallaxStrength;
  pointer.smoothY = pointer.rawSmoothY * state.parallaxStrength;

  restoreViewerBaseCamera(activeInstance);
  stepViewerWasd(activeInstance, dt);

  const ctx = activeInstance.ctx;
  ctx.dt = dt;
  ctx.elapsed = now * 0.001 - activeInstance.startTime;

  if (state.interactiveMode) {
    activeInstance.controls.update();
  }

  for (const fn of activeInstance.tickFns) {
    try { fn(ctx); } catch (err) { console.error(err); }
  }

  applyViewer3DParallax(activeInstance);

  if (activeInstance.composer) {
    activeInstance.composer.render(dt);
  } else if (renderer) {
    renderer.render(activeInstance.scene, activeInstance.camera);
  }
}

window.addEventListener('resize', () => {
  if (!renderer || !activeInstance) return;
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  renderer.setSize(w, h);
  activeInstance.camera.aspect = w / h;
  activeInstance.camera.updateProjectionMatrix();
  if (activeInstance.composer) activeInstance.composer.setSize(w, h);
  for (const fn of activeInstance.resizeHandlers) {
    try { fn(w, h); } catch (_) {}
  }
});

// =========================================================
// Catalog Filtering & UI Rendering
// =========================================================
function matchesFilter(item, group) {
  const cat = state.category;
  if (cat === 'Featured Hosted' && group !== 'hosted') return false;
  if (cat === 'Community' && group !== 'community') return false;
  if (cat === 'Three.js Classics' && group !== 'official') return false;
  if (cat !== 'All' && cat !== 'Featured Hosted' && cat !== 'Community' && cat !== 'Three.js Classics') {
    if (item.category !== cat) return false;
  }
  if (state.query) {
    const q = state.query.toLowerCase();
    const hay = `${item.title} ${item.slug || item.id || ''} ${item.github || ''} ${item.category} ${item.description || ''}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

function getCategoryCount(cat) {
  if (cat === 'All') return state.hosted.length + state.community.length + state.official.length;
  if (cat === 'Featured Hosted') return state.hosted.length;
  if (cat === 'Community') return state.community.length;
  if (cat === 'Three.js Classics') return state.official.length;
  return (
    state.hosted.filter((h) => h.category === cat).length +
    state.community.filter((c) => c.category === cat).length +
    state.official.filter((o) => o.category === cat).length
  );
}

function renderCategories() {
  const nav = document.getElementById('category-pills');
  nav.innerHTML = '';
  for (const cat of CATEGORIES) {
    if (cat === 'Community' && state.community.length === 0 && state.category !== 'Community') continue;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cat-pill' + (state.category === cat ? ' active' : '');
    const count = getCategoryCount(cat);
    const s1 = document.createElement('span');
    s1.textContent = cat;
    const s2 = document.createElement('span');
    s2.className = 'cat-count';
    s2.textContent = String(count);
    btn.append(s1, s2);
    btn.addEventListener('click', () => {
      state.category = cat;
      renderAll();
      document.getElementById('sidebar')?.classList.remove('open');
    });
    nav.appendChild(btn);
  }
}

function renderSidebarIndex() {
  const container = document.getElementById('sidebar-index');
  if (!container) return;
  container.innerHTML = '';

  const filteredHosted = state.hosted.filter((h) => matchesFilter(h, 'hosted'));
  const filteredCommunity = state.community.filter((c) => matchesFilter(c, 'community'));
  const filteredOfficial = state.official.filter((o) => matchesFilter(o, 'official'));

  if (filteredHosted.length) {
    const hdr = document.createElement('div');
    hdr.className = 'idx-group-title';
    hdr.textContent = `hosted (${filteredHosted.length})`;
    container.appendChild(hdr);

    for (const item of filteredHosted) {
      const a = document.createElement('a');
      a.href = `#${item.slug}`;
      a.className = 'idx-link' + (state.activeSlug === item.slug ? ' active' : '');
      const t = document.createElement('span');
      t.textContent = item.title;
      const ext = document.createElement('span');
      ext.className = 'idx-ext';
      ext.textContent = '.js';
      a.append(t, ext);
      a.addEventListener('click', (e) => {
        e.preventDefault();
        openHostedScene(item.slug);
        document.getElementById('sidebar')?.classList.remove('open');
      });
      container.appendChild(a);
    }
  }

  if (filteredCommunity.length) {
    const hdr = document.createElement('div');
    hdr.className = 'idx-group-title';
    hdr.textContent = `community (${filteredCommunity.length})`;
    container.appendChild(hdr);

    for (const item of filteredCommunity) {
      const a = document.createElement('a');
      a.href = '#';
      a.className = 'idx-link';
      const t = document.createElement('span');
      t.textContent = item.title;
      const ext = document.createElement('span');
      ext.className = 'idx-ext';
      ext.textContent = `@${item.github}`;
      a.append(t, ext);
      a.addEventListener('click', (e) => {
        e.preventDefault();
        openCommunityScene(item);
        document.getElementById('sidebar')?.classList.remove('open');
      });
      container.appendChild(a);
    }
  }

  if (filteredOfficial.length) {
    const hdr = document.createElement('div');
    hdr.className = 'idx-group-title';
    hdr.textContent = `three.js (${filteredOfficial.length})`;
    container.appendChild(hdr);

    for (const item of filteredOfficial) {
      const a = document.createElement('a');
      a.href = item.previewUrl;
      a.target = '_blank';
      a.rel = 'noopener';
      a.className = 'idx-link';
      const t = document.createElement('span');
      t.textContent = item.title;
      const ext = document.createElement('span');
      ext.className = 'idx-ext';
      ext.textContent = '↗';
      a.append(t, ext);
      container.appendChild(a);
    }
  }
}

function createCopyButton(cli) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'card-mini-btn';
  btn.textContent = 'Copy CLI';
  btn.title = 'Copy wallrus CLI command';
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    copyText(cli, 'Copied CLI');
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = 'Copy CLI'; }, 1300);
  });
  return btn;
}

function renderGrids() {
  const hostedGrid = document.getElementById('hosted-grid');
  const communityGrid = document.getElementById('community-grid');
  const officialGrid = document.getElementById('official-grid');
  const hostedSec = document.getElementById('hosted-section');
  const communitySec = document.getElementById('community-section');
  const officialSec = document.getElementById('official-section');
  const emptyEl = document.getElementById('empty-state');

  const filteredHosted = state.hosted.filter((h) => matchesFilter(h, 'hosted'));
  const filteredCommunity = state.community.filter((c) => matchesFilter(c, 'community'));
  const filteredOfficial = state.official.filter((o) => matchesFilter(o, 'official'));
  const total = filteredHosted.length + filteredCommunity.length + filteredOfficial.length;

  document.getElementById('active-category-label').textContent = state.category;
  document.getElementById('scene-count-badge').textContent = `${total} scenes`;

  hostedGrid.innerHTML = '';
  communityGrid.innerHTML = '';
  officialGrid.innerHTML = '';

  if (filteredHosted.length > 0) {
    hostedSec.hidden = false;
    document.getElementById('hosted-count').textContent = `${filteredHosted.length} live .js modules`;
    for (const item of filteredHosted) {
      const card = document.createElement('article');
      card.className = 'scene-card';
      const ext = item.kind || 'js';
      const cli = item.cli || `wallrus set https://wallrus.pages.dev/scenes/${item.slug}.js`;
      card.innerHTML = `
        <div class="card-thumb">
          <img src="${item.thumbnail}" alt="" loading="lazy" />
          <span class="card-play-pill">&#9654; Live WebGL</span>
        </div>
        <div class="card-body">
          <div class="card-title-row">
            <h3 class="card-title"></h3>
            <span class="card-cat"></span>
          </div>
          <p class="card-desc"></p>
          <div class="card-footer">
            <span class="card-slug"></span>
          </div>
        </div>
      `;
      card.querySelector('.card-title').textContent = item.title;
      card.querySelector('.card-cat').textContent = item.category;
      card.querySelector('.card-desc').textContent = item.description || '';
      card.querySelector('.card-slug').textContent = `${item.slug}.${ext}`;
      card.querySelector('.card-footer').appendChild(createCopyButton(cli));
      card.addEventListener('click', () => openHostedScene(item.slug));
      hostedGrid.appendChild(card);
    }
  } else {
    hostedSec.hidden = true;
  }

  if (filteredCommunity.length > 0) {
    communitySec.hidden = false;
    document.getElementById('community-count').textContent = `${filteredCommunity.length} community scenes`;
    for (const item of filteredCommunity) {
      const card = document.createElement('article');
      card.className = 'scene-card';
      const thumb = makeFallbackSvg(item.title, `@${item.github} · ${item.category}`);
      card.innerHTML = `
        <div class="card-thumb">
          <img alt="" loading="lazy" />
          <span class="card-play-pill">&#9654; Sandboxed Preview</span>
        </div>
        <div class="card-body">
          <div class="card-title-row">
            <h3 class="card-title"></h3>
            <span class="card-cat"></span>
          </div>
          <p class="card-desc"></p>
          <div class="card-footer">
            <a class="card-author" target="_blank" rel="noopener"><img alt="" /><span></span></a>
          </div>
        </div>
      `;
      card.querySelector('.card-thumb img').src = thumb;
      card.querySelector('.card-title').textContent = item.title;
      card.querySelector('.card-cat').textContent = item.category;
      card.querySelector('.card-desc').textContent = item.description || '';
      const authorA = card.querySelector('.card-author');
      authorA.href = `https://github.com/${encodeURIComponent(item.github)}`;
      authorA.querySelector('img').src = item.avatar || `https://github.com/${encodeURIComponent(item.github)}.png`;
      authorA.querySelector('span').textContent = `@${item.github}`;
      authorA.addEventListener('click', (e) => e.stopPropagation());
      card.querySelector('.card-footer').appendChild(createCopyButton(item.cli));
      card.addEventListener('click', () => openCommunityScene(item));
      communityGrid.appendChild(card);
    }
  } else {
    communitySec.hidden = true;
  }

  if (filteredOfficial.length > 0) {
    officialSec.hidden = false;
    document.getElementById('official-count').textContent = `${filteredOfficial.length} verified examples`;
    for (const item of filteredOfficial) {
      const card = document.createElement('article');
      card.className = 'scene-card';
      const fallback = makeFallbackSvg(item.title, item.category);
      const cli = `wallrus set https://threejs.org/examples/${item.slug}.html`;
      card.innerHTML = `
        <div class="card-thumb">
          <img src="${item.thumbnail}" alt="" loading="lazy" />
          <span class="card-play-pill">Preview &nearr;</span>
        </div>
        <div class="card-body">
          <div class="card-title-row">
            <h3 class="card-title"></h3>
            <span class="card-cat"></span>
          </div>
          <p class="card-desc"></p>
          <div class="card-footer">
            <span class="card-slug"></span>
            <div class="card-links">
              <a target="_blank" rel="noopener" class="card-mini-btn" title="Open live on threejs.org">Live &nearr;</a>
            </div>
          </div>
        </div>
      `;
      card.querySelector('.card-title').textContent = item.title;
      card.querySelector('.card-cat').textContent = item.category;
      card.querySelector('.card-desc').textContent = item.description || '';
      card.querySelector('.card-slug').textContent = item.slug;
      const liveA = card.querySelector('.card-links a');
      liveA.href = item.previewUrl;
      liveA.addEventListener('click', (e) => e.stopPropagation());
      card.querySelector('.card-links').appendChild(createCopyButton(cli));
      const img = card.querySelector('img');
      img.addEventListener('error', () => { img.src = fallback; }, { once: true });
      card.addEventListener('click', () => window.open(item.previewUrl, '_blank', 'noopener'));
      officialGrid.appendChild(card);
    }
  } else {
    officialSec.hidden = true;
  }

  if (total === 0) {
    emptyEl.hidden = false;
    document.getElementById('empty-query').textContent = state.query || state.category;
  } else {
    emptyEl.hidden = true;
  }
}

function renderAll() {
  renderCategories();
  renderGrids();
  renderSidebarIndex();
}

// =========================================================
// Submit Modal Setup
// =========================================================
function initSubmitModal() {
  const modal = document.getElementById('submit-modal');
  const form = document.getElementById('submit-form');
  const statusEl = document.getElementById('submit-status');
  const submitBtn = document.getElementById('submit-btn');
  const fileWrap = document.getElementById('field-file-wrap');
  const urlWrap = document.getElementById('field-url-wrap');
  const fileIn = document.getElementById('submit-file-input');
  const urlIn = document.getElementById('submit-url-input');
  let srcMode = 'file';

  const openModal = () => {
    statusEl.hidden = true;
    modal.hidden = false;
  };
  const closeModal = () => {
    modal.hidden = true;
  };

  document.getElementById('open-submit-btn')?.addEventListener('click', openModal);
  document.getElementById('sidebar-submit-btn')?.addEventListener('click', openModal);
  document.getElementById('close-submit-btn')?.addEventListener('click', closeModal);
  document.getElementById('cancel-submit-btn')?.addEventListener('click', closeModal);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  document.querySelectorAll('.src-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      srcMode = tab.dataset.srcMode;
      document.querySelectorAll('.src-tab').forEach((t) => t.classList.toggle('active', t === tab));
      if (srcMode === 'file') {
        fileWrap.hidden = false;
        urlWrap.hidden = true;
        urlIn.value = '';
      } else {
        fileWrap.hidden = true;
        urlWrap.hidden = false;
        fileIn.value = '';
      }
    });
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    statusEl.hidden = false;
    statusEl.classList.remove('is-error');
    submitBtn.disabled = true;

    try {
      const fd = new FormData(form);
      if (srcMode === 'file') {
        fd.delete('url');
        const uploaded = fileIn.files?.[0];
        if (!uploaded) {
          statusEl.classList.add('is-error');
          statusEl.textContent = 'Select a .js scene file to upload.';
          return;
        }
        if (uploaded.size > SCENE_LIMITS.maxUploadBytes) {
          statusEl.classList.add('is-error');
          statusEl.textContent = `File is larger than ${SCENE_LIMITS.maxUploadBytes / 1024} KB.`;
          return;
        }
        statusEl.textContent = 'Running Wallrus WebGL2 + GLSL shader staging check...';
        const srcText = await uploaded.text();
        const stageRes = await runLiveSceneStagingCheck(srcText, 'js', window.location.origin);
        if (!stageRes.ok) {
          statusEl.classList.add('is-error');
          statusEl.textContent = `Scene check failed: ${stageRes.error}`;
          return;
        }
      } else {
        fd.delete('file');
        const rawUrl = String(urlIn.value || '').trim();
        if (!rawUrl) {
          statusEl.classList.add('is-error');
          statusEl.textContent = 'Enter a public https:// scene URL.';
          return;
        }
        // Attempt client-side CORS fetch + live WebGL2 staging check if origin allows CORS (e.g. raw.githubusercontent.com / gist)
        let fetchUrl = rawUrl;
        const ghBlob = rawUrl.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/(.+)$/i);
        if (ghBlob) {
          fetchUrl = `https://raw.githubusercontent.com/${ghBlob[1]}/${ghBlob[2]}/${ghBlob[3]}`;
        }
        statusEl.textContent = 'Fetching & running Wallrus WebGL2 staging check...';
        let fetchedText = null;
        try {
          const r = await fetch(fetchUrl);
          if (r.ok) fetchedText = await r.text();
        } catch (_) {}
        if (fetchedText !== null) {
          const guessedKind = fetchUrl.toLowerCase().endsWith('.html') || fetchUrl.toLowerCase().endsWith('.htm') ? 'html' : 'js';
          const checkRes = guessedKind === 'js'
            ? await runLiveSceneStagingCheck(fetchedText, 'js', window.location.origin)
            : validateSceneSource(fetchedText, 'html', { maxBytes: SCENE_LIMITS.maxUploadBytes });
          if (!checkRes.ok) {
            statusEl.classList.add('is-error');
            statusEl.textContent = `Scene check failed: ${checkRes.error}`;
            return;
          }
        }
      }

      statusEl.textContent = 'Scene verified ✓ — submitting & checking GitHub profile...';
      const resp = await fetch('/api/submit', { method: 'POST', body: fd });
      const data = await resp.json().catch(() => ({ ok: false, error: 'Unexpected server response.' }));
      if (!resp.ok || !data.ok) {
        statusEl.classList.add('is-error');
        statusEl.textContent = data.error || 'Submission failed.';
      } else {
        statusEl.textContent = `Verified & submitted (${data.id || 'queued'}) — pending review. Once approved it will appear under community scenes with your @github link!`;
        form.reset();
      }
    } catch {
      statusEl.classList.add('is-error');
      statusEl.textContent = 'Network error submitting scene. Try again shortly.';
    } finally {
      submitBtn.disabled = false;
    }
  });
}

// =========================================================
// Bootstrapping & Event Listeners
// =========================================================
async function init() {
  initTheme();
  initSubmitModal();

  document.querySelectorAll('.copy-row').forEach((row) => {
    row.addEventListener('click', () => {
      copyText(row.dataset.copy, 'Copied');
    });
  });

  document.getElementById('menu-toggle')?.addEventListener('click', () => {
    document.getElementById('sidebar')?.classList.toggle('open');
  });

  document.getElementById('brand-home')?.addEventListener('click', (e) => {
    e.preventDefault();
    state.category = 'All';
    state.query = '';
    document.getElementById('search-input').value = '';
    document.getElementById('search-clear').hidden = true;
    closeViewer();
    renderAll();
  });

  const searchInput = document.getElementById('search-input');
  const clearBtn = document.getElementById('search-clear');
  searchInput.addEventListener('input', () => {
    state.query = searchInput.value.trim();
    clearBtn.hidden = !state.query;
    renderGrids();
    renderSidebarIndex();
  });
  clearBtn.addEventListener('click', () => {
    searchInput.value = '';
    state.query = '';
    clearBtn.hidden = true;
    renderGrids();
    renderSidebarIndex();
  });
  document.getElementById('reset-filters-btn')?.addEventListener('click', () => {
    state.category = 'All';
    state.query = '';
    searchInput.value = '';
    clearBtn.hidden = true;
    renderAll();
  });

  document.getElementById('viewer-close')?.addEventListener('click', closeViewer);
  document.getElementById('viewer-prev')?.addEventListener('click', () => stepHostedScene(-1));
  document.getElementById('viewer-next')?.addEventListener('click', () => stepHostedScene(1));

  const modeBtn = document.getElementById('vp-mode-btn');
  const parWrap = document.getElementById('vp-parallax-wrap');
  const parSlider = document.getElementById('vp-parallax-slider');
  const parPct = document.getElementById('vp-parallax-pct');

  modeBtn?.addEventListener('click', () => {
    if (activeInstance) restoreViewerBaseCamera(activeInstance);
    state.interactiveMode = !state.interactiveMode;
    heldKeys.clear();
    modeBtn.classList.toggle('active', state.interactiveMode);
    modeBtn.textContent = state.interactiveMode ? 'Orbit + WASD' : '3D Parallax';
    if (parWrap) parWrap.hidden = state.interactiveMode;
    if (activeInstance) {
      activeInstance.controls.enabled = state.interactiveMode;
    }
    showViewerToast(
      state.interactiveMode
        ? 'Interactive Mode — WASD to fly, Drag to orbit, Scroll to zoom'
        : 'Desktop 3D Parallax Mode — Move cursor to feel real 3D depth'
    );
  });

  parSlider?.addEventListener('input', () => {
    state.parallaxStrength = Number(parSlider.value) / 100;
    if (parPct) parPct.textContent = `${parSlider.value}%`;
  });

  const launchRandom = () => {
    if (!state.hosted.length) return;
    const pick = state.hosted[Math.floor(Math.random() * state.hosted.length)];
    openHostedScene(pick.slug);
  };
  document.getElementById('launch-featured-btn')?.addEventListener('click', launchRandom);

  const isMoveKey = (k) => k === 'w' || k === 'a' || k === 's' || k === 'd' || k === 'q' || k === 'e' || k === 'shift';

  window.addEventListener('keydown', (e) => {
    const modal = document.getElementById('submit-modal');
    if (modal && !modal.hidden) {
      if (e.key === 'Escape') modal.hidden = true;
      return;
    }
    if (state.activeSlug) {
      if (e.key === 'Escape') {
        closeViewer();
        return;
      }
      const kl = e.key.toLowerCase();
      if (state.interactiveMode && isMoveKey(kl)) {
        heldKeys.add(kl);
        return;
      }
      if (e.key === 'ArrowLeft') {
        stepHostedScene(-1);
        return;
      }
      if (e.key === 'ArrowRight') {
        stepHostedScene(1);
        return;
      }
      if (e.repeat) return;
      const norm = e.code === 'Space' ? ' ' : e.key;
      if (e.code === 'Space') e.preventDefault();
      triggerSceneKey(norm, e);
      return;
    }

    if (e.key === '/' && document.activeElement !== searchInput && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
      e.preventDefault();
      searchInput.focus();
    }
  });

  window.addEventListener('keyup', (e) => {
    heldKeys.delete(e.key.toLowerCase());
  });

  const [catRes, commRes] = await Promise.allSettled([
    fetch('/scenes/catalog.json').then((r) => r.json()),
    fetch('/api/community').then((r) => (r.ok ? r.json() : { scenes: [] })),
  ]);

  if (catRes.status === 'fulfilled') {
    state.catalog = catRes.value;
    state.hosted = catRes.value.hosted || [];
    state.official = catRes.value.official || [];
  }
  if (commRes.status === 'fulfilled' && Array.isArray(commRes.value?.scenes)) {
    state.community = commRes.value.scenes;
  }

  renderAll();

  const initialHash = window.location.hash.replace(/^#/, '').trim();
  if (initialHash && state.hosted.some((s) => s.slug === initialHash)) {
    openHostedScene(initialHash, false);
  }
  window.addEventListener('hashchange', () => {
    const slug = window.location.hash.replace(/^#/, '').trim();
    if (!slug && state.activeSlug) {
      closeViewer();
    } else if (slug && slug !== state.activeSlug && state.hosted.some((s) => s.slug === slug)) {
      openHostedScene(slug, false);
    }
  });
}

init();
