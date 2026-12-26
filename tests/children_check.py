"""Verify the five prompts and capture optional offline classroom previews."""
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from viewer_check import CHROME, OFFLINE, STEPS, after_draw


def run(browser, width, height, folder=None):
    page = browser.new_page(offline=True, viewport={'width': width, 'height': height},
                            reduced_motion='reduce')
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.goto(OFFLINE.as_uri())
    loc = page.locator

    def view(name):
        expect(loc('.viewer')).to_have_attribute('data-model-state', 'ready', timeout=18000)
        after_draw(page)
        if folder:
            page.screenshot(path=str(folder / f'{width}-{name}.png'))
        if not loc('.play-prompt').count():
            return
        result = page.evaluate("""() => {
          const box = selector => document.querySelector(selector).getBoundingClientRect()
          const cue = box('.play-prompt'), model = box('.lab'), title = box('.chapter')
          const panel = document.querySelector('.explanation, .hy-panel')
          const b = box('.cue-lead b')
          return [title.bottom <= cue.top + 1, cue.bottom <= model.top + 1,
            panel.scrollHeight <= panel.clientHeight + 2,
            !![...panel.querySelectorAll('p')].some(p => p.offsetHeight),
            b.width > 0, panel.clientWidth+1 >= panel.scrollWidth,
            box('canvas').height >= 88, document.documentElement.scrollHeight <= innerHeight+1]
        }""")
        if not all(result):
            errors.append((name, result))
    view('home')
    expect(loc('.hero .hy-entry')).to_have_count(0)
    for mode in ('layers', 'nav'):
        if mode == 'layers':
            loc('.hero .start').click()
            view('open')
        for step in STEPS:
            if mode == 'layers' and step == 'input':
                loc('[data-layer="input"]').click()
            else:
                loc(f'nav [data-step="{step}"]').click()
            expect(loc('.learning.hy')).to_be_visible()
            if step == 'embedding':
                loc('.lookup-button, .hy-open').click()
            if step == 'ffn':
                loc('.network-stops button').nth(2).click()
            view(f'{mode}-{step}')
            if step == 'attention':
                for i, hint in enumerate(['家里有','番茄、鸡蛋和面条','晚饭','可以做什么？']):
                    expect(loc('.play-prompt')).to_contain_text(hint)
                    expect(loc('.suggested-step')).to_have_count(1)
                    loc('.reading-stops button').nth(i).click()
                    expect(loc('.hy-row.unread')).to_have_count(3-i)
                    expect(loc('.peak-share')).to_contain_text('开场提示')
                    assert loc('.word-leader b').inner_text() in loc('.cue-result').inner_text()
                    assert loc('.cue-direction').inner_text() == ('看下方' if width <= 1024 and height >= width else '看右边')
                expect(loc('.play-prompt')).to_contain_text('读完啦')
                expect(loc('.cue-result')).to_contain_text('提问')
                expect(loc('.cue-result')).to_contain_text('17.39%')
                view(f'{mode}-reading-complete')
                expect(loc('.suggested-step')).to_have_count(0)
            if step == 'input':
                expect(loc('.cue-lead b')).to_have_text('找一找')
                expect(loc('.identity, .hy-id')).to_contain_text('37508')
                if width == 1366:
                    page.emulate_media(reduced_motion='no-preference')
                    assert loc('.cue-lead b').evaluate("e=>getComputedStyle(e).animationName") == 'cue-wiggle'
                    page.emulate_media(reduced_motion='reduce')
                    assert loc('.cue-lead b').evaluate("e=>getComputedStyle(e).animationName") == 'none'
                expect(loc('.play-prompt')).to_contain_text('标点符号')
                for i, mark, name, token_id in [(3, '、', '顿号', 332), (7, '，', '逗号', 270), (11, '？', '问号', 1443)]:
                    loc('.sentence button').nth(i).click()
                    expect(loc('.cue-lead b')).to_have_text('找到了')
                    expect(loc('.play-prompt')).to_contain_text(f'{name}「{mark}」的编号是 {token_id}')
                    expect(loc('.hy-id b')).to_have_text(str(token_id))
                view(f'{mode}-found')
                loc('.sentence button').nth(2).click()
                expect(loc('.cue-lead b')).to_have_text('找一找')
                expect(loc('.play-prompt')).to_contain_text('标点符号')
        loc('nav .home').click()
    print(width, height, 'PASS' if not errors else errors, flush=True)
    page.close()
    return errors


if __name__ == '__main__':
    output = os.getenv('CHILDREN_SHOTS')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('DEMO_CHROME', str(CHROME)),
                                     args=['--enable-unsafe-swiftshader'])
        failures = []
        for size in [(1366, 720), (390, 844), (1816, 926), (375, 667), (320, 568)]:
            failures.extend(run(browser, *size, Path(output) if output else None))
        browser.close()
        assert not failures, failures
