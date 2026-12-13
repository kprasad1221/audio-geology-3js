import { createListener } from './listener.js';
import { Sources } from '../src/audio.js';
import { bands, clearBands, cookBands } from '../src/bands.js';
import { FixedClock } from '../src/clock.js';
import { P, FFT_SIZE, BAND_EDGES, NB } from '../src/params.js';
import { signal, clearSignalState, cookSignal } from '../src/signal.js';

// A short, original listening test. First bass, then a plucked chord, then
// a high chime. Only the decoded sound reaches the terrain, never this score.
export function makeStudy(ctx) {
  const sr = ctx.sampleRate;
  const buffer = ctx.createBuffer(2, sr * 16, sr);
  const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
  function note(at, hz, amplitude, decay, pan) {
    const start = Math.round(at * sr);
    for (let i = 0; i < sr * decay * 8; i++) {
      const t = i / sr, k = (start + i) % buffer.length;
      const env = Math.min(1, t / .008) * Math.exp(-t/decay);
      const v = amplitude * env * Math.sin(2 * Math.PI * hz * t);
      left[k] += v * (1-pan);
      right[k] += v * (1+pan);
    }
  }
  const roots = [73.416, 55, 65.406, 48.999];
  for (let bar = 0; bar < 4; bar++) {
    const base = bar * 4, f = roots[bar];
    for (const onset of [0, 1.5, 2.5]) note(base + onset, f, .32, .34, 0);
    for (const [i, ratio] of [4, 6, 9, 12, 8].entries()) {
      const start = base + .5 + i*.625;
      note(start, f*ratio, .122, .34, i%2 ? .32 : -.22);
      note(start + .25, f*ratio*1.002, .048, .36, i%2 ? -.55 : .45);
      note(start, f*ratio*2, .035, .13, .1);
    }
    for (const onset of [1, 1.25, 2.25, 3, 3.5]) {
      note(base + onset, 3520, .032, .085, .24);
      note(base + onset, 5274, .016, .12, -.25);
    }
  }
  return buffer;
}

export function createSound(relief, status, label) {
  const source = new Sources();
  const listener = createListener(source, label);
  const clock = new FixedClock();
  const levels = new Float32Array(3);
  const target = new Float32Array(3);
  let demo, request = 0, last = 0, running = false;
  // Allocate more of the 256 columns to the lower octaves for the three brushes.
  P.resample = 1;
  P.weathering = .4;
  P.memory = 1.65;
  relief.field.applyParams();
  relief.syncRate();

  function clear() {
    clearSignalState();
    clearBands();
    relief.field.clear();
    levels.fill(0);
    clock.reset();
  }
  function stop() {
    request++;
    if (source.mode === 'mic') source.useTest();
    else source.pause();
    running = false;
  }
  async function play(input) {
    const ticket = ++request;
    let stream;
    try {
      const ctx = source.ensureContext();
      await ctx.resume();
      if (ticket !== request) return;
      if (input === 'mic') {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
        });
      }
      let buffer;
      if (input === 'demo') {
        demo ??= makeStudy(ctx);
        buffer = demo;
      } else if (input instanceof File) {
        buffer = await ctx.decodeAudioData(await input.arrayBuffer());
      }
      if (ticket !== request) {
        stream?.getTracks().forEach(track => track.stop());
        return;
      }
      if (input) {
        source.stopNode();
        clear();
        if (stream) {
          source.mode = 'mic';
          source.stream = stream;
          source.node = ctx.createMediaStreamSource(stream);
          source.node.connect(source.analyser);
        } else {
          source.mode = 'file';
          source.buffer = buffer;
          source.offset = 0;
          source.fileName = input.name || 'Moraine';
        }
        listener.start(buffer);
      }
      signal.sampleRate = ctx.sampleRate;
      relief.syncRate();
      source.play();
      clock.reset();
      last = performance.now();
      running = true;
      status('');
      return true;
    } catch (error) {
      stream?.getTracks().forEach(track => track.stop());
      if (ticket === request) status(input === 'mic' ? 'Microphone unavailable. Check permission.' : 'Could not play this track. Try a WAV or MP3.');
    }
  }
  function tick(now) {
    const steps = running ? clock.advance((now-last)/1000) : 0;
    last = now;
    for (let i = 0; i < steps; i++) {
      cookSignal(bins => source.read(bins));
      source.readLow(bands.lowBins);
      cookBands(signal.bins, source.sampleRate / FFT_SIZE, bands.lowBins, source.lowBinHz);
      relief.field.step();
      // Keep Study 02's adaptive envelopes. A peak across each band's bins
      // also catches sustained notes that would disappear in a wide-band mean.
      target.fill(0);
      for (let k = 0; k < NB; k++) {
        const voice = k < 2 ? 0 : k < 5 ? 1 : 2;
        const bins = k < 4 ? bands.lowBins : signal.bins;
        const hz = k < 4 ? source.lowBinHz : source.sampleRate / FFT_SIZE;
        let peak = 0;
        const end = Math.min(bins.length, Math.ceil(BAND_EDGES[k+1] / hz));
        for (let j = Math.ceil(BAND_EDGES[k] / hz); j < end; j++) peak = Math.max(peak, bins[j]);
        // Noise gate at -68 dB, full scale at -20 dB.
        const amplitude = Math.max(0, Math.min(1, (peak - .4) / .6));
        const energy = amplitude * (.68 * amplitude + .32 * bands.level[k]);
        target[voice] = Math.max(target[voice], energy);
      }
      for (let k = 0; k < levels.length; k++) {
        levels[k] += (target[k] - levels[k]) * (target[k] > levels[k] ? .55 : .16);
        if (levels[k] < .0001) levels[k] = 0;
      }
    }
    if (steps) listener.tick(steps);
    return steps;
  }
  // Seeking rebuilds the measured spectral row and history. Live input and
  // unmeasured files cannot be reconstructed from a playhead alone.
  function holdAt(t) {
    if (source.mode !== 'file' || !listener.ready || !Number.isFinite(t)) return false;
    stop();
    clear();
    source.offset = Math.max(0, Math.min(t, Math.max(0, source.buffer.duration - .001)));
    listener.readAt(source.offset);
    return true;
  }
  return {
    tick, play, stop, holdAt, levels, listener,
    get playing() { return running; },
    get name() { return source.mode === 'mic' ? 'Microphone' : source.fileName || 'Moraine'; },
    get position() { return source.position() || 0; },
    get duration() { return source.mode === 'file' ? source.buffer.duration : 0; }
  };
}
