import * as THREE from 'three';
import { GRID } from '../geology.js';
import * as op from './operators.js';

const uniform = value => ({value});
const surfaceUniforms = () => ({
  deskOn:uniform(false), soloTap:uniform(0), deskOrder:uniform(0),
  finishMix:uniform(new THREE.Vector4()), feed:uniform(new THREE.Vector3())
});

// Mounted once alongside 03.1. Its original render target remains read-only here.
export function createEngine(viewer, shore, rock) {
  const { renderer, uniforms:v } = viewer;
  const target = () => new THREE.WebGLRenderTarget(GRID, GRID, {
    type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    depthBuffer: false, generateMipmaps: false
  });
  const a=target(), b=target(), c=target(), result=target();
  let prior=target(), next=target(), clear=true, lastKey='';
  const u={
    heightMap:v.tHeight, masksMap:v.tMasks, rockMap:uniform(rock), waterMap:v.tWater,
    shoreMap:uniform(shore), spectralMap:uniform(null), pixel:uniform(1/GRID),
    firstMap:uniform(a.texture), kernelMap:uniform(b.texture), peakMap:uniform(c.texture),
    lastMap:uniform(prior.texture)
  };
  Object.assign(v,surfaceUniforms(),{
    deskFirst:u.firstMap, deskKernel:u.kernelMap, deskPeak:u.peakMap, deskTrail:u.lastMap
  });
  const camera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const plane=new THREE.PlaneGeometry(2,2);
  const make = (shader, uniforms=u) => new THREE.Mesh(plane,new THREE.ShaderMaterial({
    uniforms, vertexShader:op.vertex, fragmentShader:shader, depthTest:false,
    depthWrite:false, toneMapped:false, blending:THREE.NoBlending
  }));
  const passes=[op.first,op.kernel,op.second,op.feedback,op.compose].map(s=>make(s));
  function run(i,out) {
    renderer.setRenderTarget(out);
    renderer.render(passes[i],camera);
  }
  function set(values){
    for (const [key,value] of Object.entries(values)){
      if(!u[key]) u[key]=uniform(value);
      else u[key].value=value;
    }
  }
  function reset() {clear=true; lastKey='';}
  function draw(spectral,amount,{p,tap,steps,hit}) {
    const save=renderer.getRenderTarget();
    if(clear){
      // Do not inherit the scene's changing clear color into float storage.
      const color=renderer.getClearColor(new THREE.Color()), alpha=renderer.getClearAlpha();
      renderer.setClearColor(0,0);
      for(const out of [prior,next]) {renderer.setRenderTarget(out); renderer.clear();}
      renderer.setClearColor(color,alpha);
      clear=false;
    }
    const spatial={
      center:p.center, width:p.width, feather:p.feather, spacing:p.step, edge:p.edge,
      cutoff:p.cutoff, gammaPower:p.gamma, contrast:p.contrast, radius:p.radius,
      bias:p.bias, threshold:p.threshold, orderIndex:p.order, sourceIndex:p.source
    };
    set({...spatial, drive:p.drive, decay:2**(-1/(60*p.half)), memory:p.memory,
      spread:p.spread, flow:p.flow, tangentMix:p.tangent, amount, hit:0,
      rise:p.lift, lightGain:p.glow, legacy:p.old, spectralMap:spectral.texture});
    const key=Object.values(spatial).join('|');
    if(lastKey!==key) {
      run(0,a); run(1,b); run(2,c);
      lastKey=key;
    }
    // Step and Strike are explicit user events, even with transport stopped.
    for(let i=0;i<steps;i++) {
      u.hit.value=hit && !i ? 1 : 0;
      run(3,next);
      [prior,next]=[next,prior];
      u.lastMap.value=prior.texture;
    }
    run(4,result);
    v.deskOrder.value=p.order;
    v.finishMix.value.set(p.gloss,p.emboss,p.shift,p.tangent);
    v.feed.value.set(p.drive,p.memory,amount);
    v.soloTap.value=tap;
    renderer.setRenderTarget(save);
    return result;
  }
  // Half-float readback only on explicit sample. Same UV as the viewer.
  function probe(x,y) {
    const buf=new Uint16Array(4);
    const sample=t=>{
      renderer.readRenderTargetPixels(t,Math.min(GRID-1,Math.floor(x*GRID)),
        Math.min(GRID-1,Math.floor(y*GRID)),1,1,buf);
      return Array.from(buf,THREE.DataUtils.fromHalfFloat);
    };
    const i=sample(a), j=sample(b), k=sample(c), m=sample(prior), o=sample(result);
    const [drive,memory]=v.feed.value.toArray();
    return [k[2]*drive*(1-memory)+m[0]*memory,i[3],i[0],v.deskOrder.value===1?j[1]:i[1],
      j[0],k[0],k[1],i[2],m[0],o[3]];
  }
  return {draw,reset,probe,get trace(){return prior;},result};
}
