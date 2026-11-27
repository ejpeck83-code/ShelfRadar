# One whole glitter star, off its thread (for the fireworks, the tap sparkles and the ticket's sticker):
# the biggest star on the hanging-stars sheet, its thread trimmed off above the top point.
import numpy as np
from PIL import Image
from comps import split


def whole_star():
    sheet = Image.open('cut/05_stars.png')
    star = max((p for p, o in split(sheet, min_cells=200)), key=lambda p: p.width * p.height)
    a = np.asarray(star.getchannel('A')) > 128
    width = a.sum(1)
    top = int(np.argmax(width > 0.12 * width.max()))          # the thread is a few px wide; the star's point is not
    star = star.crop((0, top + 3, star.width, star.height))        # (just below where the thread meets the point)
    return star.crop(star.getchannel('A').getbbox())
