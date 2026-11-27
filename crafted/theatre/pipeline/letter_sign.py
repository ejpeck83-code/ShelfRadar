# Letter the departure station's blank felt board: each letter is cut from the station's own cream
# felt (patches of its pillars), set a little crooked like hand-cut letters, with a cut edge and a
# small cast shadow on the board. Writes work/u10_depart_station_signed.png (then key.py cuts it).
#   python3 letter_sign.py
import os
import random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'
LINES = [('NORTH POLE', 468, 31), ('EXPRESS', 516, 35)]     # text, centre y, cap height (raw pixels)
CX = 836                                                    # the board's centre in the raw picture
rnd = random.Random(12)
os.makedirs('work', exist_ok=True)
src = Image.open('raw/u10_depart_station.webp').convert('RGB')
A = np.asarray(src).astype(np.float32)

# the felt: strips of the cream pillars, tiled with flips so no repeat lines up
patches = [A[640:790, 142:174], A[640:790, 584:616], A[640:790, 1054:1086], A[640:790, 1499:1531]]


def felt(w, h):
    out = np.zeros((h, w, 3), np.float32)
    x = 0
    while x < w:
        p = patches[rnd.randrange(len(patches))]
        if rnd.random() < 0.5:
            p = p[::-1]
        if rnd.random() < 0.5:
            p = p[:, ::-1]
        y0 = rnd.randrange(0, p.shape[0] - h) if p.shape[0] > h else 0
        strip = p[y0:y0 + h, :min(p.shape[1], w - x)]
        out[:strip.shape[0], x:x + strip.shape[1]] = strip
        x += strip.shape[1]
    return out


def letter(ch, cap):
    f = ImageFont.truetype(FONT, int(cap * 1.38))
    bb = f.getbbox(ch)
    w, h = bb[2] - bb[0] + 16, bb[3] - bb[1] + 16
    m = Image.new('L', (w, h), 0)
    ImageDraw.Draw(m).text((8 - bb[0], 8 - bb[1]), ch, font=f, fill=255)
    m = m.rotate(rnd.uniform(-5, 5), resample=Image.BICUBIC, expand=True)
    # scissors: soften the font's crisp corners, then cut again
    m = m.filter(ImageFilter.GaussianBlur(1.1)).point(lambda v: 255 if v > 120 else 0).filter(ImageFilter.GaussianBlur(0.6))
    return m, bb[2] - bb[0]


out = Image.fromarray(A.astype(np.uint8)).convert('RGBA')
for text, cy, cap in LINES:
    glyphs = [(ch, *letter(ch, cap)) if ch != ' ' else (ch, None, cap * 0.45) for ch in text]
    gap = cap * 0.1
    total = sum(adv for _, _, adv in glyphs) + gap * (len(glyphs) - 1)
    x = CX - total / 2
    for ch, m, adv in glyphs:
        if m is None:
            x += adv + gap
            continue
        ox = int(x + adv / 2 - m.width / 2)
        oy = int(cy - m.height / 2 + rnd.uniform(-2.2, 2.2))
        a = np.asarray(m).astype(np.float32) / 255.0
        # the shadow on the board (light from the upper left)
        sh = Image.fromarray((a * 255 * 0.55).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.2))
        dark = Image.new('RGBA', m.size, (30, 16, 8, 255)); dark.putalpha(sh)
        out.alpha_composite(dark, (ox + 3, oy + 4))
        # the cut edge: a darker rim just inside the letter
        inner = np.asarray(m.filter(ImageFilter.MinFilter(3))).astype(np.float32) / 255.0
        rim = np.clip(a - inner, 0, 1)
        tex = felt(m.width, m.height)
        tex *= (1.0 - 0.28 * rim)[..., None]
        L = Image.fromarray(np.clip(tex, 0, 255).astype(np.uint8)).convert('RGBA')
        L.putalpha(m)
        out.alpha_composite(L, (ox, oy))
        x += adv + gap
out.convert('RGB').save('work/u10_depart_station_signed.png')
print('signed: work/u10_depart_station_signed.png')
