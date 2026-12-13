import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assemble} from './study04-fixture.mjs';
import {readSignals,perform,preset,restore,controls,patches} from '../terrain/desk/patch.js';
import * as op from '../terrain/desk/operators.js';

test('patches survive JSON round trips, preserve manual values and remain bounded',()=>{
  for (const i of patches.keys()) {
    const p=preset(i);
    assert.deepEqual(restore(JSON.parse(JSON.stringify(p))),p);
    const v=perform(p,readSignals(new Float32Array(160).fill(1)));
    for (const [k,[,lo,hi]] of Object.entries(controls)) assert.ok(v[k]>=lo && v[k]<=hi);
    assert.deepEqual(perform(p,readSignals([])),p);
    assert.deepEqual(p,preset(i));
  }
  assert.throws(()=>restore({...preset(0),routes:[]}));
  assert.throws(()=>restore({...preset(0),half:Infinity}));
  assert.throws(()=>restore({...preset(0),routes:[[0,'oops',1],[],[]]}));
});

test('audio routes are independent, bipolar, stack before clamping and can be bypassed',()=>{
  const p=preset(0), row=new Float32Array(160);
  row[1]=1;row[4*39+2]=.9;
  const s=readSignals(row);
  assert.equal(s[2],1);assert.equal(s[7],1);
  p.routes=[[2,'center',1],[7,'center',-.95],[1,'edge',1]];
  assert.ok(Math.abs(perform(p,s).center-.48)<.00001);
  assert.equal(perform(p,s).edge,p.edge);
  p.audio=false;
  assert.deepEqual(perform(p,s),p);
});

test('static passes cache, ping-pong never reads the write target, classic bypasses',()=>{
  const {draw,r,material,u}=assemble();
  const p=preset(4);
  assert.equal(draw(p).length,5);
  assert.equal(draw(p).length,2);
  assert.equal(draw({...p,radius:4}).length,5);
  const trace=r.desk.trace;
  const batch=draw(p,3,true);
  assert.equal(batch.filter(([s])=>s===op.feedback).length,3);
  for(const [s,t,prior] of batch) if(s===op.feedback) assert.notEqual(t.texture,prior);
  assert.notEqual(r.desk.trace,trace);
  assert.equal(r.target,r.desk.result);
  assert.ok(material.fragmentShader.includes('rough=mix(rough'));
  assert.ok(material.fragmentShader.includes('showField(uv,soloTap)'));
  assert.ok(material.vertexShader.includes('lift(uv)'));
  r.desk.reset();assert.equal(draw(p).length,5);
  assert.equal(draw(null).length,1);assert.equal(u.deskOn.value,false);
  assert.notEqual(r.target,r.desk.result);
});

test('Moraine drives every route and gives three distinct Snowline cues', async () => {
  const {analyzeDemo}=await import('./moraine.mjs');
  const sample=analyzeDemo();
  const frames=Array.from({length:960},(_,i)=>sample(i/60));
  for(const [i,[name,,,routes]] of patches.entries()) {
    for (const [,key] of routes) {
      const series=frames.map(row=>row[i][key]);
      assert.ok(Math.max(...series)-Math.min(...series)>.01,name+' '+key);
    }
  }
  const expected=[.474,.550,.462];
  [8.9,9.19,9.6].forEach((t,i)=>{
    const [ridge,snow,wet,pigment,trace]=sample(t);
    assert.ok(Math.abs(snow.center-expected[i])<.003);
    assert.equal(wet.lift,0);
    assert.equal(pigment.lift,0);
    console.log(t,'s', {center:snow.center, width:snow.width, emboss:ridge.emboss, write:trace.drive});
  });
});

test('a cue stops the file, restores the spectral row and resumes at the held time', async t=>{
  const {createSound}=await import('../terrain/sound.js');
  const {analyzePCM,detectEvents}=await import('../terrain/analysis/features.js');
  const {compileTrack,DETECT}=await import('../terrain/response.js');
  const previous=[globalThis.window,globalThis.Worker];
  t.after(()=>{[globalThis.window,globalThis.Worker]=previous;});
  let offset;
  globalThis.window={AudioContext:class {
    sampleRate=48000;
    currentTime=12;
    resume(){}
    createAnalyser(){return {connect(){}};}
    createBufferSource(){return {connect(){},stop(){},disconnect(){},start(_,at){offset=at;}};}
    createBuffer(count,n,rate){
      const channels=Array.from({length:count},()=>new Float32Array(n));
      return {sampleRate:rate, length:n, duration:n/rate, numberOfChannels:count, getChannelData:i=>channels[i]};
    }
  }};
  globalThis.Worker=class {
    terminate(){}
    postMessage({channels,rate}){
      const f=analyzePCM(channels,rate);
      this.onmessage({data:compileTrack(f,detectEvents(f,DETECT))});
    }
  };
  const {r}=assemble();
  const sound=createSound(r,()=>{},()=>{});
  assert.equal(sound.holdAt(9.19),false);
  assert.ok(await sound.play('demo'));
  assert.equal(sound.holdAt(9.19),true);
  assert.equal(sound.playing,false);
  assert.equal(sound.position,9.19);
  const snow=perform(preset(1),readSignals(sound.listener.history));
  assert.ok(Math.abs(snow.center-.55)<.003);
  assert.ok(await sound.play());
  assert.equal(offset,9.19);
  sound.stop();
});
