// Frosted Glass Garden — plants pressed behind hammered, wire-reinforced frosted glass.
// The window is a still object in the world, rendered through Wallrus' own camera (parallax,
// drag-orbit, WASD all work). Everything on the pane - frost, glare, wire - is attached to the
// glass, and the orbit pivot sits inside the garden, so the pane and the leaves pressed
// against it move together while deeper foliage lags behind.
// Leaves render offscreen (colour + linear depth in alpha); the glass pass refracts them
// through a baked hammered-glass normal map with smooth depth-of-field.
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

export const meta = {
  title: 'Frosted Glass Garden',
  category: 'Nature & Water',
  author: 'Joe',
  description: 'Swaying plants behind hammered, wire-reinforced frosted glass, with dappled sun.',
  controls: [
    { key: '1', label: 'More frost' },
    { key: '2', label: 'Less frost' },
    { key: 'G', label: 'Toggle wire mesh' },
  ],
};

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(73129);
const R = (a, b) => a + (b - a) * rnd();
const DEPTH_SCALE = 30;
const EYE_Z = 5;          // viewer distance from the glass
const FOV = 42;
const PIVOT_Z = -2;       // orbit pivot for Interactive Mode
const HEAD_RANGE_X = 0.45; // how far the viewer's head slides at the screen edges (pinned)
const HEAD_RANGE_Y = 0.28;
const PANE_HY = EYE_Z * Math.tan((FOV / 2) * Math.PI / 180);
const PANE_HX = PANE_HY * 16 / 9;

// ---------- baked, tileable hammered-glass normal map ----------
function bakeGlass(N = 512) {
  const rng = mulberry32(991);
  function layer(cells, k) {
    const pts = new Float32Array(cells * cells * 2);
    for (let i = 0; i < pts.length; i++) pts[i] = 0.12 + rng() * 0.76;
    const out = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = (x / N) * cells, fy = (y / N) * cells;
      const ix = Math.floor(fx), iy = Math.floor(fy);
      let acc = 0;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const cx = ix + ox, cy = iy + oy;
        const wx = ((cx % cells) + cells) % cells, wy = ((cy % cells) + cells) % cells;
        const j = (wy * cells + wx) * 2;
        const dx = cx + pts[j] - fx, dy = cy + pts[j + 1] - fy;
        acc += Math.exp(-k * Math.sqrt(dx * dx + dy * dy));
      }
      const d = -Math.log(acc) / k; // smooth F1
      out[y * N + x] = -d * d;      // soft dimples
    }
    return out;
  }
  const a = layer(26, 9), b = layer(61, 7), c = layer(9, 6);
  const h = new Float32Array(N * N);
  for (let i = 0; i < h.length; i++) h[i] = a[i] + b[i] * 0.22 + c[i] * 0.35;
  const data = new Uint8Array(N * N * 4);
  const s = 2.2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const xm = h[y * N + ((x - 1 + N) % N)], xp = h[y * N + ((x + 1) % N)];
    const ym = h[((y - 1 + N) % N) * N + x], yp = h[((y + 1) % N) * N + x];
    let nx = (xm - xp) * s, ny = (ym - yp) * s, nz = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l;
    const i = (y * N + x) * 4;
    data[i] = (nx * 0.5 + 0.5) * 255;
    data[i + 1] = (ny * 0.5 + 0.5) * 255;
    data[i + 2] = Math.min(255, Math.max(0, (h[y * N + x] + 0.6) * 200));
    data[i + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function leafGeometry() {
  // rounded ovate leaf, base at the origin, pointing +y, with a midrib fold and curled rim
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(0.34, 0.05, 0.42, 0.55, 0.2, 0.85);
  s.quadraticCurveTo(0.08, 0.98, 0, 1.0);
  s.quadraticCurveTo(-0.08, 0.98, -0.2, 0.85);
  s.bezierCurveTo(-0.42, 0.55, -0.34, 0.05, 0, 0);
  const g = new THREE.ShapeGeometry(s, 14);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    p.setZ(i, -Math.abs(x) * 0.22 - x * x * 0.9 + y * y * 0.12);
  }
  g.computeVertexNormals();
  return g;
}

export function setup(ctx) {
  const { renderer, camera, controls } = ctx;
  camera.fov = FOV;
  camera.near = 0.1;
  camera.far = 90;
  camera.position.set(0, 0, EYE_Z);
  camera.updateProjectionMatrix();
  controls.target.set(0, 0, PIVOT_Z);
  controls.update();
  ctx.scene.background = new THREE.Color(0x0b1a0d);

  // ================= garden (offscreen) =================
  const garden = new THREE.Scene();
  const fogCol = new THREE.Color().setRGB(0.012, 0.045, 0.014, THREE.LinearSRGBColorSpace);
  garden.fog = new THREE.FogExp2(fogCol, 0.06);
  const uTime = { value: 0 };


  const bg = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 48),
    new THREE.ShaderMaterial({
      uniforms: { time: uTime },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `
        varying vec2 vUv; uniform float time;
        void main(){
          vec3 deep = vec3(0.006,0.024,0.008);
          vec3 mid  = vec3(0.030,0.085,0.022);
          vec3 sun  = vec3(0.55,0.55,0.22);
          float g = smoothstep(0.2,0.9,vUv.y*0.65+vUv.x*0.35);
          vec3 c = mix(deep, mid, g);
          float s = exp(-pow(distance(vUv, vec2(0.64+0.01*sin(time*0.05),0.62)),2.)*45.);
          c += sun*s*0.8;
          gl_FragColor = vec4(c, 1.0);
        }`,
    })
  );
  bg.position.z = -18;
  garden.add(bg);

  garden.add(new THREE.HemisphereLight(0xd8f0a8, 0x081406, 0.55));
  const sunLight = new THREE.DirectionalLight(0xfff0c8, 4.2);
  sunLight.position.set(4, 5, 3);
  garden.add(sunLight);
  const back = new THREE.DirectionalLight(0xb8e070, 1.4);
  back.position.set(2, 3, -6);
  garden.add(back);

  // ---------- foliage: shared wind so stems and leaves bend together ----------
  const WIND = `
    vec3 windAt(vec3 p, float f){
      float t = time;
      vec3 w = vec3(sin(t*0.62 + p.x*0.45 + p.y*0.3)*0.65 + sin(t*1.37 + p.y*1.2 + p.x*0.4)*0.25,
                    sin(t*0.47 + p.x*0.7)*0.32 + sin(t*1.1 + p.x*1.6)*0.12, 0.);
      return w * 0.045 * f;
    }`;
  function foliageMaterial(color, instanced) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.48, metalness: 0, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.time = uTime;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
          attribute float aFlex; varying vec3 vWp; uniform float time; ${WIND}`)
        .replace('#include <project_vertex>', instanced ? `
          vec4 wp4 = modelMatrix * instanceMatrix * vec4(transformed, 1.);
          wp4.xyz += windAt((modelMatrix * instanceMatrix[3]).xyz, aFlex);
          vWp = wp4.xyz;
          vec4 mvPosition = viewMatrix * wp4;
          gl_Position = projectionMatrix * mvPosition;` : `
          vec4 wp4 = modelMatrix * vec4(transformed, 1.);
          wp4.xyz += windAt(wp4.xyz, aFlex);
          vWp = wp4.xyz;
          vec4 mvPosition = viewMatrix * wp4;
          gl_Position = projectionMatrix * mvPosition;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vWp; uniform float time;
          float hh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
          float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
            return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }`)
        .replace('#include <opaque_fragment>', `
          vec2 dp = vWp.xy*0.4 + vWp.z*0.15 + vec2(time*0.03, -time*0.018);
          float dap = smoothstep(0.3, 0.8, vn(dp)*0.65 + vn(dp*2.3+4.)*0.35);
          outgoingLight *= 0.5 + 1.0*dap;
          outgoingLight += diffuseColor.rgb * (gl_FrontFacing ? 0.04 : 0.14) * (0.5 + dap);
          #include <opaque_fragment>`)
        .replace('#include <fog_fragment>', `#include <fog_fragment>
          gl_FragColor.a = vViewPosition.z / ${DEPTH_SCALE.toFixed(1)};`);
    };
    return m;
  }

  // ---------- shrub growth: branches -> twigs -> rosettes of rounded leaves ----------
  const leaves = [];   // {pos, quat, s, flex, ph, amp, col}
  const stems = [];    // {pts, r, flex0, len}
  const YOUNG = ['#9fcd52', '#8cc24a', '#b0d45e', '#7fb843'];
  const MATURE = ['#4c8f2c', '#3f7f26', '#5a9a33', '#356f20', '#6aa63a'];
  const SUN = ['#c9c45a', '#bcc65a'];
  const up = new THREE.Vector3(0, 0, 1);
  const tmpQ = new THREE.Quaternion(), tmpQ2 = new THREE.Quaternion();

  function addLeaf(base, ang, pitch, roll, s, flex, kind, plant) {
    if (leaves.length > 7000) return;
    const q = new THREE.Quaternion().setFromAxisAngle(up, ang - Math.PI / 2);
    q.multiply(tmpQ.setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitch));
    q.multiply(tmpQ2.setFromAxisAngle(new THREE.Vector3(0, 1, 0), roll));
    const pool = kind === 'young' ? YOUNG : (rnd() < 0.07 ? SUN : MATURE);
    const shade = kind === 'young' ? R(0.95, 1.2) : kind === 'inner' ? R(0.35, 0.6) : R(0.6, 0.95);
    const col = new THREE.Color(pool[Math.floor(rnd() * pool.length)]).multiplyScalar(shade * plant.tone);
    const pos = base.clone();
    if (pos.z > -0.05) pos.z = -0.05;
    leaves.push({ pos, q, s, flex, ph: R(0, 100), amp: R(0.05, 0.14) * plant.calm, col });
  }

  function grow(start, dir, len, level, flex0, plant) {
    const step = 0.05 * plant.scale;
    const n = Math.max(3, Math.floor(len / step));
    const pts = [start.clone()];
    const p = start.clone(), d = dir.clone().normalize();
    let bend = R(-0.5, 0.5);
    let side = rnd() < 0.5 ? 1 : -1;
    for (let i = 1; i <= n; i++) {
      bend += R(-0.25, 0.25); bend *= 0.9;
      d.applyAxisAngle(up, bend * 0.06);
      d.z += R(-0.04, 0.04) + (plant.z - p.z) * 0.02;   // stay near the plant's depth shell
      d.normalize();
      p.addScaledVector(d, step);
      if (p.z > -0.06) { p.z = -0.06; d.z = Math.min(d.z, 0); }
      pts.push(p.clone());
      const t = i / n;
      const flex = flex0 + i * step;
      // alternate leaves along the twig (smaller, shadier toward the inside)
      if (level >= 1 && t > 0.25 && i % 3 === 0) {
        side = -side;
        const a = Math.atan2(d.y, d.x) + side * R(0.6, 1.1);
        addLeaf(p, a, R(-0.5, 0.5), R(-0.5, 0.5), plant.leaf * R(0.75, 1.0) * (1.1 - 0.3 * t), flex,
          level === 1 && t < 0.6 ? 'inner' : 'mature', plant);
      }
      // side branches
      if (level < 3 && t > 0.15 && t < 0.85 && rnd() < (level === 0 ? 0.07 : 0.05)) {
        const nd = d.clone().applyAxisAngle(up, (rnd() < 0.5 ? 1 : -1) * R(0.45, 0.95));
        grow(p, nd, len * R(0.35, 0.6), level + 1, flex, plant);
      }
    }
    stems.push({ pts, r: 0.009 * plant.scale * (level === 0 ? 1.6 : 1), flex0, len: n * step });
    // terminal rosette: a fan of rounded leaves radiating from the tip
    if (level >= 1 || len < 1.2) {
      const k = Math.floor(R(5, 9));
      const a0 = Math.atan2(d.y, d.x);
      const flex = flex0 + n * step;
      for (let j = 0; j < k; j++) {
        const a = a0 + (j / (k - 1) - 0.5) * R(2.6, 3.6) + R(-0.15, 0.15);
        addLeaf(p, a, R(-0.15, 0.55), R(-0.35, 0.35), plant.leaf * R(0.85, 1.15), flex, j % 3 === 0 ? 'mature' : 'young', plant);
      }
      // a couple of tiny new leaves at the very tip
      addLeaf(p, a0 + R(-0.3, 0.3), 0.3, 0, plant.leaf * 0.5, flex, 'young', plant);
    }
  }

  function shrub(o) {
    const plant = { z: o.z, scale: o.scale, leaf: o.leaf, tone: o.tone, calm: o.calm ?? 1 };
    for (let i = 0; i < o.branches; i++) {
      const s = new THREE.Vector3(o.x + R(-o.spread, o.spread), o.y + R(-0.3, 0.3), o.z + R(-0.4, 0.4) * o.scale);
      const ang = o.ang + R(-o.fan, o.fan);
      const d = new THREE.Vector3(Math.cos(ang), Math.sin(ang), R(-0.05, 0.05));
      grow(s, d, o.len * R(0.7, 1.15), 0, 0.3, plant);
    }
  }

  // deep backdrop shrubs (dark, big) -> mid shrubs -> the one pressed against the glass
  shrub({ x: 6, y: -6, z: -10, branches: 12, len: 11, ang: 2.0, fan: 0.7, spread: 4, scale: 3.0, leaf: 0.85, tone: 0.55 });
  shrub({ x: -4, y: -7, z: -9, branches: 6, len: 9, ang: 1.4, fan: 0.5, spread: 3, scale: 2.8, leaf: 0.8, tone: 0.5 });
  shrub({ x: 5.5, y: 4.5, z: -6, branches: 6, len: 5.5, ang: 3.6, fan: 0.5, spread: 2, scale: 1.9, leaf: 0.55, tone: 0.7 });
  shrub({ x: 4.5, y: -4, z: -3.5, branches: 9, len: 6, ang: 2.1, fan: 0.55, spread: 2, scale: 1.5, leaf: 0.42, tone: 0.8 });
  shrub({ x: 3.2, y: -2.8, z: -1.2, branches: 8, len: 4.2, ang: 2.2, fan: 0.6, spread: 1.2, scale: 1.0, leaf: 0.27, tone: 1.0, calm: 0.8 });
  shrub({ x: 1.0, y: -3.0, z: -0.35, branches: 5, len: 2.8, ang: 1.95, fan: 0.6, spread: 1.2, scale: 0.8, leaf: 0.24, tone: 1.05, calm: 0.4 });

  // stems: one merged tube mesh, flex grows along each branch so tips sway more
  const tubes = [];
  for (const st of stems) {
    if (st.pts.length < 2) continue;
    const curve = new THREE.CatmullRomCurve3(st.pts);
    const g = new THREE.TubeGeometry(curve, Math.min(40, st.pts.length), st.r, 4, false);
    const uv = g.attributes.uv;
    const fl = new Float32Array(uv.count);
    for (let i = 0; i < uv.count; i++) fl[i] = st.flex0 + uv.getX(i) * st.len;
    g.setAttribute('aFlex', new THREE.BufferAttribute(fl, 1));
    g.deleteAttribute('uv');
    tubes.push(g);
  }
  const stemMesh = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(tubes), foliageMaterial(0x2a3a16, false));
  stemMesh.frustumCulled = false;
  garden.add(stemMesh);

  const leafGeo = leafGeometry();
  const flexAttr = new Float32Array(leaves.length);
  leaves.forEach((l, i) => (flexAttr[i] = l.flex));
  leafGeo.setAttribute('aFlex', new THREE.InstancedBufferAttribute(flexAttr, 1));
  const leafMesh = new THREE.InstancedMesh(leafGeo, foliageMaterial(0xffffff, true), leaves.length);
  leafMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  leafMesh.frustumCulled = false;
  leaves.forEach((l, i) => leafMesh.setColorAt(i, l.col));
  garden.add(leafMesh);

  const m4 = new THREE.Matrix4(), fq = new THREE.Quaternion(), fe = new THREE.Euler(), sc = new THREE.Vector3();
  function poseLeaves(t) {
    for (let i = 0; i < leaves.length; i++) {
      const l = leaves[i];
      const gust = Math.sin(t * 0.3 + l.pos.x * 0.35 - l.pos.y * 0.2) * 0.5 + 0.5;
      const w = (Math.sin(t * 1.1 + l.ph) + 0.35 * Math.sin(t * 2.3 + l.ph * 1.7)) * l.amp * (0.4 + gust);
      fe.set(w, w * 0.6, w * 0.35);           // flutter about the leaf's own base
      fq.copy(l.q).multiply(tmpQ.setFromEuler(fe));
      sc.set(l.s, l.s, l.s);
      leafMesh.setMatrixAt(i, m4.compose(l.pos, fq, sc));
    }
    leafMesh.instanceMatrix.needsUpdate = true;
  }

  // ================= render target =================
  const rt = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
  });
  const size = new THREE.Vector2();
  const glassTex = bakeGlass(512);

  // ================= glass: a real pane in the world at z = 0 =================
  const glassMat = new THREE.ShaderMaterial({
    uniforms: {
      tLeaf: { value: rt.texture },
      tGlass: { value: glassTex },
      res: { value: new THREE.Vector2(1, 1) },
      paneHalf: { value: new THREE.Vector2(PANE_HX, PANE_HY) },
      camPos: { value: new THREE.Vector3() },
      eyeProj: { value: new THREE.Matrix4() },
      eyeView: { value: new THREE.Matrix4() },
      time: uTime,
      frost: { value: 1 },
      grid: { value: 1 },
    },
    vertexShader: `
      uniform mat4 eyeProj, eyeView;
      varying vec3 vW; varying float vViewZ;
      void main(){
        vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz;
        vec4 mv = eyeView*w; vViewZ = -mv.z;
        gl_Position = eyeProj*mv;
      }`,
    fragmentShader: `
      uniform sampler2D tLeaf, tGlass; uniform vec2 res, paneHalf; uniform vec3 camPos; uniform float time, frost, grid;
      varying vec3 vW; varying float vViewZ;
      float hh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }
      const float DS = ${DEPTH_SCALE.toFixed(1)};

      // one family of parallel wires: returns coverage, writes shaded colour
      // d = signed distance across the wire (world units), a = coordinate along it
      vec4 wireLayer(float d, float a, float fwd, vec3 L, vec3 V, float glare){
        float r = 0.0042;
        float t = clamp(d / r, -1., 1.);
        vec3 n = normalize(vec3(t, 0., sqrt(max(1. - t*t, 0.))));
        float diff = max(dot(n, L), 0.);
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(n, H), 0.), 40.);
        // twisted strand: diagonal grooves along the wire
        float twist = 0.72 + 0.28 * sin((a * 180. + t * 2.2) * 1.0);
        vec3 steel = vec3(0.10, 0.11, 0.10) + vec3(0.32, 0.34, 0.31) * diff * twist
                   + vec3(1.0, 0.97, 0.88) * spec * (0.45 + 1.6 * glare) * twist;
        float aa = fwd * 0.9 + 1e-5;
        float cov = 1. - smoothstep(r - aa, r + aa, abs(d));
        return vec4(steel, cov);
      }

      void main(){
        vec2 suv = gl_FragCoord.xy/res;
        vec2 p = vW.xy;
        vec2 pu = p/(2.*paneHalf) + 0.5;
        vec4 gt = texture2D(tGlass, p*0.38);
        vec3 N = normalize(vec3(gt.xy*2.-1., 1.));
        float gh = gt.z;
        vec3 V = normalize(camPos - vW);

        // sun hotspot on the pane
        vec2 gc = vec2(0.80, 0.88);
        vec2 dg = (pu-gc)*vec2(paneHalf.x/paneHalf.y, 1.);
        float glare = exp(-dot(dg,dg)*16.);
        float halo = exp(-dot(dg,dg)*3.5);

        float cond = vn(p*0.7 + vec2(0., time*0.004))*0.6 + vn(p*1.9 + 3.)*0.4;
        float fx = 1. - smoothstep(0.02, 0.5, pu.x + (1.-pu.y)*0.12 + (cond-0.5)*0.12);
        float fr = clamp((0.10 + 0.75*fx + (cond-0.5)*0.22 + glare*0.55) * frost, 0., 1.3);

        vec2 refr = N.xy * (0.018 + 0.012*fr);
        vec2 uv = suv + refr;

        // smooth DOF from blurred depth mips (depth measured from this glass fragment)
        float dSharp = textureLod(tLeaf, uv, 1.5).a * DS;
        float dSoft  = textureLod(tLeaf, uv, 4.5).a * DS;
        float behind = max(min(dSharp, dSoft) - vViewZ, 0.);
        float lod = clamp(1.0 + fr*2.6 + smoothstep(0.2, 7., behind)*3.0, 0.9, 6.8);

        float rad = exp2(lod) / res.y * 0.75;
        vec3 col = vec3(0.);
        for (int i = 0; i < 8; i++) {
          float fi = float(i);
          float r = sqrt((fi + 0.5) / 8.) * rad;
          float a = fi * 2.39996;
          col += textureLod(tLeaf, uv + vec2(cos(a), sin(a))*r, lod).rgb;
        }
        col /= 8.;
        col.r = mix(col.r, textureLod(tLeaf, uv + refr*0.35, lod).r, 0.6);

        vec3 milkDark = vec3(0.07,0.13,0.07), milkLight = vec3(0.62,0.67,0.58);
        vec3 milk = mix(milkDark, milkLight, clamp(smoothstep(0.1, 1.0, pu.y*0.55 + (1.-pu.x)*0.65 + (cond-0.5)*0.3) + glare, 0., 1.));
        col = mix(col, milk, clamp(fr*0.58, 0., 0.85));

        vec3 L = normalize(vec3(0.5, 0.6, 1.0));
        float sp = pow(max(dot(reflect(-L, N), V), 0.), 10.);
        float rim = smoothstep(0.35, 0.95, gh);
        col += vec3(1.0,0.96,0.82) * (glare*0.5 + glare*sp*0.7 + halo*0.05);
        col += vec3(0.85,0.92,0.85) * (sp*0.05 + rim*0.025) * (0.3 + fr + glare*2.);

        if (grid > 0.5) {
          // welded wire mesh embedded mid-pane, seen through the hammered surface
          const float S = 0.15;
          vec2 q = p + N.xy*0.0035;
          // slight wander so it doesn't look CAD-perfect
          q.x += sin(q.y*1.7 + 1.3)*0.004;
          q.y += sin(q.x*1.3 + 0.4)*0.004;
          vec2 cell = floor(q/S + 0.5);
          vec2 d = q - cell*S;
          vec2 fw = fwidth(q);
          vec3 Lw = normalize(vec3(0.55, 0.6, 0.7));
          vec4 vx = wireLayer(d.x, q.y, fw.x, Lw, V, glare);                        // vertical wires
          vec4 hy = wireLayer(d.y, q.x, fw.y, vec3(Lw.y, Lw.x, Lw.z), V, glare); // horizontal wires
          // soft shadow the wire throws into the frosted scatter (light from top-right)
          vec2 sd = d + vec2(0.006, 0.007);
          float sh = max(1. - smoothstep(0.004, 0.014, abs(sd.x)), 1. - smoothstep(0.004, 0.014, abs(sd.y)));
          col *= 1. - sh*0.22*(0.6 + fr);
          // horizontal sits behind vertical at crossings; welds bulge at junctions
          col = mix(col, hy.rgb, hy.a*0.92);
          col = mix(col, vx.rgb, vx.a*0.92);
          float jd = length(d);
          float weld = 1. - smoothstep(0.0058 - fw.x, 0.0058 + fw.x, jd);
          vec3 jn = normalize(vec3(d / 0.0058, 0.6));
          float jsp = pow(max(dot(jn, normalize(Lw + V)), 0.), 30.);
          col = mix(col, vec3(0.12,0.13,0.12) + vec3(0.3)*max(dot(jn,Lw),0.) + vec3(1.,.97,.88)*jsp*(0.5+1.5*glare), weld*0.95);
          // frost veils the wire a touch where the glass is milkiest
          col = mix(col, milk, (vx.a + hy.a) * fr * 0.18);
        }

        col *= 0.80 + 0.20*smoothstep(1.3, 0.25, length((suv-0.5)*vec2(1.5,1.)));
        col += (hh(gl_FragCoord.xy + fract(time)*91.7) - 0.5) * 0.012;
        gl_FragColor = vec4(max(col, 0.), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(60, 36), glassMat);
  glass.frustumCulled = false;
  ctx.scene.add(glass);

  let frostTarget = 1, shown = 1;
  ctx.onKey((k) => {
    if (k === '1') { frostTarget = Math.min(1.6, frostTarget + 0.15); ctx.toast?.(`Frost ${frostTarget.toFixed(2)}`); }
    if (k === '2') { frostTarget = Math.max(0.15, frostTarget - 0.15); ctx.toast?.(`Frost ${frostTarget.toFixed(2)}`); }
    if (k === 'g' || k === 'G') glassMat.uniforms.grid.value = 1 - glassMat.uniforms.grid.value;
  });
  ctx.onEvent?.((name, payload) => {
    if (name === 'frost' && payload && typeof payload.value === 'number') frostTarget = payload.value;
  });

  // The viewer. Pinned: a straight-on eye that slides parallel to the pane with the cursor
  // (pure translation, never rotates -> the window behaves like a rigid, still object).
  // Interactive Mode: exactly Wallrus' camera, so drag-orbit / scroll / WASD all work.
  const eye = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.1, 90);
  const head = new THREE.Vector2();
  // base pose = the view you set up in Interactive Mode (or the engine's restored pose on load);
  // pinned parallax only slides the eye along that pose's own right/up axes.
  const basePos = new THREE.Vector3(), baseQuat = new THREE.Quaternion();
  let baseFov = FOV, haveBase = false;
  const axR = new THREE.Vector3(), axU = new THREE.Vector3();
  function captureBase(save) {
    camera.updateMatrixWorld();
    basePos.copy(camera.position); baseQuat.copy(camera.quaternion); baseFov = camera.fov;
    haveBase = true;
    if (save) try { localStorage.setItem('fgg-pose', JSON.stringify({ p: basePos.toArray(), q: baseQuat.toArray(), f: baseFov })); } catch (_) {}
  }
  try {
    const saved = JSON.parse(localStorage.getItem('fgg-pose') || 'null');
    if (saved) { basePos.fromArray(saved.p); baseQuat.fromArray(saved.q); baseFov = saved.f || FOV; haveBase = true; }
  } catch (_) {}
  let baseFrames = 0, wasInteractive = false;
  const clearCol = new THREE.Color();
  ctx.onTick(({ dt, elapsed, pointer }) => {
    renderer.getDrawingBufferSize(size);
    const w = Math.max(2, Math.floor(size.x * 0.6)), h = Math.max(2, Math.floor(size.y * 0.6));
    if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
    const aspect = size.x / Math.max(1, size.y);

    if (ctx.interactive) {
      captureBase(false);                  // track the pose you're setting up
      wasInteractive = true;
      eye.copy(camera);
    } else {
      if (wasInteractive) { wasInteractive = false; captureBase(true); }   // just pinned: keep that view
      // on a fresh load with no saved pose, adopt the engine's (restored) pose once it settles
      if (!haveBase && ++baseFrames > 3) captureBase(false);
      let nx = 0, ny = 0;
      if (pointer) {
        if (Number.isFinite(pointer.nx)) { nx = pointer.nx; ny = pointer.ny; }
        else if (Number.isFinite(pointer.x) && Math.abs(pointer.x) > 1.5) { nx = pointer.x / (size.x / renderer.getPixelRatio()) * 2 - 1; ny = pointer.y / (size.y / renderer.getPixelRatio()) * 2 - 1; }
        else if (Number.isFinite(pointer.x)) { nx = pointer.x; ny = pointer.y; }
      }
      nx = THREE.MathUtils.clamp(nx, -1, 1); ny = THREE.MathUtils.clamp(ny, -1, 1);
      // ny: sign-agnostic guard - screen-down should move the head down
      const ty = Math.abs(ny) > 0 && pointer && pointer.y > 1.5 ? -ny : ny;
      const k = 1 - Math.exp(-dt * 2.5);
      head.x += (nx * HEAD_RANGE_X - head.x) * k;
      head.y += (ty * HEAD_RANGE_Y - head.y) * k;
      eye.fov = haveBase ? baseFov : FOV; eye.aspect = aspect; eye.near = 0.1; eye.far = 90;
      eye.updateProjectionMatrix();
      if (haveBase) {
        axR.set(1, 0, 0).applyQuaternion(baseQuat);
        axU.set(0, 1, 0).applyQuaternion(baseQuat);
        eye.position.copy(basePos).addScaledVector(axR, head.x).addScaledVector(axU, head.y);
        eye.quaternion.copy(baseQuat);
      } else {
        eye.position.set(head.x, head.y, EYE_Z);
        eye.quaternion.identity();
      }
    }
    eye.updateMatrixWorld();
    eye.matrixWorldInverse.copy(eye.matrixWorld).invert();

    const u = glassMat.uniforms;
    u.res.value.copy(size);
    u.camPos.value.copy(eye.position);
    u.eyeProj.value.copy(eye.projectionMatrix);
    u.eyeView.value.copy(eye.matrixWorldInverse);
    uTime.value = elapsed;
    shown += (frostTarget - shown) * Math.min(1, dt * 3);
    u.frost.value = shown;

    poseLeaves(elapsed);
    const prev = renderer.getRenderTarget();
    renderer.getClearColor(clearCol); const prevA = renderer.getClearAlpha();
    renderer.setRenderTarget(rt);
    renderer.setClearColor(fogCol, 1);
    renderer.clear();
    renderer.render(garden, eye);
    renderer.setRenderTarget(prev);
    renderer.setClearColor(clearCol, prevA);
  });
}
