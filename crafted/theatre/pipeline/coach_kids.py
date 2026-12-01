# Kids only on the train: the coach photo has a passenger in each of its 6 windows, and 4 of them are
# grown-ups (a top hat, a bun, a bowler, a feathered hat). Each of those windows gets the glowing pane of
# one of the 2 kids' windows instead (the boy in the cap, the kid in the bobble hat), turned round in
# 2 of them so the 4 aren't twins. Feathered at the edge so the copy sits in its gold frame.
# Rewrites cut/u03_coach.png in place (run right after it's keyed).
import numpy as np
from PIL import Image

img = Image.open('cut/u03_coach.png').convert('RGBA')
a = np.asarray(img).astype(np.float32)
H, W = a.shape[:2]
glow = (a[..., 0] > 200) & (a[..., 1] > 150) & (a[..., 2] < 140)
# the windows: runs of columns with glow in them, along the windows' band
col = glow[150:420].sum(0) > 20
edges = np.flatnonzero(np.diff(col.astype(int)))
wins = [(int(edges[i]) + 1, int(edges[i + 1])) for i in range(0, len(edges) - 1, 2) if edges[i + 1] - edges[i] > 120]
assert len(wins) == 6, wins
# (the panes' top inside the arch, and the sill: the lowest row of glow across the windows, so the gold
#  moulding below them is left alone)
rows = 150 + np.flatnonzero(glow[150:430, wins[0][0]:wins[-1][1]].sum(1) > 200)
Y0, Y1 = int(rows.min()) - 4, int(rows.max()) + 10
PAD = 6
# (kid windows: 3rd and 6th; source window and whether it's turned round, for windows 1, 2, 4, 5)
PLAN = {0: (2, True), 1: (5, False), 3: (5, True), 4: (2, False)}
out = a.copy()
for dst, (src, flip) in PLAN.items():
    sx0, sx1 = wins[src][0] - PAD, wins[src][1] + PAD
    dx0, dx1 = wins[dst][0] - PAD, wins[dst][1] + PAD
    pane = a[Y0:Y1, sx0:sx1]
    if flip:
        pane = pane[:, ::-1]
    pane = np.asarray(Image.fromarray(pane.clip(0, 255).astype(np.uint8)).resize((dx1 - dx0, Y1 - Y0), Image.LANCZOS)).astype(np.float32)
    h, w = pane.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    edge = np.minimum.reduce([xx, w - 1 - xx, yy, h - 1 - yy]).astype(np.float32)
    k = np.clip((edge - 2) / PAD, 0, 1)[..., None]           # feathered into the frame
    out[Y0:Y1, dx0:dx1] = out[Y0:Y1, dx0:dx1] * (1 - k) + pane * k
Image.fromarray(out.clip(0, 255).astype(np.uint8), 'RGBA').save('cut/u03_coach.png')
print('coach: kids in all 6 windows', wins, (Y0, Y1))
