import assert from 'node:assert/strict';
import test from 'node:test';
import { buildFields } from '../terrain/fold/fields.mjs';

const n = 128,
  peak = 70 * n + 58,
  trough = peak + 8;
function pair() {
  const h = new Float32Array(n * n).fill(0.5);
  h[peak] = 0.625;
  h[trough] = 0.375;
  return h;
}

test('a flat field stays flat, even when narrower than the blur kernel', () => {
  const h = new Float32Array(64).fill(0.5);
  const field = buildFields(h, null, 8);
  assert.equal(field.length, 4 * 64);
  field.forEach((v, i) => assert.equal(Math.abs(v), i % 4 ? 0 : 0.5));
  assert.throws(() => buildFields(h, null, 7), RangeError);
  assert.throws(() => buildFields(h, new Float32Array(63), 8), RangeError);
});

test('retain the height and both signs of each displacement', () => {
  const h = pair();
  h[0] = 0.8;
  const original = h.slice();
  const field = buildFields(h, null, n);
  assert.deepEqual(h, original);
  for (let i = 0; i < h.length; ++i) assert.equal(field[4 * i], h[i]);
  assert.deepEqual([...field.slice(1, 4)], [0, 0, 0]); // outside the near face
  const sample = buildFields(pair(), null, n);
  // Independent reference from reflected Gaussian filters at 2.15, 10 and 25.
  for (const [i, expected] of [
    [peak, [0.15848365, 0.32779607, 0.12070036]],
    [trough, [-0.15848368, -0.16101871, -0.12070036]],
  ]) {
    expected.forEach((v, k) => assert.ok(Math.abs(sample[4 * i + k + 1] - v) < 1e-6));
  }
});

test('the shore feather uses Euclidean distance and never moves water', () => {
  const h = pair(),
    water = new Float32Array(n * n);
  const dry = buildFields(h, null, n);
  for (const [offset, factor] of [
    [0, 0],
    [2, 0],
    [3 * n + 4, 0.15625],
    [8, 0.5],
    [14, 1],
  ]) {
    water.fill(0);
    water[peak + offset] = 1;
    const field = buildFields(h, water, n);
    for (let c = 1; c < 4; ++c) {
      const k = 4 * peak + c;
      assert.ok(Math.abs(field[k] - factor * dry[k]) < 1e-6);
      assert.equal(Math.abs(field[k + 4 * offset]), 0);
    }
  }
});
