// From Jellyfish Palace (see LICENSE and docs/terrain/spectral-geology.md).
// Generalized to also calibrate the individual log bands.
// Measure once per decoded track. A shared pair of dB endpoints would put bass
// near black and leave the mids permanently bright on this particular recording.
export function measureVoiceRanges(features, width = 8, data = features.voiceDb) {
  const bands = Array.from({ length: width }, () => []);
  for (let frame = 0; frame < features.frames; frame++) {
    if (features.globalDb[frame] < -60) continue;
    for (let band = 0; band < bands.length; band++) {
      const db = data[frame * width + band];
      if (Number.isFinite(db)) bands[band].push(db);
    }
  }
  return bands.map(values => {
    if (!values.length) return { low: -60, high: -48 };
    values.sort((a, b) => a - b);
    const last = values.length - 1;
    const quiet = values[Math.round(last * .23)];
    const bright = values[Math.round(last * .74)];
    // A minimum span preserves steady tones and keeps noise near the floor dark.
    const low = Math.max(-60, Math.min(quiet, bright - 5.5));
    return { low, high: Math.max(-53, bright, low + 5.5) };
  });
}

export function remapLevel(db, range) {
  if (!Number.isFinite(db)) return 0;
  return Math.max(0, Math.min(1, (db - range.low) / (range.high - range.low)));
}
