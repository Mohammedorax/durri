#!/usr/bin/env python3
"""تجهيز لقطات الشاشة لعرض GitHub: تحويل PNG الجذور إلى WebP مضغوط داخل docs/screenshots."""
from PIL import Image
from pathlib import Path

ROOT = Path("/home/z/my-project")
OUT = ROOT / "docs" / "screenshots"
OUT.mkdir(parents=True, exist_ok=True)

for name in ["dashboard", "students", "sessions", "attendance"]:
    src = ROOT / f"{name}.png"
    im = Image.open(src).convert("RGB")
    w, h = im.size
    if w > 1280:  # سقف العرض لعرض مريح في README
        im = im.resize((1280, round(h * 1280 / w)), Image.LANCZOS)
    dst = OUT / f"{name}.webp"
    im.save(dst, "WEBP", quality=72, method=6)
    kb = dst.stat().st_size / 1024
    print(f"✓ {dst.relative_to(ROOT)}  {kb:.1f}KB  (الأصل {src.stat().st_size/1024:.0f}KB)")
