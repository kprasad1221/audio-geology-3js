// Mono subset of Audio Geology 04 (cba78e8) and its Living Particles/Jellyfish Palace analysis.
// Reuses the eight measured voices, both novelty paths, per-track ranges and response envelopes.
// Omits pitch, stereo and log columns. New here: sparse, transport-locked selection of attacks.
/*
MIT License

Copyright (c) 2026 kprasad1221

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

*/
import { preparePhrases, phraseAt } from './phrasing.mjs';
import { fft, hann } from '../analysis/fft.js';
import { BIAS, bandWeights, OnsetDetector } from '../analysis/features.js';
import { measureVoiceRanges, remapLevel } from '../analysis/range.js';
import { BAND_EDGES, NB } from '../params.js';

const integrate = (P, band) => {
  let s = 0;
  for (let i = 0; i < band.bins.length; i++) s += P[band.bins[i]] * band.w[i];
  return s;
};

function follow(value, target, dt, up, down) {
  const v = value + (target - value) * (1 - Math.exp((-Math.LN10 * dt) / (target > value ? up : down)));
  return v < 1e-5 ? 0 : v;
}

// Centered Hann FFTs. 4096 for power and low attack timing, 1024 for upper attacks.
// A rise in log amplitude across many neighboring bins is a candidate attack.
function measure(samples, sr, N, H, slow, features, candidates) {
  const bands = bandWeights(BAND_EDGES, N, sr),
    w = hann(N);
  const re = new Float64Array(N),
    im = new Float64Array(N);
  const power = new Float64Array(N / 2),
    last = power.slice(),
    rises = power.slice();
  const hop = H / sr,
    bias = ((slow ? BIAS.band : BIAS.fast) * 48000) / sr;
  const detectors = bands.map(() => new OnsetDetector(hop, slow ? 0.16 : 0.09));
  const scale = 2 / (N * ((3 * N) / 8));
  for (let i = 0; i <= Math.ceil(samples.length / H); i++) {
    const base = i * H - N / 2;
    for (let n = 0; n < N; n++) re[n] = (samples[base + n] || 0) * w[n];
    im.fill(0);
    fft(re, im);
    for (let k = 1; k < N / 2; k++) {
      const p = (power[k] = scale * (re[k] * re[k] + im[k] * im[k]));
      const a = Math.sqrt(2 * p),
        log = a < 1e-4 ? 0 : Math.log1p(1000 * a);
      rises[k] = Math.max(0, log - last[k]);
      last[k] = log;
    }
    let total = 0;
    for (let v = 0; v < NB; v++) {
      const band = bands[v];
      if (slow) {
        const p = integrate(power, band);
        features.voiceDb[i * NB + v] = 10 * Math.log10(Math.max(1e-15, p) * 2);
        total += p;
      }
      if (v < 4 !== slow || band.support <= 0) continue;
      const e = detectors[v].push(integrate(rises, band) / band.support, i * hop);
      if (e) candidates.push({ time: e.time + bias, voice: v, hit: e.strength });
    }
    if (slow) features.globalDb[i] = 10 * Math.log10(Math.max(1e-15, total) * 2);
  }
}

// Remove duplicate detections of one strike. Within the 1.4 s travel interval
// favor the clearest, strongest transients. Only the detected instant is used.
function select(candidates, levels, hop, duration) {
  const ranked = [];
  for (const { time, voice, hit } of candidates) {
    if (time < 0.055 || time >= duration - 0.055) continue; // ignore zero-padding at cuts
    const frame = Math.round(time / hop);
    const strength = hit * Math.sqrt(levels[frame * NB + voice] || 0);
    if (strength < 0.52) continue;
    const rank = strength * (voice >= 4 ? 1 : 0.82);
    ranked.push({ time, strength, rank });
  }
  const selected = [];
  for (const event of ranked.sort((a, b) => b.rank - a.rank)) {
    if (!selected.some((old) => Math.abs(event.time - old.time) < 1.4)) selected.push(event);
  }
  return selected.sort((a, b) => a.time - b.time);
}

// Decode to mono first. The returned sampler is stateless; call with audio time in seconds.
export function measureTrack(samples, sampleRate) {
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) throw RangeError('Invalid audio rate');
  const frames = Math.ceil(samples.length / 512) + 1,
    hop = 512 / sampleRate;
  const duration = samples.length / sampleRate,
    candidates = [];
  const features = {
    frames,
    globalDb: new Float32Array(frames),
    voiceDb: new Float32Array(frames * NB),
  };
  measure(samples, sampleRate, 4096, 512, true, features, candidates);
  measure(samples, sampleRate, 1024, 256, false, features, candidates);
  const ranges = measureVoiceRanges(features);
  const levels = new Float32Array(frames * NB),
    env = new Float32Array(NB);
  const rows = new Float32Array(frames * 3);
  for (let i = 0; i < frames; i++) {
    for (let v = 0; v < NB; v++) {
      const k = i * NB + v,
        weight = 1 - v / 7,
        group = v < 2 ? 0 : v < 5 ? 1 : 2;
      const level = (levels[k] =
        features.globalDb[i] < -60 ? 0 : remapLevel(features.voiceDb[k], ranges[v]));
      // Study 04's bass weight, mids weight, and highs light.
      env[v] =
        group === 2
          ? follow(env[v], level, hop, 0.042 + 0.05 * weight, 0.22 + 0.19 * weight)
          : follow(env[v], level, hop, 0.105 + 0.26 * weight, 0.32 + 0.43 * weight);
      const j = 3 * i + group;
      rows[j] = Math.max(rows[j], env[v]);
    }
  }
  const onset = select(candidates, levels, hop, duration);
  return preparePhrases({ rows, frames, onset, duration, hop });
}

export function sampler(track) {
  const { rows, frames, onset, duration, hop } = track;
  function sample(t) {
    if (!Number.isFinite(t) || t < 0 || t > duration) return { bass: 0, body: 0, detail: 0, events: [] };
    const f = t / hop,
      i = Math.floor(f),
      a = i * 3,
      b = Math.min(frames - 1, i + 1) * 3;
    const value = (k) => rows[a + k] + (rows[b + k] - rows[a + k]) * (f - i);
    const events = [];
    let lo = 0,
      hi = onset.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (onset[mid].time < t - 2.2) lo = mid + 1;
      else hi = mid;
    }
    for (let j = lo; j < onset.length; j++) {
      const { time, strength } = onset[j];
      const age = t - time;
      if (age < 0) break;
      if (age <= 2.2) events.push({ age, strength });
    }
    return { bass: value(0), body: value(1), detail: value(2), events };
  }
  sample.phrase = (t) => phraseAt(track, t);
  return sample;
}
