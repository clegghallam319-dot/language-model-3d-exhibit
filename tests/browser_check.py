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


def select_step(page, name):
    page.locator(f'nav [data-step="{name}"]').click()
    expect(page.locator(".lm-scenes")).to_have_attribute("data-scene", name)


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


def check_token(page, token):
    expect(page.get_by_test_id("question").locator("mark")).to_have_text(token["text"])
    for field, key in [("token-text", "text"), ("token-id", "tokenId"), ("token-position", "position")]:
        expect(page.get_by_test_id(field)).to_have_text(str(token[key]))
    expect(page.locator('.token-card[aria-pressed="true"]')).to_have_attribute("data-item-id", token["itemId"])


def snapshot(page, name):
    if args.screenshots:
        page.screenshot(path=args.screenshots / (name + ".png"), full_page=True, animations="disabled")


def check_offline(browser):
    context = browser.new_context(offline=True, viewport={"width": 1366, "height": 768})
    page = context.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    requests = []
    page.on("request", lambda req: requests.append(req.url))
    page.goto(OFFLINE.as_uri())
    expect(page.locator(".question-bubble")).to_have_text(LESSON["question"])
    page.locator(".start").click()
    expect(page.locator(".token-figure")).to_have_attribute("data-asset-state", "loaded")
    expect(page.locator(".model-host canvas")).to_be_visible()
    for i, token in enumerate(LESSON["tokens"]):
        page.locator(".token-card").nth(i).click()
        check_token(page, token)
    page.locator(".reset").click()
    check_token(page, LESSON["tokens"][2])
    page.locator('[data-range="token-04"]').click()
    check_token(page, LESSON["tokens"][4])
    snapshot(page, "input")
    page.locator('[data-item-id="token-06"]').press("Enter")
    check_token(page, LESSON["tokens"][6])
    select_step(page, "embedding")
    expect(page.get_by_test_id("question").locator("mark")).to_have_text("面条")
    expect(page.get_by_test_id("embedding-vector")).to_have_text("[0.54, -0.23, 0.68, -0.17]")
    page.locator(".lookup-heading button").click()
    expect(page.locator(".vector-bars")).to_have_count(0)
    page.locator('[data-row="109"]').click()
    expect(page.locator(".vector-bars b")).to_have_text(["0.72", "-0.31", "0.47", "-0.09"])
    expect(page.get_by_test_id("question").locator("mark")).to_have_text("鸡蛋")
    select_step(page, "attention")
    expect(page.get_by_test_id("question")).to_have_text(LESSON["question"])
    check_attention(page, [15,45,20,20], 4)
    snapshot(page, "attention-all")
    for i, weights in [(1, [40,60,0,0]), (0, [100,0,0,0]), (2, [20,50,30,0]), (3, [15,45,20,20])]:
        page.locator(f'[data-source-id="segment-{i}"]').click()
        check_attention(page, weights, i + 1)
        expect(page.get_by_test_id("question").locator("mark")).to_have_text(LESSON["attention"]["segments"][i]["text"])
    page.locator('[data-range="segment-1"]').click()
    check_attention(page, [40,60,0,0], 2)
    snapshot(page, "attention-mask")
    page.locator(".reset").click()
    check_attention(page, [15,45,20,20], 4)
    select_step(page, "ffn")
    expect(page.get_by_test_id("question").locator("mark")).to_have_text("鸡蛋")
    page.locator('[data-range="token-02"]').click()
    page.locator('[data-stage="2"]').click()
    expect(page.locator(".vector-bars b")).to_have_count(6)
    assert all(float(x) >= 0 for x in page.locator(".vector-bars b").all_text_contents())
    page.get_by_text("走一步", exact=True).click()
    expect(page.locator('[data-stage="3"]')).to_have_attribute("aria-pressed", "true")
    expect(page.locator(".vector-bars b")).to_have_count(4)
    page.locator(".playback .primary").click()
    expect(page.locator(".playback .primary")).to_have_text("暂停")
    select_step(page, "output")
    expect(page.locator(".playback .primary")).to_have_text("自动播放")
    expect(page.get_by_test_id("question").locator("mark")).to_have_count(0)
    text = ""
    for frame in LESSON["output"]["frames"]:
        expect(page.get_by_test_id("next-token")).to_have_text(frame["selected"])
        expect(page.locator("[data-candidate] b")).to_have_text([str(c["weight"]) + "%" for c in frame["candidates"]])
        page.get_by_text("接一块", exact=True).click()
        text += frame["selected"]
        expect(page.get_by_test_id("generated")).to_have_text(text)
        expect(page.get_by_test_id("context")).to_contain_text(text)
    expect(page.locator(".final-answer")).to_have_text(LESSON["answer"])
    expect(page.get_by_text("接一块", exact=True)).to_be_disabled()
    page.locator('[data-frame="3"]').click()
    expect(page.get_by_test_id("generated")).to_have_text("可以做一")
    page.get_by_text("退一步", exact=True).click()
    expect(page.get_by_test_id("generated")).to_have_text("可以做")
    page.locator(".playback .primary").click()
    expect(page.get_by_test_id("generated")).to_have_text("可以做一")
    page.locator(".playback .primary").click()
    page.wait_for_timeout(2800)
    expect(page.get_by_test_id("generated")).to_have_text("可以做一")
    page.locator(".playback .primary").click()
    select_step(page, "attention")
    page.wait_for_timeout(2800)
    select_step(page, "output")
    expect(page.get_by_test_id("generated")).to_have_text("可以做一")
    page.locator(".reset").click()
    expect(page.get_by_test_id("generated")).to_have_count(0)
    page.locator(".playback .primary").click()
    expect(page.locator(".final-answer")).to_have_text(LESSON["answer"], timeout=28000)
    page.get_by_text("重新播放", exact=True).click()
    expect(page.get_by_test_id("generated")).to_have_count(0)
    page.locator(".next-step").click()
    check_token(page, LESSON["tokens"][2])
    page.locator(".brand").click()
    expect(page.locator(".start")).to_be_visible()
    assert not [url for url in requests if url.startswith(("http:", "https:"))]
    context.close()
    print("PASS offline: 13 cards, keyboard, lookup, four masks, FFN, all output frames, playback and review.")


def check_touch(browser):
    context = browser.new_context(viewport={"width":390, "height":844}, is_mobile=True, has_touch=True)
    page = context.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(OFFLINE.as_uri())
    page.locator(".start").tap()
    page.locator('[data-item-id="token-06"]').tap()
    check_token(page, LESSON["tokens"][6])
    snapshot(page, "touch-cards")
    page.locator('[data-step="attention"]').tap()
    page.locator('[data-source-id="segment-1"]').tap()
    check_attention(page, [40,60,0,0], 2)
    snapshot(page, "touch-mask")
    page.locator('[data-step="output"]').tap()
    page.get_by_text("接一块", exact=True).tap()
    expect(page.get_by_test_id("generated")).to_have_text("可以")
    for width in [320, 390, 768, 900, 1024, 1280]:
        page.set_viewport_size({"width":width, "height":844})
        for step in ["input","embedding","attention","ffn","output"]:
            select_step(page, step)
            if step == "ffn":
                page.locator('[data-stage="1"]').tap()
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), (width, step)
    context.close()
    print("PASS touch: selection, masking, output and six viewport widths.")


def check_guide(browser):
    page = browser.new_page(viewport={"width":1366, "height":768}, has_touch=True, offline=True)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(OFFLINE.as_uri())
    expect(page.locator("nav button")).to_contain_text(["模型总览", "词元输入", "词元嵌入", "注意力机制", "前馈网络", "输出预测"])
    page.locator(".start").tap()
    prompt = page.locator(".guide-prompt p")
    demo = page.get_by_role("button", name="看示范")
    expect(prompt).to_contain_text("鸡蛋")
    expect(page.locator('[data-item-id="token-04"] .try-dot')).to_be_visible()
    demo.tap()
    check_token(page, LESSON["tokens"][4])
    expect(prompt).to_contain_text("面条")
    page.locator(".next-step").tap()
    demo.tap()
    expect(page.get_by_test_id("embedding-vector")).to_have_text("[0.54, -0.23, 0.68, -0.17]")
    page.locator(".lookup-heading button").tap()
    expect(prompt).to_contain_text("看彩条")
    demo.tap()
    expect(page.locator(".vector-bars")).to_be_visible()
    page.locator(".next-step").tap()
    demo.tap()
    check_attention(page, [40,60,0,0], 2)
    expect(prompt).to_contain_text("2 段变灰了")
    demo.tap()
    check_attention(page, [15,45,20,20], 4)
    page.locator(".next-step").tap()
    expect(prompt).to_contain_text("走一步")
    page.locator(".forward").tap()
    expect(prompt).to_contain_text("6 个")
    page.locator(".forward").tap()
    expect(page.locator(".vector-bars .neg")).to_have_count(0)
    expect(prompt).to_contain_text("变成了 0")
    page.locator(".next-step").tap()
    expect(prompt).to_contain_text("接一块")
    page.locator(".forward").tap()
    expect(prompt).to_contain_text("可以")
    page.locator(".home").tap()
    page.locator(".start").tap()
    check_token(page, LESSON["tokens"][2])
    page.close()
    print("PASS children's prompts, highlights, guided actions, next steps and restart.")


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


def check_fallback(browser):
    with serve(ROOT / "dist") as url:
        page = browser.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(url)
        select_step(page, "input")
        expect(page.locator(".token-figure")).to_have_attribute("data-asset-state", "loaded")
        page.route("**/models/token-card.glb", lambda route: route.abort())
        page.reload()
        select_step(page, "input")
        expect(page.locator(".token-figure")).to_have_attribute("data-asset-state", "failed")
        page.locator('[data-item-id="token-04"]').click()
        check_token(page, LESSON["tokens"][4])
        page.close()
    page = browser.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script("""
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...args) {
        if (type.startsWith('webgl')) return null;
        return getContext.call(this, type, ...args);
      };
    """)
    page.goto(OFFLINE.as_uri())
    select_step(page, "input")
    expect(page.locator(".token-figure")).to_have_attribute("data-asset-state", "flat")
    page.locator('[data-item-id="token-04"]').click()
    check_token(page, LESSON["tokens"][4])
    page.close()
    print("PASS HTTP asset, missing file, no WebGL.")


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

