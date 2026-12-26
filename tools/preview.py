"""Capture the actual offline demo, including the WebGL fallback poster."""
import argparse
import base64
from datetime import datetime, timezone
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parents[1]
chrome = Path(os.getenv('ProgramFiles','C:/Program Files')) / 'Google/Chrome/Application/chrome.exe'
out = root / 'preview'
out.mkdir(exist_ok=True)
args = argparse.ArgumentParser()
args.add_argument('--poster',action='store_true')
poster = args.parse_args().poster


def snap(name):
    expect(page.locator('.viewer')).to_have_attribute('data-model-state','ready',timeout=15000)
    page.mouse.move(0,0)
    page.evaluate("() => new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))")
    page.screenshot(path=out / (name+'.png'),full_page=True)


def step(name):
    page.locator(f'nav [data-step="{name}"]').click()


def choose(*indices):
    for i in indices:
        page.locator('.answer-options button').nth(i).click()


def closeups(browser):
    preview = browser.new_page(offline=True, reduced_motion='no-preference', viewport={'width':1440,'height':900})
    preview.clock.install(time=datetime(2026,1,1,tzinfo=timezone.utc))
    preview.clock.pause_at(datetime(2026,1,1,0,1,tzinfo=timezone.utc))
    preview.goto((root/'探秘语言模型-3D交互展.html').as_uri())
    preview.wait_for_selector('.viewer[data-model-state=ready]',state='attached')
    advance=preview.clock.fast_forward
    for _ in range(10):
        advance(80)
    preview.locator('.start').evaluate('e=>e.click()')
    for _ in range(18):
        advance(60)
    for chapter, beat, name in [
        ('input',2,'01-特写-词元位置'),
        ('embedding',2,'02-特写-向量读数'),
        ('attention',2,'03-特写-注意力汇集'),
        ('ffn',1,'04-特写-ReLU'),
        ('output',1,'05-特写-候选概率'),
    ]:
        preview.locator(f'nav [data-step="{chapter}"]').evaluate('e=>e.click()')
        advance(40)
        advance(720)
        if chapter=='input':
            preview.screenshot(path=out/'00-推近与分离.png',animations='disabled')
        advance(290)
        advance(710)
        advance(340)
        preview.locator('.focus-toggle').evaluate('e=>e.click()')
        advance(40)
        for i in range(beat+1):
            if i: advance(1320)
            advance(480)
            advance(1300)
        assert preview.locator('.callout').count() == 1, name
        preview.screenshot(path=out/(name+'.png'),animations='disabled')
    preview.close()


with sync_playwright() as pw:
    browser=pw.chromium.launch(
        executable_path=os.getenv('DEMO_CHROME', str(chrome) if chrome.exists() else None),
        args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    page=browser.new_page(offline=True, reduced_motion='reduce', viewport={'width':1440,'height':900})
    if poster:
        page.add_init_script("""
          const get=HTMLCanvasElement.prototype.getContext
          HTMLCanvasElement.prototype.getContext=function(kind,options){
            return get.call(this,kind,kind==='webgl2'?{...options,preserveDrawingBuffer:true}:options)
          }
        """)
    page.goto((root/'探秘语言模型-3D交互展.html').as_uri())
    page.locator('.start').click()
    snap('00-模型总览')
    if poster:
        picture=page.locator('.viewport canvas').evaluate("el=>el.toDataURL('image/webp',.93).split(',')[1]")
        (root/'src/exhibit/overview.webp').write_bytes(base64.b64decode(picture))
    else:
        page.reload()
        snap('00-展项入口')
        page.locator('.tour-entry').click()
        page.locator('.ruler button').nth(4).click()
        snap('07-自动导览')
        step('input')
        page.locator('[data-item-id="token-04"]').click()
        snap('01-词元拆分')
        step('embedding')
        page.locator('.lookup-button').click()
        snap('02-查找向量')
        page.locator('.pin').click()
        page.locator('.sentence button').nth(2).click()
        snap('02-向量对比')
        step('attention')
        snap('03-信息汇集')
        page.locator('[data-source-id="segment-1"]').click()
        snap('03-因果遮罩')
        page.locator('.heat-row').last.locator('button.weight').nth(1).click()
        snap('03-权重定位')
        step('ffn')
        page.locator('[data-stage="2"]').click()
        snap('04-非线性处理')
        step('output')
        choose(0,0,0)
        snap('05-下一词元')
        page.locator('#temperature').fill('1.8')
        snap('05-温度与概率')
        page.locator('.reset-temp').click()
        choose(0,0,0,0,0)
        page.locator('.focus-toggle').click()
        page.locator('.beats [aria-pressed]').last.click()
        snap('05-回答与碗面拆解')
        page.locator('.focus-toggle').click()
        page.locator('.history button').nth(3).click()
        choose(2,0,0,0)
        snap('05-分支与回看')
        page.locator('.next-step').click()
        snap('05-生成回顾')
        step('intro')
        page.set_viewport_size({'width':390,'height':844})
        snap('06-窄屏总览')
        step('attention')
        snap('06-窄屏矩阵')
        page.close()
        closeups(browser)
    browser.close()
