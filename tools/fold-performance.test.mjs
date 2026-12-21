import test from 'node:test';
import assert from 'node:assert/strict';
import { demoAudio } from '../terrain/fold/demo.mjs';
import { measureTrack, sampler } from '../terrain/fold/audio.mjs';
import { frame, pointBuffer } from '../terrain/fold/performance.mjs';

const { file, mono } = demoAudio();
const track = measureTrack(mono, 48000);
const sample = sampler(track);

test('Moraine plays the same samples the worker analyzes', async () => {
  const wav = new DataView(await file.arrayBuffer());
  assert.equal(wav.getUint32(24, true), 48000);
  assert.equal(wav.getUint32(40, true), mono.length * 2);
  assert.equal(track.duration, 16);
  for (let i = 0; i < mono.length; i += 379)
    assert.equal(wav.getInt16(44 + i * 2, true) / 32768, mono[i]);
  assert.ok(track.onset.some(({ time }) => Math.abs(time - 8) < 0.02));
  for (let i = 1; i < track.onset.length; i++)
    assert.ok(track.onset[i].time - track.onset[i - 1].time >= 1.4);
});
test('silence has no automatic animation or particle bursts', () => {
  const quiet = sampler(measureTrack(new Float32Array(48000), 48000));
  assert.deepEqual(quiet(0.4), { bass: 0, body: 0, detail: 0, events: [] });
  const held = frame(quiet, 0.4, { shore: true });
  assert.equal(held.length, 32);
  for (const slot of [20, 21, 22, 28, 29, 30, 31]) assert.equal(held[slot], 0);
  assert.deepEqual(held, frame(quiet, 0.9, { shore: true }));
});
test('seeking back to a note restores the same ridge and every grain', () => {
  const atRidge = frame(sample, 8.75, { shore: true });
  assert.ok(atRidge.length > 32 && atRidge[20] > 0.5);
  assert.ok(atRidge.every(Number.isFinite));
  const chime = frame(sample, 9.19, { shore: true });
  assert.ok(chime[22] > atRidge[22] && chime[31] > atRidge[31]);
  assert.deepEqual(frame(sample, 8.75, { shore: true }), atRidge);
});
test('the shoreline extends a route only after its first pass, without reshaping the ridge', () => {
  assert.deepEqual(frame(sample, 8.75, { shore: true }), frame(sample, 8.75));
  const plain = frame(sample, 9.5),
    shore = frame(sample, 9.5, { shore: true });
  assert.ok(shore.length > plain.length);
  assert.equal((shore.length - plain.length) % 8, 0);
  assert.deepEqual(shore.subarray(0, plain.length), plain);
  assert.ok(shore.every(Number.isFinite));
});
test('normal shading, fine displacement and particles are separable', () => {
  const still = { manual: true, fold: 0, blend: 0, fine: 0, detail: 0, particles: 0 };
  const base = frame(sample, 8.75, still);
  assert.equal(base.length, 32);
  for (const [key, slot] of [
    ['detail', 22],
    ['fine', 31],
  ]) {
    const edit = frame(sample, 8.75, { ...still, [key]: 1 });
    assert.equal(edit[slot], 1);
    edit[slot] = 0;
    assert.deepEqual(edit, base);
  }
  const grains = frame(sample, 8.75, { ...still, particles: 1 });
  assert.ok(grains.length > 32);
  for (const mode of [1, 2, 3]) assert.equal(frame(sample, 8.75, { mode, shore: true }).length, 32);
});

test('live buffer reuse keeps a seek exact and clears a previously full sky', () => {
  const buffer = pointBuffer();
  const sky = frame(sample, 9.19, {}, buffer);
  assert.ok(sky.length > 32);
  assert.deepEqual(sky, frame(sample, 9.19));
  const still = frame(sample, 8.75, { particles: 0 }, buffer);
  assert.equal(still.length, 32);
  assert.deepEqual(frame(sample, 9.19, {}, buffer), frame(sample, 9.19));
});

test('phrasing changes the elevation band and leaves manual settings untouched', () => {
  const quick = frame(sample, 8.75, { phrasing: 0 });
  const slow = frame(sample, 8.75, { phrasing: 1 });
  assert.ok(slow[26] > quick[26] + 0.04);
  assert.deepEqual(quick.subarray(32), slow.subarray(32));
  assert.deepEqual(
    frame(sample, 8.75, { manual: true, phrasing: 0 }),
    frame(sample, 8.75, { manual: true, phrasing: 1 }),
  );
});

test('a bright attack emits falling streaks, airborne dust and surface-bound grains', () => {
  const data = frame(sample, 3.14);
  let rain = 0,
    wind = 0,
    rock = 0;
  for (let j = 32; j < data.length; j += 8) {
    if (data[j + 3] < 0) ++rain;
    else if (data[j + 2] < 0) ++wind;
    else ++rock;
  }
  assert.ok(rain > 0 && wind > 0 && rock > 0);
});
