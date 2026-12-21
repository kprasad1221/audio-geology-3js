uniform sampler2D uSpill;
in vec3 wp;
in float border;
out vec4 outColor;
float sat(float f){return clamp(f,0.,1.);}
float bumpAt(vec2 p) {
  vec4 t=textureLod(uMap,p,0.);
  return uParams.x*(surface(t,p)+t.a*selection(t.x)*uDrive.z*2.1);
}
float hash(vec2 p){
  vec3 p3=fract(p.xyx*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);
}
vec3 sun=normalize(vec3(.82,.43,-.38));
float cloudBand(vec2 st){
  vec2 i=floor(st),f=fract(st);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
vec3 sky(vec3 d) {
  float rim=exp(-max(d.y+.121,0.)*7.4);
  vec3 blue=mix(vec3(.042,.059,.176),vec3(.62,.395,.52),rim);
  vec2 uv=d.xy*vec2(5.,29.)+vec2(4.3,17.);
  uv.y+=.44*sin(uv.x*.8)+.63*cloudBand(uv*.8);
  float n=0.,a=.47;
  mat2 rot=mat2(.821,.571,-.571,.821);
  for(int i=0;i<6;i++){n+=a*cloudBand(uv);a*=.56;uv=rot*uv*2.06;}
  float cloud=smoothstep(.28,.75,n);
  float hot=exp(-abs(d.x-.05)*3.9);
  float sunspot=distance(d,normalize(vec3(.05,-.04,-1.)));
  blue+=vec3(.005,.036,.096)*uMore.z*(1.-.6*rim);
  hot*=smoothstep(-.45,.46,-d.z);
  blue+=vec3(.123,.091,.145)*(cloud-.3)*(.32+rim);
  return blue+vec3(.51,.312,.19)*pow(rim,.65)*hot+vec3(.37,.33,.26)*exp(-sunspot*18.);
}
void main(){
   vec2 uv=wp.xz;
   vec3 V=normalize(uEye.xyz-wp);
   float speck=(hash(gl_FragCoord.xy)-.5)*.012;
   vec3 air=mix(vec3(.208,.207,.378),vec3(.892,.536,.541),exp(-max(0.,.11-V.y)*5.));
   if(border>1.5){
     vec3 c=sky(-V);
     c=mix(c,vec3(.19,.16,.28),smoothstep(.11,.55,V.y));
     outColor=vec4(c+speck,1.);return;
   }
   if(border>0.) {
     vec3 base=mix(vec3(.13,.104,.178),vec3(.273,.21,.26),smoothstep(-.06,.143,wp.y));
     outColor=vec4(base+speck,1.);return;
   }
   float d=distance(wp,uEye.xyz);
   vec4 map=textureLod(uMap,uv,0.);
   vec4 base=texture(uColor,uv);
   vec4 norm=texture(uDetail,uv);
   float water=smoothstep(.14,.65,base.a);
   vec2 shift=vec2(1./1024.,0.);
   vec2 grad=vec2(bumpAt(uv+shift)-bumpAt(uv-shift),bumpAt(uv+shift.yx)-bumpAt(uv-shift.yx))*512.;
   vec2 rock=(norm.rg*2.-1.)/max(.42,norm.b*2.-1.);
   vec3 N=normalize(vec3(-grad.x,1.,-grad.y));
   N=normalize(mix(N,normalize(vec3(-rock.x,1.,-rock.y)),.21));
   // Tri-planar fine bedding keeps the steepest faces legible up close.
   vec2 P=wp.xz*vec2(5.3,4.63)+vec2(2.1,1.4)*wp.y;
   vec2 U=vec2(wp.x-.71*wp.z-1.2*wp.y,wp.y+.18*wp.z)*vec2(3.3,11.);
   vec2 U2=vec2(wp.x+wp.z,wp.y-.06*wp.x)*vec2(6.,14.);
   vec2 g1=texture(uDetail,abs(fract(P*.50)*2.-1.)).rg-.5;
   vec2 g2=texture(uDetail,abs(fract(U*.5)*2.-1.)).rg-.5;
   vec2 g3=texture(uDetail,abs(fract(U2*.50)*2.-1.)).rg-.5;
   float strength=1.-smoothstep(.36,.73,d);
   float local=selection(map.x)*smoothstep(.0003,.015,abs(map.y)+abs(map.z));
   N=normalize(N+strength*(.36+.48*uDrive.z*local)*vec3(g2.x+g1.x,g3.x-g2.y,g1.y+g3.y));
   vec2 wuv=vec2(uv.x-.30*uv.y,uv.y+.314*uv.x);
   vec2 wave=vec2(0.);
   if(water>0.){
     vec2 v=wuv*vec2(612.,2430.);
     float r=cloudBand(v+vec2(0.,cloudBand(v*.37)*2.5));
     float ripple=cloudBand(v*vec2(.55,.37)+vec2(0.,1.43*r));
     wave=vec2(r-.5,ripple-.5)+.39*(vec2(hash(floor(v*2.04)),hash(floor(v*2.87)))-.5);
   }
   N=normalize(mix(N,vec3(.09*wave.x,1.,.22*wave.y),water));
   float facing=sat(dot(N,V)),ndl=sat(dot(N,sun));
   float visible=1.;
   float dist=.0017;
   for(int i=0;i<15;i++){
      vec2 q=uv+dist*sun.xz;
      float dh=heightAt(q)-wp.y-.001;
      visible=min(visible,smoothstep(-.2,.14,sun.y-dh/dist));
      dist*=1.407;
   }
   float lum=dot(base.rgb,vec3(.24,.6,.16));
   float frost=smoothstep(.4,.88,lum+.29*map.x-.115);
   float grain=texture(uColor,fract(uv*4.6)).g;
   vec3 pigment=mix(vec3(.19,.17,.25),vec3(.84,.649,.529),lum);
   pigment=mix(pigment,vec3(.985,.923,.86),frost);
   pigment*=.61+.60*grain+.24*g2.y;
   float occl=mix(.63,1.,norm.a)*(.73+.27*N.y);
   vec3 bounce=vec3(.054,.068,.131)+vec3(.165,.174,.25)*N.y;
   vec3 amb=occl*(bounce+vec3(.10,.048,.036)*sat(-N.x));
   vec3 col=pigment*(amb+vec3(1.26,.975,.815)*(ndl*visible));
   col+=vec3(.015,.013,.027);
   float fres=pow(1.-facing,3.);
   col+=fres*(.07+.17*visible)*vec3(.49,.56,.95);
   float polish=pow(sat(dot(reflect(-V,N),sun)),28.);
   col+=vec3(1.,.71,.57)*visible*polish*.26;
   vec3 R=reflect(-V,N);
   vec3 lake=mix(vec3(.05,.08,.143),vec3(.44,.397,.61)*exp(-max(.0,R.y)*3.3),.22+.64*fres);
   lake+=vec3(.65,.35,.18)*visible*smoothstep(.46,.95,1.-abs(R.x-.13))*pow(1.-abs(R.y),3.);
   lake+=vec3(.376,.218,.145)*max(0.,wave.y*.57)*visible;
   float river=1.-smoothstep(.614,.672,uv.y);
   lake+=vec3(.85,.57,.35)*river*(.73+wave.x);
   lake+=vec3(.437,.299,.251)*exp(-abs(R.x-.13)*6.)*(.56+wave.x)*(.69+wave.y);
   lake+=vec3(.094,.117,.16)*(.4+wave.y);
   col=mix(col,lake,water);
   // The same points that cross a gully also tint the surrounding stone.
   // Refract this light subtly in the rippled lake. Diagnostic passes
   // retain their unlit colors.
   vec2 spillUV=uv+water*wave*.009;
   vec3 light=texture(uSpill,spillUV).rgb;
   col+=light*(.33+.67*occl)*(.45+.55*(1.-ndl))*(.71-.28*water);
   col+=vec3(.009,.028,.065)*uMore.z*(1.-ndl)*(.4+occl);

   float mist=smoothstep(.32,1.02,d)*.78;
   mist+=.195*smoothstep(.51,.99,d)*(1.-smoothstep(.0,.14,wp.y));
   // Keep relief readable when orbiting high above the map.
   mist*=1.-.93*smoothstep(.26,.73,V.y);
   mist*=1.-.71*smoothstep(.79,1.52,uEye.y);
   col=mix(col,air,clamp(mist,0.,1.));
   col=col/(1.+.395*col)*1.13;
   if(uParams.y>0.5 && uParams.y<1.5) {
     float f=(surface(map,uv)-map.x)*6.;
     col=mix(vec3(.038,.046,.09),f>0.?vec3(1.,.67,.29):vec3(.24,.69,1.),sat(abs(f)))+.07*ndl;
   }else if(uParams.y>1.5 && uParams.y<2.5) {
     col=vec3(.5)+vec3(N.x,N.z,N.y)*.5;
   }else if(uParams.y>2.5){
     col=vec3(.70,.695,.68)*(.17+ndl*visible*.94)*occl+vec3(.04,.04,.07)+fres*.10;
   }
   outColor=vec4(col+speck,1.);
}
