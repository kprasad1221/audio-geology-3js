import { particleRoute, byDistance } from './routes.mjs';
const ease = (a, b, t) => {
  let v = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return v * v * (3 - 2 * v);
};
const norm3 = (v) => v.map((q) => q / Math.hypot(...v));
const dot3 = (v, w) => v[0] * w[0] + v[1] * w[1] + v[2] * w[2];
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
function projection(eye, focus, fov, aspect) {
  let z = norm3(eye.map((v, i) => v - focus[i])),
    x = norm3(cross3([0, 1, 0], z)),
    y = cross3(z, x);
  let g = 1 / Math.tan((fov * Math.PI) / 360),
    n = 0.003,
    f = 4,
    A = (n + f) / (n - f),
    B = (2 * n * f) / (n - f);
  return [
    ...[0, 1, 2].flatMap((i) => [(x[i] * g) / aspect, y[i] * g, A * z[i], -z[i]]),
    (-dot3(eye, x) * g) / aspect,
    -dot3(eye, y) * g,
    -A * dot3(eye, z) + B,
    dot3(eye, z),
  ];
}
export const cameras = [
  [[0.705, 0.228, 0.959], [0.556, 0.056, 0.521], 42],
  [[0.633, 0.186, 0.823], [0.49, 0.109, 0.535], 30],
  [[0.5, 0.165, 0.84], [0.484, 0.115, 0.523], 23],
];
// One continuous sweep down a spur, two forks that meet at exact knots.
// Coordinates are normalized to the Alpine map, x east and z south.
const trunk = [
  [0.369, 0.571],
  [0.389, 0.556],
  [0.406, 0.55],
  [0.419, 0.554],
  [0.439, 0.558],
  [0.455, 0.548],
  [0.476, 0.545],
  [0.487, 0.554],
  [0.505, 0.56],
  [0.521, 0.573],
  [0.536, 0.591],
  [0.555, 0.604],
  [0.574, 0.616],
  [0.601, 0.626],
  [0.63, 0.637],
  [0.65, 0.653],
];
const forks = [
  [
    trunk[6],
    [0.49, 0.536],
    [0.51, 0.527],
    [0.529, 0.524],
    [0.54, 0.52],
    [0.557, 0.51],
    [0.58, 0.511],
    [0.596, 0.527],
    [0.613, 0.541],
    [0.628, 0.554],
    [0.639, 0.574],
  ],
  [
    trunk[4],
    [0.451, 0.571],
    [0.462, 0.588],
    [0.462, 0.604],
    [0.45, 0.621],
    [0.45, 0.642],
    [0.464, 0.654],
    [0.47, 0.671],
    [0.479, 0.69],
  ],
];
function pathFrom(control) {
  let curve = (u) => {
    const j = u * (control.length - 1),
      k = Math.min(control.length - 2, Math.floor(j)),
      t = j - k;
    const [a, b, c, d] = [-1, 0, 1, 2].map(
      (i) => control[Math.max(0, Math.min(control.length - 1, i + k))],
    );
    return [0, 1].map(
      (i) =>
        b[i] +
        0.5 *
          t *
          (c[i] -
            a[i] +
            t * (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i] + t * (-a[i] + 3 * b[i] - 3 * c[i] + d[i]))),
    );
  };
  return byDistance(curve, 340);
}
const glow = [
  [1, 0.64, 0.22],
  [0.24, 0.77, 1],
  [0.76, 0.48, 1],
];
const beds = [trunk, ...forks].map((line, i) => {
  let path = pathFrom(line);
  return {
    path,
    stream: [0, 1, 2].map((j) =>
      particleRoute(path, {
        seed: 103 + i * 17 + j * 34,
        count: i ? 119 : 219,
        tails: 3,
        spacing: 0.0028,
        drift: 0.28 + 0.046 * j,
      }),
    ),
  };
});
function dust(t, events, gain, rows, sample) {
  if (gain < 0.001) return;
  function grain(u, v, y, s, f, c, halo) {
    if (f < 0.003) return;
    rows.push(u, v, y, s, ...c, f);
    if (halo) rows.push(u, v, y, s * 5.4, ...c, f * 0.11);
  }
  for (let { age, strength } of events)
    for (let [i, bed] of beds.entries()) {
      let begin = [0, 0.392, 0.239][i],
        length = [1.29, 1.02, 1.05][i];
      let head = (age - begin) / length;
      if (head < 0 || head > 1.37) continue;
      let launch = sample(t - age);
      let tint = [launch.bass, launch.detail, launch.body][i];
      let power =
        gain *
        strength *
        (0.31 + 0.89 * ease(0.45, 0.99, tint)) *
        ease(0, 0.087, head) *
        (1 - ease(0.94, 1.35, head));
      bed.stream.forEach((run, j) => {
        let f = head - j * 0.038;
        run({ beat: age, gain: power, front: f }, (u, v, w, a, r, l, k, id) => {
          let dist = f - l;
          if (dist < -0.1 || dist > 0.52) return;
          let turn = (l * 6.4 - j * 0.36 - age * 0.91) * 6.2832;
          let curve = Math.sin(Math.PI * l),
            curl = j * Math.sin(turn) * 0.0023 * curve;
          let loose = Math.min(1, Math.abs(dist) * 4.0);
          let p = (r - 0.5) * (0.0035 + loose * 0.024) * curve;
          let rise = 0.00072 + (0.0005 + 0.008 * r * r + 0.0034 * j * (1 + Math.cos(turn))) * curve;
          let bright = (0.17 + Math.pow(r, 3) * 1.85) * (j === 0 ? 1 : 0.67);
          grain(
            u + curl + p,
            v - 0.65 * curl + p * 0.7,
            rise,
            2.2 + 5 * r,
            a * bright * 1.6,
            glow[i],
            k === 0 && id % 3 === 0,
          );
        });
      });
      // Lift a sheaf of grains from one ledge, fall under gravity and vanish at contact.
      for (let k = 0; k < 240; k++) {
        let u = head - (0.23 * k) / 239;
        if (u < 0 || u > 1) continue;
        let [x, z] = bed.path(u),
          v = k / 239;
        grain(x, z, 0.0028, 2.1 + 2.8 * (1 - v), power * 0.53 * (1 - v) * (1 - v), glow[i], k % 8 === 0);
      }
      let landing = i ? 0.62 : 0.493;
      for (let k = 0; k < 124; k++) {
        let r = (k * 0.618033989) % 1,
          side = Math.sin(k * 873.12),
          f = (head - landing - r * 0.132) / (0.37 + 0.071 * side);
        if (f < 0 || f >= 1) continue;
        let [u, v] = bed.path(landing + (k % 7) * 0.003 + (0.073 + 0.14 * r) * f);
        let h = 0.001 + (0.012 + 0.055 * r * r) * (4 * f * (1 - f));
        grain(
          u + side * f * 0.014,
          v + Math.sin(k * 32.44) * f * 0.019,
          h,
          2 + r * 5.6,
          power * (1 - 0.7 * f) * (0.62 + 1.61 * r),
          glow[i],
          k % 4 === 0,
        );
      }
    }
}
// The last bright point in the first pass faded inland. Let the same onset
// reach the water and open two shallow arcs. Shore is an optional study.
const bank = pathFrom([
  trunk[12],
  trunk[13],
  trunk[14],
  trunk[15],
  [0.655, 0.656],
  [0.662, 0.66],
  [0.668, 0.666],
  [0.67, 0.671],
]);
function arrivals(t, events, gain, rows, sample) {
  for (let { age, strength } of events) {
    if (age < 1.052 || age > 2.135 || gain === 0) continue;
    const level = gain * strength * (0.35 + 0.74 * ease(0.45, 0.95, sample(t - age).bass));
    let f = (age - 1.052) / 0.319;
    for (let j = 0; j < 530; j++) {
      let a = f - j * 0.00152;
      if (a < 0 || a > 1) continue;
      let r = 0.5 + 0.5 * Math.cos(2348.5 * Math.sin(j * 297)),
        [x, z] = bank(a);
      let power = level * ease(0, 0.32, a) * ease(0.765, 0, f - a);
      let drift = Math.sin(j * 2347.57) * 0.0026 * Math.sin(a * 3.1416);
      rows.push(
        x + drift,
        z - drift,
        0.001 + Math.sin(Math.PI * a) * (0.002 + 0.005 * r * r),
        1.62 + 3 * r,
        1,
        0.65,
        0.28,
        power * (0.22 + 0.58 * r),
      );
      if (j % 7 === 0) rows.push(x + drift, z - drift, 0.002, 25, 1, 0.48, 0.19, power * 0.051);
    }
    // Locations are constrained to a fan on the lake side of the bank.
    let [ox, oz] = bank(1);
    for (let k = 0; k < 2; k++)
      for (let j = 0; j < 560; j++) {
        let r = 0.5 + 0.5 * Math.sin(3473.6 * Math.sin(j * 89.02)),
          phi = 0.06 + (1.97 * j) / 560 + 0.036 * Math.sin(j * 87);
        let u = (age - 1.34 - k * 0.105 - 0.045 * r) / 0.635;
        if (u <= 0 || u >= 1) continue;
        let rad =
          (1 - (1 - u) ** 2) * (0.042 - 0.011 * k) * (1 + 0.065 * Math.sin(4.5 * phi)) +
          0.0023 * (r - 0.5);
        let x = ox + rad * Math.cos(phi),
          z = oz + rad * Math.sin(phi);
        let glint =
          level *
          (1 - 0.33 * k) *
          Math.pow(1 - u, 1.1) *
          ease(0, 0.1, u) *
          Math.sin((j / 560) * Math.PI) ** 0.51;
        let hop = 0.00072 + 0.01 * 4 * u * (1 - u) * r ** 9;
        rows.push(
          x,
          z,
          hop,
          1.5 + 3.2 * r,
          1 - 0.49 * u,
          0.72 + 0.17 * u,
          0.36 + 0.64 * u,
          glint * (0.13 + 0.96 * r ** 4),
        );
        if (j % 5 === 0) rows.push(x, z, hop, 17, 1, 0.54, 0.2, glint * 0.068);
      }
  }
}
export function frame(sample, time, opts = {}) {
  let {
    cam = 0,
    aspect = 16 / 9,
    scale = 1,
    fold = 0.86,
    fine = 0.64,
    detail = 0.82,
    particles = 1,
    center = 0.54,
    band = 0.44,
    mode = 0,
    manual = false,
    yaw = 0,
    tilt = 0,
    zoom = 1,
    blend = 0.7,
  } = opts;
  let [eye, target, fov] = cameras[cam],
    dx = eye[0] - target[0],
    dz = eye[2] - target[2];
  eye = [
    target[0] + dx * Math.cos(yaw) + dz * Math.sin(yaw),
    eye[1] + tilt,
    target[2] + dz * Math.cos(yaw) - dx * Math.sin(yaw),
  ];
  // A short causal average softens sharp changes of shape. Timing of grains stays independent.
  const smooth = (t, key, a, b) =>
    [0, 0.036, 0.072, 0.108, 0.144].reduce(
      (sum, lag, i) => sum + [0.24, 0.285, 0.22, 0.16, 0.095][i] * ease(a, b, sample(t - lag)[key]),
      0,
    );
  let q = sample(time),
    low = smooth(time, 'bass', 0.38, 0.99),
    mid = smooth(time, 'body', 0.54, 0.97),
    top = ease(0.43, 1, q.detail);
  let amt = manual ? fold : fold * (0.86 * low + 0.18 * mid),
    b = manual ? blend : mid * blend,
    micro = manual ? detail : top * detail;
  const vp = projection(eye, target, Math.min(77, fov * zoom * Math.max(1, 1.43 / aspect)), aspect);
  const delayed = (dt) =>
    manual ? fold : fold * (0.86 * smooth(time - dt, 'bass', 0.38, 0.99) + 0.18 * mid);
  let rows = [
    ...vp,
    ...eye,
    scale,
    amt,
    b,
    micro,
    particles,
    0.147,
    mode,
    center,
    band,
    delayed(0.145),
    delayed(0.29),
    top,
    manual ? fine : fine * top,
  ];
  if (mode === 0) dust(time, q.events, particles, rows, sample);
  if (mode === 0 && opts.shore) arrivals(time, q.events, particles, rows, sample);
  return new Float32Array(rows);
}
