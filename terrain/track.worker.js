import { analyzePCM, detectEvents } from './analysis/features.js';
import { compileTrack, DETECT } from './response.js';

self.onmessage = ({ data: { channels, rate } }) => {
  try {
    const f = analyzePCM(channels, rate);
    const track = compileTrack(f, detectEvents(f, DETECT));
    self.postMessage(track, [track.data.buffer]);
  } catch (e) {
    self.postMessage({ error: String(e) });
  }
};
