# Split the multi-piece sheets into their pieces (after cut_all.sh's keying):
#   felt drifts -> cut/felt_drift_0..2 (top to bottom), cotton -> cut/cotton_0..7 (small to large,
#   from the soft key, with a wide margin so the wisps stay), props -> cut/prop_*.
from PIL import Image
from comps import split

ps = sorted(split(Image.open('cut/u07_felt_drifts.png')), key=lambda t: t[1][1])
for i, (p, o) in enumerate(ps):
    p.save('cut/felt_drift_%d.png' % i)

soft = Image.open('cut/u08_cotton_soft.png')
ps = sorted(split(soft, min_cells=150), key=lambda t: t[0].width * t[0].height)
for i, (p, (ox, oy)) in enumerate(ps):
    m = 26
    soft.crop((max(0, ox - m), max(0, oy - m), min(soft.width, ox + p.width + m), min(soft.height, oy + p.height + m))).save('cut/cotton_%d.png' % i)

info = [(p, o, p.height / p.width) for p, o in split(Image.open('cut/u09_props.png'))]
lamp = max(info, key=lambda t: t[2]); fence = min(info, key=lambda t: t[2])
rest = [t for t in info if t is not lamp and t is not fence]
bench = max(rest, key=lambda t: t[0].width * t[0].height)
gifts = sorted([t for t in rest if t is not bench], key=lambda t: (t[1][1] > 250, t[1][0]))
lamp[0].save('cut/prop_lamp.png'); fence[0].save('cut/prop_fence.png'); bench[0].save('cut/prop_bench.png')
for n, t in zip(['red', 'green', 'gold'], gifts):
    t[0].save('cut/prop_gift_%s.png' % n)
print('split: drifts, cotton, props')
