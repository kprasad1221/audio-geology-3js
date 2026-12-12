import { measureVoiceRanges, remapLevel } from './analysis/range.js';
import { logBandEdges } from './analysis/features.js';
import { NB, BAND_EDGES } from './params.js';

export const DETECT = { sensitivity: 5, cooldownLow: 160, cooldownHigh: 90 };
export const FIFTH = { tolerance: 25, activate: .5, release_: .3, persist: 200, bridge: 250, rise: 100, release: 400 };

export const COLUMNS = 40, ROW = COLUMNS * 4, HISTORY = 64, RATE = 60;
const edges = logBandEdges(48000);
const parent = Array.from({ length: 32 }, (_, i) =>
  BAND_EDGES.findIndex(h => h > Math.sqrt(edges[i] * edges[i+1])) - 1);

function follow(value, target, dt, up, down) {
  const v = value + (target - value) * (1 - Math.exp(-Math.LN10*dt / (target > value ? up : down)));
  return v < 1e-5 ? 0 : v;
}

// Living Particles' RGBA convention applied per voice AND per fine band.
// A hit is discrete. A strong, steady note can lift the rock without flashing it.
export function stepRow(out, at, prev, levels, hits, dt) {
  for (let k = 0; k < COLUMNS; k++) {
    const voice = k < NB ? k : parent[k-NB];
    const i = at + k*4, j = prev + k*4;
    const level = levels[k];
    const weight = 1 - voice/7;
    out[i] = follow(out[j], level, dt, .105+.26*weight, .32+.43*weight);
    out[i+1] = Math.max(hits[voice] * Math.sqrt(level), out[j+1] * Math.exp(-dt / (.074+.07*weight)));
    out[i+2] = follow(out[j+2], level, dt, .042+.05*weight, .22+.19*weight);
    out[i+3] = follow(out[j+3], level, dt, .64, 1.15);
  }
}

export function compileTrack(f, events) {
  const ranges = [...measureVoiceRanges(f), ...measureVoiceRanges(f, 32, f.bandDb)];
  const levels = new Float32Array(COLUMNS), hits = new Float32Array(NB);
  const data = new Float32Array(ROW*f.frames);
  let event = 0;
  for (let i = 0; i < f.frames; i++) {
    hits.fill(0);
    while (event < events.time.length && events.time[event] <= i*f.hop) {
      hits[events.voice[event]] = events.strength[event++];
    }
    for (let k = 0; k < COLUMNS; k++) {
      const db = k < NB ? f.voiceDb[i*NB+k] : f.bandDb[i*32+k-NB];
      levels[k] = f.globalDb[i] < -60 ? 0 : remapLevel(db, ranges[k]);
    }
    stepRow(data, i*ROW, Math.max(i-1,0)*ROW, levels, hits, f.hop);
  }
  return { data, hop: f.hop, frames: f.frames, ranges, duration: f.meta.duration };
}

// Rebuild one second of history from the real audio playhead even after a
// dropped frame. Never read a future frame before the first pass has looped.
export function sampleTrack(track, elapsed, dest) {
  const { data, hop, frames, duration } = track;
  for (let row = 0; row < HISTORY; row++) {
    const t = elapsed - row/RATE, start = row*ROW;
    if (t < 0) { dest.fill(0, start); break; }
    const frame = Math.min(frames-1, (t % duration)/hop);
    const lo = Math.floor(frame), a = lo*ROW, b = Math.min(lo+1, frames-1)*ROW;
    const f = frame-lo;
    for (let i = 0; i < ROW; i++) dest[start+i] = data[a+i] + (data[b+i]-data[a+i])*f;
  }
}
