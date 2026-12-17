// Scroll sets the recipe (T = 0..8). Touch adds short reactions on top of that pose;
// when each reaction ends, the objects are back where the scroll put them.
//
//   0.2–2.0 mix and fold      3.2–3.9 stretch and toss     5.2–6.8 slide in and bake
//   2.0–3.2 rise during story 3.9–5.0 dress from above     6.8–8.0 out, steaming
import * as THREE from '../vendor/three.module.min.js';
import { createTouches } from './touches.js';
import { createHearth } from './fire.js';
import { createPour } from './pour.js';

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const pulse = t => t >= 1 ? 0 : Math.sin(Math.PI * t) * (1 - t) * 1.7;
const lerp = (a, b, t) => a + (b - a) * t;
const ramp = (t, a, b) => clamp01((t - a) / (b - a));
const smooth = (x) => x * x * (3 - 2 * x);
const span = (t, a, b) => smooth(ramp(t, a, b));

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

function surface(image, x = 1, y = x) {
  const texture = new THREE.Texture(image);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  if (x !== 1 || y !== 1) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(x, y);
  }
  return texture;
}

const dustTexture = () => paint(1024, (g, s) => {
  const rnd = seeded(5);
  const haze = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  haze.addColorStop(0, 'rgba(244, 239, 230, 0.66)');
  haze.addColorStop(0.5, 'rgba(244, 239, 230, 0.24)');
  haze.addColorStop(1, 'rgba(244, 239, 230, 0)');
  g.fillStyle = haze;
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 26000; i++) {
    const a = rnd() * Math.PI * 2;
    const d = (0.25 + rnd() * 0.75) * s * 0.5;
    const fall = 1 - d / (s * 0.5);
    g.fillStyle = `rgba(250, 246, 238, ${fall * (0.15 + rnd() * 0.6)})`;
    g.beginPath();
    g.arc(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, 0.35 + rnd() ** 5 * 3, 0, 7);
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
  // Rounded shoulders roll into a broad, flat footprint rather than a sphere balanced on a point.
  const cushion = (radius, height) => v => {
    if (v >= TOP) return [radius * 0.905 * (1 - under(v)), 0];
    const s = top(v);
    const roll = span(s, 0.8, 1);
    return [radius * (Math.sin(s * Math.PI / 2) - 0.095 * roll), height * Math.cos(s * Math.PI / 2) ** 0.84];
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
    cushion(1.38, 0.63),                 // 2 shaggy mass
    cushion(1.12, 0.96),                 // 3 kneaded dough
    cushion(1.49, 1.18),                 // 4 risen
    cushion(1.69, 0.41),                 // 5 pressed
    disc(2.05, 0.07, 0.17, 0.89, 0.09), // 6 stretched, with its cornicione
    disc(2.0, 0.06, 0.3, 0.87, 0.105),  // 7 baked
  ];
}

function makeDough(detail, bakedPizza) {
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
    sway[i] = noise3(cos[i] * 1.4 + 11, sin[i] * 1.4 + 5, 0.5) * 2 - 1 + 0.39 * Math.sin(i / A * Math.PI * 4);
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
      // Wrap the outer strip of crust around the edge of the dough.
      const radius = v < TOP ? 0.47 * v / TOP : 0.47 + 0.025 * ramp(u, 0, 0.4);
      uv[n * 2] = 0.5 + cos[i] * radius;
      uv[n * 2 + 1] = 0.5 - sin[i] * radius;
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
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(index);

  const bake = { value: 0 };
  const material = new THREE.MeshStandardMaterial({ color: 0xf2ede3, roughness: 1, bumpMap: grainTexture(), bumpScale: 3 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uBake = bake;
    shader.uniforms.uPizza = { value: bakedPizza };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aSeed;\nvarying vec3 vSeed;\nvarying vec2 vPizza;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSeed = aSeed;\nvPizza = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uBake;
varying vec3 vSeed;
uniform sampler2D uPizza;
varying vec2 vPizza;
float crustHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float crustNoise(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(crustHash(i), crustHash(i + vec3(1, 0, 0)), f.x), mix(crustHash(i + vec3(0, 1, 0)), crustHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(crustHash(i + vec3(0, 0, 1)), crustHash(i + vec3(1, 0, 1)), f.x), mix(crustHash(i + vec3(0, 1, 1)), crustHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float floured = smoothstep(0.6, 0.86, crustNoise(vSeed * 43.0)) * (1.0 - uBake * 0.8);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.87, 0.8), floured * 0.5);
diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(uPizza, vPizza).rgb, uBake);`);
  };

  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const normal = () => geometry.attributes.normal.array;
  let last = '';
  function shape(f, amp, rimAmp, work) {
    const stamp = `${f.toFixed(4)}|${work.toFixed(4)}|${rimAmp.toFixed(4)}`;
    if (stamp === last) return;
    last = stamp;
    const k0 = Math.min(Math.floor(f), shapes.length - 1);
    const k1 = Math.min(k0 + 1, shapes.length - 1);
    const w = f - k0;
    const loose = 0.145 - 0.07 * span(f, 1, 3) - ramp(f, 4.6, 6) * 0.025;
    // Two strokes. The heel presses away, then the far edge rolls back across the seam.
    const stroke = work < 1 ? work : work - 1;
    const pushAway = span(stroke, 0, 0.43) * (1 - span(stroke, 0.46, 0.92));
    const fold = span(stroke, 0.38, 0.69) * (1 - span(stroke, 0.69, 1));
    const seam = lerp(-0.88, 0.28, span(stroke, 0.42, 0.9));
    const palm = lerp(0.55, -0.51, span(stroke, 0, 0.47));
    const side = work < 1 ? -0.24 : 0.24;
    const stretch = span(f, 4, 4.45) * (1 - span(f, 5.1, 5.5));
    const fingerLine = .08 + 1.25 * ramp(f, 4.1, 5.35);
    const lift = span(f, 5.14, 5.58) * (1 - span(f, 5.58, 6));
    const gather = span(f, 1, 1.45) * (1 - span(f, 1.45, 2.4));
    const resting = span(f, 2.45, 3) * (1 - span(f, 3, 4.6));
    for (let j = 0; j < rows; j++) {
      const r = lerp(shapes[k0].r[j], shapes[k1].r[j], w);
      const y = lerp(shapes[k0].y[j], shapes[k1].y[j], w);
      const pole = Math.min(1, r * 3);
      for (let i = 0; i < cols; i++) {
        const n = j * cols + i;
        const push = grain[n] * amp * surface[j] + blister[n] * rimAmp * rim[n];
        const rr = (r + push * 0.55 * pole) * (1 + sway[i] * loose);
        let x = rr * cos[i], z = rr * sin[i];
        let h = y + push * pole;
        if (gather) {
          // Draw loose flour inward in ridges, leaving the liquid visible between them.
          const ridge = Math.sin(i / A * 10 * Math.PI + r * 2.4 + f * 3);
          const drag = gather * pole * (0.13 + 0.1 * ridge);
          x *= 1 - drag;
          z *= 1 - drag;
          h += drag * surface[j] * 0.64;
        }
        if (pushAway || fold) {
          const heel = Math.exp(-2.2 * (x - side) ** 2 - 4.4 * (z - palm) ** 2);
          const edge = z - seam - 0.22 * x * x;
          const roll = 0.47 * Math.exp(-9 * (edge + 0.31) ** 2) - 0.31 * Math.exp(-32 * edge ** 2);
          h *= 1 - pushAway * (0.16 + 0.5 * heel) + fold * roll;
          z += pushAway * (0.21 * z - 0.32 - 0.12 * heel) + fold * 0.34 * (1 - Math.tanh(2 * edge));
          x += pushAway * (0.12 * x - side * 0.3);
        }
        if (resting) {
          const join = z + 0.25 + 0.17 * Math.sin(x * 3.8) - 0.25 * x;
          h *= 1 + resting * (0.085 * x - 0.07 * Math.exp(-72 * join * join - 2 * x * x));
        }
        if (stretch && r < 1.65) {
          const finger = Math.abs(x) - 0.36;
          const grooves = Math.exp(-95 * (finger - 0.22 * Math.round(finger / 0.22)) ** 2);
          const press = Math.exp(-18 * (z + fingerLine - 0.7 * x * x) ** 2 - 1.8 * x ** 4);
          h *= 1 - stretch * press * (0.34 + 0.42 * grooves);
        }
        if (lift) {
          // A lifted disc stretches under its own weight. The rim lands last.
          h += lift * (.07 * (x * x + z * z) + .09 * x * z);
          x *= 1 + .09 * lift;
          z *= 1 - .06 * lift;
        }
        position[n * 3] = x;
        position[n * 3 + 1] = Math.max(0, h);
        position[n * 3 + 2] = z;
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
  const g = new THREE.PlaneGeometry(width, length, 12, 16);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = clamp01(p.getY(i) / length + 0.5); // 0 stem → 1 tip
    const side = p.getX(i) / (width * 0.5);
    const outline = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(v, 0.8))), 0.75);
    const edge = Math.sin(v * 24 + side * 3);
    const x = side * outline * width * (0.5 + 0.035 * edge);
    const curl = width * (0.16 * Math.abs(side) + 0.05 * edge * side);
    p.setXYZ(i, x + v * v * 0.075, p.getY(i), outline * (curl + 0.022) + v ** 4 * 0.065);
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
  const fire = new THREE.PointLight(0xff913c, 10, 15, 2);
  fire.position.set(-1.35, 1.12, -12.35);
  scene.add(fire);
  const mouth = new THREE.PointLight(0xff8a3a, 6, 16, 2); // the oven's breath on the bench
  mouth.position.set(0, 1.4, -6.2);
  scene.add(mouth);

  // Bench
  const images = ['pietra', 'mattoni', 'pizza-cotta'].map(name => {
    const image = new Image();
    image.src = new URL(`../img/${name}.webp`, import.meta.url).href;
    return image;
  });
  const [slate, masonry, baked] = images;
  const stoneMap = surface(slate, 8);
  const wallMap = surface(masonry, 0.2);
  const brickMap = surface(masonry);
  const hearthMap = surface(slate, 1.45);
  const vaultMap = surface(masonry, 5, 2.5);
  const pizzaMap = surface(baked);
  const textures = Promise.all(images.map(image => image.decode())).then(() => {
    for (const map of [stoneMap, wallMap, vaultMap, pizzaMap, brickMap, hearthMap]) map.needsUpdate = true;
  });
  const stone = new THREE.MeshStandardMaterial({ map: stoneMap, roughness: 0.74, metalness: 0.05 });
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
      new THREE.MeshStandardMaterial({ map: wallMap, color: 0x99867a, roughness: 0.96 }),
    );
    wall.position.z = WALL - 0.9;
    wall.receiveShadow = true;
    oven.add(wall);

    // Radial joints: each wedge fills its own arc and samples one brick from the wall.
    const positions = [], uv = [], indices = [];
    let brick = 0;
    function archBrick(corners) {
      const u = ((brick * 5) % 6) / 6 + 0.008;
      const v = ((brick * 3) % 8) / 8 + 0.01;
      const front = WALL + 0.23 + hash3(brick++, 4, 1) * 0.035;
      function face(a, b, c, d) {
        const n = positions.length / 3;
        positions.push(...a, ...b, ...c, ...d);
        uv.push(u,v, u+0.15,v, u+0.15,v+0.042, u,v+0.042);
        indices.push(n,n+1,n+2, n,n+2,n+3);
      }
      const top = corners.map(([x, y]) => [x, y, front]);
      face(...top);
      top.forEach((a, i) => {
        const b = top[(i + 1) % 4];
        face(b, a, [a[0], a[1], WALL], [b[0], b[1], WALL]);
      });
    }
    for (const x of [-HALF - 0.64, HALF]) {
      for (let i = 0; i < 3; i++) {
        const y = 0.01 + i * SPRING / 3;
        archBrick([[x,y], [x+0.64,y], [x+0.64,y+0.38], [x,y+0.38]]);
      }
    }
    const arc = (a, r) => [(HALF+r)*Math.cos(a), SPRING+(RISE+r)*Math.sin(a)];
    for (let i = 0; i < 21; i++) {
      const a = i * Math.PI / 21 + 0.005, b = (i+1) * Math.PI / 21 - 0.005;
      archBrick([arc(a,0), arc(a,0.64), arc(b,0.64), arc(b,0)]);
    }
    const arch = new THREE.BufferGeometry();
    arch.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    arch.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    arch.setIndex(indices);
    arch.computeVertexNormals();
    const bricks = new THREE.Mesh(arch, new THREE.MeshStandardMaterial({
      map: brickMap, bumpMap: brickMap, bumpScale: 0.16, color: 0xb69c87, roughness: 0.95,
    }));
    bricks.castShadow = true;
    bricks.receiveShadow = true;
    oven.add(bricks);

    const vault = new THREE.Mesh(
      new THREE.SphereGeometry(4.3, 40, 24),
      new THREE.MeshStandardMaterial({ map: vaultMap, color: 0x805646, roughness: 0.95, side: THREE.BackSide }),
    );
    vault.scale.y = 0.9;
    vault.position.set(0, 0, -10.6);
    oven.add(vault);
    // Keep the hearth flush with the mouth, including the two corners by the jambs.
    const floor = new THREE.Shape();
    const cut = Math.acos(HALF / 4.3);
    floor.absarc(0, 0, 4.3, -cut, Math.PI + cut, false);
    floor.lineTo(-HALF, -3.84);
    floor.lineTo(HALF, -3.84);
    floor.closePath();
    const floorGeometry = new THREE.ShapeGeometry(floor, 40);
    const floorUV = floorGeometry.attributes.uv;
    for (let i = 0; i < floorUV.count; i++) {
      floorUV.setXY(i, 0.5 + floorUV.getX(i) / 8.6, 0.5 + floorUV.getY(i) / 8.6);
    }
    const hearth = new THREE.Mesh(
      floorGeometry,
      new THREE.MeshStandardMaterial({ map: hearthMap, bumpMap: hearthMap, bumpScale: 0.2, color: 0xffc196, roughness: 0.94 }),
    );
    hearth.rotation.x = -Math.PI / 2;
    hearth.position.set(0, 0.006, -10.6);
    hearth.receiveShadow = true;
    oven.add(hearth);

  }

  const puff = puffTexture();
  const burn = createHearth(oven, compact, seeded(31), puff);

  // Mise en place
  const props = new THREE.Group();
  scene.add(props);
  // Keep the centre lane clear for the full width of the peel, including the empty return.
  const rightTray = new THREE.Group();
  props.add(rightTray);
  const shadowed = (mesh) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  const layer = document.querySelector('[data-touches]');
  const touches = layer && createTouches(layer, camera);
  const phase = (name, duration) => touches ? touches.phase(name, duration) : 1;
  const pour = createPour(props);
  const { glass, water, stream, puddle, hit } = pour;

  const yeast = shadowed(new THREE.Mesh(lump(0.34, 3, 0.16, 2).scale(1, 0.72, 1), new THREE.MeshStandardMaterial({ color: 0xcdb48c, roughness: 0.95 })));
  const YEAST_HOME = [2.85, 0.22, 1.35];
  props.add(yeast);
  const yeastPaper = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.9 }));
  yeastPaper.rotation.set(-Math.PI / 2, 0, 0.5);
  yeastPaper.position.set(YEAST_HOME[0], 0.008, YEAST_HOME[2]);
  yeastPaper.receiveShadow = true;
  rightTray.add(yeastPaper);

  const ceramic = new THREE.MeshStandardMaterial({ color: 0x46566a, roughness: 0.35, side: THREE.DoubleSide });
  const saltBowl = lathe([[0, 0.03], [0.3, 0.03], [0.5, 0.26], [0.46, 0.27], [0.28, 0.07], [0, 0.07]], ceramic);
  const SALT_HOME = [-2.7, 0, 0.35];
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
  const tomatoes = [[2.04, -2.9, 0.47], [2.91, -2.64, 0.4], [2.5, -3.72, 0.43]].map(([x, z, r], i) => {
    const t = shadowed(new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20).scale(1, 0.86, 1), tomatoMat));
    t.position.set(x, r * 0.86, z);
    t.rotation.set(0.15 * i, i, 0.1);
    rightTray.add(t);
    const calyx = new THREE.Mesh(new THREE.ConeGeometry(r * 0.42, r * 0.12, 5), calyxMat);
    calyx.position.set(x, r * 1.72, z);
    rightTray.add(calyx);
    return { fruit: t, calyx, r };
  });

  const dish = lathe([[0, 0.02], [0.5, 0.02], [0.82, 0.16], [0.8, 0.19], [0.48, 0.06], [0, 0.06]], ceramic);
  dish.position.set(2.63, 0, -1.32);
  rightTray.add(dish);
  const mozzMat = new THREE.MeshPhysicalMaterial({ color: 0xf6f1e4, roughness: 0.42, clearcoat: 0.25, envMapIntensity: 1.2 });
  const mozzBall = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.46, 32, 20).scale(1, 0.84, 1), mozzMat));
  mozzBall.position.set(dish.position.x, 0.44, dish.position.z);
  rightTray.add(mozzBall);

  const leafMat = new THREE.MeshStandardMaterial({ map: leafTexture(), roughness: 0.5, side: THREE.DoubleSide });
  const leafGeo = leafGeometry(0.62, 0.4);
  const leaves = [[2.6, 0.34, 0.3], [2.94, 0.14, 1.4], [2.43, 0.04, -0.9], [2.87, 0.53, 2.5]].map(([x, z, ry]) => {
    const leaf = shadowed(new THREE.Mesh(leafGeo, leafMat));
    leaf.position.set(x, 0.03, z);
    leaf.rotation.y = ry;
    rightTray.add(leaf);
    return { leaf, ry };
  });

  // The pizza: dough and everything that lands on it.
  const pizza = new THREE.Group();
  scene.add(pizza);
  const dough = makeDough(compact ? 72 : 108, pizzaMap);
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
  const sauce = new THREE.Mesh(sauceGeo, new THREE.MeshPhysicalMaterial({
    map: sauceTexture(), bumpMap: grainTexture(), bumpScale: 0.7, roughness: 0.45,
    clearcoat: 0.15, envMapIntensity: 1.1, transparent: true,
  }));
  // Trace the leading edge of a spoon around the dough, leaving the tomato behind it.
  const sauceProgress = { value: 0 };
  sauce.material.onBeforeCompile = shader => {
    shader.uniforms.uSpread = sauceProgress;
    shader.fragmentShader = `uniform float uSpread;
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec2 p = vMapUv * 2.0 - 1.0;
      float r = length(p);
      float turns = uSpread * 3.2;
      float angle = atan(p.y, p.x) / 6.283185;
      float pass = floor(turns - angle) + angle;
      float radius = max(0.0, pass / 3.2 + 0.18);
      vec2 tip = uSpread * vec2(cos(turns * 6.283185), sin(turns * 6.283185));
      float edge = min(r - radius, length(p - tip) - 0.18);
      if (edge > 0.0 && r > smoothstep(0.82, 1.0, uSpread)) discard;
      diffuseColor.rgb *= 0.95 + 0.05 * sin(20.1 * r - 6.283185 * angle);
    `);
  };
  sauce.renderOrder = 1;
  sauce.rotation.x = -Math.PI / 2;
  sauce.position.y = 0.094;
  sauce.receiveShadow = true;
  pizza.add(sauce);

  const MOZZ = new THREE.Color(0xf6f1e4);
  const MOZZ_BAKED = new THREE.Color(0xf3deb0);
  const rnd = seeded(77);
  const pieces = [[0, 0], [0.95, 0.3], [-0.85, 0.55], [0.25, -1.0], [-0.55, -0.75], [1.05, -0.75], [-1.2, -0.2], [0.3, 1.1], [-0.45, 1.25]].map(([x, z], i) => {
    const mesh = shadowed(new THREE.Mesh(lump(0.27, 3, 0.5, i * 3.1), mozzMat.clone()));
    mesh.material.transparent = true;
    mesh.renderOrder = 2;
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
  oil.renderOrder = 3;
  const OIL_COUNT = oilGeo.index.count;
  pizza.add(oil);

  // Peel
  const peel = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0xbb8252, roughness: 0.78 });
  const bladeRadius = 2.4, thickness = 0.055;
  const blade = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(bladeRadius - 0.045, bladeRadius, thickness, 80), wood));
  blade.position.y = thickness / 2;
  // Broad shoulders blend into the blade before tapering to a rounded grip.
  const grip = new THREE.Shape();
  grip.moveTo(-0.65, 0);
  grip.bezierCurveTo(-0.58, -0.22, -0.18, -0.28, -0.18, -0.87);
  grip.lineTo(-0.14, -9.45);
  grip.absarc(0, -9.45, 0.14, Math.PI, 2 * Math.PI, false);
  grip.lineTo(0.18, -0.87);
  grip.bezierCurveTo(0.18, -0.28, 0.58, -0.22, 0.65, 0);
  grip.closePath();
  const gripGeo = new THREE.ExtrudeGeometry(grip, { depth: 0.06, bevelSize: 0.014, bevelThickness: 0.014, bevelSegments: 3 });
  const gripUV = gripGeo.attributes.uv;
  for (let i = 0; i < gripUV.count; i++) {
    gripUV.setXY(i, 0.5 + gripUV.getX(i) / 5, 1 + gripUV.getY(i) / 10);
  }
  const handle = shadowed(new THREE.Mesh(gripGeo, wood));
  handle.rotation.x = -Math.PI / 2 - 0.035;
  handle.position.set(0, 0.015, 2.26);
  peel.add(blade, handle);
  scene.add(peel);

  // Contact on the floor stays visible beyond the overhead lamp's shadow cone.
  const occlusion = paint(128, (g, s) => {
    const r = s / 2;
    const shade = g.createRadialGradient(r, r, 0, r, r, r);
    shade.addColorStop(0, '#000');
    shade.addColorStop(0.74, '#000');
    shade.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = shade;
    g.fillRect(0, 0, s, s);
  });
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
    map: occlusion, color: 0x000000, transparent: true, depthWrite: false,
  }));
  contact.rotation.x = -Math.PI / 2;
  scene.add(contact);

  // Air: flour in the lamp, steam off the crust.
  const MOTES = compact ? 90 : 170;
  const motePos = new Float32Array(MOTES * 3);
  const moteSeed = Array.from({ length: MOTES }, (_, i) => [hash3(i, 1, 2), hash3(i, 3, 4), hash3(i, 5, 6), hash3(i, 7, 8)]);
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({ map: puff, size: 0.075, color: 0xffe4c2, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  motes.frustumCulled = false;
  scene.add(motes);
  // The flour starts falling before the peel clears the frame. Fixed birth times
  // keep every grain on its trajectory when the visitor scrolls backwards.
  const rain = new THREE.BufferAttribute(new Float32Array((compact ? 850 : 1800) * 3), 3);
  const shower = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', rain),
    new THREE.PointsMaterial({ map: puff, size: 0.12, color: 0xfff3d9, transparent: true, depthWrite: false }));
  shower.frustumCulled = false;
  scene.add(shower);
  const grainsOfFlour = Array.from({ length: rain.count }, (_, i) => {
    const theta = hash3(i, 2, 6) * Math.PI * 2;
    const radius = hash3(i, 5, 3) ** 2;
    return [hash3(i, 4, 8), radius * Math.cos(theta), radius * Math.sin(theta)];
  });

  const STEAM = 14;
  const steam = Array.from({ length: STEAM }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: 0xfff1e2, transparent: true, depthWrite: false, opacity: 0 }));
    scene.add(s);
    return s;
  });
  // Reuse a small particle buffer per material. Hidden bursts cost no draw calls.
  function burst(color, size, spread, rise, fall) {
    const positions = new THREE.BufferAttribute(new Float32Array(32 * 3), 3);
    const geometry = new THREE.BufferGeometry().setAttribute('position', positions);
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({
      color, size, map: puff, transparent: true, depthWrite: false,
    }));
    points.frustumCulled = false;
    scene.add(points);
    return (t, x, y, z) => {
      points.visible = t < 1;
      if (!points.visible) return;
      points.position.set(x, y, z);
      points.material.opacity = 1 - t * t;
      for (let i = 0; i < positions.count; i++) {
        const [a, b, c] = moteSeed[i];
        const r = spread * (0.25 + a) * t;
        const h = t * (rise * (0.6 + b) - fall * t);
        positions.setXYZ(i, r * Math.cos(c * 6.28), h, r * Math.sin(c * 6.28));
      }
      positions.needsUpdate = true;
    };
  }
  const splash = touches && burst(0xbdeaff, 0.32, 1.35, 3.2, 4.6);
  const flour = touches && burst(0xfff6df, 0.65, 1.7, 2.2, 1.5);
  const salt = touches && burst(0xffffff, 0.16, 0.9, 3.3, 4.8);
  const sparks = touches && burst(0xffb55e, 0.25, 1.6, 2.7, 0.3);
  const glassCenter = new THREE.Vector3();

  // The peel exits along its handle while the camera cranes up to the worktop.
  const CAMERA = [
    [-1, [1.2, 2.95, 8.1, 0, 1.02, 0]],
    [-.48, [2.4, 4.55, 6.6, 0, .6, 0]],
    [0, [.1, 6.65, 8.25, 0, .2, -.5]],
    [.72, [-.75, 4.8, 5.8, -.23, .48, 0]],
    [1.16, [.2, 5.65, 4.7, -.13, .35, 0]],
    [1.65, [1.4, 4.2, 4.8, 0, .19, -.14]],
    [2, [1.7, 2.7, 5.1, 0, .34, 0]],
    [3.2, [-1.6, 3.3, 5.5, 0, .47, 0]],
    [3.55, [-.6, 5.2, 5.6, 0, .25, 0]],
    [3.9, [0, 8.75, .7, 0, 0, 0]],
    [4.3, [0, 8.3, .65, 0, 0, 0]],
    [4.7, [1.65, 6.7, 4.1, 0, .35, 0]],
    [5.0, [1.4, 5.1, 6.25, 0, .16, 0]],
    [5.3, [0, 3.6, 7.6, 0, 0.5, -3]],
    [5.9, [-.52, 2.65, -.45, 0, .72, -9.6]],
    [6.42, [-.18, 1.48, -3.1, 0, .56, -9.8]],
    [6.8, [.55, 1.85, -2.35, 0, .5, -9.8]],
    [7.3, [1.18, 3.65, 7.1, 0, .3, 0]],
    [7.63, [-.65, 5.5, 5.7, 0, .3, 0]],
    [8.0, [-1.6, 3.95, 6.3, 0, .4, 0]],
  ];
  const SHAPE = [[0.2, 0], [0.6, 1], [1.075, 1], [1.35, 2], [1.97, 3], [3.2, 4], [3.51, 5], [3.86, 6], [5.95, 6], [6.6, 7]];
  const LUMPS = [[0, 0.19], [1, 0.105], [2, 0.24], [3, 0.084], [4, 0.046], [6, 0.009], [7, 0.012]];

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
    touches?.begin(clock, width, height);
    const shot = T;
    const opening = 1 - span(shot, -1, 0);
    const cover = shot < -0.38;
    const exit = span(shot, -0.85, -0.38);
    const offset = cover ? 9 * exit * exit : 0;
    const arrival = span(shot, -0.38, -0.02);
    const dust = span(shot, -0.58, -0.25);
    const enter = (1 - arrival) ** 2 * 7;
    T = cover ? 8 : Math.max(0, shot);
    props.visible = !cover;
    props.position.x = -enter;
    dusting.visible = dust > 0;
    dusting.material.opacity = dust;

    // Dough
    const f = key(T, SHAPE);
    const bake = span(T, 6.05, 6.75);
    const work = 2 * ramp(T, 1.32, 1.96);
    dough.shape(f, key(f, LUMPS, (x) => x), bake * 0.075, work);
    dough.bake.value = bake;
    dough.material.color.lerpColors(FLOUR, DOUGH, ramp(f, 1, 2));
    dough.material.roughness = lerp(1, 0.72, ramp(f, 1.2, 3));
    dough.material.bumpScale = lerp(1.4, 0.5, ramp(f, 1, 2.6));
    const mound = cover ? 1 : span(shot, -0.38, 0.09);
    dough.mesh.visible = mound > 0;
    const cast = ramp(T, 3.55, 3.86);
    const toss = 4 * cast * (1 - cast);
    const landing = pulse(ramp(T, 3.86, 3.92));
    dough.mesh.scale.set(Math.sqrt(mound) + landing * .03, mound * (1 - .18 * landing), Math.sqrt(mound) + landing * .03);
    dough.mesh.rotation.y = .68 * span(T, 1.59, 1.7) + .6 * span(T, 1.92, 2.08)
      + .42 * span(T, 3.25, 3.52) + 2.1 * smooth(cast);
    dough.mesh.rotation.z = .14 * toss * (1 - 2 * cast);
    const press = pulse(phase('dough', 0.62));
    dough.mesh.scale.multiply(tmp.scale.set(1 + press * 0.13, 1 - press * 0.34, 1 + press * 0.13));
    const turn = pulse(phase('pizza', 1.25));
    pizza.rotation.y = turn * .48 + .45 * span(shot, 5.92, 6.5) - .32 * span(shot, 7.1, 7.55);

    // Water, yeast, salt
    const cleared = span(T, 4.86, 5.19);
    const firstTomato = tomatoes[0];
    rightTray.position.x = 2 * enter + cleared * (bladeRadius + 0.3 - (firstTomato.fruit.position.x - firstTomato.r));
    saltBowl.position.x = saltHeap.position.x = SALT_HOME[0] - 0.52 * cleared;
    const ripple = pulse(phase('water', 0.72));
    const rock = phase('glass', 0.85);
    const lift = pour.draw(T, rock, ripple);
    const hop = ramp(T, 0.95, 1.14);
    yeast.visible = hop < 1;
    yeast.position.set(lerp(YEAST_HOME[0], 0.25, smooth(hop)), lerp(YEAST_HOME[1], 0.3, hop) + 1.7 * Math.sin(Math.PI * hop), lerp(YEAST_HOME[2], 0.2, smooth(hop)));
    yeast.position.x += 2 * enter;
    yeast.rotation.set(hop * 2, 0.5 + hop, 0);
    yeast.scale.setScalar(1 - span(hop, 0.75, 1));
    yeast.position.y += pulse(phase('yeast', 0.65)) * 0.85;

    for (let i = 0; i < GRAINS; i++) {
      const p = ramp(T, 0.88 + i * 0.008, 1.04 + i * 0.008);
      tmp.position.set(lerp(SALT_HOME[0], grainEnd[i][0], p), 0.3 + 1.5 * Math.sin(Math.PI * p), lerp(SALT_HOME[2], grainEnd[i][1], p));
      tmp.scale.setScalar(p > 0 && p < 1 ? 1 : 0);
      tmp.rotation.set(0, 0, 0);
      tmp.updateMatrix();
      grains.setMatrixAt(i, tmp.matrix);
    }
    grains.instanceMatrix.needsUpdate = true;

    if (touches) {
      const pop = pulse(phase('bottle', 0.72));
      cork.position.y = 1.88 + pop * 0.86;
      cork.rotation.z = pop * 1.3;
      const bounce = phase('tomato', 0.85);
      tomatoes.forEach(({ fruit, calyx, r }, i) => {
        const lift = pulse(ramp(bounce, 0.12 * i, 0.74 + 0.12 * i)) * 0.8;
        fruit.position.y = r * 0.86 + lift;
        calyx.position.y = r * 1.72 + lift;
      });
      const squeeze = pulse(phase('cheese', 0.55));
      mozzBall.scale.set(1 + squeeze * 0.22, 1 - squeeze * 0.38, 1 + squeeze * 0.22);
      mozzBall.position.y = 0.44 - squeeze * 0.14;
      const breeze = phase('basil', 1.1);
      leaves.forEach(({ leaf, ry }, i) => {
        const up = pulse(ramp(breeze, i * 0.06, 0.8 + i * 0.06));
        leaf.position.y = 0.03 + up * (0.6 + 0.16 * i);
        leaf.rotation.set(up * 0.65, ry + up * 1.8, 0);
      });
      if (stream.visible || puddle.visible) {
        splash(phase('water', 0.72), hit.x, hit.y, hit.z);
      } else {
        splash(water.visible ? rock : 1, glass.position.x, glass.position.y + 0.9, glass.position.z);
      }
      flour(T < 1.3 ? phase('flour', 0.94) : 1, 0, lerp(1, 0.36, span(T, 0.2, 0.6)), 0);
      salt(cover ? 1 : phase('salt', 0.7), saltHeap.position.x, 0.26, saltHeap.position.z);
      sparks(phase('oven', 1.35), -1.48, 0.55, -12.8);
    }

    // Toppings
    const spread = span(T, 3.9, 4.3);
    sauceProgress.value = spread;
    const melt = span(bake, 0.15, 0.9);
    sauce.visible = spread > 0 && melt < 1;
    sauce.material.opacity = 1 - melt;
    sauce.scale.setScalar(1.6 * span(spread, 0, 0.08));
    sauce.material.color.lerpColors(SAUCE, SAUCE_BAKED, bake);

    pieces.forEach((piece, i) => {
      const p = ramp(T, 4.26 + i * 0.034, 4.405 + i * 0.034);
      const m = piece.mesh;
      m.visible = p > 0 && melt < 1;
      m.material.opacity = (1 - melt) * span(p, 0, 0.24);
      m.castShadow = melt < 0.65;
      const flat = lerp(0.37, 0.17, melt), wide = piece.size * lerp(0.92, 1.4, melt);
      m.scale.set(wide, flat * piece.size, wide * (0.72 + (i % 3) * 0.14));
      const arc = 4 * p * (1 - p);
      const height = lerp(.5, .1 + .16 * flat * piece.size, p) + arc * (1.15 + .16 * (i % 3));
      m.position.set(lerp(dish.position.x, piece.x, p), height, lerp(dish.position.z, piece.z, p) + arc * .35);
      m.rotation.set((1 - p) * 2.4, piece.turn + (1 - p) * 3, arc * .8);
      m.material.color.lerpColors(MOZZ, MOZZ_BAKED, melt);
      m.material.roughness = lerp(0.42, 0.26, melt);
    });

    basil.forEach((leaf, i) => {
      const p = ramp(T, 4.66 + i * 0.04, 4.86 + i * 0.04);
      const m = leaf.mesh;
      m.visible = p > 0;
      const q = smooth(p);
      const flutter = Math.sin(p * Math.PI);
      m.position.set(
        lerp(2.7, leaf.x, q) + Math.sin(p * 8 + i) * .32 * flutter,
        lerp(.08, .19 - .095 * melt, q) + (1.25 + .12 * i) * flutter,
        lerp(.26, leaf.z, q) + Math.cos(p * 6 + i) * .5 * flutter,
      );
      m.rotation.set((1 - q) * 2.6 + 0.12 - 0.09 * melt, leaf.ry + (1 - q) * 4, (1 - q) * 1.8 - 0.08 + 0.06 * melt);
      m.scale.setScalar(lerp(1, 0.86, bake) * span(p, 0, 0.23));
      m.material.color.lerpColors(LEAF, LEAF_BAKED, bake);
    });

    const drizzle = ramp(T, 4.86, 5.0);
    oil.visible = drizzle > 0 && melt < 1;
    oil.material.opacity = 0.85 * (1 - melt);
    oilGeo.setDrawRange(0, Math.floor((OIL_COUNT * drizzle) / 3) * 3);

    // Peel and the trip to the oven
    const deep = -9.9;
    const inbound = span(T, 5.45, 5.9), outbound = span(T, 6.9, 7.3);
    const travel = deep * (inbound - outbound);
    // The blade slides in under the dough, backs all the way out during the bake,
    // then slides in again. Its distance from the pizza sets the handoff in either direction.
    const approach = 13 * (1 - span(T, 5.2, 5.45));
    const withdraw = (13 - deep) * (span(T, 5.9, 6.14) - span(T, 6.66, 6.9));
    const gap = approach + withdraw;
    const supported = 1 - span(gap, bladeRadius + 2.28, bladeRadius + 2.92);
    const liftPeel = .23 * Math.abs(Math.sin(Math.PI * (inbound + outbound)));
    const deck = cover ? .48 : .01;
    peel.rotation.y = cover ? .76 : .24 * (1 - inbound) - .48 * span(T, 7.1, 7.58);
    peel.position.set(offset + gap * Math.sin(peel.rotation.y), deck + liftPeel + offset * .035, travel + gap + offset * .24);
    peel.visible = peel.position.z < 13;
    pizza.position.set(offset, (thickness + deck + liftPeel) * supported + offset * .035 + toss * .96, travel + offset * .24);
    contact.visible = T > 1.25;
    contact.position.set(offset, 0.008, pizza.position.z);
    contact.scale.setScalar(lerp(2.7, 5.05, span(f, 3, 6)) + supported * .65 + liftPeel * 4 + toss);
    contact.material.opacity = cover ? .55 : span(T, 1.25, 1.48) * (.72 - liftPeel * 2 - toss * .52);

    // Light: night, then the fire, then morning.
    const flare = pulse(phase('oven', 1.35));
    const heat = lerp(0.3, 1, span(T, 5.2, 6.0)) * lerp(1, 0.4, span(T, 7.0, 7.6));
    const dawn = cover ? 0 : span(T, 6.95, 7.8);
    const light = burn(clock, lerp(cover ? 0.3 : heat, 1.15, opening) + flare * 0.85);
    fire.intensity = 44 * light;
    mouth.intensity = lerp(9, 38, opening) * light;

    const sweep = span(T, 2.2, 3.0) * (1 - span(T, 3.0, 3.3));
    const angle = lerp(1.0 - sweep * 1.7, 2.45, opening);
    lamp.position.set(Math.sin(angle) * 6.2, 8.6, Math.cos(angle) * 6.2);
    lamp.color.setRGB(1, lerp(0.86, 0.93, dawn), lerp(0.69, 0.84, dawn));
    lamp.intensity = lerp(lerp(330, 430, dawn), 270, opening);
    sky.intensity = lerp(0.5, 1.15, dawn);
    cold.intensity = lerp(0.55, 0.2, dawn);
    scene.background.lerpColors(NIGHT, DAWN, dawn * 0.8);
    scene.fog.color.copy(scene.background);

    // Let the falling flour land on the hill, then disperse a veil of dust with each stroke.
    const sift = span(shot, -0.69, -0.44) * (1 - span(shot, 0.01, 0.14));
    const stroke = work % 1;
    const sweepDust = span(stroke, 0.24, 0.47) * (1 - span(stroke, 0.47, 0.9));
    shower.visible = sift + sweepDust > 0;
    if (shower.visible) {
      shower.material.opacity = 0.96 * sift + 0.46 * sweepDust;
      for (let i = 0; i < rain.count; i++) {
        const [birth, x, z] = grainsOfFlour[i];
        if (sift) {
          const age = (birth + (shot + 1) * 2.4) % 1;
          const radius = 0.23 + 0.84 * age * age;
          const atRest = cover ? 0 : mound * (1 - Math.hypot(x, z));
          rain.setXYZ(i, x * radius + (1 - age) * 0.65, atRest + 5.4 * (1 - age * age), z * radius);
        } else {
          const drift = ramp(stroke, 0.2, 0.95);
          rain.setXYZ(i, x * (1.3 + drift), 0.02 + birth * sweepDust * 0.4, z * 1.24 - 0.5 - drift);
        }
      }
      rain.needsUpdate = true;
    }

    // Air
    for (let i = 0; i < MOTES; i++) {
      const [a, b, c, d] = moteSeed[i];
      motePos[i * 3] = (a - 0.5) * 9 + Math.sin(clock * 0.11 + d * 40) * 0.5;
      motePos[i * 3 + 1] = 0.3 + ((b + clock * (0.012 + d * 0.018)) % 1) * 5.2;
      motePos[i * 3 + 2] = (c - 0.5) * 8 + Math.cos(clock * 0.09 + d * 30) * 0.5;
    }
    moteGeo.attributes.position.needsUpdate = true;
    motes.material.opacity = 0.55 * (1 - span(T, 5.3, 5.9) * (1 - span(T, 6.9, 7.3)));

    const vapour = span(T, 6.95, 7.4) * (cover ? 1 - exit : 1);
    steam.forEach((s, i) => {
      const phase = (clock * 0.11 + i / STEAM + hash3(i, 9, 1) * 0.3) % 1;
      const a = i * 2.4;
      const r = 0.25 + (i % 4) * 0.33;
      s.position.set(
        offset * 0.35 + Math.cos(a) * r + Math.sin(phase * 4 + i) * 0.35 * phase,
        0.35 + phase * 3.6,
        travel + Math.sin(a) * r + Math.cos(phase * 3 + i * 2) * 0.3 * phase,
      );
      const size = (0.4 + phase * 1.4) * (1 + turn * 0.5);
      s.scale.set(size, size * 2.2, 1);
      s.material.opacity = vapour * (0.24 + turn * 0.23) * Math.sin(Math.PI * phase) ** 1.4;
      s.material.rotation = i + phase * 1.5;
    });

    // Camera. A portrait screen stands further back so the pizza still fits across it.
    const c = key(shot, CAMERA);
    // Widen the lens at the window instead of moving the camera back: that
    // keeps the fire close to the crust, even in a short portrait aperture.
    const coverWidth = width >= 900 && aspect > 1 ? 2.42 : 1.12;
    camera.zoom = lerp(1, Math.min(.72, aspect / coverWidth), opening);
    const back = lerp(Math.max(1, (1 + .13 * toss) / aspect, 1 + .13 * toss), 1, opening);
    // Follow the blade instead of panning ahead of it. Keep the whole oven mouth
    // in the frame during the handoff, then settle on the crust.
    const track = span(T, 5.3, 5.55) * (1 - span(T, 7.24, 7.45));
    aim.set(c[3], c[4] + toss * .51, lerp(c[5], travel, track));
    eye.set(c[0], c[1], c[2] + aim.z - c[5]).sub(aim).multiplyScalar(back).add(aim);
    camera.position.copy(eye);
    camera.lookAt(aim);
    camera.setViewOffset(width, height, -shiftX * width, shiftY * height, width, height);

    renderer.render(scene, camera);
    if (touches) {
      const { place } = touches;
      const fromAbove = (eye.y - aim.y) / eye.distanceTo(aim);
      const ball = span(T, 1.05, 1.5) * (1 - span(T, 3.2, 3.6));
      const diameter = 4.1 - ball * 1.55;
      const doughHeight = Math.max(0.9, fromAbove * diameter + 0.32, ball * 2);
      place('oven', 0, 1.45, -7, 5.4, 2.7, shot >= 0);
      place('pizza', pizza.position.x, pizza.position.y + 0.2, pizza.position.z, diameter, doughHeight, T >= 3.92);
      if (shot < -0.04) {
        touches.hideIngredients();
        return;
      }
      place('flour', 0, 0.3, 0, 3.8, doughHeight, T < 1.3);
      place('dough', 0, pizza.position.y + .15 + ball * .66, 0, diameter, doughHeight, T >= 1.3 && T < 3.92);
      place('bottle', bottle.position.x, 0.92, bottle.position.z, 0.8, 2);
      place('salt', saltHeap.position.x, 0.2, saltHeap.position.z, 1, 0.8);
      place('yeast', yeast.position.x, yeast.position.y, yeast.position.z, 0.85, 0.85, yeast.visible);
      place('tomato', rightTray.position.x + 2.48, 0.42, -3.08, 1.95, 1.6);
      place('cheese', rightTray.position.x + dish.position.x, 0.36, dish.position.z, 1.45, 1.18);
      place('basil', rightTray.position.x + 2.7, 0.12, 0.26, 1.15, 0.96);
      glassCenter.set(0, 0.55, 0).applyMatrix4(glass.matrixWorld);
      place('glass', glassCenter.x, glassCenter.y, glassCenter.z, 1.15 + lift * 0.4, 1.48);
      place('water', hit.x, stream.visible ? 0.65 : hit.y, hit.z, 1.75, stream.visible ? 1.85 : 1.25, stream.visible || puddle.visible);
    }
  }

  // Shaders compile off the main thread where the browser can: the page stays responsive until `ready`.
  return { draw, ready: Promise.all([renderer.compileAsync(scene, camera), textures]) };
}
