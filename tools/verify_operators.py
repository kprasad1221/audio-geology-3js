"""Run with Python Playwright against npm run dev on a WebGL 2 browser."""
import os
from playwright.sync_api import sync_playwright

def check(page):
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
    page.goto(os.getenv('AG_URL', 'http://127.0.0.1:5173').rstrip('/') + '/?probe')
    page.wait_for_function("window.__ag && !document.querySelector('#play').disabled", timeout=120000)
    page.set_default_timeout(20000)
    def pixels(kind='target'):
        return page.evaluate("""async key => {
          await new Promise(done => requestAnimationFrame(()=>requestAnimationFrame(done)));
          const {viewer, relief}=window.__ag;
          const t=key==='trace'?relief.desk.trace:relief.target;
          const data=new Uint16Array(t.width*t.height*4);
          viewer.renderer.readRenderTargetPixels(t,0,0,t.width,t.height,data);
          if(viewer.renderer.getContext().getError())throw Error('WebGL readback');
          let peak=0, sum=0;
          for(let i=key==='trace'?0:3;i<data.length;i+=4){
            const raw=data[i]&32767;
            if(raw>=31744)throw Error('Non-finite');
            peak=Math.max(raw,peak);sum+=raw;
          }
          return [peak,sum];
        }""",kind)
    assert pixels()[0] > 0
    page.select_option('#order','1')
    assert pixels()[0] > 0
    for i in (2,3):
        page.select_option('#patch',str(i))
        assert pixels()[0] == 0
    page.select_option('#patch','4')
    page.click('#freeze')
    page.click('#strike')
    a=pixels('trace')
    assert a[0] and a==pixels('trace')
    page.click('#advance')
    assert pixels('trace')!=a
    page.click('#empty')
    assert pixels('trace')[0]==0
    page.select_option('#patch','1')
    page.click('#play')
    page.wait_for_function('__ag.sound.listener.ready && __ag.sound.position>.5',timeout=90000)
    page.click('[data-cue="9.19"]')
    assert page.evaluate('!__ag.sound.playing && Math.abs(__ag.sound.position-9.19)<.001')
    assert not pixels('trace')[0]
    for tap in ('0','8','9','10'):
        page.select_option('#tap',tap)
        pixels()
    page.get_by_text('Sample a pixel',exact=False).first.click()
    page.click('#probe')
    page.wait_for_function("document.querySelector('#values').textContent.includes('Height')")
    with page.expect_download() as saved:
        page.click('#save')
    page.select_option('#patch','4')
    page.set_input_files('#patchfile',saved.value.path())
    page.wait_for_function('__ag.panel.patch.id===1')
    with page.expect_download() as still:
        page.click('#still')
    assert still.value.suggested_filename.endswith('.png')
    page.click('#classic')
    assert not page.is_visible('#desk')
    page.click('#studio')
    page.keyboard.press('h')
    assert not page.is_visible('aside')
    page.keyboard.press('Escape')
    for width,height in [(1280,800),(390,844)]:
        page.set_viewport_size(dict(width=width,height=height))
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors,errors

if __name__=='__main__':
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path=os.getenv('AG_CHROME'),
                            args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        check(b.new_page(viewport={'width':1100,'height':820}))
        b.close()
