layout(location=0) in vec4 spot;
layout(location=1) in vec4 light;
out vec4 radiance;
uniform bool uDeposit;
uniform float uAspect;
out vec2 axis;
out float stretch;

void main(){
  axis=vec2(0.,1.);
  stretch=1.;
  float land=heightAt(spot.xy);
  float y=spot.z<0.?-spot.z:land+spot.z;
  vec3 pt=vec3(spot.x,y,spot.y);
  if(uDeposit){
    // Soft colored return on the actual ground below each strand. Omit
    // duplicate halos, buried drops and light high above the terrain.
    float spill=smoothstep(-.002,.001,y-land)*(1.-smoothstep(.003,.047,y-land));
    gl_Position=vec4(spot.xy*2.-1.,0.,1.);
    gl_PointSize=18.+120.*max(0.,y-land);
    radiance=vec4(light.rgb,spot.w>10.?0.:light.a*spill*.026);
    return;
  }
  gl_Position=uVP*vec4(pt,1.);
  float sz=abs(spot.w)*uEye.w*clamp(.365/distance(uEye.xyz,pt),.44,2.1);
  // Project a short falling streak into the current camera, including
  // overhead where a drop foreshortens to a tiny bead.
  if(spot.w<0.){
    vec3 dir=vec3(.02,-.14,.073);
    vec4 projected=uVP*vec4(dir,0.);
    vec2 velocity=projected.xy*gl_Position.w-gl_Position.xy*projected.w;
    vec2 px=velocity*vec2(uAspect,-1.);
    axis=px/max(.000001,length(px));
    stretch=1.+3.2*smoothstep(.003,.094,length(px));
  }
  gl_PointSize=max(sz*stretch,1.);
  radiance=vec4(light.rgb,light.a*min(1.,sz*sz));
}
