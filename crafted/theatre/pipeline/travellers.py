# The departure's travellers (lady, gentleman, grandma): their arms pinned at the brass shoulder
# eyelets. The eyelets were fitted by ring contrast (puppetlib.ring_centre) from a hand-read guess,
# since the grandma's mustard shawl passes any brass-colour test. Writes cut/<who>.png (posed),
# parts/<who>_body.png, parts/<who>_arm_L/R.png and parts/travellers.json.
import json
from PIL import Image
from comps import split
from puppetlib import assemble, ring_centre

ps = split(Image.open('cut/u12_travellers.png'))       # arm, body, arm for each, left to right
GUESS = {   # (body eyelets L, R), arm L pin, arm R pin: in each piece's own pixels
    'lady': ((187, 314), (308, 314), (169, 130), (42, 38)),
    'gentleman': ((113, 326), (276, 326), (101, 178), (46, 37)),
    'grandma': ((125, 298), (267, 298), (112, 136), (46, 37)),
}
rigs = {}
for k, (who, (eL, eR, pL, pR)) in enumerate(GUESS.items()):
    armL, body, armR = ps[3 * k][0], ps[3 * k + 1][0], ps[3 * k + 2][0]
    ey = {'L': ring_centre(body, eL, search=6), 'R': ring_centre(body, eR, search=6)}
    arms = {'L': (armL, ring_centre(armL, pL, search=6)), 'R': (armR, ring_centre(armR, pR, search=6))}
    canvas, rig = assemble(who, body, arms, {'L': 0, 'R': 0}, ey=ey)
    rigs[who] = rig
    print(who, rig['size'], 'eyelets', [[round(v) for v in e] for e in ey.values()], 'pins', [[round(v) for v in a['pin']] for a in rig['arms'].values()])
json.dump(rigs, open('parts/travellers.json', 'w'), indent=1, default=float)
