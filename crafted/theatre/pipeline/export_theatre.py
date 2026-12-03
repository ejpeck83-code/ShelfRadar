# Export the approved art-direction frame as a live scene for the game (crafted/theatre/):
#   art/*.webp   every piece (cut artwork, shadows, glows, loco parts, puppet parts, cotton puffs)
#   scene.json   the pieces with their authored frame rects and depths (as layers/layout.json), plus
#                what moves: 'move' (rides with the train), 'pivot' (turns about a frame point),
#                'spin' (a wheel), 'crank' (rod and pins follow the crank), 'arm' / 'body' (puppets),
#                'star' (sways on its thread), 'flicker' (lamps), 'parent' (hangs off another piece)
#   The ride (v2): every piece is either in a 'set' (a scene at one point of the line: 'arrive' at the
#   North Pole, 'depart' at the town), in a 'car' of the train ('loco', 'coach'), or in a 'row' that
#   repeats along the line (ground, track, drifts, far snow, trees; the mountains scroll slowly; the sky
#   and stars hang from the theatre's fly and stay put).
# Run after prep.py (layers/), depart.py (layers_depart/), assemble.py (parts/ loco), puppets.py and
# travellers.py (parts/ puppets).
import hashlib, json, math, os, shutil
import numpy as np
from PIL import Image, ImageFilter

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')      # crafted/theatre
ART = OUT + '/art'
shutil.rmtree(ART, ignore_errors=True)
os.makedirs(ART, exist_ok=True)
layout = json.load(open('layers/layout.json'))['layers']
by = {l['name']: l for l in layout}
rig = json.load(open('parts/loco_rig.json'))
pup = json.load(open('parts/puppets.json'))
written = {}


CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work', 'webp_cache')
os.makedirs(CACHE, exist_ok=True)


def webp(img, name, q=90):
    """Save once as art/<name>.webp; returns the file name. (Encoding is slow: an image already
    encoded with the same pixels and quality comes from work/webp_cache.)"""
    if name in written:
        return written[name]
    fn = name + '.webp'
    img = img.convert('RGBA')
    key = hashlib.md5(img.tobytes() + repr((img.size, q)).encode()).hexdigest()
    cached = os.path.join(CACHE, key + '.webp')
    if not os.path.exists(cached):
        img.save(cached + '.tmp', 'WEBP', quality=q, alpha_quality=100, method=6)
        os.replace(cached + '.tmp', cached)
    shutil.copyfile(cached, os.path.join(ART, fn))
    written[name] = fn
    return fn


def art_of(L):
    q = 70 if (L.get('shadow') or L.get('add')) else 90
    return webp(Image.open(os.path.join(L.get('dir', 'layers'), L['img'])), L['img'][:-4], q)


def shadow_img(img, blur):
    a = img.getchannel('A').filter(ImageFilter.MaxFilter(7))
    pad = int(blur * 3)
    big = Image.new('L', (img.width + 2 * pad, img.height + 2 * pad), 0); big.paste(a, (pad, pad))
    big = big.filter(ImageFilter.GaussianBlur(blur))
    s = Image.new('RGBA', big.size, (8, 10, 24, 255)); s.putalpha(big)
    return s, pad


scene = []
skip = set()
FLY = {'ax': 1, 'ay': 1}          # hangs from the theatre's fly: stays in the frame

# ---------- the locomotive, in parts ----------
loco = by['L09_loco']
lx0, ly0, lx1, ly1 = loco['rect']
ls = (lx1 - lx0) / rig['size'][0]
F = lambda x, y: [lx0 + x * ls, ly0 + y * ls]                       # assembled px -> frame px
TINT = loco['tint']
LZ = loco['z']


def part(name, file, rect, z, **kw):
    e = {'name': name, 'img': webp(Image.open('parts/' + file), 'loco_' + file[:-4]), 'rect': rect, 'z': z, 'tint': TINT, 'car': 'loco'}
    e.update(kw)
    scene.append(e)


def wheel_rect(c, d, file):
    im = Image.open('parts/' + file)
    w, h = d * ls, d * ls * im.height / im.width
    cx, cy = F(*c)
    return [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], [cx, cy]


r, c = wheel_rect(rig['pilot']['c'], rig['pilot']['d'], rig['pilot']['img'])
part('loco_pilot', rig['pilot']['img'], r, LZ - 0.03, pivot=c, spin={'r': rig['pilot']['d'] * ls / 2}, thick=3, relief=0.5)
b = rig['body']
part('loco_body', b['img'], [*F(*b['xy']), *F(b['xy'][0] + b['wh'][0], b['xy'][1] + b['wh'][1])], LZ, thick=8, relief=0.5)
DR = rig['drivers'][0]['d'] * ls / 2
for i, dv in enumerate(rig['drivers']):
    r, c = wheel_rect(dv['c'], dv['d'], dv['img'])
    part('loco_driver_%d' % i, dv['img'], r, LZ + 0.01, pivot=c, spin={'r': DR}, thick=3, relief=0.5)
r, c = wheel_rect(rig['trailing']['c'], rig['trailing']['d'], rig['trailing']['img'])
part('loco_trailing', rig['trailing']['img'], r, LZ + 0.01, pivot=c, spin={'r': rig['trailing']['d'] * ls / 2}, thick=3, relief=0.5)
crank = [rig['crank'][0] * ls, rig['crank'][1] * ls]
ro = rig['rod']
part('loco_rod', ro['img'], [*F(*ro['xy']), *F(ro['xy'][0] + ro['wh'][0], ro['xy'][1] + ro['wh'][1])], LZ + 0.02,
     crank={'p0': crank, 'r': DR}, thick=1.5, relief=0.4)
pd = rig['pin']['d'] * ls
for i, dv in enumerate(rig['drivers']):
    cx, cy = F(*dv['c'])
    px, py = cx + crank[0], cy + crank[1]
    part('loco_pin_%d' % i, rig['pin']['img'], [px - pd / 2, py - pd / 2, px + pd / 2, py + pd / 2], LZ + 0.03,
         crank={'p0': crank, 'r': DR}, thick=1, relief=0.6)
skip.add('L09_loco')
for n in ('L09_loco_shadow', 'L09_loco_glow', 'L09_loco_halo'):
    e = dict(by[n]); e['img'] = art_of(by[n]); e['car'] = 'loco'
    if n.endswith(('glow', 'halo')):
        e['flicker'] = 0.04
    scene.append(e); skip.add(n)
chim = F(*rig['chimney_top'])

# ---------- the coach: its painted wheels cut out, real wheels in their place ----------
co = by['L09c_coach']
cimg = Image.open('cut/u03_coach.png').convert('RGBA')
ca = np.asarray(cimg).astype(np.float32) / 255.0
rgb = ca[..., :3]; mx = rgb.max(-1); mn = rgb.min(-1); dlt = mx - mn + 1e-6
rr_, gg_, bb_ = rgb[..., 0], rgb[..., 1], rgb[..., 2]
hue = np.where(mx == rr_, (gg_ - bb_) / dlt % 6, np.where(mx == gg_, (bb_ - rr_) / dlt + 2, (rr_ - gg_) / dlt + 4)) * 60
sat = dlt / (mx + 1e-6)
brass = (hue > 36) & (hue < 60) & (sat > 0.45) & (mx > 0.55) & (ca[..., 3] > 0.9)
H, W = brass.shape
band = np.zeros_like(brass); band[int(H * 0.8):] = True
from comps import split
bm = Image.fromarray(((brass & band) * 255).astype(np.uint8)).convert('L')
bimg = Image.new('RGBA', cimg.size, (255, 255, 255, 0)); bimg.putalpha(bm)
blobs = split(bimg, q=2, min_cells=20)
blobs = sorted(blobs, key=lambda t: -t[0].width * t[0].height)[:3]
hubs = sorted([(o[0] + p.width / 2, o[1] + p.height / 2) for p, o in blobs])
wheels = []
alpha = np.asarray(cimg.getchannel('A')).copy()
for (hx, hy) in hubs:
    col = alpha[:, int(hx)]
    below = np.where(col[int(hy):] < 40)[0]
    rad = float(below[0]) if len(below) else 60.0
    wheels.append((hx, hy, rad))
    yy, xx = np.mgrid[0:H, 0:W]
    alpha[((xx - hx) ** 2 + (yy - hy) ** 2) < (rad + 2) ** 2] = 0
cimg.putalpha(Image.fromarray(alpha))
cx0, cy0, cx1, cy1 = co['rect']
cs = (cx1 - cx0) / cimg.width
# (the coach's body is added with its inside, after the puppets: see cocoa.py)
wimg = Image.open('parts/driver_1.png')
for i, (hx, hy, rad) in enumerate(wheels):
    fx, fy = cx0 + hx * cs, cy0 + hy * cs
    d = 2 * rad * cs * 1.02
    h = d * wimg.height / wimg.width
    scene.append({'name': 'coach_wheel_%d' % i, 'img': webp(wimg, 'loco_driver_1'), 'rect': [fx - d / 2, fy - h / 2, fx + d / 2, fy + h / 2],
                  'z': co['z'] + 0.01, 'tint': co['tint'], 'car': 'coach', 'pivot': [fx, fy], 'spin': {'r': d / 2}, 'thick': 3, 'relief': 0.5})
skip.add('L09c_coach')
for n in ('L09c_coach_shadow', 'L09c_coach_glow', 'L09c_coach_halo'):
    e = dict(by[n]); e['img'] = art_of(by[n]); e['car'] = 'coach'
    scene.append(e); skip.add(n)
print('coach wheels', [(round(a), round(b), round(c)) for a, b, c in wheels])

# ---------- steam: the cotton puffs, emitted live from the chimney ----------
for n in [l['name'] for l in layout if l['name'].startswith('L09b_steam')]:
    skip.add(n)
puffs = [webp(Image.open('cut/cotton_%d.png' % k), 'cotton_%d' % k) for k in range(8)]

# ---------- puppets: body + pinned arms (the North Pole's conductor and children, the town's travellers) ----------
TRV = json.load(open('parts/travellers.json'))
dlay = json.load(open('layers_depart/layout.json'))['layers']
dby = {l['name']: l for l in dlay}


def puppet(who, L, R, set_name, prefix, extra=None, tag=''):
    x0, y0, x1, y1 = L['rect']
    sc = (y1 - y0) / R['size'][1]
    body = Image.open('parts/%s_body.png' % who)
    bx, by_ = x0 + R['offset'][0] * sc, y0 + R['offset'][1] * sc
    brect = [bx, by_, bx + body.width * sc, by_ + body.height * sc]
    feet = [(brect[0] + brect[2]) / 2, brect[3]]
    bname = 'p_%s%s_body' % (who, tag)
    e = {'name': bname, 'img': webp(body, 'p_%s_body' % who), 'rect': brect, 'z': L['z'], 'tint': L['tint'], 'stand': True,
         'pivot': feet, 'body': who, 'thick': 4.5, 'relief': 0.35, 'set': set_name}
    e.update(extra or {})
    scene.append(e)
    for side, a in R['arms'].items():
        arm = Image.open('parts/%s_arm_%s.png' % (who, side))
        ex, ey = R['eyelets'][side]
        pvx, pvy = bx + ex * sc, by_ + ey * sc
        ar = [pvx - a['pin'][0] * sc, pvy - a['pin'][1] * sc]
        ar += [ar[0] + arm.width * sc, ar[1] + arm.height * sc]
        an = 'p_%s%s_arm_%s' % (who, tag, side)
        scene.append({'name': an, 'img': webp(arm, 'p_%s_arm_%s' % (who, side)), 'rect': ar, 'z': L['z'] + 0.02, 'tint': L['tint'], 'parent': bname,
                      'pivot': [pvx, pvy], 'arm': {'who': who, 'side': side, 'rest': a['angle']}, 'thick': 3, 'relief': 0.35, 'set': set_name})
    return bname


for who in ('conductor', 'child_red', 'child_green'):
    bname = puppet(who, by['L08p_' + who], pup[who], 'arrive', 'L08p_')
    skip.add('L08p_' + who)
    for n in ('L08p_%s_glow' % who, 'L08p_%s_halo' % who):
        if n in by:
            e = dict(by[n]); e['img'] = art_of(by[n]); e['parent'] = bname; e['flicker'] = 0.12; e['set'] = 'arrive'
            scene.append(e); skip.add(n)
# the station at the North Pole is a flat front: its folded-back side wall and roof (prep.py) never met
# the front's eave, and read as a broken card beside it
skip.update(('L06b_side', 'L06c_roofside'))
dskip = set()
# the town's station: only children (no grown-ups on this train). All 4 wait right of the station's name
# board (1327-1574 on the frame), set back by the station wall (z near its -200, so the camera's moves
# don't slide them over the board); they board in order, and they're the ones who step off at the North
# Pole (ride.js alight)
from craftlib import deck_y


def kid_at(who, cx, z, body_h=168, feet=842):
    """A child's posed picture, laid out standing with their body body_h frame px tall at cx."""
    R = pup[who]; body = Image.open('parts/%s_body.png' % who)
    sc = body_h / body.height
    x0 = cx - (R['offset'][0] + body.width / 2) * sc
    y1 = feet + (R['size'][1] - R['offset'][1] - body.height) * sc
    return {'rect': [x0, y1 - R['size'][1] * sc, x0 + R['size'][0] * sc, y1], 'z': z, 'tint': by['L08p_child_red']['tint']}


KIDS = ('child_red', 'child_green', 'child_mustard', 'child_blue')
for k, who in enumerate(KIDS):
    z = -189 + 0.6 * k
    bh = 150 if who in ('child_red', 'child_green') else 156
    puppet(who, kid_at(who, (1622, 1700, 1778, 1856)[k], z, bh, deck_y(z)), pup[who], 'depart', 'D08p_', {'board': k}, '_d')
# (the 2 newer children also step off at the North Pole, with the 2 already there)
for k, who in enumerate(('child_mustard', 'child_blue')):
    puppet(who, kid_at(who, (1838, 1918)[k], -157.5 + 0.5 * k), pup[who], 'arrive', 'L08p_')
ELV = json.load(open('parts/elves.json'))
tby = {l['name']: l for l in json.load(open('layers_town/layout.json'))['layers']}
for pre, tag in (('N62p_', ''), ('N62f_', '_f')):  # the North Pole's elves: by the workshop, round the giant tree
    for who in ELV:
        L = tby[pre + who]
        bname = puppet(who, L, ELV[who], L['set'], pre, {'stand': False}, tag)   # on the snow, not a platform
        dskip.add(pre + who)
        sh = dict(tby[pre + who + '_shadow']); sh['img'] = art_of(sh); sh['parent'] = bname
        scene.append(sh); dskip.add(sh['name'])

# ---------- hot cocoa in the coach: its side folds down; the North Pole children get mugs too (cocoa.py) ----------
import cocoa
_cp, _kids, cocoa_meta = cocoa.build(cimg, co, webp, {p['name']: p for p in scene})
scene += _cp + _kids

# ---------- hanging stars: each star on its own thread, swaying ----------
for sn in ('L02_stars', 'L02b_stars'):
    L = by[sn]
    img = Image.open('layers/' + L['img'])
    x0, y0, x1, y1 = L['rect']
    sx = (x1 - x0) / img.width; sy = (y1 - y0) / img.height
    # each star on its own thread (connected pieces); a star the crop cut through touches the crop's
    # edge and would hang as half a star, so it goes
    comps_ = [(p, o) for p, o in split(img, q=2, min_cells=20) if o[0] > 1 and o[0] + p.width < img.width - 1]
    for k, (piece, (a0, b0)) in enumerate(comps_):
        bb = (0, b0)
        pa = np.asarray(piece.getchannel('A')) > 30
        top = int(np.where(pa.any(1))[0].min())
        tx = float(np.where(pa[top])[0].mean())
        fx0, fy0 = x0 + a0 * sx, y0 + b0 * sy
        rect = [fx0, fy0, fx0 + piece.width * sx, fy0 + piece.height * sy]
        name = '%s_%d' % (sn, k)
        scene.append({'name': name, 'img': webp(piece, name), 'rect': rect, 'z': L['z'], 'tint': L['tint'],
                      'pivot': [fx0 + tx * sx, fy0 + top * sy], 'star': {'phase': k * 1.7 + (3 if 'b' in sn else 0)}, 'relief': 0.75, 'thick': 2.5,
                      'row': FLY})
        s_img, pad = shadow_img(piece, 10.6 / sx)
        g = 60
        ox, oy = 5 + g * 0.4, 6 + g * 0.46
        scene.append({'name': name + '_shadow', 'img': webp(s_img, name + '_shadow', 70), 'shadow': True, 'opacity': 0.62 - g * 0.0018,
                      'rect': [rect[0] - pad * sx + ox, rect[1] - pad * sy + oy, rect[2] + pad * sx + ox, rect[3] + pad * sy + oy],
                      'z': L['z'] - g, 'tint': [1, 1, 1], 'parent': name, 'row': FLY})
    skip.update({sn, sn + '_shadow'})

# ---------- everything else as authored: the rows that run the length of the line, and the North Pole ----------
_TW = json.load(open('layers_forest/twist.json'))
import climbspec
PLUNGE = [climbspec.PLUNGE[0] - 1, climbspec.PLUNGE[1] + 1]
BRIDGE = [3800 - 50, 3800 + 50]                             # the high bridge's gorge (spiral.py: the set 'gorge_bridge')
CREEKS = _TW['creeks'] + [PLUNGE, BRIDGE]                   # the ground is cut away over the creeks and the gorges
LAKE = [['BOTTOM', 0], ['ICE_END', 0]]
ROWS = {   # master piece: how it repeats (fy: how much it follows the line's height; ax, ay: how much it
           # rides with the camera; overlap: how much each copy overlaps the next; from/to/gaps: route cm)
    'L01_sky': FLY, 'L01b_star_field': FLY,
    'L03_mountains': {'ax': 0.86, 'ay': 0.95, 'mirror': True, 'trim': [0.01, 0.018]},
    'L04b_snow_far': {'fy': 0.85, 'mirror': True, 'trim': [0.008, 0.006]},
    'L05_trees': {'fy': 0.9, 'overlap': 0.06, 'whole': True, 'gaps': [[['TUNDRA', 60], ['CITY', -140]]]},   # no trees on the tundra
    'L05b_snow_mid': {'fy': 0.95, 'mirror': True, 'trim': [0.008, 0.006]},
    'L08_track': dict({'fy': 1, 'overlap': 0.02, 'to': ['STOP', 68]},                          # the buffer: the end of the line
                  **({'twist': dict({k: _TW[k] for k in ('from', 'to', 'R')}, axis=(911 - 903) / 52)} if _TW.get('from') else {}),
                  gaps=[[['BOTTOM', 14], ['ICE_END', -14]], CREEKS[0], PLUNGE]),   # lost under the ice; the trestles have their own rails
    'L10_felt_ground': {'fy': 1, 'mirror': True, 'trim': [0.004, 0.004], 'gaps': [LAKE] + CREEKS},
    'L10_snow_back': {'fy': 1, 'overlap': 0.12, 'gaps': [LAKE] + CREEKS},
    'L10_snow_back2': {'fy': 1, 'overlap': 0.12, 'gaps': [LAKE] + CREEKS},
    'L10_snow_right': {'fy': 1, 'overlap': 0.12, 'gaps': [LAKE] + CREEKS},
    'L10_snow_mid2': {'fy': 1, 'overlap': 0.12, 'gaps': [LAKE] + CREEKS},
    'L10_snow_front': {'fy': 1, 'overlap': 0.12, 'gaps': CREEKS}, 'L10_snow_front2': {'fy': 1, 'overlap': 0.12, 'gaps': CREEKS},
}


def row_of(name):
    base = name[:-7] if name.endswith('_shadow') else name
    if base in ROWS:
        return dict(ROWS[base], id=base)
    return None


for L in layout:
    if L['name'] in skip:
        continue
    e = dict(L)
    e['img'] = art_of(L)
    e.pop('dir', None)
    r = row_of(L['name'])
    if r:
        e['row'] = r
    else:
        e['set'] = 'arrive'
    if L['name'] in ('L08q_lamp_glow', 'L08q_lamp_halo'):
        e['flicker'] = 0.1
    if L['name'] in ('L06_station_glow', 'L06_station_halo', 'L04_village_glow'):
        e['flicker'] = 0.03
    scene.append(e)

# the stage's apron: felt laid flat right at the front, below the hero frame, for when the camera draws
# back (the celebration)
ap = dict(by['L10_felt_ground']); ap.pop('dir', None)
_g = Image.open('layers/L10_felt_ground.png').convert('RGBA')
_body = _g.crop((0, 40, _g.width, _g.height))                 # below the wavy top: plain felt
_ap = Image.new('RGBA', (_g.width, _g.height + 2 * _body.height), (0, 0, 0, 0))
_ap.alpha_composite(_g, (0, 0))
for _i in range(2):                                          # tiled down, every other strip turned over
    _ap.alpha_composite(_body.transpose(Image.FLIP_TOP_BOTTOM) if _i == 0 else _body, (0, _g.height + _i * _body.height - 2))
ap['img'] = webp(_ap, 'L10_apron')
ap.update({'name': 'L10_apron', 'rect': [-400, 1120, 2320, 1720], 'z': 122, 'tint': [0.7, 0.71, 0.88],
           'row': {'id': 'L10_apron', 'fy': 1, 'mirror': True, 'trim': [0.004, 0.004],   # below the frame: seen when the camera dips or draws back
                   'gaps': [[g[0] - 70, g[1] + 70] for g in CREEKS]}})                            # (not in front of the creeks and the gorge)
scene.append(ap)

# ---------- the other sets and rows: the town's station, the forest, the frozen lake, the tundra, the North Pole town ----------
sets = {'arrive': 'STOP', 'depart': 'START'}
for folder in ('layers_depart', 'layers_forest', 'layers_climb', 'layers_lake', 'layers_spiral', 'layers_tundra', 'layers_town', 'layers_gags'):
    doc = json.load(open(folder + '/layout.json'))
    sets.update(doc.get('sets', {}))
    for L in doc['layers']:
        if L['name'] in dskip:
            continue
        e = dict(L)
        e['img'] = art_of(L)
        e.pop('dir', None)
        if e['name'].endswith(('_glow', '_halo')):
            e['flicker'] = 0.03
        scene.append(e)

# the cars: each turns about the rail under its middle (prep.py's RAIL: the rail top on the frame)
RAIL = 903
cars = {'loco': {'at': [(loco['rect'][0] + loco['rect'][2]) / 2, RAIL], 'z': LZ},
        'coach': {'at': [(co['rect'][0] + co['rect'][2]) / 2, RAIL], 'z': co['z']}}

# a glitter star off its thread, for the fireworks
from starcut import whole_star                              # (a whole star: an earlier crop was half a star and a neighbour's tip)
fx = {'star': webp(whole_star(), 'fx_star')}
_lfx = json.load(open('layers_lake/fx.json'))                # the ice giving way
for kind, names in _lfx.items():
    fx[kind] = [webp(Image.open('layers_lake/' + n), n[:-4]) for n in names]

fx['cocoa_steam'] = [webp(Image.open('cut/cocoa_steam_%d.png' % i), 'cocoa_steam_%d' % i) for i in range(1, 5)]
fx['cocoa_marsh'] = [webp(Image.open('cut/cocoa_marsh_%d.png' % i), 'cocoa_marsh_%d' % i) for i in range(6)]

# the page's own pieces (drawn by the page, not on the stage): the ticket the show starts with (ticket.py)
ui = {'ticket': webp(Image.open('layers_ui/ticket.png'), 'ui_ticket')}
# the spiral climb's wide shot (spiral.py; drawn by the page, src/theatre/spiral.js)
_sv = json.load(open('layers_spiral/view.json'))
ui['spiral'] = dict(_sv, **{k: webp(Image.open('layers_spiral/view_%s.png' % k), 'ui_spiral_' + k) for k in ('plain', 'shed', 'train')})

meta = {'frame': [1920, 1080], 'fx': fx, 'ui': ui, 'cocoa': cocoa_meta, 'tunnel': list(climbspec.TUNNEL), 'plunge': list(climbspec.PLUNGE), 'train': {'chimney': chim, 'z': LZ, 'driver_r': DR, 'cars': cars}, 'puffs': puffs,
        'sets': sets,
        'note': 'Authored on a 1920x1080 frame; each piece is cast from the hero camera onto its own depth.'}
# ---------- texture sizes: what a phone's GPU can hold ----------
# Shadows and halos are blurs (a quarter of the size loses nothing), glow cores half; the artwork is
# kept up to 2.2x the size it is ever shown at on the frame (a phone held upright shows the frame at
# about 2.3 device pixels per frame pixel), so nothing is stored bigger than it can be seen.
need = {}
for p in scene:
    f = p['img']
    if 'rect' not in p:
        need[f] = 1.0; continue
    w, h = Image.open(os.path.join(ART, f)).size
    dw, dh = (p['rect'][2] - p['rect'][0]) * p.get('zoom', 1), (p['rect'][3] - p['rect'][1]) * p.get('zoom', 1)   # (zoom: seen close up)
    if p.get('shadow') or f.endswith('_shadow.webp'):
        s = 0.25
    elif p.get('add'):
        s = 0.25 if f.endswith('_halo.webp') else 0.5
    else:
        s = min(1.0, 2.2 * max(dw / w, dh / h))
    need[f] = max(need.get(f, 0), s)
shrunk = 0
for f, s in need.items():
    if s > 0.9:
        continue
    im = Image.open(os.path.join(ART, f)).convert('RGBA')
    im = im.resize((max(8, round(im.width * s)), max(8, round(im.height * s))), Image.LANCZOS)
    q = 70 if f.endswith(('_shadow.webp', '_halo.webp')) else 90
    key = hashlib.md5(im.tobytes() + repr((im.size, q, 'shrunk')).encode()).hexdigest()
    cached = os.path.join(CACHE, key + '.webp')
    if not os.path.exists(cached):
        im.save(cached + '.tmp', 'WEBP', quality=q, alpha_quality=100, method=6)
        os.replace(cached + '.tmp', cached)
    shutil.copyfile(cached, os.path.join(ART, f))
    shrunk += 1
print('textures shrunk', shrunk)

# foot: the clear margin under a piece's artwork, as a fraction of its height (the engine stands the
# artwork's real bottom on the floor, not the bottom of its picture: src/theatre/stage.js ground())
def ground_line(z):
    return 540 + 363 * 910 / (800 - z)


feet = {}
for p in scene:
    if 'rect' not in p or p.get('car') or p.get('row') or p.get('shadow') or p.get('add'):
        continue
    near = 12 if p.get('parent') else 45                     # (a part: only one with its own feet on the ground line)
    if not ((p.get('stand') and not p.get('parent')) or (p.get('set') and -470 <= p['z'] <= -128 and abs(p['rect'][3] - ground_line(p['z'])) <= near)):
        continue
    if p['img'] not in feet:
        a = Image.open(os.path.join(ART, p['img'])).convert('RGBA').getchannel('A').point(lambda v: 255 if v > 128 else 0)
        box = a.getbbox()
        foot = round((a.height - box[3]) / a.height, 4) if box else 0
        # span: what of its width the artwork's bottom covers (its feet, its base: the contact shadow's width)
        span = None
        if box:
            band = max(2, round((box[3] - box[1]) * 0.06))
            sb = a.crop((0, box[3] - band, a.width, box[3])).getbbox()
            if sb:
                span = [round(sb[0] / a.width, 3), round(sb[2] / a.width, 3)]
        feet[p['img']] = (foot, span)
    foot, span = feet[p['img']]
    if foot > 0:
        p['foot'] = foot
    if span:
        p['span'] = span

json.dump({'meta': meta, 'pieces': scene}, open(OUT + '/scene.json', 'w'), indent=1)
size = sum(os.path.getsize(os.path.join(ART, f)) for f in os.listdir(ART))
print(len(scene), 'pieces,', len(os.listdir(ART)), 'images,', round(size / 1048576, 1), 'MB')
