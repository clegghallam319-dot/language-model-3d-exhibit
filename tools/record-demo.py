"""Record the actual offline exhibit using Playwright, Chrome, and H.264 FFmpeg.

Run from the project directory after npm run portable:
  python -m pip install playwright imageio-ffmpeg
  python tools/record-demo.py
Set DEMO_CHROME to override Chrome's path. A system ffmpeg is also supported.
The browser is offline. Only browser frames are used. Drag motion is sampled
frame by frame, with longer holds on the key results for classroom viewing.
"""
from base64 import b64decode
from datetime import datetime, timezone
from math import cos, pi
from pathlib import Path
import os
import shutil
import subprocess
import sys

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / '探秘语言模型-3D交互展.html'
DEST = ROOT / 'preview/演示.mp4'
FPS = 24
CHROME = Path(os.environ.get('ProgramFiles', 'C:/Program Files')) / 'Google/Chrome/Application/chrome.exe'


def record(page):
    client = page.context.new_cdp_session(page)
    frames = []
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.clock.install(time=datetime(2026, 1, 1, tzinfo=timezone.utc))
    page.goto(SOURCE.as_uri())
    page.locator('.viewer[data-model-state="ready"]').wait_for()
    # Control requestAnimationFrame independently of software GPU speed.
    page.clock.pause_at(datetime(2026, 1, 1, 0, 10, tzinfo=timezone.utc))

    def capture(ticks=1, elapsed=42):
        page.clock.fast_forward(elapsed)
        shot = client.send('Page.captureScreenshot', {'format': 'jpeg', 'quality': 98})
        frames.append((b64decode(shot['data']), ticks))

    def hold(seconds):
        capture(round(seconds * FPS), 250)

    def point(selector, fraction=.5):
        rect = page.locator(selector).bounding_box()
        assert rect, selector
        x, y = rect['x'] + rect['width'] * fraction, rect['y'] + rect['height'] / 2
        assert 0 < x < 1440 and 0 < y < 900, selector
        return x, y

    def click(selector):
        page.mouse.click(*point(selector))
        page.clock.fast_forward(60)

    def chapter(name):
        print('Recording', name, flush=True)
        click('[data-layer="input"]' if name == 'input' else '.next-step')
        page.locator(f'.lm-scenes[data-scene="{name}"]').wait_for()
        page.locator('.viewer[data-model-state="ready"]').wait_for()
        if name == 'input':
            page.locator('.token-figure[data-asset-state="loaded"]').wait_for()
        viewer = page.locator('.viewer')
        # Keep both camera transitions and the reading pauses in the recording.
        first = name == 'input'
        for _ in range(42 if first else 48):
            capture(ticks=1, elapsed=42)
        assert viewer.get_attribute('data-motion') == 'explain', name
        for i in range(3):
            for _ in range(18):
                capture(ticks=2, elapsed=84)
            assert page.locator('.beats [aria-pressed]').nth(i).get_attribute('aria-pressed') == 'true'
            capture(ticks=38, elapsed=1588)
        assert viewer.get_attribute('data-motion') == 'idle', name
        assert page.evaluate('document.documentElement.scrollHeight <= innerHeight + 1')

    def drag(start, end, steps):
        page.mouse.move(*start)
        page.mouse.down()
        for i in range(1, steps + 1):
            t = (1 - cos(i * pi / steps)) / 2
            page.mouse.move(*(a + (b - a) * t for a, b in zip(start, end)))
            capture()
        page.mouse.up()

    def slide(target, steps):
        slider = page.locator('.viewer-bar input')
        x, y = point('.viewer-bar input', 0)
        width = slider.bounding_box()['width']
        handle = x + 8.5 + (width - 17) * int(slider.input_value()) / 100
        drag((handle, y), (x + (width - 1 if target else 1), y), steps)
        assert int(slider.input_value()) == target

    print('Recording overview', flush=True)
    for _ in range(10):
        page.clock.fast_forward(60)
    hold(2.5)
    x, y = point('.viewport')
    drag((x, y), (x + 84, y + 10), 21)
    hold(.6)

    chapter('input')
    click('[data-item-id="token-04"]')
    assert page.get_by_test_id('token-text').inner_text() == '鸡蛋'
    for _ in range(11):
        capture(ticks=2, elapsed=83)
    hold(1.2)

    chapter('embedding')
    assert page.locator('[data-row="109"]').get_attribute('aria-pressed') == 'true'
    click('.vector-bars>div:nth-child(2) .probe')
    for _ in range(11):
        capture(ticks=2,elapsed=83)
    hold(1.1)

    chapter('attention')
    for idx, weights in ((1, ['40%', '60%', '0%', '0%']), (3, ['15%', '45%', '20%', '20%'])):
        click(f'[data-source-id="segment-{idx}"]')
        assert page.locator('.graph-node span').all_inner_texts() == weights
        for _ in range(15):
            capture(ticks=2, elapsed=83)
        hold(1.9)
    chapter('ffn')
    assert page.locator('[data-stage="3"]').get_attribute('aria-pressed') == 'true'
    hold(1.1)

    click('[data-stage="2"]')
    for _ in range(13):
        capture(ticks=2,elapsed=83)
    hold(.8)
    click('.vector-bars>div:nth-child(3) .probe')
    for _ in range(11):
        capture(ticks=2,elapsed=83)
    hold(1.4)

    chapter('output')
    count = page.locator('[data-frame]').count()
    for i in range(count):
        click('.forward')
        for _ in range(11):
            capture(ticks=2,elapsed=85)
        hold(.42 if i < count - 1 else 1.45)
    assert page.locator('.final-answer').inner_text() == '可以做一碗番茄鸡蛋面。'
    slide(100, 24)
    for _ in range(5):
        capture(ticks=2,elapsed=85)
    hold(3)
    assert not errors, errors
    return frames


def save(frames, executable):
    DEST.parent.mkdir(exist_ok=True)
    command = [executable, '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', str(FPS),
               '-vcodec', 'mjpeg', '-i', 'pipe:0', '-an', '-c:v', 'libx264', '-crf', '16',
               '-preset', 'fast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(DEST)]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as writer:
        for frame, ticks in frames:
            for _ in range(ticks):
                writer.stdin.write(frame)
        writer.stdin.close()
        if writer.wait():
            raise RuntimeError('FFmpeg failed')
    print(DEST, DEST.stat().st_size, 'bytes', sum(ticks for _, ticks in frames) / FPS, 'seconds')


if __name__ == '__main__':
    executable = shutil.which('ffmpeg')
    if not executable:
        sys.path.append(str(ROOT / 'node_modules/.capture'))
        import imageio_ffmpeg
        executable = imageio_ffmpeg.get_ffmpeg_exe()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=os.environ.get('DEMO_CHROME', str(CHROME) if CHROME.exists() else None),
            args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
        )
        page = browser.new_page(viewport={'width': 1440, 'height': 900}, offline=True)
        frames = record(page)
        browser.close()
    save(frames, executable)
