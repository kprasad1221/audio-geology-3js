// Pixel Rhythms Labs • distances are fractions of the entire path.
// Bake once per geometry change. The evaluator can also wrap a Three.js curve.
export function byDistance(curve, segments = 192) {
  if (!Number.isInteger(segments) || segments < 2) throw RangeError('segments');
  const points = [],
    length = new Float64Array(segments + 1);
  for (let i = 0; i <= segments; i++) {
    const [x, y, z = 0] = curve(i / segments);
    if (![x, y, z].every(Number.isFinite)) throw RangeError('path coordinate');
    if (i) {
      const p = points[i - 1];
      length[i] = length[i - 1] + Math.hypot(x - p[0], y - p[1], z - p[2]);
    }
    points.push([x, y, z]);
  }
  const total = length[segments];
  if (!total) throw RangeError('path has no length');
  return function at(u, out = [0, 0, 0]) {
    const s = Math.min(1, Math.max(0, u)) * total;
    let a = 0,
      b = segments;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (length[m] < s) a = m;
      else b = m;
    }
    const f = (s - length[a]) / (length[b] - length[a] || 1);
    for (let k = 0; k < 3; k++) out[k] = points[a][k] + f * (points[b][k] - points[a][k]);
    return out;
  };
}

const wrap = (n) => n - Math.floor(n);
function salt(n) {
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// Stable identities survive scrubbing and quality changes. Each skirt sample
// is evaluated at an earlier distance on the same path, never last frame's XY.
export function particleRoute(
  path,
  { count = 96, seed = 1, drift = 0.09, tails = 0, spacing = 0.012 } = {},
) {
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    !Number.isInteger(tails) ||
    tails < 0 ||
    ![seed, drift, spacing].every(Number.isFinite) ||
    spacing < 0 ||
    drift < 0
  )
    throw RangeError('route');
  const seeds = Float32Array.from({ length: count }, (_, i) => salt(i + Math.imul(seed, 731)));
  const p = [0, 0, 0];
  return function draw(
    { beat, gain = 1, front = -1, attack = -1, reverse = false, stride = 1, still = false },
    emit,
  ) {
    if (!Number.isInteger(stride) || stride < 1 || ![beat, gain, front, attack].every(Number.isFinite))
      throw RangeError('frame');
    if (gain <= 0) return 0;
    let written = 0;
    for (let i = 0; i < count; i += stride) {
      const r = seeds[i];
      const head = wrap((i + 0.65 * r) / count + (still ? 0 : beat * drift));
      const light = still
        ? 0.42
        : 0.12 +
          0.22 * r +
          0.74 * Math.exp(-75 * (head - front) ** 2) +
          0.84 * Math.exp(-125 * (head - attack) ** 2);
      for (let k = 0; k <= (still ? 0 : tails); k++) {
        const u = head - spacing * k;
        if (u < 0) break; // do not draw a tail at the far end on wrap
        const alpha = gain * light * Math.sin(Math.PI * u) ** 0.42 * (1 - k / (tails + 1)) ** 2;
        if (alpha < 0.002) continue;
        const t = reverse ? 1 - u : u;
        path(t, p);
        emit(p[0], p[1], p[2], alpha, r, t, k, i);
        written++;
      }
    }
    return written;
  };
}
