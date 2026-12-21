layout(location=0) in vec4 spot;
layout(location=1) in vec4 light;
out vec4 radiance;
void main(){
  vec3 pt=vec3(spot.x,heightAt(spot.xy)+spot.z,spot.y);
  gl_Position=uVP*vec4(pt,1.);
  float sz=spot.w*uEye.w*clamp(.365/distance(uEye.xyz,pt),.56,1.7);
  gl_PointSize=max(sz,1.);
  radiance=vec4(light.rgb,light.a*min(1.,sz*sz));
}
