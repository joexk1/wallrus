import * as THREE from 'three';

export const meta = {
  title: 'Midnight Rain & Bokeh Glass',
  category: 'Cyber & Sci-Fi',
  author: 'Wallrus Core',
  description:
    'Cozy midnight apartment window overlooking a rain-blurred city street, with multi-layered meandering raindrops optically refracting and inverting warm streetlamps and neon bokeh.',
  controls: [
    { key: '1', label: 'Cozy Midnight Amber' },
    { key: '2', label: 'Shibuya Neon Crossing' },
    { key: '3', label: 'Dawn Cafe Blue' },
    { key: '4', label: 'Stormy Downpour' },
    { key: 'Space', label: 'Thunder Gust / Clear' },
  ],
};

const PRESETS = {
  '1': {
    name: 'Cozy Midnight Amber',
    skyNight: new THREE.Color(0x060914),
    streetGlow: new THREE.Color(0x281710),
    bokehPrimary: new THREE.Color(0xffaa44),
    bokehSecondary: new THREE.Color(0xff3855),
    bokehAccent: new THREE.Color(0x5eead4),
    fogAmount: 0.58,
    rainIntensity: 1.0,
    windSlant: 0.04,
    exposure: 1.04,
  },
  '2': {
    name: 'Shibuya Neon Crossing',
    skyNight: new THREE.Color(0x070518),
    streetGlow: new THREE.Color(0x1f0d33),
    bokehPrimary: new THREE.Color(0xff2a95),
    bokehSecondary: new THREE.Color(0x00e5ff),
    bokehAccent: new THREE.Color(0xc084fc),
    fogAmount: 0.48,
    rainIntensity: 1.15,
    windSlant: 0.07,
    exposure: 1.06,
  },
  '3': {
    name: 'Dawn Cafe Blue',
    skyNight: new THREE.Color(0x0b182e),
    streetGlow: new THREE.Color(0x1e2d47),
    bokehPrimary: new THREE.Color(0xffc069),
    bokehSecondary: new THREE.Color(0x60a5fa),
    bokehAccent: new THREE.Color(0xfef08a),
    fogAmount: 0.65,
    rainIntensity: 0.78,
    windSlant: 0.02,
    exposure: 1.02,
  },
  '4': {
    name: 'Stormy Downpour',
    skyNight: new THREE.Color(0x040812),
    streetGlow: new THREE.Color(0x111c2d),
    bokehPrimary: new THREE.Color(0x7dd3fc),
    bokehSecondary: new THREE.Color(0xfb7185),
    bokehAccent: new THREE.Color(0xfbbf24),
    fogAmount: 0.76,
    rainIntensity: 1.55,
    windSlant: 0.16,
    exposure: 1.08,
  },
};

export function setup(ctx) {
  const { scene, camera, renderer, controls } = ctx;

  camera.fov = 46;
  camera.near = 0.2;
  camera.far = 160;
  camera.position.set(0.0, 0.0, 7.6);
  camera.updateProjectionMatrix();

  controls.target.set(0.0, 0.0, 0.0);
  controls.minDistance = 3.2;
  controls.maxDistance = 26.0;
  controls.update();

  const bloom = ctx.enableBloom({
    strength: 0.38,
    radius: 0.45,
    threshold: 0.74,
  });

  let targetPreset = PRESETS['1'];
  const state = {
    skyNight: targetPreset.skyNight.clone(),
    streetGlow: targetPreset.streetGlow.clone(),
    bokehPrimary: targetPreset.bokehPrimary.clone(),
    bokehSecondary: targetPreset.bokehSecondary.clone(),
    bokehAccent: targetPreset.bokehAccent.clone(),
    fogAmount: targetPreset.fogAmount,
    rainIntensity: targetPreset.rainIntensity,
    windSlant: targetPreset.windSlant,
    exposure: targetPreset.exposure,
    wiperSweep: 2.0,
    lightning: 0.0,
  };

  renderer.toneMappingExposure = state.exposure;
  scene.background = state.skyNight.clone();

  // --- 3D Background City Silhouette & Out-of-Focus Lights (For Orbit Mode Depth!) ---
  const bgSkyGeo = new THREE.SphereGeometry(85, 32, 20);
  const bgSkyMat = new THREE.MeshBasicMaterial({
    color: state.skyNight.getHex(),
    side: THREE.BackSide,
  });
  scene.add(new THREE.Mesh(bgSkyGeo, bgSkyMat));

  // Distant 3D building silhouettes behind the window pane (z = -14 .. -38)
  const bldgCount = 34;
  const bldgGeo = new THREE.BoxGeometry(1, 1, 1);
  bldgGeo.translate(0, 0.5, 0);
  const bldgMat = new THREE.MeshBasicMaterial({ color: 0x050811 });
  const bldgInst = new THREE.InstancedMesh(bldgGeo, bldgMat, bldgCount);
  const dummy = new THREE.Object3D();

  for (let i = 0; i < bldgCount; i++) {
    const x = (i - bldgCount * 0.5) * 2.4 + Math.sin(i * 3.1) * 0.8;
    const z = -15.0 - (i % 5) * 4.5;
    const w = 2.2 + (i % 3) * 1.1;
    const h = 8.0 + ((i * 7) % 15);
    dummy.position.set(x, -8.5, z);
    dummy.scale.set(w, h, 2.5);
    dummy.updateMatrix();
    bldgInst.setMatrixAt(i, dummy.matrix);
  }
  bldgInst.instanceMatrix.needsUpdate = true;
  scene.add(bldgInst);

  // Soft 3D bokeh light sprites floating in the street depth behind the window
  const orbCount = 90;
  const orbGeo = new THREE.CircleGeometry(0.55, 20);
  const orbMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const orbInst = new THREE.InstancedMesh(orbGeo, orbMat, orbCount);
  const orbSpecs = [];
  const tmpColor = new THREE.Color();

  for (let i = 0; i < orbCount; i++) {
    const x = ((i * 0.6180339) % 1.0 - 0.5) * 34.0;
    const y = -5.5 + Math.pow((i * 0.37) % 1.0, 1.4) * 11.5;
    const z = -7.5 - ((i * 0.29) % 1.0) * 24.0;
    const s = 0.6 + ((i * 0.73) % 1.8);
    const kind = i % 3;
    const drift = (kind === 1 ? 1.0 : -1.0) * (y < -1.5 ? 0.85 : 0.0);
    orbSpecs.push({ x, y, z, s, kind, drift });
    tmpColor.copy(
      kind === 0
        ? state.bokehPrimary
        : kind === 1
          ? state.bokehSecondary
          : state.bokehAccent
    );
    orbInst.setColorAt(i, tmpColor);
  }
  orbInst.instanceColor.needsUpdate = true;
  scene.add(orbInst);

  // Subtle dark architectural apartment window frame around outer perimeter (seen in Orbit Mode)
  const frameMat = new THREE.MeshBasicMaterial({ color: 0x070a10 });
  const frameLeft = new THREE.Mesh(new THREE.BoxGeometry(0.45, 16.4, 0.5), frameMat);
  frameLeft.position.set(-13.1, 0, 0.05);
  const frameRight = new THREE.Mesh(new THREE.BoxGeometry(0.45, 16.4, 0.5), frameMat);
  frameRight.position.set(13.1, 0, 0.05);
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(26.65, 0.45, 0.5), frameMat);
  frameTop.position.set(0, 8.1, 0.05);
  const frameBot = new THREE.Mesh(new THREE.BoxGeometry(26.65, 0.55, 0.65), frameMat);
  frameBot.position.set(0, -8.1, 0.08);
  scene.add(frameLeft, frameRight, frameTop, frameBot);

  // --- Ring Buffer of 4 Click-Spawned Glass Tap Ripples ---
  const tapSlots = [
    new THREE.Vector4(0.5, 0.5, 99.0, 0.0),
    new THREE.Vector4(0.5, 0.5, 99.0, 0.0),
    new THREE.Vector4(0.5, 0.5, 99.0, 0.0),
    new THREE.Vector4(0.5, 0.5, 99.0, 0.0),
  ];
  let nextTapIdx = 0;

  // --- Flagship Raindrop-on-Glass Optical Refraction Shader ---
  const glassUniforms = {
    uTime: { value: 0.0 },
    uSkyNight: { value: state.skyNight.clone() },
    uStreetGlow: { value: state.streetGlow.clone() },
    uBokehA: { value: state.bokehPrimary.clone() },
    uBokehB: { value: state.bokehSecondary.clone() },
    uBokehC: { value: state.bokehAccent.clone() },
    uFogAmount: { value: state.fogAmount },
    uRainIntensity: { value: state.rainIntensity },
    uWindSlant: { value: state.windSlant },
    uWiperSweep: { value: state.wiperSweep },
    uLightning: { value: 0.0 },
    uPointer: { value: new THREE.Vector2(0, 0) },
    uTap0: { value: tapSlots[0] },
    uTap1: { value: tapSlots[1] },
    uTap2: { value: tapSlots[2] },
    uTap3: { value: tapSlots[3] },
  };

  const glassGeo = new THREE.PlaneGeometry(25.8, 15.8);
  const glassMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: glassUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSkyNight;
      uniform vec3 uStreetGlow;
      uniform vec3 uBokehA;
      uniform vec3 uBokehB;
      uniform vec3 uBokehC;
      uniform float uFogAmount;
      uniform float uRainIntensity;
      uniform float uWindSlant;
      uniform float uWiperSweep;
      uniform float uLightning;
      uniform vec2 uPointer;
      uniform vec4 uTap0;
      uniform vec4 uTap1;
      uniform vec4 uTap2;
      uniform vec4 uTap3;

      varying vec2 vUv;
      varying vec3 vWorldPos;

      vec3 hash32(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        p3 += dot(p3, p3.yxz + 33.33);
        return fract((p3.xxy + p3.yzz) * p3.zyx);
      }

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 345.45));
        p += dot(p, p + 34.345);
        return fract(p.x * p.y);
      }

      // Out-of-focus cinematic midnight city street & bokeh lens discs behind the glass
      vec3 renderCityBokeh(vec2 p, float blurLevel) {
        float y = p.y;
        // Night sky grading down into warm wet street reflection wash
        vec3 bg = mix(uStreetGlow * 1.15, uSkyNight, smoothstep(-0.42, 0.58, y));
        float wetRoad = exp(-pow((y + 0.36) * 3.2, 2.0));
        bg += mix(uBokehA, uBokehB, 0.45) * wetRoad * 0.18;

        // Soft distant dark building silhouettes
        float bldgIdx = floor(p.x * 7.5 + 12.0);
        float bldgH = -0.05 + hash21(vec2(bldgIdx, 4.2)) * 0.48;
        float silhouette = smoothstep(bldgH + 0.06, bldgH - 0.06, y) * smoothstep(-0.32, -0.05, y);
        bg *= (1.0 - silhouette * 0.48);

        // Multi-depth bokeh disc layers (streetlamps, drifting traffic tail-lights, neon signs)
        vec3 bokehSum = vec3(0.0);
        for (int layer = 0; layer < 3; layer++) {
          float fl = float(layer);
          float scale = 5.5 + fl * 3.4;
          float drift = (layer == 1) ? uTime * 0.14 : (layer == 2 ? -uTime * 0.09 : 0.0);

          vec2 gp = vec2(p.x * scale + drift, p.y * scale);
          vec2 baseCell = floor(gp);

          for (int ox = -1; ox <= 1; ox++) {
            for (int oy = -1; oy <= 1; oy++) {
              vec2 cell = baseCell + vec2(float(ox), float(oy));
              vec3 rnd = hash32(cell + fl * 37.0);

              // Concentrate traffic lights near street level, sparse penthouse/neon lights higher up
              float worldCellY = cell.y / scale;
              float spawnThresh = worldCellY < 0.08 ? 0.34 : 0.72;
              if (rnd.z < spawnThresh) continue;

              vec2 center = cell + 0.2 + rnd.xy * 0.6;
              vec2 diff = (gp - center) / scale;
              float radius = (0.042 + rnd.x * 0.058) * (1.0 + blurLevel * 0.42);
              float d = length(diff);

              if (d < radius * 1.25) {
                // Authentic camera lens bokeh aperture disc with subtle bright outer ring!
                float softEdge = mix(0.18, 0.42, blurLevel);
                float disc = 1.0 - smoothstep(radius * (1.0 - softEdge), radius, d);
                float ring = smoothstep(radius * 0.55, radius * 0.88, d) * disc * (1.0 - blurLevel * 0.5);
                float pulse = 0.82 + 0.18 * sin(uTime * (1.5 + rnd.y * 4.0) + rnd.z * 25.0);

                vec3 lCol = rnd.x < 0.46 ? uBokehA : (rnd.x < 0.8 ? uBokehB : uBokehC);
                bokehSum += lCol * (disc * 0.52 + ring * 0.44) * pulse * (0.65 + 0.35 * (1.0 - fl * 0.25));
              }
            }
          }
        }

        // Wet pavement vertical neon reflection streaks below horizon
        if (y < -0.08) {
          float streakX = sin(p.x * 19.0 + sin(p.y * 12.0) * 0.6) * 0.5 + 0.5;
          float fadeBelow = smoothstep(-0.08, -0.45, y);
          bokehSum += mix(uBokehA, uBokehB, streakX) * pow(streakX, 3.0) * fadeBelow * 0.24;
        }

        bg += bokehSum;
        bg += vec3(0.45, 0.58, 0.78) * uLightning * 0.55;
        return bg;
      }

      // Single dynamic meandering raindrop + trailing bead layer
      // Returns vec4(normalXY, dropMask, trailMask)
      vec4 raindropLayer(vec2 uvPane, float scale, float speedMul, float seedOffset) {
        vec2 aspect = vec2(2.6, 1.0);
        vec2 st = uvPane * scale * aspect;
        st.x += uvPane.y * uWindSlant * scale * 1.8;

        vec2 id = floor(st);
        id.y = floor(st.y + uTime * 0.52 * speedMul);

        // Stagger columns vertically so drops never align in artificial rows
        float colShift = hash21(vec2(id.x, seedOffset));
        st.y += colShift * 6.28;
        id = floor(vec2(st.x, st.y + uTime * 0.52 * speedMul));

        vec3 rnd = hash32(id + seedOffset);
        if (rnd.z > clamp(uRainIntensity * 0.72, 0.15, 0.95)) {
          return vec4(0.0);
        }

        vec2 f = fract(vec2(st.x, st.y + uTime * 0.52 * speedMul)) - 0.5;

        // Stick-slip gravity motion down the window + sinuous surface-tension meander
        float phase = uTime * (0.85 + rnd.x * 0.7) * speedMul + rnd.y * 6.2831;
        float slide = sin(phase + sin(phase + sin(phase) * 0.5)) * -0.34;
        float wiggle = (rnd.x - 0.5) * 0.36 + sin(uvPane.y * 18.0 + rnd.z * 12.0) * 0.08;

        vec2 dropPos = vec2(wiggle, slide);
        vec2 delta = (f - dropPos) / aspect;
        // Slight teardrop elongation above center
        delta.y *= delta.y > 0.0 ? 0.78 : 1.08;

        float rDrop = 0.075 + rnd.y * 0.048;
        float d = length(delta);
        float mainDrop = smoothstep(rDrop, rDrop * 0.72, d);

        // Convex hemisphere meniscus normal for optical inversion!
        vec2 nXY = (delta / max(rDrop, 0.001)) * mainDrop;

        // Fine wet bead droplets left in the wake above the falling drop
        float wakeY = f.y - dropPos.y;
        float inWake = smoothstep(-0.02, 0.04, wakeY) * smoothstep(0.46, 0.06, wakeY);
        float beadFreq = fract(uvPane.y * scale * 3.2 + rnd.x * 7.0) - 0.5;
        vec2 beadDelta = vec2((f.x - wiggle) / aspect.x, beadFreq / 3.2);
        float rBead = 0.036 * smoothstep(0.46, 0.05, wakeY);
        float dBead = length(beadDelta);
        float beadDrop = smoothstep(rBead, rBead * 0.55, dBead) * inWake;

        nXY += (beadDelta / max(rBead, 0.001)) * beadDrop * 0.75;

        // Wet clear path wiped through the window condensation behind the drop
        float trailClear = smoothstep(0.065, 0.02, abs((f.x - wiggle) / aspect.x)) * inWake;
        float totalDrop = clamp(mainDrop + beadDrop, 0.0, 1.0);
        return vec4(nXY, totalDrop, clamp(trailClear + totalDrop, 0.0, 1.0));
      }

      // Micro static dew beads on cold glass
      vec3 staticBeads(vec2 uvPane) {
        vec2 st = uvPane * vec2(52.0, 32.0);
        vec2 id = floor(st);
        vec3 rnd = hash32(id + 91.7);
        if (rnd.z > 0.58 * uRainIntensity) return vec3(0.0);
        vec2 f = fract(st) - 0.5 - (rnd.xy - 0.5) * 0.42;
        float r = 0.09 + rnd.x * 0.14;
        float d = length(f);
        float m = smoothstep(r, r * 0.45, d);
        return vec3((f / max(r, 0.001)) * m * 0.45, m);
      }

      vec3 evalTapRipple(vec2 uvPane, vec4 tap) {
        if (tap.w < 0.01 || tap.z > 2.5) return vec3(0.0);
        vec2 diff = (uvPane - tap.xy) * vec2(1.63, 1.0);
        float d = length(diff);
        float fade = exp(-tap.z * 1.65) * tap.w;
        float wave = sin((d - tap.z * 0.24) * 58.0) * exp(-abs(d - tap.z * 0.24) * 16.0) * fade;
        vec2 dir = diff / max(d, 0.001);
        float clearZone = smoothstep(0.16, 0.04, d) * fade;
        return vec3(dir * wave * 0.85, clearZone);
      }

      void main() {
        // Aspect-corrected view coordinate centered on window
        vec2 centered = (vUv - 0.5) * vec2(1.63, 1.0);
        vec3 viewDir = normalize(vWorldPos - cameraPosition);
        vec2 bgCoord = centered + viewDir.xy * 0.24 + uPointer * 0.045;

        // Evaluate raindrop layers + static micro-beads
        vec4 layer1 = raindropLayer(vUv, 6.5, 0.95 * (0.75 + uRainIntensity * 0.35), 11.3);
        vec4 layer2 = raindropLayer(vUv + vec2(0.17, 0.31), 10.5, 1.22 * (0.75 + uRainIntensity * 0.35), 47.9);
        vec3 micro = staticBeads(vUv);

        // Interactive glass taps & thunder gust / wiper sweep
        vec3 tapA = evalTapRipple(vUv, uTap0);
        vec3 tapB = evalTapRipple(vUv, uTap1);
        vec3 tapC = evalTapRipple(vUv, uTap2);
        vec3 tapD = evalTapRipple(vUv, uTap3);
        vec2 tapNorm = tapA.xy + tapB.xy + tapC.xy + tapD.xy;
        float tapClear = clamp(tapA.z + tapB.z + tapC.z + tapD.z, 0.0, 1.0);

        // Wiper / wind gust sweep clearing condensation across pane
        float gustFront = smoothstep(uWiperSweep - 0.35, uWiperSweep, vUv.x)
                        * (1.0 - smoothstep(uWiperSweep, uWiperSweep + 0.08, vUv.x));
        float gustCleared = 1.0 - smoothstep(uWiperSweep - 0.55, uWiperSweep, vUv.x);
        float wipeSuppression = 1.0 - gustCleared * step(uWiperSweep, 1.65) * 0.88;

        vec2 dropNormal = (layer1.xy * 1.0 + layer2.xy * 0.85 + micro.xy * 0.55) * wipeSuppression + tapNorm;
        dropNormal.x += gustFront * 0.35;

        float dropMask = clamp((layer1.z + layer2.z + micro.z * 0.65) * wipeSuppression, 0.0, 1.0);
        float trailClear = clamp(max(layer1.w, layer2.w) + tapClear + gustCleared * step(uWiperSweep, 1.65), 0.0, 1.0);

        // Condensation mist blurs un-wiped glass; droplets & wet trails see sharp inverted refraction!
        float condensation = uFogAmount * (1.0 - trailClear) * (1.0 - dropMask);
        float blurAmt = clamp(0.32 + condensation * 0.85 - dropMask * 0.35, 0.05, 1.15);

        // Optical inversion inside convex water droplets (-dropNormal * focalOffset)
        vec2 refractedCoord = bgCoord - dropNormal * 0.42;
        vec3 cityCol = renderCityBokeh(refractedCoord, blurAmt);

        // Subtle cool frosted scattering on steamed condensation areas
        vec3 steamTint = mix(uSkyNight, uStreetGlow, 0.5) + uBokehA * 0.08 + uBokehB * 0.06;
        cityCol = mix(cityCol, cityCol * 0.82 + steamTint * 0.32, condensation * 0.65);

        // Crisp liquid meniscus rim highlight on lower-inner edge of raindrops
        float meniscusSpec = pow(clamp(-dropNormal.y * 0.85 + dropNormal.x * 0.25, 0.0, 1.0), 3.0) * dropMask;
        float dropShadow = clamp(dropNormal.y * 0.65, 0.0, 1.0) * dropMask;
        cityCol *= (1.0 - dropShadow * 0.28);
        cityCol += mix(uBokehA, vec3(1.0), 0.55) * meniscusSpec * 0.72;

        // Cozy subtle dark vignette toward apartment window corners
        float vig = 1.0 - smoothstep(0.55, 1.15, length(centered * vec2(0.75, 0.95)));
        cityCol *= (0.72 + 0.28 * vig);

        gl_FragColor = vec4(cityCol, 0.96);
      }
    `,
  });

  const glassPane = new THREE.Mesh(glassGeo, glassMat);
  scene.add(glassPane);

  function selectPreset(key) {
    if (PRESETS[key]) {
      targetPreset = PRESETS[key];
      ctx.toast(`Window Mood: ${targetPreset.name}`);
    }
  }

  ctx.onKey((key) => {
    if (key === '1' || key === '2' || key === '3' || key === '4') {
      selectPreset(key);
    } else if (key === ' ' || key === 'Space') {
      state.wiperSweep = -0.15;
      state.lightning = 1.15;
      ctx.toast('Thunder Gust & Condensation Clear!');
    }
  });

  ctx.onClick(({ raycaster, ndc }) => {
    const hits = raycaster.intersectObject(glassPane, false);
    const slot = tapSlots[nextTapIdx];
    nextTapIdx = (nextTapIdx + 1) % tapSlots.length;

    if (hits.length > 0 && hits[0].uv) {
      slot.set(hits[0].uv.x, hits[0].uv.y, 0.0, 1.0);
    } else {
      slot.set(ndc.x * 0.5 + 0.5, ndc.y * 0.5 + 0.5, 0.0, 1.0);
    }
    ctx.toast('Glass Tap — Droplets Scattered!');
  });

  const parkedPos = camera.position.clone();
  const parkedTarget = controls.target.clone();
  const desiredCam = new THREE.Vector3();
  let wasInteractive = false;

  ctx.onTick(({ dt, elapsed, pointer, interactive }) => {
    if (wasInteractive && !interactive) {
      parkedPos.copy(camera.position);
      parkedTarget.copy(controls.target);
    }
    wasInteractive = interactive;

    const blend = 1.0 - Math.exp(-dt * 2.6);
    state.skyNight.lerp(targetPreset.skyNight, blend);
    state.streetGlow.lerp(targetPreset.streetGlow, blend);
    state.bokehPrimary.lerp(targetPreset.bokehPrimary, blend);
    state.bokehSecondary.lerp(targetPreset.bokehSecondary, blend);
    state.bokehAccent.lerp(targetPreset.bokehAccent, blend);
    state.fogAmount += (targetPreset.fogAmount - state.fogAmount) * blend;
    state.rainIntensity += (targetPreset.rainIntensity - state.rainIntensity) * blend;
    state.windSlant += (targetPreset.windSlant - state.windSlant) * blend;
    state.exposure += (targetPreset.exposure - state.exposure) * blend;

    if (state.wiperSweep < 1.85) {
      state.wiperSweep += dt * 1.15;
    }
    state.lightning = Math.max(0.0, state.lightning - dt * 2.8);

    for (let i = 0; i < tapSlots.length; i++) {
      if (tapSlots[i].w > 0.0) {
        tapSlots[i].z += dt;
        if (tapSlots[i].z > 2.6) tapSlots[i].w = 0.0;
      }
    }

    renderer.toneMappingExposure = state.exposure;
    scene.background.copy(state.skyNight);
    bgSkyMat.color.copy(state.skyNight);
    bloom.strength = 0.36 + state.lightning * 0.14;

    glassUniforms.uTime.value = elapsed;
    glassUniforms.uSkyNight.value.copy(state.skyNight);
    glassUniforms.uStreetGlow.value.copy(state.streetGlow);
    glassUniforms.uBokehA.value.copy(state.bokehPrimary);
    glassUniforms.uBokehB.value.copy(state.bokehSecondary);
    glassUniforms.uBokehC.value.copy(state.bokehAccent);
    glassUniforms.uFogAmount.value = state.fogAmount;
    glassUniforms.uRainIntensity.value = state.rainIntensity;
    glassUniforms.uWindSlant.value = state.windSlant + pointer.smoothX * 0.03;
    glassUniforms.uWiperSweep.value = state.wiperSweep;
    glassUniforms.uLightning.value = state.lightning;
    glassUniforms.uPointer.value.set(pointer.smoothX, pointer.smoothY);

    // Update 3D background street bokeh orbs for Orbit Mode depth
    for (let i = 0; i < orbCount; i++) {
      const o = orbSpecs[i];
      o.x += o.drift * dt;
      if (o.x > 18.0) o.x = -18.0;
      if (o.x < -18.0) o.x = 18.0;

      dummy.position.set(o.x, o.y, o.z);
      dummy.quaternion.copy(camera.quaternion);
      dummy.scale.setScalar(o.s * (0.9 + 0.1 * Math.sin(elapsed * 2.0 + i)));
      dummy.updateMatrix();
      orbInst.setMatrixAt(i, dummy.matrix);

      tmpColor.copy(
        o.kind === 0
          ? state.bokehPrimary
          : o.kind === 1
            ? state.bokehSecondary
            : state.bokehAccent
      );
      orbInst.setColorAt(i, tmpColor);
    }
    orbInst.instanceMatrix.needsUpdate = true;
    orbInst.instanceColor.needsUpdate = true;

    // Camera 3D depth parallax, OrbitControls & WASD are unified by the Wallrus runtime.
  });
}
