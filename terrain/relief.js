import { createEngine } from './desk/engine.js';
import { patchSurface } from './desk/operators.js';
import { createRock, geology, GRID } from './geology.js';
import { atmosphere, lighting, eveningSky } from './alpenglow.js';
import * as THREE from 'three';
import { createField } from '../src/field.js';
import { signal, hzToColumn } from '../src/signal.js';
import { N } from '../src/params.js';
import { gaussBlur, resample } from './terrabanana/src/pipeline/math/filters.js';

// RGBA is one live map. RGB records the three local contributions and A stores
// the signed displacement in fractions of the landscape relief. The viewer and the terrain shadow read the
// same map. No time uniform or clock-driven displacement is involved.
const compose = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D history, paint, ground;
  uniform vec3 live;
  uniform vec4 edges;
  uniform float strength;

  ${geology}
  float record(float lo, float hi, float x, float age) {
    float mid = mix(lo, hi, 0.18 + 0.64*x);
    float stepX = (hi-lo) * 0.16;
    return 0.5 * texture2D(history, vec2(mid, age)).r
         + 0.25 * texture2D(history, vec2(mid-stepX, age)).r
         + 0.25 * texture2D(history, vec2(mid+stepX, age)).r;
  }
  void main() {
    vec2 land = texture2D(ground, vUv).rg;
    vec3 mask = texture2D(paint, vUv).rgb;
    if(mapping > 0) { gl_FragColor = formation(vUv, land, mask); return; }
    // Low ground reads the freshest rows. A note's imprint climbs the hill
    // as those rows age, independent of camera, tempo and performance speed.
    float age = clamp(land.r * 0.72, 0.002, 0.998);
    vec3 past = vec3(record(edges.x, edges.y, vUv.x, age),
                     record(edges.y, edges.z, vUv.x, age),
                     record(edges.z, edges.w, vUv.x, age));
    past = smoothstep(vec3(0.14), vec3(0.70), past);
    vec3 voice = mask * strength * (1.0-land.g) * (0.64*live + 0.36*past);
    float rise = dot(voice, vec3(0.185, 0.128, 0.080));
    gl_FragColor = vec4(voice, rise);
  }`;

function insert(source, anchor, replacement) {
  if (!source.includes(anchor)) throw new Error('Check the pinned Terrabanana shader version.');
  return source.replace(anchor, replacement);
}

function connectViewer(viewer, relief) {
  const material = viewer.material;
  material.uniforms.tSound = { value: relief.texture };
  material.uniforms.showSound = { value: false };
  material.uniforms.soundOn = { value: 1 };
  material.uniforms.brush = { value: new THREE.Vector3(-1, -1, 0) };
  material.uniforms.tResponse = { value: null };
  material.uniforms.model = { value: 2 };
  material.uniforms.dusk = { value: true };
  material.uniforms.texel = { value: new THREE.Vector2(1/GRID, 1/GRID) };
  const sampler = `
    uniform sampler2D tSound;
    uniform float soundOn;
    float lift(vec2 p) { return texture2D(tSound, p).a * soundOn; }
  `;
  material.vertexShader = sampler + 'uniform float uRelief;\n' + insert(material.vertexShader,
    'vec4(position, 1.0)', 'vec4(position + vec3(0., lift(uv) * uRelief, 0.), 1.0)');
  let fragment = sampler + atmosphere + 'uniform bool showSound; uniform vec3 brush;\n' + material.fragmentShader;
  // Keep triplanar material sampling for close views. The macro colour
  // carries the landscape where individual ground tiles are sub-pixel.
  fragment = insert(fragment, 'uWorld * 0.10, uWorld * 0.55', 'uWorld * 0.045, uWorld * 0.23');
  fragment = insert(fragment, 'texture2D(tHeight, p).r', '(texture2D(tHeight, p).r + lift(p))');
  fragment = insert(fragment, 'float h = texture2D(tHeight, uv).r;', `
    float h = texture2D(tHeight, uv).r + lift(uv);
    vec3 activeBands = texture2D(tSound, uv).rgb * soundOn;
    vec3 glint = activeBands.r*vec3(1.,.43,.115)
               + activeBands.g*vec3(.12,.89,.76)
               + activeBands.b*vec3(.63,.43,1.);
    if (model>0) {
      glint=2.7*(activeBands.r*vec3(1.,.36,.076) + activeBands.g*vec3(.028,.89,.81)
                  +activeBands.b*vec3(.58,.40,1.));
    }
    float dRing = abs(distance(uv, brush.xy) - brush.z);
    float ring = 1.0 - smoothstep(0.0, max(0.001, fwidth(dRing) * 1.5), dRing);
    if (showSound) {
      gl_FragColor = vec4(vec3(0.009, 0.016, 0.022) + glint + ring, 1.0);
      #include <colorspace_fragment>
      return;
    }
  `);
  fragment = insert(fragment, 'vec2 g = slopeAt(uv);', `
    vec2 dx = vec2(texel.x, 0.);
    vec2 delta = vec2(lift(uv+dx)-lift(uv-dx), lift(uv+dx.yx)-lift(uv-dx.yx));
    vec2 g = slopeAt(uv) + delta * (.5/texel.x * uRelief * uHeightScale / uWorld);
  `);
  material.fragmentShader = insert(fragment,
    'color = mix(color, uHazeColor, clamp(fog, 0.0, 1.0));', lighting);
  material.fragmentShader = patchSurface(material.fragmentShader, insert);
  material.needsUpdate = true;
}

export function createRelief(viewer, mask) {
  const renderer = viewer.renderer;
  const field = createField(renderer, signal.tex);
  const relief = new THREE.WebGLRenderTarget(N, N, {
    type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter
  });
  const detailed = relief.clone();
  detailed.setSize(GRID,GRID);
  const daylight = viewer.sky.material, sunset = eveningSky();
  const rock = createRock();
  const ground = new THREE.DataTexture(new Uint8Array(N*N*2), N, N, THREE.RGFormat);
  ground.minFilter = ground.magFilter = THREE.LinearFilter;
  const uniforms = {
    history: { value: field.H }, paint: { value: mask }, ground: { value: ground },
    live: { value: new THREE.Vector3() }, edges: { value: new THREE.Vector4() },
    strength: { value: 1 }, score: { value: null },
    waterMap: viewer.uniforms.tWater, rock: { value: rock.texture }, mapping: { value: 2 }
  };
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.0,1.0); }',
    fragmentShader: compose, toneMapped: false, blending: THREE.NoBlending
  }));
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  connectViewer(viewer, relief);
  const desk = createEngine(viewer, ground, rock.texture);

  function setGround(terrain) {
    rock.set(terrain);
    desk.reset();
    const height = gaussBlur(resample(terrain.height, terrain.n, N), N, 4);
    const water = terrain.water && resample(terrain.water, terrain.n, N);
    // Feather the shoreline on the land side so a bass transient can't
    // pull the valley into a vertical wall around a lake.
    const shore = water && gaussBlur(water, N, 4);
    for (let i = 0; i < N*N; i++) {
      ground.image.data[i*2] = Math.round(height[i]*255);
      const wet = water ? Math.max(water[i], Math.min(1, 2 * shore[i])) : 0;
      ground.image.data[i*2+1] = Math.round(wet*255);
    }
    ground.needsUpdate = true;
  }
  function syncRate() {
    uniforms.edges.value.fromArray([30, 150, 2500, 16000].map(hz => (hzToColumn(hz)+.5)/N));
  }
  let target = detailed;
  function draw(levels, strength, score, model, evening, performance) {
    const u = viewer.uniforms;
    target = model === 0 ? relief : detailed;
    uniforms.score.value = score;
    u.tSound.value = target.texture;
    u.tResponse.value = score;
    u.texel.value.setScalar(1 / target.width);
    u.model.value = uniforms.mapping.value = model;
    u.deskOn.value = !!performance;
    u.dusk.value = evening && (!!performance || u.soundOn.value > 0);
    viewer.sky.material = u.dusk.value ? sunset : daylight;
    uniforms.live.value.fromArray(levels);
    uniforms.strength.value = strength;
    uniforms.history.value = field.H;
    renderer.setRenderTarget(target);
    renderer.render(quad, camera);
    renderer.setRenderTarget(null);
    if (performance) {
      target = desk.draw(target, strength, performance);
      u.tSound.value = target.texture;
      u.texel.value.setScalar(1 / target.width);
    }
  }
  return { field, desk, setGround, draw, syncRate, get target() { return target; } };
}
