# Soft green-screen key for fibrous pieces (cotton): alpha from how much greener than red/blue a pixel
# is, the green unmixed out of the colour, wisps kept semi-transparent.
#   python3 softkey.py in.png out.png
import sys
import numpy as np
from PIL import Image
a = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32) / 255.0
border = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
K = np.median(border, axis=0)
spill = a[..., 1] - np.maximum(a[..., 0], a[..., 2])
kspill = K[1] - max(K[0], K[2])
alpha = 1.0 - np.clip(spill / kspill, 0, 1)
alpha = np.clip((alpha - 0.06) / 0.88, 0, 1)
fg = (a - (1 - alpha)[..., None] * K) / np.maximum(alpha, 0.05)[..., None]
fg = np.clip(fg, 0, 1)
fg[..., 1] = np.minimum(fg[..., 1], np.maximum(fg[..., 0], fg[..., 2]))    # cotton is white: no green left
out = np.dstack([fg, alpha])
Image.fromarray((out * 255).astype(np.uint8), 'RGBA').save(sys.argv[2])
