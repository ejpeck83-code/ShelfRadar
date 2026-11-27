# Hot cocoa in the coach (used by export_theatre.py): the coach's painted side is cut out of it as a
# flap hinged along its bottom edge, so it can fold down like a pop-up book; behind it, the coach's
# inside (the far wall with its night windows and lamps, a bench, the three travellers sitting with
# their arms pinned on at the shoulder), the conductor's arm with the cocoa pot, and the cotton steam
# and marshmallows for the mugs. The North Pole children get a mug each too, for the celebration.
#   cocoa_cut.py made the parts; the side panel's rectangle is measured on cut/u03_coach.png.
import json
import numpy as np
from PIL import Image, ImageOps
from puppetlib import shadow

SIDE = (164, 175, 1470, 573)           # the coach's side panel on cut/u03_coach.png (the flap)
BLEED = 16                             # the inside reaches this far under the shell all round
FOLK_H = 345                           # a seated traveller's height, in coach-picture px


def mirror_wood(patch, w, h):
    p = np.asarray(patch.convert('RGB')).astype(np.float32)
    ph, pw = p.shape[:2]
    out = np.zeros((h, w, 3), np.float32)
    for j, y in enumerate(range(0, h, ph)):
        for i, x in enumerate(range(0, w, pw)):
            q = p[:, ::-1] if i % 2 else p
            q = q[::-1] if j % 2 else q
            q = q[:min(ph, h - y), :min(pw, w - x)]
            out[y:y + q.shape[0], x:x + q.shape[1]] = q
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).convert('RGBA')


def build(cimg, co, webp, by):
    """cimg: the coach picture (wheels cut out); co: its layout entry; by: the layout by name.
    Returns (the coach's pieces, the arrival children's mug arms, meta for the ride)."""
    cx0, cy0, cx1, cy1 = co['rect']
    cs = (cx1 - cx0) / cimg.width
    F = lambda x, y: [cx0 + x * cs, cy0 + y * cs]
    R = lambda x0, y0, x1, y1: F(x0, y0) + F(x1, y1)
    Z, T = co['z'], co['tint']
    rig = json.load(open('parts/cocoa.json'))
    out = []
    # (zoom: the camera comes in close on the coach for the cocoa, so its art is kept at full size: the
    #  exporter's shrink would ring at the cut edges, and close up a ring reads as a second outline)
    piece = lambda name, img, rect, z, **kw: out.append(dict(name=name, img=webp(img, name), rect=rect, z=z, tint=T, car='coach', zoom=3.4, **kw))

    # the shell (the coach with a hole where its side was) and the side itself, hinged at the bottom
    a = np.asarray(cimg.getchannel('A')).copy()
    x0, y0, x1, y1 = SIDE
    a[y0:y1, x0:x1] = 0
    shell = cimg.copy(); shell.putalpha(Image.fromarray(a))
    side = cimg.crop(SIDE)
    hinge = F((x0 + x1) / 2, y1)
    piece('coach_body', shell, co['rect'], Z, thick=7, relief=0.5)
    piece('coach_side', side, R(*SIDE), Z + 0.03, thick=4, relief=0.5, pivot=hinge, cocoa={'role': 'side'})
    back = Image.open('cut/coach_flap.png').convert('RGBA').resize(side.size, Image.LANCZOS)
    piece('coach_side_back', back, R(*SIDE), Z + 0.02, thick=0, relief=0.5, parent='coach_side', cocoa={'role': 'back'})

    # the far wall: the window strip along the top, planks below, a little darker toward the floor
    W, H = x1 - x0 + 2 * BLEED, y1 - y0 + 2 * BLEED
    strip = Image.open('cut/coach_wall.png').convert('RGBA')
    strip = strip.resize((W, round(strip.height * W / strip.width)), Image.LANCZOS)
    plank = strip.crop((8, round(strip.height * 0.12), round(strip.width * 0.035), round(strip.height * 0.88)))
    wall = mirror_wood(plank, W, H)
    wall.alpha_composite(strip, (0, BLEED - 4))
    g = np.asarray(wall).astype(np.float32)
    shade = 1 - 0.35 * np.clip((np.arange(H) - strip.height) / (H - strip.height), 0, 1)[:, None]
    g[..., :3] *= shade[..., None]
    wall = Image.fromarray(g.astype(np.uint8))
    wall.putalpha(255)
    piece('coach_inside', wall, R(x0 - BLEED, y0 - BLEED, x1 + BLEED, y1 + BLEED), Z - 14, thick=0, relief=0.35, cocoa={'role': 'inside'})
    # its lamps (the lit bulbs) for their glow
    rgb = np.asarray(strip.convert('RGB')).astype(np.float32) / 255
    bright = (rgb.min(-1) > 0.82) & (np.asarray(strip.getchannel('A')) > 200)
    from puppetlib import blobs
    lamps = [F(x0 - BLEED + bx, y0 - 4 + by_) for bx, by_, n in blobs(bright, 40)]
    # the bench, its seat backs just under the windows, its foot hidden by the coach's floor
    seats = Image.open('cut/coach_seats_a.png').convert('RGBA')
    sw = x1 - x0 + 2 * BLEED - 20
    sh_ = round(seats.height * sw / seats.width)
    sy1 = y1 + 18
    piece('coach_seats', seats, R(x0 - BLEED + 10, sy1 - sh_, x0 - BLEED + 10 + sw, sy1), Z - 9, thick=1.5, relief=0.5, cocoa={'role': 'seats'})

    # the travellers, sitting on the bench: knees just under the coach's floor line (hidden by it)
    meta = {'lamps': lamps, 'folk': [], 'side': R(*SIDE), 'hinge': hinge}
    k = None
    for i, (who, u) in enumerate((('lady', 0.2), ('gentleman', 0.5), ('grandma', 0.8))):
        body = Image.open('parts/cocoa_%s_body.png' % who).convert('RGBA')
        k = FOLK_H / body.height                            # coach px per sheet px
        bw, bh = body.width * k, body.height * k
        bx = x0 + (x1 - x0) * u - bw / 2
        by1 = y1 + 22
        z = Z - 6 + i * 0.05
        rect = R(bx, by1 - bh, bx + bw, by1)
        name = 'c_%s_body' % who
        piece(name, body, rect, z, thick=1.2, relief=0.5, pivot=F(bx + bw / 2, by1), cocoa={'role': 'body', 'who': who})
        s, (dx, dy) = shadow(body, (6, 8), 6, 0.5)
        piece(name + '_shadow', s, R(bx + dx * k * 1.6, by1 - bh + dy * k * 1.6, bx + bw + dx * k * 1.6, by1 + dy * k * 1.6), Z - 8.5 + i * 0.05,
              thick=0, shadow=True, parent=name)
        st = rig[who]['eyelets']
        sL = (bx + st['L'][0] * k, by1 - bh + st['L'][1] * k)
        sR = (bx + st['R'][0] * k, by1 - bh + st['R'][1] * k)

        def arm(n, img, pin, at, zz, role, hidden=False):
            w, h = img.width * k, img.height * k
            ax, ay = at[0] - pin[0] * k, at[1] - pin[1] * k
            piece(n, img, R(ax, ay, ax + w, ay + h), zz, thick=1, relief=0.5, pivot=F(*at), parent=name, cocoa={'role': role, 'who': who, 'hidden': hidden})
        mug = Image.open('parts/cocoa_%s_mug.png' % who).convert('RGBA')
        rest = Image.open('parts/cocoa_%s_rest.png' % who).convert('RGBA')
        restL = ImageOps.mirror(rest)
        rp = rig[who]['rest_pin']
        arm('c_%s_rest' % who, rest, rp, sR, z + 0.02, 'rest')
        arm('c_%s_restL' % who, restL, (rest.width - rp[0], rp[1]), sL, z + 0.03, 'restL')
        arm('c_%s_mug' % who, mug, rig[who]['mug_pin'], sL, z + 0.04, 'mug', hidden=True)
        # the mug's cocoa, for the marshmallows: the mug is the right part of the arm picture, its top
        # a little below the steam's feathered top
        mx = sL[0] + (mug.width * 0.78 - rig[who]['mug_pin'][0]) * k
        my = sL[1] + (mug.height * 0.42 - rig[who]['mug_pin'][1]) * k
        meta['folk'].append({'who': who, 'mug': F(mx, my), 'shoulder': F(*sL), 'x': F(x0 + (x1 - x0) * u, 0)[0]})
    # the conductor's arm with the pot: it reaches in along the bench at mug height (the ride moves it)
    pot = Image.open('parts/cocoa_pot_arm.png').convert('RGBA')
    pp = rig['pot']['pin']
    py = meta['folk'][0]['shoulder'][1] - 30
    at = (x0 - 40, (py - cy0) / cs)
    pw, ph = pot.width * k, pot.height * k
    piece('c_pot', pot, R(at[0] - pp[0] * k, at[1] - pp[1] * k, at[0] - pp[0] * k + pw, at[1] - pp[1] * k + ph), Z - 4, thick=1, relief=0.5,
          pivot=F(*at), cocoa={'role': 'pot'})
    meta['pot'] = {'pin': F(*at), 'spout': F(at[0] + (pot.width - 12 - pp[0]) * k, at[1] + (70 - pp[1]) * k)}
    meta['k_frame'] = k * cs                                  # frame px per sheet px

    # the North Pole children: a mug each, for the celebration (pinned where their right arm is)
    kids = []
    for kid, part in (('child_red', 'kid_red'), ('child_green', 'kid_green')):
        arm_r = by['p_%s_arm_R' % kid]
        img = Image.open('parts/cocoa_%s_arm.png' % part).convert('RGBA')
        pin = rig[part]['pin']
        aw = arm_r['rect'][2] - arm_r['rect'][0]
        s = aw / (img.width * 0.62)                          # its sleeve and hand as long as the arm it stands in for
        px, py_ = arm_r['pivot']
        x = px - pin[0] * s; y = py_ - pin[1] * s
        kids.append(dict(name='p_%s_mug' % kid, img=webp(img, 'p_%s_mug' % kid), rect=[x, y, x + img.width * s, y + img.height * s], z=arm_r['z'] + 0.005,
                         tint=arm_r.get('tint', [1, 1, 1]), set=arm_r.get('set', 'arrive'), parent='p_%s_body' % kid, pivot=[px, py_],
                         thick=2, relief=0.5, cocoa={'role': 'kidmug', 'who': kid}))
    return out, kids, meta
