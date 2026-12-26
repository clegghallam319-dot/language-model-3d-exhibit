"""Exercise animated layer transitions in the offline exhibit with a deterministic clock."""
from datetime import datetime, timezone
import os

from playwright.sync_api import sync_playwright

from viewer_check import CHROME, OFFLINE, STEPS


PARTS = {
    "input": ("token", "token-id", "position"),
    "embedding": ("row", "vector", "component"),
    "attention": ("context", "weight", "query"),
    "ffn": ("expanded", "relu", "projection"),
    "output": ("candidates", "probability", "next"),
}


def run(browser):
    page = browser.new_page(offline=True, reduced_motion="no-preference",
                            viewport={"width": 1366, "height": 768})
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.clock.install(time=datetime(2026, 1, 1, tzinfo=timezone.utc))
    page.clock.pause_at(datetime(2026, 1, 1, 0, 5, tzinfo=timezone.utc))
    # Preserve pixels for the silhouette check. No external fixtures or screenshots are needed.
    page.add_init_script("""
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function(kind, options) {
            if (kind === 'webgl2') options = {...options, preserveDrawingBuffer: true};
            return get.call(this, kind, options);
        };
    """)
    page.goto(OFFLINE.as_uri())
    page.wait_for_selector('.viewer[data-model-state="ready"]', state="attached", timeout=20000)
    advance = page.clock.fast_forward
    for _ in range(11):
        advance(80)
    original = page.evaluate_handle("""() => {
        const canvas = document.querySelector('.viewport canvas');
        return {canvas, gl:canvas.getContext('webgl2')};
    }""")

    def click(selector):
        page.locator(selector).evaluate("el => el.click()")
        advance(40)

    def check(step, motion):
        state = page.evaluate("""({canvas,gl}) => {
            const box = canvas.getBoundingClientRect();
            const stops = [...document.querySelectorAll('.beats [aria-pressed]')];
            return {
                same: canvas === document.querySelector('.viewport canvas') &&
                    gl === canvas.getContext('webgl2') && !gl.isContextLost(),
                step: document.querySelector('nav [aria-current]').dataset.step,
                motion: document.querySelector('.viewer').dataset.motion,
                split: Number(document.querySelector('.viewer').dataset.split),
                phase: stops.findIndex(button => button.ariaPressed === 'true'),
                cue: document.querySelector('.story p')?.textContent,
                cx: box.x + box.width / 2,
            };
        }""", original)
        assert not errors, errors
        assert state["same"], state
        assert (state["step"], state["motion"]) == (step, motion), state
        return state

    def focus(part):
        # Check actual amber geometry at the screen projection, independently
        # of the HTML leader and its label. WebGL's origin is bottom left.
        info = page.evaluate("""({canvas,gl}) => {
            const lead = document.querySelector('.callout'), dot = lead?.querySelector('circle');
            if (!dot) return null;
            const x = dot.cx.baseVal.value, y = dot.cy.baseVal.value;
            const X = Math.round(x * canvas.width / canvas.clientWidth);
            const Y = Math.round((1 - y / canvas.clientHeight) * canvas.height);
            const sample = new Uint8Array(44 * 44 * 4);
            gl.readPixels(X-22,Y-22,44,44,gl.RGBA,gl.UNSIGNED_BYTE,sample);
            let amber = 0;
            for(let i=0;i<sample.length;i+=4){
              if(sample[i]>242 && sample[i+1]>112 && sample[i+1]<158 &&
                 sample[i+2]<60 && sample[i+3]>210) amber++;
            }
            return {part:lead.dataset.part, label:lead.innerText, amber, x, y};
        }""", original)
        assert info and info["part"] == part and info["amber"] > 2, (part, info)
        return info

    def model_width():
        # Compare the projected opaque parts themselves, not just the CSS canvas size.
        return page.evaluate("""({canvas}) => {
            const sample = document.createElement('canvas');
            sample.width = sample.height = 128;
            const ctx = sample.getContext('2d');
            ctx.drawImage(canvas, 0, 0, 128, 128);
            const data = ctx.getImageData(0,0,128,128).data;
            let min = 128, max = -1;
            for (let i = 0; i < data.length; i += 4) {
                if (data[i+3] > 210) {
                    const x = (i/4)%128;
                    min = Math.min(min,x);
                    max = Math.max(max,x);
                }
            }
            return (max+1-min) * canvas.getBoundingClientRect().width / 128;
        }""", original)

    def inspect(i, part, expected):
        probe = {"component": ".vector-plot button",
                 "relu": ".network-grid > div:nth-child(2) button:not(.select-stage)",
                 "probability": ".prediction-line"}[part]
        hit = page.locator(probe).nth(i)
        rect = hit.bounding_box()
        page.mouse.click(rect['x'] + rect['width']/2, rect['y'] + rect['height']/2)
        advance(60)
        advance(460)
        advance(480)
        if part == 'relu':
            assert 'inspected' in hit.get_attribute('class')
        else:
            assert hit.get_attribute('aria-pressed') == "true"
        info = focus(part)
        assert expected in info["label"], info
        assert not errors, errors
        return info

    click("button.start")
    for _ in range(24):
        advance(60)
    home = check("intro", "idle")
    assembly = model_width()
    assert assembly > 200, assembly
    for step in STEPS:
        click(f'[data-layer="{step}"]')
        advance(790)
        middle = check(step, "focus")
        advance(1100)
        close = check(step, "idle")
        assert close["cx"] + 20 < middle["cx"] < home["cx"] - 20, (close, middle, home)
        width = model_width()
        assert width > assembly * 1.08, (step, width, assembly)
        click(".focus-toggle")
        check(step, "explain")
        if step == "input":
            advance(420)
            click(".story-play")
            paused = check(step, "idle")
            before = page.locator('.callout path').first.get_attribute("d")
            advance(5000)
            assert check(step, "idle") == paused
            assert page.locator('.callout path').first.get_attribute("d") == before
            click(".story-play")
            check(step, "explain")
        cues = []
        for i, (delay, stop) in enumerate(((1700, 28), (3100, 63), (3100, 100))):
            advance(delay)
            state = check(step, "explain")
            assert (state["phase"], state["split"]) == (i, stop), state
            assert state["cue"] and state["cue"] not in cues, state
            cues.append(state["cue"])
            focus(PARTS[step][i])
            if step == "ffn":
                current = page.locator('.network-stops [aria-pressed="true"]').get_attribute('data-stage')
                assert current == str(i + 1), (state, current)
        advance(2100)
        check(step, "idle")

        if step == "embedding":
            inspect(1,"component","-0.50")
            inspect(2,"component","0.80")
        if step == "ffn":
            click('[data-stage="2"]')
            for _ in range(9):
                advance(130)
            negative = inspect(1,"relu","-1.02 → 0.00")
            positive = inspect(2,"relu","0.84 → 0.84")
            assert abs(negative["y"]-positive["y"]) > 3
        if step == "output":
            for _ in range(2):
                advance(400)
            inspect(2,"probability","12%")
            inspect(1,"probability","24%")
            assert not page.locator(".live-answer mark").count()
            click('.answer-options button:first-child')
            advance(900)
            assert page.locator('.live-answer strong').inner_text() == "可以"
            focus("probability")

        if step == "attention":
            click('.heat-row.current button.weight:nth-child(2)')
            advance(960)
            assert '15%' in focus("weight")["label"]
            click('.heat-row:nth-child(4) button.weight:nth-child(3)')
            advance(960)
            assert '50%' in focus("weight")["label"]
            click('[data-source-id="segment-3"]')
            click(".story-play")
            advance(500)
            assert check(step, "explain")["split"] < 28
            click(".beats [aria-pressed]:nth-of-type(3)")
            assert check(step, "idle")["cue"] == cues[1]
            click(".story-play")
            advance(430)
            page.locator(".scrub").evaluate("""el => {
                el.value = '79';
                el.dispatchEvent(new Event('input', {bubbles:true}));
            }""")
            advance(12000)
            manual = check(step, "idle")
            assert manual["split"] == 79 and manual["cue"] == cues[2], manual

        click("nav .home")
        advance(560)
        back = check("intro", "focus")
        assert close["cx"] < back["cx"] < home["cx"], back
        advance(980)
        assert check("intro", "idle") == home
        assert abs(model_width() - assembly) < 12
        print(f"PASS {step}: continuous camera, three narrated stages and return.", flush=True)

    # Interrupt a flight twice, then take over with an ordinary teaching control.
    click('[data-layer="input"]')
    advance(590)
    leaving=check("input","focus")
    click("nav .home")
    returning=check("intro","focus")
    assert abs(leaving["cx"]-returning["cx"])<3,(leaving,returning)
    advance(220)
    returning=check("intro","focus")
    click('nav [data-step="attention"]')
    assert abs(returning["cx"]-check("attention","focus")["cx"])<3
    advance(400)
    click('[data-source-id="segment-1"]')
    advance(14000)
    check("attention", "idle")
    assert page.locator('[data-masked="true"]').count() == 2
    click('.focus-toggle')
    click('.beats [aria-pressed]:nth-of-type(3)')
    click('[data-source-id="segment-0"]')
    click('[data-source-id="segment-1"]')
    advance(960)
    assert "60%" in focus("weight")["label"]
    click('[data-source-id="segment-2"]')
    advance(950)
    assert "30%" in focus("weight")["label"]
    close_width = model_width()
    click("nav [data-step=embedding]")
    advance(930)
    check("embedding", "focus")
    stack_width = model_width()
    advance(1250)
    check("embedding", "idle")
    assert stack_width * 1.08 < min(close_width, model_width()), (stack_width, close_width, model_width())
    click(".lookup-button")
    check("embedding", "idle")
    click(".focus-toggle")
    advance(2000)
    check("embedding", "explain")
    assert page.locator(".vector-plot").count() == 1
    click("nav .home")
    advance(220)
    click(".help")
    click(".guide .close")
    check("intro", "idle")
    assert not errors, errors
    click(".motion-mode")
    click("nav [data-step=input]")
    check("input", "idle")
    click(".motion-mode")
    click("nav [data-step=output]")
    check("output", "focus")
    advance(2200)
    check("output", "idle")
    click(".focus-toggle")
    check("output", "explain")
    click(".focus-toggle")
    advance(860)
    check("output", "idle")
    assert not page.locator(".story").count()
    print("PASS 15 tracked parts, pause/resume, replay, manual selection, crossfade, help and motion setting.", flush=True)
    original.dispose()
    page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=os.environ.get("DEMO_CHROME", str(CHROME) if CHROME.exists() else None),
            args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        )
        try:
            run(browser)
        finally:
            browser.close()
