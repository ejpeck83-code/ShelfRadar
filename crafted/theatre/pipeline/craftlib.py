# Layout helpers for the ride's sets (depart.py, lake.py): the same rules prep.py used for the
# approved North Pole frame. Pieces are authored on the 1920x1080 hero frame at a depth z; each gets
# its cut edge (a core-coloured rim), its cast shadow (thrown further and softer the further it falls)
# and, for lit vellum windows, an additive glow and halo.
import json, os
import numpy as np
from PIL import Image, ImageFilter, ImageOps

# The two floors every set stands on. These mirror src/theatre/stage.js (GROUND, deckY); change one,
# change both. A piece's bottom is placed at ground(z) + tuck, where tuck is how far the card's own
# bottom edge (its painted shadow, its snow lip) sits below where its feet read: the engine then moves
# it onto the real floor (stage.heights), so tuck only needs to be right to a few px.
GROUND_HORIZON, GROUND_K = 540, 363 * 910     # the snow at rail height: 540 + K / (800 - z)
DECK_Z, DECK_Y = -148, 846                     # the platform's front lip on the hero frame


def ground(z):
    """The snow at rail height on the hero frame at depth z (the track's ground plane)."""
    return GROUND_HORIZON + GROUND_K / (800 - z)


def on_ground(img, cx, z, h, tuck=0):
    """A card h tall, centred on cx, standing on the snow at depth z: its rect on the hero frame."""
    w = h * img.width / img.height
    b = ground(z) + tuck
    return [cx - w / 2, b - h, cx + w / 2, b]


def deck_y(z):
    """Where the platform deck is on the hero frame at depth z (it's a horizontal plane)."""
    return 540 + (DECK_Y - 540) * (800 - DECK_Z) / (800 - z)


def thickness(art, core, px=3, dx=2, dy=3):
    a = art.getchannel('A')
    pad = px + max(dx, dy) + 2
    W, H = art.width + 2 * pad, art.height + 2 * pad
    big = Image.new('L', (W, H), 0); big.paste(a, (pad, pad))
    rim_a = big.filter(ImageFilter.MaxFilter(2 * (px // 2) + 1))
    shifted = Image.new('L', (W, H), 0); shifted.paste(rim_a, (dx, dy))
    core_img = Image.new('RGBA', (W, H), core + (255,)); core_img.putalpha(shifted)
    out = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    out.alpha_composite(core_img)
    out.alpha_composite(art, (pad, pad))
    return out, pad


def shadow(art, blur=9, grow=3):
    a = art.getchannel('A').filter(ImageFilter.MaxFilter(2 * grow + 1))
    pad = blur * 3
    big = Image.new('L', (art.width + 2 * pad, art.height + 2 * pad), 0); big.paste(a, (pad, pad))
    big = big.filter(ImageFilter.GaussianBlur(blur))
    s = Image.new('RGBA', big.size, (8, 10, 24, 255)); s.putalpha(big)
    return s, pad


def glow_mask(img, boxes=None, hue=(32, 70), smin=0.12, vmin=0.78, gmin=0.0):
    a = np.asarray(img.convert('RGBA')).astype(np.float32) / 255.0
    rgb, al = a[..., :3], a[..., 3]
    mx = rgb.max(-1); mn = rgb.min(-1); d = mx - mn + 1e-6
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h = np.where(mx == r, (g - b) / d % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    s = d / (mx + 1e-6)
    m = (h > hue[0]) & (h < hue[1]) & (s > smin) & (mx > vmin) & (g > gmin) & (al > 0.9)   # gmin: lit vellum is a light yellow
    if boxes:
        keep = np.zeros_like(m)
        H, W = m.shape
        for (x0, y0, x1, y1) in boxes:
            keep[int(y0 * H):int(y1 * H), int(x0 * W):int(x1 * W)] = True
        m &= keep
    mi = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
    core = Image.new('RGBA', img.size, (255, 214, 140, 255)); core.putalpha(mi.filter(ImageFilter.GaussianBlur(1)))
    halo = Image.new('RGBA', img.size, (255, 170, 80, 255)); halo.putalpha(mi.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(18)))
    return core, halo


class Layout:
    """One set's pieces: images in <folder>/, entries in <folder>/layout.json (every entry tagged
    with the set's name, or with its own 'row' when it repeats along the line)."""

    def __init__(self, folder, set_name):
        self.dir, self.set, self.L = folder, set_name, []
        self.sets = {}                                 # set name -> where it stands on the line (route)
        os.makedirs(folder, exist_ok=True)

    def save(self, name, img):
        img.save(os.path.join(self.dir, name + '.png'))
        return name + '.png'

    def entry(self, e):
        e.setdefault('dir', self.dir)
        if 'row' not in e:
            e.setdefault('set', self.set)
        self.L.append(e)
        return e

    def piece(self, name, img, rect, z, tint, core=None, shadow_on=True, glow=None, flip=False, blur=0,
              shadow_gap=0.35, shadow_parent=False, **extra):
        if flip:
            img = ImageOps.mirror(img)
        pad = 0
        if core:
            img, pad = thickness(img, core)
        if blur:
            img = img.filter(ImageFilter.GaussianBlur(blur))
        x0, y0, x1, y1 = rect
        sx = (x1 - x0) / (img.width - 2 * pad); sy = (y1 - y0) / (img.height - 2 * pad)
        r = [x0 - pad * sx, y0 - pad * sy, x1 + pad * sx, y1 + pad * sy]
        e = self.entry(dict({'name': name, 'img': self.save(name, img), 'rect': r, 'z': z, 'tint': list(tint)}, **extra))
        if glow:
            e['glow'] = glow
        if shadow_on:
            g = min(shadow_gap, 140)
            blur_f = 4 + g * 0.11
            s, sp = shadow(img, blur=max(2, int(blur_f / max(sx, 1e-3))))
            ox, oy = 5 + g * 0.4, 6 + g * 0.46
            rs = [r[0] - sp * sx + ox, r[1] - sp * sy + oy, r[2] + sp * sx + ox, r[3] + sp * sy + oy]
            se = {'name': name + '_shadow', 'img': self.save(name + '_shadow', s), 'rect': rs, 'z': z - shadow_gap,
                  'tint': [1, 1, 1], 'opacity': 0.62 - g * 0.0018, 'shadow': True}
            for k in ('row', 'parent', 'bend'):
                if k in extra:
                    se[k] = extra[k]
            if shadow_parent:                     # a piece that moves takes its shadow along
                se['parent'] = name
            self.entry(se)
        return e

    def stand(self, name, img, cx, height, z, tint=(0.92, 0.88, 0.92), feet=None, gap=24, flip=False, lift=0, **kw):
        """A piece standing on the platform deck (feet on the deck at its depth), or at feet= on the frame."""
        on_deck = feet is None
        feet = (deck_y(z) if on_deck else feet) - lift
        w = height * img.width / img.height
        e = self.piece(name, img, [cx - w / 2, feet - height, cx + w / 2, feet], z, tint, shadow_gap=gap, flip=flip, **kw)
        if on_deck:
            e['stand'] = True
            if lift:
                e['lift'] = lift
        return e

    def glows(self, boxes, vmin=None, strength=(0.75, 0.55), smin=None, gmin=None):
        """Additive glow + halo pieces for every entry that asked for one (boxes: per glow kind)."""
        for e in list(self.L):
            if 'glow' not in e:
                continue
            art = Image.open(os.path.join(self.dir, e['img']))
            kind = e['glow']
            core, halo = glow_mask(art, boxes.get(kind), vmin=(vmin or {}).get(kind, 0.78), smin=(smin or {}).get(kind, 0.12), gmin=(gmin or {}).get(kind, 0.0))
            for suffix, img, op in (('_glow', core, strength[0]), ('_halo', halo, strength[1])):
                g = {'name': e['name'] + suffix, 'img': self.save(e['name'] + suffix, img), 'rect': e['rect'],
                     'z': e['z'] + (0.5 if suffix == '_glow' else 1.0), 'tint': [1, 1, 1], 'add': True, 'opacity': op, 'parent': e['name']}
                if 'row' in e:
                    g['row'] = e['row']; g.pop('parent')
                elif 'set' in e:
                    g['set'] = e['set']
                self.entry(g)

    def dump(self):
        json.dump({'layers': self.L, 'sets': self.sets}, open(os.path.join(self.dir, 'layout.json'), 'w'), indent=1)
        print(self.dir, len(self.L), 'entries')
