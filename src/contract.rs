pub const AGENT_SCENE_CONTRACT_MD: &str = r#"# Wallrus Scene Contract (Three.js Live Wallpaper API)

`wallrus` runs self-contained ES module `.js` scenes (and standalone `.html` Three.js examples) as hardware-accelerated WebGL2/WebGPU desktop wallpapers with instant hot-reload, automatic GLSL/JS error rollback, true 3D spherical cursor depth parallax, WASD + OrbitControls Interactive Spotlight Mode, and privacy-safe WebGL canvas screenshots.

## CLI Quick Reference
- `wallrus set ./scene.js` — Load or hot-swap scene; validates WebGL & shader compilation and reports any runtime/GLSL errors to `stderr` (non-zero exit on failure, auto-rolls back desktop to last working scene).
- `wallrus screenshot /tmp/preview.png` — Capture a pure PNG directly from the WebGL backbuffer (ignores open windows for privacy) so you can visually verify framing & lighting.
- `wallrus status --json` — Inspect FPS, GPU renderer, parallax/WASD/HUD config, active controls, errors, and live system state.
- `wallrus config --show` — View or update `~/.config/wallrus/config.toml` (FPS cap, 3D parallax strength, WASD speed, power rules).
- `wallrus hud --position <pos> --theme <theme>` — Customize the Interactive HUD or scaffold `~/.config/wallrus/hud.css` for WM ricing.
- `wallrus interact` — Toggle full Interactive Spotlight Mode (`WASD` move, drag orbit, scroll zoom, `[p]` parallax slider, `[r]` reset, `Esc` pin).
- `wallrus send <name> '<json>'` — Push a live event/parameter update into `ctx.onEvent` without reloading.

## Built-in ES Module Imports (Offline, Zero-Install)
```js
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { Water } from 'three/addons/objects/Water.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
```

## Standardized Scene Module Exports
Wallrus automatically manages **3D spherical depth parallax** around `controls.target` when pinned, **damped OrbitControls + WASD/Q/E camera flight** in Interactive Mode, camera pose persistence, and near/far frustum safety. Set `camera.position` and `controls.target` in `setup(ctx)` and leave camera movement to the engine!

```js
import * as THREE from 'three';

export const meta = {
  title: 'Scene Title',
  // Avoid reserving W/A/S/D/Q/E/R/P so Interactive Mode navigation keys stay free:
  controls: [
    { key: '1', label: 'Dawn' },
    { key: '2', label: 'Midnight Aurora' },
    { key: 'Space', label: 'Pulse' },
  ],
};

export function setup(ctx) {
  ctx.camera.position.set(0, 4, 14);
  ctx.controls.target.set(0, 1, 0);
  ctx.controls.update();

  // Optional post-processing bloom:
  // const bloom = ctx.enableBloom({ strength: 0.50, radius: 0.42, threshold: 0.75 });
  //
  // Procedural noise helpers (seeded, fast, zero external deps):
  // ctx.noise.noise2D(x, y)       -> [-1, 1]
  // ctx.noise.noise3D(x, y, z)    -> [-1, 1]
  // ctx.noise.fbm2D(x, y, octaves, lacunarity, gain) -> [-1, 1]
  // ctx.noise.ridged2D(x, y, octaves) -> [0, 1]
  //
  // Interactivity hooks:
  // ctx.onKey((key, event) => { ... });
  // ctx.onClick(({ raycaster, ndc, pointerEvent }) => { ... });
  // ctx.onEvent((name, payload) => { ... });
  // ctx.toast('Preset: Midnight Aurora');
}

export function tick(ctx) {
  // ctx.dt           -> clamped delta time in seconds (<= 0.05)
  // ctx.elapsed      -> total seconds since scene started
  // ctx.interactive  -> boolean (true in Interactive Spotlight Mode)
  // ctx.pointer      -> { x, y, nx, ny, smoothX, smoothY, vx, vy, down }
  // ctx.system       -> { cpu_load, mem_percent, hour, minute, second, day_progress, is_night }
}
```
"#;

pub const DEFAULT_FALLBACK_SCENE_JS: &str = r#"import * as THREE from 'three';

export const meta = {
  title: 'Wallrus Idle Grid',
  controls: [{ key: 'Space', label: 'Wave Pulse' }]
};

let mesh, geom, baseZ, pulse = 0;

export function setup(ctx) {
  ctx.scene.background = new THREE.Color(0x060a14);
  ctx.scene.fog = new THREE.FogExp2(0x060a14, 0.045);
  ctx.camera.position.set(0, 5.5, 11);
  ctx.controls.target.set(0, 0, -2);
  ctx.controls.update();

  geom = new THREE.PlaneGeometry(36, 26, 90, 65);
  geom.rotateX(-Math.PI / 2);
  const pos = geom.attributes.position;
  baseZ = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    baseZ[i] = ctx.noise.fbm2D(pos.getX(i) * 0.14, pos.getZ(i) * 0.14, 4) * 1.4;
  }

  const mat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.35,
    wireframe: true,
    transparent: true,
    opacity: 0.72,
  });
  mesh = new THREE.Mesh(geom, mat);
  ctx.scene.add(mesh);

  const dir = new THREE.DirectionalLight(0xe0f2fe, 2.0);
  dir.position.set(4, 10, 6);
  ctx.scene.add(dir, new THREE.AmbientLight(0x1e293b, 1.5));

  ctx.enableBloom({ strength: 0.5, radius: 0.4, threshold: 0.2 });
  ctx.onKey((k) => { if (k === ' ') pulse = 1.0; });
}

export function tick(ctx) {
  pulse = Math.max(0, pulse - ctx.dt * 1.2);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const d = Math.hypot(x - ctx.pointer.smoothX * 8, z + ctx.pointer.smoothY * 5);
    const ripple = Math.sin(d * 1.4 - ctx.elapsed * 3.0) * Math.exp(-d * 0.18) * (0.45 + pulse * 1.4);
    pos.setY(i, baseZ[i] + Math.sin(x * 0.3 + ctx.elapsed * 0.8) * 0.25 + ripple);
  }
  pos.needsUpdate = true;
}
"#;

pub const STARTER_TEMPLATE_JS: &str = r#"import * as THREE from 'three';

export const meta = {
  title: 'Starter Crystal',
  controls: [
    { key: '1', label: 'Cyan' },
    { key: '2', label: 'Amber' },
    { key: 'Space', label: 'Spin Boost' },
  ],
};

let crystal, ring, boost = 0;

export function setup(ctx) {
  ctx.scene.background = new THREE.Color(0x070b16);
  ctx.camera.position.set(0, 1.4, 5.2);
  ctx.controls.target.set(0, 0, 0);
  ctx.controls.update();

  const mat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.35,
    roughness: 0.18,
    metalness: 0.2,
    flatShading: true,
  });
  crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.25, 1), mat);
  ctx.scene.add(crystal);

  ring = new THREE.Mesh(
    new THREE.TorusGeometry(2.1, 0.025, 16, 120),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc })
  );
  ring.rotation.x = Math.PI * 0.38;
  ctx.scene.add(ring);

  const keyLight = new THREE.DirectionalLight(0xffffff, 2.6);
  keyLight.position.set(4, 6, 5);
  ctx.scene.add(keyLight, new THREE.AmbientLight(0x1e293b, 1.4));

  ctx.enableBloom({ strength: 0.55, radius: 0.45, threshold: 0.4 });

  ctx.onKey((key) => {
    if (key === '1') { crystal.material.color.setHex(0x38bdf8); ctx.toast('Palette: Cyan'); }
    if (key === '2') { crystal.material.color.setHex(0xf59e0b); ctx.toast('Palette: Amber'); }
    if (key === ' ') { boost = 4.0; ctx.toast('Spin Boost!'); }
  });
}

export function tick(ctx) {
  boost = Math.max(0, boost - ctx.dt * 2.5);
  crystal.rotation.y += ctx.dt * (0.45 + boost);
  crystal.rotation.x = ctx.pointer.smoothY * 0.35;
  ring.rotation.z -= ctx.dt * 0.25;
}
"#;
