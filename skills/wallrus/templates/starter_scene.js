import * as THREE from 'three';

export const meta = {
  title: 'Wallrus Starter Scene',
  category: 'Abstract & Shaders',
  description: 'Minimal procedural Three.js starter wallpaper with bloom, noise, presets, and 3D parallax.',
  controls: [
    { key: '1', label: 'Solar Amber' },
    { key: '2', label: 'Glacial Cyan' },
    { key: 'Space', label: 'Pulse' },
  ],
};

export function setup(ctx) {
  const { scene, camera, controls, noise } = ctx;

  // Frame initial camera & orbit pivot (Wallrus automatically adds 3D cursor parallax + Orbit + WASD!)
  camera.position.set(0, 6.5, 18);
  controls.target.set(0, 1.5, 0);
  controls.update();

  scene.background = new THREE.Color(0x060913);
  scene.fog = new THREE.FogExp2(0x060913, 0.028);

  const bloom = ctx.enableBloom({ strength: 0.45, radius: 0.42, threshold: 0.68 });

  const ambient = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.85);
  const keyLight = new THREE.DirectionalLight(0xfef3c7, 2.2);
  keyLight.position.set(8, 14, 10);
  scene.add(ambient, keyLight);

  // Instanced procedural pillars driven by built-in ridged noise
  const grid = 22;
  const count = grid * grid;
  const geom = new THREE.BoxGeometry(0.62, 1.0, 0.62);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.32,
    metalness: 0.55,
    emissive: 0x78350f,
    emissiveIntensity: 0.35,
  });
  const mesh = new THREE.InstancedMesh(geom, mat, count);
  scene.add(mesh);

  const dummy = new THREE.Object3D();
  let pulse = 0;

  ctx.onKey((key) => {
    if (key === '1') {
      mat.color.setHex(0xf59e0b);
      mat.emissive.setHex(0x78350f);
      ctx.toast('preset: solar amber');
    } else if (key === '2') {
      mat.color.setHex(0x38bdf8);
      mat.emissive.setHex(0x0c4a6e);
      ctx.toast('preset: glacial cyan');
    } else if (key === ' ') {
      pulse = 1.0;
      ctx.toast('wave pulse');
    }
  });

  ctx.onClick(({ raycaster }) => {
    if (raycaster.intersectObject(mesh).length > 0) {
      pulse = 1.0;
    }
  });

  ctx.onTick(({ dt, elapsed, pointer }) => {
    pulse = Math.max(0, pulse - dt * 1.4);
    bloom.strength = 0.42 + pulse * 0.35;

    let idx = 0;
    const half = (grid - 1) * 0.5;
    for (let gx = 0; gx < grid; gx++) {
      for (let gz = 0; gz < grid; gz++) {
        const x = (gx - half) * 0.88;
        const z = (gz - half) * 0.88;
        const dist = Math.hypot(x - pointer.smoothX * 4.0, z + pointer.smoothY * 4.0);
        const wave = Math.sin(dist * 0.75 - elapsed * 2.2) * (0.45 + pulse * 1.4);
        const ridge = noise.ridged2D(x * 0.14 + elapsed * 0.12, z * 0.14, 4);
        const h = Math.max(0.25, 0.8 + ridge * 3.4 + wave);

        dummy.position.set(x, h * 0.5 - 1.2, z);
        dummy.scale.set(1, h, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(idx++, dummy.matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
}
