import test from 'node:test';
import assert from 'node:assert/strict';
import { demoAudio } from '../terrain/fold/demo.mjs';
import { measureTrack, sampler } from '../terrain/fold/audio.mjs';
import { preparePhrases, phraseAt } from '../terrain/fold/phrasing.mjs';

const rest = { lift: 0, spire: 0, relief: 0, glint: 0, height: 0.54, drift: 0, bloom: 0 };
const demo = measureTrack(demoAudio().mono, 48000);
const before = demo.rows.slice();
preparePhrases(demo);

test('the phrase timeline leaves the input intact and survives a random seek', () => {
  assert.deepEqual(demo.rows, before);
  assert.ok(demo.phrases instanceof Float32Array);
  assert.equal(demo.phrases.length, 7 * demo.frames);
  const held = phraseAt(demo, 8.75);
  for (const t of [14.083, 0, 4, 10, 16]) phraseAt(demo, t);
  assert.deepEqual(phraseAt(demo, 8.75), held);
  assert.deepEqual(phraseAt(structuredClone(demo), 8.75), held);
  for (const t of [-1, NaN, Infinity, 16.01]) assert.deepEqual(phraseAt(demo, t), rest);
  for (let i = 0; i <= 16 * 60; i++) {
    for (const [k, x] of Object.entries(phraseAt(demo, i / 60))) {
      assert.ok(Number.isFinite(x) && x <= 1 && x >= (k === 'drift' ? -1 : 0), k);
    }
  }
});

test('silence stays still and a sustained flat tone creates no repeated crests', () => {
  const quiet = preparePhrases(measureTrack(new Float32Array(48000), 48000));
  for (const t of [0, 0.1, 0.6, 0.99, 1]) assert.deepEqual(phraseAt(quiet, t), rest);
  const held = preparePhrases({
    rows: new Float32Array(3 * 501).fill(0.8),
    hop: 0.01,
    frames: 501,
    duration: 5,
  });
  assert.deepEqual(phraseAt(held, 0), phraseAt(held, 2.3));
  assert.deepEqual(phraseAt(held, 0), phraseAt(held, 5));
});

test('bass opens a fold before the upper chime catches its fine relief', () => {
  const crest = phraseAt(demo, 8.75),
    chime = phraseAt(demo, 9.19);
  assert.ok(crest.lift > 0.75 && crest.lift > phraseAt(demo, 7.75).lift + 0.3);
  assert.ok(crest.lift > phraseAt(demo, 10.25).lift + 0.3);
  assert.ok(chime.glint > crest.glint && chime.relief > crest.relief);
  assert.ok(chime.spire > crest.spire);
  assert.ok(Math.abs(crest.height - phraseAt(demo, 10.25).height) > 0.08);
});

// Compare to the previous five-tap rise, before the user's gain control.
// Report the standard deviation of the whole take and RMS change per 60 Hz frame.
function oldRise(sample, t) {
  function smooth(key, a, b) {
    return [0.24, 0.285, 0.22, 0.16, 0.095].reduce((s, w, i) => {
      const x = Math.min(1, Math.max(0, (sample(t - 0.036 * i)[key] - a) / (b - a)));
      return s + w * x * x * (3 - 2 * x);
    }, 0);
  }
  return 0.86 * smooth('bass', 0.38, 0.99) + 0.18 * smooth('body', 0.54, 0.97);
}

function stats(trace) {
  const mean = trace.reduce((a, x) => a + x, 0) / trace.length;
  const variance = trace.reduce((a, x) => a + (x - mean) ** 2, 0) / trace.length;
  const motion =
    trace.slice(1).reduce((a, x, i) => a + (x - trace[i]) ** 2, 0) / (trace.length - 1);
  return { variance, frameRMS: Math.sqrt(motion) };
}

test('the long gesture cuts fast frame changes without flattening the mountain', () => {
  const sample = sampler(demo);
  const times = Array.from({ length: 16 * 60 }, (_, i) => i / 60);
  const old = stats(times.map((t) => oldRise(sample, t)));
  const now = stats(times.map((t) => phraseAt(demo, t).lift));
  assert.ok(now.frameRMS < 0.6 * old.frameRMS);
  assert.ok(now.variance > 0.02);
});

test('moving the sound moves the gesture and the silent parts stay quiet', () => {
  function pulse(start) {
    const rows = new Float32Array(3 * 901);
    for (let i = 0; i <= 250; i++) {
      const a = Math.sin((Math.PI * i) / 250) ** 2;
      rows.set([a, 0.7 * a, 0.4 * a], 3 * (start + i));
    }
    return preparePhrases({ rows, frames: 901, hop: 0.01, duration: 9 });
  }
  const earlier = pulse(250),
    later = pulse(350);
  assert.deepEqual(phraseAt(earlier, 2.25), rest);
  assert.deepEqual(phraseAt(later, 6.5), rest);
  assert.ok(phraseAt(earlier, 4).lift > 0.5);
  for (const t of [3, 3.25, 3.5, 4, 4.5]) {
    assert.deepEqual(phraseAt(earlier, t), phraseAt(later, t + 1));
  }
});
