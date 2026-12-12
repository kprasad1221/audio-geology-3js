import * as THREE from 'three';
import { LiveAnalyzer } from './analysis/features.js';
import { COLUMNS, HISTORY, RATE, ROW, DETECT, sampleTrack, stepRow } from './response.js';
import { NB, FFT_SIZE } from './params.js';
import { LOW_FFT_SIZE } from '../src/audio.js';

// The old Web Audio graph keeps playing while a recording is analyzed.
// Live input and long files retain the same four destinations, using a
// rolling floor and ceiling instead of a whole-recording calibration.
export function createListener(source, label) {
  const history = new Float32Array(ROW*HISTORY);
  const texture = new THREE.DataTexture(new Uint8Array(history.length), COLUMNS, HISTORY);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  let worker, track, live;
  const level = new Float32Array(COLUMNS), hits = new Float32Array(NB);
  const lo = new Float32Array(COLUMNS), hi = new Float32Array(COLUMNS);
  const meters = new Float32Array(3);
  function start(buffer) {
    worker?.terminate();
    worker = track = null;
    history.fill(0);
    meters.fill(0);
    texture.image.data.fill(0);
    texture.needsUpdate = true;
    lo.fill(-54);
    hi.fill(-30);
    live = new LiveAnalyzer(source.sampleRate, FFT_SIZE, LOW_FFT_SIZE);
    live.setDetect(DETECT, 1/RATE);
    label('Live ranges');
    if (!buffer || buffer.duration > 300 || buffer.numberOfChannels > 2) return;
    try {
      worker = new Worker(new URL('./track.worker.js', import.meta.url), { type: 'module' });
      label('Measuring…');
      const job = worker;
      function finish(result) {
        job.terminate();
        if (job !== worker) return;
        worker = null;
        track = result?.data ? result : null;
        label(track ? 'Track ranges' : 'Live ranges');
      }
      worker.onerror = () => finish(null);
      worker.onmessage = e => finish(e.data);
      const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i).slice());
      worker.postMessage({ channels, rate: buffer.sampleRate }, channels.map(c => c.buffer));
    } catch {
      worker?.terminate();
      worker = null;
      label('Live ranges');
    }
  }
  function publish() {
    const data = texture.image.data;
    for (let i = 0; i < data.length; i++) data[i] = Math.round(history[i]*255);
    texture.needsUpdate = true;
    meters.fill(0);
    for (let k = 0; k < NB; k++) {
      const j = k < 2 ? 0 : k < 5 ? 1 : 2;
      meters[j] = Math.max(meters[j], history[k*4+2]);
    }
  }
  function readAt(elapsed) {
    if (!track) return;
    sampleTrack(track, elapsed, history);
    publish();
  }
  function tick(steps) {
    if (track) return readAt(source.ctx.currentTime - source.startAt);
    hits.fill(0);
    for (const e of live.step(source.db, source.dbLow, source.ctx.currentTime)) hits[e.voice] = e.strength;
    for (let k = 0; k < COLUMNS; k++) {
      const db = k < NB ? live.voiceDb[k] : live.bandDb[k-NB];
      lo[k] = Math.max(-60, Math.min(db, lo[k]+steps*.035));
      hi[k] = Math.max(-53, lo[k]+5.5, db, hi[k]-steps*.065);
      level[k] = Math.max(0, Math.min(1, (db-lo[k])/(hi[k]-lo[k])));
    }
    for (let i = 0; i < steps; i++) {
      history.copyWithin(ROW, 0, history.length-ROW);
      stepRow(history, 0, ROW, level, hits, 1/RATE);
      hits.fill(0);
    }
    publish();
  }
  return { texture, start, tick, meters, history, readAt, get ready() { return !!track; } };
}
