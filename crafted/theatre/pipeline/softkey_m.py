# Soft magenta-screen key for translucent pieces (the cellophane icicles): alpha from how much more
# magenta than green a pixel is, the magenta unmixed out of the colour, clear plastic kept see-through
# (only its highlights and frosted parts stay).  python3 softkey_m.py in.png out.png [--crop x0,y0,x1,y1]
import sys
import numpy as np
from PIL import Image
args = [a for a in sys.argv[1:] if not a.startswith('--')]
im = Image.open(args[0]).convert('RGB')
crop = next((sys.argv[i + 1] for i, a in enumerate(sys.argv) if a == '--crop'), None)
if crop:
    im = im.crop(tuple(int(v) for v in crop.split(',')))
a = np.asarray(im).astype(np.float32) / 255.0
border = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
K = np.median(border, axis=0)
spill = np.minimum(a[..., 0], a[..., 2]) - a[..., 1]
kspill = min(K[0], K[2]) - K[1]
alpha = 1.0 - np.clip(spill / kspill, 0, 1)
alpha = np.clip((alpha - 0.05) / 0.9, 0, 1)
fg = (a - (1 - alpha)[..., None] * K) / np.maximum(alpha, 0.06)[..., None]
fg = np.clip(fg, 0, 1)
lim = fg[..., 1] * 1.04 + 0.03                      # ice and frost are white-blue: no magenta left
fg[..., 0] = np.minimum(fg[..., 0], np.maximum(lim, fg[..., 1]))
fg[..., 2] = np.minimum(fg[..., 2], lim + 0.06)
img = Image.fromarray((np.dstack([fg, alpha]) * 255).astype(np.uint8), 'RGBA')
bb = img.getchannel('A').point(lambda v: 255 if v > 10 else 0).getbbox()
img.crop(bb).save(args[1])
print(args[1], img.crop(bb).size)
