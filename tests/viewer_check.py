"""Run `python tests/viewer_check.py` against the existing portable exhibition."""
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


OFFLINE = Path(__file__).resolve().parents[1] / "探秘语言模型-3D交互展.html"
CHROME = Path(os.environ.get("ProgramFiles", "C:/Program Files")) / "Google/Chrome/Application/chrome.exe"
STEPS = ("input", "embedding", "attention", "ffn", "output")


def after_draw(page):
    # The viewer draws on requestAnimationFrame and Vue then updates the leader lines.
    page.evaluate("() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))")


def ready(page, step):
    expect(page.locator("nav [aria-current]")).to_have_attribute("data-step", step)
    expect(page.locator(".viewer")).to_have_attribute("data-model-state", "ready", timeout=15000)
    expect(page.locator(".viewport canvas")).to_be_visible()
    if step != "intro":
        expect(page.locator(".explanation")).to_have_attribute("data-topic", step)
    after_draw(page)


def projection(page):
    """Compare actual projected layer positions, independent of the control text."""
    after_draw(page)
    points = page.locator(".leaders circle").evaluate_all(
        "nodes => nodes.map(n => [n.cx.baseVal.value, n.cy.baseVal.value])"
    )
    assert len(points) == 5, points
    return points


def spread(points):
    return points[0][1] - points[-1][1]


def check_controls(page):
    page.locator(".start").click()
    after_draw(page)
    slider = page.get_by_role("slider", name="模型拆解程度")
    bar = page.locator(".viewer-bar")
    expect(slider).to_have_value("100")
    initial = projection(page)
    bar.get_by_label("合拢模型").click()
    expect(slider).to_have_value("0")
    collapsed = spread(projection(page))
    assert 0 < collapsed < spread(initial)
    bar.get_by_label("拆开模型").click()
    expect(slider).to_have_value("100")
    assert projection(page) == initial

    track = slider.bounding_box()
    y = track["y"] + track["height"] / 2
    page.mouse.move(track["x"] + track["width"] - 9, y)
    page.mouse.down()
    page.mouse.move(track["x"] + track["width"] / 2, y, steps=4)
    page.mouse.up()
    assert 47 <= int(slider.input_value()) <= 53
    assert collapsed < spread(projection(page)) < spread(initial)

    bar.get_by_label("复位视角").click()
    expect(slider).to_have_value("100")
    bar.get_by_label("放大").click()
    assert spread(projection(page)) > spread(initial)
    bar.get_by_label("缩小").click()
    assert projection(page) == initial

    # Start and release over the model. A rotation must not activate a layer.
    box = page.locator(".viewport canvas").bounding_box()
    x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    page.mouse.move(x, y)
    expect(page.locator("[data-layer].hot")).to_have_count(1)
    page.mouse.down()
    page.mouse.move(x + 70, y + 38, steps=4)
    expect(page.locator(".viewport.grabbed")).to_be_visible()
    page.mouse.up()
    page.mouse.move(0, 0)
    ready(page, "intro")
    assert projection(page) != initial
    bar.get_by_label("放大").click()
    bar.get_by_label("复位视角").click()
    assert projection(page) == initial
    page.locator(".viewport").press("ArrowUp")
    assert projection(page) != initial
    bar.get_by_label("复位视角").click()
    assert projection(page) == initial
    print("PASS assembly, slider, zoom, drag vs click, keyboard rotation and reset.")


def pick(page, dx, y):
    # Hit the visible mesh with a real mouse, using offsets measured in canvas heights.
    box = page.locator(".viewport canvas").bounding_box()
    x = box["x"] + box["width"] / 2 + dx * box["height"]
    y = box["y"] + y * box["height"]
    page.mouse.move(x, y)
    expect(page.locator(".viewport")).to_have_css("cursor", "pointer")
    page.mouse.click(x, y)
    after_draw(page)


def check_picking(page):
    # The bottom deck is aligned with the first projected leader.
    height = page.locator(".viewport canvas").bounding_box()["height"]
    pick(page, 0, projection(page)[0][1] / height)
    ready(page, "input")
    expect(page.locator(".identity strong")).to_have_text("番茄")
    pick(page, .155, .39)
    expect(page.locator(".identity strong")).to_have_text("鸡蛋")
    expect(page.locator(".identity b").first).to_have_text("109")
    expect(page.locator(".sentence .lit")).to_have_text("鸡蛋")

    page.locator('nav [data-step="embedding"]').click()
    ready(page, "embedding")
    expect(page.locator('.lookup-example')).to_contain_text("编号 109")
    page.locator('.open-vector').click()
    after_draw(page)
    pick(page, -.455, .49)
    expect(page.locator('.lookup-example')).to_contain_text("编号 114")
    expect(page.locator(".sentence .lit")).to_have_text("家里")

    page.locator('nav [data-step="attention"]').click()
    ready(page, "attention")
    expect(page.locator('.heat-row.current button.weight')).to_have_count(4)
    pick(page, -.15, .64)
    expect(page.locator('[data-source-id="segment-1"]')).to_have_attribute("aria-pressed", "true")
    expect(page.locator('.heat-row.current .weight')).to_have_text(["40%", "60%", "–", "–"])
    expect(page.locator('.heat-row.current button.weight')).to_have_count(2)
    expect(page.locator('[data-masked="true"]')).to_have_count(2)

    page.locator('nav [data-step="ffn"]').click()
    ready(page, "ffn")
    pick(page, .115, .69)
    expect(page.locator('[data-stage="2"]')).to_have_attribute("aria-pressed", "true")
    expect(page.locator(".network-grid .chosen button:not(.select-stage)")).to_have_count(6)
    expect(page.locator(".network-grid .chosen .minus")).to_have_count(0)

    page.locator('nav [data-step="output"]').click()
    ready(page, "output")
    pick(page, -.32, .46)
    expect(page.locator(".live-answer strong")).to_have_text("可以")
    expect(page.locator(".prediction-line b").first).to_have_text("做")
    print("PASS 3D ray picking in overview and all five teaching scenes.")


def check_labels(page):
    for step in STEPS:
        page.locator('nav [data-step="intro"]').click()
        ready(page, "intro")
        expect(page.locator("[data-layer]")).to_have_count(5)
        page.locator(f'[data-layer="{step}"]').click()
        ready(page, step)
    expect(page.locator(".live-answer mark")).to_have_count(0)
    print("PASS all five layer labels and return to overview.")


def check_fallback(page):
    viewer = page.locator(".viewer")
    expect(viewer).to_have_attribute("data-model-state", "flat")
    expect(viewer.locator(".model-status")).to_be_visible()
    expect(viewer.locator("canvas")).to_be_hidden()
    expect(viewer.locator(".viewer-bar")).to_have_count(0)
    page.locator('.start').click()
    page.locator('[data-layer="input"]').click()
    expect(viewer).to_have_attribute("data-model-state", "flat")
    page.locator('[data-item-id="token-04"]').click()
    expect(page.locator(".identity strong")).to_have_text("鸡蛋")
    page.locator('nav [data-step="attention"]').click()
    page.locator('[data-source-id="segment-1"]').click()
    expect(page.locator('.heat-row.current button.weight')).to_have_count(2)
    print("PASS WebGL unavailable: labels, flat cards and attention still work.")


def run(browser, webgl):
    page = browser.new_page(offline=True, reduced_motion="reduce", viewport={"width": 1366, "height": 768})
    errors, external = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda req: external.append(req.url) if req.url.startswith(("http:", "https:")) else None)
    if not webgl:
        page.add_init_script("""
          const original = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function(kind, ...args) {
            return kind.startsWith('webgl') ? null : original.call(this, kind, ...args);
          };
        """)
    try:
        page.goto(OFFLINE.as_uri())
        if webgl:
            ready(page, "intro")
            check_controls(page)
            check_picking(page)
            check_labels(page)
        else:
            check_fallback(page)
        assert not external, external
        assert not errors, errors
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=os.environ.get("DEMO_CHROME", str(CHROME) if CHROME.exists() else None),
            args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        )
        run(browser, webgl=True)
        run(browser, webgl=False)
        browser.close()
        print("PASS portable HTML made no HTTP requests and raised no page errors.")
