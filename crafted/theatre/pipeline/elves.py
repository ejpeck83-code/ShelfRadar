# The North Pole's elves: four felt puppets, each arm pinned at its brass shoulder stud. These studs
# are solid domes (no hole), so they are found as brass blobs, not by ring contrast: the shoulder pair
# is the two blobs level with each other across the jacket; an arm's pin is its only brass.
# Writes cut/<elf>.png (posed), parts/<elf>_body.png, parts/<elf>_arm_L/R.png and parts/elves.json.
import json
from PIL import Image
from comps import split
from puppetlib import assemble, brass, blobs

ps = split(Image.open('cut/u62_elves.png'))     # left to right: arms and bodies of the four elves


def stud(img, near, r=30):
    """The brass blob nearest a hand-read guess."""
    bl = [b for b in blobs(brass(img), 40) if (b[0] - near[0]) ** 2 + (b[1] - near[1]) ** 2 < r * r]
    return min(bl, key=lambda b: (b[0] - near[0]) ** 2 + (b[1] - near[1]) ** 2)[:2]


ELVES = {   # name: body piece, (left stud, right stud) guesses, left arm piece, right arm piece
    'elf_jolly': (2, ((148, 229), (268, 228)), 1, 5),
    'elf_wink': (3, ((154, 215), (254, 214)), 0, 4),
    'elf_girl': (8, ((151, 249), (276, 248)), 6, 11),
    'elf_dreamy': (9, ((91, 205), (197, 206)), 7, 10),
}
rigs = {}
for name, (b, (gl, gr), al, ar) in ELVES.items():
    body = ps[b][0]
    ey = {'L': stud(body, gl), 'R': stud(body, gr)}
    armL, armR = ps[al][0], ps[ar][0]
    pin = lambda a: max(blobs(brass(a), 40), key=lambda t: t[2])[:2]
    canvas, rig = assemble(name, body, {'L': (armL, pin(armL)), 'R': (armR, pin(armR))}, {'L': 0, 'R': 0}, ey=ey)
    rigs[name] = rig
    print(name, rig['size'], 'studs', [[round(v) for v in e] for e in ey.values()], 'pins', [[round(v) for v in a['pin']] for a in rig['arms'].values()])
json.dump(rigs, open('parts/elves.json', 'w'), indent=1, default=float)
