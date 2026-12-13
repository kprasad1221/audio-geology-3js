// All taps use the same north-up UV and remain linear until display.
// No uniforms vary with wall time. The clock only advances the two trace buffers.
export const vertex = /* glsl */ `
  varying vec2 vUv;
  void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }
`;
const head = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D heightMap, masksMap, rockMap, waterMap, shoreMap;
  uniform sampler2D firstMap, kernelMap, peakMap, lastMap, spectralMap;
  uniform float pixel, center, width, feather, spacing, edge, cutoff, gammaPower, contrast;
  uniform float radius, bias, threshold, drive, memory, decay, spread, flow, tangentMix;
  uniform float amount, rise, lightGain, legacy, hit;
  uniform int sourceIndex, orderIndex;
  float sat(float x){ return clamp(x,0.,1.); }
  float heightAt(vec2 p){ return texture2D(heightMap,p).r; }
  vec2 downhill(vec2 p){
    vec2 d=vec2(pixel*1.75,0.);
    vec2 g=vec2(heightAt(p-d)-heightAt(p+d),heightAt(p-d.yx)-heightAt(p+d.yx));
    return mix(g,vec2(-g.y,g.x),tangentMix)/max(.006,length(g));
  }
  float dry(vec2 p){
    return 1.-max(texture2D(shoreMap,p).g,smoothstep(.03,.3,texture2D(waterMap,p).r));
  }
  float shapeLevel(float x){
    float y=sat((x-cutoff)*contrast/(1.-cutoff));
    return pow(y,1./gammaPower);
  }
`;

export const first = head + /* glsl */ `
  float sampleSource(vec2 p){
    if(sourceIndex==0) return heightAt(p);
    if(sourceIndex==4) return .5+6.*texture2D(rockMap,p).z;
    return texture2D(masksMap,p)[sourceIndex-1];
  }
  void main(){
    vec2 p=vUv, d=vec2(pixel*spacing,0.);
    vec2 slopes=vec2(sampleSource(p+d)-sampleSource(p-d),
                     sampleSource(p+d.yx)-sampleSource(p-d.yx));
    float gain=sourceIndex==0 ? 15. : (sourceIndex==4 ? 2.7 : 1.25);
    float e=1.-exp(-gain*edge*length(slopes));
    float h=heightAt(p);
    float zone=1.-smoothstep(width,width+feather,abs(h-center));
    gl_FragColor=vec4(e,shapeLevel(e),zone,h);
  }
`;

// Axial weights written as a single normalized nine-tap kernel. Bias
// redistributes weight between the two axes without changing the DC gain.
export const kernel = head + /* glsl */ `
  float tap(vec2 p){
    vec2 pair=texture2D(firstMap,p).rg;
    return orderIndex==1 ? pair.r : pair.g;
  }
  void main(){
    vec2 p=vUv, x=vec2(pixel*radius,0.), y=x.yx;
    float crossX=tap(p-x)+tap(p+x), crossY=tap(p-y)+tap(p+y);
    float diag=tap(p+x+y)+tap(p-x-y)+tap(p-x+y)+tap(p+x-y);
    float k=(4.*tap(p)+2.*((1.+bias)*crossX+(1.-bias)*crossY)+diag)/16.;
    float l=orderIndex==1 ? shapeLevel(k) : k;
    gl_FragColor=vec4(k,l,0.,1.);
  }
`;

export const second = head + /* glsl */ `
  float tap(vec2 p){return texture2D(kernelMap,p).g;}
  void main(){
    vec2 p=vUv, x=vec2(pixel*spacing*.75,0.), y=x.yx;
    // Second difference measures local curvature rather than repeating the first gradient.
    float lap=4.*tap(p)-tap(p-x)-tap(p+x)-tap(p-y)-tap(p+y);
    float e=1.-exp(-abs(lap)*3.5);
    float shape=orderIndex==3 ? 1. : (orderIndex==2 ? tap(p) : e);
    float peak=smoothstep(threshold,min(1.,threshold+.32),shape);
    float zone=texture2D(firstMap,p).b;
    gl_FragColor=vec4(e,peak,peak*zone*dry(p),zone);
  }
`;

// A frame transports the previous field backwards to find each receiving
// texel's donor. Injection replaces only weaker traces. Zero is absorbing.
export const feedback = head + /* glsl */ `
  float prior(vec2 p){return texture2D(lastMap,p).r;}
  void main(){
    vec2 p=vUv-downhill(vUv)*pixel*(flow/60.);
    vec2 x=vec2(pixel,0.), y=x.yx;
    float avg=.25*(prior(p+x)+prior(p-x)+prior(p+y)+prior(p-y));
    float trace=mix(prior(p),avg,spread)*decay;
    float stamp=texture2D(peakMap,vUv).b*max(hit,drive);
    float next=max(stamp,trace*dry(vUv));
    gl_FragColor=vec4(next<.00025 ? 0. : sat(next),0.,0.,1.);
  }
`;

// RGB keeps 03.1's three light contributions. A is signed elevation. The
// material receives the operator mask separately so zero lift can still shine.
export const compose = head + /* glsl */ `
  void main(){
    float local=texture2D(peakMap,vUv).b*drive;
    float trace=texture2D(lastMap,vUv).r;
    float field=mix(local,trace,memory);
    vec4 old=texture2D(spectralMap,vUv)*legacy;
    gl_FragColor=old+vec4(vec3(field*lightGain*amount,0.,0.),field*rise*.065*amount);
  }
`;

export const surface = /* glsl */ `
  uniform bool deskOn;
  uniform sampler2D deskFirst, deskKernel, deskPeak, deskTrail;
  uniform vec4 finishMix; // gloss, emboss, pigment in texels, along-contour blend
  uniform vec3 feed;      // excitation, memory mix, master
  uniform int soloTap, deskOrder;
  float reliefField(vec2 p){
    return mix(texture2D(deskPeak,p).b*feed.x,texture2D(deskTrail,p).r,feed.y);
  }
  vec3 showField(vec2 p,int id){
    vec4 a=texture2D(deskFirst,p),b=texture2D(deskKernel,p),c=texture2D(deskPeak,p);
    float f=reliefField(p);
    if(id==1) f=a.a;
    if(id==2) f=a.r;
    if(id==3) f=deskOrder==1 ? b.g : a.g;
    if(id==4) f=b.r;
    if(id==5) f=c.r;
    if(id==6) f=c.g;
    if(id==7) f=a.b;
    if(id==8) f=texture2D(deskTrail,p).r;
    if(id==9){
      float z=texture2D(tSound,p).a;
      return mix(vec3(.009,.014,.026),z>0.?vec3(1.,.49,.19):vec3(.05,.56,.95),min(abs(z)*32.,1.));
    }
    return mix(vec3(.007,.012,.024),mix(vec3(.075,.56,.62),vec3(1.,.73,.37),smoothstep(.2,.85,f)),f);
  }
`;

// Place interventions on either side of classification. Sampling color after
// classification lets pigment move without moving the snow or water masks.
export function patchSurface(fragment, insert) {
  let s=insert(fragment,'void main() {',surface+'\n  void main() {');
  s=insert(s,'if (showSound) {',`
    if (deskOn && showSound && soloTap!=10) {
      gl_FragColor=vec4(showField(uv,soloTap)+vec3(ring),1.);
      #include <colorspace_fragment>
      return;
    }
    if (!deskOn && showSound) {`);
  s=insert(s,'vec3 fromImage = sat * detail;',`
    float wetFilm=0.;
    vec2 engraving=vec2(0.);
    if(deskOn && soundOn>0.){
      float f=clamp(reliefField(uv)*feed.z,0.,1.)*(1.-water);
      wetFilm=f*finishMix.x;
      vec2 offset=vec2(texel.x,0.);
      engraving=vec2(reliefField(uv+offset)-reliefField(uv-offset),
                     reliefField(uv+offset.yx)-reliefField(uv-offset.yx))*finishMix.y*feed.z*(1.-water);
      if(uHasSatellite && abs(finishMix.z)>.001){
        vec2 grad=-texture2D(tGrad,uv).xy;
        vec2 dir=mix(grad,vec2(-grad.y,grad.x),finishMix.w)/max(.001,length(grad));
        vec2 donor=clamp(uv-f*finishMix.z*texel*dir,0.,1.);
        float bank=uHasWater ? 1.-smoothstep(.04,.32,texture2D(tWater,donor).r) : 1.;
        sat=mix(sat,texture2D(tSatellite,donor).rgb,bank);
      }
    }
    vec3 fromImage = sat * detail;`);
  s=insert(s,'// ---- data layers ----',`
    if(deskOn && soundOn>0.){
      N=normalize(N+vec3(-engraving.x,0.,-engraving.y)*1.35);
      rough=mix(rough,.145,wetFilm);
      albedo*=1.-.28*wetFilm;
      if(showSound && soloTap==10){
        gl_FragColor=vec4(vec3(rough+ring),1.);
        #include <colorspace_fragment>
        return;
      }
    }
    // ---- data layers ----`);
  return insert(s,'color+=3.*ring;',`
    if(wetFilm>0.){
      vec3 reflected=reflect(-V,N);
      float ribbon=exp(-abs(reflected.y-.12)*11.);
      vec3 skyBand=dusk ? mix(vec3(.04,.14,.45),vec3(1.35,.52,.24),ribbon)
                        : mix(uSkyColor,uHazeColor*1.5,ribbon);
      color+=skyBand*wetFilm*(.08+.71*pow(1.-NdotV,3.))*(1.-fog);
    }
    color+=3.*ring;`);
}
