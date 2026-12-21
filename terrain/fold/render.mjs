import { getLandscape } from '../land.js';
import { SAMPLES } from '../terrabanana/src/core/samples.js';
import { blobToPixels } from '../terrabanana/src/pipeline/images.js';
import { buildFields } from './fields.mjs';
import common from './common.glsl?raw';
import landVS from './land.vs?raw';
import landFS from './land.fs?raw';
import pointVS from './point.vs?raw';
import pointFS from './point.fs?raw';

const shaders = { 'land-v': landVS, 'land-f': landFS, 'point-v': pointVS, 'point-f': pointFS };

// The eroded field, masks, satellite and normals come from the same map as Study 04.
// The UV curves in performance.mjs describe only this valley.
async function loadAlpine(progress) {
  const sample = SAMPLES.find((x) => x.id === 'alpine-valley');
  const { terrain: t } = await getLandscape(sample, progress);
  progress('Preparing Fold, Spires and the fine cuts…');
  const size = t.n * 2;
  const [color, detail] = await Promise.all(
    [t.satellite, t.aiNormal].map((b) => blobToPixels(b, size, true)),
  );
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y >> 1) * t.n + (x >> 1),
        alpha = (y * size + x) * 4 + 3;
      color[alpha] = Math.round(255 * t.water[i]);
      detail[alpha] = t.masks[4 * i + 3];
    }
  return [
    { n: t.n, data: buildFields(t.height, t.water, t.n) },
    { n: size, data: new Uint8Array(color.buffer) },
    { n: size, data: new Uint8Array(detail.buffer) },
  ];
}

export async function renderer(canvas, progress, camera) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, depth: true });
  if (!gl || !gl.getExtension('OES_texture_float_linear'))
    throw Error(
      'This view needs WebGL 2 and linear floating-point textures. Showing the captured frames instead.',
    );
  function shader(id, type) {
    const s = gl.createShader(type);
    gl.shaderSource(s, '#version 300 es\n' + common + shaders[id]);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    return s;
  }
  function program(name) {
    const p = gl.createProgram();
    gl.attachShader(p, shader(name + '-v', gl.VERTEX_SHADER));
    gl.attachShader(p, shader(name + '-f', gl.FRAGMENT_SHADER));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    gl.useProgram(p);
    const loc = (n) => gl.getUniformLocation(p, n);
    ['uMap', 'uColor', 'uDetail', 'uSpill'].forEach((n, i) => gl.uniform1i(loc(n), i));
    const sky = loc('uSky'),
      deposit = loc('uDeposit'),
      aspect = loc('uAspect');
    const vp = loc('uVP'),
      uniforms = ['uEye', 'uDrive', 'uParams', 'uMore'].map(loc);
    return (data, auxiliary = false) => {
      gl.useProgram(p);
      if (name === 'land') gl.uniform1i(sky, auxiliary ? 1 : 0);
      else {
        gl.uniform1i(deposit, auxiliary ? 1 : 0);
        gl.uniform1f(aspect, canvas.width / canvas.height);
      }
      gl.uniformMatrix4fv(vp, false, data.subarray(0, 16));
      uniforms.forEach((l, i) => gl.uniform4fv(l, data.subarray(16 + 4 * i, 20 + 4 * i)));
    };
  }
  const land = program('land'),
    particles = program('point');
  for (const [i, { n, data }] of (await loadAlpine(progress)).entries()) {
    const fp = i === 0;
    if (fp) camera.setTerrain(data, n);
    gl.activeTexture(gl.TEXTURE0 + i);
    const t = gl.TEXTURE_2D;
    gl.bindTexture(t, gl.createTexture());
    gl.texImage2D(
      t,
      0,
      fp ? gl.RGBA32F : gl.RGBA8,
      n,
      n,
      0,
      gl.RGBA,
      fp ? gl.FLOAT : gl.UNSIGNED_BYTE,
      data,
    );
    for (let p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(t, p, gl.CLAMP_TO_EDGE);
    gl.texParameteri(t, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(t, gl.TEXTURE_MIN_FILTER, fp ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR);
    if (!fp) gl.generateMipmap(t);
  }
  // Project the point cloud onto a small texture in terrain coordinates.
  // Clear it on each draw. No history buffer means that scrubbing backwards
  // deposits exactly the same light as playing forward.
  const size = 512;
  gl.activeTexture(gl.TEXTURE3);
  const spill = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, spill);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  for (const param of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, param, gl.CLAMP_TO_EDGE);
  for (const param of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, param, gl.LINEAR);
  const target = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, spill, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
    throw Error('Unable to allocate reflected light map');
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const n = 640,
    verts = new Float32Array((n + 1) ** 2 * 2),
    ids = new Uint32Array(6 * n * n);
  let v = 0,
    h = 0;
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      verts[v++] = i / n;
      verts[v++] = j / n;
      if (i === n || j === n) continue;
      let a = j * (n + 1) + i,
        b = a + n + 1;
      ids[h++] = a;
      ids[h++] = b;
      ids[h++] = a + 1;
      ids[h++] = b;
      ids[h++] = b + 1;
      ids[h++] = a + 1;
    }
  const rock = gl.createVertexArray(),
    points = gl.createVertexArray();
  gl.bindVertexArray(rock);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ids, gl.STATIC_DRAW);
  gl.bindVertexArray(points);
  const dots = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, dots);
  for (let i = 0; i < 2; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, 16 * i);
  }
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.clearColor(0, 0, 0, 1);
  if (gl.getError()) throw Error('The map data could not be loaded. Check available graphics memory.');
  return (data) => {
    const count = (data.length - 32) / 8;
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, size, size);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (count) {
      gl.enable(gl.BLEND);
      particles(data, true);
      gl.bindVertexArray(points);
      gl.bindBuffer(gl.ARRAY_BUFFER, dots);
      gl.bufferData(gl.ARRAY_BUFFER, data.subarray(32), gl.STREAM_DRAW);
      gl.drawArrays(gl.POINTS, 0, count);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.BLEND);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.bindVertexArray(rock);
    land(data, true);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    land(data);
    gl.drawElements(gl.TRIANGLES, ids.length, gl.UNSIGNED_INT, 0);
    if (count) {
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      gl.depthFunc(gl.LEQUAL);
      particles(data);
      gl.bindVertexArray(points);
      gl.drawArrays(gl.POINTS, 0, count);
    }
  };
}
