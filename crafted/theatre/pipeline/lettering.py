# Cut-paper lettering for the North Pole town's blank boards: letters cut from the workshop's own red
# corrugated walls (strips of it, turned and flipped so no repeat lines up), set a little crooked,
# with a darker cut edge and a small cast shadow on the board (as letter_sign.py does for the town
# station in its cream felt). Writes work/u61_workshop_signed.png and work/u63_np_props_signed.png.
#   python3 lettering.py
import os, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'
os.makedirs('work', exist_ok=True)
wall = np.asarray(Image.open('raw/u61_workshop.png').convert('RGB')).astype(np.float32)
PATCHES = [wall[640:760, x0:x0 + 46] for x0 in (257, 532, 1097, 1372)]     # pure red wall between the timbers


def letter_board(src, out, lines, seed):
    """lines: [(text, cx, cy, cap)] in the source picture's pixels."""
    rnd = random.Random(seed)
    A = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)

    def material(w, h):
        o = np.zeros((h, w, 3), np.float32)
        x = 0
        while x < w:
            p = PATCHES[rnd.randrange(len(PATCHES))]
            if rnd.random() < 0.5:
                p = p[:, ::-1]
            y0 = rnd.randrange(0, max(1, p.shape[0] - h))
            s = p[y0:y0 + h, :min(p.shape[1], w - x)]
            o[:s.shape[0], x:x + s.shape[1]] = s
            x += s.shape[1]
        return o

    def glyph(ch, cap):
        f = ImageFont.truetype(FONT, int(cap * 1.38))
        bb = f.getbbox(ch)
        m = Image.new('L', (bb[2] - bb[0] + 16, bb[3] - bb[1] + 16), 0)
        ImageDraw.Draw(m).text((8 - bb[0], 8 - bb[1]), ch, font=f, fill=255)
        m = m.rotate(rnd.uniform(-5, 5), resample=Image.BICUBIC, expand=True)
        m = m.filter(ImageFilter.GaussianBlur(1.1)).point(lambda v: 255 if v > 120 else 0).filter(ImageFilter.GaussianBlur(0.6))
        return m, bb[2] - bb[0]

    img = Image.fromarray(A.astype(np.uint8)).convert('RGBA')
    for text, cx, cy, cap in lines:
        gl = [(ch, *glyph(ch, cap)) if ch != ' ' else (ch, None, cap * 0.45) for ch in text]
        gap = cap * 0.1
        x = cx - (sum(a for _, _, a in gl) + gap * (len(gl) - 1)) / 2
        for ch, m, adv in gl:
            if m is None:
                x += adv + gap
                continue
            ox, oy = int(x + adv / 2 - m.width / 2), int(cy - m.height / 2 + rnd.uniform(-2.2, 2.2))
            a = np.asarray(m).astype(np.float32) / 255.0
            sh = Image.fromarray((a * 255 * 0.5).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.2))
            dark = Image.new('RGBA', m.size, (40, 20, 10, 255)); dark.putalpha(sh)
            img.alpha_composite(dark, (ox + 3, oy + 4))
            rim = np.clip(a - np.asarray(m.filter(ImageFilter.MinFilter(3))).astype(np.float32) / 255.0, 0, 1)
            tex = material(m.width, m.height) * (1.0 - 0.3 * rim)[..., None]
            L = Image.fromarray(np.clip(tex, 0, 255).astype(np.uint8)).convert('RGBA'); L.putalpha(m)
            img.alpha_composite(L, (ox, oy))
            x += adv + gap
    img.convert('RGB').save(out)
    print('signed:', out)


letter_board('raw/u61_workshop.png', 'work/u61_workshop_signed.png', [("SANTA'S", 836, 414, 36), ('WORKSHOP', 836, 468, 36)], 61)
letter_board('raw/u63_np_props.png', 'work/u63_np_props_signed.png',
             [('NORTH POLE', 628, 214, 31), ('TOWN', 652, 398, 44), ('WORKSHOP', 630, 590, 33)], 63)
