// The broad changes of shape can anticipate an approaching crest because the
// file is measured before playback. Attacks keep their separate measured times.
const stride = 7;
const clamp = (x) => Math.max(0, Math.min(1, x));
function smooth(lo, hi, x) {
  const t = clamp((x - lo) / (hi - lo));
  return t * t * (3 - 2 * t);
}

// Two centered box passes give a triangular window. Replicate the endpoints
// so a held note doesn't introduce a swell at the edge of the file.
function smoothBand(input, seconds, hop) {
  const r = Math.max(1, Math.round((0.5 * seconds) / hop)),
    n = input.length;
  function pass(data) {
    const out = new Float32Array(n);
    const at = (i) => data[Math.min(n - 1, Math.max(0, i))];
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += at(k);
    for (let i = 0; i < n; i++) {
      out[i] = sum / (2 * r + 1);
      sum += at(i + r + 1) - at(i - r);
    }
    return out;
  }
  return pass(pass(input));
}

export function preparePhrases(track) {
  const { frames, hop, rows } = track;
  const raw = (k) => Float32Array.from({ length: frames }, (_, i) => rows[i * 3 + k]);
  const bass = raw(0),
    body = raw(1),
    detail = raw(2);
  const low = smoothBand(bass, 0.54, hop),
    mid = smoothBand(body, 0.67, hop);
  const treble = smoothBand(detail, 0.41, hop),
    light = smoothBand(detail, 0.095, hop);
  const weight = smoothBand(low, 1.48, hop),
    line = smoothBand(mid, 1.25, hop);
  const shine = smoothBand(treble, 1.25, hop);
  // Find large rises in bass that follow a rest, allowing a midrange rise
  // around the same time to distinguish two equally strong notes.
  const peaks = [];
  const ago = (i, sec) => Math.max(0, i - Math.round(sec / hop));
  for (let i = 1; i < frames - 1; i++) {
    if (low[i] <= low[i - 1] || low[i] < low[i + 1]) continue;
    const turn = Math.max(low[i] - low[ago(i, 0.64)], 0.72 * (low[i] - low[ago(i, 1.48)]));
    const chord = mid[Math.min(frames - 1, i + Math.round(0.34 / hop))] - mid[ago(i, 0.51)];
    const rank = 0.59 * low[i] + 0.31 * turn + 0.21 * chord;
    if (rank > 0.36 && turn > 0.025) peaks.push({ i, rank });
  }
  // One continuous gesture around the clearest crest of each local passage.
  // A longer sustain spends more time settling back into the rock.
  const arc = new Float32Array(frames);
  const occupied = new Uint8Array(frames);
  for (const { i, rank } of peaks.sort((a, b) => b.rank - a.rank)) {
    if (occupied[i]) continue;
    occupied.fill(1, ago(i, 2.34), i + Math.ceil(2.34 / hop));
    const rise = 0.82 + line[i] * 0.62,
      fall = 1.08 + weight[i] * 0.83;
    const center = i + Math.round(0.22 / hop);
    const size = smooth(0.34, 0.67, rank);
    for (let j = ago(center, rise); j < frames && j < center + fall / hop; j++) {
      const d = (j - center) * hop;
      const u = Math.abs(d) / (d < 0 ? rise : fall);
      arc[j] += size * (1 - smooth(0, 1, u));
    }
  }

  const out = new Float32Array(frames * stride);
  for (let i = 0; i < frames; i++) {
    const j = i * stride,
      b = ago(i, 0.18),
      later = ago(i, 0.45);
    const gate = smooth(0.01, 0.24, Math.max(bass[i], body[i], detail[i]));
    if (!gate) continue;
    const crest = clamp(arc[i]);
    const base = smooth(0.23, 0.94, 0.61 * low[b] + 0.39 * weight[b]);
    const color = smooth(0.28, 0.98, 0.66 * mid[i] + 0.34 * line[i]);
    const fine = smooth(0.12, 0.99, treble[b]);
    const broad = 0.42 * weight[i] + 0.36 * line[i] + 0.22 * shine[i];
    const balance = Math.tanh(2.8 * (shine[i] - weight[i]));
    out[j] = gate * clamp(0.35 * base + 0.65 * crest);
    out[j + 1] = gate * color * (0.34 + 0.43 * clamp(arc[later]) + 0.23 * fine);
    out[j + 2] = gate * fine * (0.42 + 0.58 * color);
    out[j + 3] = gate * smooth(0.22, 0.99, light[i]);
    // A crest lifts the band toward the snow. Between crests let the
    // balance of treble and bass pull it back over the lower folds.
    // Store the offset from 0.54 so a quiet row is exactly zero.
    const band = 0.105 * balance - 0.063 * broad + crest * (0.18 - 0.08 * balance);
    out[j + 4] = gate * Math.min(0.2, Math.max(-0.15, band));
    out[j + 5] =
      gate * Math.tanh(2.9 * (line[i] - weight[i] - 0.15 * broad) + 1.45 * (crest - arc[later]));
    out[j + 6] = gate * smooth(0.14, 0.98, broad) * (0.58 + 0.24 * crest + 0.18 * color);
  }
  track.phrases = out;
  return track;
}

export function phraseAt(track, t) {
  const { frames, hop, duration } = track;
  if (!Number.isFinite(t) || t < 0 || t > duration || !frames)
    return { lift: 0, spire: 0, relief: 0, glint: 0, height: 0.54, drift: 0, bloom: 0 };
  const values = track.phrases || preparePhrases(track).phrases;
  const at = Math.min(t / hop, frames - 1),
    i = Math.floor(at),
    a = stride * i;
  const b = stride * Math.min(frames - 1, i + 1);
  const tap = (k) => values[a + k] + (at - i) * (values[b + k] - values[a + k]);
  return {
    lift: tap(0),
    spire: tap(1),
    relief: tap(2),
    glint: tap(3),
    height: 0.54 + tap(4),
    drift: tap(5),
    bloom: tap(6),
  };
}
