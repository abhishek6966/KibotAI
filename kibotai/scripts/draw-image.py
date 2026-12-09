import math
import os
import struct
import sys
import zlib

SIZE = 512
SCALE = 2
WIDTH = SIZE * SCALE


class Canvas:
    def __init__(self, background):
        self.pixels = bytearray(background * (WIDTH * WIDTH))

    def ellipse(self, center_x, center_y, radius_x, radius_y, color):
        center_x = round(center_x * SCALE)
        center_y = round(center_y * SCALE)
        radius_x = max(1, round(radius_x * SCALE))
        radius_y = max(1, round(radius_y * SCALE))
        left = max(0, center_x - radius_x)
        right = min(WIDTH - 1, center_x + radius_x)
        top = max(0, center_y - radius_y)
        bottom = min(WIDTH - 1, center_y + radius_y)
        inverse_x = 1 / (radius_x * radius_x)
        inverse_y = 1 / (radius_y * radius_y)
        color_bytes = bytes(color)
        for y in range(top, bottom + 1):
            vertical = (y - center_y) ** 2 * inverse_y
            row = y * WIDTH * 3
            for x in range(left, right + 1):
                if (x - center_x) ** 2 * inverse_x + vertical <= 1:
                    offset = row + x * 3
                    self.pixels[offset:offset + 3] = color_bytes

    def polygon(self, points, color):
        scaled = [(round(x * SCALE), round(y * SCALE)) for x, y in points]
        top = max(0, min(y for _, y in scaled))
        bottom = min(WIDTH - 1, max(y for _, y in scaled))
        color_bytes = bytes(color)
        for y in range(top, bottom + 1):
            intersections = []
            for index, (x1, y1) in enumerate(scaled):
                x2, y2 = scaled[(index + 1) % len(scaled)]
                if (y1 <= y < y2) or (y2 <= y < y1):
                    intersections.append(round(x1 + (y - y1) * (x2 - x1) / (y2 - y1)))
            intersections.sort()
            row = y * WIDTH * 3
            for index in range(0, len(intersections) - 1, 2):
                left = max(0, intersections[index])
                right = min(WIDTH - 1, intersections[index + 1])
                for x in range(left, right + 1):
                    offset = row + x * 3
                    self.pixels[offset:offset + 3] = color_bytes

    def line(self, start, end, color, thickness=3):
        x1, y1 = start
        x2, y2 = end
        steps = max(1, round(max(abs(x2 - x1), abs(y2 - y1)) * SCALE))
        radius = max(1, thickness / 2)
        for step in range(steps + 1):
            amount = step / steps
            x = x1 + (x2 - x1) * amount
            y = y1 + (y2 - y1) * amount
            self.ellipse(x, y, radius, radius, color)

    def arc(self, center, radius_x, radius_y, start, end, color, thickness=4):
        points = []
        for step in range(81):
            angle = start + (end - start) * step / 80
            points.append((center[0] + radius_x * math.cos(angle), center[1] + radius_y * math.sin(angle)))
        for first, second in zip(points, points[1:]):
            self.line(first, second, color, thickness)

    def save(self, output_path):
        small = bytearray(SIZE * SIZE * 3)
        for y in range(SIZE):
            for x in range(SIZE):
                destination = (y * SIZE + x) * 3
                source = ((y * SCALE) * WIDTH + x * SCALE) * 3
                for channel in range(3):
                    small[destination + channel] = (
                        self.pixels[source + channel]
                        + self.pixels[source + 3 + channel]
                        + self.pixels[source + WIDTH * 3 + channel]
                        + self.pixels[source + WIDTH * 3 + 3 + channel]
                    ) // 4
        raw = b"".join(b"\x00" + small[y * SIZE * 3:(y + 1) * SIZE * 3] for y in range(SIZE))
        png = b"\x89PNG\r\n\x1a\n"
        png += _chunk(b"IHDR", struct.pack(">IIBBBBB", SIZE, SIZE, 8, 2, 0, 0, 0))
        png += _chunk(b"IDAT", zlib.compress(raw, 9))
        png += _chunk(b"IEND", b"")
        os.makedirs(os.path.dirname(output_path), exist_ok=True)
        with open(output_path, "wb") as image_file:
            image_file.write(png)


def _chunk(kind, data):
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)


def draw_banana(canvas):
    background = (250, 248, 242)
    dark = (83, 55, 28)
    canvas.ellipse(256, 251, 187, 105, dark)
    canvas.ellipse(256, 246, 177, 95, (247, 195, 43))
    canvas.ellipse(256, 184, 168, 93, background)
    canvas.line((88, 247), (122, 224), dark, 13)
    canvas.line((424, 247), (393, 221), dark, 13)
    canvas.arc((256, 246), 145, 75, 0.18, math.pi - 0.18, (255, 224, 106), 7)
    for x, y, radius in ((180, 307, 3), (232, 329, 3), (294, 332, 3), (346, 307, 3)):
        canvas.ellipse(x, y, radius, radius, (218, 159, 35))


def draw_monkey(canvas):
    dark = (74, 39, 24)
    brown = (139, 79, 45)
    tan = (247, 215, 170)
    for x in (109, 403):
        canvas.ellipse(x, 253, 82, 91, dark)
        canvas.ellipse(x, 253, 61, 69, (205, 137, 91))
    canvas.ellipse(256, 248, 193, 214, dark)
    canvas.ellipse(256, 248, 179, 200, brown)
    canvas.ellipse(256, 302, 119, 88, tan)
    canvas.ellipse(203, 294, 65, 53, tan)
    canvas.ellipse(309, 294, 65, 53, tan)
    for x in (205, 307):
        canvas.ellipse(x, 210, 27, 34, (255, 255, 255))
        canvas.ellipse(x + 3, 216, 11, 16, (38, 29, 24))
        canvas.ellipse(x + 6, 210, 4, 5, (255, 255, 255))
    canvas.ellipse(256, 283, 20, 13, dark)
    canvas.arc((256, 321), 54, 27, 0, math.pi, dark, 5)


def draw_cow(canvas):
    dark = (45, 48, 52)
    white = (250, 249, 242)
    canvas.ellipse(430, 84, 38, 38, (255, 220, 126))
    canvas.polygon([(0, 380), (512, 350), (512, 512), (0, 512)], (139, 184, 116))
    canvas.polygon([(154, 349), (198, 349), (196, 440), (153, 440)], white)
    canvas.polygon([(265, 352), (306, 352), (309, 440), (265, 440)], white)
    canvas.polygon([(345, 329), (383, 329), (386, 438), (343, 438)], white)
    canvas.line((126, 276), (90, 337), dark, 8)
    canvas.ellipse(83, 345, 11, 14, dark)
    canvas.ellipse(253, 294, 151, 92, white)
    canvas.ellipse(181, 275, 38, 30, dark)
    canvas.ellipse(281, 327, 28, 22, dark)
    canvas.ellipse(343, 263, 29, 33, dark)
    for x in (153, 195, 267, 307, 345, 383):
        canvas.polygon([(x, 432), (x + 38, 432), (x + 38, 453), (x, 453)], dark)
    canvas.ellipse(397, 240, 69, 78, white)
    canvas.polygon([(345, 195), (302, 169), (326, 221)], white)
    canvas.polygon([(443, 195), (483, 170), (468, 226)], white)
    canvas.polygon([(351, 191), (319, 179), (337, 211)], (217, 153, 149))
    canvas.polygon([(449, 191), (474, 181), (462, 214)], (217, 153, 149))
    canvas.polygon([(360, 171), (374, 143), (388, 181)], (224, 184, 124))
    canvas.polygon([(411, 178), (429, 146), (439, 190)], (224, 184, 124))
    canvas.ellipse(379, 232, 9, 12, dark)
    canvas.ellipse(424, 232, 9, 12, dark)
    canvas.ellipse(403, 281, 42, 28, (235, 169, 166))
    canvas.ellipse(389, 280, 4, 5, dark)
    canvas.ellipse(417, 280, 4, 5, dark)
    canvas.arc((402, 265), 31, 25, 0.1, math.pi - 0.1, dark, 3)


def draw_abstract(canvas):
    canvas.ellipse(384, 118, 49, 49, (250, 190, 83))
    canvas.polygon([(0, 330), (115, 245), (250, 332), (380, 240), (512, 333), (512, 512), (0, 512)], (119, 168, 129))
    canvas.polygon([(0, 390), (155, 310), (292, 386), (420, 294), (512, 360), (512, 512), (0, 512)], (74, 128, 101))
    for x, y in ((110, 142), (138, 132), (164, 143)):
        canvas.ellipse(x, y, 22, 14, (255, 255, 255))


def main():
    if len(sys.argv) != 3:
        raise SystemExit("Usage: draw-image.py PROMPT_FILE OUTPUT_PNG")
    with open(sys.argv[1], "r", encoding="utf-8") as prompt_file:
        prompt = prompt_file.read().strip().lower()
    if not prompt:
        raise SystemExit("The image prompt is empty.")
    canvas = Canvas((250, 248, 242))
    if "banana" in prompt:
        draw_banana(canvas)
    elif "monkey" in prompt:
        draw_monkey(canvas)
    elif "cow" in prompt:
        draw_cow(canvas)
    else:
        draw_abstract(canvas)
    canvas.save(sys.argv[2])


if __name__ == "__main__":
    main()
