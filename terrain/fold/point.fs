in vec4 radiance;
in vec2 axis;
in float stretch;
out vec4 outColor;
void main(){
   vec2 c=gl_PointCoord*2.-1.;
   float q=dot(c,c);
   float side=dot(c,vec2(-axis.y,axis.x));
   q+=(stretch*stretch-1.)*side*side;
   float p=max(0.,exp(-4.7*q)-.0091);
   outColor=vec4(radiance.rgb*radiance.a*p,0.);
}
