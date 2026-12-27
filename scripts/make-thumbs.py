#!/usr/bin/env python3
"""Make small WebP copies of the gallery and shop pictures, for the front page.

    python3 scripts/make-thumbs.py

Reads every /assets/... picture named in src/gallery-data.js and src/shop-data.js
and writes public/assets/thumbs/<name>.webp (animated GIFs stay animated).
Run it again after adding pictures: it skips thumbnails that are already newer
than their source. The page falls back to the full picture if a thumbnail is missing.
Needs Pillow (pip install pillow).
"""
import io
import re
import sys
from pathlib import Path

from PIL import Image, ImageSequence

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
OUT = PUBLIC / "assets" / "thumbs"
MAX_H = 560   # gallery cards are at most ~270px tall; x2 for sharp phone screens
MAX_W = 1000
SOURCES = ["src/gallery-data.js", "src/shop-data.js"]


def scale_for(w, h, pixel_art):
    """Pixel art shrinks by a whole number so its pixels stay crisp."""
    s = min(1, MAX_H / h, MAX_W / w)
    if s >= 1:
        return 1, w, h
    if pixel_art:
        n = 1
        while h / (n + 1) >= MAX_H * 0.5 and (h / n > MAX_H or w / n > MAX_W):
            n += 1
        return 1 / n, max(1, round(w / n)), max(1, round(h / n))
    return s, max(1, round(w * s)), max(1, round(h * s))


def encode(frames, durations, lossless, loop):
    buf = io.BytesIO()
    opts = dict(format="WEBP", lossless=lossless, quality=100 if lossless else 82, method=6)
    if len(frames) > 1:
        opts.update(save_all=True, append_images=frames[1:], duration=durations, loop=loop)
    frames[0].save(buf, **opts)
    return buf.getvalue()


def make(src: Path, dst: Path):
    im = Image.open(src)
    pixel_art = src.suffix.lower() in (".png", ".gif")
    frames, durations = [], []
    for fr in ImageSequence.Iterator(im):
        frames.append(fr.convert("RGBA"))
        durations.append(fr.info.get("duration", im.info.get("duration", 100)))
    w, h = frames[0].size
    s, nw, nh = scale_for(w, h, pixel_art)
    if s < 1:
        resample = Image.NEAREST if pixel_art else Image.LANCZOS
        frames = [f.resize((nw, nh), resample) for f in frames]
    loop = im.info.get("loop", 0)
    data = encode(frames, durations, False, loop)
    if pixel_art:   # lossless keeps hard pixel edges clean; use it unless it's much bigger
        exact = encode(frames, durations, True, loop)
        if len(exact) <= len(data) * 1.6:
            data = exact
    dst.write_bytes(data)
    return w, h, nw, nh, src.stat().st_size, len(data)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    paths = []
    for f in SOURCES:
        for p in re.findall(r"""['"](/assets/[^'"]+\.(?:png|jpe?g|gif))['"]""", (ROOT / f).read_text(), re.I):
            if p not in paths:
                paths.append(p)
    before = after = 0
    for p in paths:
        src = PUBLIC / p.lstrip("/")
        if not src.exists():
            print(f"missing  {p}", file=sys.stderr)
            continue
        dst = OUT / (src.stem + ".webp")
        if dst.exists() and dst.stat().st_mtime >= src.stat().st_mtime:
            before += src.stat().st_size
            after += dst.stat().st_size
            continue
        w, h, nw, nh, a, b = make(src, dst)
        before += a
        after += b
        print(f"{src.name:40} {w}x{h} -> {nw}x{nh}  {a // 1024}KB -> {b // 1024}KB")
    print(f"total {before / 1e6:.1f}MB -> {after / 1e6:.1f}MB")


if __name__ == "__main__":
    main()
