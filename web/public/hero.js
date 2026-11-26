import * as THREE from 'three';
const canvas = document.getElementById('hero-canvas');
if (canvas) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100);
  camera.position.set(0, 2.2, 9);
  // undulating dot-grid "sea"
  const N = 90, S = 0.28, pos = new Float32Array(N * N * 3);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const k = (i * N + j) * 3; pos[k] = (i - N / 2) * S; pos[k + 2] = (j - N / 2) * S;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ size: 0.035, transparent: true, opacity: 0.55 });
  const pts = new THREE.Points(geo, mat);
  scene.add(pts);
  const mouse = { x: 0, y: 0 };
  addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; });
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(canvas); resize();
  const theme = () => mat.color.set(document.documentElement.classList.contains('dark') ? 0xe4e4e7 : 0x111111);
  new MutationObserver(theme).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] }); theme();
  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(canvas);
  const p = geo.attributes.position;
  const tick = t => {
    requestAnimationFrame(tick);
    if (!visible) return;
    const s = reduce ? 0 : t * 0.0006;
    for (let i = 0; i < N * N; i++) {
      const x = p.array[i * 3], z = p.array[i * 3 + 2];
      p.array[i * 3 + 1] = Math.sin(x * 0.6 + s) * 0.35 + Math.cos(z * 0.5 + s * 1.3) * 0.35;
    }
    p.needsUpdate = true;
    camera.position.x += (mouse.x * 2 - camera.position.x) * 0.04;
    camera.position.y += (2.2 - mouse.y * 1.2 - camera.position.y) * 0.04;
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
  };
  requestAnimationFrame(tick);
}
