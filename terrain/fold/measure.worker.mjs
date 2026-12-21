import { measureTrack } from './audio.mjs';

// Transfer only the audio envelope and attack times back to the renderer.
self.onmessage = ({ data }) => {
  const track = measureTrack(data, 48000);
  self.postMessage(track, [track.rows.buffer, track.phrases.buffer]);
};
