import { createPanel } from './desk/panel.js';
import { TerrainViewer } from './terrabanana/src/viewer/TerrainViewer.js';
import { SAMPLES } from './terrabanana/src/core/samples.js';
import { getLandscape } from './land.js';
import { createPaint } from './paint.js';
import { createRelief } from './relief.js';
import { createSound } from './sound.js';
import { signal, columnToHz } from '../src/signal.js';

const $ = id => document.getElementById(id);
const showStatus = message => {
  $('notice').textContent = message;
  $('notice').hidden = !message;
};
function activate(selector, target) {
  for (const el of document.querySelectorAll(selector)) el.setAttribute('aria-pressed', el === target);
}
const formatTime = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

function start() {
  const viewer = new TerrainViewer($('view'));
  const { renderer, controls, uniforms } = viewer;
  renderer.setAnimationLoop(null);
  if (!renderer.extensions.has('EXT_color_buffer_float')) throw new Error('Floating point textures unavailable.');
  let dirty = true;
  const invalidate = () => { dirty = true; };
  controls.addEventListener('change', invalidate);
  new ResizeObserver(() => {
    const pixels = $('view').clientWidth * $('view').clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5, Math.sqrt(1600000 / pixels)));
    viewer.resize();
    invalidate();
  }).observe($('view'));

  const radius = () => Number($('size').value);
  const paint = createPaint($('paint'), radius, canUndo => {
    $('undo').disabled = !canUndo;
    invalidate();
  });
  const relief = createRelief(viewer, paint.texture);
  let model = 2, evening = true, analysis = '32 bands', chosen = 'demo';
  function showAnalysis(value) {
    analysis = value;
    if ($('range-state')) $('range-state').textContent = value;
    if ($('cue-tools')) {
      $('cue-tools').hidden = !sound.listener.ready || !sound.duration;
      $('playhead').max = Math.max(0, sound.duration - .01);
      $('demo-cues').hidden = chosen !== 'demo';
      invalidate();
    }
    $('analysis').textContent = model === 0 ? 'Study 03' : value;
  }
  const sound = createSound(relief, showStatus, showAnalysis);
  const panel = createPanel({viewer, sound, relief, invalidate, showStatus});
  const explanations = [
    'Paint a band on the map. Each patch moves together, as in the first study.',
    'Paint a band on the map. Valleys, channels and ridges shape each patch.',
    'Paint a band on the map. Each ridge picks out a different part of the sound.'
  ];
  for (const b of document.querySelectorAll('[data-model]')) b.onclick = () => {
    activate('[data-model]', b);
    model = Number(b.dataset.model);
    $('explain').textContent = explanations[model];
    showAnalysis(analysis);
    drawMeters();
    invalidate();
  };
  $('light').onclick = () => {
    evening = !evening;
    $('light').setAttribute('aria-pressed', String(evening));
    $('light').textContent = evening ? 'Alpenglow' : 'Daylight';
    invalidate();
  };
  function expand() {
    const full = document.body.classList.toggle('full');
    $('expand').setAttribute('aria-pressed', String(full));
    $('expand').querySelector('span').textContent = full ? 'Exit' : 'Full view';
    $('expand').title = full ? 'Show controls (Esc)' : 'Hide controls (H)';
    $('expand').setAttribute('aria-label', $('expand').title);
    invalidate();
  }
  $('expand').onclick = expand;
  window.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    if (e.key.toLowerCase() === 's' && panel.active && !e.target.closest('input,select')) $('still').click();
    if (e.key === 'Escape' && document.body.classList.contains('full')) expand();
    if (e.key.toLowerCase() === 'h') { expand(); e.target.blur?.(); }
    if (e.code === 'Space' && !e.target.closest('button,input,select,a')) {
      e.preventDefault();
      $('play').click();
    }
  });
  const edits = new Map();
  const selector = $('sample');
  let current = '', imported;
  function resetView() {
    if (!viewer.terrain) return;
    const d = viewer.terrain.worldM;
    const y = viewer.terrain.reliefM * uniforms.uHeightScale.value;
    viewer.camera.position.set(.13*d, .135*d + .80*y, .62*d);
    controls.target.set(.045*d, .48*y, -.02*d);
    controls.update();
    invalidate();
  }
  $('frame').onclick = resetView;
  $('top').onclick = () => {
    if (!viewer.terrain) return;
    const d = viewer.terrain.worldM;
    const peak = viewer.terrain.reliefM * uniforms.uHeightScale.value;
    const halfFov = viewer.camera.fov * Math.PI / 360;
    const distance = .54*d / (Math.tan(halfFov) * Math.min(1, viewer.camera.aspect));
    viewer.camera.position.set(0, distance + peak, .0001*d);
    controls.target.set(0, .4*peak, 0);
    controls.update();
    invalidate();
  };
  function progress(label) {
    $('progress').textContent = label + '…';
    $('progress').hidden = false;
  }
  async function load(sample) {
    selector.disabled = true;
    $('archive').disabled = true;
    progress('Preparing terrain');
    showStatus('');
    try {
      const { terrain, look, name } = await getLandscape(sample, progress);
      progress('Lighting the landscape');
      const prepared = await viewer.prepare(terrain);
      const id = sample.id || 'imported';
      if (current) edits.set(current, paint.read());
      if (sample instanceof File && sample !== imported) edits.delete(id);
      await paint.setTerrain(terrain, edits.get(id));
      relief.setGround(terrain);
      const old = viewer.bundle;
      viewer.use(prepared);
      if (old) viewer.release(old, prepared);
      viewer.setLook(look);
      resetView();
      if (sample instanceof File) {
        imported = sample;
        selector.querySelector('[value="imported"]')?.remove();
        selector.add(new Option(name, id), selector.lastElementChild);
      }
      current = id;
      panel.land(terrain);
      for (const key of ['play','clear','reset','demo','upload','mic']) $(key).disabled = false;
      $('progress').hidden = true;
    } catch (error) {
      console.error(error);
      const message = sample instanceof File ? 'Choose a Terrabanana map ZIP with a height.r16 file.' :
        'Terrain unavailable. Try another landscape or reload.';
      if (current) {
        $('progress').hidden = true;
        showStatus(message);
      } else $('progress').textContent = message;
    } finally {
      selector.value = current;
      selector.disabled = $('archive').disabled = false;
    }
  }
  for (const sample of SAMPLES) selector.add(new Option(sample.name, sample.id));
  selector.add(new Option('Import terrain ZIP…', 'open'));
  selector.onchange = () => {
    const id = selector.value;
    if (id === 'open') {
      selector.value = current;
      $('archive').click();
    } else load(id === 'imported' ? imported : SAMPLES.find(s => s.id === id));
  };
  $('archive').onchange = e => {
    const file = e.target.files[0];
    if (file) load(file);
    e.target.value = '';
  };
  for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => {
    activate('[data-view]', b);
    uniforms.soundOn.value = b.dataset.view === 'original' ? 0 : 1;
    uniforms.showSound.value = b.dataset.view === 'delta';
    viewer.sky.visible = !uniforms.showSound.value;
    $('light').disabled = b.dataset.view !== 'live';
    panel.view(b.dataset.view);
    renderer.setClearColor(0x0c1319);
    invalidate();
  };
  for (const b of document.querySelectorAll('[data-brush]')) b.onclick = () => {
    activate('[data-brush]', b);
    paint.select(Number(b.dataset.brush));
  };
  $('paint').addEventListener('pointermove', e => {
    const cursor = $('cursor'), bounds = e.target.getBoundingClientRect();
    cursor.hidden = false;
    cursor.style.left = e.clientX - bounds.left + 'px';
    cursor.style.top = e.clientY - bounds.top + 'px';
    cursor.style.width = cursor.style.height = radius()*200/256 + '%';
    uniforms.brush.value.set((e.clientX-bounds.left)/bounds.width,
      (e.clientY-bounds.top)/bounds.height, radius()/256);
    invalidate();
  });
  $('paint').onpointerleave = () => {
    $('cursor').hidden = true;
    uniforms.brush.value.set(-1, -1, 0);
    invalidate();
  };
  $('undo').onclick = paint.restore;
  $('clear').onclick = paint.clear;
  $('reset').onclick = paint.reset;
  $('strength').oninput = () => {
    $('percent').value = $('strength').value + '%';
    invalidate();
  };


  const meters = document.querySelectorAll('.brushes b');
  const plot = $('spectrum').getContext('2d');
  plot.canvas.width = 512;
  plot.canvas.height = 96;
  function drawMeters() {
    const levels = !panel.active && model === 0 ? sound.levels : sound.listener.meters;
    meters.forEach((bar, k) => { bar.style.transform = 'scaleX(' + levels[k] + ')'; });
    plot.clearRect(0, 0, 512, 96);
    if (panel.active || model !== 0) {
      const row = sound.listener.history;
      for (let i = 0; i < 32; i++) {
        const off = (8+i)*4;
        const h = 2 + 84*row[off+2];
        plot.fillStyle = i < 8 ? '#ffb050' : i < 22 ? '#4ae7c6' : '#c1a4ff';
        plot.fillRect(16*i+2, 48-h*.5, 10, h);
        if (row[off+1] > .15) {
          plot.fillStyle = 'rgba(255,247,215,'+ row[off+1] +')';
          plot.fillRect(16*i+2, 0, 10, 4);
        }
      }
    } else for (let i = 0; i < signal.row.length; i+=2) {
      const hz = columnToHz(i);
      if (hz > 16000) break;
      plot.fillStyle = hz < 150 ? '#ffb050' : hz < 2500 ? '#4ae7c6' : '#c1a4ff';
      const h = Math.min(96, 2 + 94 * signal.row[i]);
      plot.fillRect(2*i, 48-h*.5, 2.5, h);
    }
    if (chosen === 'mic') $('time').textContent = sound.playing ? 'Listening' : 'Stopped';
    else if (sound.duration) $('time').textContent = formatTime(sound.position) + ' / ' + formatTime(sound.duration);
  }
  async function play(input) {
    if (!await sound.play(input)) return;
    if (input) {
      chosen = input instanceof File ? 'upload' : input;
      panel.clear();
      showAnalysis(analysis);
    }
    activate('.sources button', $(chosen));
    $('play').setAttribute('aria-label','Pause');
    $('transport').textContent = 'Pause';
    $('name').textContent = $('name').title = sound.name;
    invalidate();
  }
  function pause() {
    sound.stop();
    panel.stop();
    invalidate();
    $('play').setAttribute('aria-label','Play');
    $('transport').textContent = 'Play';
    drawMeters();
  }
  function holdAt(seconds) {
    if (!sound.holdAt(seconds)) return;
    panel.clear();
    $('play').setAttribute('aria-label','Play');
    $('transport').textContent = 'Play';
    drawMeters();
    invalidate();
  }
  $('playhead').oninput = e => holdAt(Number(e.target.value));
  for (const b of document.querySelectorAll('[data-cue]')) b.onclick = () => holdAt(Number(b.dataset.cue));
  $('play').onclick = () => sound.playing ? pause() :
    play(chosen === 'mic' ? 'mic' : sound.duration ? undefined : 'demo');
  $('transport').onclick = () => $('play').click();
  $('demo').onclick = () => play('demo');
  $('upload').onclick = () => $('file').click();
  $('file').onchange = e => {
    const file = e.target.files[0];
    if (file) play(file);
    e.target.value = '';
  };
  $('mic').onclick = () => chosen === 'mic' && sound.playing ? pause() : play('mic');
  window.addEventListener('pagehide', pause);
  for (const key of ['demo','upload','mic']) $(key).disabled = true;
  drawMeters();
  function drawTerrain(steps=0) {
    relief.draw(sound.levels, Number($('strength').value)/100, sound.listener.texture, panel.active ? 2 : model, evening, panel.frame(steps));
    panel.sample();
  }
  renderer.setAnimationLoop(now => {
    if (!current) return;
    controls.update();
    const steps = sound.tick(now);
    const ticks = panel.ticks(now, steps);
    if (!dirty && !steps && !ticks) return;
    if (steps) drawMeters();
    drawTerrain(ticks);
    renderer.render(viewer.scene, viewer.camera);
    panel.afterRender();
    dirty = false;
  });
  // Development-only access for the headless audio and texture checks.
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('probe')) {
    window.__ag = { viewer, sound, relief, drawTerrain, invalidate, panel };
  }
  panel.mount(new URLSearchParams(location.search).has('classic'));
  load(SAMPLES[0]);
}

try {
  start();
} catch (error) {
  console.error(error);
  $('progress').textContent = 'Could not start the viewer. Check WebGL 2 and hardware acceleration.';
}
