import * as THREE from 'three';

export const meta = {
  title: 'Neural Synapse Core',
  category: 'Particles & Simulation',
  author: 'Wallrus Core',
  description: 'Living 3D connectome of pulsing cortical nodes, curved axon fiber bundles, and cascading action-potential spark waves.',
  controls: [
    { key: '1', label: 'Cortical Cyan' },
    { key: '2', label: 'Golden Engram' },
    { key: '3', label: 'Violet Lucid' },
    { key: '4', label: 'Crimson Reflex' },
    { key: 'Space', label: 'Synaptic Cascade' },
  ],
};

const PRESETS = {
  cyan: {
    name: 'Cortical Cyan',
    bg: new THREE.Color(0x030814),
    nodeBase: new THREE.Color(0x0ea5e9),
    nodeFire: new THREE.Color(0x67e8f9),
    axonColor: new THREE.Color(0x1e40af),
    pulseColor: new THREE.Color(0x38bdf8),
    coreColor: new THREE.Color(0x22d3ee),
  },
  gold: {
    name: 'Golden Engram',
    bg: new THREE.Color(0x0c0804),
    nodeBase: new THREE.Color(0xd97706),
    nodeFire: new THREE.Color(0xfef08a),
    axonColor: new THREE.Color(0x78350f),
    pulseColor: new THREE.Color(0xfbbf24),
    coreColor: new THREE.Color(0xf59e0b),
  },
  violet: {
    name: 'Violet Lucid Dream',
    bg: new THREE.Color(0x080414),
    nodeBase: new THREE.Color(0x9333ea),
    nodeFire: new THREE.Color(0xf0abfc),
    axonColor: new THREE.Color(0x4c1d95),
    pulseColor: new THREE.Color(0xc084fc),
    coreColor: new THREE.Color(0xe879f9),
  },
  crimson: {
    name: 'Crimson Adrenaline',
    bg: new THREE.Color(0x110408),
    nodeBase: new THREE.Color(0xe11d48),
    nodeFire: new THREE.Color(0xfda4af),
    axonColor: new THREE.Color(0x881337),
    pulseColor: new THREE.Color(0xfb7185),
    coreColor: new THREE.Color(0xf43f5e),
  },
};

export function setup(ctx) {
  const { scene, camera, renderer, controls, noise } = ctx;

  camera.fov = 52;
  camera.near = 0.2;
  camera.far = 300;
  camera.position.set(0, 2.5, 24);
  camera.updateProjectionMatrix();
  controls.target.set(0, 0, 0);
  controls.minDistance = 6;
  controls.maxDistance = 60;
  controls.maxPolarAngle = Math.PI * 0.85;
  controls.update();

  renderer.toneMappingExposure = 1.06;
  const bloom = ctx.enableBloom({ strength: 0.52, radius: 0.46, threshold: 0.68 });

  let targetPreset = PRESETS.cyan;
  const state = {
    bg: targetPreset.bg.clone(),
    nodeBase: targetPreset.nodeBase.clone(),
    nodeFire: targetPreset.nodeFire.clone(),
    axonColor: targetPreset.axonColor.clone(),
    pulseColor: targetPreset.pulseColor.clone(),
    coreColor: targetPreset.coreColor.clone(),
    surge: 0,
  };

  scene.background = state.bg.clone();
  scene.fog = new THREE.FogExp2(state.bg.getHex(), 0.018);

  const networkGroup = new THREE.Group();
  scene.add(networkGroup);

  // --- Generate 220 3D Soma Nodes arranged in a bi-hemispheric organic shell ---
  const nodeCount = 220;
  const nodes = [];
  for (let i = 0; i < nodeCount; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const rBase = 4.2 + Math.pow(Math.random(), 0.55) * 7.8;
    const nWarp = 1.0 + noise.noise3D(Math.cos(theta) * 1.4, Math.cos(phi) * 1.4, Math.sin(theta) * 1.4) * 0.28;
    const x = rBase * Math.sin(phi) * Math.cos(theta) * 1.28 * nWarp;
    const y = rBase * Math.cos(phi) * 0.88 * nWarp;
    const z = rBase * Math.sin(phi) * Math.sin(theta) * 1.05 * nWarp;
    nodes.push({
      pos: new THREE.Vector3(x, y, z),
      basePos: new THREE.Vector3(x, y, z),
      charge: Math.random() * 0.35,
      size: 0.14 + Math.random() * 0.22,
      phase: Math.random() * Math.PI * 2,
      neighbors: [],
    });
  }

  // --- Connect nearby nodes with curved synaptic axon pathways ---
  const connections = [];
  for (let i = 0; i < nodeCount; i++) {
    const dists = [];
    for (let j = i + 1; j < nodeCount; j++) {
      const d = nodes[i].pos.distanceTo(nodes[j].pos);
      if (d < 5.2 && d > 1.1) {
        dists.push({ j, d });
      }
    }
    dists.sort((a, b) => a.d - b.d);
    const take = Math.min(3, dists.length);
    for (let k = 0; k < take; k++) {
      const j = dists[k].j;
      const a = nodes[i].pos;
      const b = nodes[j].pos;
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const perp = new THREE.Vector3(
        noise.noise3D(mid.x * 0.3, mid.y * 0.3, 1.1),
        noise.noise3D(mid.x * 0.3, mid.z * 0.3, 4.7),
        noise.noise3D(mid.y * 0.3, mid.z * 0.3, 8.3)
      ).multiplyScalar(1.35);
      mid.add(perp);
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      connections.push({ i, j, curve });
      nodes[i].neighbors.push(j);
      nodes[j].neighbors.push(i);
    }
  }

  // --- Soma InstancedMesh ---
  const somaGeo = new THREE.IcosahedronGeometry(1.0, 2);
  const somaMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 0.85,
    roughness: 0.25,
    metalness: 0.2,
  });
  const somaInst = new THREE.InstancedMesh(somaGeo, somaMat, nodeCount);
  somaInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  for (let i = 0; i < nodeCount; i++) {
    dummy.position.copy(nodes[i].pos);
    dummy.scale.setScalar(nodes[i].size);
    dummy.updateMatrix();
    somaInst.setMatrixAt(i, dummy.matrix);
    somaInst.setColorAt(i, state.nodeBase);
  }
  networkGroup.add(somaInst);

  // --- Curved Axon Line Segments ---
  const segsPerCurve = 12;
  const lineVerts = new Float32Array(connections.length * segsPerCurve * 2 * 3);
  const lineAlphas = new Float32Array(connections.length * segsPerCurve * 2);
  let ptr = 0;
  let aPtr = 0;
  for (let c = 0; c < connections.length; c++) {
    const pts = connections[c].curve.getPoints(segsPerCurve);
    for (let s = 0; s < segsPerCurve; s++) {
      const p0 = pts[s];
      const p1 = pts[s + 1];
      lineVerts[ptr++] = p0.x; lineVerts[ptr++] = p0.y; lineVerts[ptr++] = p0.z;
      lineVerts[ptr++] = p1.x; lineVerts[ptr++] = p1.y; lineVerts[ptr++] = p1.z;
      lineAlphas[aPtr++] = s / segsPerCurve;
      lineAlphas[aPtr++] = (s + 1) / segsPerCurve;
    }
  }
  const axonGeo = new THREE.BufferGeometry();
  axonGeo.setAttribute('position', new THREE.BufferAttribute(lineVerts, 3));
  axonGeo.setAttribute('aT', new THREE.BufferAttribute(lineAlphas, 1));

  const axonUniforms = {
    uColor: { value: state.axonColor.clone() },
    uPulseColor: { value: state.pulseColor.clone() },
    uTime: { value: 0 },
    uSurge: { value: 0 },
  };
  const axonMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: axonUniforms,
    vertexShader: /* glsl */ `
      attribute float aT;
      varying float vT;
      varying vec3 vWorld;
      void main() {
        vT = aT;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uPulseColor;
      uniform float uTime;
      uniform float uSurge;
      varying float vT;
      varying vec3 vWorld;
      void main() {
        float wave = sin(vT * 6.28318 * 2.0 - uTime * 3.4 + length(vWorld) * 0.65) * 0.5 + 0.5;
        float spark = pow(wave, 8.0);
        vec3 col = mix(uColor, uPulseColor, spark * (0.65 + uSurge * 0.5));
        float alpha = 0.20 + spark * (0.48 + uSurge * 0.35);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  networkGroup.add(new THREE.LineSegments(axonGeo, axonMat));

  // --- Action Potential Travelling Spark Particles along Axons ---
  const sparkCount = 900;
  const sparkGeo = new THREE.BufferGeometry();
  const sparkPos = new Float32Array(sparkCount * 3);
  const sparkSizes = new Float32Array(sparkCount);
  const sparks = [];
  for (let i = 0; i < sparkCount; i++) {
    const connIdx = Math.floor(Math.random() * Math.max(1, connections.length));
    sparks.push({
      connIdx,
      t: Math.random(),
      speed: (0.35 + Math.random() * 0.85) * (Math.random() < 0.5 ? 1 : -1),
    });
    sparkSizes[i] = 0.6 + Math.random() * 1.1;
  }
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  sparkGeo.setAttribute('aSize', new THREE.BufferAttribute(sparkSizes, 1));

  const sparkUniforms = {
    uColor: { value: state.nodeFire.clone() },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
  };
  const sparkMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: sparkUniforms,
    vertexShader: /* glsl */ `
      attribute float aSize;
      uniform float uPixelRatio;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio * (115.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float glow = pow(1.0 - d * 2.0, 2.2);
        gl_FragColor = vec4(uColor * 1.35, glow * 0.92);
      }
    `,
  });
  networkGroup.add(new THREE.Points(sparkGeo, sparkMat));

  // --- Central Thalamic Energy Core ---
  const coreUniforms = {
    uColor: { value: state.coreColor.clone() },
    uTime: { value: 0 },
    uSurge: { value: 0 },
  };
  const coreMesh = new THREE.Mesh(
    new THREE.SphereGeometry(2.15, 48, 48),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: coreUniforms,
      vertexShader: /* glsl */ `
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        uniform float uTime;
        void main() {
          vec3 p = position * (1.0 + 0.04 * sin(position.x * 3.0 + uTime * 2.4) * cos(position.y * 3.0 - uTime * 1.9));
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uSurge;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        void main() {
          float rim = 1.0 - abs(dot(vNormalW, vViewDir));
          float glow = pow(rim, 2.4) * 0.85 + 0.14;
          gl_FragColor = vec4(uColor * (1.1 + uSurge * 0.7), glow * 0.55);
        }
      `,
    })
  );
  networkGroup.add(coreMesh);

  // Ambient deep-field dust
  const dustCount = 1200;
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 70;
    dustPos[i * 3 + 1] = (Math.random() - 0.5) * 48;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 60;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0x94a3b8,
    size: 0.12,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  scene.add(new THREE.Points(dustGeo, dustMat));

  const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 1.2);
  scene.add(hemi);
  const coreLight = new THREE.PointLight(0x38bdf8, 4.0, 38, 1.4);
  scene.add(coreLight);

  function fireCascadeFrom(originVec) {
    state.surge = Math.min(2.0, state.surge + 1.1);
    for (let i = 0; i < nodeCount; i++) {
      const d = nodes[i].pos.distanceTo(originVec);
      if (d < 9.5) {
        nodes[i].charge = Math.min(2.2, nodes[i].charge + (1.0 - d / 9.5) * 1.85);
      }
    }
  }

  ctx.onClick(({ raycaster }) => {
    const hits = raycaster.intersectObject(somaInst, false);
    if (hits.length > 0 && hits[0].instanceId !== undefined) {
      const idx = hits[0].instanceId;
      fireCascadeFrom(nodes[idx].pos);
      ctx.toast('Synaptic Action Potential Triggered!');
      return;
    }
    const planePoint = new THREE.Vector3();
    raycaster.ray.at(22, planePoint);
    networkGroup.worldToLocal(planePoint);
    fireCascadeFrom(planePoint);
    ctx.toast('Cortical Wavefront Released!');
  });

  ctx.onKey((key) => {
    if (key === '1') { targetPreset = PRESETS.cyan; ctx.toast(`Preset: ${targetPreset.name}`); }
    if (key === '2') { targetPreset = PRESETS.gold; ctx.toast(`Preset: ${targetPreset.name}`); }
    if (key === '3') { targetPreset = PRESETS.violet; ctx.toast(`Preset: ${targetPreset.name}`); }
    if (key === '4') { targetPreset = PRESETS.crimson; ctx.toast(`Preset: ${targetPreset.name}`); }
    if (key === ' ' || key === 'Space') {
      fireCascadeFrom(new THREE.Vector3(0, 0, 0));
      for (let i = 0; i < nodeCount; i += 3) nodes[i].charge = 1.9;
      ctx.toast('Global Synaptic Cascade!');
    }
  });

  const parkedPos = camera.position.clone();
  const parkedTarget = controls.target.clone();
  let wasInteractive = false;
  const samplePt = new THREE.Vector3();

  ctx.onTick(({ dt, elapsed, pointer, interactive }) => {
    if (wasInteractive && !interactive) {
      parkedPos.copy(camera.position);
      parkedTarget.copy(controls.target);
    }
    wasInteractive = interactive;

    const blend = 1.0 - Math.exp(-dt * 3.0);
    state.bg.lerp(targetPreset.bg, blend);
    state.nodeBase.lerp(targetPreset.nodeBase, blend);
    state.nodeFire.lerp(targetPreset.nodeFire, blend);
    state.axonColor.lerp(targetPreset.axonColor, blend);
    state.pulseColor.lerp(targetPreset.pulseColor, blend);
    state.coreColor.lerp(targetPreset.coreColor, blend);
    state.surge = Math.max(0, state.surge - dt * 0.75);

    scene.background.copy(state.bg);
    scene.fog.color.copy(state.bg);
    coreLight.color.copy(state.coreColor);
    coreLight.intensity = 3.6 + state.surge * 2.8;
    bloom.strength = 0.48 + state.surge * 0.22;

    axonUniforms.uColor.value.copy(state.axonColor);
    axonUniforms.uPulseColor.value.copy(state.pulseColor);
    axonUniforms.uTime.value = elapsed;
    axonUniforms.uSurge.value = state.surge;

    sparkUniforms.uColor.value.copy(state.nodeFire);
    coreUniforms.uColor.value.copy(state.coreColor);
    coreUniforms.uTime.value = elapsed;
    coreUniforms.uSurge.value = state.surge;

    networkGroup.rotation.y = elapsed * 0.065 + pointer.smoothX * 0.18;
    networkGroup.rotation.x = Math.sin(elapsed * 0.14) * 0.06 - pointer.smoothY * 0.12;

    // Spontaneous firing
    if (Math.random() < dt * 4.5) {
      const rIdx = Math.floor(Math.random() * nodeCount);
      nodes[rIdx].charge = Math.min(2.0, nodes[rIdx].charge + 1.35);
      for (const nb of nodes[rIdx].neighbors) {
        nodes[nb].charge = Math.min(1.8, nodes[nb].charge + 0.55);
      }
    }

    for (let i = 0; i < nodeCount; i++) {
      const nd = nodes[i];
      nd.charge = Math.max(0.08, nd.charge - dt * 0.85);
      const breath = 1.0 + Math.sin(elapsed * 1.7 + nd.phase) * 0.08 + nd.charge * 0.45;
      dummy.position.copy(nd.basePos);
      dummy.scale.setScalar(nd.size * breath);
      dummy.updateMatrix();
      somaInst.setMatrixAt(i, dummy.matrix);

      tmpColor.copy(state.nodeBase).lerp(state.nodeFire, Math.min(1.0, nd.charge * 0.75));
      somaInst.setColorAt(i, tmpColor);
    }
    somaInst.instanceMatrix.needsUpdate = true;
    if (somaInst.instanceColor) somaInst.instanceColor.needsUpdate = true;

    if (connections.length > 0) {
      for (let i = 0; i < sparkCount; i++) {
        const sp = sparks[i];
        sp.t += sp.speed * (1.0 + state.surge * 0.9) * dt;
        if (sp.t > 1.0) {
          sp.t -= 1.0;
          const dest = connections[sp.connIdx].j;
          nodes[dest].charge = Math.min(1.8, nodes[dest].charge + 0.16);
        } else if (sp.t < 0.0) {
          sp.t += 1.0;
          const dest = connections[sp.connIdx].i;
          nodes[dest].charge = Math.min(1.8, nodes[dest].charge + 0.16);
        }
        connections[sp.connIdx].curve.getPoint(sp.t, samplePt);
        sparkPos[i * 3] = samplePt.x;
        sparkPos[i * 3 + 1] = samplePt.y;
        sparkPos[i * 3 + 2] = samplePt.z;
      }
      sparkGeo.attributes.position.needsUpdate = true;
    }

    // Camera 3D depth parallax, OrbitControls & WASD are unified by the Wallrus runtime.
  });
}
