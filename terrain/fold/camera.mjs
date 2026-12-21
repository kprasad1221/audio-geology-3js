// World coordinates: X east, Y up, Z south. Distances are fractions of the map width.
export const cameras = [
  [[0.705, 0.228, 0.959], [0.556, 0.056, 0.521], 42],
  [[0.633, 0.186, 0.823], [0.49, 0.109, 0.535], 30],
  [[0.5, 0.165, 0.84], [0.484, 0.115, 0.523], 23],
];

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const rad = Math.PI / 180;
const halfPi = Math.PI / 2;
const near = 0.003,
  far = 4;

function pose(cam, yaw = 0, tilt = 0, zoom = 1) {
  const [[ex, ey, ez], [x, y, z], fov] = cameras[cam] || cameras[0];
  const horizontal = Math.hypot(ex - x, ez - z);
  const rise = Math.max(0.004, ey - y + tilt);
  return {
    x,
    y,
    z,
    fov: fov * zoom,
    heading: Math.atan2(ex - x, ez - z) + yaw,
    pitch: Math.atan2(rise, horizontal),
    distance: Math.hypot(horizontal, rise),
  };
}

function lens(fov, aspect) {
  return Math.tan((clamp(fov * Math.max(1, 1.43 / aspect), 5, 77) * rad) / 2);
}

// The horizontal axis is defined by heading even when looking straight down.
export function view({ cam = 0, aspect = 16 / 9, yaw, tilt, zoom, view: state } = {}) {
  const s = state || pose(cam, yaw, tilt, zoom);
  const { x, y, z, heading, pitch, distance } = s;
  const sin = Math.sin(heading),
    cos = Math.cos(heading);
  const flat = distance * Math.cos(pitch);
  const eye = [
    x + flat * sin,
    Math.max(s.floor || 0.004, y + distance * Math.sin(pitch)),
    z + flat * cos,
  ];
  const rise = eye[1] - y;
  const length = Math.hypot(flat, rise);
  const right = [cos, 0, -sin];
  const back = [(sin * flat) / length, rise / length, (cos * flat) / length];
  const up = [(-sin * rise) / length, flat / length, (-cos * rise) / length];
  const tan = lens(s.fov, aspect);
  const A = (near + far) / (near - far),
    B = (2 * near * far) / (near - far);
  const vp = [
    ...[0, 1, 2].flatMap((i) => [right[i] / (tan * aspect), up[i] / tan, A * back[i], -back[i]]),
    -dot(eye, right) / (tan * aspect),
    -dot(eye, up) / tan,
    -A * dot(eye, back) + B,
    dot(eye, back),
  ];
  return { eye, vp, right, up, back, tan };
}

// Use a conservative envelope of the allowed Fold, Spires and Fine cut gains.
// The camera never bobs with the music. The maximum over nearby cells includes
// the near plane and grid interpolation. The outer ring eases the approach.
function terrainProbe(fields, n) {
  if (fields.length !== n * n * 4) throw new RangeError('Expected packed RGBA terrain');
  const ceiling = new Float32Array(n * n);
  for (let i = 0; i < ceiling.length; i++) {
    const j = i * 4;
    ceiling[i] =
      0.147 *
      (fields[j] + 1.31 * Math.max(0, fields[j + 1], fields[j + 2]) + 1.8 * Math.max(0, fields[j + 3]));
  }
  const cell = (v) => clamp(Math.floor(v * n), 0, n - 1);
  const height = (x, z) => fields[4 * (cell(z) * n + cell(x))] * 0.147;
  function floor(x, z) {
    const pad = 0.009 + 1 / n,
      radius = pad + 0.018;
    let limit = 0.008;
    if (x < -radius || z < -radius || x > 1 + radius || z > 1 + radius) return limit;
    const left = cell(x - radius),
      right = cell(x + radius),
      bottom = cell(z + radius);
    for (let j = cell(z - radius); j <= bottom; j++) {
      const dy = Math.abs((j + 0.5) / n - z);
      for (let i = left; i <= right; i++) {
        const range = Math.max(dy, Math.abs((i + 0.5) / n - x));
        const w = clamp((radius - range) / (radius - pad), 0, 1);
        limit = Math.max(limit, ceiling[j * n + i] * w + 0.008);
      }
    }
    return limit;
  }
  return { floor, height };
}

export function createCamera(canvas, schedule) {
  let cam = 1,
    target = pose(cam),
    current = { ...target },
    last,
    terrain;
  const pointers = new Map();
  function reset(index = cam) {
    cam = cameras[index] ? index : 0;
    current = pose(cam);
    target = { ...current };
    pointers.clear();
    last = undefined;
    schedule();
  }
  function overhead() {
    // Choose the nearest turn of north after any number of complete orbits.
    const heading = Math.round(current.heading / (2 * Math.PI)) * 2 * Math.PI;
    target = { x: 0.5, y: 0.065, z: 0.5, pitch: halfPi, heading, distance: 1.52, fov: 42 };
    schedule();
  }
  function focus([x, y, z]) {
    target.x = clamp(x, 0, 1);
    target.z = clamp(z, 0, 1);
    target.y = clamp(y, 0, 0.25);
    schedule();
  }
  function setTerrain(fields, n = 1024) {
    terrain = terrainProbe(fields, n);
    schedule();
  }
  function snapshot() {
    const state = { ...current };
    if (terrain) {
      const { eye } = view({ view: state });
      state.floor = terrain.floor(eye[0], eye[2]);
    }
    return { view: state };
  }
  function update(timeMs = performance.now()) {
    const dt = last == null ? 16 : clamp(timeMs - last, 0, 50);
    last = timeMs;
    // Damp toward bounded goals. There is no residual velocity at a limit.
    const weight = 1 - Math.exp(-dt / (pointers.size ? 38 : 76));
    let moving = false;
    for (const key of Object.keys(target)) {
      const diff = target[key] - current[key];
      if (Math.abs(diff) < 1e-6) current[key] = target[key];
      else {
        current[key] += weight * diff;
        moving = true;
      }
    }
    if (moving) schedule();
    return snapshot();
  }
  const aspect = () => (canvas.clientWidth || 1) / (canvas.clientHeight || 1);
  function pan(dx, dy) {
    const { right, up, tan } = view({ view: target, aspect: aspect() });
    const units = (2 * target.distance * tan) / (canvas.clientHeight || 1);
    focus([target.x, target.y, target.z].map((v, i) => v + (dy * up[i] - dx * right[i]) * units));
  }
  function dolly(factor) {
    target.distance = clamp(target.distance * factor, 0.024, 2.2);
    schedule();
  }
  function pick(event) {
    if (!terrain) return;
    const rect = canvas.getBoundingClientRect();
    const { eye, back, right, up, tan } = view({ ...snapshot(), aspect: aspect() });
    const sx = (((event.clientX - rect.left) * 2) / rect.width - 1) * aspect() * tan;
    const sy = (1 - ((event.clientY - rect.top) * 2) / rect.height) * tan;
    const ray = back.map((v, i) => -v + sx * right[i] + sy * up[i]);
    for (let t = near; t < far; t += 0.00075) {
      const x = eye[0] + ray[0] * t,
        z = eye[2] + ray[2] * t;
      if (x < 0 || x > 1 || z < 0 || z > 1) continue;
      const y = terrain.height(x, z);
      if (eye[1] + ray[1] * t <= y) return focus([x, y, z]);
    }
  }
  function down(e) {
    if (e.altKey && e.button === 0) return pick(e);
    if (pointers.size >= 2) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: e.button !== 0 || e.shiftKey });
  }
  function move(e) {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y;
    if (pointers.size === 2) {
      const [a, b] = pointers.values();
      const q = a === p ? b : a;
      const before = Math.hypot(p.x - q.x, p.y - q.y);
      const after = Math.hypot(e.clientX - q.x, e.clientY - q.y);
      if (Math.min(before, after) > 6) dolly(before / after);
      pan(dx / 2, dy / 2);
    } else if (p.pan || e.shiftKey) pan(dx, dy);
    else {
      target.heading -= (2 * Math.PI * dx) / (canvas.clientWidth || 1);
      target.pitch = clamp(target.pitch + (Math.PI * dy) / (canvas.clientHeight || 1), rad, halfPi);
      schedule();
    }
    p.x = e.clientX;
    p.y = e.clientY;
  }
  function wheel(e) {
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1;
    dolly(Math.exp(0.0014 * clamp(e.deltaY * unit, -600, 600)));
  }

  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    canvas.addEventListener(event, (e) => pointers.delete(e.pointerId));
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', wheel, { passive: false });
  canvas.addEventListener('dblclick', () => reset());
  return { reset, update, overhead, focus, setTerrain };
}
