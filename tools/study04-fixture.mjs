import {createRelief} from '../terrain/relief.js';
import {vertexShader,fragmentShader} from '../terrain/terrabanana/src/viewer/shaders.js';

// Exercise Three r171's real textures, uniforms and assembled materials with a
// command recorder. Shader compilation and pixel tests are a separate check.
export function assemble(){
  let target=null;
  const draws=[];
  const renderer={
    getContext:()=>({FRAMEBUFFER:1,FRAMEBUFFER_COMPLETE:2,checkFramebufferStatus:()=>2}),
    getClearColor:c=>c, getClearAlpha:()=>0,setClearColor(){},clear(){},
    setRenderTarget:t=>{target=t;},getRenderTarget:()=>target,
    render:m=>{if(m.material)draws.push([m.material.fragmentShader,target,m.material.uniforms.lastMap?.value]);},
    readRenderTargetPixels:(_t,_x,_y,_w,_h,data)=>{data[0]=207;}
  };
  const u={};
  for (const name of ['tHeight','tMasks','tWater','tGrad','soundOn']) u[name]={value:1};
  const material={uniforms:u,vertexShader,fragmentShader};
  const r=createRelief({renderer,uniforms:u,material,sky:{}},null);
  function draw(p,steps=0,hit=false) {
    draws.length=0;
    r.draw([0,0,0],1,null,2,true,p?{p,tap:0,steps,hit}:null);
    return draws.slice();
  }
  return {draw,r,material,u};
}
