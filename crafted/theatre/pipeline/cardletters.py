# Cut-card lettering for blank signboards: each letter cut from the red corrugated card of the North
# Pole workshop's walls, set a little crooked, with a darker cut edge and a small shadow.
import random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

wall = np.asarray(Image.open('raw/u61_workshop.png').convert('RGB')).astype(np.float32)
patch = wall[640:760, 257:303]


def letter(sign, text, cx, cy, size, seed):
    rnd = random.Random(seed)
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf', size)
    adv = lambda c: font.getbbox(c)[2] - font.getbbox(c)[0] + 3
    x = int(cx - (sum(adv(c) for c in text if c != ' ') + 11 * text.count(' ')) / 2)
    for ch in text:
        if ch == ' ':
            x += 11
            continue
        bb = font.getbbox(ch)
        m = Image.new('L', (bb[2] - bb[0] + 12, bb[3] - bb[1] + 12), 0)
        ImageDraw.Draw(m).text((6 - bb[0], 6 - bb[1]), ch, font=font, fill=255)
        m = m.rotate(rnd.uniform(-5, 5), resample=Image.BICUBIC, expand=True).filter(ImageFilter.GaussianBlur(0.9)).point(lambda v: 255 if v > 120 else 0)
        a = np.asarray(m).astype(np.float32) / 255
        tex = np.zeros((m.height, m.width, 3), np.float32)
        for tx in range(0, m.width, patch.shape[1]):
            s_ = patch[:m.height, :min(patch.shape[1], m.width - tx)]
            tex[:s_.shape[0], tx:tx + s_.shape[1]] = s_
        rim = np.clip(a - np.asarray(m.filter(ImageFilter.MinFilter(3))).astype(np.float32) / 255, 0, 1)
        tex *= (1 - 0.3 * rim)[..., None]
        y = int(cy - m.height / 2 + rnd.uniform(-1.5, 1.5))
        sh = Image.new('RGBA', m.size, (40, 20, 10, 255)); sh.putalpha(Image.fromarray((a * 120).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6)))
        sign.alpha_composite(sh, (x + 2, y + 3))
        L = Image.fromarray(np.clip(tex, 0, 255).astype(np.uint8)).convert('RGBA'); L.putalpha(m)
        sign.alpha_composite(L, (x, y))
        x += adv(ch)
    return sign


