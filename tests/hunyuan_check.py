"""Run against the built offline HTML. Set HUNYUAN_SHOTS to save local screenshots."""
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from viewer_check import CHROME, OFFLINE, after_draw

shots = os.environ.get("HUNYUAN_SHOTS")
# Captured with the pinned Hunyuan tokenizer. Keep these independent of the UI.
WORDS = ["家里", "有", "番茄", "、", "鸡蛋", "和", "面条", "，", "晚饭", "可以", "做什么", "？"]
IDS = ["17052", "388", "37508", "332", "15450", "419", "56924", "270", "93565", "822", "30124", "1443"]


def run(browser, width, height, model=True):
    page = browser.new_page(offline=True, viewport=dict(width=width, height=height),
                            reduced_motion="reduce")
    page.set_default_timeout(6500)
    errors = []
    page.on('pageerror', lambda e: (errors.append(str(e)), print(str(e)[:160], flush=True)))
    page.on('console', lambda m: print(m.text[:180], flush=True) if m.type == 'error' else None)
    page.on('request', lambda r: errors.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
    # Watch the text drawn onto the real Three.js key textures, not just the sidebar.
    page.add_init_script("""
        window.keyLabels = []
        const original = CanvasRenderingContext2D.prototype.fillText
        CanvasRenderingContext2D.prototype.fillText = function (text, x, y, limit) {
          window.keyLabels.push([String(text), this.measureText(text).width, limit])
          return original.apply(this, arguments)
        }
    """)
    page.goto(OFFLINE.as_uri())
    loc = page.locator

    def check(name):
        after_draw(page)
        if shots:
            page.screenshot(path=str(Path(shots) / f"{width}-{name}.png"))
        print(width, name, page.evaluate("""() => {
          const panel=document.querySelector('.hy-panel')
          const entry=document.querySelector('.hero .hy-entry')
          const canvas=document.querySelector('canvas')?.getBoundingClientRect()
          return [document.documentElement.scrollWidth, document.documentElement.scrollHeight,
            panel && panel.scrollHeight-panel.clientHeight, panel && panel.scrollWidth-panel.clientWidth,
            entry && entry.offsetHeight, canvas && [canvas.width,canvas.height]]
        }"""), flush=True)
        assert not errors, errors

    expect(loc('.viewer')).to_have_attribute('data-model-state', 'ready' if model else 'flat', timeout=18000)
    expect(loc('.hy-origin')).to_contain_text('Hunyuan-0.5B-Instruct')
    expect(loc('.hero .hy-entry')).to_have_count(0)
    check('home')
    page.evaluate('keyLabels.length = 0')
    loc('nav [data-step="input"]').click()
    expect(loc('.viewer')).to_have_attribute('data-model-state', 'ready' if model else 'flat', timeout=18000)
    expect(loc('.hy-id')).to_contain_text('37508')
    expect(loc('.sentence button')).to_have_count(12)
    check('input')
    expect(loc('.hy-panel .hy-label')).to_contain_text('Hunyuan-0.5B-Instruct')
    expect(loc('.hy-panel .hy-keygrid small')).to_have_text(IDS)
    assert loc('.hy-panel .hy-keygrid button').evaluate_all("""keys => keys.every(k => {
      const r=k.getBoundingClientRect()
      return k.clientWidth >= k.scrollWidth && k.contains(document.elementFromPoint(
        r.x+r.width/2, r.y+r.height/2))
    })""")
    if model:
        labels = page.evaluate('keyLabels')
        for name, number in zip(WORDS, IDS):
            assert any(a[0] == name and b[0] == number and b[1] <= b[2] + .01
                       for a, b in zip(labels, labels[1:])), (name, number)
        if width == 1366:
            canvas = loc('.viewport canvas').bounding_box()
            page.mouse.click(canvas['x'] + .685 * canvas['width'], canvas['y'] + .35 * canvas['height'])
            expect(loc('.hy-id')).to_contain_text('15450')
    else:
        expect(loc('.hy-flat small')).to_have_text(IDS)
        loc('.hy-flat button').nth(8).click()
        expect(loc('.hy-id')).to_contain_text('93565')
    for i, token_id in enumerate(IDS):
        loc('.hy-panel .hy-keygrid button').nth(i).click()
        expect(loc('.hy-id')).to_contain_text(token_id)
        expect(loc('.sentence button[aria-pressed=true]')).to_have_text(WORDS[i])
    loc('.sentence button').nth(4).click()
    expect(loc('.hy-id')).to_contain_text('15450')
    loc('.hy-source').click()
    expect(loc('.hy-about')).to_be_visible()
    page.keyboard.press('Escape')
    loc('.next-step').click()
    expect(loc('.hy-open')).to_contain_text('15450')
    loc('.hy-open').click()
    expect(loc('.hy-bars')).to_contain_text('0.00812')
    check('embedding')
    loc('.next-step').click()
    expect(loc('.hy-panel h2')).to_contain_text('鸡蛋')
    expect(loc('.hy-bars b')).to_have_text(['7.64%', '30.73%', '未读', '未读', '61.63%'])
    check('attention')
    loc('.reading-stops button').last.click()
    expect(loc('.hy-panel h2')).to_contain_text('提问')
    loc('.sentence button').nth(2).click()
    loc('.next-step').click()
    expect(loc('.hy-panel h2')).to_contain_text('番茄')
    for idx in range(4):
        loc('.network-stops button').nth(idx).click()
        expect(loc('.hy-bars .hy-row')).to_have_count([4, 6, 6, 4][idx])
        if idx == 2:
            check('ffn')
    loc('.next-step').click()
    expect(loc('.hy-bars')).to_contain_text('85.98%')
    loc('.hy-paths button').nth(2).click()
    expect(loc('.hy-bars')).to_contain_text('72.11%')
    check('output')
    loc('.answer-options button').nth(1).click()
    expect(loc('.live-answer')).to_contain_text('一道番茄炒')
    loc('.undo-word').click()
    expect(loc('.hy-bars')).to_contain_text('72.11%')
    for _ in range(2):
        loc('.answer-options button').first.click()
    expect(loc('.hy-bars button span')).to_have_text(['句号','句号换行','逗号'])
    expect(loc('.cue-result')).to_contain_text('24.31%')
    loc('.answer-options button').first.click()
    expect(loc('.live-answer strong')).to_have_text('可以做一道番茄鸡蛋面。')
    expect(loc('.cue-result')).to_contain_text('24.31%')
    loc('.undo-word').click()
    loc('.answer-options button').last.click()
    check('complete')
    expect(loc('.chosen-path strong')).to_have_count(3)
    expect(loc('.live-answer strong')).to_contain_text('鸡蛋面，')
    loc('.finish-sentence').click()
    expect(loc('.live-answer strong')).to_have_text('可以做一道番茄鸡蛋面。')
    expect(loc('.chosen-path b').last).to_have_text('24.31%')
    loc('.hy-restart').click()
    loc('.hy-paths button').first.click()
    expect(loc('.hy-bars')).to_contain_text('21.52%')
    loc('.next-step').click()
    expect(loc('.landing')).to_be_visible()
    loc('.hero .start').click()
    expect(loc('.hy-id')).to_contain_text('37508')
    loc('nav .home').click()
    loc('[data-layer="input"]').click()
    expect(loc('.hy-keygrid small').last).to_have_text('1443')
    expect(loc('.hy-id')).to_contain_text('37508')
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        for model, sizes in [(True, [(1366, 650), (1024, 768), (390, 844)]), (False, [(1280, 720)])]:
            browser = pw.chromium.launch(executable_path=os.environ.get("DEMO_CHROME", str(CHROME)), headless=True,
                                         args=['--enable-unsafe-swiftshader'] if model else ['--disable-webgl'])
            for w, h in sizes:
                run(browser, w, h, model)
            browser.close()
