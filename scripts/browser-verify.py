#!/usr/bin/env python3
"""Headless Chromium verification for the static GitHub Pages build."""

from __future__ import annotations

import http.server
import os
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


def main() -> None:
    httpd = socketserver.TCPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    port = httpd.server_address[1]
    base = f"http://127.0.0.1:{port}/"

    errors: list[str] = []
    failed: list[str] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 430, "height": 860})
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
        page.on("requestfailed", lambda req: failed.append(f"{req.url} {req.failure}"))

        page.goto(base, wait_until="networkidle")
        page.wait_for_function("() => window.__PANGO__ && window.__PANGO__.ready")
        page.click("#introContinue")
        page.wait_for_timeout(250)

        assert_true("no page errors on boot", not errors, " | ".join(errors))
        assert_true("no failed requests", not failed, " | ".join(failed))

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
            assert_true(f"{item['src']} loaded", item["w"] > 0 and item["h"] > 0)
        assert_true(
            "sprite/parallax transparency present",
            all(item["cornerAlpha"] < 250 for item in assets if "far.png" not in item["src"]),
        )

        hills = page.evaluate("() => window.__PANGO__.visibleHills()")
        assert_true("only current and next hills on trail", len(hills) == 2, str(hills))
        for hill in hills:
            trail = page.evaluate("(t) => window.__PANGO__.trailPoint(t)", hill["t"])
            dist = ((hill["x"] - trail["x"]) ** 2 + (hill["y"] - trail["y"]) ** 2) ** 0.5
            assert_true(f"hill {hill['level']} sits on trail", dist < 0.0001, f"dist={dist}")

        pango = page.evaluate(
            """() => {
              const el = document.getElementById('mapPango');
              const img = document.getElementById('mapPangoImg');
              const r = el.getBoundingClientRect();
              return { y: r.y, h: r.height, nw: img.naturalWidth, z: getComputedStyle(el).zIndex };
            }"""
        )
        assert_true("pangolin is visible on the map", pango["nw"] > 0 and pango["h"] > 40 and float(pango["z"]) >= 8)
        page.screenshot(path=str(ARTIFACTS / "pango_map.png"), full_page=True)

        page.click("#shopBtn")
        assert_true("shop drawer opens", page.locator("#shopDrawer.open").count() == 1)
        page.click("#shopDrawer [data-close]")
        page.click("#levelBtn")
        assert_true("level-up drawer opens", page.locator("#levelDrawer.open").count() == 1)
        page.click("#levelDrawer [data-close]")
        page.click("#guidesBtn")
        assert_true("guides drawer opens", page.locator("#guidesDrawer.open").count() == 1)
        assert_true("guides roster shows Big 5", page.locator(".guide-card").count() == 5)
        page.click("#guidesDrawer [data-close]")
        page.click("#replayBtn")
        assert_true("replay drawer opens", page.locator("#replayDrawer.open").count() == 1)
        page.click("#replayDrawer [data-close]")

        page.click("#playBtn")
        page.wait_for_selector("#puzzleScreen.active")
        page.screenshot(path=str(ARTIFACTS / "pango_puzzle.png"), full_page=True)

        cell = page.locator('.cell[data-r="0"][data-c="0"]')
        box = cell.bounding_box()
        page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        page.mouse.down()
        cell2 = page.locator('.cell[data-r="0"][data-c="1"]').bounding_box()
        page.mouse.move(cell2["x"] + cell2["width"] / 2, cell2["y"] + cell2["height"] / 2, steps=8)
        page.mouse.up()
        page.wait_for_timeout(80)
        marks = page.locator(".mark-x").count()
        assert_true("drag marks X", marks >= 1, f"marks={marks}")

        target = page.locator('.cell[data-r="1"][data-c="1"]')
        target.dblclick()
        page.wait_for_timeout(80)
        assert_true("double-click places ant", target.locator(".ant-sprite").count() == 1)

        zoom = page.evaluate("() => (window.visualViewport && window.visualViewport.scale) || 1")
        assert_true("double-tap does not zoom", zoom == 1, f"scale={zoom}")

        page.evaluate("() => window.__PANGO__.solveForTest()")
        page.wait_for_selector("#celebrate.show", timeout=3000)
        page.screenshot(path=str(ARTIFACTS / "pango_celebrate.png"), full_page=True)
        page.wait_for_selector("#winModal.show", timeout=4000)
        page.screenshot(path=str(ARTIFACTS / "pango_win.png"), full_page=True)
        page.click("#winContinue")
        page.wait_for_selector("#mapScreen.active")
        page.wait_for_timeout(1100)

        after = page.evaluate("() => window.__PANGO__.getState()")
        assert_true("winning unlocks next level", after["highestWon"] >= 1 and after["currentLevel"] >= 2)

        page.click("#shopBtn")
        page.wait_for_selector("#shopDrawer.open")
        page.wait_for_timeout(350)
        page.screenshot(path=str(ARTIFACTS / "pango_shop.png"), full_page=True)

        assert_true("no page errors after play", not errors, " | ".join(errors))
        assert_true("no failed requests after play", not failed, " | ".join(failed))
        browser.close()

    httpd.shutdown()
    print("Browser verification passed.")


if __name__ == "__main__":
    main()
