#!/usr/bin/env python3
"""Chroma-key generated art into transparent PNGs for GitHub Pages."""

from __future__ import annotations

import os
from collections import deque

from PIL import Image, ImageFilter

SRC = "/opt/cursor/artifacts/assets"
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ASSETS = os.path.join(ROOT, "assets")


def is_chroma(r: int, g: int, b: int, loose: bool = False) -> bool:
    if loose:
        return g > 120 and g > r + 28 and g > b + 28 and (g - max(r, b)) > 24
    return g > 150 and g > r + 40 and g > b + 40 and (g - max(r, b)) > 36


def chroma_key(im: Image.Image, loose: bool = False) -> Image.Image:
    im = im.convert("RGBA")
    w, h = im.size
    px = im.load()
    visited = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()

    def try_push(x: int, y: int) -> None:
        if 0 <= x < w and 0 <= y < h and not visited[y][x]:
            r, g, b, _a = px[x, y]
            if is_chroma(r, g, b, loose=loose):
                visited[y][x] = True
                q.append((x, y))

    for x in range(w):
        try_push(x, 0)
        try_push(x, h - 1)
    for y in range(h):
        try_push(0, y)
        try_push(w - 1, y)

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            try_push(nx, ny)

    # Soft fringe: fade remaining near-green edge pixels.
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if is_chroma(r, g, b, loose=True):
                # Keep interior subject greens (leaves) unless they touch transparency.
                edge = False
                for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0:
                        edge = True
                        break
                if edge or loose:
                    px[x, y] = (r, g, b, 0)
                    continue
            # Despill leftover green fringe.
            if g > r + 18 and g > b + 18:
                ng = min(g, max(r, b) + 12)
                px[x, y] = (r, ng, b, a)

    return im


def keep_largest_component(im: Image.Image) -> Image.Image:
    """Drop leftover chroma-shadow blobs that are not part of the main sprite."""
    im = im.convert("RGBA")
    w, h = im.size
    px = im.load()
    seen = [[False] * w for _ in range(h)]
    best = []
    for y in range(h):
        for x in range(w):
            if seen[y][x] or px[x, y][3] < 16:
                continue
            stack = [(x, y)]
            seen[y][x] = True
            cells = []
            while stack:
                cx, cy = stack.pop()
                cells.append((cx, cy))
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < w and 0 <= ny < h and not seen[ny][nx] and px[nx, ny][3] >= 16:
                        seen[ny][nx] = True
                        stack.append((nx, ny))
            if len(cells) > len(best):
                best = cells
    keep = set(best)
    for y in range(h):
        for x in range(w):
            if px[x, y][3] and (x, y) not in keep:
                px[x, y] = (0, 0, 0, 0)
    return im


def bbox_alpha(im: Image.Image, pad: int = 8) -> tuple[int, int, int, int]:
    a = im.split()[-1]
    box = a.getbbox()
    if not box:
        return (0, 0, im.width, im.height)
    l, t, r, b = box
    l = max(0, l - pad)
    t = max(0, t - pad)
    r = min(im.width, r + pad)
    b = min(im.height, b + pad)
    return (l, t, r, b)


def fit_sprite(im: Image.Image, size: int = 512, feet_align: bool = True) -> Image.Image:
    cropped = im.crop(bbox_alpha(im, pad=12))
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    scale = min((size - 24) / cropped.width, (size - 24) / cropped.height)
    nw = max(1, int(cropped.width * scale))
    nh = max(1, int(cropped.height * scale))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    x = (size - nw) // 2
    y = size - nh - 10 if feet_align else (size - nh) // 2
    canvas.paste(resized, (x, y), resized)
    return canvas


def save_png(im: Image.Image, path: str) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, "PNG", optimize=True)
    print(f"wrote {path} {im.size} mode={im.mode}")


def process_sprite(src_name: str, dest: str, size: int = 512, feet: bool = True) -> None:
    im = Image.open(os.path.join(SRC, src_name))
    keyed = keep_largest_component(chroma_key(im))
    save_png(fit_sprite(keyed, size=size, feet_align=feet), dest)


def process_badge(src_name: str, dest: str, size: int = 384) -> None:
    im = Image.open(os.path.join(SRC, src_name))
    keyed = keep_largest_component(chroma_key(im))
    save_png(fit_sprite(keyed, size=size, feet_align=False), dest)


GUIDE_SOURCES = {
    "lion": {
        "idle": "lion_idle_chroma.jpg",
        "idle2": "lion_idle2_chroma.jpg",
        "walk1": "lion_walk1_chroma.jpg",
        "walk2": "lion_walk2_chroma.jpg",
        "walk3": "lion_walk3_chroma.jpg",
        "run1": "lion_run1_chroma.jpg",
        "run2": "lion_run2_chroma.jpg",
        "run3": "lion_run3_chroma.jpg",
        "celebrate": "lion_celebrate_chroma.jpg",
    },
    "leopard": {
        "idle": "leopard_idle_chroma.jpg",
        "idle2": "leopard_idle2_chroma.jpg",
        "walk1": "leopard_walk1_chroma.jpg",
        "walk2": "leopard_walk2_chroma.jpg",
        "walk3": "leopard_walk3_chroma.jpg",
        "run1": "leopard_run1_chroma.jpg",
        "run2": "leopard_run2_chroma.jpg",
        "celebrate": "leopard_celebrate_chroma.jpg",
    },
    "elephant": {
        "idle": "elephant_idle_chroma.jpg",
        "idle2": "elephant_idle2_chroma.jpg",
        "walk1": "elephant_walk1_chroma.jpg",
        "walk2": "elephant_walk2_chroma.jpg",
        "walk3": "elephant_walk3_chroma.jpg",
        "run1": "elephant_run1_chroma.jpg",
        "run2": "elephant_run2_chroma.jpg",
        "celebrate": "elephant_celebrate_chroma.jpg",
    },
    "rhino": {
        "idle": "rhino_idle_chroma-2.jpg",
        "idle2": "rhino_idle2_chroma.jpg",
        "walk1": "rhino_walk1_chroma.jpg",
        "walk2": "rhino_walk2_chroma.jpg",
        "walk3": "rhino_walk3_chroma.jpg",
        "run1": "rhino_run1_chroma.jpg",
        "run2": "rhino_run2_chroma.jpg",
        "celebrate": "rhino_celebrate_chroma.jpg",
    },
    "buffalo": {
        "idle": "buffalo_idle_chroma.jpg",
        "idle2": "buffalo_idle2_chroma.jpg",
        "walk1": "buffalo_walk1_chroma.jpg",
        "walk2": "buffalo_walk2_chroma.jpg",
        "walk3": "buffalo_walk3_chroma.jpg",
        "run1": "buffalo_run1_chroma.jpg",
        "run2": "buffalo_run2_chroma.jpg",
        "celebrate": "buffalo_celebrate_chroma.jpg",
    },
}


def process_guide_set(guide_id: str, frames: dict[str, str], size: int = 512) -> None:
    """Chroma-key a guide's frames onto one shared scale so animation does not pop."""
    cropped: dict[str, Image.Image] = {}
    for pose, src_name in frames.items():
        im = Image.open(os.path.join(SRC, src_name))
        keyed = keep_largest_component(chroma_key(im))
        cropped[pose] = keyed.crop(bbox_alpha(keyed, pad=10))

    max_w = max(im.width for im in cropped.values())
    max_h = max(im.height for im in cropped.values())
    scale = min((size - 28) / max_w, (size - 28) / max_h)

    dest_dir = os.path.join(ASSETS, "guides", guide_id)
    idle_canvas = None
    for pose, sprite in cropped.items():
        nw = max(1, int(sprite.width * scale))
        nh = max(1, int(sprite.height * scale))
        resized = sprite.resize((nw, nh), Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        x = (size - nw) // 2
        y = size - nh - 12
        canvas.paste(resized, (x, y), resized)
        save_png(canvas, os.path.join(dest_dir, f"{pose}.png"))
        if pose == "idle":
            idle_canvas = canvas

    if idle_canvas is not None:
        save_png(idle_canvas, os.path.join(ASSETS, "guides", f"{guide_id}.png"))


def process_full(src_name: str, dest: str, key: bool, max_w: int = 1920) -> None:
    im = Image.open(os.path.join(SRC, src_name)).convert("RGBA")
    if key:
        im = chroma_key(im, loose=True)
    if im.width > max_w:
        nh = int(im.height * (max_w / im.width))
        im = im.resize((max_w, nh), Image.Resampling.LANCZOS)
    save_png(im, dest)


def alpha_stats(path: str) -> None:
    im = Image.open(path)
    if im.mode != "RGBA":
        print(f"  {path}: no alpha")
        return
    a = list(im.split()[-1].getdata())
    trans = sum(1 for v in a if v < 16)
    opaque = sum(1 for v in a if v > 240)
    print(f"  {os.path.basename(path)}: {im.size} transparent={trans} opaque={opaque} total={len(a)}")


def main() -> None:
    process_sprite("pango_idle_chroma.jpg", os.path.join(ASSETS, "pango", "idle.png"))
    process_sprite("pango_eat_chroma.jpg", os.path.join(ASSETS, "pango", "eat.png"))
    process_sprite("pango_portrait_chroma.jpg", os.path.join(ASSETS, "pango", "portrait.png"), feet=False)
    for i in range(1, 7):
        process_sprite(f"pango_walk{i}_chroma.jpg", os.path.join(ASSETS, "pango", f"walk{i}.png"))

    process_sprite("ant_chroma.jpg", os.path.join(ASSETS, "ants", "ant.png"), size=256, feet=False)
    process_sprite("anthill_chroma.jpg", os.path.join(ASSETS, "hills", "current.png"), size=384)
    process_sprite("anthill_done_chroma.jpg", os.path.join(ASSETS, "hills", "completed.png"), size=384)
    process_sprite("anthill_next_chroma.jpg", os.path.join(ASSETS, "hills", "upcoming.png"), size=384)

    for name, frames in GUIDE_SOURCES.items():
        process_guide_set(name, frames)

    process_full("parallax_far.jpg", os.path.join(ASSETS, "parallax", "far.png"), key=False)
    process_full("parallax_mid_chroma.jpg", os.path.join(ASSETS, "parallax", "mid.png"), key=True)
    process_full("parallax_near_chroma.jpg", os.path.join(ASSETS, "parallax", "near.png"), key=True)

    # Favicon from portrait
    portrait = Image.open(os.path.join(ASSETS, "pango", "portrait.png")).resize((64, 64), Image.Resampling.LANCZOS)
    save_png(portrait, os.path.join(ASSETS, "ui", "favicon.png"))

    print("alpha checks:")
    for rel in [
        "pango/idle.png",
        "pango/walk1.png",
        "pango/eat.png",
        "ants/ant.png",
        "hills/current.png",
        "guides/lion.png",
        "guides/lion/idle.png",
        "guides/lion/run1.png",
        "guides/lion/celebrate.png",
        "guides/leopard/idle.png",
        "guides/elephant/celebrate.png",
        "guides/rhino/walk1.png",
        "guides/buffalo/idle2.png",
        "parallax/mid.png",
        "parallax/near.png",
        "parallax/far.png",
    ]:
        alpha_stats(os.path.join(ASSETS, rel))


if __name__ == "__main__":
    main()
