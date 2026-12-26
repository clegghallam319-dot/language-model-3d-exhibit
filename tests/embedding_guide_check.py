"""Exercise the finite two-comparison guide against the portable exhibition."""
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from viewer_check import CHROME, OFFLINE, after_draw


def check(browser, width, height, mode, webgl=True):
    page = browser.new_page(offline=True, reduced_motion='reduce',
                            viewport={'width': width, 'height': height}, has_touch=width < 600)
    page.set_default_timeout(9500)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(OFFLINE.as_uri())
    loc = page.locator
    shots = os.environ.get('EMBEDDING_SHOTS')

    def save(name):
        after_draw(page)
        if shots:
            page.screenshot(path=Path(shots) / f'{width}-{mode}-{name}.png')
        assert not errors, errors

    if mode == 'layers':
        loc('.hero .start').click()
        loc('[data-layer="embedding"]').click()
    else:
        loc('nav [data-step="embedding"]').click()
    expect(loc('.hy-open')).to_contain_text('37508')
    expect(loc('.viewer')).to_have_attribute('data-model-state', 'ready' if webgl else 'flat', timeout=18000)
    lead = loc('.cue-lead b')
    dot = loc('.compare-row')
    arrow = loc('.focus-toggle .focus-arrow')
    expect(lead).to_have_text('查一查')
    expect(dot).to_have_count(0)
    loc('.lookup-button, .hy-open').click()
    expect(lead).to_have_text('比一比')
    loc('.sentence .lit').click()
    expect(lead).to_have_text('比一比')
    start = loc('.sentence .lit').inner_text()
    if webgl:
        expect(dot).to_be_visible()
        first = dot.inner_text()
        assert start not in first
        save('1')
        if width < 600:
            dot.tap()
        else:
            dot.click()
    else:
        loc('.sentence button').nth(4).click()
    expect(lead).to_have_text('再比一次')
    expect(arrow).to_have_count(0)
    current = loc('.sentence .lit').inner_text()
    assert current != start
    if webgl:
        assert current in first
        expect(dot).to_be_visible()
        second = dot.inner_text()
        assert second != first and start not in second and current not in second
        save('2')
    loc('.sentence .lit').click()
    expect(lead).to_have_text('再比一次')
    if mode == 'layers' and webgl:
        dot.press('Enter')
    else:
        loc('.sentence button').nth(8).click()
    expect(lead).to_have_text('自由探索')
    expect(dot).to_have_count(0)
    if webgl:
        expect(arrow).to_be_visible()
        expect(loc('.play-prompt')).to_contain_text('拆解特写')
        assert arrow.evaluate("e=>getComputedStyle(e).animationName") == 'none'
        if width > 800:
            page.emulate_media(reduced_motion='no-preference')
            assert arrow.evaluate("e=>getComputedStyle(e).animationName") == 'invite-detail'
        bounds = arrow.bounding_box()
        title = loc('.chapter h1').bounding_box()
        button = loc('.focus-toggle').bounding_box()
        assert title['x'] + title['width'] <= bounds['x'] and bounds['x'] + bounds['width'] <= button['x']+1
        save('3')
    else:
        expect(arrow).to_have_count(0)
        expect(loc('.play-prompt')).not_to_contain_text('特写')
    loc('.sentence button').nth(0).click()
    expect(loc('.sentence .lit')).to_have_text('家里')
    expect(dot).to_have_count(0)
    if webgl:
        loc('.focus-toggle').click()
        expect(loc('.story')).to_be_visible()
        expect(arrow).to_have_count(0)
        loc('.beats button').last.click()
        expect(loc('.story p')).to_contain_text('个数')
        expect(loc('.story p')).to_contain_text('数字')
        save('4')
        page.keyboard.press('Escape')
        expect(loc('.story')).to_have_count(0)
        expect(lead).to_have_text('自由探索')
        expect(arrow).to_have_count(0)
        expect(dot).to_have_count(0)
        expect(loc('.play-prompt')).not_to_contain_text('特写')
        save('5')
    loc('nav [data-step="input"]').click()
    loc('nav [data-step="embedding"]').click()
    expect(lead).to_have_text('查一查')
    loc('.lookup-button, .hy-open').click()
    expect(lead).to_have_text('比一比')
    if webgl:
        expect(dot).to_be_visible()
    assert not errors, errors
    print('PASS', mode, width, height, '3D' if webgl else 'flat', flush=True)
    page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        for webgl in (True, False):
            browser = pw.chromium.launch(executable_path=os.getenv('DEMO_CHROME', str(CHROME)),
                                         args=['--enable-unsafe-swiftshader'] if webgl else ['--disable-webgl'])
            for size in ([(1366, 720), (390, 844), (320, 568)] if webgl else [(1024, 768)]):
                for mode in ('layers', 'nav'):
                    check(browser, *size, mode, webgl)
            browser.close()
