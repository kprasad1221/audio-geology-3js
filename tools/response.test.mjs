import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzePCM, detectEvents } from '../terrain/analysis/features.js';
import { remapLevel, measureVoiceRanges } from '../terrain/analysis/range.js';
import { compileTrack, sampleTrack, stepRow, DETECT, HISTORY, ROW, COLUMNS } from '../terrain/response.js';
import { decompose } from '../terrain/geology.js';

test('active range expands small changes, excludes silence and protects steady tones', () => {
  const db = Float32Array.of(-100, -43, -42, -41, -40, -39, -38);
  const [range] = measureVoiceRanges({ frames: db.length, globalDb: db }, 1, db);
  assert.equal(range.high-range.low, 5.5);
  assert.equal(remapLevel(-100, range),0);
  assert.equal(remapLevel(-21, range),1);
  assert.equal(remapLevel(NaN, range),0);
  assert.equal(remapLevel((range.high+range.low)/2, range),.5);
});

test('attack, light, lift and colour have separate response times and return to rest', () => {
  const row = new Float32Array(ROW);
  const levels = new Float32Array(COLUMNS), hits = new Float32Array(8);
  hits[6] = levels[6] = 1;
  stepRow(row,0,0,levels,hits,1/60);
  const [lift, flash, rim, colour] = row.slice(24,28);
  assert.ok(flash > rim && rim > lift && lift > colour && colour > 0);
  hits.fill(0);
  levels.fill(0);
  for (let i=0;i<360;i++) stepRow(row,0,0,levels,hits,1/60);
  assert.ok(row.every(v=>Math.abs(v)<1e-5));
});

test('opposed stereo channels survive, silence stays dark, loops use past rows only', () => {
  const sr=48000, n=sr, h=new Float32Array(HISTORY*ROW);
  const pcm=Float32Array.from({length:n},(_,i)=>.2*Math.sin(2*Math.PI*6000*i/sr));
  function compile(samples) {
    const f=analyzePCM(samples,sr);
    return compileTrack(f,detectEvents(f,DETECT));
  }
  const track=compile([pcm,pcm.map(v=>-v)]);
  sampleTrack(track,.45,h);
  assert.ok(h[6*4]>.95);
  assert.ok(h.every(v=>Number.isFinite(v) && v>=0 && v<=1));
  assert.ok(h.slice(30*ROW).every(v=>v===0));
  sampleTrack(track,1.1,h);
  assert.ok(h[30*ROW+6*4]>.95);
  const quiet=compile([new Float32Array(n)]);
  sampleTrack(quiet,1.1,h);
  assert.ok(h.every(v=>v===0));
});

test('the same ridge and cut yield opposite signed detail, a flat map has none', () => {
  const n=128, height=new Float32Array(n*n).fill(.5);
  const rock=()=>decompose({height,n,masks:new Uint8Array(n*n*4)},n);
  assert.ok(rock().every(x=>Math.abs(x)<1e-6));
  for (let y=0;y<n;y++) { height[n*y+44]=.65; height[n*y+84]=.35; }
  const layers=rock();
  assert.ok(layers[4*(n*64+44)+2]>.02 && layers[4*(n*64+84)+2]<-.02);
});
