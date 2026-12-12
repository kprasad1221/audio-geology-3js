import * as THREE from 'three';
import { resample, gaussBlur } from './terrabanana/src/pipeline/math/filters.js';

const size = 256;
const weights = ['#ff0000', '#00ff00', '#0000ff', '#000000'];
const inks = [[255, 175, 75], [74, 231, 198], [193, 164, 255]];

export function createPaint(map, getRadius, changed) {
  const layer = document.createElement('canvas');
  layer.width = layer.height = size;
  const mask = layer.getContext('2d', { alpha: false, willReadFrequently: true });
  const ctx = map.getContext('2d', { willReadFrequently: true });
  const texture = new THREE.CanvasTexture(layer);
  texture.flipY = false;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  const undo = [];
  let channel = 0, previous, initial, photo, ready;
  const read = () => mask.getImageData(0, 0, size, size);
  function remember() {
    undo.push(read());
    if (undo.length > 16) undo.shift();
  }
  function refresh() {
    const image = read();
    const rgba = image.data;
    for (let p = 0; p < rgba.length; p += 4) {
      const a = rgba[p]/255, b = rgba[p+1]/255, c = rgba[p+2]/255;
      const grain = (photo[p] + photo[p+1] + photo[p+2]) / 765;
      for (let k = 0; k < 3; k++) {
        const color = a * inks[0][k] + b * inks[1][k] + c * inks[2][k];
        rgba[p+k] = photo[p+k]*.66 + color*(.39 + grain*.30);
      }
    }
    ctx.putImageData(image, 0, 0);
    texture.needsUpdate = true;
    changed(undo.length > 0);
  }
  async function setTerrain(terrain, state) {
    const h = gaussBlur(resample(terrain.height, terrain.n, size), size, 3);
    if (terrain.satellite) {
      const bmp = await createImageBitmap(terrain.satellite, { resizeWidth: size, resizeHeight: size });
      ctx.drawImage(bmp, 0, 0);
      bmp.close();
    }
    photo = ctx.getImageData(0, 0, size, size).data;
    initial = mask.createImageData(size, size);
    for (let i = 0; i < h.length; i++) {
      const v = h[i];
      if (!terrain.satellite) photo.fill(40 + v * 185, i*4, i*4+3);
      const low = 1 - THREE.MathUtils.smoothstep(v, .19, .40);
      const high = THREE.MathUtils.smoothstep(v, .46, .68);
      initial.data.set([255*low, 255*(1-low-high), 255*high, 255], i*4);
    }
    previous = null;
    undo.length = 0;
    mask.putImageData(state || initial, 0, 0);
    ready = true;
    refresh();
  }
  function point(e) {
    const r = map.getBoundingClientRect();
    return [(e.clientX-r.left)*size/r.width, (e.clientY-r.top)*size/r.height];
  }
  function stroke(e) {
    const next = point(e);
    const radius = getRadius();
    const distance = Math.hypot(next[0]-previous[0], next[1]-previous[1]);
    const steps = Math.max(1, Math.ceil(distance / (radius * .18)));
    for (let i = 1; i <= steps; i++) {
      const x = THREE.MathUtils.lerp(previous[0], next[0], i/steps);
      const y = THREE.MathUtils.lerp(previous[1], next[1], i/steps);
      const grad = mask.createRadialGradient(x, y, radius*.45, x, y, radius);
      grad.addColorStop(0, weights[channel]);
      grad.addColorStop(1, weights[channel] + '00');
      mask.fillStyle = grad;
      mask.fillRect(x-radius, y-radius, 2*radius, 2*radius);
    }
    previous = next;
    refresh();
  }
  map.addEventListener('pointerdown', e => {
    if (!ready || !e.isPrimary || e.button !== 0) return;
    map.setPointerCapture(e.pointerId);
    remember();
    previous = point(e);
    stroke(e);
  });
  map.addEventListener('pointermove', e => {
    if (previous && map.hasPointerCapture(e.pointerId)) stroke(e);
  });
  map.addEventListener('lostpointercapture', () => { previous = null; });
  return {
    texture, read, setTerrain,
    select(index) { channel = index; },
    restore() { if (undo.length) { mask.putImageData(undo.pop(), 0, 0); refresh(); } },
    reset() { remember(); mask.putImageData(initial, 0, 0); refresh(); },
    clear() { remember(); mask.clearRect(0, 0, size, size); refresh(); }
  };
}
