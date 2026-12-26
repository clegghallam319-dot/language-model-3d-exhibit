"""Exercise the local Vue module and its public component API without recording video."""
import argparse
import json
import os
import struct
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OFFLINE = ROOT / "探秘语言模型-3D交互展.html"
CHROME = Path(os.environ.get("ProgramFiles", "C:/Program Files")) / "Google/Chrome/Application/chrome.exe"
LESSON = json.loads((ROOT / "src/data/demo/lesson.json").read_text(encoding="utf-8"))


def check_attention(page, weights, visible):
    expect(page.locator("[data-weight-for]")).to_have_text([f"{w}%" for w in weights])
    expect(page.locator('.graph-node span')).to_have_text([f"{w}%" for w in weights])
    expect(page.locator('[data-masked="true"]')).to_have_count(4 - visible)
    expect(page.locator('[data-link]')).to_have_count(visible)
    for i, weight in enumerate(weights):
        expect(page.locator(f'[data-link="segment-{i}"]')).to_have_count(int(weight > 0))
        bar = page.locator(".weight-track i").nth(i)
        actual = bar.evaluate("b => b.getBoundingClientRect().width / b.parentElement.clientWidth")
        assert abs(actual - weight / 100) < 0.01
    bounds = page.locator(".links").bounding_box()
    assert 55 <= bounds["height"] <= 245, bounds
    expect(page.locator(".graph-node").first).to_be_in_viewport()


class QuietServer(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


@contextmanager
def serve(directory):
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietServer, directory=str(directory))) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}/"
        finally:
            server.shutdown()
            thread.join()


def select_step(page, name):
    page.locator(f'nav [data-step="{name}"]').click()
    expect(page.locator(".explanation")).to_have_attribute("data-topic", name)


def check_token(page, token):
    expect(page.locator(".sentence .lit")).to_have_text(token["text"])
    expect(page.locator(".identity strong")).to_have_text(token["text"])
    expect(page.locator(".identity b")).to_have_text([str(token["tokenId"]),str(token["position"])])
    expect(page.locator('.token-chart [aria-pressed="true"]')).to_have_attribute("data-item-id", token["itemId"])


def snapshot(page, name):
    if args.screenshots:
        page.screenshot(path=args.screenshots / (name + ".png"), full_page=True, animations="disabled")


def check_offline(browser):
    context = browser.new_context(offline=True, viewport={"width":1366,"height":768}, reduced_motion="reduce")
    page = context.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    requests = []
    page.on("request", lambda req: requests.append(req.url))
    page.goto(OFFLINE.as_uri())
    expect(page.locator('.viewer')).to_have_attribute("data-model-state","ready",timeout=20000)
    snapshot(page,"overview")
    select_step(page,"input")
    for token in LESSON["tokens"]:
        page.locator(f'[data-item-id="{token["itemId"]}"]').click()
        check_token(page,token)
    page.locator('.sentence button').nth(4).press("Enter")
    check_token(page,LESSON["tokens"][4])
    snapshot(page,"input")
    select_step(page,"embedding")
    expect(page.locator('.next-step')).to_be_disabled()
    page.locator('.lookup-button').press("Space")
    expect(page.locator('.next-step')).to_be_enabled()
    expect(page.locator('.vector-plot b')).to_have_text(['0.72','-0.31','0.47','-0.09'])
    page.locator('.pin').click()
    page.locator('.sentence button').nth(2).click()
    expect(page.locator('.vector-plot b')).to_have_text(['0.20','-0.50','0.80','0.10'])
    expect(page.locator('.vector-plot small')).to_have_text(['0.72','-0.31','0.47','-0.09'])
    page.locator('.vector-plot button').nth(1).click()
    expect(page.locator('.callout')).to_contain_text('-0.50')
    page.keyboard.press('Escape')
    expect(page.locator('.story')).to_have_count(0)
    snapshot(page,"embedding")
    select_step(page,"attention")
    for i,part in enumerate(LESSON['attention']['segments']):
        row = page.locator('.heat-row:not(.axes)').nth(i)
        row.locator('.select-row').click()
        expect(row.locator('.select-row')).to_have_attribute('aria-pressed','true')
        weights = LESSON['attention']['examples'][part['itemId']]
        expect(row.locator('.weight')).to_have_text([str(c['weight'])+'%' if j<=i else '–' for j,c in enumerate(weights)])
        expect(page.locator('[data-masked="true"]')).to_have_count(3-i)
        expect(page.locator('.sentence .lit')).to_have_text(part['text'])
    snapshot(page,"attention")
    page.get_by_role('button',name='读到晚饭，参考食材 50%').click()
    expect(page.locator('.callout')).to_contain_text('50%')
    expect(page.locator('.story p')).to_contain_text('番茄、鸡蛋和面条')
    expect(page.locator('.sentence .lit')).to_have_text('晚饭')
    page.get_by_role('button',name='读到提问，参考家里有 15%').click()
    expect(page.locator('.callout')).to_contain_text('15%')
    expect(page.locator('.heat-row.current .weight[aria-pressed=true]')).to_have_text('15%')
    select_step(page,"ffn")
    for i in range(4):
        page.locator('.network-stops button').nth(i).click()
        expect(page.locator('.network-grid .chosen')).to_have_count(1)
        expect(page.locator('.network-grid .chosen button:not(.select-stage)')).to_have_count([4,6,6,4][i])
    page.locator('.network-grid>div').nth(1).locator('button').nth(2).click()
    expect(page.locator('.network-grid .inspected')).to_have_text(['-1.02','0'])
    expect(page.locator('.callout')).to_contain_text('-1.02 → 0.00')
    page.locator('.learn-more').click()
    expect(page.locator('.calculation')).to_contain_text('-1.015')
    page.keyboard.press('Escape')
    snapshot(page,"ffn")
    select_step(page,"output")
    # Temperature adjusts a distribution, without adding a token or changing the branch.
    page.locator('#temperature').fill('0.5')
    expect(page.locator('.prediction-line strong')).to_have_text(['85%','12%','3%'])
    page.locator('.prediction-line').nth(1).click()
    expect(page.locator('.callout')).to_contain_text('12%')
    expect(page.locator('.live-answer mark')).to_have_count(0)
    page.locator('.focus-toggle').click()
    page.locator('.reset-temp').click()
    page.locator('.sample-one').click()
    assert page.locator('.live-answer mark').inner_text() in ('可以','建议','不妨')
    page.locator('.undo-word').click()
    expect(page.locator('.live-answer mark')).to_have_count(0)
    for i,frame in enumerate(LESSON['output']['frames']):
        expect(page.locator('.prediction-line b')).to_have_text([c['text'] for c in frame['candidates']])
        expect(page.locator('.prediction-line strong')).to_have_text([str(c['weight'])+'%' for c in frame['candidates']])
        page.locator('.answer-options button').first.click()
        expect(page.locator('.live-answer mark')).to_have_text(frame['selected'])
    expect(page.locator('.live-answer strong')).to_have_text(LESSON['answer'])
    expect(page.locator('.history button')).to_have_count(8)
    snapshot(page,"output")
    page.locator('.history button').nth(3).click()
    expect(page.locator('.live-answer strong')).to_have_text('可以做一')
    for i in [2,0,0,0]:
        page.locator('.answer-options button').nth(i).click()
    expect(page.locator('.live-answer strong')).to_have_text('可以做一道番茄炒蛋。')
    page.locator('.next-step').click()
    expect(page.locator('.answer-bubble')).to_have_text('可以做一道番茄炒蛋。')
    page.locator('.start').click()
    check_token(page,LESSON["tokens"][2])
    assert not [r for r in requests if r.startswith(('http:', 'https:'))], requests
    context.close()
    print("PASS offline: 13 tokens, keyboard, comparison, causal masks, ReLU inspection, temperature, branches and recap.")


def check_touch(browser):
    page=browser.new_page(has_touch=True,is_mobile=True,viewport={"width":375,"height":667},reduced_motion='reduce',offline=True)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(OFFLINE.as_uri())
    expect(page.locator('.viewer')).to_have_attribute('data-model-state','ready',timeout=20000)
    page.locator('.start').tap()
    page.locator('[data-layer="output"]').tap()
    page.locator('.prediction-line').last.tap()
    expect(page.locator('.callout')).to_contain_text('12%')
    page.locator('.focus-toggle').tap()
    page.locator('.answer-options button').last.tap()
    expect(page.locator('.live-answer mark')).to_have_text('不妨')
    page.locator('.undo-word').tap()
    expect(page.locator('.live-answer mark')).to_have_count(0)
    page.close()
    print("PASS touch: inspect smallest candidate, accept and undo.")


def check_guide(browser):
    page = browser.new_page(viewport={"width":1366,"height":768}, has_touch=True, offline=True, reduced_motion='reduce')
    page.on('pageerror', lambda error:errors.append(str(error)))
    page.goto(OFFLINE.as_uri())
    page.locator('.help').tap()
    expect(page.locator('.guide[open]')).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator('dialog[open]')).to_have_count(0)
    page.locator('.start').tap()
    page.locator('.start').tap()
    for step in ('input','embedding','attention','ffn','output'):
        expect(page.locator('.explanation')).to_have_attribute('data-topic',step)
        page.locator('.learn-more').tap()
        expect(page.locator('.principle[open]')).to_be_visible()
        expect(page.locator('#explain-title')).to_be_visible()
        page.keyboard.press('Escape')
        expect(page.locator('.learn-more')).to_be_focused()
        if step == 'embedding':
            page.locator('.lookup-button').tap()
        if step != 'output':
            page.locator('.next-step').tap()
    expect(page.locator('.next-step')).to_be_disabled()
    page.close()
    print("PASS help, all five principle dialogs, return of focus and navigation.")


def check_fallback(browser):
    with serve(ROOT / "dist") as url:
        page = browser.new_page(reduced_motion='reduce')
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(url)
        expect(page.locator('.viewer')).to_have_attribute("data-model-state","ready",timeout=20000)
        page.route("**/models/language-model.glb",lambda route:route.abort())
        page.reload()
        expect(page.locator('.viewer')).to_have_attribute("data-model-state","failed")
        select_step(page,"input")
        page.locator('[data-item-id="token-04"]').click()
        check_token(page,LESSON["tokens"][4])
        select_step(page,"embedding")
        page.locator('.lookup-button').click()
        expect(page.locator('.vector-plot button')).to_have_count(4)
        select_step(page,"output")
        page.locator('.answer-options button').nth(1).click()
        expect(page.locator('.live-answer mark')).to_have_text('建议')
        page.close()
    print("PASS HTTP model, missing file, fallback data and branch selection.")


def alternate_model():
    # A different root, scale, surface colour and named anchors. Only served inside this test.
    glb = (ROOT / "public/models/token-card.glb").read_bytes()
    end = 20 + struct.unpack_from("<I", glb, 12)[0]
    doc = json.loads(glb[20:end])
    root = doc["nodes"][0]
    root.update(name="new_card", scale=[0.01,0.01,0.01])
    doc["materials"][2]["pbrMetallicRoughness"]["baseColorFactor"] = [0.24,0.05,0.36,1]
    for name, x in [("segment-0",-3), ("segment-1",-1), ("segment-2",1), ("segment-3",3), ("query",0.5)]:
        root["children"].append(len(doc["nodes"]))
        doc["nodes"].append({"name":name, "translation":[x,0,0]})
    payload = json.dumps(doc).encode()
    payload += b" " * (-len(payload) % 4)
    length = 20 + len(payload) + len(glb) - end
    return struct.pack("<4sIII4s", b"glTF", 2, length, len(payload), b"JSON") + payload + glb[end:]


def check_host(browser):
    with serve(ROOT / "node_modules/.vite/host-check") as url:
        page = browser.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("**/other.glb", lambda route: route.fulfill(body=alternate_model(), content_type="model/gltf-binary"))
        page.goto(url + "tests/host.html")
        page.locator(".start").click()
        expect(page.locator(".question-strip")).to_have_count(0)
        expect(page.locator(".token-figure")).to_have_attribute("data-asset-state", "loaded")
        page.locator("#egg").click()
        expect(page.locator("output")).to_have_text("input/token-04/0")
        expect(page.get_by_test_id("token-text")).to_have_text("鸡蛋")
        before = page.locator("canvas").screenshot()
        with page.expect_response("**/other.glb"):
            page.locator("#replace").click()
        expect(page.locator(".token-figure")).to_have_attribute("data-asset-state", "loaded")
        assert page.locator("canvas").screenshot() != before
        page.locator('[data-item-id="token-06"]').click()
        expect(page.locator("output")).to_have_text("input/token-06/0")
        page.locator("#wrong").click()
        expect(page.locator(".token-figure")).to_have_attribute("data-asset-state", "failed")
        page.locator("#attention").click()
        expect(page.locator(".attention-graph")).to_have_attribute("data-anchor-state", "loaded")
        page.locator('[data-source-id="segment-1"]').click()
        expect(page.locator("output")).to_have_text("attention/segment-1/0")
        check_attention(page, [40,60,0,0], 2)
        page.locator("#output").click()
        expect(page.locator(".playback")).to_have_count(0)
        page.locator("#next").click()
        expect(page.get_by_test_id("generated")).to_have_text("可以")
        page.locator("#reset").click()
        expect(page.locator("output")).to_have_text("output//0")
        page.close()
    print("PASS isolated host: public controls, two-way state, replacement GLB, wrong root and attention anchors.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--screenshots", type=Path)
    args = parser.parse_args()
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=os.environ.get("DEMO_CHROME", str(CHROME) if CHROME.exists() else None),
            args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        )
        errors = []
        for test in (check_guide, check_host, check_fallback, check_touch, check_offline):
            test(browser)
            assert not errors, errors
        browser.close()
