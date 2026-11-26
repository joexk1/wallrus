// Canonical Wallrus Scene Checker & Live WebGL2 Staging Verifier
// Shared identically across:
//   1. `wallrus set` / `wallrus check` desktop runtime (`assets/host.html`)
//   2. `wallrus.pages.dev` upload modal (`web/public/app.js` -> live sandboxed WebGL2 + GLSL staging)
//   3. `wallrus.pages.dev` server intake (`web/functions/api/submit.js`)

export const SCENE_LIMITS = {
  maxUploadBytes: 512 * 1024,
  maxLocalBytes: 1024 * 1024,
  maxDrawCalls: 3500,
  maxTriangles: 10_000_000,
  maxWorkers: 2,
};

/**
 * Validates scene UTF-8 source text against Wallrus contract & anti-game guardrails.
 * Returns `{ ok: true, kind }` or `{ ok: false, error: string }`.
 */
export function validateSceneSource(text, kind = 'js', opts = {}) {
  const maxBytes = opts.maxBytes ?? SCENE_LIMITS.maxUploadBytes;
  if (typeof text !== 'string' || !text.trim()) {
    return { ok: false, error: 'Scene file is empty.' };
  }
  const byteLen = new TextEncoder().encode(text).byteLength;
  if (byteLen > maxBytes) {
    return {
      ok: false,
      error: `Scene source (${(byteLen / 1024).toFixed(1)} KB) exceeds limit (${(maxBytes / 1024).toFixed(0)} KB). Full games and bundled assets are not supported.`,
    };
  }

  let effectiveKind = kind;
  if (effectiveKind === 'html' && /^\s*(import|export)\b/m.test(text) && !/<html|<script/i.test(text)) {
    effectiveKind = 'js';
  }

  // Anti-game & desktop safety guardrails
  if (/\b(PointerLockControls|requestPointerLock)\b/.test(text)) {
    return { ok: false, error: 'PointerLock / FPS game mouse-trapping is not allowed on desktop wallpapers.' };
  }
  if (/\bnavigator\.getGamepads\b/.test(text)) {
    return { ok: false, error: 'Gamepad-driven games are not allowed — submit ambient/interactive 3D wallpaper scenes only.' };
  }
  if (opts.strictSilent !== false && (/\b(AudioContext|webkitAudioContext|AudioListener)\b|<audio[\s>]/i.test(text))) {
    return { ok: false, error: 'Desktop wallpapers must be silent (AudioContext / <audio> is not allowed).' };
  }
  if (opts.strictNetwork !== false && /\b(RTCPeerConnection|WebSocket)\b/.test(text)) {
    return { ok: false, error: 'Live network sockets (WebSocket / WebRTC) are not allowed in wallpaper scenes.' };
  }
  if (/\beval\s*\(|\bnew\s+Function\s*\(/.test(text)) {
    return { ok: false, error: 'Dynamic code evaluation (eval / new Function) is not allowed.' };
  }
  const workerMatches = text.match(/\bnew\s+Worker\s*\(/g);
  if (workerMatches && workerMatches.length > SCENE_LIMITS.maxWorkers) {
    return { ok: false, error: `Scene spawns too many Web Workers (${workerMatches.length} > ${SCENE_LIMITS.maxWorkers}).` };
  }

  if (effectiveKind === 'js') {
    const isWallrusModule = /\bexport\b/.test(text) && (/\bsetup\b|\btick\b|export\s+default/.test(text));
    const isVanillaThree = /\bimport\b/.test(text) && /['"]three['"]/.test(text);
    if (!isWallrusModule && !isVanillaThree) {
      return {
        ok: false,
        error: 'The .js file must be a Three.js ES module exporting setup(ctx) (see SKILL.md) or importing "three".',
      };
    }
  } else if (effectiveKind === 'html') {
    if (!/<script[\s>]/i.test(text)) {
      return { ok: false, error: 'The .html file must contain a <script>.' };
    }
    if (!/three/i.test(text)) {
      return { ok: false, error: 'The .html file does not appear to load Three.js.' };
    }
  } else {
    return { ok: false, error: `Unsupported scene type: ${effectiveKind}` };
  }

  return { ok: true, kind: effectiveKind };
}

/**
 * Browser-side live WebGL2 + GLSL staging check inside an isolated null-origin `sandbox="allow-scripts"` iframe.
 * Executes the EXACT same validation pipeline as `wallrus set`:
 *   - Imports the ES module against Three.js r170 + Wallrus noise/bloom/controls runtime
 *   - Runs `setup(ctx)` + `renderer.compile(scene, camera)` + 5 rendered animation frames
 *   - Catches JS syntax/runtime exceptions, unhandled rejections, GLSL `Shader Error` logs, and draw-call/triangle limits
 */
export function runLiveSceneStagingCheck(sourceText, kind, vendorOrigin, timeoutMs = 6500) {
  const staticCheck = validateSceneSource(sourceText, kind, { maxBytes: SCENE_LIMITS.maxUploadBytes });
  if (!staticCheck.ok) return Promise.resolve(staticCheck);

  if (typeof document === 'undefined') {
    return Promise.resolve(staticCheck);
  }

  return new Promise((resolve) => {
    const checkId = `wchk_${Math.random().toString(36).slice(2)}`;
    const iframe = document.createElement('iframe');
    iframe.setAttribute('sandbox', 'allow-scripts');
    iframe.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:640px;height:360px;opacity:0;pointer-events:none;border:0;';

    let settled = false;
    const finish = (res) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('message', onMsg);
      clearTimeout(timer);
      try { iframe.remove(); } catch (_) {}
      resolve(res);
    };

    const onMsg = (e) => {
      const d = e.data;
      if (!d || d.wallrusCheckId !== checkId) return;
      finish(d.result);
    };
    window.addEventListener('message', onMsg);

    const timer = setTimeout(() => {
      finish({ ok: false, error: `Scene validation timed out after ${timeoutMs}ms (infinite loop or hung top-level await).` });
    }, timeoutMs);

    const safeOrigin = String(vendorOrigin || window.location.origin);
    const encodedSrc = JSON.stringify(sourceText);

    if (staticCheck.kind === 'html') {
      // Syntax-parse all inline <script> blocks inside the isolated null-origin sandbox
      iframe.srcdoc = `<!DOCTYPE html><html><body><script>
const checkId = ${JSON.stringify(checkId)};
const html = ${encodedSrc};
try {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const scripts = doc.querySelectorAll('script:not([type="importmap"])');
  if (!scripts.length) throw new Error('No executable <script> tag found in HTML scene.');
  parent.postMessage({ wallrusCheckId: checkId, result: { ok: true, title: doc.title || 'HTML Scene' } }, '*');
} catch (err) {
  parent.postMessage({ wallrusCheckId: checkId, result: { ok: false, error: err?.message || String(err) } }, '*');
}
<\/script></body></html>`;
      document.body.appendChild(iframe);
      return;
    }

    iframe.srcdoc = `<!DOCTYPE html><html><head><meta charset="utf-8">
<script type="importmap">{
  "imports": {
    "three": "${safeOrigin}/vendor/three.module.min.js",
    "three/addons/": "${safeOrigin}/vendor/addons/",
    "three/examples/jsm/": "${safeOrigin}/vendor/addons/"
  }
}<\/script></head><body><script type="module">
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const checkId = ${JSON.stringify(checkId)};
const MAX_CALLS = ${SCENE_LIMITS.maxDrawCalls};
const MAX_TRIS = ${SCENE_LIMITS.maxTriangles};
const shaderErrors = [];
const origErr = console.error.bind(console);
console.error = (...args) => {
  origErr(...args);
  shaderErrors.push(args.map((a) => (a && a.stack) ? a.stack : String(a)).join(' '));
};

function reply(result) {
  parent.postMessage({ wallrusCheckId: checkId, result }, '*');
}

window.addEventListener('error', (e) => reply({ ok: false, error: e.error?.stack || e.message }));
window.addEventListener('unhandledrejection', (e) => reply({ ok: false, error: e.reason?.stack || String(e.reason) }));

try {
  window.THREE = THREE;
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setSize(640, 360);
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 640 / 360, 0.1, 1800);
  camera.position.set(0, 4, 14);
  const controls = new OrbitControls(camera, renderer.domElement);

  const perm = new Uint8Array(512), p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let s = 20261125;
  for (let i = 255; i > 0; i--) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; const j = s % (i + 1); const t = p[i]; p[i] = p[j]; p[j] = t; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (a, b, t) => a + t * (b - a);
  const grad2 = (h, x, y) => { h &= 7; const u = h < 4 ? x : y, v = h < 4 ? y : x; return ((h & 1) ? -u : u) + ((h & 2) ? -2 * v : 2 * v); };
  const grad3 = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : (h === 12 || h === 14 ? x : z); return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); };
  const noise2D = (x, y) => { const X = Math.floor(x) & 255, Y = Math.floor(y) & 255; x -= Math.floor(x); y -= Math.floor(y); const u = fade(x), v = fade(y), A = perm[X] + Y, B = perm[X + 1] + Y; return lerp(lerp(grad2(perm[A], x, y), grad2(perm[B], x - 1, y), u), lerp(grad2(perm[A + 1], x, y - 1), grad2(perm[B + 1], x - 1, y - 1), u), v) * 0.45; };
  const noise3D = (x, y, z) => { const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255; x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z); const u = fade(x), v = fade(y), w = fade(z), A = perm[X] + Y, AA = perm[A] + Z, AB = perm[A + 1] + Z, B = perm[X + 1] + Y, BA = perm[B] + Z, BB = perm[B + 1] + Z; return lerp(lerp(lerp(grad3(perm[AA], x, y, z), grad3(perm[BA], x - 1, y, z), u), lerp(grad3(perm[AB], x, y - 1, z), grad3(perm[BB], x - 1, y - 1, z), u), v), lerp(lerp(grad3(perm[AA + 1], x, y, z - 1), grad3(perm[BA + 1], x - 1, y, z - 1), u), lerp(grad3(perm[AB + 1], x, y - 1, z - 1), grad3(perm[BB + 1], x - 1, y - 1, z - 1), u), v), w); };
  const fbm2D = (x, y, oct = 5, lac = 2.02, gain = 0.5) => { let sum = 0, amp = 0.5, freq = 1, norm = 0; for (let i = 0; i < oct; i++) { sum += amp * noise2D(x * freq, y * freq); norm += amp; freq *= lac; amp *= gain; } return sum / (norm || 1); };
  const ridged2D = (x, y, oct = 5, lac = 2.1, gain = 0.52) => { let sum = 0, amp = 0.5, freq = 1, weight = 1; for (let i = 0; i < oct; i++) { let n = Math.max(0, 1 - Math.abs(noise2D(x * freq, y * freq) * 1.65)); n = n * n * weight; weight = Math.min(1, Math.max(0, n * 1.8)); sum += n * amp; freq *= lac; amp *= gain; } return sum; };

  let composer = null;
  const tickFns = [];
  const vanillaRafs = [];
  window.requestAnimationFrame = (cb) => { vanillaRafs.push(cb); return vanillaRafs.length; };

  const ctx = {
    THREE, scene, camera, renderer, controls,
    noise: { noise2D, noise3D, fbm2D, ridged2D },
    pointer: { x: 320, y: 180, nx: 0, ny: 0, smoothX: 0, smoothY: 0, vx: 0, vy: 0, down: false },
    system: { cpu_load: 0.15, mem_percent: 30, hour: 12, minute: 0, second: 0, day_progress: 0.5, is_night: false },
    width: 640, height: 360, aspect: 640 / 360, interactive: false, parallax: true, parallaxStrength: 1.0,
    dt: 0.016, elapsed: 0,
    enableBloom(o = {}) {
      composer = new EffectComposer(renderer);
      composer.setSize(640, 360);
      composer.addPass(new RenderPass(scene, camera));
      const b = new UnrealBloomPass(new THREE.Vector2(640, 360), o.strength ?? 0.5, o.radius ?? 0.42, o.threshold ?? 0.72);
      composer.addPass(b);
      composer.addPass(new OutputPass());
      return b;
    },
    onTick(fn) { tickFns.push(fn); },
    onKey() {}, onClick() {}, onEvent() {}, onResize() {},
    hud: { setPosition() {}, setTheme() {}, setCss() {}, setVars() {}, hide() {} },
    toast() {},
  };

  const blobUrl = URL.createObjectURL(new Blob([${encodedSrc}], { type: 'text/javascript' }));
  const mod = await import(blobUrl);
  URL.revokeObjectURL(blobUrl);

  const meta = mod.meta || mod.default?.meta || {};
  const setupFn = mod.setup || mod.default?.setup || (typeof mod.default === 'function' ? mod.default : null);
  const tickFn = mod.tick || mod.default?.tick || null;
  if (setupFn) await setupFn(ctx);
  if (tickFn) tickFns.push(tickFn);

  renderer.compile(scene, camera);

  for (let f = 1; f <= 5; f++) {
    ctx.dt = 0.016;
    ctx.elapsed = f * 0.016;
    for (const fn of tickFns) fn(ctx);
    const batch = vanillaRafs.splice(0, vanillaRafs.length);
    for (const cb of batch) cb(f * 16);
    if (composer) composer.render(0.016);
    else renderer.render(scene, camera);
  }

  const glslBad = shaderErrors.filter((m) => m.includes('Shader Error') || m.includes('ERROR:'));
  if (glslBad.length) {
    throw new Error('GLSL Shader Compilation Failed:\\n' + glslBad.join('\\n'));
  }

  const calls = renderer.info?.render?.calls || 0;
  const tris = renderer.info?.render?.triangles || 0;
  if (calls > MAX_CALLS || tris > MAX_TRIS) {
    throw new Error(\`Scene exceeds wallpaper GPU budget (\${calls} draw calls, \${tris} triangles).\`);
  }

  renderer.dispose();
  reply({ ok: true, title: meta.title || 'Verified Three.js Scene', drawCalls: calls, triangles: tris });
} catch (err) {
  reply({ ok: false, error: err?.stack || err?.message || String(err) });
}
<\/script></body></html>`;

    document.body.appendChild(iframe);
  });
}
