// Signed y in the point buffer distinguishes free flight (negative absolute
// altitude) from a grain attached to the current rock (positive clearance).
// A particle always has the same seed and path at a given playback time.
const fract = (x) => x - Math.floor(x);
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const hash = (n) => fract(Math.sin(n * 127.1 + 48.7) * 43758.5453);
const seeds = Array.from({ length: 2400 }, (_, i) => [
  hash(i),
  hash(i + 3200),
  hash(i + 6100),
  hash(i + 8600),
]);

// Wind combs the high saddle. The center of the airborne ribbon follows a
// curve over the silhouette, distinct from the streams sliding over the rock.
export function wind(t, gain, p, rows) {
  if (p.bloom < 0.006) return;
  const power = gain * p.bloom * (0.55 + 0.63 * p.lift + 0.32 * p.glint);
  const lean = 0.013 * p.drift;
  for (let i = 0; i < seeds.length; i++) {
    const [r, s, k, a] = seeds[i],
      phase = fract(r + t * (0.121 + 0.083 * s)),
      strand = i % 5,
      wave = strand * 1.14 + t * 0.72,
      plume = (0.002 + 0.012 * s ** 3 + 0.027 * a ** 10) * Math.sin(Math.PI * phase),
      sat = 0.31 + 0.69 * s,
      alpha = power * (0.14 + 0.8 * k ** 4) * smooth(0, 0.24, phase) * smooth(1, 0.56, phase);
    if (alpha < 0.002) continue;
    const light = 0.65 + 0.35 * Math.cos(phase * 9.4 - wave);
    const cold = 0.5 + 0.5 * Math.cos(wave * 0.5 + phase * 5.6);
    const red = 0.19 + 0.55 * cold,
      green = 0.29 + 0.59 * (1 - cold),
      blue = 1;
    const tails = i % 4 === 0 ? 6 : 1;
    for (let j = 0; j < tails; j++) {
      const u = phase - j * 0.00142;
      if (u <= 0) break;
      const arc = Math.sin(Math.PI * u),
        whirl = u * 11.6 - wave;
      const x = 0.321 + 0.342 * u;
      const z =
        0.576 +
        0.018 * Math.sin(u * 6.2 - 0.65) +
        0.032 * u +
        arc * (lean + 0.01 * Math.cos(whirl)) +
        plume * (k - 0.5) * 2;
      const y =
        0.121 -
        0.059 * smooth(0.46, 1, u) +
        arc * (0.004 + 0.012 * p.lift + 0.013 * Math.sin(whirl) + 0.013 * Math.sin(u * 5 + 0.6)) +
        plume * (s - 0.4) +
        0.0035 * Math.cos(u * 18 + wave);
      const energy = alpha * light * (1 - j / tails) ** 2;
      rows.push(x, z, -y, 1.05 + 2.35 * sat, red, green, blue, energy);
      if (j === 0 && i % 6 === 0) rows.push(x, z, -y, 13 + 18 * s, red, green, blue, 0.093 * energy);
    }
  }
}

// A little of the crest blows forward and falls as oblique threads. Fast
// treble releases a wider veil. A soft start and landing keep the endpoints
// from blinking. Depth testing cuts each thread at the moving slope.
export function rain(age, gain, launch, p, rows) {
  const thin = 1 - smooth(0.39, 0.69, launch.bass);
  const power =
    gain *
    (0.11 + 1.34 * smooth(0.62, 0.95, launch.detail)) *
    (0.46 + 0.54 * p.bloom) *
    (0.19 + 0.81 * thin);
  if (age < 0.22 || age > 2.17 || power < 0.005) return;
  const ledge = 0.42 + 0.105 * (1 - launch.bass) + 0.041 * p.drift;
  for (let i = 0; i < 1240; i++) {
    const [r, s, k, a] = seeds[i];
    const start = 0.22 + (0.72 - 0.22 * p.drift) * r + 0.3 * k;
    const life = 0.82 + 0.35 * s;
    const u = (age - start) / life;
    if (u <= 0 || u >= 1) continue;
    const x = ledge + 0.148 * (r - 0.45) + 0.044 * (k - 0.5);
    const z = 0.583 + 0.025 * Math.sin(r * 5.7) + 0.05 * a;
    const y = 0.137 + 0.014 * p.lift + 0.012 * s - 0.02 * smooth(0.48, 0.66, x);
    const h = 0.005 + 0.016 * k;
    const strength = power * (0.115 + 0.81 * a ** 4) * smooth(0, 0.18, u) * smooth(1, 0.67, u);
    const hot = 0.5 + 0.5 * Math.cos(4.6 * r + 0.7 * s + p.drift);
    const cr = 0.15 + 0.81 * hot,
      cg = 0.9 - 0.56 * hot,
      cb = 0.93 + 0.07 * k;
    for (let j = 0; j < 3; j++) {
      const d = u - j * 0.0028;
      if (d < 0) break;
      const px = x + (0.013 + 0.028 * k) * d + 0.006 * Math.sin(d * 4 + r * 6) * d;
      const py = Math.max(0.002, y + h * (1 - (2 * d - 1) ** 2) - 0.092 * d * d);
      const pz = z + (0.048 + 0.047 * s) * d;
      rows.push(px, pz, -py, -(1.05 + 2.04 * a), cr, cg, cb, strength * (1 - j / 3) ** 2);
      if (!j && i % 5 === 0) rows.push(px, pz, -py, 15 + 16 * k, cr, cg, cb, strength * 0.098);
    }
  }
}
