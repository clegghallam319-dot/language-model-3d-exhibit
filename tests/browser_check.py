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
LESSON = json.loads((ROOT / "src/hunyuan/sample.json").read_text(encoding="utf-8"))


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
    expect(page.locator(".learning.hy")).to_have_attribute("data-experiment", name)


def check_token(page, token):
    expect(page.locator(".sentence .lit")).to_have_text(token["text"])
    expect(page.locator(".hy-id b")).to_have_text(str(token["id"]))
    expect(page.locator('.hy-panel .hy-keygrid [aria-pressed="true"] small')).to_have_text(str(token["id"]))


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
    page.locator('.start').click()
    page.locator('.start').click()
    expect(page.locator(".hy-id b")).to_have_text("37508")
    for token in LESSON["tokens"]:
        page.locator('.hy-keygrid button', has_text=token['text']).first.click()
        check_token(page, token)
    page.locator('.sentence button').nth(4).press("Enter")
    check_token(page,LESSON["tokens"][4])
    snapshot(page,"input")
    select_step(page,"embedding")
    expect(page.locator('.next-step')).to_be_disabled()
    page.locator('.hy-open').press("Space")
    expect(page.locator('.next-step')).to_be_enabled()
    expect(page.locator('.hy-bars b')).to_have_text(['0.00812','-0.02954','-0.02808','0.00068'])
    page.locator('.hy-pin').click()
    page.locator('.sentence button').nth(2).click()
    expect(page.locator('.hy-bars b')).to_have_text(['0.00043','0.00699','-0.01215','-0.01245'])
    expect(page.locator('.hy-reference')).to_have_count(4)
    expect(page.locator('.hy-reference').first).to_have_attribute('title', '鸡蛋 · 0.00812')
    page.locator('.hy-bars button').nth(1).click()
    expect(page.locator('.callout')).to_contain_text('0.00699')
    page.keyboard.press('Escape')
    expect(page.locator('.story')).to_have_count(0)
    snapshot(page,"embedding")
    select_step(page,"attention")
    # Check each reading stop, including the two prefix markers' separate share.
    for i,position in enumerate([1,7,8,11]):
        part = page.locator('.reading-stops button').nth(i)
        part.click()
        expect(part).to_have_attribute('aria-pressed','true')
        t = LESSON['tokens'][position]
        w = t['weights']
        parts = [sum(w[:2]), sum(w[2:8]), w[8], sum(w[9:]), t['control']]
        expect(page.locator('.hy-bars b')).to_have_text(
            [f'{100*p:.2f}%' if j <= i or j == 4 else '未读' for j,p in enumerate(parts)])
        expect(page.locator('[data-masked="true"]')).to_have_count(3-i)
        expect(page.locator('.sentence .lit')).to_have_text(t['text'])
    snapshot(page,"attention")
    page.locator('.hy-bars button').first.click()
    expect(page.locator('.callout')).to_contain_text('1.87%')
    expect(page.locator('.story p')).to_contain_text('1.87%')
    page.keyboard.press('Escape')
    page.locator('.sentence button').nth(2).click()
    select_step(page,"ffn")
    for i in range(4):
        page.locator('.network-stops button').nth(i).click()
        expect(page.locator('.hy-bars button')).to_have_count([4,6,6,4][i])
    page.locator('[data-stage="1"]').click()
    page.locator('.hy-bars button').nth(1).click()
    expect(page.locator('.callout')).to_contain_text('-0.05897 → -0.00003')
    page.locator('.hy-source').click()
    expect(page.locator('.hy-about')).to_contain_text('SiLU')
    page.keyboard.press('Escape')
    snapshot(page,"ffn")
    select_step(page,"output")
    expect(page.locator('.hy-bars b')).to_have_text(['85.98%','2.77%','2.72%','8.53%'])
    page.locator('.hy-bars button').nth(1).click()
    expect(page.locator('.callout')).to_contain_text('2.77%')
    expect(page.locator('.undo-word')).to_have_count(0)
    page.locator('.focus-toggle').click()
    page.locator('.answer-options button').last.click()
    expect(page.locator('.live-answer strong')).to_contain_text('番茄蛋')
    page.locator('.undo-word').click()
    expect(page.locator('.undo-word')).to_have_count(0)
    choices = LESSON['paths'][1]['choices']
    answer = LESSON['paths'][1]['prefix']
    for i in [0,0,0]:
        expect(page.locator('.hy-bars button span')).to_have_text([{'。':'句号','。\n':'句号换行','，':'逗号'}.get(c['text'], c['text']) for c in choices])
        expect(page.locator('.hy-bars button b')).to_have_text([f"{c['p']*100:.2f}%" for c in choices])
        page.locator('.answer-options button').nth(i).click()
        answer += choices[i]['text']
        choices = choices[i].get('next')
    expect(page.locator('.live-answer strong')).to_have_text(answer)
    snapshot(page,'output')
    page.locator('.next-step').click()
    expect(page.locator('.answer-bubble')).to_contain_text(answer)
    page.locator('.start').click()
    check_token(page,LESSON['tokens'][2])
    assert not [r for r in requests if r.startswith(('http:', 'https:'))]
    context.close()
    print("PASS offline: 12 tokens, comparison, masking, gating, probability, undo and recap.")


def check_touch(browser):
    page=browser.new_page(has_touch=True,is_mobile=True,viewport={"width":375,"height":667},reduced_motion='reduce',offline=True)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(OFFLINE.as_uri())
    expect(page.locator('.viewer')).to_have_attribute('data-model-state','ready',timeout=20000)
    page.locator('.start').tap()
    page.locator('[data-layer="output"]').tap()
    page.locator('.hy-bars button').last.tap()
    expect(page.locator('.callout')).to_contain_text('2.72%')
    page.locator('.focus-toggle').tap()
    page.locator('.answer-options button').last.tap()
    expect(page.locator('.live-answer strong')).to_contain_text('番茄蛋')
    page.locator('.undo-word').tap()
    expect(page.locator('.undo-word')).to_have_count(0)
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
        expect(page.locator('.learning.hy')).to_have_attribute('data-experiment',step)
        page.locator('.hy-source').tap()
        expect(page.locator('.hy-about[open]')).to_be_visible()
        expect(page.locator('.hy-about')).to_contain_text('Hunyuan-0.5B-Instruct')
        page.keyboard.press('Escape')
        expect(page.locator('.hy-source')).to_be_focused()
        if step == 'embedding':
            page.locator('.hy-open').tap()
        if step != 'output':
            page.locator('.next-step').tap()
    expect(page.locator('.hy-bars')).to_contain_text('85.98%')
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
        page.locator('.start').click()
        select_step(page,"input")
        page.locator('[data-item-id="token-04"]').click()
        check_token(page,LESSON["tokens"][4])
        select_step(page,"embedding")
        page.locator('.hy-open').click()
        expect(page.locator('.hy-bars button')).to_have_count(4)
        select_step(page,"output")
        page.locator('.answer-options button').nth(1).click()
        expect(page.locator('.live-answer strong')).to_contain_text('番茄炒')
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
