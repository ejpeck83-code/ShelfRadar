# Where the climb's set pieces stand on the line (route cm, src/world/route.js): shared by climb.py
# (the layout) and export_theatre.py (the gaps, the tunnel).
PLUNGE = (2734, 2782)      # over the edge: the sloped trestle down into the gorge (the ground is cut away)
TUNNEL = (2290, 2360)      # the tunnel: the entry and exit portals' openings
PX_PER_CM = 8 / 0.4677     # frame px per route cm at the track's depth

# the route's rail profile (a port of src/world/route.js gradeAt / railTop) for laying out against it
R = {'START': 60, 'CLIMB': 1650, 'CREST': 2700, 'EDGE': 2730, 'BOTTOM': 2955, 'ICE_END': 3700, 'TUNDRA': 3720, 'CITY': 4720, 'STOP': 5020}
GRADE = [(-2000, 50, 0), (300, 50, 0), (900, 56, 0.012), (1550, 62, 0), (1650, 64, 0.04), (2660, 222, 0.13), (2700, 228, 0),
         (2730, 228, 0), (2900, 48, -0.9), (2960, 40, 0), (3700, 40, 0), (3840, 50, 0.05), (4040, 54, 0), (9000, 54, 0)]


def grade_at(r):
    if r <= GRADE[0][0]:
        return GRADE[0][1]
    for a, b in zip(GRADE, GRADE[1:]):
        if r > b[0]:
            continue
        dx = b[0] - a[0]; t = (r - a[0]) / dx; t2 = t * t; t3 = t2 * t
        return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * a[2] * dx + (-2 * t3 + 3 * t2) * b[1] + (t3 - t2) * b[2] * dx
    return GRADE[-1][1]


def rail_top(r):
    return (grade_at(r) - 50) * 0.6
