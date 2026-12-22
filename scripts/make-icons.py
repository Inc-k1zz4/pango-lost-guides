#!/usr/bin/env python3
"""Compose opaque Pango home-screen icons from the existing portrait art."""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
PORTRAIT = ROOT / "assets" / "pango" / "portrait.png"
OUT = ROOT / "assets" / "icons"
MASTER = 1024


def lerp(a: int, b: int, t: float) -> int:
    return int(a + (b - a) * t)


def paint_backdrop(size: int) -> Image.Image:
    img = Image.new("RGB", (size, size), (196, 92, 48))
    px = img.load()
    horizon = int(size * 0.62)
    for y in range(size):
        if y < horizon:
            t = y / max(1, horizon - 1)
            color = (
                lerp(255, 244, t),
                lerp(186, 138, t),
                lerp(92, 58, t),
            )
            if t > 0.55:
                u = (t - 0.55) / 0.45
                color = (
                    lerp(color[0], 214, u),
                    lerp(color[1], 112, u),
                    lerp(color[2], 52, u),
                )
        else:
            t = (y - horizon) / max(1, size - horizon - 1)
            color = (
                lerp(168, 122, t),
                lerp(92, 64, t),
                lerp(36, 28, t),
            )
        for x in range(size):
            px[x, y] = color

    overlay = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    sun_x, sun_y, sun_r = int(size * 0.72), int(size * 0.28), int(size * 0.16)
    for i, alpha in enumerate((36, 58, 90, 140)):
        r = sun_r + (4 - i) * int(size * 0.08)
        draw.ellipse((sun_x - r, sun_y - r, sun_x + r, sun_y + r), fill=(255, 196, 72, alpha))
    draw.ellipse(
        (sun_x - sun_r, sun_y - sun_r, sun_x + sun_r, sun_y + sun_r),
        fill=(255, 214, 96, 245),
    )
    draw.ellipse(
        (sun_x - int(sun_r * 0.55), sun_y - int(sun_r * 0.62), sun_x + int(sun_r * 0.2), sun_y - int(sun_r * 0.05)),
        fill=(255, 244, 190, 160),
    )
    hill = [
        (0, int(size * 0.66)),
        (int(size * 0.22), int(size * 0.58)),
        (int(size * 0.46), int(size * 0.64)),
        (int(size * 0.7), int(size * 0.56)),
        (size, int(size * 0.63)),
        (size, size),
        (0, size),
    ]
    draw.polygon(hill, fill=(122, 68, 32, 210))
    ground = [
        (0, int(size * 0.74)),
        (int(size * 0.35), int(size * 0.7)),
        (size, int(size * 0.76)),
        (size, size),
        (0, size),
    ]
    draw.polygon(ground, fill=(92, 48, 24, 235))
    img = Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")
    return img


def add_gloss(img: Image.Image) -> Image.Image:
    size = img.size[0]
    gloss = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(gloss)
    draw.ellipse(
        (-int(size * 0.18), -int(size * 0.42), int(size * 1.05), int(size * 0.42)),
        fill=(255, 255, 255, 62),
    )
    draw.ellipse(
        (int(size * 0.08), int(size * 0.02), int(size * 0.62), int(size * 0.22)),
        fill=(255, 248, 230, 48),
    )
    gloss = gloss.filter(ImageFilter.GaussianBlur(radius=size * 0.03))
    return Image.alpha_composite(img.convert("RGBA"), gloss).convert("RGB")


def compose_master() -> Image.Image:
    canvas = paint_backdrop(MASTER)
    portrait = Image.open(PORTRAIT).convert("RGBA")
    cropped = portrait.crop(portrait.getbbox())
    target_h = int(MASTER * 0.70)
    scale = target_h / cropped.height
    target_w = int(cropped.width * scale)
    if target_w > int(MASTER * 0.74):
        scale = (MASTER * 0.74) / cropped.width
        target_w = int(cropped.width * scale)
        target_h = int(cropped.height * scale)
    sprite = cropped.resize((target_w, target_h), Image.Resampling.LANCZOS)
    shadow = Image.new("RGBA", (MASTER, MASTER), (0, 0, 0, 0))
    sx = (MASTER - target_w) // 2
    sy = int(MASTER * 0.18)
    shade = Image.new("RGBA", sprite.size, (40, 18, 8, 0))
    shade.putalpha(sprite.getchannel("A").point(lambda a: int(a * 0.35)))
    shadow.paste(shade, (sx + 10, sy + 18), shade)
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=16))
    canvas = Image.alpha_composite(canvas.convert("RGBA"), shadow)
    canvas.paste(sprite, (sx, sy), sprite)
    return add_gloss(canvas.convert("RGB"))


def save_rgb(img: Image.Image, path: Path, size: int) -> None:
    out = img.resize((size, size), Image.Resampling.LANCZOS).convert("RGB")
    path.parent.mkdir(parents=True, exist_ok=True)
    out.save(path, format="PNG", optimize=True)


def main() -> None:
    master = compose_master()
    save_rgb(master, OUT / "icon-512.png", 512)
    save_rgb(master, OUT / "icon-192.png", 192)
    save_rgb(master, OUT / "apple-touch-icon.png", 180)
    save_rgb(master, OUT / "favicon-32.png", 32)
    save_rgb(master, OUT / "favicon-16.png", 16)
    save_rgb(master, ROOT / "apple-touch-icon.png", 180)
    print("wrote Pango app icons")


if __name__ == "__main__":
    main()
