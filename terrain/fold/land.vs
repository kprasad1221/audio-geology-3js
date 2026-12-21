layout(location=0) in vec2 uv;
out vec3 wp;
out float border;
void main(){
   border=any(lessThanEqual(uv,vec2(0.)))||any(greaterThanEqual(uv,vec2(1.)))?1.:0.;
   wp=vec3(uv.x, heightAt(uv)+border, uv.y);
   gl_Position=uVP*vec4(wp,1.);
}
