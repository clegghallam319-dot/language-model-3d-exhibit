"""Check the actual canvas and hit targets, including when the viewport is short.

By default this opens the offline page. Pass the local Vite URL to test source changes.
"""
import os
import sys

from playwright.sync_api import sync_playwright
from viewer_check import CHROME, OFFLINE, STEPS, after_draw


SIZES = [
    (320, 568), (375, 667), (390, 844), (768, 1024), (568, 320), (667, 375), (820, 540),
    (1024, 600), (1280, 600), (1280, 650), (1280, 720), (1366, 650), (1366, 768),
    (1440, 900), (1536, 864), (1920, 1080),
]
CHECK = """() => {
  const errors = []
  const doc = document.documentElement
  if (doc.scrollWidth > innerWidth || doc.scrollHeight > innerHeight + 1)
    errors.push('scroll ' + doc.scrollWidth + ' x ' + doc.scrollHeight)
  const bounds = selector => document.querySelector(selector)?.getBoundingClientRect()
  const canvas = bounds('.viewport canvas')
  if (!canvas || canvas.width < 140 || canvas.height < 90) errors.push('collapsed model')
  for (const element of document.querySelectorAll('button, input')) {
    const box = element.getBoundingClientRect()
    if (!box.width || !box.height) continue
    const name = element.ariaLabel || element.textContent.trim()
    if (box.left < -0.5 || box.top < -0.5 ||
        box.right > innerWidth + 0.5 || box.bottom > innerHeight + 0.5)
      errors.push('offscreen ' + name)
    const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
    if (hit && !element.contains(hit)) errors.push('covered ' + name)
  }
  const story = bounds('.story'), panel = bounds('.explanation')
  if (panel) {
    const focused = document.querySelector('.focus-toggle[aria-pressed=true]')
    if (focused && (!story || !story.height || document.querySelectorAll('.beats button').length !== 4))
      errors.push('missing narration')
    else if (story && Math.min(story.right,panel.right) - Math.max(story.left,panel.left) > 1 &&
             Math.min(story.bottom,panel.bottom) - Math.max(story.top,panel.top) > 1)
      errors.push('panel overlaps narration')
    if (!focused && !bounds('.task')) errors.push('no task hint')
    if (panel.top < (bounds('.sentence')?.bottom ?? 0) - 1 ||
        panel.bottom > bounds('.pager').top + 1) errors.push('panel overlaps navigation')
    for (const element of document.querySelectorAll('.chart, .token-grid, .network-grid, .predictions, .heat-grid, .explanation, .beats, .chapter, .intro-copy h2, .reading-stops')) {
      if (element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight+2)
        errors.push('crowded '+element.className+' '+element.clientWidth+'x'+element.clientHeight+' / '+element.scrollWidth+'x'+element.scrollHeight)
    }
  }
  return errors
}"""


def run(browser, url):
    page = browser.new_page(reduced_motion="reduce", has_touch=True, device_scale_factor=1)
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.goto(url)
    def check(label):
        page.wait_for_selector('.viewer[data-model-state="ready"]', state="attached")
        after_draw(page)
        for problem in page.evaluate(CHECK):
            print(width, height, label, problem, flush=True)
            errors.append(f"{width}x{height} {label} {problem}")

    def click(selector):
        page.locator(selector).first.evaluate('button => button.click()')

    check('folded')
    for width, height in SIZES:
        page.set_viewport_size({"width": width, "height": height})
        for chapter in ("intro", *STEPS, "end", "tour"):
            if chapter == "end":
                # Six common tokens plus three ending tokens stress the third row of the history.
                for i in (0,0,0,0,0,0,0,1,0,0):
                    click(f'.answer-options button:nth-child({i+1})')
                assert page.locator('.history button').count() == 10
            elif chapter == "tour":
                page.evaluate("document.querySelector('nav .home').click()")
                page.evaluate("document.querySelector('.tour-entry').click()")
            else:
                page.evaluate("id => document.querySelector('nav [data-step='+id+']').click()", chapter)
            check(chapter)
            if chapter == 'embedding':
                click('.lookup-button')
                click('.pin')
                click('.sentence button:nth-child(5)')
                check('compare')
            if chapter in STEPS:
                click('.focus-toggle')
                click('.beats button:nth-child(3)')
                check(chapter+'-detail')
                click('.focus-toggle')
        page.evaluate("document.querySelector('.help').click()")
        if page.locator('.guide[open]').evaluate("d => d.scrollHeight > d.clientHeight+1 || d.scrollWidth > d.clientWidth+1"):
            errors.append(f"{width}x{height} help needs scrolling")
            print(width, height, 'help needs scrolling', flush=True)
        click('.guide[open] .close')
        print(f"Checked {width}x{height}.", flush=True)
    page.close()
    assert not errors, errors
    print("PASS overview, five lessons, completed answer, tour and guide fit without scrolling.")


if __name__ == "__main__":
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=os.getenv("DEMO_CHROME", str(CHROME) if CHROME.exists() else None),
            args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        )
        run(browser, sys.argv[1] if len(sys.argv) > 1 else OFFLINE.as_uri())
        browser.close()
