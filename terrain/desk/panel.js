import {controls, orders, sources, taps, signals, destinations, patches, preset, restore,
  readSignals, perform} from './patch.js';
import { FixedClock } from '../../src/clock.js';

const $=id=>document.getElementById(id);
const viewButton=id=>document.querySelector('[data-view="'+id+'"]');
const pressed=(node,state)=>node.setAttribute('aria-pressed',String(state));
const options=list=>list.map((v,i)=>`<option value="${i}">${v}</option>`).join('');
const select=(id,title,list)=>`<label class="choice">${title}<select id="${id}">${options(list)}</select></label>`;
const output=(x,step)=>x.toFixed(step>=1 ? 0 : step>=.1 ? 1 : step>=.01 ? 2 : 3);
const slider=k=>{
  const [label,min,max,step]=controls[k];
  return `<label class="fader" title="Double-click the slider to restore its patch value">
    <span>${label}</span><input type="range" id="op-${k}" min="${min}" max="${max}" step="${step}">
    <output for="op-${k}" id="read-${k}"></output></label>`;
};
const group=(title,body,open=false)=>`<details ${open?'open':''}><summary>${title}</summary><div>${body}</div></details>`;
const sliders=keys=>keys.split(' ').map(slider).join('');
const route=i=>`<div class="connection">
  <select id="from${i}" aria-label="Source ${i+1}">${options(signals)}</select><span>→</span>
  <select id="to${i}" aria-label="Destination ${i+1}">${options(destinations.map(k=>controls[k][0]))}</select>
  <meter id="env${i}" min="0" max="1" aria-label="Input ${i+1}"></meter>
  <input id="depth${i}" type="range" min="-1" max="1" step=".01" aria-label="Depth ${i+1}">
  <output id="amt${i}"></output></div>`;

const markup=`
  <div class="patchbar"><select id="patch" aria-label="Starting patch">${options(patches.map(p=>p[0]))}</select>
    <button id="revert">Reset</button></div>
  <p id="cue"></p>
  <div class="kicker"><small id="route-state">Manual until play</small><small id="range-state">32 bands</small></div>
  <div class="patchbar actions"><button id="mod">Audio routes</button>
    <button id="strike" title="Stamp one frame into memory">Strike</button>
    <button id="freeze" title="Hold the memory buffer">Freeze</button>
    <button id="empty" title="Clear visual memory">Clear</button></div>
  <div id="cue-tools" hidden>
    <label class="fader"><span>Hold at (s)</span><input type="range" min="0" max="16" step=".01" id="playhead"><output id="seconds" for="playhead">0.00</output></label>
    <div class="patchbar" id="demo-cues"><button data-cue="8.90">8.90</button><button data-cue="9.19">9.19</button><button data-cue="9.60">9.60</button></div>
    <p>Seeking pauses playback and clears visual memory.</p>
  </div>
  <section class="readers"><small id="mix-hint"></small>
    <div class="patchbar"><button id="solo">Inspect</button>
      <select id="tap" aria-label="Inspect a stage">${options(taps)}</select></div>
    <p id="stage-note"></p>
  </section>
  ${group('01　Contour',sliders('center width feather drive'),true)}
  ${group('02　Rocky Mountain',select('src-map','Source',sources)+select('order','Order',orders)+
    '<small id="chain"></small>'+sliders('step edge cutoff contrast gamma radius bias threshold'),true)}
  ${group('03　Surface',sliders('lift gloss emboss shift tangent glow old')+
    '<p>Zero along contour sends pigment and traces downhill. Pigment needs satellite color.</p>')}
  ${group('04　Visual memory',sliders('memory half spread flow')+
    '<div class="patchbar"><button id="advance">Step 1/60 s</button><span id="clock-note"></span></div><p>Strike sends one full stamp and opens Trace mix. A held trace can still be stepped.</p>')}
  ${group('05　Audio routes','<p>Play a track. The thumb is the base and the number follows the result. Depth is a signed fraction of the range.</p>'+[0,1,2].map(route).join(''))}
  ${group('06　Sample a pixel',`<p>Click the height map, then look for the white ring in Inspect. Pause for a precise reading.</p>
    <div class="reading"><canvas width="144" height="144" tabindex="0" aria-label="Height map. Use arrows to move the probe." id="probe"></canvas>
    <div id="values"></div></div><button id="unpin">Remove ring</button>`)}
  <div class="patchbar saves"><button id="save">Save patch</button><button id="load">Load patch</button>
    <button id="still" disabled title="Save the canvas without the interface, including a pin if visible">Still PNG</button></div>
  <p>Patch files hold controls and routes. Audio, paint, camera and live memory stay here.</p>`;

const notes=[
  'The active mask before Mix. Teal is weak and gold is strong.',
  'Rest height, before any musical displacement.',
  'Local differences in the chosen source.',
  'Black level, contrast and gamma shape the first differences.',
  'Nine weighted taps. Bias shifts emphasis between axes.',
  'Change in slope after both middle stages.',
  'Surviving peaks before the elevation window and water mask.',
  'Elevation selection with feathered edges.',
  'Previous stamps after transport, diffusion and decay.',
  'Amber rises and blue cuts. Includes the 03.1 blend.',
  'White is matte. Dark is smooth. Water keeps its own finish.'
];
export function createPanel({viewer,sound,relief,invalidate,showStatus}){
  const root=$('desk');
  root.innerHTML=markup;
  const clock=new FixedClock();
  let active=true, p=preset(0), frozen=false, mode='live', tap=0;
  let hit=false, step=false, remaining=0, last=0, pinned=null, pending=false;
  let map, nextRead=0, hasColor=true, capture=false;
  const canvas=$('probe'), ctx=canvas.getContext('2d');
  const groups=root.querySelectorAll('details');
  const faders=Object.keys(controls).map(k=>[k,$('op-'+k),$('read-'+k)]);
  const ring=viewer.uniforms.brush.value;
  function stop(){remaining=0; pending=true; clock.reset();}
  function clear(){
    stop(); hit=step=false;
    relief.desk.reset();
    invalidate();
  }
  function redraw(){
    pending=true;
    if(active && mode==='original') viewButton('live').click();
    invalidate();
  }
  function refresh(){
    $('patch').value=p.id;
    $('cue').textContent=patches[p.id][1];
    $('order').value=p.order;
    $('src-map').value=p.source;
    $('chain').textContent=[
      'Edge I → level → kernel → Edge II → floor',
      'Edge I → kernel → level → Edge II → floor',
      'Edge I → level → kernel → floor',
      'Elevation window · edge stages bypassed'
    ][p.order];
    $('src-map').disabled=p.order===3;
    for(const [k,range] of faders){
      range.value=p[k];
      range.disabled=(p.order===3 && groups[1].contains(range)) || (k==='shift' && !hasColor);
    }
    pressed($('mod'),p.audio);
    $('mod').textContent=p.audio?'Routed':'Manual';
    $('mod').title='Toggle modulation only. Playback stays on.';
    pressed($('freeze'),frozen);
    $('freeze').textContent=frozen?'Frozen':'Freeze';
    for(const [i,[s,k,a]] of p.routes.entries()){
      $('from'+i).value=s;
      $('to'+i).value=destinations.indexOf(k);
      $('depth'+i).value=a;
      $('amt'+i).value=Math.round(a*100)+'%';
    }
    pending=true;
    invalidate();
  }
  function choose(next){
    p=next; frozen=false;
    clear(); refresh();
    const shown=[[0,1],[0],[1,2],[0,2],[3,4]][p.id];
    groups.forEach((g,i)=>{g.open=shown.includes(i);});
    if(mode!=='live') viewButton('live').click();
    tap=0; $('tap').value=0; view('live');
    $('unpin').click();
  }
  function view(value){
    mode=value;
    pressed($('solo'),mode==='delta');
    $('solo').textContent=mode==='delta'?'Return':'Inspect';
    $('stage-note').textContent=mode==='original'?'Dry comparison. Edit a control to return.':notes[tap];
    if(active) viewButton('delta').textContent=mode==='delta'?taps[tap]:'Inspect';
    $('mix-hint').textContent=mode==='delta'?'Tap selector changes this view':'Select a stage to inspect';
    if(active) ring.set(-1,-1,0);
    if(active && mode==='delta' && pinned) ring.set(...pinned,.009);
    invalidate();
  }
  function mount(classic){
    active=!classic;
    root.hidden=classic; $('legacy').hidden=active;
    pressed($('studio'),active); pressed($('classic'),classic);
    document.querySelector('h1').textContent=active?'Performing the Heightfield':'Spectral Geology';
    document.querySelector('.eyebrow').textContent='Audio Geology　/　'+(active?'04':'03.1');
    $('master').textContent=active?'Mix':'Relief';
    viewButton('original').textContent=active?'Dry':'Original';
    viewButton('live').textContent=active?'Perform':'Reactive';
    viewButton('delta').textContent=active?'Inspect':'Sound only';
    ring.set(-1,-1,0);
    stop(); viewButton('live').click();
    refresh();
  }
  $('classic').onclick=()=>mount(true);
  $('studio').onclick=()=>mount(false);
  $('patch').onchange=e=>choose(preset(+e.target.value));
  $('revert').onclick=()=>choose(preset(p.id));
  $('order').onchange=e=>{p.order=+e.target.value; refresh(); redraw();};
  $('src-map').onchange=e=>{p.source=+e.target.value;refresh();redraw();};
  $('mod').onclick=()=>{p.audio=!p.audio;refresh();redraw();};
  $('tap').onchange=e=>{tap=+e.target.value;viewButton('delta').click();};
  $('solo').onclick=()=>viewButton(mode==='delta'?'live':'delta').click();
  $('freeze').onclick=()=>{frozen=!frozen;last=performance.now();refresh();};
  $('empty').onclick=clear;
  $('advance').onclick=()=>{frozen=true;step=true;refresh();redraw();};
  $('strike').onclick=()=>{
    if(!p.memory) p.memory=1;
    hit=true; remaining=Math.ceil(60*p.half*12); clock.reset(); last=performance.now();
    refresh(); redraw();
  };
  for(const [k,range] of faders) {
    range.oninput=()=>{p[k]=+range.value;redraw();};
    range.ondblclick=()=>{range.value=preset(p.id)[k];range.oninput();};
  }
  for(let i=0;i<3;i++){
    const change=()=>{
      p.routes[i]=[+$('from'+i).value,destinations[+$('to'+i).value],+$('depth'+i).value];
      $('amt'+i).value=Math.round(p.routes[i][2]*100)+'%';
      redraw();
    };
    $('from'+i).onchange=$('to'+i).onchange=$('depth'+i).oninput=change;
  }
  function download(data,name){
    const a=document.createElement('a');
    a.href=URL.createObjectURL(data);
    a.download=name;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  }
  $('still').onclick=()=>{capture=true; invalidate();};
  function afterRender(){
    if(!capture) return;
    capture=false;
    const id='AG04-'+p.id+'-'+(mode==='delta'?'stage-'+tap:mode)+'-'+Date.now();
    viewer.renderer.domElement.toBlob(blob=>{
      if(blob) download(blob,id+'.png');
      else showStatus('Could not capture this frame.');
    },'image/png');
  }
  $('save').onclick=()=>{
    const data={format:'AG04.1',patch:p,mix:+$('strength').value,
      cue:{terrain:$('sample').value,time:sound.position,evening:viewer.uniforms.dusk.value,
        view:mode, stage:taps[tap], frozen, camera:viewer.camera.position.toArray(),target:viewer.controls.target.toArray()}};
    download(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),
      'AG04-'+patches[p.id][0].replaceAll(' ','-')+'-'+Date.now()+'.json');
  };
  $('load').onclick=()=>$('patchfile').click();
  $('patchfile').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';
    if(!file)return;
    try{
      if(file.size>65536)throw Error();
      const raw=JSON.parse(await file.text());
      if(raw.format!=='AG04.1' || !Number.isFinite(raw.mix))throw Error();
      choose(restore(raw.patch));$('strength').value=raw.mix;$('strength').oninput();
      showStatus('');
    } catch {showStatus('Choose a Study 04 patch JSON. Your current controls are unchanged.');}
  };
  function land(t){
    $('still').disabled=false;
    const n=canvas.width;
    map=ctx.createImageData(n,n);
    for(let i=0;i<n*n;i++){
      const x=Math.floor((i%n+.5)*t.n/n), y=Math.floor((Math.floor(i/n)+.5)*t.n/n);
      const z=t.height[y*t.n+x];
      map.data.set([18+218*z,33+194*z,55+150*z,255],4*i);
    }
    $('unpin').click(); clear();
    hasColor=!!t.satellite;
    $('op-shift').title=t.satellite?'Move pigment in 512-grid pixels':'No satellite image on this terrain';
    $('op-shift').disabled=!t.satellite;
  }
  function pin(x,y){
    if(!map)return;
    pinned=[x,y].map(v=>(Math.max(0,Math.min(511,Math.floor(v*512)))+.5)/512);
    ctx.putImageData(map,0,0);ctx.strokeStyle='#ffb86b';ctx.lineWidth=2;ctx.beginPath();
    ctx.arc(pinned[0]*144,pinned[1]*144,4,0,2*Math.PI);ctx.stroke();
    pending=true;
    if(mode!=='delta')viewButton('delta').click();else view(mode);
  }
  canvas.onclick=e=>{const r=canvas.getBoundingClientRect();pin((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);};
  canvas.onkeydown=e=>{
    if(!e.key.startsWith('Arrow'))return;
    e.preventDefault();
    const [x,y]=pinned||[.5,.5], d=(e.shiftKey?8:1)/512;
    pin(x+d*((e.key==='ArrowRight')-(e.key==='ArrowLeft')),y+d*((e.key==='ArrowDown')-(e.key==='ArrowUp')));
  };
  $('unpin').onclick=()=>{
    pinned=null; ring.set(-1,-1,0);
    if(map)ctx.putImageData(map,0,0);
    $('values').textContent='Select a location';invalidate();
  };
  function sample(){
    const now=performance.now();
    if(!active || !pinned || !groups[5].open || (!pending && (sound.playing || remaining) && now<nextRead))return;
    const row=relief.desk.probe(...pinned);
    $('values').textContent=[1,2,3,4,5,6,7,8,0,9].map(i=>taps[i]+' '+row[i].toFixed(i===9?4:2)).join('\n');
    nextRead=now+200;pending=false;
  }
  groups[5].ontoggle=()=>{pending=true;invalidate();};
  function ticks(now,steps){
    if(!active || frozen)return 0;
    if(sound.playing){remaining=0;return steps;}
    if(!remaining)return 0;
    const count=clock.advance((now-last)/1000);
    remaining=Math.max(0,remaining-count);
    last=now; return count;
  }
  function frame(steps){
    if(!active)return null;
    if(sound.listener.ready && sound.duration){
      const t=sound.position.toFixed(2);
      $('playhead').value=t;
      if($('seconds').value!==t) $('seconds').value=t;
    }
    const input=readSignals(sound.listener.history);
    const values=perform(p,input);
    const modeLabel=!p.audio?'Modulation off':sound.playing?'Audio → controls':
      input.some(x=>x>0)?'Held audio → controls':'Ready · Play to route';
    if($('route-state').textContent!==modeLabel)$('route-state').textContent=modeLabel;
    for(const [k,,out] of faders){
      const str=output(values[k],controls[k][3]);
      if(out.value!==str) out.value=str;
    }
    for(let i=0;i<3;i++) $('env'+i).value=p.audio?input[p.routes[i][0]]:0;
    const state=frozen?'Held':sound.playing || remaining?'Writing':'Paused';
    if($('clock-note').textContent!==state)$('clock-note').textContent=state;
    const perf={p:values,tap,hit,steps:hit||step?Math.max(1,steps):steps};
    hit=step=false;
    return perf;
  }
  return {frame,ticks,view,mount,clear,stop,sample,land,afterRender,get active(){return active;},get patch(){return p;}};
}
