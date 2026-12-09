"""Crop the brand mark and write a multi-resolution ICO plus web icons."""
import io
import struct
import sys
from pathlib import Path

from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / "public" / "brand-logo.png"
SIZES = (16, 20, 24, 32, 40, 48, 64, 96, 128, 256)


def content_box(im: Image.Image, thresh: int = 28):
    px = im.load()
    w, h = im.size
    minx, miny, maxx, maxy = w, h, -1, -1
    for y in range(h):
        for x in range(w):
            if px[x, y][3] > thresh:
                minx, miny = min(minx, x), min(miny, y)
                maxx, maxy = max(maxx, x), max(maxy, y)
    if maxx < 0:
        raise SystemExit("logo has no opaque pixels")
    return minx, miny, maxx + 1, maxy + 1


def crop_tight(im: Image.Image, margin: float = 0.06) -> Image.Image:
    left, top, right, bottom = content_box(im)
    cw, ch = right - left, bottom - top
    pad_x, pad_y = int(cw * margin), int(ch * margin)
    left, top = left - pad_x, top - pad_y
    right, bottom = right + pad_x, bottom + pad_y
    side = max(right - left, bottom - top)
    cx, cy = (left + right) / 2, (top + bottom) / 2
    left, top = int(round(cx - side / 2)), int(round(cy - side / 2))
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    src = im.crop((max(left, 0), max(top, 0), min(left + side, im.width), min(top + side, im.height)))
    canvas.paste(src, (max(0, -left), max(0, -top)))
    return canvas


def bolden_eyes(im: Image.Image) -> Image.Image:
    px = im.load()
    w, h = im.size
    eyes = []
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a > 90 and r > 190 and g > 190 and b > 200:
                eyes.append((x, y, r, g, b, a))
    if not eyes:
        return im
    out = im.copy()
    op = out.load()
    for x, y, r, g, b, a in eyes:
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                nx, ny = x + dx, y + dy
                if not (0 <= nx < w and 0 <= ny < h):
                    continue
                nr, ng, nb, na = op[nx, ny]
                if na < 40:
                    continue
                op[nx, ny] = (
                    min(255, int(nr * 0.35 + r * 0.65)),
                    min(255, int(ng * 0.35 + g * 0.65)),
                    min(255, int(nb * 0.25 + b * 0.75)),
                    max(na, a),
                )
    return out.filter(ImageFilter.UnsharpMask(radius=0.6, percent=80, threshold=2))


def layer(master: Image.Image, size: int) -> Image.Image:
    image = master.resize((size, size), Image.Resampling.LANCZOS)
    if size <= 32:
        image = bolden_eyes(image)
    return image


def png_bytes(im: Image.Image) -> bytes:
    buf = io.BytesIO()
    im.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def write_ico(path: Path, images: list[Image.Image]) -> None:
    blobs = [png_bytes(im) for im in images]
    header = struct.pack("<HHH", 0, 1, len(blobs))
    entries = bytearray()
    body = bytearray()
    offset = 6 + 16 * len(blobs)
    for im, blob in zip(images, blobs):
        w = 0 if im.width >= 256 else im.width
        h = 0 if im.height >= 256 else im.height
        entries += struct.pack("<BBBBHHII", w, h, 0, 0, 1, 32, len(blob), offset)
        offset += len(blob)
        body += blob
    path.write_bytes(header + entries + body)


def ico_layers(path: Path) -> list[int]:
    raw = path.read_bytes()
    _reserved, kind, count = struct.unpack_from("<HHH", raw, 0)
    if kind != 1:
        raise SystemExit(f"{path} is not an icon")
    sizes = []
    for i in range(count):
        w, h, *_rest, nbytes, off = struct.unpack_from("<BBBBHHII", raw, 6 + 16 * i)
        width = 256 if w == 0 else w
        height = 256 if h == 0 else h
        if width != height or raw[off:off + 8] != b"\x89PNG\r\n\x1a\n":
            raise SystemExit(f"layer {width}x{height} is not a PNG")
        sizes.append(width)
        if off + nbytes > len(raw):
            raise SystemExit("truncated ico")
    return sizes


def main() -> None:
    master = crop_tight(Image.open(SRC).convert("RGBA"))
    images = [layer(master, size) for size in SIZES]
    build = ROOT / "desktop" / "electron" / "build"
    build.mkdir(parents=True, exist_ok=True)
    ico = build / "icon.ico"
    write_ico(ico, images)
    images[-1].save(build / "icon.png")
    header = Image.new("RGBA", (150, 57), (11, 18, 36, 255))
    mark = images[5].resize((48, 48), Image.Resampling.LANCZOS)
    header.paste(mark, (8, 4), mark)
    header.convert("RGB").save(build / "installerHeader.bmp")
    public = ROOT / "public"
    images[5].save(public / "favicon.png")
    write_ico(public / "favicon.ico", [images[i] for i in (0, 3, 5, 6)])
    master.resize((180, 180), Image.Resampling.LANCZOS).save(public / "apple-touch-icon.png")
    master.resize((192, 192), Image.Resampling.LANCZOS).save(public / "icon-192.png")
    master.resize((512, 512), Image.Resampling.LANCZOS).save(public / "icon-512.png")
    found = ico_layers(ico)
    expect = list(SIZES)
    if found != expect:
        raise SystemExit(f"ico layers {found} != {expect}")
    corner = images[-1].getpixel((0, 0))
    if corner[3] != 0:
        raise SystemExit(f"icon padding is not transparent: {corner}")
    print("ico layers", found)
    print("tight source", master.size, "corner alpha", corner[3])


if __name__ == "__main__":
    sys.exit(main())
