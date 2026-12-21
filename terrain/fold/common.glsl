precision highp float;
precision highp sampler2D;
uniform mat4 uVP;
uniform sampler2D uMap,uColor,uDetail;
uniform vec4 uEye,uDrive,uParams,uMore;
// Eye and pixel scale. Drive = fold / spire mix / normals / particle gain.
// Params = vertical scale, display pass, normalized elevation selector and half-width.
float selection(float h) {
  return 1.-smoothstep(uParams.w,uParams.w+.075,abs(h-uParams.z));
}
float surface(vec4 m, vec2 uv){
  float t=smoothstep(.371,.575,uv.x);
  float fold=mix(mix(uDrive.x,uMore.x,clamp(t*2.,0.,1.)),uMore.y,max(0.,2.*t-1.));
  return m.r+(fold*mix(m.g,m.b,uDrive.y)+m.a*uMore.w)*selection(m.r);
}
float heightAt(vec2 uv){ return surface(textureLod(uMap,uv,0.),uv)*uParams.x; }
