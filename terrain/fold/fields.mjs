// Prepare once when the Alpine terrain loads. All distances are in source
// samples. UV follows the map from the north-west corner, with +z south.
const clamp01 = (v) => Math.max(0, Math.min(1, v));
function smooth(a, b, x) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

// Half-sample reflection repeats the edge pixel. The repeated fold also
// handles test maps narrower than the kernel.
function reflect(i, n) {
  const j = ((i % (2 * n)) + 2 * n) % (2 * n);
  return j < n ? j : 2 * n - j - 1;
}

function gaussian(height, n, sigma, bounds) {
  const radius = Math.round(4 * sigma);
  const kernel = new Float64Array(radius + 1);
  let total = 0;
  for (let i = 0; i <= radius; ++i) {
    kernel[i] = Math.exp(-0.5 * (i / sigma) ** 2);
    total += (i ? 2 : 1) * kernel[i];
  }
  for (let i = 0; i <= radius; ++i) kernel[i] /= total;

  // One padded line keeps the inner loop contiguous and branch-free.
  const line = new Float64Array(n + 2 * radius);
  const result = new Float32Array(n * n);
  const { left, right, top, bottom } = bounds;
  function filter(start, stride, low, high) {
    for (let i = 0; i < line.length; ++i) {
      line[i] = result[start + reflect(i - radius, n) * stride];
    }
    for (let i = low; i < high; ++i) {
      const k = i + radius;
      let sum = line[k] * kernel[0];
      for (let j = 1; j <= radius; ++j) {
        sum += (line[k - j] + line[k + j]) * kernel[j];
      }
      result[start + i * stride] = sum;
    }
  }

  // Filter columns first, then rows. The first pass includes the full
  // horizontal support of the second. Both passes round to float32.
  result.set(height);
  for (let x = Math.max(0, left - radius); x < Math.min(n, right + radius); ++x) {
    filter(x, n, top, bottom);
  }
  for (let y = top; y < bottom; ++y) filter(n * y, 1, left, right);
  return result;
}

const bank = 14;
// Distance to nearest water in each row. Distances >= 14 are equivalent
// because the land-side feather has reached full strength there.
function rowDistances(water, n) {
  const dx = new Uint8Array(n * n);
  for (let y = 0; y < n; ++y) {
    const start = y * n;
    let d = bank;
    for (let k = start; k < start + n; ++k) {
      d = water[k] >= 0.03 ? 0 : Math.min(bank, d + 1);
      dx[k] = d;
    }
    for (let k = start + n - 2; k >= start; --k) {
      dx[k] = Math.min(dx[k], dx[k + 1] + 1);
    }
  }
  return dx;
}

function dryWeight(dx, x, z, n) {
  let squared = bank * bank;
  for (let y = Math.max(0, z - bank + 1); y < Math.min(n, z + bank); ++y) {
    squared = Math.min(squared, dx[y * n + x] ** 2 + (y - z) ** 2);
  }
  return smooth(2, bank, Math.sqrt(squared));
}

// Linear RGBA32F: immutable height, Fold delta, Spires delta, fine delta.
// A missing water map denotes dry land. No source array is mutated.
export function buildFields(height, water, n = 1024) {
  if (
    !Number.isInteger(n) ||
    n < 1 ||
    height?.length !== n * n ||
    (water != null && water.length !== n * n)
  ) {
    throw new RangeError('Expected square height and water fields');
  }
  const packed = new Float32Array(4 * n * n);
  for (let i = 0; i < n * n; ++i) packed[4 * i] = height[i];

  // Restrict the expensive operators to the near face of the Alpine valley.
  const cx = 0.458,
    cz = 0.548,
    rx = 0.221,
    rz = 0.159,
    outer = 1.05;
  const bounds = {
    left: Math.floor((cx - outer * rx) * n),
    right: Math.ceil((cx + outer * rx) * n),
    top: Math.floor((cz - outer * rz) * n),
    bottom: Math.ceil((cz + outer * rz) * n),
  };
  const a = gaussian(height, n, 2.15, bounds);
  const b = gaussian(height, n, 10, bounds);
  const c = gaussian(height, n, 25, bounds);
  const dx = water && rowDistances(water, n);
  for (let z = bounds.top; z < bounds.bottom; ++z) {
    for (let x = bounds.left; x < bounds.right; ++x) {
      const radius = Math.hypot(((x + 0.5) / n - cx) / rx, ((z + 0.5) / n - cz) / rz);
      if (radius >= outer) continue;
      const i = z * n + x,
        h = height[i];
      const dry = dx ? dryWeight(dx, x, z, n) : 1;
      const weight =
        (1 - smooth(0.67, outer, radius)) * dry * smooth(0.055, 0.235, h) * (1 - smooth(0.88, 0.995, h));
      const fine = h - a[i],
        mid = a[i] - b[i],
        broad = b[i] - c[i];
      const r = 1.65 * mid + 0.55 * broad;
      const l = 0.48 * mid + 0.58 * broad + 1.08 * fine;
      packed[4 * i + 1] = weight * (0.078 * Math.tanh(r / 0.09) + 0.56 * r + 1.23 * fine);
      packed[4 * i + 2] =
        weight * (2.51 * Math.max(l - 0.009, 0) + 1.08 * Math.min(l, 0) + 0.018 * Math.tanh(l / 0.014));
      packed[4 * i + 3] = weight * fine;
    }
  }
  return packed;
}
