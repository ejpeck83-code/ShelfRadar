# Cut translucent pieces photographed on black (the cellophane aurora ribbons): how much light a pixel
# carries is how much of the piece is there (alpha from the brightest channel, above the black's own
# noise), and the colour is unmixed from the black so the cellophane keeps its tints when it hangs in
# front of the painted sky. Crops to the pieces.
#   python3 lumakey.py in.png out.png [--black 0.06] [--full 0.55]
import sys
import numpy as np
from PIL import Image

args = [a for a in sys.argv[1:] if not a.startswith('--')]
opt = lambda k, d: next((float(sys.argv[i + 1]) for i, a in enumerate(sys.argv) if a == '--' + k), d)
BLACK, FULL = opt('black', 0.06), opt('full', 0.55)
a = np.asarray(Image.open(args[0]).convert('RGB')).astype(np.float32) / 255.0
mx = a.max(-1)
alpha = np.clip((mx - BLACK) / (FULL - BLACK), 0, 1) ** 0.85
col = np.clip(a / np.maximum(mx, 1e-3)[..., None] * np.clip(mx / np.maximum(FULL, 1e-3), 0, 1)[..., None] ** 0.2, 0, 1)
col = np.where(alpha[..., None] > 0.02, np.clip(a / np.maximum(alpha, 0.05)[..., None], 0, 1) * 0.6 + col * 0.4, 0)
img = Image.fromarray((np.dstack([col, alpha]) * 255).astype(np.uint8), 'RGBA')
bb = img.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
img = img.crop((max(0, bb[0] - 6), max(0, bb[1] - 6), min(img.width, bb[2] + 6), min(img.height, bb[3] + 6)))
img.save(args[1])
print(args[1], img.size)
