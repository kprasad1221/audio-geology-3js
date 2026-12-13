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
