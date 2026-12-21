import { particleRoute, byDistance } from './routes.mjs';
import { view } from './camera.mjs';
export { cameras } from './camera.mjs';
import { wind, rain } from './weather.mjs';

const ease = (a, b, t) => {
  let v = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return v * v * (3 - 2 * v);
};
const lerp = (a, b, t) => a + (b - a) * t;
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
// Each route gets a cooler shadow and a warm or luminous leading edge.
const colors = [
  [
    [0.95, 0.165, 0.28],
    [1, 0.735, 0.29],
  ],
  [
    [0.095, 0.31, 1],
    [0.16, 1, 0.84],
  ],
  [
    [0.225, 0.08, 1],
    [0.89, 0.365, 0.93],
  ],
];
const beds = [trunk, ...forks].map((line, i) => {
  let path = pathFrom(line);
  return {
    path,
    stream: [0, 1, 2].map((j) =>
      particleRoute(path, {
        seed: 103 + i * 17 + j * 34,
        count: i ? 153 : 234,
        tails: 4,
        spacing: 0.00185,
        drift: 0.155 + 0.026 * j,
      }),
    ),
  };
});

// Reserve the full downhill run for notes with some weight. An answering
// chime can break into rain, or leave one cold tributary in the shade.
function allocation(launch, phrase) {
  const weight = ease(0.38, 0.79, launch.bass + 0.21 * phrase.lift + 0.34 * (1 - launch.detail));
  const chord = ease(0.63, 0.98, launch.body);
  const air = ease(0.74, 0.95, launch.detail);
  return [
    0.12 + 0.83 * weight + 0.1 * (1 - air),
    0.08 + 0.62 * air * (1 - chord * 0.85) + 0.44 * weight * phrase.bloom,
    0.065 + 0.78 * chord * (1 - 0.81 * air) + 0.21 * weight,
  ];
}

function dust(t, events, gain, rows, sample) {
  if (gain < 0.001) return;
  for (const { age, strength } of events) {
    const launch = sample(t - age),
      phrase = sample.phrase(t - age);
    const voices = allocation(launch, phrase);
    rain(age, gain * strength, launch, phrase, rows);
    for (let i = 0; i < beds.length; i++) {
      const bed = beds[i],
        [cool, warm] = colors[i];
      const begin = [0, 0.392, 0.239][i],
        length = [1.29, 1.02, 1.05][i];
      const head = (age - begin) / length;
      if (head <= 0 || head >= 1.57) continue;
      const power = gain * strength * voices[i] * ease(0, 0.19, head) * ease(1.57, 0.88, head);
      if (power < 0.003) continue;
      bed.stream.forEach((run, j) => {
        const front = head - j * 0.038;
        run({ beat: age, gain: power, front }, (x, z, w, a, r, u, k, id) => {
          const lag = front - u,
            fade = ease(-0.13, -0.025, lag) * ease(0.67, 0.27, lag);
          if (fade <= 0) return;
          const curve = Math.sin(Math.PI * u);
          const turn = 2 * Math.PI * (2.45 * u - j * 0.31 - age * 0.39 + 0.11 * phrase.drift);
          const curl = j * Math.sin(turn) * 0.0035 * curve;
          const spread = (r - 0.5) * (0.004 + 0.028 * ease(-0.1, 0.38, lag)) * curve;
          const rise = 0.00135 + (0.0014 + 0.007 * r * r + 0.004 * j * (1 + Math.cos(turn))) * curve;
          const v = (0.26 + r * r * r * 1.6) * (j === 0 ? 0.83 : 0.69) * a * fade;
          if (v < 0.002) return;
          const h = 0.13 + 0.74 * ease(0.39, -0.02, lag) + 0.12 * r;
          const cr = lerp(cool[0], warm[0], h),
            cg = lerp(cool[1], warm[1], h),
            cb = lerp(cool[2], warm[2], h);
          const px = x + curl + spread,
            pz = z - 0.65 * curl + spread * 0.73;
          rows.push(px, pz, rise, 1.85 + 4.2 * r, cr, cg, cb, v);
          if (k === 0 && id % 3 === 0) rows.push(px, pz, rise, 16 + 19 * r, cr, cg, cb, v * 0.121);
        });
      });
      // Laminar threads moving toward the light, each with a different delay.
      for (let strand = 0; strand < 5; strand++) {
        const p = [0, 0, 0];
        for (let k = 0; k < 130; k++) {
          const v = k / 129,
            u = head - 0.39 * v - 0.014 * strand;
          if (u <= 0 || u >= 1) continue;
          bed.path(u, p);
          const spin = 6.28 * (strand * 0.21 + 0.91 * u - 0.41 * age);
          const w = 0.005 * Math.sin(Math.PI * u) * (0.29 + v) * strand * 0.46;
          const a = power * (1 - v) ** 2 * 0.25 * ease(0, 0.04, u) * ease(1, 0.9, u);
          rows.push(
            p[0] + w * Math.sin(spin),
            p[1] - 0.38 * w * Math.sin(spin),
            0.002 + w * (1.24 + Math.cos(spin)),
            3.65 - 1.7 * v,
            lerp(warm[0], cool[0], v),
            lerp(warm[1], cool[1], v),
            lerp(warm[2], cool[2], v),
            a,
          );
        }
      }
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
    const level = gain * strength * allocation(sample(t - age), sample.phrase(t - age))[0];
    let f = (age - 1.052) / 0.319;
    for (let j = 0; j < 530; j++) {
      let a = f - j * 0.00152;
      if (a < 0 || a > 1) continue;
      let r = 0.5 + 0.5 * Math.cos(2348.5 * Math.sin(j * 297)),
        [x, z] = bank(a);
      let power = level * ease(0, 0.32, a) * ease(0.765, 0, f - a) * ease(1, 0.9, a);
      let drift = Math.sin(j * 2347.57) * 0.0026 * Math.sin(a * 3.1416);
      rows.push(
        x + drift,
        z - drift,
        0.001 + Math.sin(Math.PI * a) * (0.002 + 0.005 * r * r),
        1.62 + 3 * r,
        1,
        0.65,
        0.28,
        power * (0.12 + 0.37 * r),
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
          1 - 0.86 * u,
          0.72 + 0.17 * u,
          0.36 + 0.64 * ease(0, 0.61, u),
          glint * (0.076 + 0.58 * r ** 4),
        );
        if (j % 5 === 0) rows.push(x, z, hop, 17, 1, 0.54, 0.2, glint * 0.035);
      }
  }
}

// In the live player reuse a packed staging buffer instead of creating
// several megabytes of transient arrays at every redraw. Offline comparisons
// omit the buffer so the caller can retain each independently.
export function pointBuffer() {
  let data = new Float32Array(8 * 24576),
    n = 0;
  return {
    begin(header) {
      data.set(header);
      n = header.length;
    },
    push(x, z, y, width, r, g, b, a) {
      if (n + 8 > data.length) {
        const larger = new Float32Array(data.length * 2);
        larger.set(data);
        data = larger;
      }
      data[n++] = x;
      data[n++] = z;
      data[n++] = y;
      data[n++] = width;
      data[n++] = r;
      data[n++] = g;
      data[n++] = b;
      data[n++] = a;
    },
    finish() {
      return data.subarray(0, n);
    },
  };
}
export function frame(sample, time, opts = {}, rows = pointBuffer()) {
  const {
    scale = 1,
    fold = 0.86,
    fine = 0.64,
    detail = 0.82,
    particles = 1,
    center = 0.54,
    band = 0.255,
    mode = 0,
    manual = false,
    blend = 0.7,
    phrasing = 1,
  } = opts;
  const { eye, vp } = view(opts);
  const q = sample(time),
    p = sample.phrase(time);
  // Compare the short response in 05 with longer gestures. Only the short
  // response needs to sample individual bands in the render loop.
  const mix = (a, b) => lerp(a, b, phrasing);
  const smooth = (t, key, a, b) =>
    [0, 0.036, 0.072, 0.108, 0.144].reduce(
      (sum, lag, i) => sum + [0.24, 0.285, 0.22, 0.16, 0.095][i] * ease(a, b, sample(t - lag)[key]),
      0,
    );
  const mid = phrasing < 1 ? smooth(time, 'body', 0.54, 0.97) : 0;
  const top = phrasing < 1 ? ease(0.43, 1, q.detail) : 0;
  const lift = (lag) => {
    if (manual) return fold;
    const quick = phrasing < 1 ? 0.86 * smooth(time - lag, 'bass', 0.38, 0.99) + 0.18 * mid : 0;
    const long = sample.phrase(Math.max(0, time - lag * 1.55));
    return fold * mix(quick, long.lift);
  };
  const spires = manual ? blend : blend * mix(mid, p.spire);
  const normals = manual ? detail : detail * mix(top, 0.76 * p.relief + 0.24 * p.glint);
  const height = manual ? center : Math.min(1, Math.max(0, center + phrasing * (p.height - 0.54)));
  rows.begin([
    ...vp,
    ...eye,
    scale,
    lift(0),
    spires,
    normals,
    particles,
    0.147,
    mode,
    height,
    band,
    lift(0.145),
    lift(0.29),
    manual ? 0 : p.bloom,
    manual ? fine : fine * mix(top, p.relief),
  ]);
  if (mode === 0 && particles > 0) {
    wind(time, particles, p, rows);
    dust(time, q.events, particles, rows, sample);
    if (opts.shore) arrivals(time, q.events, particles, rows, sample);
  }
  return rows.finish();
}
