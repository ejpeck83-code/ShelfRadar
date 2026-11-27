# The travellers' cups before the conductor pours: each one's own mug arm (parts/cocoa_<who>_mug.png) with
# the cocoa, the marshmallows and the steam taken out. The three mugs are drawn the same way on the sheet,
# so their tops were measured (MUGS: the rim's outer ellipse, the cocoa's inner one, the mug's colour
# below the rim). Everything above the rim goes; the back of the rim is the mug's colour again; the
# inside is the mug's colour in shadow (lit at the back wall, dark under the front rim); the white die-cut
# border is put back round the new top. Writes parts/cocoa_<who>_cup.png and its mouth in parts/cocoa.json.
import json
import numpy as np
from PIL import Image, ImageFilter

#          outer rim (cx, cy, rx, ry)   inner cocoa (cx, cy, rx, ry)   where to sample the mug's colour
MUGS = {'lady': ((194.5, 54.5, 43.5, 8.5), (197.0, 55.0, 37.0, 6.0), (224, 64, 232, 72)),
        'gentleman': ((193.5, 55.0, 43.0, 8.5), (195.0, 55.5, 39.0, 6.0), (226, 66, 233, 74)),
        'grandma': ((191.0, 54.0, 41.0, 8.5), (192.5, 54.5, 37.5, 6.0), (222, 64, 229, 70))}


def empty_cup(arm, who):
    (ox, oy, orx, ory), (ix, iy, irx, iry), box = MUGS[who]
    a = np.asarray(arm.convert('RGBA')).astype(np.float32)
    H, W = a.shape[:2]
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    outer = ((xx - ox) / orx) ** 2 + ((yy - oy) / ory) ** 2 <= 1
    inner = ((xx - ix) / irx) ** 2 + ((yy - iy) / iry) ** 2 <= 1
    mug = np.median(a[box[1]:box[3], box[0]:box[2], :3].reshape(-1, 3), axis=0)
    out = a.copy()
    # above the rim: gone (the steam, the marshmallows, their border); beside the mug too, as high as the rim
    top = np.where(np.abs(xx - ox) < orx, oy - ory * np.sqrt(np.clip(1 - ((xx - ox) / orx) ** 2, 0, 1)), oy - ory)
    gone = (yy < top - 0.5) & (xx > ox - orx - 34)              # (the steam's border reached out past the mug)
    out[gone, 3] = 0
    # the rim's back half: the mug's colour (the marshmallows sat over it), a touch lighter on its lip
    back = outer & ~inner & (yy < oy)
    out[back, :3] = mug * 1.08
    out[back, 3] = 255
    # the inside: the back wall lit, darker toward the front rim
    k = np.clip((yy - (iy - iry)) / (2 * iry), 0, 1)
    shade = 0.78 - 0.4 * k
    out[inner, :3] = mug[None, :] * shade[inner][:, None]
    out[inner, 3] = 255
    # the die-cut border round the new top
    solid = out[..., 3] > 128
    grown = np.asarray(Image.fromarray((solid * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(11))) > 0
    near_top = (yy < oy + 2) & (xx > ox - orx - 38)
    ring = grown & ~solid & near_top
    out[ring, :3] = [244, 241, 236]; out[ring, 3] = 255
    img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGBA')
    img.putalpha(img.getchannel('A').filter(ImageFilter.GaussianBlur(0.6)))
    return img, (ix, iy)


if __name__ == '__main__':
    rig = json.load(open('parts/cocoa.json'))
    for who in MUGS:
        cup, mouth = empty_cup(Image.open('parts/cocoa_%s_mug.png' % who), who)
        cup.save('parts/cocoa_%s_cup.png' % who)
        rig[who]['cup_mouth'] = [float(mouth[0]), float(mouth[1])]
    json.dump(rig, open('parts/cocoa.json', 'w'), indent=1)
    print('cups', list(MUGS))
