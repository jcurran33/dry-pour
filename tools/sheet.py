# contact sheet of every proof pour's final cup, labelled with its score
import json, sys, re
from PIL import Image, ImageDraw, ImageFont
src, res, out = sys.argv[1:4]
rows = {}
for line in open(res):
    m = re.match(r'(\S+) RESULT (.*)', line)
    if m: d = json.loads(m.group(2)); rows[(d['file'].split('/')[-1][:-5], m.group(1))] = d
tags = ['det1','det2','s1','s2','s3','s4','s5','s6','s7','s8','ios','n2a','n2b','sway2','lenswide','lensnarrow','drop30','fps15','nocam']
order = [(p, t) for p in ['heart', 'rosetta'] for t in tags] + [(p + '_sensors_only', t) for p in ['heart', 'rosetta'] for t in ['s1','s2','s3','s4']] + [(k, 'c') for k in ['ctl_heart_never_lowered','ctl_heart_no_lift_and_cut','ctl_rosetta_no_wiggle']]
lab = {'det1':'as shown','det2':'repeated','ios':'iPhone signs','n2a':'2x shake, seed 11','n2b':'2x shake, seed 12','sway2':'head sways 2x','lenswide':'lens 15% wider','lensnarrow':'lens 10% narrower','drop30':'30% frames lost','fps15':'camera at 15 fps','nocam':'camera off','c':''}
W, H, cols = 250, 250, 7
n = len(order); R = (n + cols - 1) // cols
im = Image.new('RGB', (W * cols, H * R), (10, 34, 40)); dr = ImageDraw.Draw(im)
try: f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 15); f2 = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 12)
except Exception: f = f2 = ImageFont.load_default()
for i, (k, t) in enumerate(order):
    x, y = (i % cols) * W, (i // cols) * H
    try: c = Image.open(f'{src}/{k}_{t}_end.png').crop((20, 20, 290, 240)).resize((250, 204)); im.paste(c, (x, y + 44))
    except Exception as e: print('missing', k, t)
    d = rows.get((k, t), {})
    name = k.replace('ctl_', '').replace('_', ' ') if t == 'c' else k.replace('_sensors_only', ', sensors only') + ' · ' + lab.get(t, 'seed ' + t[1:])
    dr.text((x + 8, y + 6), name[:34], fill=(246, 238, 223), font=f2)
    dr.text((x + 8, y + 22), (str(d.get('score')) + ' / 100') if d.get('score') is not None else 'no pour', fill=(255, 178, 64), font=f)
im.save(out); print('saved', out, im.size)
