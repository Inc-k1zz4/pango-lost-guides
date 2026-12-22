#!/usr/bin/env python3
"""Headless Chromium verification for the static GitHub Pages build."""

from __future__ import annotations

import http.server
import socketserver
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ARTIFACTS = Path("/opt/cursor/artifacts")
ARTIFACTS.mkdir(parents=True, exist_ok=True)


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, format, *args):
        return


def assert_true(name: str, cond: bool, detail: str = "") -> None:
    if not cond:
        raise AssertionError(f"{name}{': ' + detail if detail else ''}")
    print(f"PASS {name}")


CELL_METRICS = """() => {
  const grid = document.getElementById('grid');
  const board = grid.getBoundingClientRect();
  const cells = [...grid.querySelectorAll('.cell')].map((cell) => {
    const r = cell.getBoundingClientRect();
    return { w: r.width, h: r.height, x: r.x, y: r.y };
  });
  return { board: { w: board.width, h: board.height, x: board.x, y: board.y }, cells };
}"""


def assert_grid_locked(page, label: str) -> None:
    before = page.evaluate(CELL_METRICS)
    page.evaluate(
        """() => {
          window.__PANGO__.toggleAnt(3, 1);
          window.__PANGO__.toggleAnt(0, 2);
          window.__PANGO__.toggleAnt(1, 0);
          window.__PANGO__.markX(2, 3);
          window.__PANGO__.markX(0, 0);
        }"""
    )
    page.wait_for_timeout(60)
    after = page.evaluate(CELL_METRICS)
    assert_true(f"{label}: board box stable", abs(before["board"]["w"] - after["board"]["w"]) <= 0.5 and abs(before["board"]["h"] - after["board"]["h"]) <= 0.5 and abs(before["board"]["x"] - after["board"]["x"]) <= 0.5 and abs(before["board"]["y"] - after["board"]["y"]) <= 0.5)
    assert_true(f"{label}: same cell count", len(before["cells"]) == len(after["cells"]) == 16)
    widths = [c["w"] for c in after["cells"]]
    heights = [c["h"] for c in after["cells"]]
    assert_true(f"{label}: cells identical width", max(widths) - min(widths) <= 0.5, str(widths))
    assert_true(f"{label}: cells identical height", max(heights) - min(heights) <= 0.5, str(heights))
    for i, (a, b) in enumerate(zip(before["cells"], after["cells"])):
        assert_true(
            f"{label}: cell {i} size locked",
            abs(a["w"] - b["w"]) <= 0.5 and abs(a["h"] - b["h"]) <= 0.5,
            f"before={a} after={b}",
        )
    page.evaluate(
        """() => {
          window.__PANGO__.toggleAnt(3, 1);
          window.__PANGO__.toggleAnt(0, 2);
          window.__PANGO__.toggleAnt(1, 0);
        }"""
    )


def assert_trail_on_ground(page, label: str) -> None:
    horizon = page.evaluate("() => window.__PANGO__.horizonY()")
    samples = page.evaluate("() => window.__PANGO__.sampleTrail(80)")
    assert_true(f"{label}: horizon around mid screen", 0.5 <= horizon <= 0.55, str(horizon))
    for sample in samples:
        assert_true(
            f"{label}: trail t={sample['t']:.2f} below horizon",
            sample["y"] > horizon,
            f"y={sample['y']} horizon={horizon}",
        )
    hills = page.evaluate("() => window.__PANGO__.visibleHills()")
    assert_true(f"{label}: only current and next hills", len(hills) == 2, str(hills))
    current = next(h for h in hills if h["role"] == "current")
    upcoming = next(h for h in hills if h["role"] == "upcoming")
    for hill in hills:
        trail = page.evaluate("(t) => window.__PANGO__.trailPoint(t)", hill["t"])
        dist = ((hill["x"] - trail["x"]) ** 2 + (hill["y"] - trail["y"]) ** 2) ** 0.5
        assert_true(f"{label}: hill {hill['level']} sits on trail", dist < 0.0001, f"dist={dist}")
        assert_true(f"{label}: hill {hill['level']} below horizon", hill["y"] > horizon, f"y={hill['y']}")
        box = hill["rect"]
        horizon_px = horizon * page.viewport_size["height"]
        assert_true(
            f"{label}: hill {hill['level']} mound stays on ground",
            box["y"] > horizon_px,
            f"top={box['y']} horizon={horizon_px}",
        )
    trail_pixels = page.evaluate(
        """() => {
          const canvas = document.getElementById('trailCanvas');
          const ctx = canvas.getContext('2d');
          const { width, height } = canvas;
          const data = ctx.getImageData(0, 0, width, height).data;
          const horizon = window.__PANGO__.horizonY();
          const horizonPx = Math.floor(horizon * height);
          let above = 0;
          let nearWidth = 0;
          let farWidth = 0;
          const nearY = Math.floor(height * 0.86);
          const farY = Math.floor(height * 0.60);
          for (let y = 0; y < height; y += 1) {
            let row = 0;
            for (let x = 0; x < width; x += 1) {
              const alpha = data[(y * width + x) * 4 + 3];
              if (alpha > 18) {
                row += 1;
                if (y <= horizonPx) above += 1;
              }
            }
            if (Math.abs(y - nearY) <= 1) nearWidth = Math.max(nearWidth, row);
            if (Math.abs(y - farY) <= 1) farWidth = Math.max(farWidth, row);
          }
          return { above, nearWidth, farWidth, horizonPx };
        }"""
    )
    assert_true(
        f"{label}: dirt trail pixels stay below horizon",
        trail_pixels["above"] == 0,
        str(trail_pixels),
    )
    assert_true(
        f"{label}: trail is wider in the foreground than far back",
        trail_pixels["nearWidth"] > trail_pixels["farWidth"] + 12,
        str(trail_pixels),
    )
    assert_true(f"{label}: upcoming is farther back", upcoming["y"] < current["y"], f"{upcoming['y']} vs {current['y']}")
    assert_true(
        f"{label}: upcoming mound is smaller",
        upcoming["rect"]["width"] < current["rect"]["width"] - 8,
        f"{upcoming['rect']['width']} vs {current['rect']['width']}",
    )


def run_viewport(browser, base: str, width: int, height: int, tag: str, shots: bool) -> None:
    errors: list[str] = []
    failed: list[str] = []
    page = browser.new_page(viewport={"width": width, "height": height})
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.on("requestfailed", lambda req: failed.append(f"{req.url} {req.failure}"))

    page.goto(base, wait_until="networkidle")
    page.evaluate("() => localStorage.clear()")
    page.reload(wait_until="networkidle")
    page.wait_for_function("() => window.__PANGO__ && window.__PANGO__.ready")
    if page.locator("#introModal.show").count():
        page.click("#introContinue")
    page.wait_for_timeout(250)

    assert_true(f"{tag}: no page errors on boot", not errors, " | ".join(errors))
    assert_true(f"{tag}: no failed requests", not failed, " | ".join(failed))

    assets = page.evaluate(
        """async () => {
          const urls = [
            './assets/pango/idle.png',
            './assets/pango/walk1.png',
            './assets/pango/eat.png',
            './assets/ants/ant.png',
            './assets/hills/current.png',
            './assets/hills/upcoming.png',
            './assets/parallax/far.png',
            './assets/parallax/mid.png',
            './assets/parallax/near.png',
            './assets/guides/lion.png',
          ];
          const results = [];
          for (const src of urls) {
            const img = new Image();
            img.src = src;
            await img.decode();
            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth;
            canvas.height = img.naturalHeight;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0);
            const pixel = ctx.getImageData(0, 0, 1, 1).data;
            results.push({ src, w: img.naturalWidth, h: img.naturalHeight, cornerAlpha: pixel[3] });
          }
          return results;
        }"""
    )
    for item in assets:
        assert_true(f"{tag}: {item['src']} loaded", item["w"] > 0 and item["h"] > 0)
    assert_true(
        f"{tag}: sprite/parallax transparency present",
        all(item["cornerAlpha"] < 250 for item in assets if "far.png" not in item["src"]),
    )

    assert_trail_on_ground(page, tag)
    pango = page.evaluate(
        """() => {
          const el = document.getElementById('mapPango');
          const img = document.getElementById('mapPangoImg');
          const r = el.getBoundingClientRect();
          return { y: r.y, h: r.height, nw: img.naturalWidth, z: getComputedStyle(el).zIndex };
        }"""
    )
    assert_true(f"{tag}: pangolin is visible on the map", pango["nw"] > 0 and pango["h"] > 40)
    beside = page.evaluate(
        """() => {
          const pango = document.getElementById('mapPango').getBoundingClientRect();
          const hill = document.querySelector('.hill.current').getBoundingClientRect();
          const pangoCx = pango.x + pango.width / 2;
          const hillCx = hill.x + hill.width / 2;
          return { gap: Math.abs(pangoCx - hillCx), pangoCx, hillCx };
        }"""
    )
    assert_true(
        f"{tag}: pangolin stands beside the current mound",
        beside["gap"] > 36,
        str(beside),
    )

    if shots and tag == "mobile":
        page.screenshot(path=str(ARTIFACTS / "pango_map_mobile_ground_trail.png"), full_page=True)
        page.screenshot(path=str(ARTIFACTS / "pango_map.png"), full_page=True)

    page.click("#shopBtn")
    assert_true(f"{tag}: shop drawer opens", page.locator("#shopDrawer.open").count() == 1)
    page.click("#shopDrawer [data-close]")
    page.click("#levelBtn")
    assert_true(f"{tag}: level-up drawer opens", page.locator("#levelDrawer.open").count() == 1)
    page.click("#levelDrawer [data-close]")
    page.click("#guidesBtn")
    assert_true(f"{tag}: guides drawer opens", page.locator("#guidesDrawer.open").count() == 1)
    assert_true(f"{tag}: guides roster shows Big 5", page.locator(".guide-card").count() == 5)
    page.click("#guidesDrawer [data-close]")
    page.click("#replayBtn")
    assert_true(f"{tag}: replay drawer opens", page.locator("#replayDrawer.open").count() == 1)
    page.click("#replayDrawer [data-close]")

    page.click("#playBtn")
    page.wait_for_selector("#puzzleScreen.active")
    assert_grid_locked(page, tag)

    cell = page.locator('.cell[data-r="0"][data-c="0"]')
    box = cell.bounding_box()
    page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    page.mouse.down()
    cell2 = page.locator('.cell[data-r="0"][data-c="1"]').bounding_box()
    page.mouse.move(cell2["x"] + cell2["width"] / 2, cell2["y"] + cell2["height"] / 2, steps=8)
    page.mouse.up()
    page.wait_for_timeout(80)
    marks = page.locator(".mark-x").count()
    assert_true(f"{tag}: drag marks X", marks >= 1, f"marks={marks}")

    target = page.locator('.cell[data-r="3"][data-c="1"]')
    target.dblclick()
    page.wait_for_timeout(80)
    assert_true(f"{tag}: double-click places ant", target.locator(".ant-sprite").count() == 1)
    after_place = page.evaluate(CELL_METRICS)
    widths = [c["w"] for c in after_place["cells"]]
    heights = [c["h"] for c in after_place["cells"]]
    assert_true(f"{tag}: ant placement keeps equal cells", max(widths) - min(widths) <= 0.5 and max(heights) - min(heights) <= 0.5)

    if shots and tag == "mobile":
        page.screenshot(path=str(ARTIFACTS / "pango_puzzle_mobile_ant_locked.png"), full_page=True)
        page.screenshot(path=str(ARTIFACTS / "pango_puzzle.png"), full_page=True)

    zoom = page.evaluate("() => (window.visualViewport && window.visualViewport.scale) || 1")
    assert_true(f"{tag}: double-tap does not zoom", zoom == 1, f"scale={zoom}")

    page.evaluate("() => window.__PANGO__.solveForTest()")
    page.wait_for_selector("#celebrate.show", timeout=3000)
    if shots and tag == "mobile":
        page.screenshot(path=str(ARTIFACTS / "pango_celebrate.png"), full_page=True)
    page.wait_for_selector("#winModal.show", timeout=4000)
    if shots and tag == "mobile":
        page.screenshot(path=str(ARTIFACTS / "pango_win.png"), full_page=True)
    page.click("#winContinue")
    page.wait_for_selector("#mapScreen.active")
    page.wait_for_timeout(1100)

    after = page.evaluate("() => window.__PANGO__.getState()")
    assert_true(f"{tag}: winning unlocks next level", after["highestWon"] >= 1 and after["currentLevel"] >= 2)
    assert_trail_on_ground(page, f"{tag} after progress")

    page.click("#shopBtn")
    page.wait_for_selector("#shopDrawer.open")
    page.wait_for_timeout(350)
    if shots and tag == "mobile":
        page.screenshot(path=str(ARTIFACTS / "pango_shop.png"), full_page=True)

    assert_true(f"{tag}: no page errors after play", not errors, " | ".join(errors))
    assert_true(f"{tag}: no failed requests after play", not failed, " | ".join(failed))
    page.close()


def main() -> None:
    httpd = socketserver.TCPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    port = httpd.server_address[1]
    base = f"http://127.0.0.1:{port}/"

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        run_viewport(browser, base, 390, 844, "mobile", shots=True)
        run_viewport(browser, base, 1280, 800, "desktop", shots=False)
        browser.close()

    httpd.shutdown()
    print("Browser verification passed.")


if __name__ == "__main__":
    main()
