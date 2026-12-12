import * as THREE from '../vendor/three.module.min.js';

// A vertical slice through the fire. Red carries heat, green unburnt gas.
// Transport in normalized distances per 1/30 s so both resolutions burn at the same rate.
function convection(size) {
  const count = size * size;
  let field = new Uint8Array(count * 2), next = new Uint8Array(count * 2);
  const texture = new THREE.DataTexture(field, size, size, THREE.RGFormat);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  const dx = new Float32Array(count), dy = new Float32Array(count);
  const source = new Float32Array(count);
  // Curl of a periodic stream function. Rising gas encounters eddies of several scales.
  const sin = new Float32Array(size), cos = new Float32Array(size);
  for (const k of [3, 5, 9, 17]) {
    for (let x = 0; x < size; x++) {
      const a = 2 * Math.PI * x / size * k + k;
      sin[x] = Math.sin(a);
      cos[x] = Math.cos(a);
    }
    for (let y = 0; y < size; y++) {
      const b = 2 * Math.PI * y / size * (k - 1);
      const across = Math.cos(b) * (k - 1) / (k * k), up = Math.sin(b) / k;
      for (let x = 0; x < size; x++) {
        dx[y * size + x] += sin[x] * across;
        dy[y * size + x] -= cos[x] * up;
      }
    }
  }
  for (let x = 0; x < size; x++) {
    const u = x / size;
    const height = 0.125 + 0.032 * Math.sin(17 * u) + 0.018 * Math.sin(42 * u);
    const fuel = Math.exp(-((u - 0.5) ** 6) * 950) * (0.76 + 0.24 * Math.sin(u * 64));
    for (let y = 0; y < size * 0.35; y++) {
      const band = (y / size - height) / 0.049;
      source[y * size + x] = fuel * Math.exp(-band * band);
    }
  }

  let tick = 0, intensity = 0;
  function step(heat) {
    tick++;
    const offset = Math.floor(tick * size * 0.018) % size;
    const drift = Math.floor(size * (0.5 + 0.22 * Math.sin(tick * 0.071)));
    let light = 0;
    for (let y = 1; y < size - 1; y++) {
      const row = ((y + size - offset) % size) * size;
      for (let x = 1; x < size - 1; x++) {
        const i = y * size + x, j = row + (x + drift) % size;
        const hot = field[2 * i] / 255;
        // Backtrace the parcel: buoyancy, lateral draught and entrainment towards the plume.
        const px = Math.min(size - 1.001, Math.max(0, x - size * (0.043 * dx[j] + 0.003) + (x - size / 2) * 0.017));
        const py = Math.max(0, y - size * (0.014 + 0.017 * hot + 0.021 * dy[j]));
        const ix = Math.floor(px), iy = Math.floor(py);
        const fx = px - ix, fy = py - iy;
        const a = (iy * size + ix) * 2, b = a + size * 2;
        const w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy;
        const temp = field[a] * w0 + field[a + 2] * w1 + field[b] * w2 + field[b + 2] * w3;
        const gas = field[a + 1] * w0 + field[a + 3] * w1 + field[b + 1] * w2 + field[b + 3] * w3;
        const feed = source[i] * (0.55 + heat * 0.55) * Math.max(0, 1 + 1.9 * dy[j]);
        const burnt = Math.min(gas, temp * 0.13);
        const value = Math.min(255, Math.max(0, temp + 0.48 * burnt - 13 + 115 * feed));
        next[2 * i] = value;
        next[2 * i + 1] = Math.min(255, gas - burnt + feed * 76);
        light += value;
      }
    }
    const swap = field;
    field = next;
    next = swap;
    intensity = light / (count * 255);
  }

  let last = -1;
  function advance(time, heat) {
    // Warm up once, not on every return to the tab. A stopped clock freezes the simulation.
    const frame = Math.floor(time * 30);
    if (frame === last) return intensity;
    const steps = last < 0 ? 25 : Math.min(3, Math.max(1, frame - last));
    for (let i = 0; i < steps; i++) step(heat);
    last = frame;
    texture.image.data = field;
    texture.needsUpdate = true;
    return intensity;
  }
  return { texture, advance };
}

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

// Sub-cell distortion follows the updraft. Use a single emission ramp, not overlapping
// additive cards: their edges clip to white and leave horizontal seams across the fire.
const fragmentShader = `
  uniform sampler2D field;
  uniform float seconds, heat;
  varying vec2 vUv;
  float hash(vec2 p) {
    vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+1.), f.x), f.y) - 0.5;
  }
  void main() {
    vec2 uv = vUv;
    vec2 p = vec2(uv.x * 13., (uv.y - seconds * 0.64) * 5.);
    float eddy = noise(p) + 0.5 * noise(p * 2.3) + 0.24 * noise(p * 5.6);
    float curl = noise(p.yx * 1.7 + eddy * 2.);
    vec2 q = uv + vec2(eddy * 0.09 + curl * 0.035, curl * 0.046);
    vec2 gas = texture2D(field, q).rg;
    float edge = smoothstep(0., 0.09, uv.y) * (1. - smoothstep(0.76, 1., uv.y));
    edge *= smoothstep(0., 0.12, min(uv.x, 1. - uv.x));
    float t = gas.r * edge * (0.84 + 0.14 * heat + eddy * 0.48 + curl * 0.21);
    float sheet = smoothstep(0.08, 0.42, t) - smoothstep(0.42, 0.86, t);
    float core = smoothstep(0.45, 1.12, t + 0.12 * gas.g);
    vec3 light = mix(vec3(0.83,0.12,0.018), vec3(1.,0.54,0.035), smoothstep(0.08,0.55,t));
    light = mix(light, vec3(1.,0.99,0.81), core);
    light += vec3(0.15,0.14,0.036) * sheet * smoothstep(-0.2,0.42,eddy);
    gl_FragColor = vec4(light, smoothstep(0.035,0.45,t) * 0.98);
  }`;

export function createHearth(oven, compact, random, puff) {
  const bed = new THREE.Group();
  bed.position.set(-1.48, 0.018, -13.1);
  bed.rotation.y = 0.48;
  oven.add(bed);
  const flow = convection(compact ? 96 : 160);
  const uniforms = { field: { value: flow.texture }, seconds: { value: 0 }, heat: { value: 0 } };
  const flame = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 3.65), new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false,
  }));
  flame.position.set(0, 1.79, -0.07);
  bed.add(flame);

  // Broken bark, with live cracks glowing through charcoal, including the cut ends.
  const bark = new THREE.ShaderMaterial({
    uniforms, vertexShader,
    fragmentShader: `
      varying vec2 vUv;
      uniform float heat;
      void main() {
        vec2 p = vUv * vec2(19., 7.);
        p.x += 0.14 * sin(3. * p.y + p.x) + 0.045 * sin(15. * p.y);
        p.y += 0.28 * sin(p.x * 0.68);
        vec2 cracks = abs(fract(p) - 0.5);
        float c = smoothstep(0.41, 0.5, max(cracks.x, cracks.y));
        float fuel = 0.5 + 0.5 * sin(p.x * 1.6 + sin(p.y * 1.8)) * cos(p.y * 2.3);
        vec3 coal = mix(vec3(.055,.032,.025),vec3(.28,.11,.045),fuel);
        coal += vec3(1.,.32,.018) * c * fuel * fuel * (0.4 + heat);
        gl_FragColor = vec4(coal, 1.);
      }`,
  });
  for (const [x, y, z, angle, length] of [[-0.16, 0.16, 0.31, 0.08, 2.32], [0.02, 0.16, -0.36, -0.13, 1.92], [-0.28, 0.46, 0.05, 0.9, 1.45]]) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.17, length, 11), bark);
    log.rotation.set(0, angle, Math.PI / 2);
    log.position.set(x, y, z);
    bed.add(log);
  }
  const coal = new THREE.MeshBasicMaterial();
  const coals = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1), coal, compact ? 90 : 160);
  const stone = new THREE.Object3D(), tint = new THREE.Color();
  for (let i = 0; i < coals.count; i++) {
    const r = 0.04 + random() * 0.095;
    stone.position.set((random() - 0.5) * 2.7, r * 0.4, (random() - 0.5) * 1.34);
    stone.scale.set(r * 1.5, r * 0.67, r);
    stone.rotation.y = random() * Math.PI;
    stone.updateMatrix();
    coals.setMatrixAt(i, stone.matrix);
    const hot = random() ** 2;
    coals.setColorAt(i, tint.setRGB(0.012 + 1.85 * hot, 0.004 + 0.19 * hot ** 3, 0.002 + hot * 0.006));
  }
  bed.add(coals);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: 0xff711a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.scale.set(6, 4.4, 1);
  glow.position.set(0, 0.94, 0.58);
  bed.add(glow);

  const flecks = new THREE.BufferAttribute(new Float32Array(14 * 3), 3);
  const sparks = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', flecks),
    new THREE.PointsMaterial({ size: 0.11, color: 0xffbf55, map: puff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.frustumCulled = false;
  bed.add(sparks);

  return (time, heat) => {
    const energy = flow.advance(time, heat);
    const light = heat * (0.5 + 3.5 * energy);
    uniforms.seconds.value = time;
    uniforms.heat.value = light;
    glow.material.opacity = 0.26 * light;
    coal.color.setScalar(0.4 + light);
    for (let i = 0; i < flecks.count; i++) {
      const age = (time * (0.29 + (i % 4) * 0.045) + i * 0.618) % 1;
      const x = Math.sin(i * 5) * 0.96 + age * (0.48 + 0.24 * Math.sin(10 * age + i));
      flecks.setXYZ(i, x, 0.12 + age * (2.9 + 0.45 * Math.sin(i)), 0.27 + 0.3 * Math.cos(i + age));
    }
    flecks.needsUpdate = true;
    sparks.material.opacity = Math.min(1, light);
    return light;
  };
}
