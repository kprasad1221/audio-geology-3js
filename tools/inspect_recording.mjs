// Usage: see docs/terrain/spectral-geology.md. Input is interleaved stereo PCM.
import { readFileSync } from 'node:fs';
import { analyzePCM, detectEvents, logBandEdges } from '../terrain/analysis/features.js';
import { harmonyTrack } from '../terrain/analysis/harmony.js';
import { measureVoiceRanges, remapLevel } from '../terrain/analysis/range.js';
import { DETECT, FIFTH } from '../terrain/response.js';
import { BAND_EDGES } from '../terrain/params.js';

const bytes = readFileSync(process.argv[2]);
if (!bytes.length || bytes.length % 8) throw Error('Expected stereo f32le at 48 kHz');
const samples = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
const f = analyzePCM([samples.filter((_, i) => !(i%2)), samples.filter((_, i) => i%2)], 48000);
const hits = detectEvents(f, DETECT);
const fifth = harmonyTrack(f.harmony, FIFTH);
const ranges = measureVoiceRanges(f);
const from = Number(process.argv[3] || 0), to = Number(process.argv[4] || f.meta.duration);
const inside = time => time >= from && time < to;
console.log(f.meta, 'window', from, to);
for (let k = 0; k < 8; k++) {
  const stamps = Array.from(hits.time).filter((t, i) => inside(t) && hits.voice[i] === k);
  const drive = f.voiceDb.filter((_, i) => i%8 === k && inside(Math.floor(i/8)*f.hop))
    .map(db => remapLevel(db, ranges[k])).sort();
  console.log(BAND_EDGES[k], BAND_EDGES[k+1], 'Hz', ranges[k].low.toFixed(1), ranges[k].high.toFixed(1),
    'dB · p10/p90', ...[.1,.9].map(q => drive[Math.floor(q*drive.length)]?.toFixed(2)),
    '·', stamps.length, 'attacks', stamps.slice(0,15).map(t => t.toFixed(3)).join(' '));
}
const hp = fifth.state.filter((_,i)=>inside(i*fifth.hop));
console.log('Fifth state 2:',hp.filter(s=>s===2).length,'/',hp.length);
const edges = logBandEdges(48000);
console.log('Log bands', edges.map(Math.round));
for (const s of process.argv.slice(5)) {
  const frame = Math.round(Number(s) / f.hop);
  console.log(s,'dB',Array.from(f.voiceDb.slice(frame*8,frame*8+8),Math.round),
    'high detail',Array.from(f.bandDb.slice(frame*32+22,frame*32+32),Math.round));
}
