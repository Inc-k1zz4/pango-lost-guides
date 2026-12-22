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
            './assets/guides/lion/idle.png',
            './assets/guides/lion/idle2.png',
            './assets/guides/lion/walk1.png',
            './assets/guides/lion/run1.png',
            './assets/guides/lion/celebrate.png',
            './assets/guides/leopard/idle.png',
            './assets/guides/elephant/celebrate.png',
            './assets/guides/rhino/walk1.png',
            './assets/guides/buffalo/run1.png',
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
    assert_true(f"{tag}: early map has no waiting guide", page.locator(".map-guide").count() == 0)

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


def seed_progress(page, highest: int, current: int) -> None:
    page.evaluate(
        """([highest, current]) => {
          localStorage.setItem('pango-lost-guides-v1', JSON.stringify({
            ants: 24,
            highestWon: highest,
            currentLevel: current,
            xp: 120,
            inventory: { hint: 1, shield: 0, autox: 1 },
            upgrades: { magnet: 0 },
            gear: [],
            guidesUsed: {},
            seenIntro: true,
            unlockedGuides: [],
          }));
        }""",
        [highest, current],
    )


def open_seeded(browser, base: str, width: int, height: int, highest: int, current: int):
    page = browser.new_page(viewport={"width": width, "height": height})
    errors: list[str] = []
    failed: list[str] = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.on("requestfailed", lambda req: failed.append(f"{req.url} {req.failure}"))
    page.goto(base, wait_until="networkidle")
    seed_progress(page, highest, current)
    page.reload(wait_until="networkidle")
    page.wait_for_function("() => window.__PANGO__ && window.__PANGO__.ready")
    page.wait_for_timeout(200)
    return page, errors, failed


def assert_guide_on_ground(page, label: str, guide_id: str, level: int) -> None:
    horizon = page.evaluate("() => window.__PANGO__.horizonY()")
    horizon_px = horizon * page.viewport_size["height"]
    guides = page.evaluate("() => window.__PANGO__.visibleGuides()")
    match = [g for g in guides if g["id"] == guide_id and g["level"] == level]
    assert_true(f"{label}: {guide_id} waits by mound {level}", len(match) == 1, str(guides))
    guide = match[0]
    assert_true(f"{label}: guide stays below horizon", guide["rect"]["y"] > horizon_px, str(guide["rect"]))
    assert_true(
        f"{label}: guide idle animation is active",
        guide["animation"] not in ("", "none"),
        guide["animation"],
    )
    assert_true(
        f"{label}: guide is a full-body sprite",
        f"assets/guides/{guide_id}/" in guide.get("src", ""),
        str(guide),
    )
    assert_true(
        f"{label}: guide has no circular frame",
        guide.get("radius", "0px") in ("0px", "0"),
        str(guide.get("radius")),
    )
    page.wait_for_timeout(420)
    later = next(g for g in page.evaluate("() => window.__PANGO__.visibleGuides()") if g["id"] == guide_id and g["level"] == level)
    assert_true(
        f"{label}: guide sprite frames cycle",
        later.get("frame") != guide.get("frame") or later.get("src") != guide.get("src"),
        f"{guide.get('src')} -> {later.get('src')}",
    )
    hill = next(h for h in page.evaluate("() => window.__PANGO__.visibleHills()") if h["level"] == level)
    assert_true(
        f"{label}: guide stands beside mound {level}",
        abs(guide["x"] - hill["x"]) > 0.04,
        f"guide={guide['x']} hill={hill['x']}",
    )


def run_level10(browser, base: str, width: int, height: int, tag: str, shots: bool) -> None:
    page, errors, failed = open_seeded(browser, base, width, height, 9, 10)
    assert_guide_on_ground(page, f"{tag} level 10", "lion", 10)
    state = page.evaluate("() => window.__PANGO__.getState()")
    assert_true(f"{tag} level 10: lion stays locked", "lion" not in state["unlockedGuides"], str(state["unlockedGuides"]))
    if shots:
        page.screenshot(path=str(ARTIFACTS / "pango_level10_fullbody_lion.png"), full_page=True)

    page.click("#playBtn")
    page.wait_for_selector("#puzzleScreen.active")
    page.evaluate("() => window.__PANGO__.solveForTest()")
    page.wait_for_selector("#celebrate.show", timeout=4000)
    page.wait_for_selector("#guideRunoff", timeout=5000)
    early = page.evaluate(
        """() => {
          const el = document.getElementById('guideRunoff');
          const r = el.getBoundingClientRect();
          const img = el.querySelector('img');
          return { y: Number(el.dataset.y), w: r.width, top: r.top, src: img ? img.getAttribute('src') : '', frame: img ? img.dataset.frame : '' };
        }"""
    )
    seen_frames = {early.get("src")}
    late = None
    for _ in range(8):
        page.wait_for_timeout(90)
        sample = page.evaluate(
            """() => {
              const el = document.getElementById('guideRunoff');
              if (!el) return null;
              const r = el.getBoundingClientRect();
              const img = el.querySelector('img');
              return { y: Number(el.dataset.y), w: r.width, top: r.top, src: img ? img.getAttribute('src') : '', frame: img ? img.dataset.frame : '' };
            }"""
        )
        if sample is None:
            break
        late = sample
        if sample.get("src"):
            seen_frames.add(sample["src"])
        if late["y"] < early["y"] - 0.02 and late["w"] < early["w"] - 4 and len(seen_frames) >= 2:
            break
    assert_true(f"{tag} level 10: run-off stays visible mid-dash", late is not None, "runner ended too soon")
    horizon_px = page.evaluate("() => window.__PANGO__.horizonY()") * height
    assert_true(f"{tag} level 10: run-off stays below horizon", early["top"] > horizon_px and late["top"] > horizon_px, f"{early} {late}")
    assert_true(f"{tag} level 10: lion runs toward the horizon", late["y"] < early["y"] - 0.02, f"{early} -> {late}")
    assert_true(f"{tag} level 10: lion shrinks with perspective", late["w"] < early["w"] - 4, f"{early} -> {late}")
    assert_true(f"{tag} level 10: run-off uses full-body run frames", "lion/run" in (early.get("src") or "") and "lion/run" in (late.get("src") or ""), f"{early} -> {late}")
    assert_true(f"{tag} level 10: run-off cycles run frames", len(seen_frames) >= 2, str(sorted(seen_frames)))
    page.wait_for_selector("#guideToast.show", timeout=4000)
    toast = page.locator("#guideToast").inner_text()
    assert_true(f"{tag} level 10: toast points to level 25", "Level 25" in toast, toast)
    page.wait_for_timeout(200)
    after = page.evaluate("() => window.__PANGO__.getState()")
    assert_true(f"{tag} level 10: clearing level 10 does not unlock lion", after["highestWon"] >= 10 and "lion" not in after["unlockedGuides"], str(after))
    assert_true(f"{tag} level 10: no page errors", not errors, " | ".join(errors))
    assert_true(f"{tag} level 10: no failed requests", not failed, " | ".join(failed))
    page.close()


def run_level25(browser, base: str, width: int, height: int, tag: str, shots: bool) -> None:
    page, errors, failed = open_seeded(browser, base, width, height, 24, 25)
    assert_guide_on_ground(page, f"{tag} level 25", "lion", 25)
    if shots:
        page.screenshot(path=str(ARTIFACTS / "pango_level25_fullbody_lion.png"), full_page=True)

    page.click("#playBtn")
    page.wait_for_selector("#puzzleScreen.active")
    page.evaluate("() => window.__PANGO__.solveForTest()")
    page.wait_for_selector("#celebrate.show", timeout=4000)
    page.wait_for_selector("#guideRescue.show", timeout=5000)
    page.wait_for_selector("#rescueCard.show", timeout=4000)
    rescue = page.evaluate(
        """() => ({
          name: document.getElementById('rescueName').textContent,
          rays: document.querySelectorAll('.rescue-ray').length,
          guide: document.querySelector('#rescueGuides img')?.getAttribute('src') || '',
        })"""
    )
    assert_true(f"{tag} level 25: rescue celebration names Lion", rescue["name"] == "Lion", str(rescue))
    assert_true(f"{tag} level 25: rescue rays are present", rescue["rays"] >= 8, str(rescue))
    assert_true(f"{tag} level 25: rescued lion full-body celebrate sprite is shown", "lion/celebrate.png" in rescue["guide"], str(rescue))
    if shots:
        page.screenshot(path=str(ARTIFACTS / "pango_level25_fullbody_rescue.png"), full_page=True)

    page.click("#rescueTry")
    page.wait_for_selector("#puzzleScreen.active")
    unlocked = page.evaluate("() => window.__PANGO__.getState()")
    assert_true(f"{tag} level 25: lion unlocks after the rescue", "lion" in unlocked["unlockedGuides"], str(unlocked["unlockedGuides"]))
    before = page.evaluate(CELL_METRICS)
    page.click('.guide-btn[data-guide="lion"]')
    page.wait_for_selector("#guideCameo.show", timeout=3000)
    cameo_src = page.locator("#guideCameoImg").get_attribute("src") or ""
    assert_true(f"{tag} level 25: power cameo shows full-body lion", "lion/celebrate.png" in cameo_src, cameo_src)
    during = page.evaluate(CELL_METRICS)
    assert_true(
        f"{tag} level 25: guide power keeps the board box stable",
        abs(before["board"]["w"] - during["board"]["w"]) <= 0.5 and abs(before["board"]["h"] - during["board"]["h"]) <= 0.5,
    )
    for i, (a, b) in enumerate(zip(before["cells"], during["cells"])):
        assert_true(
            f"{tag} level 25: power cameo keeps cell {i} locked",
            abs(a["w"] - b["w"]) <= 0.5 and abs(a["h"] - b["h"]) <= 0.5,
            f"before={a} after={b}",
        )
    page.wait_for_function("() => !document.getElementById('guideCameo').classList.contains('show')", timeout=3000)
    status = page.locator("#statusLine").inner_text()
    assert_true(f"{tag} level 25: lion power activates", "Lion" in status or "ant" in status.lower(), status)

    page.click("#backBtn")
    page.wait_for_selector("#mapScreen.active")
    page.click("#guidesBtn")
    page.wait_for_selector("#guidesDrawer.open")
    assert_true(f"{tag} level 25: unlocked guide offers replay rescue", page.locator(".replay-rescue").count() >= 1)
    drawer_src = page.locator(".guide-card.unlocked img").first.get_attribute("src") or ""
    assert_true(f"{tag} level 25: guides drawer shows full-body celebrate sprite", "lion/celebrate.png" in drawer_src, drawer_src)
    page.close()
    assert_true(f"{tag} level 25: no page errors", not errors, " | ".join(errors))
    assert_true(f"{tag} level 25: no failed requests", not failed, " | ".join(failed))


def seed_boosts(page, *, ants: int, hint: int, shield: int, autox: int, magnet: int) -> None:
    page.evaluate(
        """([ants, hint, shield, autox, magnet]) => {
          localStorage.setItem('pango-lost-guides-v1', JSON.stringify({
            ants,
            highestWon: 0,
            currentLevel: 1,
            xp: 0,
            inventory: { hint, shield, autox },
            upgrades: { magnet },
            gear: [],
            guidesUsed: {},
            seenIntro: true,
            unlockedGuides: [],
          }));
        }""",
        [ants, hint, shield, autox, magnet],
    )


def boost_counts(page):
    return page.evaluate(
        """() => ({
          hint: document.getElementById('puzzleHintCount').textContent,
          shield: document.getElementById('puzzleShieldCount').textContent,
          sweep: document.getElementById('puzzleSweepCount').textContent,
          magnet: document.getElementById('puzzleMagnetCount').textContent,
          magnetHud: document.getElementById('magnetStatus').textContent,
          shieldActive: !document.getElementById('shieldStatus').hidden,
          buttons: [...document.querySelectorAll('#boostBar .boost-btn')].map((btn) => ({
            id: btn.id,
            text: btn.innerText,
            visible: btn.getBoundingClientRect().height >= 40 && btn.getBoundingClientRect().width >= 40,
          })),
        })"""
    )


def assert_cells_square(page, label: str) -> None:
    metrics = page.evaluate(CELL_METRICS)
    for i, cell in enumerate(metrics["cells"]):
        assert_true(
            f"{label}: cell {i} stays square",
            abs(cell["w"] - cell["h"]) <= 1.0,
            str(cell),
        )


def run_boosts(browser, base: str, width: int, height: int, tag: str, shots: bool) -> None:
    page = browser.new_page(viewport={"width": width, "height": height})
    errors: list[str] = []
    failed: list[str] = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.on("requestfailed", lambda req: failed.append(f"{req.url} {req.failure}"))
    page.goto(base, wait_until="networkidle")
    seed_boosts(page, ants=400, hint=0, shield=0, autox=0, magnet=0)
    page.reload(wait_until="networkidle")
    page.wait_for_function("() => window.__PANGO__ && window.__PANGO__.ready")

    page.click("#shopBtn")
    page.wait_for_selector("#shopDrawer.open")
    for item_id in ("hint", "shield", "autox", "magnet"):
        page.click(f'#shopList [data-buy="{item_id}"]')
        page.wait_for_timeout(40)
    page.click("#shopDrawer [data-close]")
    page.click("#playBtn")
    page.wait_for_selector("#puzzleScreen.active")
    bought = boost_counts(page)
    assert_true(f"{tag} boosts: shop buy updates Scent Hint count", bought["hint"] == "1", str(bought))
    assert_true(f"{tag} boosts: shop buy updates Scale Shield count", bought["shield"] == "1", str(bought))
    assert_true(f"{tag} boosts: shop buy updates Dust Sweep count", bought["sweep"] == "1", str(bought))
    assert_true(f"{tag} boosts: shop buy updates Ant Magnet badge", bought["magnet"] == "×1" and "Magnet ×1" in bought["magnetHud"], str(bought))
    assert_true(f"{tag} boosts: all four boost controls are visible", all(btn["visible"] for btn in bought["buttons"]) and len(bought["buttons"]) == 4, str(bought["buttons"]))
    assert_true(f"{tag} boosts: Shield Active stays hidden until the shield is tapped", bought["shieldActive"] is False, str(bought))
    if shots:
        page.screenshot(path=str(ARTIFACTS / "pango_puzzle_boost_bar_mobile.png"), full_page=True)
    assert_grid_locked(page, f"{tag} boosts")
    assert_cells_square(page, f"{tag} boosts")

    before = page.evaluate(CELL_METRICS)
    page.click("#hintBtn")
    page.wait_for_timeout(80)
    hinted = page.evaluate(
        """() => ({
          ants: document.querySelectorAll('.ant-sprite').length,
          shimmer: document.querySelectorAll('.cell.scent-hint').length,
          hint: document.getElementById('puzzleHintCount').textContent,
          saved: JSON.parse(localStorage.getItem('pango-lost-guides-v1')).inventory.hint,
        })"""
    )
    assert_true(f"{tag} boosts: Scent Hint places a correct ant", hinted["ants"] == 1, str(hinted))
    assert_true(f"{tag} boosts: Scent Hint shows golden shimmer", hinted["shimmer"] == 1, str(hinted))
    assert_true(f"{tag} boosts: Scent Hint decrements owned count", hinted["hint"] == "0" and hinted["saved"] == 0, str(hinted))

    page.click("#shieldBtn")
    page.wait_for_timeout(40)
    armed = boost_counts(page)
    state = page.evaluate("() => window.__PANGO__.getState()")
    assert_true(f"{tag} boosts: Scale Shield tap spends one shield", armed["shield"] == "0" and state["inventory"]["shield"] == 0, str(armed))
    assert_true(f"{tag} boosts: Scale Shield shows Shield Active", armed["shieldActive"] and state["puzzleShield"] is True, str(armed))

    ant_cell = page.locator(".cell:has(.ant-sprite)").first
    ant_r = int(ant_cell.get_attribute("data-r"))
    ant_c = int(ant_cell.get_attribute("data-c"))
    wrong_c = 0 if ant_c != 0 else 1
    page.locator(f'.cell[data-r="{ant_r}"][data-c="{wrong_c}"]').dblclick()
    page.wait_for_timeout(80)
    after_miss = page.evaluate(
        """() => ({
          ants: document.querySelectorAll('.ant-sprite').length,
          flash: document.getElementById('grid').classList.contains('shield-flash'),
          status: document.getElementById('statusLine').textContent,
          shieldActive: !document.getElementById('shieldStatus').hidden,
          boardAnts: window.__PANGO__.getState().board.flat().filter((cell) => cell === 'ant').length,
        })"""
    )
    assert_true(f"{tag} boosts: Scale Shield ignores the mistaken ant", after_miss["ants"] == 1 and after_miss["boardAnts"] == 1, str(after_miss))
    assert_true(f"{tag} boosts: Scale Shield flash and status appear", after_miss["flash"] and "Shield" in after_miss["status"], str(after_miss))
    assert_true(f"{tag} boosts: Shield Active clears after absorbing a mistake", after_miss["shieldActive"] is False, str(after_miss))

    page.click("#sweepBtn")
    page.wait_for_timeout(80)
    swept = page.evaluate(
        """() => ({
          marks: document.querySelectorAll('.mark-x').length,
          sweep: document.getElementById('puzzleSweepCount').textContent,
          saved: JSON.parse(localStorage.getItem('pango-lost-guides-v1')).inventory.autox,
          anim: document.getElementById('grid').classList.contains('dust-sweeping'),
        })"""
    )
    assert_true(f"{tag} boosts: Dust Sweep marks elimination cells", swept["marks"] >= 1, str(swept))
    assert_true(f"{tag} boosts: Dust Sweep decrements owned count", swept["sweep"] == "0" and swept["saved"] == 0, str(swept))
    assert_true(f"{tag} boosts: Dust Sweep plays a sweep animation", swept["anim"] is True, str(swept))

    after = page.evaluate(CELL_METRICS)
    assert_true(
        f"{tag} boosts: boost use keeps the board box stable",
        abs(before["board"]["w"] - after["board"]["w"]) <= 0.5 and abs(before["board"]["h"] - after["board"]["h"]) <= 0.5,
    )
    for i, (a, b) in enumerate(zip(before["cells"], after["cells"])):
        assert_true(
            f"{tag} boosts: boost use keeps cell {i} locked",
            abs(a["w"] - b["w"]) <= 0.5 and abs(a["h"] - b["h"]) <= 0.5,
            f"before={a} after={b}",
        )
    assert_cells_square(page, f"{tag} boosts after use")

    page.click("#hintBtn")
    page.wait_for_selector("#shopDrawer.open", timeout=3000)
    toast = page.locator("#guideToast").inner_text()
    assert_true(f"{tag} boosts: empty Scent Hint opens the Ant Shop", "Ant Shop" in toast, toast)
    page.click("#shopDrawer [data-close]")

    page.click("#backBtn")
    page.wait_for_selector("#mapScreen.active")
    seed_boosts(page, ants=0, hint=1, shield=0, autox=0, magnet=1)
    page.reload(wait_until="networkidle")
    page.wait_for_function("() => window.__PANGO__ && window.__PANGO__.ready")
    page.click("#playBtn")
    page.wait_for_selector("#puzzleScreen.active")
    magnet = boost_counts(page)
    assert_true(f"{tag} boosts: Ant Magnet badge shows owned level", "Magnet ×1" in magnet["magnetHud"], str(magnet))
    page.evaluate("() => window.__PANGO__.solveForTest()")
    page.wait_for_selector("#winModal.show", timeout=5000)
    reward = page.evaluate(
        """() => ({
          total: document.getElementById('winReward').textContent,
          magnet: document.getElementById('winMagnetNote').textContent,
          ants: window.__PANGO__.getState().ants,
        })"""
    )
    assert_true(f"{tag} boosts: clear reward includes Ant Magnet bonus", reward["total"] == "36" and "Ant Magnet ×1" in reward["magnet"] and "+4 bonus ants" in reward["magnet"], str(reward))
    assert_true(f"{tag} boosts: Ant Magnet bonus is added to collected ants", reward["ants"] == 36, str(reward))
    assert_true(f"{tag} boosts: no page errors", not errors, " | ".join(errors))
    assert_true(f"{tag} boosts: no failed requests", not failed, " | ".join(failed))
    page.close()


LAYOUT_METRICS = """() => {
  const rect = (id) => {
    const el = document.getElementById(id);
    const r = el.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, w: r.width, h: r.height };
  };
  const rules = document.querySelector('.rules').getBoundingClientRect();
  const reset = document.getElementById('resetBtn');
  const ants = document.getElementById('puzzleAnts');
  const header = document.querySelector('.puzzle-top').getBoundingClientRect();
  const resetBox = reset.getBoundingClientRect();
  const antsBox = ants.getBoundingClientRect();
  return {
    board: rect('grid'),
    boost: rect('boostBar'),
    guides: rect('guideBar'),
    rules: { top: rules.top, bottom: rules.bottom },
    header: { top: header.top, bottom: header.bottom, left: header.left, right: header.right },
    reset: { top: resetBox.top, bottom: resetBox.bottom, left: resetBox.left, right: resetBox.right },
    ants: { top: antsBox.top, bottom: antsBox.bottom, left: antsBox.left, right: antsBox.right },
    resetInHeader: Boolean(reset.closest('.puzzle-top')),
    boosts: [...document.querySelectorAll('#boostBar .boost-btn')].map((btn) => ({
      id: btn.id,
      empty: btn.classList.contains('empty'),
      count: btn.querySelector('.boost-count')?.textContent || '',
    })),
    cells: [...document.querySelectorAll('#grid .cell')].map((cell) => {
      const r = cell.getBoundingClientRect();
      return { w: r.width, h: r.height };
    }),
    viewport: { w: window.innerWidth, h: window.innerHeight },
  };
}"""


def assert_puzzle_layout(page, label: str, expected_cells: int) -> None:
    page.wait_for_timeout(80)
    metrics = page.evaluate(LAYOUT_METRICS)
    assert_true(
        f"{label}: board stays above the boost bar",
        metrics["board"]["bottom"] <= metrics["boost"]["top"] - 4,
        str(metrics),
    )
    assert_true(
        f"{label}: boost bar stays above the guide bar",
        metrics["boost"]["bottom"] <= metrics["guides"]["top"],
        str(metrics),
    )
    assert_true(
        f"{label}: board stays below the rule pills",
        metrics["rules"]["bottom"] <= metrics["board"]["top"] - 2,
        str(metrics),
    )
    assert_true(f"{label}: Reset sits in the top header", metrics["resetInHeader"] is True, str(metrics))
    assert_true(
        f"{label}: Reset sits next to the ants counter",
        metrics["reset"]["right"] <= metrics["ants"]["left"] + 1
        and abs(((metrics["reset"]["top"] + metrics["reset"]["bottom"]) / 2) - ((metrics["ants"]["top"] + metrics["ants"]["bottom"]) / 2)) <= 8
        and metrics["reset"]["bottom"] <= metrics["header"]["bottom"] + 1,
        str(metrics),
    )
    assert_true(f"{label}: expected cell count", len(metrics["cells"]) == expected_cells, str(len(metrics["cells"])))
    for i, cell in enumerate(metrics["cells"]):
        assert_true(f"{label}: cell {i} stays square", abs(cell["w"] - cell["h"]) <= 1.0, str(cell))
    assert_true(
        f"{label}: board stays inside the viewport",
        metrics["board"]["top"] >= 0 and metrics["board"]["bottom"] <= metrics["viewport"]["h"] + 0.5,
        str(metrics["board"]),
    )


def run_layout(browser, base: str, width: int, height: int, tag: str, shots: bool) -> None:
    page = browser.new_page(viewport={"width": width, "height": height})
    errors: list[str] = []
    failed: list[str] = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.on("requestfailed", lambda req: failed.append(f"{req.url} {req.failure}"))
    page.goto(base, wait_until="networkidle")
    page.evaluate(
        """() => {
          localStorage.setItem('pango-lost-guides-v1', JSON.stringify({
            ants: 350,
            highestWon: 99,
            currentLevel: 15,
            xp: 200,
            inventory: { hint: 1, shield: 0, autox: 0 },
            upgrades: { magnet: 0 },
            gear: ['hat'],
            guidesUsed: {},
            seenIntro: true,
            unlockedGuides: [],
          }));
        }"""
    )
    page.reload(wait_until="networkidle")
    page.wait_for_function("() => window.__PANGO__ && window.__PANGO__.ready")

    levels = [(1, 16), (15, 25), (29, 36), (49, 49), (69, 64), (87, 81)]
    for level, cells in levels:
        page.evaluate("(level) => window.__PANGO__.startLevel(level)", level)
        page.wait_for_selector("#puzzleScreen.active")
        assert_puzzle_layout(page, f"{tag} layout L{level}", cells)
        if level == 15:
            dimmed = page.evaluate(LAYOUT_METRICS)
            by_id = {btn["id"]: btn for btn in dimmed["boosts"]}
            assert_true(f"{tag} layout: Scale Shield 0 is dimmed", by_id["shieldBtn"]["empty"] is True, str(by_id))
            assert_true(f"{tag} layout: Dust Sweep 0 is dimmed", by_id["sweepBtn"]["empty"] is True, str(by_id))
            assert_true(f"{tag} layout: owned Scent Hint stays bright", by_id["hintBtn"]["empty"] is False, str(by_id))
            if shots and width == 390 and height == 660:
                page.screenshot(path=str(ARTIFACTS / "pango_puzzle_reset_header_390x660.png"), full_page=True)

    page.evaluate(
        """() => {
          const save = JSON.parse(localStorage.getItem('pango-lost-guides-v1'));
          save.inventory = { hint: 0, shield: 0, autox: 0 };
          localStorage.setItem('pango-lost-guides-v1', JSON.stringify(save));
        }"""
    )
    page.reload(wait_until="networkidle")
    page.wait_for_function("() => window.__PANGO__ && window.__PANGO__.ready")
    page.evaluate("() => window.__PANGO__.startLevel(15)")
    page.wait_for_selector("#puzzleScreen.active")
    zero = page.evaluate(LAYOUT_METRICS)
    by_id = {btn["id"]: btn for btn in zero["boosts"]}
    for boost_id in ("hintBtn", "shieldBtn", "sweepBtn"):
        assert_true(f"{tag} layout: {boost_id} dims at 0 owned", by_id[boost_id]["empty"] is True, str(by_id))
    assert_puzzle_layout(page, f"{tag} layout zero boosts", 25)
    assert_true(f"{tag} layout: no page errors", not errors, " | ".join(errors))
    assert_true(f"{tag} layout: no failed requests", not failed, " | ".join(failed))
    page.close()


def verify_home_screen_assets(base: str) -> None:
    import json
    import struct
    import urllib.request

    expected = {
        "assets/icons/apple-touch-icon.png": (180, 180),
        "assets/icons/icon-192.png": (192, 192),
        "assets/icons/icon-512.png": (512, 512),
        "assets/icons/favicon-32.png": (32, 32),
        "assets/icons/favicon-16.png": (16, 16),
        "apple-touch-icon.png": (180, 180),
    }
    for rel, size in expected.items():
        data = (ROOT / rel).read_bytes()
        assert_true(f"icon {rel}: PNG header", data[:8] == b"\x89PNG\r\n\x1a\n")
        width, height = struct.unpack(">II", data[16:24])
        assert_true(f"icon {rel}: exact size {size[0]}x{size[1]}", (width, height) == size, f"{width}x{height}")
        color_type = data[25]
        assert_true(f"icon {rel}: opaque RGB, no alpha", color_type == 2, f"color type {color_type}")

    manifest = json.loads((ROOT / "manifest.webmanifest").read_text())
    assert_true("manifest: name", manifest.get("name") == "Pango & the Lost Guides")
    assert_true("manifest: short_name", manifest.get("short_name") == "Pango")
    assert_true("manifest: start_url", manifest.get("start_url") == "./")
    assert_true("manifest: scope", manifest.get("scope") == "./")
    assert_true("manifest: display standalone", manifest.get("display") == "standalone")
    assert_true("manifest: portrait", manifest.get("orientation") == "portrait")
    icon_srcs = {icon.get("src") for icon in manifest.get("icons", [])}
    assert_true("manifest: 192 and 512 icons", {"./assets/icons/icon-192.png", "./assets/icons/icon-512.png"} <= icon_srcs, str(icon_srcs))

    html = (ROOT / "index.html").read_text()
    for needle in (
        'rel="apple-touch-icon"',
        'href="./assets/icons/apple-touch-icon.png"',
        'href="./assets/icons/favicon-32.png"',
        'href="./assets/icons/favicon-16.png"',
        'href="./manifest.webmanifest"',
        'apple-mobile-web-app-capable',
        'apple-mobile-web-app-title" content="Pango"',
        "viewport-fit=cover",
    ):
        assert_true(f"index.html includes {needle}", needle in html)

    for rel in (
        "manifest.webmanifest",
        "apple-touch-icon.png",
        "assets/icons/apple-touch-icon.png",
        "assets/icons/icon-192.png",
        "assets/icons/icon-512.png",
        "assets/icons/favicon-32.png",
        "assets/icons/favicon-16.png",
    ):
        with urllib.request.urlopen(base + rel) as response:
            body = response.read()
            assert_true(f"HTTP 200 {rel}", response.status == 200 and len(body) > 0, str(response.status))


def main() -> None:
    httpd = socketserver.TCPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    port = httpd.server_address[1]
    base = f"http://127.0.0.1:{port}/"
    verify_home_screen_assets(base)

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        run_viewport(browser, base, 390, 844, "mobile", shots=True)
        run_viewport(browser, base, 1280, 800, "desktop", shots=False)
        run_level10(browser, base, 390, 844, "mobile", shots=True)
        run_level10(browser, base, 1280, 800, "desktop", shots=False)
        run_level25(browser, base, 390, 844, "mobile", shots=True)
        run_level25(browser, base, 1280, 800, "desktop", shots=False)
        run_boosts(browser, base, 390, 844, "mobile", shots=True)
        run_boosts(browser, base, 1280, 800, "desktop", shots=False)
        run_layout(browser, base, 390, 640, "390x640", shots=False)
        run_layout(browser, base, 390, 660, "390x660", shots=True)
        run_layout(browser, base, 390, 700, "390x700", shots=False)
        run_layout(browser, base, 390, 844, "390x844", shots=False)
        run_layout(browser, base, 1280, 800, "1280x800", shots=False)
        browser.close()

    httpd.shutdown()
    print("Browser verification passed.")


if __name__ == "__main__":
    main()
