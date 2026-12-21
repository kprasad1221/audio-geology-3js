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
