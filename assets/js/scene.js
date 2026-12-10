// The bench scene: one pizza, from flour to table. Everything is a pure function of the
// scene time T (0..8, set by the scroll) plus a clock for the ambient loops (fire, steam, dust).
//
//   0.0–0.2 mise en place     2.2–3.0 the ball rises       5.2–6.0 peel, into the oven
//   0.2–1.0 well, water, yeast 3.2–3.9 stretched by hand    6.0–6.8 baking
//   1.0–1.9 mixed and kneaded  3.9–5.0 tomato, mozzarella…  6.8–8.0 out, steaming
import * as THREE from '../vendor/three.module.min.js';

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ramp = (t, a, b) => clamp01((t - a) / (b - a));
const smooth = (x) => x * x * (3 - 2 * x);
const span = (t, a, b) => smooth(ramp(t, a, b));
const outCubic = (x) => 1 - Math.pow(1 - x, 3);

// Piecewise keyframes [[t, value], …], eased between neighbours; value is a number or an array.
function key(t, frames, easing = smooth) {
  if (t <= frames[0][0]) return frames[0][1];
  for (let i = 1; i < frames.length; i++) {
    if (t <= frames[i][0]) {
      const [t0, a] = frames[i - 1];
      const [t1, b] = frames[i];
      const w = easing(ramp(t, t0, t1));
      return typeof a === 'number' ? lerp(a, b, w) : a.map((v, n) => lerp(v, b[n], w));
    }
  }
  return frames[frames.length - 1][1];
}

function hash3(x, y, z) {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return h - Math.floor(h);
}
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = smooth(x - xi), yf = smooth(y - yi), zf = smooth(z - zi);
  const c = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz);
  return lerp(
    lerp(lerp(c(0, 0, 0), c(1, 0, 0), xf), lerp(c(0, 1, 0), c(1, 1, 0), xf), yf),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), xf), lerp(c(0, 1, 1), c(1, 1, 1), xf), yf),
    zf,
  );
}
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// ---------- painted textures ----------

function paint(size, draw, { repeat } = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
  }
  return tex;
}

const stoneTexture = () => paint(512, (g, s) => {
  const rnd = seeded(11);
  g.fillStyle = '#272a30';
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 5200; i++) {
    const l = 28 + rnd() * 34;
    g.fillStyle = `hsla(${205 + rnd() * 25}, 9%, ${l}%, ${0.25 + rnd() * 0.4})`;
    const r = rnd() * 1.7 + 0.3;
    g.beginPath();
    g.arc(rnd() * s, rnd() * s, r, 0, 7);
    g.fill();
  }
  g.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    g.strokeStyle = `rgba(190, 200, 210, ${0.03 + rnd() * 0.05})`;
    g.lineWidth = 0.6 + rnd() * 1.6;
    g.beginPath();
    let x = rnd() * s, y = rnd() * s;
    g.moveTo(x, y);
    for (let k = 0; k < 6; k++) {
      x += (rnd() - 0.3) * 150;
      y += (rnd() - 0.5) * 120;
      g.lineTo(x, y);
    }
    g.stroke();
  }
}, { repeat: 20 });

const dustTexture = () => paint(1024, (g, s) => {
  const rnd = seeded(5);
  const haze = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  haze.addColorStop(0, 'rgba(244, 239, 230, 0.34)');
  haze.addColorStop(0.45, 'rgba(244, 239, 230, 0.13)');
  haze.addColorStop(1, 'rgba(244, 239, 230, 0)');
  g.fillStyle = haze;
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 16000; i++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.pow(rnd(), 0.75) * s * 0.5;
    const fall = 1 - d / (s * 0.5);
    g.fillStyle = `rgba(250, 246, 238, ${fall * (0.15 + rnd() * 0.6)})`;
    g.beginPath();
    g.arc(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, 0.35 + rnd() * rnd() * 1.7, 0, 7);
    g.fill();
  }
});

const woodTexture = () => paint(512, (g, s) => {
  const rnd = seeded(23);
  g.fillStyle = '#b98b56';
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 260; i++) {
    const x = rnd() * s;
    g.strokeStyle = `rgba(${rnd() > 0.5 ? '96, 60, 26' : '224, 180, 120'}, ${0.05 + rnd() * 0.16})`;
    g.lineWidth = 0.6 + rnd() * 3;
    g.beginPath();
    g.moveTo(x, 0);
    g.bezierCurveTo(x + (rnd() - 0.5) * 26, s * 0.33, x + (rnd() - 0.5) * 26, s * 0.66, x + (rnd() - 0.5) * 12, s);
    g.stroke();
  }
});

// Fine grain for the bump of flour and of the dough's skin.
const grainTexture = () => paint(256, (g, s) => {
  const rnd = seeded(41);
  g.fillStyle = '#808080';
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 9000; i++) {
    const l = Math.floor(rnd() * 255);
    g.fillStyle = `rgba(${l}, ${l}, ${l}, ${0.2 + rnd() * 0.5})`;
    g.beginPath();
    g.arc(rnd() * s, rnd() * s, 0.4 + rnd() * 1.6, 0, 7);
    g.fill();
  }
}, { repeat: 7 });

const sauceTexture = () => paint(512, (g, s) => {
  const rnd = seeded(61);
  g.fillStyle = '#ad1d0d';
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = rnd() > 0.5 ? `rgba(120, 14, 6, ${0.1 + rnd() * 0.22})` : `rgba(226, 70, 30, ${0.08 + rnd() * 0.18})`;
    g.beginPath();
    g.ellipse(rnd() * s, rnd() * s, 8 + rnd() * 34, 6 + rnd() * 22, rnd() * 3, 0, 7);
    g.fill();
  }
  for (let i = 0; i < 520; i++) {
    g.fillStyle = `rgba(244, 128, 70, ${0.15 + rnd() * 0.3})`;
    g.beginPath();
    g.arc(rnd() * s, rnd() * s, 0.8 + rnd() * 2.2, 0, 7);
    g.fill();
  }
});

const leafTexture = () => paint(256, (g, s) => {
  const side = g.createLinearGradient(0, 0, s, 0);
  side.addColorStop(0, '#2f7a2e');
  side.addColorStop(0.5, '#4b9c40');
  side.addColorStop(1, '#2f7a2e');
  g.fillStyle = side;
  g.fillRect(0, 0, s, s);
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(176, 222, 140, 0.75)';
  g.lineWidth = 3.5;
  g.beginPath();
  g.moveTo(s / 2, s);
  g.lineTo(s / 2, 6);
  g.stroke();
  g.strokeStyle = 'rgba(176, 222, 140, 0.4)';
  g.lineWidth = 1.8;
  for (let i = 1; i < 7; i++) {
    const y = s - i * (s / 7.4);
    for (const dir of [-1, 1]) {
      g.beginPath();
      g.moveTo(s / 2, y);
      g.quadraticCurveTo(s / 2 + dir * s * 0.22, y - s * 0.07, s / 2 + dir * s * 0.46, y - s * 0.17);
      g.stroke();
    }
  }
});

const puffTexture = () => paint(128, (g, s) => {
  const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.35, 'rgba(255,255,255,0.5)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, s, s);
});

// ---------- the dough: one surface of revolution, blended between eight profiles ----------

const TOP = 0.78; // share of each profile that runs from the top centre out to the edge

function profiles() {
  const top = (v) => v / TOP;
  const under = (v) => (v - TOP) / (1 - TOP);
  // Flat shapes end on the bench: their underside collapses onto the edge, so it adds nothing to the normals.
  const mound = (v) => (v < TOP
    ? [1.75 * top(v), 1.22 * Math.pow(1 - top(v), 1.3) * (1 - 0.13 * Math.exp(-((top(v) / 0.13) ** 2)))]
    : [1.75, 0]);
  const well = (v) => {
    if (v >= TOP) return [2.05, 0];
    const s = top(v);
    return [2.05 * s, 0.05 * (1 - s) * (1 - s) + 0.58 * Math.exp(-(((s - 0.64) / 0.2) ** 2)) * (1 - s * s * s)];
  };
  const ball = (radius, squash) => (v) => {
    const phi = Math.PI * (v < TOP ? 0.72 * top(v) : 0.72 + 0.28 * under(v));
    return [radius * Math.sin(phi), radius * squash * (Math.max(Math.cos(phi), -0.86) + 0.86)];
  };
  const disc = (radius, base, rim, rimAt, rimWidth) => (v) => {
    const bump = (s) => Math.exp(-(((s - rimAt) / rimWidth) ** 2));
    if (v < TOP) {
      const s = top(v);
      return [radius * s, base + rim * bump(s)];
    }
    const u = under(v);
    const edge = base + rim * bump(1);
    if (u < 0.4) {
      const w = u / 0.4;
      return [radius + 0.55 * edge * Math.sin(Math.PI * w), edge * Math.cos(w * Math.PI * 0.5)];
    }
    return [radius * (1 - 0.4 * (u - 0.4) / 0.6), 0];
  };
  return [
    mound,                              // 0 flour
    well,                               // 1 the well
    ball(1.28, 0.6),                    // 2 shaggy mass
    ball(1.1, 0.84),                    // 3 kneaded ball
    ball(1.42, 0.78),                   // 4 risen
    ball(1.75, 0.17),                   // 5 pressed
    disc(2.05, 0.07, 0.17, 0.89, 0.09), // 6 stretched, with its cornicione
    disc(2.0, 0.06, 0.3, 0.87, 0.105),  // 7 baked
  ];
}

function makeDough(detail) {
  const A = detail, V = Math.round(detail * 0.66);
  const cols = A + 1, rows = V + 1, count = cols * rows;
  const shapes = profiles().map((fn) => {
    const r = new Float32Array(rows), y = new Float32Array(rows);
    for (let j = 0; j < rows; j++) [r[j], y[j]] = fn(j / V);
    return { r, y };
  });

  const position = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const seed = new Float32Array(count * 3);
  const rim = new Float32Array(count);
  const grain = new Float32Array(count);   // -1..1, the lumps of a shaggy dough
  const blister = new Float32Array(count); // 0..1, bubbles on a baked rim
  const cos = new Float32Array(cols), sin = new Float32Array(cols);
  const sway = new Float32Array(cols);     // -1..1, a hand-stretched disc is never a circle
  const surface = new Float32Array(rows);  // 1 on top, fading to 0 under the dough
  const rimRow = new Float32Array(rows);

  for (let i = 0; i < cols; i++) {
    cos[i] = Math.cos((i / A) * Math.PI * 2);
    sin[i] = Math.sin((i / A) * Math.PI * 2);
    sway[i] = noise3(cos[i] * 1.4 + 11, sin[i] * 1.4 + 5, 0.5) * 2 - 1;
  }
  for (let j = 0; j < rows; j++) {
    const v = j / V;
    const u = (v - TOP) / (1 - TOP);
    surface[j] = v < TOP ? 1 : 1 - ramp(u, 0, 0.3);
    rimRow[j] = v < TOP ? span(v / TOP, 0.7, 0.88) : 1 - ramp(u, 0, 0.2);
    const spread = 0.25 + Math.sin(Math.PI * Math.min(v / TOP, 1) * 0.5);
    for (let i = 0; i < cols; i++) {
      const n = j * cols + i;
      const x = cos[i] * spread, z = sin[i] * spread;
      grain[n] = (noise3(x * 1.9 + 3, z * 1.9 + 7, v * 5) * 0.65 + noise3(x * 4.3, z * 4.3, v * 11 + 2) * 0.35) * 2 - 1;
      blister[n] = Math.max(0, noise3(cos[i] * 5.5 + 9, sin[i] * 5.5 + 4, v * 16) - 0.42) * 1.9;
      seed[n * 3] = x;
      seed[n * 3 + 1] = v * 2.2;
      seed[n * 3 + 2] = z;
      uv[n * 2] = 0.5 + x * 0.4;
      uv[n * 2 + 1] = 0.5 + z * 0.4;
      rim[n] = rimRow[j];
    }
  }

  const index = [];
  for (let j = 0; j < V; j++) {
    for (let i = 0; i < A; i++) {
      const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1;
      index.push(a, b, c, b, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
  geometry.setAttribute('aRim', new THREE.BufferAttribute(rim, 1));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(index);

  const bake = { value: 0 };
  const material = new THREE.MeshStandardMaterial({ color: 0xf2ede3, roughness: 1, bumpMap: grainTexture(), bumpScale: 3 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uBake = bake;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aSeed;\nattribute float aRim;\nvarying vec3 vSeed;\nvarying float vRim;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSeed = aSeed;\nvRim = aRim;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uBake;
varying vec3 vSeed;
varying float vRim;
float crustHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float crustNoise(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(crustHash(i), crustHash(i + vec3(1, 0, 0)), f.x), mix(crustHash(i + vec3(0, 1, 0)), crustHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(crustHash(i + vec3(0, 0, 1)), crustHash(i + vec3(1, 0, 1)), f.x), mix(crustHash(i + vec3(0, 1, 1)), crustHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float crustA = crustNoise(vSeed * 7.0);
float crustB = crustNoise(vSeed * 19.0 + 5.0);
float golden = uBake * smoothstep(0.05, 0.85, vRim + crustA * 0.4);
float floured = smoothstep(0.6, 0.86, crustNoise(vSeed * 43.0)) * (1.0 - uBake * 0.8);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.87, 0.8), floured * 0.5);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.66, 0.36, 0.11), golden * 0.9);
float leopard = smoothstep(0.62, 0.73, crustA * 0.5 + crustB * 0.5 + vRim * 0.14) * vRim;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.018, 0.008), leopard * uBake * 0.92);`);
  };

  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const normal = () => geometry.attributes.normal.array;
  let last = '';
  function shape(f, amp, rimAmp) {
    const stamp = `${f.toFixed(4)}|${amp.toFixed(4)}|${rimAmp.toFixed(4)}`;
    if (stamp === last) return;
    last = stamp;
    const k0 = Math.min(Math.floor(f), shapes.length - 1);
    const k1 = Math.min(k0 + 1, shapes.length - 1);
    const w = f - k0;
    const loose = ramp(f, 4.6, 6) * 0.05;
    for (let j = 0; j < rows; j++) {
      const r = lerp(shapes[k0].r[j], shapes[k1].r[j], w);
      const y = lerp(shapes[k0].y[j], shapes[k1].y[j], w);
      const pole = Math.min(1, r * 3);
      for (let i = 0; i < cols; i++) {
        const n = j * cols + i;
        const push = grain[n] * amp * surface[j] + blister[n] * rimAmp * rim[n];
        const rr = (r + push * 0.55 * pole) * (1 + sway[i] * loose);
        position[n * 3] = rr * cos[i];
        position[n * 3 + 1] = Math.max(0, y + push * pole);
        position[n * 3 + 2] = rr * sin[i];
      }
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.computeVertexNormals();
    // The seam is two columns of the same points: give them one normal.
    const nrm = normal();
    for (let j = 0; j < rows; j++) {
      const a = (j * cols) * 3, b = (j * cols + A) * 3;
      for (let k = 0; k < 3; k++) {
        const m = (nrm[a + k] + nrm[b + k]) * 0.5;
        nrm[a + k] = m;
        nrm[b + k] = m;
      }
    }
    geometry.attributes.normal.needsUpdate = true;
    geometry.computeBoundingSphere();
  }

  return { mesh, material, bake, shape };
}

// ---------- props ----------

function lathe(points, material, segments = 40) {
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), segments), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function lump(radius, detail, wobble, seedOffset) {
  const g = new THREE.IcosahedronGeometry(radius, detail);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + (noise3(x * 4 + seedOffset, y * 4, z * 4) - 0.5) * wobble;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  // A lump is a sphere pushed about: the sphere's own normals keep it smooth.
  const normals = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = Math.hypot(x, y, z) || 1;
    normals.setXYZ(i, x / d, y / d, z / d);
  }
  return g;
}

function leafGeometry(length, width) {
  const g = new THREE.PlaneGeometry(width, length, 6, 10);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = clamp01(p.getY(i) / length + 0.5); // 0 stem → 1 tip
    const side = p.getX(i) / (width * 0.5);
    const outline = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(v, 0.8))), 0.75);
    const x = side * outline * width * 0.5;
    p.setXYZ(i, x, p.getY(i), 0.55 * x * x / width + 0.07 * Math.sin(v * Math.PI) * length - Math.abs(side) * 0.012);
  }
  g.rotateX(-Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

// ---------- the scene ----------

export function createBench(canvas, { compact = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, compact ? 1.5 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const NIGHT = new THREE.Color(0x0b0c10);
  const DAWN = new THREE.Color(0x2a1c14);
  const scene = new THREE.Scene();
  scene.background = NIGHT.clone();
  scene.fog = new THREE.FogExp2(NIGHT.clone(), 0.034);

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);

  // What the glossy things reflect: the lamp overhead, the oven behind, a cold window to the left.
  {
    const room = new THREE.Scene();
    room.add(new THREE.Mesh(new THREE.SphereGeometry(30, 16, 8), new THREE.MeshBasicMaterial({ color: 0x08090c, side: THREE.BackSide })));
    const panel = (hex, power, w, h, at) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(power), side: THREE.DoubleSide }));
      m.position.set(...at);
      m.lookAt(0, 0, 0);
      room.add(m);
    };
    panel(0xffd9a8, 10, 6, 6, [2, 10, 3]);
    panel(0xff7a2f, 4, 9, 4, [0, 2, -14]);
    panel(0x6f8fbf, 1.3, 10, 6, [-14, 5, 2]);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(room, 0.03).texture;
    scene.environmentIntensity = 0.5;
    pmrem.dispose();
  }

  // Lights
  const sky = new THREE.HemisphereLight(0x3a4452, 0x1a120c, 0.5);
  scene.add(sky);
  const lamp = new THREE.SpotLight(0xffdcb0, 330, 40, 0.52, 0.9, 2);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(compact ? 1024 : 2048, compact ? 1024 : 2048);
  lamp.shadow.camera.near = 3;
  lamp.shadow.camera.far = 22;
  lamp.shadow.bias = -0.0004;
  lamp.shadow.normalBias = 0.03;
  lamp.shadow.radius = 5;
  scene.add(lamp, lamp.target);
  const cold = new THREE.DirectionalLight(0x6f8fbf, 0.55);
  cold.position.set(-6, 4, -5);
  scene.add(cold);
  const fire = new THREE.PointLight(0xff7a2a, 10, 30, 2);
  fire.position.set(-1.1, 1.5, -11.2);
  scene.add(fire);
  const mouth = new THREE.PointLight(0xff8a3a, 6, 16, 2); // the oven's breath on the bench
  mouth.position.set(0, 1.4, -6.2);
  scene.add(mouth);

  // Bench
  const stone = new THREE.MeshStandardMaterial({ map: stoneTexture(), roughness: 0.62, metalness: 0.05 });
  const bench = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), stone);
  bench.rotation.x = -Math.PI / 2;
  bench.receiveShadow = true;
  scene.add(bench);
  const dusting = new THREE.Mesh(
    new THREE.PlaneGeometry(8.4, 8.4),
    new THREE.MeshStandardMaterial({ map: dustTexture(), transparent: true, depthWrite: false, roughness: 1 }),
  );
  dusting.rotation.x = -Math.PI / 2;
  dusting.position.y = 0.004;
  dusting.receiveShadow = true;
  scene.add(dusting);

  // Oven: a wall, an arch of bricks, a vault with the fire inside.
  const oven = new THREE.Group();
  scene.add(oven);
  const WALL = -7, HALF = 2.65, SPRING = 1.2, RISE = 1.5;
  {
    const face = new THREE.Shape();
    face.moveTo(-22, 0);
    face.lineTo(22, 0);
    face.lineTo(22, 14);
    face.lineTo(-22, 14);
    face.closePath();
    const hole = new THREE.Path();
    hole.moveTo(-HALF, 0);
    hole.lineTo(-HALF, SPRING);
    hole.absellipse(0, SPRING, HALF, RISE, Math.PI, 0, true);
    hole.lineTo(HALF, 0);
    hole.closePath();
    face.holes.push(hole);
    const wall = new THREE.Mesh(
      new THREE.ExtrudeGeometry(face, { depth: 0.9, bevelEnabled: false, curveSegments: 40 }),
      new THREE.MeshStandardMaterial({ color: 0x2d2824, roughness: 0.96 }),
    );
    wall.position.z = WALL - 0.9;
    wall.receiveShadow = true;
    oven.add(wall);

    const rnd = seeded(31);
    const spots = [];
    for (let i = 0; i < 3; i++) {
      spots.push({ x: -HALF - 0.33, y: 0.21 + i * 0.4, a: 0 });
      spots.push({ x: HALF + 0.33, y: 0.21 + i * 0.4, a: 0 });
    }
    const N = 19;
    for (let i = 0; i < N; i++) {
      const a = Math.PI * (i + 0.5) / N;
      const x = Math.cos(a) * (HALF + 0.33), y = SPRING + Math.sin(a) * (RISE + 0.33);
      spots.push({ x, y, a: Math.atan2(Math.sin(a) / (RISE + 0.33), Math.cos(a) / (HALF + 0.33)) });
    }
    const bricks = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.62, 0.37, 0.42),
      new THREE.MeshStandardMaterial({ roughness: 0.9 }),
      spots.length,
    );
    const m = new THREE.Object3D();
    const tint = new THREE.Color();
    spots.forEach((s, i) => {
      m.position.set(s.x, s.y, WALL + 0.08);
      m.rotation.set(0, 0, s.a);
      m.scale.set(1, 1 + (rnd() - 0.5) * 0.08, 1 + rnd() * 0.25);
      m.updateMatrix();
      bricks.setMatrixAt(i, m.matrix);
      bricks.setColorAt(i, tint.setHSL(0.035 + rnd() * 0.03, 0.42 + rnd() * 0.16, 0.24 + rnd() * 0.12));
    });
    bricks.castShadow = true;
    bricks.receiveShadow = true;
    oven.add(bricks);

    const vault = new THREE.Mesh(
      new THREE.SphereGeometry(4.3, 40, 24),
      new THREE.MeshStandardMaterial({ color: 0x4a2a1a, roughness: 0.95, side: THREE.BackSide }),
    );
    vault.scale.y = 0.9;
    vault.position.set(0, 0, -10.6);
    oven.add(vault);
    const hearth = new THREE.Mesh(
      new THREE.CircleGeometry(4.2, 48),
      new THREE.MeshStandardMaterial({ color: 0x6a5647, roughness: 0.9 }),
    );
    hearth.rotation.x = -Math.PI / 2;
    hearth.position.set(0, 0.006, -10.6);
    hearth.receiveShadow = true;
    oven.add(hearth);

    const logMat = new THREE.MeshStandardMaterial({ color: 0x0c0705, roughness: 1, emissive: 0xff4a12, emissiveIntensity: 0.1 });
    [[-2.5, 0.2, -12.3, 0.5], [-1.7, 0.2, -12.9, -0.4], [-2.1, 0.52, -12.6, 1.2]].forEach(([x, y, z, r]) => {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 1.7, 10), logMat);
      log.rotation.set(Math.PI / 2, 0, r);
      log.position.set(x, y, z);
      oven.add(log);
    });
    oven.userData.logMat = logMat;
  }

  const flameMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uLevel: { value: 0.3 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      precision highp float;
      varying vec2 vUv;
      uniform float uTime, uLevel;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 p) { return 0.5 * n(p) + 0.25 * n(p * 2.03) + 0.125 * n(p * 4.01); }
      void main() {
        float x = (vUv.x - 0.5) * 2.0;
        float f = fbm(vec2(vUv.x * 4.0, vUv.y * 2.6 - uTime * 1.7));
        float body = (1.0 - vUv.y) * (1.0 + 0.55 * uLevel) - x * x * 1.15 + (f - 0.45) * 1.15 - 0.42;
        float a = smoothstep(0.0, 0.45, body);
        vec3 col = mix(vec3(1.0, 0.22, 0.02), vec3(1.0, 0.8, 0.36), smoothstep(0.15, 0.9, body));
        gl_FragColor = vec4(col * a * (0.45 + uLevel), a);
      }`,
  });
  [[-2.1, 1.55, -12.5, 3.6, 3.1, 0.55], [-0.6, 1.2, -13.4, 2.6, 2.4, 0.2]].forEach(([x, y, z, w, h, ry]) => {
    const flame = new THREE.Mesh(new THREE.PlaneGeometry(w, h), flameMat);
    flame.position.set(x, y, z);
    flame.rotation.y = ry;
    oven.add(flame);
  });

  const puff = puffTexture();
  const ember = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: 0xff6a1c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 }));
  ember.scale.set(9, 6, 1);
  ember.position.set(-0.6, 1.3, -11.6);
  oven.add(ember);

  // Mise en place
  const props = new THREE.Group();
  scene.add(props);
  const shadowed = (mesh) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  const glass = new THREE.Group();
  const GLASS_HOME = [-3.15, 0, -0.9];
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xd6e8f0, transparent: true, opacity: 0.26, roughness: 0.04, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 2.2 });
  const tumbler = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.36, 1.05, 36, 1, true).translate(0, 0.525, 0), glassMat);
  const tumblerBase = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.07, 36).translate(0, 0.035, 0), glassMat);
  const waterMat = new THREE.MeshPhysicalMaterial({ color: 0x9ccbe0, transparent: true, opacity: 0.55, roughness: 0.05, depthWrite: false, envMapIntensity: 1.6 });
  const water = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.345, 0.82, 32).translate(0, 0.41, 0), waterMat);
  water.position.y = 0.07;
  glass.add(water, tumbler, tumblerBase);
  tumbler.castShadow = true;
  props.add(glass);
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 1, 10).translate(0, -0.5, 0), waterMat);
  props.add(stream);
  const puddle = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshPhysicalMaterial({ color: 0xa9cfdd, transparent: true, opacity: 0.6, roughness: 0.03, depthWrite: false, envMapIntensity: 1.8 }));
  puddle.rotation.x = -Math.PI / 2;
  props.add(puddle);

  const yeast = shadowed(new THREE.Mesh(lump(0.34, 3, 0.16, 2).scale(1, 0.72, 1), new THREE.MeshStandardMaterial({ color: 0xcdb48c, roughness: 0.95 })));
  const YEAST_HOME = [2.85, 0.22, 1.35];
  props.add(yeast);
  const yeastPaper = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.9 }));
  yeastPaper.rotation.set(-Math.PI / 2, 0, 0.5);
  yeastPaper.position.set(YEAST_HOME[0], 0.008, YEAST_HOME[2]);
  yeastPaper.receiveShadow = true;
  props.add(yeastPaper);

  const ceramic = new THREE.MeshStandardMaterial({ color: 0x46566a, roughness: 0.35, side: THREE.DoubleSide });
  const saltBowl = lathe([[0, 0.03], [0.3, 0.03], [0.5, 0.26], [0.46, 0.27], [0.28, 0.07], [0, 0.07]], ceramic);
  const SALT_HOME = [-3.1, 0, 1.2];
  saltBowl.position.set(...SALT_HOME);
  props.add(saltBowl);
  const saltHeap = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 12).scale(1, 0.36, 1), new THREE.MeshStandardMaterial({ color: 0xf6f4ef, roughness: 1 }));
  saltHeap.position.set(SALT_HOME[0], 0.13, SALT_HOME[2]);
  props.add(saltHeap);
  const GRAINS = 16;
  const grains = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 6, 4), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }), GRAINS);
  grains.frustumCulled = false;
  props.add(grains);
  const grainEnd = Array.from({ length: GRAINS }, (_, i) => {
    const a = i * 2.4, r = 0.15 + (i % 5) * 0.11;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });

  const bottle = lathe(
    [[0, 0], [0.3, 0], [0.33, 0.06], [0.33, 0.95], [0.29, 1.12], [0.13, 1.4], [0.1, 1.72], [0.13, 1.74], [0.13, 1.82], [0, 1.82]],
    new THREE.MeshPhysicalMaterial({ color: 0x2f3d12, roughness: 0.1, clearcoat: 1, envMapIntensity: 2 }),
  );
  bottle.position.set(-3.75, 0, -2.7);
  props.add(bottle);
  const cork = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.16, 12), new THREE.MeshStandardMaterial({ color: 0xb08a5a, roughness: 0.9 })));
  cork.position.set(-3.75, 1.88, -2.7);
  props.add(cork);

  const tomatoMat = new THREE.MeshPhysicalMaterial({ color: 0xc4261a, roughness: 0.3, clearcoat: 0.3, envMapIntensity: 1 });
  const calyxMat = new THREE.MeshStandardMaterial({ color: 0x3d6a2c, roughness: 0.8 });
  [[3.0, -2.5, 0.47], [3.8, -1.85, 0.4], [3.15, -3.45, 0.43]].forEach(([x, z, r], i) => {
    const t = shadowed(new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20).scale(1, 0.86, 1), tomatoMat));
    t.position.set(x, r * 0.86, z);
    t.rotation.set(0.15 * i, i, 0.1);
    props.add(t);
    const calyx = new THREE.Mesh(new THREE.ConeGeometry(r * 0.42, r * 0.12, 5), calyxMat);
    calyx.position.set(x, r * 1.72, z);
    props.add(calyx);
  });

  const dish = lathe([[0, 0.02], [0.5, 0.02], [0.82, 0.16], [0.8, 0.19], [0.48, 0.06], [0, 0.06]], ceramic);
  dish.position.set(3.4, 0, -0.6);
  props.add(dish);
  const mozzMat = new THREE.MeshPhysicalMaterial({ color: 0xf6f1e4, roughness: 0.42, clearcoat: 0.25, envMapIntensity: 1.2 });
  const mozzBall = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.46, 32, 20).scale(1, 0.84, 1), mozzMat));
  mozzBall.position.set(3.4, 0.44, -0.6);
  props.add(mozzBall);

  const leafMat = new THREE.MeshStandardMaterial({ map: leafTexture(), roughness: 0.5, side: THREE.DoubleSide });
  const leafGeo = leafGeometry(0.62, 0.4);
  [[3.75, 0.62, 0.3], [4.0, 0.42, 1.4], [3.55, 0.4, -0.9], [3.85, 0.95, 2.5]].forEach(([x, z, ry]) => {
    const leaf = shadowed(new THREE.Mesh(leafGeo, leafMat));
    leaf.position.set(x, 0.03, z);
    leaf.rotation.y = ry;
    props.add(leaf);
  });

  // The pizza: dough and everything that lands on it.
  const pizza = new THREE.Group();
  scene.add(pizza);
  const dough = makeDough(compact ? 72 : 108);
  dough.mesh.position.y = 0.012; // clear of the dusting layer, or its thin edge fights for depth
  pizza.add(dough.mesh);
  const FLOUR = new THREE.Color(0xf6f2ea);
  const DOUGH = new THREE.Color(0xe8d4a8);

  const SAUCE = new THREE.Color(0xffffff);
  const SAUCE_BAKED = new THREE.Color(0xc79d92);
  const sauceGeo = new THREE.CircleGeometry(1, 72);
  {
    const p = sauceGeo.attributes.position;
    for (let i = 1; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      const k = 1 + (noise3(x * 2.4 + 5, y * 2.4 + 1, 0) - 0.5) * 0.16;
      p.setXY(i, x * k, y * k);
    }
  }
  const sauce = new THREE.Mesh(sauceGeo, new THREE.MeshPhysicalMaterial({ map: sauceTexture(), bumpMap: grainTexture(), bumpScale: 2.5, roughness: 0.3, clearcoat: 0.4, envMapIntensity: 1.3 }));
  sauce.rotation.x = -Math.PI / 2;
  sauce.position.y = 0.094;
  sauce.receiveShadow = true;
  pizza.add(sauce);

  const MOZZ = new THREE.Color(0xf6f1e4);
  const MOZZ_BAKED = new THREE.Color(0xf3deb0);
  const rnd = seeded(77);
  const pieces = [[0, 0], [0.95, 0.3], [-0.85, 0.55], [0.25, -1.0], [-0.55, -0.75], [1.05, -0.75], [-1.2, -0.2], [0.3, 1.1], [-0.45, 1.25]].map(([x, z], i) => {
    const mesh = shadowed(new THREE.Mesh(lump(0.27, 3, 0.5, i * 3.1), mozzMat.clone()));
    pizza.add(mesh);
    return { mesh, x, z, turn: rnd() * 6, size: 0.85 + rnd() * 0.4 };
  });

  const LEAF = new THREE.Color(0xffffff);
  const LEAF_BAKED = new THREE.Color(0x9a9c7c);
  const basilGeo = leafGeometry(0.72, 0.46);
  const basil = [[0.15, 0.3, 0.4], [-0.7, -0.15, 2.2], [0.85, -0.3, 4.1], [-0.1, -0.85, 5.3], [0.55, 0.85, 1.3]].map(([x, z, ry]) => {
    const mesh = shadowed(new THREE.Mesh(basilGeo, leafMat.clone()));
    pizza.add(mesh);
    return { mesh, x, z, ry };
  });

  const oilPath = new THREE.CatmullRomCurve3(Array.from({ length: 60 }, (_, i) => {
    const t = i / 59, a = t * Math.PI * 2 * 1.9 + 0.6, r = 0.22 + t * 1.2 + 0.09 * Math.sin(a * 3.1);
    return new THREE.Vector3(Math.cos(a) * r, 0.118, Math.sin(a) * r);
  }));
  const oilGeo = new THREE.TubeGeometry(oilPath, 220, 0.015, 6, false);
  const oil = new THREE.Mesh(oilGeo, new THREE.MeshPhysicalMaterial({ color: 0xc79a12, roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.85, envMapIntensity: 2.4 }));
  const OIL_COUNT = oilGeo.index.count;
  pizza.add(oil);

  // Peel
  const peel = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.78 });
  const blade = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.36, 0.06, 64), wood));
  blade.position.y = 0.03;
  const handle = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 6), wood));
  handle.position.set(0, 0.03, 5.2);
  peel.add(blade, handle);
  scene.add(peel);

  // Air: flour in the lamp, steam off the crust.
  const MOTES = compact ? 90 : 170;
  const motePos = new Float32Array(MOTES * 3);
  const moteSeed = Array.from({ length: MOTES }, (_, i) => [hash3(i, 1, 2), hash3(i, 3, 4), hash3(i, 5, 6), hash3(i, 7, 8)]);
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({ map: puff, size: 0.075, color: 0xffe4c2, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  motes.frustumCulled = false;
  scene.add(motes);

  const STEAM = 14;
  const steam = Array.from({ length: STEAM }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: 0xfff1e2, transparent: true, depthWrite: false, opacity: 0 }));
    scene.add(s);
    return s;
  });

  const CAMERA = [
    [0.0, [0, 7.4, 9.0, 0, 0.2, -0.5]],
    [0.6, [0, 5.7, 6.6, 0, 0.3, 0]],
    [1.9, [1.2, 4.3, 5.9, 0, 0.5, 0]],
    [2.2, [3.4, 2.5, 5.5, 0, 0.8, 0]],
    [3.0, [-2.7, 2.9, 5.7, 0, 0.9, 0]],
    [3.3, [-1.0, 5.6, 5.2, 0, 0.4, 0]],
    [3.9, [0, 8.4, 2.9, 0, 0, -0.1]],
    [5.0, [0.9, 6.4, 5.0, 0, 0.1, 0]],
    [5.3, [0, 3.6, 7.6, 0, 0.5, -3]],
    [5.9, [0, 2.7, 0.6, 0, 0.7, -9.6]],
    [6.05, [0, 2.4, -0.9, 0, 0.6, -9.8]],
    [6.8, [0.45, 2.0, -2.5, 0, 0.5, -9.8]],
    [7.3, [2.3, 3.7, 6.3, 0, 0.3, 0]],
    [8.0, [-2.5, 3.1, 5.8, 0, 0.5, 0]],
  ];
  const SHAPE = [[0.2, 0], [0.6, 1], [1.0, 1], [1.4, 2], [1.9, 3], [2.2, 3], [3.0, 4], [3.2, 4], [3.5, 5], [3.9, 6], [6.05, 6], [6.7, 7]];
  const LUMPS = [[0, 0.035], [1, 0.04], [2, 0.17], [3, 0.022], [4, 0.012], [7, 0.012]];

  const eye = new THREE.Vector3(), aim = new THREE.Vector3();
  const tmp = new THREE.Object3D();
  let width = 1, height = 1, aspect = 1;

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || (w === width && h === height)) return;
    width = w;
    height = h;
    aspect = w / h;
    renderer.setSize(w, h, false);
    camera.aspect = aspect;
  }

  // T: scene time. clock: seconds, for the loops. shiftX/shiftY: move the subject by that share of the viewport.
  function draw(T, clock, shiftX = 0, shiftY = 0) {
    resize();

    // Dough
    const f = key(T, SHAPE);
    const bake = span(T, 6.05, 6.75);
    dough.shape(f, key(f, LUMPS, (x) => x), bake * 0.075);
    dough.bake.value = bake;
    dough.material.color.lerpColors(FLOUR, DOUGH, ramp(f, 1, 2));
    dough.material.roughness = lerp(1, 0.72, ramp(f, 1.2, 3));
    dough.material.bumpScale = lerp(1.4, 0.5, ramp(f, 1, 2.6));
    const knead = Math.sin(Math.PI * ramp(T, 1.35, 1.95));
    const beat = Math.sin((T - 1.35) * Math.PI * 2 * 5);
    dough.mesh.scale.set(1 + 0.2 * knead * beat, 1 - 0.1 * knead * Math.abs(beat), 1 - 0.17 * knead * beat);
    dough.mesh.rotation.y = span(T, 1.3, 2.0) * 4.2 + span(T, 3.2, 3.9) * 1.6;

    // Water, yeast, salt
    const lift = span(T, 0.5, 0.72) * (1 - span(T, 1.0, 1.22));
    glass.position.set(lerp(GLASS_HOME[0], -1.3, lift), lerp(0, 1.95, lift), lerp(GLASS_HOME[2], 0.05, lift));
    glass.rotation.z = -1.78 * span(T, 0.62, 0.78) * (1 - span(T, 0.98, 1.12));
    const level = 1 - 0.96 * span(T, 0.74, 0.99);
    water.scale.set(1, Math.max(level, 0.02), 1);
    water.visible = level > 0.05;
    const flowing = ramp(T, 0.73, 0.79), drained = ramp(T, 0.95, 1.01);
    stream.visible = flowing > 0 && drained < 1;
    stream.position.set(-0.36, lerp(1.38, 0.06, drained), 0.05);
    stream.scale.set(1, Math.max(0.001, 1.32 * flowing * (1 - drained)), 1);
    const pool = span(T, 0.76, 1.0);
    puddle.visible = pool > 0 && T < 1.3;
    puddle.scale.setScalar(Math.max(0.001, 0.95 * pool));
    puddle.position.set(0, 0.075 + 0.05 * pool, 0);
    puddle.material.opacity = 0.6 * (1 - span(T, 1.0, 1.28));

    const hop = ramp(T, 0.8, 1.0);
    yeast.visible = hop < 1;
    yeast.position.set(lerp(YEAST_HOME[0], 0.25, smooth(hop)), lerp(YEAST_HOME[1], 0.3, hop) + 1.7 * Math.sin(Math.PI * hop), lerp(YEAST_HOME[2], 0.2, smooth(hop)));
    yeast.rotation.set(hop * 5, 0.5 + hop * 3, 0);
    yeast.scale.setScalar(1 - span(hop, 0.75, 1));

    for (let i = 0; i < GRAINS; i++) {
      const p = ramp(T, 0.88 + i * 0.008, 1.04 + i * 0.008);
      tmp.position.set(lerp(SALT_HOME[0], grainEnd[i][0], p), 0.3 + 1.5 * Math.sin(Math.PI * p), lerp(SALT_HOME[2], grainEnd[i][1], p));
      tmp.scale.setScalar(p > 0 && p < 1 ? 1 : 0);
      tmp.rotation.set(0, 0, 0);
      tmp.updateMatrix();
      grains.setMatrixAt(i, tmp.matrix);
    }
    grains.instanceMatrix.needsUpdate = true;

    // Toppings
    const spread = span(T, 3.92, 4.3);
    sauce.visible = spread > 0;
    sauce.scale.setScalar(Math.max(0.001, 1.6 * spread));
    sauce.rotation.z = (1 - spread) * 2.4;
    sauce.material.color.lerpColors(SAUCE, SAUCE_BAKED, bake);

    pieces.forEach((piece, i) => {
      const p = ramp(T, 4.3 + i * 0.035, 4.46 + i * 0.035);
      const m = piece.mesh;
      m.visible = p > 0;
      const melt = span(bake, 0.15, 0.9);
      const flat = lerp(0.56, 0.2, melt), wide = piece.size * lerp(1, 1.45, melt);
      m.scale.set(wide, flat * piece.size, wide);
      m.position.set(piece.x, lerp(4.6, 0.1 + 0.27 * flat * piece.size * 0.6, p * p), piece.z);
      m.rotation.set((1 - p) * 2, piece.turn + (1 - p) * 3, 0);
      m.material.color.lerpColors(MOZZ, MOZZ_BAKED, melt);
      m.material.roughness = lerp(0.42, 0.26, melt);
    });

    basil.forEach((leaf, i) => {
      const p = ramp(T, 4.66 + i * 0.04, 4.86 + i * 0.04);
      const m = leaf.mesh;
      m.visible = p > 0;
      const q = outCubic(p);
      m.position.set(leaf.x + Math.sin(p * 7 + i) * 0.5 * (1 - q), lerp(3.6, 0.2, q), leaf.z + Math.cos(p * 6 + i * 2) * 0.4 * (1 - q));
      m.rotation.set((1 - q) * 2.6 + 0.12, leaf.ry + (1 - q) * 4, (1 - q) * 1.8 - 0.08);
      m.scale.setScalar(lerp(1, 0.86, bake));
      m.material.color.lerpColors(LEAF, LEAF_BAKED, bake);
    });

    const drizzle = ramp(T, 4.86, 5.0);
    oil.visible = drizzle > 0;
    oilGeo.setDrawRange(0, Math.floor((OIL_COUNT * drizzle) / 3) * 3);

    // Peel and the trip to the oven
    const DEEP = -9.9;
    const travel = lerp(0, DEEP, span(T, 5.45, 5.9)) + lerp(0, -DEEP, span(T, 6.9, 7.3));
    const onPeel = span(T, 5.3, 5.45) * (1 - span(T, 5.92, 6.0)) + span(T, 6.82, 6.9);
    pizza.position.set(0, 0.065 * onPeel, travel);
    let peelZ = lerp(13, 0, span(T, 5.2, 5.45)) + travel;
    if (T > 5.9 && T < 6.9) peelZ = lerp(DEEP, 1.5, span(T, 5.9, 6.1)) + lerp(0, DEEP - 1.5, span(T, 6.72, 6.9));
    peel.position.set(0, 0, peelZ);
    peel.visible = T > 5.15;

    // Light: night, then the fire, then morning.
    const heat = lerp(0.3, 1, span(T, 5.2, 6.0)) * lerp(1, 0.4, span(T, 7.0, 7.6));
    const dawn = span(T, 6.95, 7.8);
    const flicker = 0.86 + 0.14 * Math.sin(clock * 9.1) * Math.sin(clock * 5.3 + 1.7) + 0.05 * Math.sin(clock * 23);
    fire.intensity = 60 * heat * flicker;
    mouth.intensity = 14 * heat * flicker;
    flameMat.uniforms.uTime.value = clock;
    flameMat.uniforms.uLevel.value = heat;
    ember.material.opacity = 0.25 + 0.45 * heat * flicker;
    oven.userData.logMat.emissiveIntensity = 0.02 + 0.1 * heat * flicker;

    const sweep = span(T, 2.2, 3.0) * (1 - span(T, 3.0, 3.3));
    const angle = 1.0 - sweep * 2.3;
    lamp.position.set(Math.sin(angle) * 6.2, 8.6, Math.cos(angle) * 6.2);
    lamp.color.setRGB(1, lerp(0.86, 0.93, dawn), lerp(0.69, 0.84, dawn));
    lamp.intensity = lerp(330, 430, dawn);
    sky.intensity = lerp(0.5, 1.15, dawn);
    cold.intensity = lerp(0.55, 0.2, dawn);
    scene.background.lerpColors(NIGHT, DAWN, dawn * 0.8);
    scene.fog.color.copy(scene.background);

    // Air
    for (let i = 0; i < MOTES; i++) {
      const [a, b, c, d] = moteSeed[i];
      motePos[i * 3] = (a - 0.5) * 9 + Math.sin(clock * 0.11 + d * 40) * 0.5;
      motePos[i * 3 + 1] = 0.3 + ((b + clock * (0.012 + d * 0.018)) % 1) * 5.2;
      motePos[i * 3 + 2] = (c - 0.5) * 8 + Math.cos(clock * 0.09 + d * 30) * 0.5;
    }
    moteGeo.attributes.position.needsUpdate = true;
    motes.material.opacity = 0.55 * (1 - span(T, 5.3, 5.9) * (1 - span(T, 6.9, 7.3)));

    const vapour = span(T, 6.95, 7.4);
    steam.forEach((s, i) => {
      const phase = (clock * 0.11 + i / STEAM + hash3(i, 9, 1) * 0.3) % 1;
      const a = i * 2.4;
      const r = 0.25 + (i % 4) * 0.33;
      s.position.set(
        Math.cos(a) * r + Math.sin(phase * 4 + i) * 0.35 * phase,
        0.35 + phase * 3.6,
        travel + Math.sin(a) * r + Math.cos(phase * 3 + i * 2) * 0.3 * phase,
      );
      const size = 0.8 + phase * 2.1;
      s.scale.set(size, size * 1.6, 1);
      s.material.opacity = vapour * 0.42 * Math.sin(Math.PI * phase) ** 1.4;
      s.material.rotation = i + phase * 1.5;
    });

    // Camera. A portrait screen stands further back so the pizza still fits across it.
    const c = key(T, CAMERA);
    const back = Math.max(1, 0.86 / aspect);
    aim.set(c[3], c[4], c[5]);
    eye.set(c[0], c[1], c[2]).sub(aim).multiplyScalar(back).add(aim);
    eye.x += Math.sin(clock * 0.21) * 0.07;
    eye.y += Math.sin(clock * 0.17 + 1) * 0.05;
    camera.position.copy(eye);
    camera.lookAt(aim);
    camera.setViewOffset(width, height, -shiftX * width, shiftY * height, width, height);

    renderer.render(scene, camera);
  }

  // Shaders compile off the main thread where the browser can: the page stays responsive until `ready`.
  return { draw, ready: renderer.compileAsync(scene, camera) };
}
