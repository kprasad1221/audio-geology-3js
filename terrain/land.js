import { unzipSync } from 'fflate';
import { newProject } from './terrabanana/src/core/project.js';
import { sampleUrl } from './terrabanana/src/core/samples.js';
import { buildHeight, deriveTerrain } from './terrabanana/src/pipeline/index.js';
import { blobToPixels } from './terrabanana/src/pipeline/images.js';
import { resample } from './terrabanana/src/pipeline/math/filters.js';

const grid = 1024;

// Use the same worker for the bundled terrains and for new user-made terrain.
// A ZIP already contains the eroded height. Only the former needs erosion.
export async function getLandscape(sample, progress) {
  const { shape, look } = newProject();
  const external = sample instanceof File;
  const maps = external ? await readBundle(sample) : await loadSample(sample, shape, progress);
  const { worldM, reliefM, height, water, satellite, aiNormal, diagnostics } = maps;
  const derived = await deriveTerrain(height, grid, {
    worldM, reliefM, erosion: { ...shape.erosion, enabled: !external }, seed: 31
  }, progress);
  return {
    terrain: {
      n: grid, height: derived.height, grad: derived.grad, masks: derived.masks, water,
      worldM, reliefM, satellite, aiNormal, detailScale: diagnostics?.detailScale,
      normalSign: diagnostics?.normalSign, displaySize: 2048, meshRes: 512
    },
    look: { ...look, sunAzimuth: 122, sunElevation: 22, ...sample.look },
    name: maps.name
  };
}

async function loadSample(sample, shape, progress) {
  async function map(file) {
    const response = await fetch(sampleUrl(sample, file));
    if (!response.ok) throw new Error('Could not load ' + file);
    return response.blob();
  }
  const [satellite, depth, normals, watermap] = await Promise.all(
    ['satellite.jpg', 'depth.png', 'normals.png', 'water.png'].map(map)
  );
  const base = await buildHeight({ depth, normals, watermap }, { ...shape, heightRes: grid }, progress);
  return { ...base, satellite, aiNormal: normals, worldM: sample.worldKm * 1000,
    reliefM: sample.reliefM, name: sample.name };
}

async function readBundle(file) {
  if (file.size > 384 * 1024 * 1024) throw new Error('Please export a smaller terrain ZIP.');
  const limits = {
    'terrain.json': 1024 * 1024, 'height.r16': 8192 * 8192 * 2,
    'colour_satellite.jpg': 48 * 1024 * 1024, 'masks/water.png': 32 * 1024 * 1024
  };
  const seen = new Set();
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter(entry) {
      if (!Object.hasOwn(limits, entry.name)) return false;
      if (seen.has(entry.name) || entry.originalSize > limits[entry.name]) {
        throw new Error('Invalid terrain archive.');
      }
      seen.add(entry.name);
      return true;
    }
  });
  const meta = JSON.parse(new TextDecoder().decode(files['terrain.json']));
  const { worldSizeMetres: worldM, heightRangeMetres: reliefM } = meta;
  const n = meta.height?.size, raw = files['height.r16'];
  if (meta.generator !== 'terrabanana' || !Number.isInteger(n) || n < 2 || n > 8192 ||
      meta.height.rawByteOrder !== 'little-endian' || raw?.length !== 2*n*n ||
      ![worldM,reliefM].every(x => Number.isFinite(x) && x > 0)) {
    throw new Error('Choose a Terrabanana map ZIP with height.r16.');
  }
  const data = new Uint16Array(raw.slice().buffer);
  const height = resample(data, n, grid);
  for (let i = 0; i < height.length; i++) height[i] /= 65535;
  const satellite = files['colour_satellite.jpg'] && new Blob([files['colour_satellite.jpg']], { type: 'image/jpeg' });
  let water = null;
  if (files['masks/water.png']) {
    const rgba = await blobToPixels(new Blob([files['masks/water.png']], { type: 'image/png' }), grid, true);
    water = new Float32Array(grid * grid);
    for (let i = 0; i < water.length; i++) water[i] = rgba[i*4] / 255;
  }
  return { worldM, reliefM, height, water, satellite, name: String(meta.name || file.name) };
}
