import * as THREE from '../vendor/three.module.min.js';

const clamp = t => Math.max(0, Math.min(1, t));
const ease = (t, a, b) => {
  const u = clamp((t - a) / (b - a));
  return u * u * (3 - 2 * u);
};
const mix = (a, b, t) => a + (b - a) * t;

// A single turned section, including the heavy foot and the rolled lip. No coincident
// caps at the counter or at the bottom of the water, even when the camera is grazing it.
function tumbler() {
  const section = [
    [0, 0.045], [0.29, 0.045], [0.34, 0.012], [0.38, 0.012], [0.403, 0.04],
    [0.412, 0.09], [0.412, 1.06], [0.408, 1.073], [0.396, 1.075], [0.39, 1.06],
    [0.39, 0.15], [0.374, 0.112], [0.32, 0.10], [0, 0.10],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(section, 64), new THREE.MeshStandardMaterial({
    transparent: true, depthWrite: false, roughness: 0.075, color: 0xbecfd4,
  }));
  // The pane is almost invisible face on. At grazing angles it reflects the bakery lights.
  mesh.material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float fresnel = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0);
      outgoingLight += vec3(0.52, 0.62, 0.68) * fresnel;
      diffuseColor.a = 0.095 + 0.64 * fresnel;
      #include <opaque_fragment>`);
  };
  mesh.renderOrder = 5;
  return mesh;
}

// Top and side strips share angular samples. Cutting the column with a horizontal plane
// leaves a chord across the foot once the low rim dips below the high side of the base.
const N = 64;
function liquid() {
  const geo = new THREE.BufferGeometry();
  const p = new THREE.BufferAttribute(new Float32Array(3 * (2 * N + 1)), 3);
  const indices = [];
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    indices.push(i, i + N, j, j, i + N, j + N, 2 * N, j + N, i + N);
  }
  geo.setAttribute('position', p);
  geo.setIndex(indices);
  const mesh = new THREE.Mesh(geo, waterMaterial(0.48));
  mesh.renderOrder = 4;
  mesh.frustumCulled = false;
  let last;
  function fill(angle) {
    if (angle === last) return;
    last = angle;
    const slope = Math.tan(angle);
    const radius = 0.387, floor = 0.107;
    const intercept = Math.min(0.885, 1.065 - radius * slope);
    const limit = slope > 0 ? Math.max(-radius, (floor - intercept) / slope) : -radius;
    const extent = Math.acos(Math.min(1, limit / radius));
    const mid = (radius + limit) / 2;
    p.setXYZ(2 * N, mid, intercept + slope * mid, 0);
    for (let i = 0; i < N; i++) {
      const a = extent * (2 * i / (N - 1) - 1);
      const x = radius * Math.cos(a), z = radius * Math.sin(a);
      p.setXYZ(i, x, floor, z);
      p.setXYZ(i + N, x, intercept + slope * x, z);
    }
    p.needsUpdate = true;
    geo.computeVertexNormals();
  }
  return { mesh, fill };
}

function waterMaterial(opacity) {
  return new THREE.MeshPhysicalMaterial({
    color: 0xb5c9cb, roughness: 0.065, clearcoat: 1, envMapIntensity: 3.2,
    transparent: true, depthWrite: false, opacity,
  });
}

// A ribbon of connected cross sections, not a scaled cylinder. The tail follows the
// leading edge down the same trajectory when the last water leaves the rim.
function jet() {
  const rings = 28, sides = 10;
  const geo = new THREE.CylinderGeometry(1, 1, 1, sides, rings, true);
  const mesh = new THREE.Mesh(geo, waterMaterial(0.54));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  const p = geo.attributes.position;
  function trace(t, lip, hit, strength) {
    const head = clamp((t - 0.69) / 0.055), tail = clamp((t - 1.015) / 0.055);
    mesh.visible = head > tail;
    if (!mesh.visible) return;
    for (let i = 0; i <= rings; i++) {
      const u = mix(tail, head, i / rings);
      const emission = t - u * 0.055;
      const flux = ease(emission, 0.69, 0.765) * (1 - ease(emission, 0.91, 1.015));
      const radius = (0.006 + 0.067 * flux) * (1 - 0.58 * u) * (1 + strength * 0.32);
      const x = mix(lip.x, hit.x, u) + 0.018 * u * Math.sin(emission * 91);
      const y = mix(lip.y, hit.y - 0.022, u * (0.22 + 0.78 * u));
      for (let j = 0; j <= sides; j++) {
        const a = 2 * Math.PI * j / sides;
        const w = radius * (1 + 0.11 * Math.sin(3 * a + emission * 158));
        p.setXYZ(i * (sides + 1) + j, x + Math.sin(a) * w, y, lip.z + Math.cos(a) * w);
      }
    }
    p.needsUpdate = true;
    geo.computeVertexNormals();
  }
  return { mesh, trace };
}

// The first splash runs down the left slope, across the well, then up the opposite
// bank. A fixed grid intersects the flour: only the part above it can be seen.
function pool() {
  const geo = new THREE.PlaneGeometry(2.4, 2.4, 58, 58).rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  const mesh = new THREE.Mesh(geo, waterMaterial(0.46));
  mesh.renderOrder = 2;
  const shore = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    shore[i] = 0.04 * Math.sin(x * 11 + z * 7) + 0.016 * Math.sin(z * 26 - x * 17);
  }
  function gather(t, hit, strength) {
    const amount = ease(t, 0.745, 1.07);
    const absorption = ease(t, 1.075, 1.27);
    hit.y = 0.071 + 0.143 * amount;
    mesh.visible = amount > 0 && absorption < 1;
    if (!mesh.visible) return;
    const front = 2.15 * Math.sqrt(amount);
    const swell = ease(t, 0.82, 0.99);
    mesh.material.opacity = 0.49 * (1 - absorption);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const d = Math.hypot(x - hit.x, z - hit.z);
      const wake = Math.hypot(x + 0.58, (z - 0.16 + x * 0.14) * (1.55 - 0.55 * swell)) + shore[i];
      const wave = 0.055 * Math.exp(-56 * (wake - front + 0.16) ** 2);
      const ripple = Math.sin(d * 33 - t * 85 - strength * 4) * Math.exp(-d * 2.1);
      const crater = 0.038 * Math.exp(-150 * d * d);
      const height = hit.y + wave + (0.038 + 0.047 * strength) * ripple - crater;
      p.setY(i, mix(-0.02, height, ease(front - wake, -0.07, 0.15)) - 0.12 * absorption);
    }
    p.needsUpdate = true;
    geo.computeVertexNormals();
  }
  return { mesh, gather };
}

export function createPour(props) {
  const glass = tumbler(), water = liquid(), stream = jet(), puddle = pool();
  glass.add(water.mesh);
  props.add(glass, stream.mesh, puddle.mesh);
  const lip = new THREE.Vector3(), hit = new THREE.Vector3();
  let lastTime;
  function draw(t, rock, strength) {
    const up = ease(t, 0.43, 0.67), down = ease(t, 1.075, 1.34);
    const lift = up - down;
    if (t === lastTime && rock === 1 && !strength) return lift;
    lastTime = rock === 1 && !strength ? t : undefined;
    const slosh = Math.sin(rock * Math.PI * 5) * (1 - rock) ** 2 * (1 - lift);
    const tilt = (0.435 * ease(t, 0.55, 0.69) + 1.126 * ease(t, 0.69, 1.015)) * (1 - ease(t, 1.075, 1.24)) + slosh * 0.24;
    const dx = 0.4 * Math.cos(tilt) + 1.07 * Math.sin(tilt);
    const dy = 1.07 * Math.cos(tilt) - 0.4 * Math.sin(tilt);
    const pour = ease(t, 0.69, 1.015);
    glass.position.set(
      mix(mix(-1.25, -3.48, down), -0.96 + 0.42 * pour - dx, lift),
      lift * (1.55 - 0.25 * pour - dy) + Math.abs(slosh) * 0.14 + 0.42 * Math.sin(Math.PI * lift),
      mix(mix(-2.65, -1.5, down), 0.16, lift),
    );
    glass.rotation.z = -tilt;
    water.mesh.visible = t < 1.015;
    if (water.mesh.visible) water.fill(tilt);
    lip.set(glass.position.x + dx, glass.position.y + dy, glass.position.z);
    hit.set(-0.58 + 0.17 * pour, 0, 0.16);
    puddle.gather(t, hit, strength);
    stream.trace(t, lip, hit, strength);
    return lift;
  }
  return { glass, hit, stream: stream.mesh, puddle: puddle.mesh, water: water.mesh, draw };
}
