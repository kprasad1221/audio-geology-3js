// Offline reference for the desk. Uses the demo PCM and the worker's exact
// analysis path. No AudioContext, browser timing, tempo map or cue events.
import { makeStudy } from '../terrain/sound.js';
import { analyzePCM, detectEvents } from '../terrain/analysis/features.js';
import { DETECT, compileTrack, sampleTrack, HISTORY, ROW } from '../terrain/response.js';
import { patches, preset, perform, readSignals } from '../terrain/desk/patch.js';

export function analyzeDemo(rate=48000) {
  const channels=[];
  makeStudy({sampleRate:rate,createBuffer(count,n){
    for(let i=0;i<count;i++) channels.push(new Float32Array(n));
    return {length:n, getChannelData: i=>channels[i]};
  }});
  const f=analyzePCM(channels,rate);
  const track=compileTrack(f,detectEvents(f,DETECT));
  const history=new Float32Array(HISTORY*ROW);
  return seconds=>{
    sampleTrack(track,seconds,history);
    const signals=readSignals(history);
    return patches.map((_,i)=>perform(preset(i),signals));
  };
}
