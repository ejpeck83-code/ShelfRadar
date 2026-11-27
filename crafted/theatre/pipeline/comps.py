# Split a cut-out sheet into its separate pieces (connected components of the alpha), left to right.
from collections import deque
import numpy as np


def split(img, q=4, min_cells=200):
    ga = np.asarray(img.getchannel('A')) > 128
    small = ga[::q, ::q]
    H, W = small.shape
    lab = np.zeros((H, W), np.int32)
    out = []
    for y in range(H):
        for x in range(W):
            if small[y, x] and not lab[y, x]:
                n = len(out) + 1
                dq = deque([(y, x)]); lab[y, x] = n
                xs, ys = [x], [y]
                while dq:
                    cy, cx = dq.popleft()
                    for ny in (cy - 1, cy, cy + 1):
                        for nx in (cx - 1, cx, cx + 1):
                            if 0 <= ny < H and 0 <= nx < W and small[ny, nx] and not lab[ny, nx]:
                                lab[ny, nx] = n; dq.append((ny, nx)); xs.append(nx); ys.append(ny)
                out.append((min(xs) * q, min(ys) * q, (max(xs) + 1) * q, (max(ys) + 1) * q, len(xs), n))
    pieces = []
    for (x0, y0, x1, y1, cnt, n) in out:
        if cnt < min_cells:
            continue
        box = (max(0, x0 - 4), max(0, y0 - 4), min(img.width, x1 + 4), min(img.height, y1 + 4))
        p = img.crop(box)
        # keep only this component (a neighbour's corner can fall inside the box)
        m = (lab[box[1] // q:(box[3] + q - 1) // q, box[0] // q:(box[2] + q - 1) // q] == n)
        mi = np.kron(m, np.ones((q, q), bool))[:p.height, :p.width]
        if mi.shape != (p.height, p.width):
            mi = np.pad(mi, ((0, p.height - mi.shape[0]), (0, p.width - mi.shape[1])))
        from PIL import Image, ImageFilter
        mask = Image.fromarray((mi * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9))
        a = np.minimum(np.asarray(p.getchannel('A')), np.asarray(mask))
        p.putalpha(Image.fromarray(a.astype(np.uint8)))
        bb = p.getchannel('A').getbbox()
        pieces.append((p.crop(bb), (box[0] + bb[0], box[1] + bb[1])))
    pieces.sort(key=lambda t: t[1][0])
    return pieces
