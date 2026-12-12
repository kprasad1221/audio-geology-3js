import * as THREE from 'three';

// The sky is fixed in world space. The cloud folds, distant haze and
// reflections share a light direction. There is no animation clock here.
const air = /* glsl */ `
  const vec3 evening = vec3(.055, -.068, -.996);
  float seed(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx)*.1031);
    p3 += dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
  }
  float noise2(vec2 p) {
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(seed(i),seed(i+vec2(1,0)),f.x),
               mix(seed(i+vec2(0,1)),seed(i+vec2(1)),f.x),f.y);
  }
  float folds(vec2 p) {
    float n=0., amp=.52;
    for(int i=0;i<6;i++) {
      n+=amp*noise2(p);
      p=mat2(1.81,-.93,.93,1.81)*p+vec2(8.1,12.5);
      amp*=.50;
    }
    return n;
  }
`;

export function eveningSky() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        vec4 clip = projectionMatrix * viewMatrix * vec4(cameraPosition + position*50000.,1.);
        gl_Position = clip.xyww;
      }
    `,
    fragmentShader: air + /* glsl */ `
      varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        float a=length(d-evening);
        float glow=exp(-4.6*a);
        float alt=smoothstep(-.15,.105,d.y);
        vec3 c=mix(vec3(1.38,.64,.68),vec3(.033,.135,.50),alt);
        c+=vec3(4.8,1.46,.40)*glow;
        vec2 p=d.xz/(.31+max(-.195,d.y));
        p=mat2(.9,.32,-.32,.9)*p;
        p*=vec2(1.8,.81);
        float bend=folds(p*.63+1.76);
        p.y+=.84*bend+.15*sin(2.1*p.x-2.5);
        float n=folds(p*vec2(1.3,2.8)+6.2);
        float lit=folds(p*vec2(1.3,2.8)+vec2(6.22,6.10));
        float bank=smoothstep(.32,.71,n+.32*(bend-.5))*smoothstep(-.19,-.085,d.y);
        vec3 cloud=mix(vec3(.15,.19,.52),vec3(2.9,.85,.55),.39*glow+.20*(1.-alt));
        cloud+=vec3(7.4,2.32,.72)*max(0.,n-lit)*(.75+3.6*glow);
        c=mix(c,cloud,bank*.96);
        c+=vec3(1.,.54,.21)*(.013/(.0012+a*a)+12.*(1.-smoothstep(.012,.014,a)));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
}

export const atmosphere = air + /* glsl */ `
  uniform bool dusk;
  uniform sampler2D tResponse;
  uniform int model;
  uniform vec2 texel;
  // A little receiving light on the adjacent stone from the actual score.
  vec3 spillAt(vec2 p){
    vec2 r=texel*2.8;
    return .25*(texture2D(tSound,p+r).rgb + texture2D(tSound,p-r).rgb
          + texture2D(tSound,p+vec2(-r.x,r.y)).rgb + texture2D(tSound,p+vec2(r.x,-r.y)).rgb);
  }
  vec3 pigment(vec3 x) {
    return x.r*vec3(1.,.287,.055) + x.g*vec3(.025,.53,.95) + x.b*vec3(1.,.38,.11);
  }
`;

// The playable light reaches the faceted surface, adjacent stone and lake
// before aerial perspective and the viewer's ACES transform.
export const lighting = /* glsl */ `
  if (dusk) {
    float altitude = smoothstep(.20,.82,h);
    float slopeLight = clamp(dot(N,normalize(vec3(.14,.23,-.96))),0.,1.);
    float edgeLight = pow(1.-NdotV,3.);
    float sun = exp(-5.*length(-V-evening));
    vec3 blue = vec3(.125,.33,.83);
    vec3 rose = vec3(1.,.405,.245);
    float luma=dot(albedo,vec3(.2126,.7152,.0722));
    vec3 mineral=mix(albedo,vec3(luma),.64);
    vec3 shade=blue*(.40+.68*N.y)*ao;
    vec3 sunlit=rose*(.14+3.45*altitude)*(.15+.85*shadow)*(.09+1.48*NdotL);
    color=mineral*(shade+sunlit)+vec3(.008,.025,.078)*ao;
    color+=slopeLight*edgeLight*(.07+.58*altitude)*rose;
    color+=uSunColor*spec*NdotL*shadow*.32;
    float mist = exp(-11.*abs(h-.32+.065*noise2(uv*12.)));
    color+=mist*(.24+.6*sun)*vec3(.23,.30,.56)*smoothstep(.26,1.2,dist/uWorld);
    if(water>0.) {
      float wave = (noise2(vec2(uv.x*220.,uv.y*1070.))-.5)*.67+(noise2(uv*vec2(76.,510.))-.5)*.33;
      float trail = exp(-16.*abs(V.x+.055+.144*wave));
      vec3 lake = vec3(.038,.13,.27)*(.78+.28*wave)+(.4+wave*.5)*vec3(.17,.32,.45);
      lake += trail*(1.1+wave)*vec3(3.8,1.45,.61);
      // Reflected light follows the far bank. Water never receives lift.
      vec2 farUV = clamp(uv - normalize(V.xz+vec2(.00001))*(.14+.026*wave),0.,1.);
      lake+=pigment(texture2D(tSound,farUV).rgb)*(.65+trail*3.)*soundOn;
      // The river carries a streak of light through the low register.
      vec3 bank=texture2D(tSound,clamp(uv+vec2(.022,.004),0.,1.)).rgb
               +texture2D(tSound,clamp(uv-vec2(.022,.004),0.,1.)).rgb;
      lake+=pigment(bank)*soundOn*(9.+5.*wave);
      color=mix(color,lake,water);
    }
    vec3 mistColor=mix(vec3(.105,.29,.75),vec3(2.50,.83,.67),sun*.68);
    fog=1.-exp(-pow(dist/uWorld,1.85)*(.62+.64*sun));
    color=mix(color,mistColor,clamp(fog,0.,.84));
  }
  if (model==0) {
    color += glint * (.48 + .72 * NdotL);
  } else {
    vec3 spill = spillAt(uv)*soundOn;
    // Slow treble colour carries over between much faster rim strikes.
    float warmth = texture2D(tResponse,vec2(6.5/40.,.5/64.)).a;
    vec3 glacial = mix(vec3(.93,.15,.32),vec3(1.,.57,.095),warmth);
    vec3 crest = pigment(vec3(activeBands.rg,0.)) + glacial*activeBands.b;
    float polish = .54+NdotL*.56+pow(1.-NdotV,2.)*.62;
    float mineral = dot(albedo,vec3(.21,.71,.08));
    float vein = .25+.61*masks.r+.44*masks.b+.74*min(1.,length(g))+.42*min(1.,mineral*3.);
    vec3 emission = (crest*polish*4.3*vein + pigment(spill)*.70)*(.58+albedo*1.3);
    emission += vec3(2.7,2.25,1.65)*dot(activeBands,activeBands)*(.28+.72*NdotL);
    color += emission*(1.-.65*fog)*(1.-water*.65);
  }
  color+=3.*ring;
  if(!dusk) color = mix(color, uHazeColor, clamp(fog, 0.0, 1.0));
`;
