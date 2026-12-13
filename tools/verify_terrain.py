"""Studies 03 / 03.1 • run against npm run dev, with its optional local probe enabled.

Use a real browser audio graph and read back the GPU map before shading.
Only the final scene is hidden during the tone checks to keep SwiftShader fast.
"""
import io
import json
import os
import sys
import wave
import zipfile

import numpy as np
from playwright.sync_api import sync_playwright


def tone(hz):
    sr = 48000
    t = np.arange(sr * 4) / sr
    samples = (np.sin(t * 2 * np.pi * hz) * 8000).astype('<i2')
    buf = io.BytesIO()
    with wave.open(buf, 'wb') as wav:
        wav.setparams((1, 2, sr, 0, 'NONE', 'NONE'))
        wav.writeframes(samples.tobytes())
    return dict(name='tone.wav', mimeType='audio/wav', buffer=buf.getvalue())


def terrain_zip():
    meta = dict(name='Test ridge', generator='terrabanana', worldSizeMetres=10000,
                heightRangeMetres=1800, height=dict(size=256, rawByteOrder='little-endian'))
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as archive:
        archive.writestr('terrain.json', json.dumps(meta))
        archive.writestr('height.r16', np.arange(256**2, dtype='<u2').tobytes())
    return dict(name='ridge.zip', mimeType='application/zip', buffer=buf.getvalue())


def peaks(page):
    # Drop sign bits to compare absolute displacement in IEEE half floats.
    raw = page.evaluate("""async () => {
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
        const { viewer, relief } = window.__ag;
        const n = relief.target.width;
        const data = new Uint16Array(n * n * 4);
        viewer.renderer.readRenderTargetPixels(relief.target, 0, 0, n, n, data);
        const peaks = [0, 0, 0, 0];
        for (let i = 0; i < data.length; i++) peaks[i % 4] = Math.max(peaks[i % 4], data[i] & 32767);
        if (viewer.renderer.getContext().getError()) throw Error('WebGL readback failed');
        return peaks;
    }""")
    return np.array(raw, dtype=np.uint16).view(np.float16).astype(float)


def verify(page, url):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
    page.goto(url.rstrip('/') + '/?classic&probe')
    page.wait_for_function('window.__ag && !document.querySelector("#play").disabled', timeout=90000)
    assert not peaks(page).any()
    page.evaluate('window.__ag.viewer.scene.visible = false')
    for index, hz in enumerate([94, 700, 6000, 0]):
        page.set_input_files('#file', tone(hz))
        page.wait_for_function('__ag.sound.playing && __ag.sound.listener.ready && __ag.sound.position > 0.8')
        page.click('#play')
        for model in (0, 1, 2):
            page.click(f'[data-model="{model}"]')
            levels = page.evaluate('Array.from(__ag.sound.' + ('levels' if model == 0 else 'listener.meters') + ')')
            values = peaks(page)
            print(model, hz, 'Hz', 'meters', np.round(levels, 3), 'GPU [bass, mids, highs, |rise|]', values.round(4))
            assert np.isfinite(values).all()
            if hz:
                assert np.argmax(levels) == index and levels[index] > .1
                assert np.argmax(values[:3]) == index and values[3] > .001
            else:
                assert not any(levels) and not values.any()
        page.evaluate('document.getElementById("strength").value=0;__ag.invalidate()')
        assert not peaks(page).any()
        page.evaluate('document.getElementById("strength").value=100;__ag.invalidate()')
    page.set_input_files('#file', tone(94))
    page.wait_for_function('__ag.sound.playing && __ag.sound.listener.ready && __ag.sound.position > 0.8')
    page.click('#play')
    page.click('#clear')
    assert not peaks(page).any()
    page.click('#paint')
    assert peaks(page)[0] > .001
    page.click('#undo')
    assert not peaks(page).any()
    page.click('#reset')
    assert peaks(page)[0] > .001
    page.keyboard.press('h')
    assert not page.is_visible('aside')
    page.keyboard.press('Escape')
    assert page.is_visible('aside')
    page.click('#light')
    page.click('[data-view=original]')
    assert page.evaluate('__ag.viewer.uniforms.soundOn.value') == 0
    page.click('[data-view=live]')
    assert not page.evaluate('__ag.viewer.uniforms.dusk.value')
    for terrain in ['highland-valley', 'desert-canyons', 'volcanic-island', 'alpine-valley']:
        page.select_option('#sample', terrain)
        page.wait_for_function('!document.querySelector("#sample").disabled', timeout=90000)
        assert page.input_value('#sample') == terrain
    page.set_input_files('#archive', terrain_zip())
    page.wait_for_function('!document.querySelector("#sample").disabled')
    assert page.input_value('#sample') == 'imported'
    assert abs(page.evaluate('__ag.viewer.terrain.height[1024*512]') - .5) < .01
    assert not errors, errors
    print('Passed tones, silence, paint, undo, reset, four samples and R16 import.')


if __name__ == '__main__':
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv('AG_CHROME'),
            args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        verify(browser.new_page(viewport={'width': 480, 'height': 720}),
               sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:5173')
        browser.close()
