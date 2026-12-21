in vec4 radiance;
out vec4 outColor;
void main(){
   vec2 c=gl_PointCoord*2.-1.;
   float q=dot(c,c);
   float p=max(0.,exp(-4.7*q)-.0091);
   outColor=vec4(radiance.rgb*radiance.a*p,0.);
}
