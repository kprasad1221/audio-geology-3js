import { makeStudy } from '../moraine.js';

// Render Study 04's Moraine to the same mono PCM for playback and analysis.
export function demoAudio() {
  const rate = 48000;
  const buffer = makeStudy({
    sampleRate: rate,
    createBuffer(count, length) {
      const channels = Array.from({ length: count }, () => new Float32Array(length));
      return { length, getChannelData: (i) => channels[i] };
    },
  });
  const left = buffer.getChannelData(0),
    right = buffer.getChannelData(1);
  const bytes = new ArrayBuffer(44 + 2 * buffer.length),
    view = new DataView(bytes);
  function tag(index, text) {
    for (const c of text) view.setUint8(index++, c.charCodeAt(0));
  }
  tag(0, 'RIFF');
  view.setUint32(4, bytes.byteLength - 8, true);
  tag(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, 'data');
  view.setUint32(40, bytes.byteLength - 44, true);
  const mono = new Float32Array(buffer.length);
  for (let i = 0; i < buffer.length; i++) {
    const v = Math.max(-32768, Math.min(32767, Math.round((left[i] + right[i]) * 16384)));
    view.setInt16(44 + 2 * i, v, true);
    mono[i] = v / 32768;
  }
  return { file: new Blob([bytes], { type: 'audio/wav' }), mono };
}
