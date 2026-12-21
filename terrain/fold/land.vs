layout(location=0) in vec2 uv;
out vec3 wp;
out float border;
uniform bool uSky;
void main(){
  if(uSky){
    // A full-screen triangle leaves the horizon open from any camera angle.
    vec2 q=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
    vec4 ray=inverse(uVP)*vec4(q,0.,1.);
    wp=ray.xyz/ray.w;
    gl_Position=vec4(q,1.,1.);
    border=2.;
    return;
  }
  border=any(lessThanEqual(uv,vec2(0.)))||any(greaterThanEqual(uv,vec2(1.)))?1.:0.;
  wp=vec3(uv.x,heightAt(uv)-border*.17,uv.y);
  gl_Position=uVP*vec4(wp,1.);
}
