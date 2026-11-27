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
KID_H = 300                            # a seated child's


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
    # (only children ride: the four of them on the bench, kids_cut.py)
    for i, (who, u) in enumerate((('sit_red', 0.14), ('sit_green', 0.38), ('sit_mustard', 0.62), ('sit_blue', 0.86))):
        body = Image.open('parts/cocoa_%s_body.png' % who).convert('RGBA')
        k = KID_H / body.height                             # coach px per sheet px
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
        cup = Image.open('parts/cocoa_%s_cup.png' % who).convert('RGBA')     # (the same mug, empty: cupcut.py)
        rest = Image.open('parts/cocoa_%s_rest.png' % who).convert('RGBA')
        rp = rig[who]['rest_pin']
        arm('c_%s_rest' % who, rest, rp, sR, z + 0.02, 'rest')
        arm('c_%s_cup' % who, cup, rig[who]['mug_pin'], sL, z + 0.03, 'cup')               # holding out an empty cup
        arm('c_%s_mug' % who, mug, rig[who]['mug_pin'], sL, z + 0.04, 'mug', hidden=True)  # ... filled
        cm = rig[who]['cup_mouth']
        cup_mouth = F(sL[0] + (cm[0] - rig[who]['mug_pin'][0]) * k, sL[1] + (cm[1] - rig[who]['mug_pin'][1]) * k)
        # the mug's cocoa, for the marshmallows: the mug is the right part of the arm picture, its top
        # a little below the steam's feathered top
        mx, my = cup_mouth
        meta['folk'].append({'who': who, 'mug': F(mx, my), 'mouth': cup_mouth, 'shoulder': F(*sL), 'x': F(x0 + (x1 - x0) * u, 0)[0]})
    # the conductor: walking the aisle in front of the bench with the cocoa pot (his own puppet from the
    # station, the pot arm pinned at his shoulder stud), his head under the roof, his feet below the floor
    # line. He's laid out where he pours for the first of them; the ride walks him in, along and out.
    # (the cocoa crew: a penguin waiter with the pot does the pouring, kids_cut.py)
    PJ = {'eyelets': rig['peng']['eyelets'], 'arms': {'L': {'pin': rig['peng']['flip_pin']}}}
    cb = Image.open('parts/peng_pot_body.png').convert('RGBA')
    kc = 330 / cb.height                                         # coach px per penguin-sheet px
    pot = Image.open('parts/peng_pot_arm.png').convert('RGBA')
    pp, kp = rig['peng']['pot_pin'], kc
    spout = ((rig['peng']['spout'][0] - pp[0]) * kp, (rig['peng']['spout'][1] - pp[1]) * kp)   # the spout, from the pin
    ey = PJ['eyelets']['R']
    first = meta['folk'][0]['mouth']
    mx0 = (first[0] - cx0) / cs                                  # the first cup's mouth, coach px
    bx = mx0 - spout[0] - ey[0] * kc - 14                        # body's left edge: the spout just short of the cup
    by1 = y1 + 40
    bwid, bhgt = cb.width * kc, cb.height * kc
    BR = R(bx, by1 - bhgt, bx + bwid, by1)
    piece('c_conductor', cb, BR, Z - 2.6, thick=1, relief=0.5, pivot=F(bx + bwid / 2, by1), cocoa={'role': 'conductor'})
    sx, sy = bx + ey[0] * kc, by1 - bhgt + ey[1] * kc
    piece('c_pot', pot, R(sx - pp[0] * kp, sy - pp[1] * kp, sx - pp[0] * kp + pot.width * kp, sy - pp[1] * kp + pot.height * kp), Z - 2.5, thick=1,
          relief=0.5, pivot=F(sx, sy), parent='c_conductor', cocoa={'role': 'pot'})
    al = Image.open('parts/peng_pot_flip.png').convert('RGBA')
    lp, le = PJ['arms']['L']['pin'], PJ['eyelets']['L']
    lx, ly = bx + le[0] * kc, by1 - bhgt + le[1] * kc
    piece('c_conductor_arm', al, R(lx - lp[0] * kc, ly - lp[1] * kc, lx - lp[0] * kc + al.width * kc, ly - lp[1] * kc + al.height * kc), Z - 2.55,
          thick=1, relief=0.5, pivot=F(lx, ly), parent='c_conductor', cocoa={'role': 'conductor_arm'})
    meta['pot'] = {'pin': F(sx, sy), 'spout': F(sx + spout[0], sy + spout[1])}
    # the rest of the crew (kids_cut.py): the tray, jar and towel penguins, laid out where the pot penguin
    # is (the ride walks them along the aisle with him), and the belly-slider on the floor
    ccx = bx + bwid / 2
    for j, who in enumerate(('tray', 'jar', 'towel')):
        im = Image.open('cut/peng_%s.png' % who).convert('RGBA')
        kk = 285 / Image.open('parts/peng_%s_body.png' % who).height   # (a bit smaller than the pot penguin: the children stay in sight)
        w_, h_ = im.width * kk, im.height * kk
        piece('c_crew_' + who, im, R(ccx - w_ / 2, by1 - h_, ccx + w_ / 2, by1), Z - 2.7 - j * 0.03, thick=1, relief=0.5, pivot=F(ccx, by1),
              cocoa={'role': 'crew', 'who': who})
    sl = Image.open('cut/peng_slide.png').convert('RGBA')
    sw_ = 300; sh_ = sw_ * sl.height / sl.width
    piece('c_crew_slide', sl, R(ccx - sw_ / 2, by1 - sh_, ccx + sw_ / 2, by1), Z - 2.45, thick=1, relief=0.5, pivot=F(ccx, by1 - sh_ / 2),
          cocoa={'role': 'slide'})
    # where he stands to pour for each of them (frame px along from where he's laid out), and in and out
    meta['walk'] = {'pour': [(f['mouth'][0] - first[0]) for f in meta['folk']],
                    'in': ((x0 - 30) - (bx + bwid)) * cs, 'out': ((x1 + 30) - bx) * cs}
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
