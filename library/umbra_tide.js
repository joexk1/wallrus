import * as THREE from 'three';

export const meta = {
  title: 'Umbra Tide',
  category: 'Nature & Water',
  author: 'Wallrus Core',
  description: 'An eclipsed star hangs above a tidal basin, with a wind-rippled reflection between sculpted basalt stacks.',
  controls: [
    { key: '1', label: 'Amber Eclipse' },
    { key: '2', label: 'Glacial Blue' },
    { key: '3', label: 'Rose Dusk' },
  ],
};

const sky = /* glsl */ `
  uniform float uTime;
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uLight;
  varying vec3 vWorld;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
               mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
  }

  vec3 atmosphere(vec3 ray, float detail) {
    vec3 sun = normalize(vec3(0.20, 0.22, -1.0));
    vec3 right = normalize(cross(sun, vec3(0, 1, 0)));
    vec3 up = cross(right, sun);
    vec2 p = vec2(dot(ray, right), dot(ray, up));
    float facing = step(0.0, dot(ray, sun));
    float r = length(p);
    float angle = atan(p.y, p.x);
    float elevation = max(ray.y, 0.0);
    float dusk = exp(-elevation * 9.0) * (0.55 + 0.45 * exp(-abs(p.x) * 2.4));
    vec3 color = mix(uZenith, uHorizon, dusk);

    vec2 cloud = vec2(atan(ray.x, -ray.z) * 4.5, elevation * 28.0);
    vec2 drift = vec2(uTime * 0.012, 0.0);
    float veil = noise(cloud + drift) * 0.6 + noise(cloud * 2.3 + drift) * 0.28
               + noise(cloud * 6.1) * 0.12;
    float bands = smoothstep(0.44, 0.73, veil) * exp(-elevation * 4.1);
    color = mix(color, uHorizon * 0.35 + uLight * 0.014, bands * 0.58);
    color += uLight * exp(-r * 10.0) * 0.15 * facing;

    if (detail > 0.5) {
      vec2 cell = vec2(atan(ray.x, -ray.z), ray.y) * vec2(420.0, 345.0);
      vec2 id = floor(cell);
      vec2 center = 0.22 + vec2(hash(id + 19.0), hash(id + 71.0)) * 0.56;
      float star = exp(-length(fract(cell) - center) * 19.0);
      color += vec3(0.52, 0.69, 0.96) * star * step(0.988, hash(id))
             * smoothstep(0.05, 0.37, elevation) * (1.0 - bands);
    }

    float radius = 0.091;
    float edge = r - radius;
    float filaments = 0.66 + 0.20 * sin(angle * 11.0 + uTime * 0.17)
                    + 0.14 * sin(angle * 41.0 + 2.1 * sin(angle * 13.0));
    float flare = pow(0.5 + 0.5 * sin(angle + 0.9), 16.0);
    float corona = exp(-max(edge, 0.0) * (76.0 + 56.0 * filaments)) * filaments;
    float rim = exp(-abs(edge) * mix(400.0, 230.0, flare));
    vec3 disk = uZenith * (0.36 + 0.20 * noise(p * 80.0));
    vec3 eclipse = mix(disk, color + uLight * corona * 0.26, smoothstep(-0.0015, 0.001, edge));
    eclipse += uLight * rim * (0.63 + flare * 1.55);
    color = mix(color, eclipse, facing);
    return color;
  }
`;

const worldVertex = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;

export function setup(ctx) {
  const { scene, camera, controls, noise } = ctx;
  camera.position.set(0.0, 3.7, 18.0);
  controls.target.set(0.0, 6.0, -13.0);
  controls.minDistance = 8;
  controls.maxDistance = 105;
  controls.maxPolarAngle = Math.PI / 2 + 0.12;
  controls.update();
  ctx.enableBloom({ strength: 0.28, radius: 0.42, threshold: 0.78 });

  const palettes = [
    ['#101a31', '#b76d51', '#ffe1a4'],
    ['#101c38', '#427881', '#b3f9ff'],
    ['#20162f', '#9f4a67', '#ffc5cd'],
  ].map(colors => colors.map(color => new THREE.Color(color)));
  let palette = palettes[0];
  const uniforms = {
    uTime: { value: 0 },
    uZenith: { value: palette[0].clone() },
    uHorizon: { value: palette[1].clone() },
    uLight: { value: palette[2].clone().multiplyScalar(2.3) },
  };

  const dome = new THREE.Mesh(new THREE.SphereGeometry(235, 40, 24), new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: worldVertex,
    fragmentShader: sky + /* glsl */ `
      void main() {
        gl_FragColor = vec4(atmosphere(normalize(vWorld - cameraPosition), 1.0), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }));
  scene.add(dome);

  const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(450, 450), new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: worldVertex,
    fragmentShader: sky + /* glsl */ `
      void main() {
        vec3 view = normalize(cameraPosition - vWorld);
        vec2 p = vWorld.xz;
        float dist = length(vWorld - cameraPosition);
        float wave = cos(dot(p, vec2(0.73, 2.8)) - uTime * 1.85);
        float crossing = cos(dot(p, vec2(-1.24, 1.31)) + uTime * 1.14);
        float swell = sin(dot(p, vec2(0.22, 0.38)) - uTime * 0.62);
        float attenuation = exp(-dist * 0.011);
        vec3 normal = normalize(vec3(
          0.018 * crossing * attenuation,
          1.0,
          (0.018 * wave + 0.018 * crossing) * attenuation + 0.010 * swell
        ));
        vec3 reflection = reflect(-view, normal);
        float fresnel = 0.23 + 0.68 * pow(1.0 - abs(view.y), 3.3);
        vec3 color = atmosphere(reflection, 0.0) * fresnel;
        float shallows = noise(p * 0.46) * 0.72 + noise(p * 1.8) * 0.28;
        color += uZenith * (0.38 + shallows * 0.28);
        if (dist > 75.0) {
          vec3 horizon = atmosphere(-view, 1.0);
          color = mix(color, horizon, smoothstep(75.0, 195.0, dist));
        }
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }));
  waterMesh.rotation.x = -Math.PI / 2;
  scene.add(waterMesh);

  const fog = new THREE.FogExp2(uniforms.uHorizon.value.clone().multiplyScalar(0.73), 0.013);
  scene.fog = fog;
  const ambient = new THREE.HemisphereLight(0xa7bade, 0x372536, 1.15);
  scene.add(ambient);
  const key = new THREE.DirectionalLight(0xffc097, 2.5);
  key.position.set(15, 12, -20);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x93b5f6, 0.65);
  fill.position.set(-8, 4, 12);
  scene.add(fill);

  const stone = new THREE.MeshStandardMaterial({ color: 0x353849, roughness: 0.86, flatShading: true });
  stone.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vBasalt;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvBasalt = (modelMatrix * vec4(position, 1.0)).xyz;'
    );
    shader.fragmentShader = 'varying vec3 vBasalt;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      float seam = vBasalt.y + vBasalt.x * 0.17 - vBasalt.z * 0.11;
      seam += sin(vBasalt.x * 2.1 + vBasalt.z * 3.0) * 0.021;
      float lamina = sin(seam * 17.0 + sin(seam * 3.1) * 2.1);
      float splits = pow(0.5 + 0.5 * sin(seam * 5.3), 15.0);
      float grain = fract(sin(dot(floor(vBasalt * 105.0), vec3(17.3, 8.1, 57.9))) * 43758.5);
      diffuseColor.rgb *= 0.90 + 0.10 * lamina - 0.27 * splits + grain * 0.16;`
    );
  };

  function makeBasalt(seed) {
    const rings = [[-0.49, 1.02], [-0.08, 1.0], [0.23, 0.84], [0.44, 0.78], [0.56, 0.38]];
    const sides = 7;
    const positions = [];
    const indices = [];
    rings.forEach(([height, width], level) => {
      for (let side = 0; side < sides; side++) {
        const angle = (side + 0.13 * noise.noise2D(seed, side * 0.63)) * Math.PI * 2 / sides;
        const radius = width * (0.93 + 0.19 * noise.noise2D(side * 0.72, seed + level * 0.24));
        const y = height + (0.055 + level * 0.016) * noise.noise2D(seed + 14, side * 0.7 + level);
        positions.push(Math.cos(angle) * radius + height * 0.15, y, Math.sin(angle) * radius);
        if (level > 0) {
          const lower = (level - 1) * sides + side;
          const next = (level - 1) * sides + (side + 1) % sides;
          indices.push(lower, lower + sides, next, next, lower + sides, next + sides);
        }
      }
    });
    for (let side = 1; side < sides - 1; side++) {
      const top = (rings.length - 1) * sides;
      indices.push(top, top + side + 1, top + side);
      indices.push(0, side, side + 1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }

  const basalt = Array.from({ length: 6 }, (_, index) => makeBasalt(index + 62));
  function stack(x, z, width, height, depth, seed) {
    const rock = new THREE.Mesh(basalt[seed % basalt.length], stone);
    rock.position.set(x, height * 0.36 - 0.07, z);
    rock.scale.set(width, height, depth);
    rock.rotation.set(0.19 * noise.noise2D(seed, 0), seed * 2.4, 0.22 * noise.noise2D(seed, 4));
    scene.add(rock);
  }

  // Shore outcrops frame the opening while the sea stacks give the cursor a depth reference.
  const shores = [
    [-15.5, 1.8, 5.7, 8.9, 5.4], [-12.8, 6.3, 2.7, 5.7, 2.5],
    [-9.2, 7.4, 2.2, 2.4, 2.7], [-8.7, 4.2, 2.6, 1.0, 2.8],
    [-6.6, 9.8, 1.5, 0.85, 2.1], [-7.2, 12.6, 3.8, 2.15, 3.3],
    [11.8, 8.0, 3.9, 2.65, 3.1], [14.3, 1.0, 4.8, 5.8, 4.2],
    [11.9, 0.1, 2.0, 3.55, 3.0], [10.7, 4.7, 2.7, 1.2, 2.7],
    [7.8, 12.4, 2.3, 1.25, 2.4], [7.5, 5.6, 0.65, 0.65, 0.85],
    [-9.7, -12.0, 3.3, 4.9, 2.1], [-6.4, -12.5, 1.4, 2.8, 1.6],
    [0.7, -20.0, 2.3, 3.8, 1.4], [2.8, -20.3, 0.8, 1.8, 1.5],
    [16.0, -24.0, 2.4, 5.3, 1.4], [20.5, -29.1, 3.2, 6.5, 2.6],
  ];
  shores.forEach(([x, z, w, h, d], index) => stack(x, z, w, h, d, index + 36));
  for (let i = 0; i < 24; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (7.3 + 9.0 * (0.5 + noise.noise2D(i * 5.75, 42) * 0.5));
    const z = 5.1 + 8.3 * noise.noise2D(i * 0.72, 35);
    const size = 0.2 + 0.92 * Math.abs(noise.noise2D(i * 0.77, 5));
    stack(x, z, size, size * 0.7, size * 1.2, i + 90);
  }
  for (let i = 0; i < 40; i++) {
    const x = (i - 19.5) * 5.5;
    const height = 1.3 + 10.5 * Math.pow(Math.abs(noise.noise2D(i * 0.23, 12)), 1.4);
    stack(x, -74 + 11 * noise.noise2D(i * 0.42, 16), 3 + height * 0.5, height, 4.8, i);
  }

  ctx.onKey(key => {
    const next = palettes[Number(key) - 1];
    if (next) palette = next;
  });

  ctx.onTick(({ elapsed, dt }) => {
    const blend = 1 - Math.exp(-dt * 2.6);
    uniforms.uTime.value = elapsed;
    uniforms.uZenith.value.lerp(palette[0], blend);
    uniforms.uHorizon.value.lerp(palette[1], blend);
    // THREE.Color values are linear. Scale after interpolating in the HDR range.
    const hot = uniforms.uLight.value;
    hot.r = THREE.MathUtils.lerp(hot.r, palette[2].r * 2.3, blend);
    hot.g = THREE.MathUtils.lerp(hot.g, palette[2].g * 2.3, blend);
    hot.b = THREE.MathUtils.lerp(hot.b, palette[2].b * 2.3, blend);
    fog.color.copy(uniforms.uHorizon.value).multiplyScalar(0.73);
    key.color.copy(palette[2]);
  });
}
