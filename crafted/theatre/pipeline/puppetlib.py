# Puppet helpers (shared by puppets.py and travellers.py). Pin the puppets together: each arm's brass pin goes on the body's brass shoulder eyelet, posed by
# rotating the arm about that pin. Writes parts/<puppet>_body.png, _arm_L.png, _arm_R.png (the pieces,
# for animation), cut/<puppet>.png (posed), and parts/puppets.json (pivots, posed angles, lantern box).
import json, math
import numpy as np
from PIL import Image, ImageFilter
from comps import split


def hsv(img):
    a = np.asarray(img.convert('RGBA')).astype(np.float32) / 255.0
    rgb = a[..., :3]; mx = rgb.max(-1); mn = rgb.min(-1); d = mx - mn + 1e-6
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h = np.where(mx == r, (g - b) / d % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, d / (mx + 1e-6), mx, a[..., 3]


def brass(img):
    h, s, v, a = hsv(img)
    return (h > 36) & (h < 60) & (s > 0.45) & (v > 0.55) & (a > 0.9)


def centroid_near(ys, xs, y0, x0, r):
    for _ in range(3):
        m = (ys - y0) ** 2 + (xs - x0) ** 2 < r * r
        if not m.any():
            break
        y0, x0 = ys[m].mean(), xs[m].mean()
    return float(x0), float(y0)


def eyelets(body):
    b = brass(body)
    H, W = b.shape
    band = np.zeros_like(b); band[int(0.28 * H):int(0.56 * H)] = True
    out = []
    for side in ('L', 'R'):
        m = b & band
        if side == 'L':
            m[:, int(0.33 * W):] = False
        else:
            m[:, :int(0.67 * W)] = False
        ys, xs = np.where(m)
        top = ys < ys.min() + 0.06 * H                     # the eyelet is the highest brass on that side
        out.append(centroid_near(ys, xs, ys[top].mean(), xs[top].mean(), 0.06 * W))
    return out


def pin(arm, inner):
    """The brass pin at the arm's shoulder end: the brass nearest the body."""
    b = brass(arm)
    H, W = b.shape
    ys, xs = np.where(b)
    i = np.argmax(xs) if inner == 'right' else np.argmin(xs)
    return centroid_near(ys, xs, ys[i], xs[i] + (-12 if inner == 'right' else 12), 0.07 * W)


def rotate_about(img, p, ang):
    """Rotate img by ang degrees (counter-clockwise) about p; return the image and p's new position."""
    W, H = img.size
    R = int(math.hypot(W, H)) + 4
    c = Image.new('RGBA', (2 * R, 2 * R), (0, 0, 0, 0))
    c.alpha_composite(img, (int(R - p[0]), int(R - p[1])))
    c = c.rotate(ang, resample=Image.BICUBIC, center=(R, R))
    bb = c.getchannel('A').getbbox()
    return c.crop(bb), (R - bb[0], R - bb[1])


def shadow(img, off=(4, 5), blur=3, op=0.45):
    a = img.getchannel('A').filter(ImageFilter.GaussianBlur(blur)).point(lambda t: int(t * op))
    s = Image.new('RGBA', img.size, (12, 8, 14, 255)); s.putalpha(a)
    return s, off


def assemble(name, body, arms, poses, ey=None):
    """arms: {'L': (img, pin_xy), 'R': (img, pin_xy)} with L/R as seen in the picture."""
    ey = ey or dict(zip(('L', 'R'), eyelets(body)))
    pad = 700
    canvas = Image.new('RGBA', (body.width + 2 * pad, body.height + 2 * pad), (0, 0, 0, 0))
    canvas.alpha_composite(body, (pad, pad))
    rig = {'eyelets': ey, 'arms': {}}
    for side, (img, p) in arms.items():
        rimg, rp = rotate_about(img, p, poses.get(side, 0))
        x, y = int(pad + ey[side][0] - rp[0]), int(pad + ey[side][1] - rp[1])
        sh, (dx, dy) = shadow(rimg)
        canvas.alpha_composite(sh, (x + dx, y + dy))
        canvas.alpha_composite(rimg, (x, y))
        rig['arms'][side] = {'pin': p, 'angle': poses.get(side, 0)}
    bb = canvas.getchannel('A').getbbox()
    canvas = canvas.crop(bb)
    rig['offset'] = [pad - bb[0], pad - bb[1]]        # where the body's top-left sits in the posed image
    rig['size'] = list(canvas.size)
    canvas.save('cut/%s.png' % name)
    body.save('parts/%s_body.png' % name)
    for side, (img, p) in arms.items():
        img.save('parts/%s_arm_%s.png' % (name, side))
    return canvas, rig




def blobs(mask, min_area=60):
    """Connected blobs of a boolean mask: [(cx, cy, area)], 8-connected."""
    from collections import deque
    H, W = mask.shape
    seen = np.zeros_like(mask)
    out = []
    for y0, x0 in zip(*np.where(mask)):
        if seen[y0, x0]:
            continue
        dq = deque([(y0, x0)]); seen[y0, x0] = True
        sx = sy = n = 0
        while dq:
            y, x = dq.popleft(); sx += x; sy += y; n += 1
            for ny in (y - 1, y, y + 1):
                for nx in (x - 1, x, x + 1):
                    if 0 <= ny < H and 0 <= nx < W and mask[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True; dq.append((ny, nx))
        if n >= min_area:
            out.append((sx / n, sy / n, n))
    return out


def ring_centre(img, guess, search=12, r_hole=5, ring=(9, 15)):
    """The centre of a brass eyelet near guess: the point where a bright ring round a dark hole
    stands out most (works on any felt colour, where a brass-colour test would not)."""
    a = np.asarray(img.convert('RGBA')).astype(np.float32) / 255.0
    L = a[..., :3] @ np.array([0.3, 0.55, 0.15], np.float32)
    H, W = L.shape
    R = ring[1] + 1
    yy, xx = np.mgrid[-R:R + 1, -R:R + 1]
    rr = np.hypot(xx, yy)
    hole, band = rr <= r_hole, (rr >= ring[0]) & (rr <= ring[1])
    best, at = -9, guess
    gx, gy = int(round(guess[0])), int(round(guess[1]))
    for cy in range(gy - search, gy + search + 1):
        for cx in range(gx - search, gx + search + 1):
            if cy - R < 0 or cx - R < 0 or cy + R >= H or cx + R >= W:
                continue
            win = L[cy - R:cy + R + 1, cx - R:cx + R + 1]
            s = win[band].mean() - win[hole].mean() - 0.5 * win[band].std()
            if s > best:
                best, at = s, (float(cx), float(cy))
    return at
