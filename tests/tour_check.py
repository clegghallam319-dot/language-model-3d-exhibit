"""Deterministic playback and two-finger gesture checks for the portable page."""
from datetime import datetime, timezone
from playwright.sync_api import expect, sync_playwright
from viewer_check import OFFLINE, CHROME, after_draw, projection, spread
import os


def pinch(page):
    viewport = page.locator('.viewport')
    box = viewport.bounding_box()
    cdp = page.context.new_cdp_session(page)
    before = spread(projection(page))

    def touch(event, radius=0):
        contacts = [{'x': box['x'] + box['width'] / 2 + offset,
                     'y': box['y'] + box['height'] / 2, 'id': i}
                    for i, offset in enumerate([-radius, radius])] if radius else []
        cdp.send('Input.dispatchTouchEvent', {'type':event, 'touchPoints':contacts})

    touch('touchStart', 36)
    for radius in (39, 42, 45, 49):
        touch('touchMove', radius)
    touch('touchEnd')
    after_draw(page)
    expect(page.locator('nav [aria-current]')).to_have_attribute('data-step','intro')
    assert spread(projection(page)) > before
    page.get_by_label('复位视角').tap()
    assert spread(projection(page)) == before
    cdp.detach()
    print('PASS two-finger zoom, no accidental picking, and reset.')


def run(browser):
    page = browser.new_page(has_touch=True, is_mobile=True, offline=True, reduced_motion='reduce',
                            viewport={'width':390,'height':844})
    errors=[]
    page.on('pageerror', lambda e:errors.append(str(e)))
    page.goto(OFFLINE.as_uri())
    expect(page.locator('.viewer')).to_have_attribute('data-model-state','ready')
    page.locator(".start").tap()
    after_draw(page)
    pinch(page)
    page.clock.install(time=datetime(2026,1,1,tzinfo=timezone.utc))
    page.clock.pause_at(datetime(2026,1,1,0,5,tzinfo=timezone.utc))

    def click(selector):
        page.locator(selector).evaluate('button=>button.click()')
        page.clock.run_for(50)

    def open_tour():
        click('.tour-entry')
        expect(page.locator('.tour .viewer')).to_have_attribute('data-model-state','ready')
        page.clock.run_for(100)

    open_tour()
    tour = page.locator('.tour')
    expect(tour).to_have_attribute('data-playing','true')
    click('.tour-play')
    page.clock.fast_forward(7000)
    expect(tour).to_have_attribute('data-cue','0')
    click('.tour-play')
    for i, step in enumerate(['input','input','embedding','attention','attention','ffn','ffn','ffn','output','output']):
        expect(tour).to_have_attribute('data-cue',str(i))
        expect(page.locator('nav [aria-current]')).to_have_attribute('data-step',step)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        if i==2:
            expect(page.locator('.tour-example')).to_contain_text('15450')
        if i==4:
            expect(page.locator('.tour-sources b')).to_have_text(['3.75%','25.96%','未读','未读','70.29%'])
        if i==8:
            expect(page.locator('.tour-line')).to_contain_text('85.98%')
            for word in ['鸡蛋','面','。']:
                page.clock.fast_forward(3000)
                page.clock.run_for(55)
                expect(page.locator('.tour-example .chosen')).to_have_text(word)
        page.clock.fast_forward(13000)
        page.clock.run_for(55)
    expect(page.locator('.tour-example')).to_have_text('可以做一碗番茄鸡蛋面。')
    expect(page.locator('.tour-play')).to_have_text('重播')
    click('.tour-play')
    expect(tour).to_have_attribute('data-cue','0')
    click('.ruler button:nth-child(5)')
    expect(tour).to_have_attribute('data-playing','false')
    click('.tour-takeover')
    expect(page.locator('.hy-bars b')).to_have_text(['3.75%','25.96%','未读','未读','70.29%'])
    click('.home')
    open_tour()
    click('.ruler button:nth-child(9)')
    click('.tour-play')
    page.clock.fast_forward(3250)
    page.clock.run_for(80)
    click('.tour-takeover')
    expect(page.locator('.live-answer strong')).to_contain_text('可以做一碗番茄鸡蛋')
    expect(page.locator('.undo-word')).to_be_visible()
    click('.home')
    click('[data-step="output"]')
    expect(page.locator('.hy-bars')).to_contain_text('85.98%')
    assert not errors,errors
    page.close()
    print('PASS ten cues, generated words, pause/replay, transfer to manual mode, and replay from start.')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('DEMO_CHROME',str(CHROME) if CHROME.exists() else None),
            args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        run(browser)
        browser.close()
