# Split the departure sheets (after key.py): the town houses -> cut/house_0..3 (left to right: red
# brick, mustard gable, blue mansard, cream step-gable), the platform props -> cut/dprop_*.
from PIL import Image
from comps import split

for i, (p, o) in enumerate(split(Image.open('cut/u11_houses.png'))):
    p.save('cut/house_%d.png' % i)
names = ['trolley', 'postbox', 'xmas_tree', 'parcels', 'clock']
for n, (p, o) in zip(names, split(Image.open('cut/u13_depart_props.png'))):
    p.save('cut/dprop_%s.png' % n)
print('split: houses, departure props')
