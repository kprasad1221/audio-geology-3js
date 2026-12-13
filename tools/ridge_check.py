"""Compare signed lift on fixed Alpine ridge texels with a local recording.

Start Vite, then run python tools/ridge_check.py recording.wav 0 5.
Coordinates are chosen by the untouched height map before any audio is read.
"""
import os
import sys
from pathlib import Path
import numpy as np
from playwright.sync_api import sync_playwright

PICK = """async () => {
  const { decompose } = await import('/geology.js');
  const { viewer } = __ag;
  const t = viewer.terrain, rock = decompose(t);
  const sites = [];
  // Pick projecting rock above 70% elevation, at least 32 grid cells apart.
  for (let i = 0; i < 512*512; i++) {
    const x = i%512, y = Math.floor(i/512);
    if (x<12 || y<12 || x>=500 || y>=500) continue;
    if (t.height[2*x+2*y*t.n]>.70 && rock[4*i+2]>.008) sites.push(i);
  }
  sites.sort((a,b)=>rock[4*b+2]-rock[4*a+2]);
  const chosen = [];
  for (const i of sites) {
    const x=i%512, y=Math.floor(i/512);
    if (chosen.every(([u,v])=>Math.hypot(x-u,y-v)>=32)) chosen.push([x,y]);
    if (chosen.length===10) break;
  }
  viewer.scene.visible=false;
  return chosen;
}"""

SAMPLE = """({sites,times,model}) => {
  const {viewer, sound, relief, drawTerrain} = __ag;
  document.querySelector('[data-model="'+model+'"]').click();
  document.getElementById('strength').value = '78';
  const raw = new Uint16Array(512*512*4);
  return times.map(t => {
    sound.listener.readAt(t);
    drawTerrain();
    viewer.renderer.readRenderTargetPixels(relief.target,0,0,512,512,raw);
    if (viewer.renderer.getContext().getError()) throw Error('WebGL readback failed');
    return sites.map(([x,y])=>raw[4*(x+512*y)+3]);
  });
}"""

def run(page, audio, start, end):
    page.goto(os.getenv('AG_URL', 'http://127.0.0.1:5173') + '/?classic&probe')
    page.wait_for_function('window.__ag && !document.querySelector("#play").disabled', timeout=90000)
    sites = page.evaluate(PICK)
    print('Grid positions', sites)
    page.set_input_files('#file', str(Path(audio).resolve()))
    page.wait_for_function('__ag.sound.listener.ready && __ag.sound.playing', timeout=90000)
    page.click('#play')
    assert 0 <= start < end <= page.evaluate('__ag.sound.duration')
    times = np.arange(start, end, 1/12).tolist()
    print(len(times), 'samples at 12 Hz · context rate',
          page.evaluate('(new AudioContext()).sampleRate'), 'Hz')
    for model, name in [(1, 'Landforms'), (2, 'Spectral')]:
        raw = page.evaluate(SAMPLE, dict(sites=sites, times=times, model=model))
        lift = np.asarray(raw, dtype=np.uint16).view(np.float16).astype(float)
        assert np.isfinite(lift).all()
        keep = lift.std(axis=0) > 1e-6
        print(name, 'active sites', sum(keep), 'of', len(sites))
        if sum(keep) < 2:
            print('Insufficient treble variation in this passage.')
            continue
        r = np.corrcoef(lift[:, keep].T)
        pairs = r[np.triu_indices_from(r, 1)]
        print('Pairwise r, min/median/max', np.percentile(pairs, [0,50,100]).round(4),
              'median peak-to-peak lift', round(np.median(np.ptp(lift[:, keep],axis=0)),5))

if __name__ == '__main__':
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.getenv('AG_CHROME'),
              args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        run(b.new_page(viewport={'width':480,'height':720}), sys.argv[1],
            float(sys.argv[2]),float(sys.argv[3]))
        b.close()
