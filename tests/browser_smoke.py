"""Exercise the packaged application and its local media paths in a real browser."""
import argparse
import base64
import io
import json
import math
import struct
import wave
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread

from playwright.sync_api import expect, sync_playwright


def wav_fixture():
    output = io.BytesIO()
    # Two deterministic, band-limited segments (30s each). Avoid a single
    # narrow tone: the engine measures average energy over frequency bands.
    rate = 16000
    def segment(frequencies):
        return b"".join(
            struct.pack("<h", round(1800 * sum(
                math.sin(2 * math.pi * frequency * i / rate)
                for frequency in frequencies
            )))
            for i in range(rate)
        ) * 30
    with wave.open(output, "wb") as audio:
        audio.setparams((1, 2, rate, 0, "NONE", "not compressed"))
        audio.writeframes(segment([80, 120, 160, 200, 240]))
        audio.writeframes(segment(list(range(2050, 3951, 125))))
    return {"name": "test.wav", "mimeType": "audio/wav", "buffer": output.getvalue()}


def run(browser, origin, browser_name):
    context = browser.new_context(
        viewport={"width": 390, "height": 844}, has_touch=True, accept_downloads=True
    )
    page = context.new_page()
    errors = []
    unexpected = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda request: unexpected.append(request.url)
            if not request.url.startswith((origin + "/", "blob:", "data:")) else None)
    if browser_name == "chromium":
        page.add_init_script("""{
          const gl = WebGLRenderingContext.prototype;
          const locations = new WeakMap();
          const getUniform = gl.getUniformLocation;
          gl.getUniformLocation = function(program, name) {
            const location = getUniform.call(this, program, name);
            if (location) locations.set(location, name);
            return location;
          };
          const uniform1f = gl.uniform1f;
          gl.uniform1f = function(location, value) {
            const name = locations.get(location);
            if (['growth', 'blossom', 'seed', 'mode', 'travelClock'].includes(name)) window[name] = value;
            return uniform1f.call(this, location, value);
          };
          const uniform3f = gl.uniform3f;
          gl.uniform3f = function(location, x, y, z) {
            const name = locations.get(location);
            if (name === 'low' || name === 'high') window[name] = [x, y, z];
            return uniform3f.call(this, location, x, y, z);
          };
          const draw = gl.drawArrays;
          gl.drawArrays = function(...args) {
            draw.apply(this, args);
            if (window.sceneRendered || this.drawingBufferWidth < 10) return;
            const pixel = new Uint8Array(4);
            const colors = new Set();
            for (const x of [.15, .35, .5, .65, .85]) {
              this.readPixels(Math.floor(x * this.drawingBufferWidth),
                Math.floor(.5 * this.drawingBufferHeight), 1, 1, this.RGBA, this.UNSIGNED_BYTE, pixel);
              colors.add(pixel.slice(0, 3).join(','));
            }
            window.sceneRendered = colors.size >= 3;
          };
          const uniform = gl.uniform2f;
          WebGLRenderingContext.prototype.uniform2f = function(location, x, y) {
            if (x !== 0 && Math.abs(x) <= 1.4 && Math.abs(y) <= 1.4) window.steered = true;
            return uniform.call(this, location, x, y);
          };
        }""")
    with page.expect_response(lambda response: response.url == origin + "/arrival.webp") as art:
        page.goto(origin)
    assert art.value.ok
    expect(page.get_by_role("heading", name="Where shall we go today?")).to_be_visible()
    assert page.locator("#invitations button").count() == 4
    expect(page.locator("#studio")).not_to_have_attribute("open", "")
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    page.set_viewport_size({"width": 820, "height": 1180})
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    page.set_viewport_size({"width": 390, "height": 844})

    page.locator("#start").click()
    expect(page.locator("#exit")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator("#start")).to_be_focused()

    page.get_by_role("button", name="Take me somewhere unfamiliar.").click()
    page.locator("#studio > summary").click()
    if browser_name == "chromium":
        expect(page.locator("#renderer")).to_have_value("tunnel")
        expect(page.locator("canvas").nth(1)).to_be_visible()
        page.wait_for_function("window.sceneRendered")
    page.locator("#palette").select_option("5")
    page.locator("#quality").select_option("0.45")
    page.locator("#evolutionRate").select_option("4")
    page.locator("#intention").fill("Ancient gardens")
    page.locator("#intention").press("Tab")
    expect(page.locator("#palette")).to_have_value("2")
    page.locator("#personalImages").set_input_files({
        "name": "pixel.png", "mimeType": "image/png",
        "buffer": base64.b64decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZQsAAAAAASUVORK5CYII="
        ),
    })
    expect(page.locator("#imageStatus")).to_have_text("1 local images ready.")
    page.wait_for_function("Array.from(document.images).some(i => i.naturalWidth === 1)")
    page.locator("#file").set_input_files(wav_fixture())
    page.locator("#start").click()
    page.wait_for_function("document.querySelector('audio').currentTime > .1")
    # Randomize directly inside the journey while the current audio continues.
    media = page.locator("audio")
    page.set_viewport_size({"width": 820, "height": 1180})
    expect(page.get_by_role("button", name="Randomize now")).to_be_in_viewport()
    page.set_viewport_size({"width": 390, "height": 844})
    expect(page.get_by_role("button", name="Randomize now")).to_be_in_viewport()
    before = media.evaluate("""(audio) => {
        window.randomizeMediaEvents = [];
        for (const event of ['pause', 'seeking', 'emptied', 'loadstart']) {
            audio.addEventListener(event, () => window.randomizeMediaEvents.push(event));
        }
        return { time: audio.currentTime, src: audio.currentSrc };
    }""")
    if browser_name == "chromium":
        expect(page.locator("#pathSurface")).to_be_visible()
        page.wait_for_function("window.low && window.high && window.low[1] > window.high[0] + .08")
        original_seed = page.evaluate("window.seed")
        original_mode = page.evaluate("window.mode")
        original_travel = page.evaluate("window.travelClock")
    page.get_by_role("button", name="Randomize now").click()
    expect(page.locator("#controls")).to_be_hidden()
    page.wait_for_function("(time) => document.querySelector('audio').currentTime > time + .25", arg=before["time"])
    assert media.evaluate("(audio) => !audio.paused && !audio.ended")
    assert media.evaluate("(audio) => audio.currentSrc") == before["src"]
    assert page.evaluate("window.randomizeMediaEvents") == []
    if browser_name == "chromium":
        page.wait_for_function("(seed) => Math.abs(window.seed - seed) > 20", arg=original_seed)
        page.wait_for_function("(mode) => Math.abs(window.mode - mode) > .2", arg=original_mode)
        page.wait_for_function("(clock) => window.travelClock > clock + .3", arg=original_travel)
        page.wait_for_function("window.growth > .25 && window.blossom > .025", timeout=30000)
        # Seek to the second, high-frequency segment and verify real spectral input
        # rather than merely checking the ambient animation.
        media.evaluate("(audio) => { audio.currentTime = 32; }")
        page.wait_for_function("window.high[0] > window.low[1] + .08", timeout=15000)
        session = context.new_cdp_session(page)
        session.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": 130, "y": 300}]})
        session.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": 230, "y": 350}]})
        page.wait_for_function("window.steered")
        session.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        page.locator("#conductorToggle").click()
        page.get_by_role("button", name="Radiant bloom").click()
        expect(page.locator("#conductorStatus")).to_have_text("Radiant bloom activated")
        assert page.locator("audio").evaluate("(audio) => !audio.paused")
    page.locator("audio").evaluate("(audio) => { audio.currentTime = audio.duration - .3; }")
    expect(page.locator("#journeyStatus")).to_have_text("Journey complete.")
    expect(page.locator("#preserve")).to_be_visible()
    expect(page.locator("canvas").first).to_have_css("opacity", "0.1", timeout=25000)
    with page.expect_download() as pending:
        page.locator("#preserve").click()
    imprint = pending.value.path().read_bytes()
    data = json.loads(imprint)
    assert data["kind"] == "resonance-imprint" and data["palette"] == 2
    assert b"blob:" not in imprint and b"test.wav" not in imprint
    page.locator("#exit").click()
    expect(page.locator("#start")).to_be_visible()
    page.locator("#palette").select_option("5")
    page.get_by_text("Journey memory", exact=True).click()
    page.locator("#loadImprint").set_input_files({
        "name": "imprint.json", "mimeType": "application/json", "buffer": imprint,
    })
    expect(page.locator("#palette")).to_have_value("2")
    expect(page.locator("#intention")).to_have_value("Ancient gardens")
    if browser_name == "chromium":
        page.wait_for_function("window.growth === 0 && window.blossom === 0")
    assert page.locator("audio").evaluate("(audio) => audio.paused")

    page.emulate_media(reduced_motion="reduce")
    expect(page.locator("#pause")).to_have_text("Resume visuals")
    page.locator("#hide").click()
    expect(page.locator("#pathSurface")).to_be_hidden()
    page.locator("#exit").click()
    assert not errors, errors
    assert not unexpected, unexpected
    context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--browser", choices=("chromium", "webkit"), default="chromium")
    parser.add_argument("--executable")
    args = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory="dist")) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as playwright:
            options = {"executable_path": args.executable} if args.executable else {}
            if args.browser == "chromium":
                options["args"] = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
            browser = getattr(playwright, args.browser).launch(**options)
            run(browser, f"http://127.0.0.1:{server.server_port}", args.browser)
            browser.close()
        print(f"{args.browser} browser smoke passed")
