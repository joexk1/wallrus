# Wallrus Agent Scene Recipes & Best Practices

Copy-pasteable building blocks for coding agents generating zero-asset Three.js wallpapers.

---

## 1. Procedural Heightmap Terrain (`noise.ridged2D` + Vertex Colors)

```js
const geo = new THREE.PlaneGeometry(140, 140, 200, 200);
geo.rotateX(-Math.PI / 2);
const pos = geo.attributes.position;
for (let i = 0; i < pos.count; i++) {
  const x = pos.getX(i), z = pos.getZ(i);
  const h = ctx.noise.ridged2D(x * 0.045, z * 0.045, 5) * 18.0
          + ctx.noise.fbm2D(x * 0.12, z * 0.12, 3) * 1.6;
  pos.setY(i, h);
}
geo.computeVertexNormals();
```

---

## 2. Custom GLSL Sky / Atmospheric Shader Dome

```js
const skyGeo = new THREE.SphereGeometry(450, 32, 24);
const skyUniforms = {
  uTime: { value: 0 },
  uTop: { value: new THREE.Color(0x050816) },
  uBottom: { value: new THREE.Color(0x1e293b) },
};
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: skyUniforms,
  vertexShader: `
    varying vec3 vWorldPos;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: `
    uniform vec3 uTop;
    uniform vec3 uBottom;
    varying vec3 vWorldPos;
    void main() {
      float h = clamp(normalize(vWorldPos).y * 0.85 + 0.15, 0.0, 1.0);
      gl_FragColor = vec4(mix(uBottom, uTop, smoothstep(0.0, 1.0, h)), 1.0);
    }
  `,
});
scene.add(new THREE.Mesh(skyGeo, skyMat));
```

---

## 3. High-FPS Foreground Depth Layers (Maximizing 3D Parallax!)

Wallrus orbits the camera around a window-pivot `1.42x` behind the foreground focal subject. To make 3D cursor parallax look extraordinary:

1. Place **3 distinct depth planes** relative to `controls.target`:
   - **Near foreground (`0.35x .. 0.65x` camera distance)**: floating lanterns, snow/dust motes, pine silhouettes, rocky outcrops, or holographic rings.
   - **Hero mid-ground (`1.0x` at `controls.target`)**: main architectural structure, cabin, black hole, crystal, or sculpture.
   - **Deep background (`3x .. 15x`)**: mountain silhouettes, nebula shaders, starfields, or distant skyline towers.
2. **Never overwrite `camera.position` or `camera.quaternion` inside `ctx.onTick`** — let Wallrus's built-in 3D camera rig drive smooth cursor parallax while pinned, damped `OrbitControls` + `WASD`/`Q`/`E` flight in Interactive Mode (`Ctrl+Alt+I` on Linux, `⌃⌥I` on macOS), and persistent camera pinning (`Esc`).

---

## 4. Reacting to Real System Metrics (`ctx.system`)

`ctx.system` updates automatically once per second:
- `system.cpu_load` (`0.0 .. 16.0+`): subtly accelerate particle streams or shader energy under heavy compile/workload.
- `system.mem_percent` (`0.0 .. 100.0`): modulate ambient density or ring radius.
- `system.day_progress` (`0.0 .. 1.0`) & `system.is_night` (`boolean`): offer a dynamic time-of-day preset alongside manual `[1]`..`[4]` lighting presets.

---

## 5. Scene-Level HUD Ricing (`meta.hud` & `ctx.hud`)

```js
export const meta = {
  title: 'Tokyo Midnight',
  hud: {
    position: 'bottom',      // bottom | top | bottom-left | top-right | bar | hidden
    theme: 'tokyo-night',    // default | catppuccin | tokyo-night | gruvbox | nord | rose-pine | kanagawa | transparent
  },
  controls: [
    { key: '1', label: 'Neon Rain' },
    { key: '2', label: 'Cyber Dawn' },
  ],
};
```
