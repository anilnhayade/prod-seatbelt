#!/usr/bin/env python3
"""Render the 1280x640 GitHub social preview."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / ".github" / "social-preview.png"

W, H = 1280, 640
BG = (15, 23, 42)
PANEL = (17, 24, 39)
ACCENT = (56, 189, 248)
TEXT = (248, 250, 252)
MUTED = (148, 163, 184)
GREEN = (74, 222, 128)
RED = (248, 113, 113)
AMBER = (251, 191, 36)


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ]
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def main() -> None:
    img = Image.new("RGB", (W, H), BG)
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle((48, 48, W - 48, H - 48), radius=28, fill=PANEL)
    draw.rectangle((48, 48, 64, H - 48), fill=ACCENT)

    draw.text((96, 88), "prod-seatbelt", font=font(64, bold=True), fill=TEXT)
    draw.text(
        (96, 172),
        "Safe-change workflow for AI coding agents on live servers",
        font=font(28),
        fill=MUTED,
    )

    steps = [
        (RED, "1  Block destructive commands on mapped prod targets"),
        (AMBER, "2  Require a verified backup before a live write"),
        (ACCENT, "3  Ask a human, then verify and record a rollback note"),
    ]
    y = 260
    for color, label in steps:
        draw.ellipse((104, y + 8, 124, y + 28), fill=color)
        draw.text((144, y), label, font=font(26), fill=TEXT)
        y += 64

    draw.text((96, 520), "map  →  backup  →  approve  →  verify  →  rollback", font=font(24, bold=True), fill=GREEN)
    draw.text((96, 560), "Claude Code  ·  Codex CLI  ·  Cursor     MIT", font=font(22), fill=MUTED)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    img.save(OUT, "PNG")
    print(f"wrote {OUT} ({W}x{H})")


if __name__ == "__main__":
    main()
