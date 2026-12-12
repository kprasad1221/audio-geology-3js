import * as THREE from 'three';
import { gaussBlur, resample } from './terrabanana/src/pipeline/math/filters.js';

// The 512 grid matches the mesh. Never derive the next mask from displaced
// terrain: that would make the ridges swim, even on a held note.
export const GRID = 512;
export function decompose(t, n = GRID) {
  const h = resample(t.height, t.n, n);
  const small = gaussBlur(h, n, 1.1), middle = gaussBlur(h, n, 4.5);
  const large = gaussBlur(h, n, 18), basin = gaussBlur(h, n, 45);
  const flow = new Float32Array(t.n*t.n);
  for (let i = 0; i < flow.length; i++) {
    const wear = t.masks[4*i]/255, runoff = t.masks[4*i+2]/255;
    flow[i] = Math.max(wear, THREE.MathUtils.smoothstep(runoff, .36, .91));
  }
  const cut = gaussBlur(resample(flow, t.n, n), n, 1.2);
  const values = new Float32Array(n*n*4);
  for (let i = 0; i < h.length; i++) {
    // Signed differences retain the shape of a spur, shoulder and valley.
    values[4*i] = large[i]-basin[i];
    values[4*i+1] = middle[i]-large[i];
    values[4*i+2] = small[i]-middle[i];
    values[4*i+3] = cut[i];
  }
  return values;
}

export function createRock() {
  const texture = new THREE.DataTexture(new Uint16Array(GRID*GRID*4), GRID, GRID,
    THREE.RGBAFormat, THREE.HalfFloatType);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  return {
    texture,
    set(t) {
      const raw = decompose(t);
      for (let i = 0; i < raw.length; i++) texture.image.data[i] = THREE.DataUtils.toHalfFloat(raw[i]);
      texture.needsUpdate = true;
    }
  };
}

// RGBA history addresses: voice 0..7, log bands 8..39, age in seconds.
// Smooth interpolation across adjacent columns avoids artificial zoning.
// Every latency samples actual audio, including rests and overlapping hits.
export const geology = /* glsl */ `
  uniform sampler2D rock, score, waterMap;
  uniform int mapping;
  vec4 note(float column, float delay) {
    return texture2D(score, vec2((column+.5)/40., (.5+60.*delay)/64.));
  }
  vec4 section(float voice, float detail, float delay) {
    vec4 v = note(voice, delay);
    vec4 d = note(8.+detail, delay);
    return mix(v, d, vec4(.57,.32,.61,.46));
  }
  vec4 formation(vec2 uv, vec2 land, vec3 mask) {
    vec4 s = texture2D(rock,uv);
    float valley = smoothstep(.005,.14,-s.x);
    float shoulder = smoothstep(-.045,.055,s.y);
    float spur = smoothstep(.0007,.023,s.z);
    float cut = max(s.w, smoothstep(.0,.052,-s.y));
    float h = land.x;
    // In B the same paint follows static landform masks. C plays distinct
    // frequencies on each scale. The bass light moves out from low ground,
    // the high response returns from the crest, and the cuts keep their rest.
    float bend = clamp(.40 + 2.65*s.x + 1.65*s.y + .25*s.w,0.,1.);
    vec4 bass, mid, high;
    if (mapping == 1) {
      bass = max(note(0.,0.),note(1.,0.));
      mid = max(note(2.,0.),max(note(3.,0.),note(4.,0.)));
      high = max(note(5.,0.),max(note(6.,0.),note(7.,0.)));
    } else {
      float path = clamp(.35*shoulder + .55*bend + .1*cut,0.,1.);
      // Opposite flanks of the same ridge can answer different notes.
      float flank = texture2D(rock,uv+vec2(.016,.003)).y - texture2D(rock,uv-vec2(.016,.003)).y;
      float facet = clamp(.47 + 4.8*flank + .36*(bend-.50),0.,1.);
      bass = section(smoothstep(.05,.64,bend), 7.*bend, .29*h);
      mid = section(2.+2.*path, 8.+13.*path, .045+.34*h+.075*cut);
      high = section(5.+2.*facet, 22.+9.*facet, .22*(1.-h)+.16*(1.-bend)+.045*facet);
    }
    float wet = max(land.g, smoothstep(.05,.30,texture2D(waterMap,uv).r));
    vec3 w = mask * strength * (1.0-wet);
    float basinMask = .045+.30*valley+.655*s.w;
    float bankMask = .025+.50*s.w+.32*cut+.155*smoothstep(.003,.055,abs(s.y));
    float ridgeMask = spur*(.18+.82*shoulder)*(.39+.61*smoothstep(.004,.039,s.z));
    vec3 shape = vec3(basinMask, bankMask, ridgeMask);
    vec3 travel = vec3(bass.r,mid.r,high.r);
    vec3 peaks = vec3(bass.g,mid.g,high.g);
    vec3 rim = vec3(bass.b,mid.b,high.b);
    vec3 colour = vec3(bass.a,mid.a,high.a);
    vec3 distanceMoved = shape*vec3(.072,.050,.043);
    if (mapping == 2) {
      // Modulate signed detail around the original base, not absolute altitude.
      // The fine positive residual sharpens ridges but leaves incisions still.
      distanceMoved = vec3(.014*basinMask + clamp(s.x,-.17,.17)*.34,
        clamp(s.y,-.085,.085)*(.50+.29*cut),
        min(max(s.z-.0007,0.),.057)*.79*(.25+.75*shoulder));
    }
    float rise = dot(w * (.91*travel+.09*peaks), distanceMoved);
    vec3 light = w * shape * (.23*rim*rim + .08*colour + .84*peaks);
    return vec4(light, rise);
  }
`;
