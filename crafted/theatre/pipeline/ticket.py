# The ticket the show starts with (the conductor punches the child's name into it, a tap a letter): made from the stage's own
# photographed materials, so it sits with the rest of the craft:
#   the card: the cream cardstock of the North Pole signpost's arrows (raw/u63), tiled, with the
#     notched corners of a ticket and a torn deckle edge showing the white core, like the arrows';
#   the stub: red felt from the town's postbox (raw/u13), behind a row of punched perforations;
#   a glitter star sticker on the stub (the hanging star's), a stitched border, and the lettering cut
#   from the workshop's red corrugated card (cardletters.py).
# Writes layers_ui/ticket.png.
import os, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from cardletters import letter

rnd = random.Random(7)
W, H = 1000, 460
STUB = 236                                 # the stub's width (the perforation runs down here)
os.makedirs('layers_ui', exist_ok=True)


def tile(patch, w, h):
    """Fill w x h from a material patch, mirrored at each repeat so no seam shows."""
    p = np.asarray(patch).astype(np.float32)
    ph, pw = p.shape[:2]
    out = np.zeros((h, w, 3), np.float32)
    for j, y in enumerate(range(0, h, ph)):
        for i, x in enumerate(range(0, w, pw)):
            q = p[:, ::-1] if i % 2 else p
            q = q[::-1] if j % 2 else q
            q = q[:min(ph, h - y), :min(pw, w - x)]
            out[y:y + q.shape[0], x:x + q.shape[1]] = q
    return out


cream = tile(Image.open('raw/u63_np_props.png').convert('RGB').crop((500, 350, 790, 450)), W, H)
felt = tile(Image.open('raw/u13_depart_props.webp').convert('RGB').crop((612, 648, 800, 684)), W, H)
cream *= 1.04                               # (it was photographed in the shade of the props)

# the outline: a rectangle with a quarter-circle bitten out of each corner, and a little tear noise
R = 38
m = Image.new('L', (W, H), 0)
d = ImageDraw.Draw(m)
d.rectangle((0, 0, W - 1, H - 1), fill=255)
for cx, cy in ((0, 0), (W, 0), (0, H), (W, H)):
    d.ellipse((cx - R, cy - R, cx + R, cy + R), fill=0)
for x in (STUB,):                           # the perforation's notches top and bottom
    d.ellipse((x - 14, -14, x + 14, 14), fill=0)
    d.ellipse((x - 14, H - 14, x + 14, H + 14), fill=0)
noise = np.asarray(Image.effect_noise((W // 3, H // 3), 60).resize((W, H), Image.BICUBIC)).astype(np.float32)
fine = np.asarray(Image.effect_noise((W, H), 90)).astype(np.float32)
blur = np.asarray(m.filter(ImageFilter.GaussianBlur(3.2))).astype(np.float32)
torn = (blur + (noise - 128) * 0.45 + (fine - 128) * 0.12) > 128   # (only matters near the edge)
inner = np.asarray(Image.fromarray((torn * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(7))).astype(bool)
# the perforation: round holes punched right through
holes = Image.new('L', (W, H), 0)
hd = ImageDraw.Draw(holes)
for y in range(30, H - 24, 22):
    hd.ellipse((STUB - 4.5, y - 4.5, STUB + 4.5, y + 4.5), fill=255)
holes = np.asarray(holes) > 0

rgb = cream.copy()
# the stub: red felt glued on, its edge cut a little uneven, a soft shadow on the card beside it
fm = Image.new('L', (W, H), 0)
ImageDraw.Draw(fm).rounded_rectangle((-20, -20, STUB - 16, H + 20), 6, fill=255)
fmask = np.asarray(fm.filter(ImageFilter.GaussianBlur(1.2))).astype(np.float32) / 255
fsh = np.asarray(fm.filter(ImageFilter.GaussianBlur(5)).transform((W, H), Image.AFFINE, (1, 0, -4, 0, 1, -3))).astype(np.float32) / 255
rgb *= (1 - 0.25 * fsh * (1 - fmask))[..., None]
rgb = rgb * (1 - fmask[..., None]) + felt * fmask[..., None]
# a stitched border round the ticket's face, in the felt's red
st = Image.new('L', (W, H), 0)
sd = ImageDraw.Draw(st)
x0, y0, x1, y1 = STUB + 22, 26, W - 30, H - 26
def dashes(p0, p1):
    L = np.hypot(p1[0] - p0[0], p1[1] - p0[1]); n = int(L // 22)
    for k in range(n):
        a, b = k / n, (k + 0.55) / n
        sd.line((p0[0] + (p1[0] - p0[0]) * a, p0[1] + (p1[1] - p0[1]) * a, p0[0] + (p1[0] - p0[0]) * b, p0[1] + (p1[1] - p0[1]) * b), fill=255, width=4)
for p0, p1 in (((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0))):
    dashes(p0, p1)
sm = np.asarray(st.filter(ImageFilter.GaussianBlur(0.7))).astype(np.float32) / 255
thread = np.array([150, 38, 36], np.float32)
rgb = rgb * (1 - sm[..., None] * 0.9) + thread * sm[..., None] * 0.9
# the torn edge: the paper's white core shows where it tore (the rim between the outline and inside)
rim = torn & ~inner
rgb[rim] = rgb[rim] * 0.25 + np.array([246, 242, 232], np.float32) * 0.75
alpha = (torn & ~holes).astype(np.float32)
# relief: the card's grain, a touch of light from the top left
gr = np.asarray(Image.fromarray(rgb.mean(-1).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1))).astype(np.float32)
rgb *= (0.96 + 0.08 * (np.linspace(1, 0, H)[:, None] * 0.6 + np.linspace(1, 0, W)[None, :] * 0.4))[..., None]
img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).convert('RGBA')
img.putalpha(Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6)))

# the glitter star sticker on the stub, a little crooked, with its shadow
from starcut import whole_star
star = whole_star()                                       # the glitter star, whole, off its thread
star = star.resize((150, int(150 * star.height / star.width)), Image.LANCZOS).rotate(-9, resample=Image.BICUBIC, expand=True)
sh = Image.new('RGBA', star.size, (60, 20, 10, 255)); sh.putalpha(star.getchannel('A').filter(ImageFilter.GaussianBlur(3)).point(lambda v: int(v * 0.45)))
sx, sy = (STUB - 16) // 2 - star.width // 2, H // 2 - star.height // 2
img.alpha_composite(sh, (sx + 4, sy + 5)); img.alpha_composite(star, (sx, sy))

# the lettering: red corrugated card, cut out letter by letter; the strip under EXPRESS is left
# blank for the conductor's punch (the child's name, or the shapes: theatre/ticket.js ROW_Y = 262),
# with a faint pencil line under it and ADMIT ONE below
face = (STUB + W) // 2 + 4
letter(img, 'NORTH POLE', face, 86, 58, 11)
letter(img, 'EXPRESS', face, 164, 72, 12)
letter(img, 'ADMIT ONE', face, 372, 36, 13)
rule = Image.new('RGBA', (W, H), (0, 0, 0, 0))
ImageDraw.Draw(rule).line((face - 230, 320, face + 230, 321), fill=(120, 60, 40, 110), width=2)
img.alpha_composite(rule)
img.save('layers_ui/ticket.png')
print('ticket', img.size)
