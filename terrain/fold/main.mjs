import { frame } from './performance.mjs';
import { sampler } from './audio.mjs';
import { demoAudio } from './demo.mjs';
import { renderer } from './render.mjs';
const $ = (id) => document.getElementById(id);
const stills = import.meta.glob('./stills/*.jpg', { eager: true, query: '?url', import: 'default' });

const canvas = $('screenGL'),
  player = $('track'),
  seek = $('cursor');
const defaults = {
  shore: true,
  fold: 0.86,
  blend: 0.7,
  fine: 0.64,
  detail: 0.82,
  particles: 1,
  center: 0.54,
  band: 0.44,
  mode: 0,
  cam: 1,
  manual: false,
};
const dry = { fold: 0, blend: 0, fine: 0, detail: 0, particles: 0, manual: true };
const takes = [
  [
    'Original',
    dry,
    'Keep your eye on the small notch in the near ridge. The music plays with every layer bypassed.',
  ],
  [
    'Fold',
    { ...dry, fold: 1 },
    'Both signs survive. One face rises while its neighbor cuts deeper. Choose Signed lift to see where.',
  ],
  [
    'Spires',
    { ...dry, fold: 1, blend: 1 },
    'Compare the two tips with Fold. The sharper map favors high points and shallower cuts.',
  ],
  [
    'Normals',
    { ...dry, detail: 1, mode: 3 },
    'The light moves across fine grooves. The mesh stays still. Change Clay to Normals to see the directions.',
  ],
  [
    'Fine cut',
    { ...dry, fine: 1.65, mode: 3 },
    'Only the fine height difference moves the mesh. This setting exaggerates the small cuts for comparison.',
  ],
  [
    'Grains',
    { ...dry, particles: 1 },
    'One attack opens a route along the stationary rock. The paths and release times were drawn for this map.',
  ],
  [
    'Together',
    { shore: false },
    'Hold 4.51 s. Follow the violet fork to the left and the gold grains down the middle. Compare with Original at the same instant.',
  ],
  [
    'Shore',
    { shore: true, cam: 0 },
    'Valley at 5.125 s shows the handoff. Switch between Together and Shore. At 5.36 s two arcs open on the lake.',
  ],
];
const ranges = [
  ['fold', 'Fold', 0, 1.25, 0.01],
  ['blend', 'Spires mix', 0, 1, 0.01],
  ['fine', 'Fine cut', 0, 1.8, 0.01],
  ['detail', 'Normals', 0, 1.4, 0.01],
  ['particles', 'Grains', 0, 1.5, 0.01],
  ['center', 'Elevation', 0, 1, 0.005],
  ['band', 'Half-width', 0.005, 0.6, 0.005],
];
let opts = { ...defaults },
  name = 'Together',
  draw,
  sample,
  current = 0,
  duration = 16,
  original = false,
  demo = true,
  cues = [],
  opening = 0,
  drag,
  url,
  queued = false,
  gallery = false;
let yaw = 0,
  tilt = 0,
  zoom = 1;
function clampTo(x, a, b) {
  return Math.min(b, Math.max(a, x));
}
function showMessage(s) {
  $('loading').hidden = !s;
  $('loading').textContent = s;
}
function schedule() {
  if (!queued) {
    queued = true;
    requestAnimationFrame(paintScreen);
  }
}
function paintScreen() {
  queued = false;
  if (!draw || !sample) return;
  if (!player.paused) current = player.currentTime;
  const A = canvas.clientWidth,
    B = canvas.clientHeight;
  if (!A || !B) return;
  const d = Math.min(window.devicePixelRatio || 1.0, 2, Math.sqrt(2304000 / (A * B)));
  if (canvas.width !== Math.round(A * d) || canvas.height !== Math.round(B * d)) {
    canvas.width = Math.round(A * d);
    canvas.height = Math.round(B * d);
  }
  const data = frame(sample, current, {
    ...opts,
    yaw,
    tilt,
    zoom,
    aspect: A / B,
    scale: canvas.height / 720,
  });
  draw(data);
  seek.value = current;
  $('time').textContent = current.toFixed(2) + ' / ' + duration.toFixed(duration === 18 ? 0 : 1) + ' s';
  let description = [
    'Fold at the middle of the ridge ' +
      data[28].toFixed(2) +
      '   /   Spires ' +
      data[21].toFixed(2) +
      '   /   Fine cut ' +
      data[31].toFixed(2) +
      '   /   Normals ' +
      data[22].toFixed(2) +
      '.',
    'Gold rises. Blue falls. Dark faces stay nearly still. This view hides the grains.',
    'Color marks the facing direction at each point. This view hides the grains.',
    'Neutral light and shadow make tiny cuts visible. This view hides the grains.',
  ][opts.mode];
  $('readout').textContent = description;
  if (!player.paused) schedule();
}
function controlState() {
  for (let [k, , , , step] of ranges) {
    $(k).value = opts[k];
    $(k + 'Val').textContent = opts[k].toFixed(step < 0.01 ? 3 : 2);
  }
  $('camera').selectedIndex = opts.cam;
  $('pass').selectedIndex = opts.mode;
  for (let b of $('presets').children) b.setAttribute('aria-pressed', b.textContent === name);
  $('sound').setAttribute('aria-pressed', !opts.manual);
  $('hand').setAttribute('aria-pressed', opts.manual);
  $('how').textContent = opts.manual
    ? 'The sliders hold the shape. Grains still follow attacks in the sound.'
    : 'The music moves the surface. The sliders set how far it can go.';
  schedule();
}
function choose(i) {
  if (gallery) {
    const fallback = ['original', 'fold', 'spires', 'normals', 'fine', 'grains', 'together', 'shore'];
    $('still').src = stills['./stills/' + fallback[i] + '.jpg'];
    for (let [j, b] of [...$('presets').children].entries()) b.setAttribute('aria-pressed', i === j);
    $('desc').textContent =
      takes[i][0] +
      '  /  Captured frame. Live view unavailable. Check the map submodule and WebGL 2 support, then reload.';
    return;
  }
  const [label, controls, desc] = takes[i];
  name = label;
  opts = { ...defaults, cam: opts.cam, ...controls };
  if (i === 7) {
    home();
    if (player.paused && original && (current < 4.78 || current > 5.65)) hold(5.125);
    if (player.paused && demo && (current < 9.06 || current > 9.93)) hold(9.5);
  }
  let note = desc;
  if (i >= 6 && !original) {
    if (demo)
      note =
        i === 6
          ? 'Hold 8.75 s and switch to Original to compare the same ridge. At 9.19 s watch the bright grains turn downhill.'
          : 'In Valley, compare Together and Shore at 9.5 s. Two arcs travel out from the bank.';
    else
      note =
        i === 6
          ? 'Pause at the start of a loud note. Compare Original and Together at that instant.'
          : 'Follow one group of gold grains down the slope. The leading edge reaches the lake about 1.4 seconds after a strong attack.';
  }
  $('desc').textContent = note;
  controlState();
}
function setCustom() {
  name = '';
  $('desc').textContent =
    'Compare the same passage with a different setting. Select Together to restore the measured performance.';
  controlState();
}
function button(parent, label, callback) {
  let b = document.createElement('button');
  b.textContent = label;
  b.onclick = callback;
  $(parent).append(b);
}
for (let i = 0; i < takes.length; i++) button('presets', takes[i][0], () => choose(i));
for (let [key, title, min, max, step] of ranges) {
  let label = document.createElement('label');
  label.htmlFor = key;
  label.innerHTML =
    title +
    '<output id="' +
    key +
    'Val" for="' +
    key +
    '"></output><input type="range" id="' +
    key +
    '" min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    step +
    '">';
  $('sliders').append(label);
  $(key).oninput = () => {
    opts[key] = Number($(key).value);
    setCustom();
  };
}
function home() {
  yaw = tilt = 0;
  zoom = 1;
}
$('hand').onclick = () => {
  opts.manual = true;
  setCustom();
};
$('sound').onclick = () => {
  opts.manual = false;
  setCustom();
};
$('camera').onchange = (e) => {
  opts.cam = e.target.selectedIndex;
  home();
  schedule();
};
$('pass').onchange = (e) => {
  opts.mode = e.target.selectedIndex;
  schedule();
};
$('reset').onclick = () => {
  home();
  opts.cam = 1;
  choose(6);
  hold(opening);
};
function scrubable() {
  return player.readyState >= 1 && Number.isFinite(player.duration);
}
function hold(t) {
  player.pause();
  current = clampTo(t, 0, duration);
  if (scrubable()) player.currentTime = current;
  schedule();
}
function markers() {
  const holder = $('moments');
  holder.replaceChildren(holder.firstElementChild);
  for (const time of cues) button('moments', Number(time.toFixed(3)) + ' s', () => hold(time));
}
async function measure(mono) {
  const worker = new Worker(new URL('./measure.worker.mjs', import.meta.url), { type: 'module' });
  try {
    return await new Promise((resolve, reject) => {
      worker.onmessage = (e) => resolve(e.data);
      worker.onerror = (e) => reject(new Error(e.message));
      worker.postMessage(mono, [mono.buffer]);
    });
  } finally {
    worker.terminate();
  }
}
async function assign(file, mono, title, isDemo) {
  const track = await measure(mono);
  const next = URL.createObjectURL(file);
  if (url) URL.revokeObjectURL(url);
  url = next;
  sample = sampler(track);
  duration = track.duration;
  demo = isDemo;
  // Recognize the reference excerpt by its measured timing so it can be loaded under any filename.
  original =
    !demo &&
    Math.abs(duration - 18) < 0.01 &&
    [0.425, 2.095, 3.759, 5.428].every((t, i) => Math.abs(track.onset[i]?.time - t) < 0.02);
  opening = demo ? 8.75 : original ? 4.51 : 0;
  if (demo) cues = [0, 0.505, 1.2, 4, 8.75, 8.9, 9.19, 9.5, 9.6];
  else if (original) cues = [0, 2.5, 4.015, 4.51, 4.78, 5.125, 5.36, 8.75, 11.0];
  else {
    const times = track.onset.map((e) => e.time).filter((t) => t + 1.52 < duration);
    const beats = times.length > 2 ? [times[0], times[Math.floor(times.length / 2)]] : times;
    cues = beats.length
      ? [...new Set([0, ...beats.flatMap((t) => [t, t + 0.75, t + 1.52])])].sort((a, b) => a - b)
      : [0, 0.25, 0.5, 0.75].map((q) => duration * q);
  }
  current = opening;
  seek.max = duration;
  $('take').textContent = title;
  $('take').title = title;
  player.onloadedmetadata = () => {
    if (scrubable()) player.currentTime = current;
  };
  player.src = url;
  player.load();
  home();
  opts.cam = 1;
  markers();
  choose(6);
}
function busy(message) {
  for (const id of ['demo', 'listen', 'load', 'cursor', 'reset']) $(id).disabled = !!message;
  showMessage(message);
}
async function loadDemo() {
  player.pause();
  busy('Measuring Moraine…');
  try {
    const { file, mono } = demoAudio();
    await assign(file, mono, 'Moraine', true);
  } finally {
    busy('');
  }
}
$('demo').onclick = () =>
  loadDemo().catch((err) => {
    console.error(err);
    $('desc').textContent = 'Could not open the demo. The previous track is still loaded.';
  });
$('listen').onclick = async () => {
  if (!player.paused) {
    current = player.currentTime;
    player.pause();
    return;
  }
  if (current >= duration - 0.01) current = 0;
  try {
    player.currentTime = current;
    await player.play();
  } catch (err) {
    $('desc').textContent = 'Playback failed. Choose a local WAV or MP3 file.';
  }
};
player.onplay = () => {
  $('listen').textContent = 'Pause';
  schedule();
};
player.onpause = () => {
  $('listen').textContent = 'Play';
  schedule();
};
player.onended = () => {
  current = duration;
  schedule();
};
seek.oninput = () => hold(+seek.value);
$('load').onclick = () => $('file').click();
$('file').onchange = async () => {
  let file = $('file').files[0];
  if (!file) return;
  $('file').value = '';
  player.pause();
  busy('Measuring the new track…');
  try {
    const ac = new OfflineAudioContext(1, 1, 48000);
    const data = await ac.decodeAudioData(await file.arrayBuffer());
    const m = new Float32Array(data.length);
    for (let ch = 0; ch < data.numberOfChannels; ch++) {
      let a = data.getChannelData(ch);
      for (let n = 0; n < a.length; n++) m[n] += a[n] / data.numberOfChannels;
    }
    if (m.length < 4800) throw Error('short');
    await assign(file, m, file.name, false);
  } catch (e) {
    console.error(e);
    $('desc').textContent =
      'Could not load that track. Try a WAV or MP3. The previous track is still loaded.';
  } finally {
    busy('');
  }
};
function full() {
  let on = document.body.classList.toggle('cinema');
  $('hide').textContent = on ? 'Exit view' : 'Full view';
  schedule();
}
$('hide').onclick = full;
window.addEventListener('keydown', (e) => {
  if (gallery || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (e.key.toLowerCase() === 'h' || (e.key === 'Escape' && document.body.classList.contains('cinema')))
    full();
  if (
    e.code === 'Space' &&
    (!e.target.closest('button,select,input') || document.body.classList.contains('cinema'))
  ) {
    e.preventDefault();
    $('listen').click();
  }
});
canvas.onpointerdown = (e) => {
  drag = [e.clientX, e.clientY, yaw, tilt];
  canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove = (e) => {
  if (drag) {
    yaw = clampTo(drag[2] - (e.clientX - drag[0]) * 0.0016, -0.38, 0.34);
    tilt = clampTo(drag[3] + (e.clientY - drag[1]) * 0.0003, -0.045, 0.075);
    schedule();
  }
};
canvas.onlostpointercapture = () => (drag = null);
canvas.onwheel = (e) => {
  e.preventDefault();
  zoom = clampTo(zoom * Math.exp(0.00055 * e.deltaY), 0.55, 1.24);
  schedule();
};
canvas.ondblclick = () => {
  home();
  schedule();
};
new ResizeObserver(schedule).observe(canvas);
async function start() {
  busy('Opening the Alpine maps…');
  try {
    draw = await renderer(canvas, showMessage);
    await loadDemo();
    paintScreen();
  } catch (err) {
    console.error(err);
    gallery = true;
    draw = null;
    showMessage('');
    for (let id of ['screenGL', 'hide', 'camera', 'pass', 'load', 'demo', 'moments', 'reset'])
      $(id).hidden = true;
    for (let el of document.querySelectorAll('aside,section,footer span:first-child')) el.hidden = true;
    $('deck').style.display = 'block';
    $('still').hidden = false;
    $('take').textContent = 'Still comparisons';
    choose(6);
  }
}
start();
