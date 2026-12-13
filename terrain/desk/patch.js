// A patch is entirely numeric except its name and the three routes.
// Keep base values independent from modulation so a held note can be edited.
export const controls = {
  center: ['Elevation', 0, 1, .005], width: ['Half-width', .01, 1, .005],
  feather: ['Feather', .005, .3, .005], step: ['Sample step', .5, 6, .1],
  edge: ['Edge gain', 0, 3, .01], cutoff: ['Black level', 0, .7, .005],
  gamma: ['Gamma', .3, 3, .01], contrast: ['Contrast', .5, 3, .01],
  radius: ['Kernel radius', .5, 10, .1], bias: ['Horizontal bias', -1, 1, .01],
  threshold: ['Peak floor', 0, .9, .005], drive: ['Excitation', 0, 1, .01],
  memory: ['Trace mix', 0, 1, .01], half: ['Half-life (s)', .1, 5, .1],
  spread: ['Diffusion', 0, 1, .01], flow: ['Travel (px/s)', -55, 55, 1],
  lift: ['Rise / cut', -1, 1, .01], gloss: ['Wet polish', 0, 1, .01],
  emboss: ['Emboss', -1, 1, .01], shift: ['Pigment (px)', -24, 24, .5],
  tangent: ['Along contour', 0, 1, .01], glow: ['Amber light', 0, 1, .01],
  old: ['03.1 response', 0, 1, .01]
};
export const orders = ['Level → kernel', 'Kernel → level', 'Diffuse edges', 'Window only'];
export const sources = ['Elevation', 'Wear', 'Deposit', 'Flow', 'Fine relief'];
export const taps = ['Output', 'Height', 'Edge I', 'First level', 'Kernel', 'Edge II', 'After floor', 'Window', 'Memory', 'Lift ±', 'Roughness'];
export const signals = ['Off', 'Bass · weight', 'Bass · attack', 'Mids · weight', 'Mids · tail',
  'Highs · attack', 'Highs · light', 'Spectral center', ...Array.from({length:8},(_,i)=>'Voice '+(i+1))];
export const destinations = ['center','width','step','edge','cutoff','gamma','radius','threshold','drive','lift','gloss','emboss','shift','glow','flow'];
const base = {
  center: .43, width: .23, feather: .08, step: 1.5, edge: 1.15,
  cutoff: .07, gamma: 1.24, contrast: 1.18, radius: 2, bias: .32, threshold: .12,
  drive: .82, memory: 0, half: 1.2, spread: .26, flow: 8, lift: .24, gloss: .4,
  emboss: .32, shift: 0, tangent: 0, glow: .24, old: 0, order: 0, source: 0
};
// [source, destination, signed fraction of the slider's full travel]
export const patches = [
  ['Rocky Mountain', 'Sweep Black level. Watch a spur split from its neighbor. Swap the middle two stages.', {},
    [[1,'radius',.2],[3,'cutoff',.27],[5,'emboss',.26]]],
  ['Snowline', 'Sweep Elevation through the saddle. Narrow the window until two islands of light meet.',
    {order:3,width:.03,center:.38,feather:.016,glow:.48,lift:.15,gloss:.18,emboss:.17},
    [[7,'center',.34],[3,'width',.06],[6,'glow',.4]]],
  ['Wet stone', 'Orbit a bright face. Move Peak floor through the highlights. The silhouette stays fixed.',
    {width:.8,threshold:.16,gloss:1,drive:1,emboss:.45,lift:0,glow:0,order:2},
    [[4,'threshold',.42],[6,'emboss',.21],[1,'radius',.22]]],
  ['Pigment tide', 'Follow a fleck of satellite color. Crossfade from downhill to along the contour.',
    {order:3,width:.29,shift:7,emboss:0,gloss:0,lift:0,glow:0,tangent:.88},
    [[3,'shift',-.29],[1,'center',.23],[6,'width',-.17]]],
  ['Afterimage', 'Tap Strike, then follow the trace downhill. Freeze it or clear it. Play for bass attacks.',
    {width:.78,drive:0,memory:1,half:1.7,flow:22,spread:.38,gloss:.8,glow:.78,lift:.15,threshold:.09},
    [[2,'drive',1],[4,'flow',-.12],[6,'radius',.17]]]
];

export function preset(id) {
  const [, , changes, routes] = patches[id];
  return {id, ...base, ...changes, routes:routes.map(r=>r.slice()), audio:true};
}

const clamp = (v,lo,hi) => Math.max(lo,Math.min(hi,v));
export function restore(raw) {
  if (!Number.isInteger(raw?.id) || !patches[raw.id]) throw Error('Unknown patch');
  const p = preset(raw.id);
  for (const [k,[,lo,hi]] of Object.entries(controls)) {
    if (!Number.isFinite(raw[k])) throw Error('Invalid control');
    p[k] = clamp(raw[k],lo,hi);
  }
  for (const [k,opts] of [['source',sources],['order',orders]]) {
    if (!Number.isInteger(raw[k]) || !opts[raw[k]]) throw Error('Invalid operator');
    p[k] = raw[k];
  }
  if (!Array.isArray(raw.routes) || raw.routes.length !== 3) throw Error('Invalid routes');
  p.routes = raw.routes.map(([s,k,a])=>{
    if (!Number.isInteger(s) || !signals[s] || !destinations.includes(k) || !Number.isFinite(a))
      throw Error('Invalid route');
    return [s,k,clamp(a,-1,1)];
  });
  p.audio = raw.audio === true;
  return p;
}

export function readSignals(row) {
  const voice = (v,c=0)=>row[4*v+c] || 0;
  const peak = (a,b,c)=>{let p=0;for(let j=a;j<=b;j++)p=Math.max(p,voice(j,c));return p;};
  let weight=0, moment=0;
  for(let i=0;i<32;i++){
    const e=voice(i+8,2)**2;
    weight+=e; moment+=e*i/31;
  }
  // An activity-weighted center of log bands. Fade to zero over silence.
  return [0,peak(0,1,0),peak(0,1,1),peak(2,4,0),peak(2,4,3),peak(5,7,1),peak(5,7,2),
    moment/Math.max(.15,weight), ...Array.from({length:8},(_,i)=>voice(i))];
}

export function perform(p,signals) {
  const v={...p};
  if (p.audio) for(const [s,k,a] of p.routes) {
    const [,lo,hi]=controls[k];
    v[k]+=signals[s]*a*(hi-lo);
  }
  for(const [k,[,lo,hi]] of Object.entries(controls)) v[k]=clamp(v[k],lo,hi);
  return v;
}
