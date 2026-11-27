# Split the cocoa sheets (after key.py / softkey.py):
#   u70 the coach's inside: cut/coach_wall (the far wall: windows, lamps), coach_seats_a / _b (the bench
#     rows), coach_rack_0 / _1, coach_carpet, coach_flap (the side wall that folds down)
#   u71 the cocoa things: cut/cocoa_pot, cocoa_tray, cocoa_cookies, cocoa_napkin, cocoa_mug_0..7 (full),
#     cocoa_cup_0..7 (empty), cocoa_marsh_0..5 (marshmallows), cocoa_steam_0..5 (soft-keyed wisps)
#   u72 the passengers sitting down: parts/cocoa_<who>_body / _mug / _rest (each body was joined to its
#     mug arm by the mug's steam touching the body's straight bottom edge: cut apart along that edge,
#     the steam's cut top feathered), the conductor's arm with the pot, the two children's mug arms;
#     parts/cocoa.json: the bodies' shoulder studs and each arm's pin.
import json
import numpy as np
from PIL import Image
from comps import split
from puppetlib import eyelets, brass, centroid_near

save = lambda img, n: img.save('cut/%s.png' % n)
near = lambda pieces, at: min(pieces, key=lambda t: abs(t[1][0] - at[0]) + abs(t[1][1] - at[1]))

# ---- the coach's inside ----
P = split(Image.open('cut/u70_coach_interior.png'))
for n, at in (('coach_wall', (80, 5)), ('coach_seats_a', (36, 204)), ('coach_seats_b', (36, 368)), ('coach_rack_0', (1068, 212)),
              ('coach_rack_1', (1072, 388)), ('coach_carpet', (5, 545)), ('coach_flap', (53, 646))):
    save(near(P, at)[0], n)

# ---- the cocoa things ----
P = split(Image.open('cut/u71_cocoa_props.png'), min_cells=30)
for n, at in (('cocoa_pot', (8, 5)), ('cocoa_tray', (17, 452)), ('cocoa_cookies', (720, 496)), ('cocoa_napkin', (1386, 489))):
    save(near(P, at)[0], n)
mugs = sorted([t for t in P if 140 < t[0].height < 175 and t[0].width > 110 and t[1][1] < 120], key=lambda t: t[1][0])
cups = sorted([t for t in P if 140 < t[0].height < 175 and t[0].width > 110 and 200 < t[1][1] < 320], key=lambda t: t[1][0])
marsh = sorted([t for t in P if 40 < t[0].width < 80 and 40 < t[0].height < 80], key=lambda t: (t[1][1] // 40, t[1][0]))
for i, (p, o) in enumerate(mugs): save(p, 'cocoa_mug_%d' % i)
for i, (p, o) in enumerate(cups): save(p, 'cocoa_cup_%d' % i)
for i, (p, o) in enumerate(marsh): save(p, 'cocoa_marsh_%d' % i)
# the steam wisps: soft-keyed (thin cotton); one per run of columns with cotton in them
soft = Image.open('cut/u71_cocoa_soft.png').crop((1010, 550, 1400, 820))
sa = np.asarray(soft.getchannel('A')) > 40
cols = sa.any(0)
runs, x = [], 0
while x < len(cols):
    if cols[x]:
        x0 = x
        while x < len(cols) and cols[x]: x += 1
        if x - x0 > 12: runs.append((x0, x))
    x += 1
for i, (x0, x1) in enumerate(runs[:6]):
    w = soft.crop((max(0, x0 - 4), 0, min(soft.width, x1 + 4), soft.height))
    save(w.crop(w.getchannel('A').point(lambda v: 255 if v > 12 else 0).getbbox()), 'cocoa_steam_%d' % i)

# ---- the passengers, sitting ----
P = split(Image.open('cut/u72_cocoa_folk.png'))
rig = {}


def pin_at(img, end):
    """The brass pin at one end of an arm (end: 'left' or 'right')."""
    b = brass(img)
    ys, xs = np.where(b)
    i = np.argmin(xs) if end == 'left' else np.argmax(xs)
    return centroid_near(ys, xs, ys[i], xs[i] + (10 if end == 'left' else -10), 0.08 * img.width)


def feather_top(img, rows):
    a = np.asarray(img.getchannel('A')).astype(np.float32)
    ys = np.where(a.max(1) > 0)[0]
    top = ys[0]
    ramp = np.clip((np.arange(img.height) - top) / rows, 0, 1)[:, None]
    img = img.copy(); img.putalpha(Image.fromarray((a * ramp).astype(np.uint8)))
    return img


def trim_wisps(img, k=13):
    """Drop thin bits joined on by a hair (the steam left touching a body's edge): open the alpha,
    keep its biggest piece, grow that back and keep only the picture there."""
    from PIL import ImageFilter
    a = img.getchannel('A').point(lambda v: 255 if v > 100 else 0)
    core = a.filter(ImageFilter.MinFilter(k))
    big = max(split(Image.merge('RGBA', (core, core, core, core)), q=2, min_cells=50), key=lambda t: t[0].width * t[0].height)
    keep = Image.new('L', img.size, 0)
    keep.paste(big[0].getchannel('A'), big[1])
    keep = keep.filter(ImageFilter.MaxFilter(k + 4))
    out = img.copy()
    out.putalpha(Image.fromarray(np.minimum(np.asarray(img.getchannel('A')), np.asarray(keep))))
    return out


GUESS = {'grandma': [(92, 248), (262, 243)]}   # her shawl is mustard yarn: it passes for brass, so look where the studs are


def studs(body, who):
    if who in GUESS:
        b = brass(body) & (np.asarray(body.convert('L')) > 120)
        ys, xs = np.where(b)
        return [centroid_near(ys, xs, gy, gx, 10) for gx, gy in GUESS[who]]
    return studs_found(body)


def studs_found(body):
    """The two brass shoulder studs: round brass blobs of a stud's size, one in each outer third, at
    shoulder height (the felt hair and hat can pass a brass colour test; they are not round blobs)."""
    from puppetlib import blobs
    b = brass(body)
    H, W = b.shape
    out = []
    for side in ('L', 'R'):
        c = [(cx, cy, n) for cx, cy, n in blobs(b, 30) if (cx < 0.42 * W if side == 'L' else cx > 0.58 * W) and 0.3 * H < cy < 0.75 * H and n < 2500]
        cx, cy, n = max(c, key=lambda t: t[2])
        ys, xs = np.where(b)
        out.append(centroid_near(ys, xs, cy, cx, 18))    # (a stud's highlight can split its brass in two)
    return out


for who, at, rest_at in (('lady', (5, 5), (244, 544)), ('gentleman', (524, 5), (766, 542)), ('grandma', (1026, 8), (1288, 540))):
    both, o = near(P, at)
    a = np.asarray(both.getchannel('A')) > 128
    H, W = a.shape
    # the body's straight bottom edge: going down from its middle, the first row much narrower than the
    # body (below it only the mug's steam joins the two)
    width = a.sum(1)
    full = np.median(width[int(H * 0.45):int(H * 0.6)])
    cut = next(y for y in range(int(H * 0.5), H) if width[y] < 0.3 * full) + 1
    body = both.crop((0, 0, W, cut))
    body = trim_wisps(body.crop(body.getchannel('A').getbbox()))
    body = body.crop(body.getchannel('A').getbbox())
    arm = both.crop((0, cut, W, H))
    bb = arm.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox()
    arm = feather_top(arm.crop(bb), 26)
    rest = near(P, rest_at)[0]
    body.save('parts/cocoa_%s_body.png' % who); arm.save('parts/cocoa_%s_mug.png' % who); rest.save('parts/cocoa_%s_rest.png' % who)
    eL, eR = studs(body, who)
    rig[who] = {'eyelets': {'L': eL, 'R': eR}, 'mug_pin': pin_at(arm, 'left'), 'rest_pin': pin_at(rest, 'right'),
                'mug_cup': None, 'size': body.size}
    # where the mug's cocoa is (for the marshmallows): the top of the mug, right of the hand
    ma = np.asarray(arm.convert('RGB')).astype(np.float32)
    rig[who]['arm_size'] = arm.size
    print(who, 'body', body.size, 'studs', [tuple(round(v) for v in e) for e in (eL, eR)], 'mug arm', arm.size, 'pin', [round(v) for v in rig[who]['mug_pin']],
          'rest', rest.size, 'pin', [round(v) for v in rig[who]['rest_pin']])
for who, at in (('pot', (66, 697)), ('kid_red', (604, 704)), ('kid_green', (986, 700))):
    img = near(P, at)[0]
    img.save('parts/cocoa_%s_arm.png' % who)
    rig[who] = {'pin': pin_at(img, 'left'), 'size': img.size}
    print(who, img.size, 'pin', [round(v) for v in rig[who]['pin']])
json.dump(rig, open('parts/cocoa.json', 'w'), indent=1)
print('mugs', len(mugs), 'cups', len(cups), 'marshmallows', len(marsh), 'steam', len(runs))
