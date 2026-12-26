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

    def glide(frames=12):
        for _ in range(frames):
            capture(ticks=2, elapsed=83)

    def chapter(name):
        print('Recording', name, flush=True)
        click('[data-layer="input"]' if name == 'input' else '.next-step')
        page.locator(f'.explanation[data-topic="{name}"]').wait_for()
        page.locator('.viewer[data-model-state="ready"]').wait_for()
        viewer = page.locator('.viewer')
        # Keep both camera transitions and the reading pauses in the recording.
        first = name == 'input'
        for _ in range(42 if first else 48):
            capture(ticks=1, elapsed=42)
        assert viewer.get_attribute('data-motion') == 'idle', name
        hold(1.15)
        click('.focus-toggle')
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

    print('Recording overview', flush=True)
    for _ in range(6):
        page.clock.fast_forward(60)
    hold(2.1)
    click('.start')
    for _ in range(20):
        capture()
    hold(1.4)
    x, y = point('.viewport')
    drag((x, y), (x + 48, y + 6), 18)
    hold(.7)
    chapter('input')
    click('[data-item-id="token-04"]')
    assert page.locator('.identity strong').inner_text() == '鸡蛋'
    glide()
    hold(1.35)
    chapter('embedding')
    assert '109' in page.locator('.lookup-example').inner_text()
    click('.vector-plot button:nth-child(2)')
    glide()
    hold(1.25)
    click('.pin')
    click('.sentence button:nth-child(3)')
    glide()
    hold(1.65)
    chapter('attention')
    for idx, weights in ((1,['40%','60%','–','–']),(3,['15%','45%','20%','20%'])):
        click(f'[data-source-id="segment-{idx}"]')
        assert page.locator('.heat-row.current .weight').all_inner_texts()==weights
        glide()
        hold(1.55)
    click('.heat-row.current button.weight:nth-child(3)')
    glide()
    hold(1.4)
    chapter('ffn')
    assert page.locator('[data-stage="3"]').get_attribute('aria-pressed')=='true'
    click('.network-grid>div:nth-child(2) button:nth-child(3)')
    glide()
    assert page.locator('.network-grid .inspected').all_inner_texts() == ['-1.02','0']
    hold(1.45)
    chapter('output')
    click('.focus-toggle')
    glide(10)
    x,y=point('#temperature',1/3)
    drag((x,y),point('#temperature',.96),20)
    glide(5)
    hold(1.6)
    click('.reset-temp')
    glide(5)
    for i in range(8):
        click('.answer-options button:first-child')
        glide(9)
        hold(.39 if i < 7 else 1.65)
    assert page.locator('.live-answer strong').inner_text() == '可以做一碗番茄鸡蛋面。'
    click('.history button:nth-child(4)')
    glide(9)
    hold(1.2)
    for i in (3,1,1,1):
        click(f'.answer-options button:nth-child({i})')
        glide(9)
        hold(.48)
    assert page.locator('.live-answer strong').inner_text() == '可以做一道番茄炒蛋。'
    hold(1.5)
    click('.focus-toggle')
    click('.beats button:nth-child(4)')
    glide(14)
    hold(1.6)
    click('.next-step')
    for _ in range(32):
        capture()
    assert page.locator('.answer-bubble').inner_text() == '可以做一道番茄炒蛋。'
    hold(2.6)
    assert not errors, errors
    return frames


def save(frames, executable):
    DEST.parent.mkdir(exist_ok=True)
    command = [executable, '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', str(FPS),
               '-vcodec', 'mjpeg', '-i', 'pipe:0', '-an', '-c:v', 'libx264', '-crf', '18',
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
