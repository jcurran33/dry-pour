# contact sheet of every proof pour's final cup, labelled with its score
import json, sys, re
from PIL import Image, ImageDraw, ImageFont
src, res, out = sys.argv[1:4]
rows = {}
for line in open(res):
    m = re.match(r'(\S+) RESULT (.*)', line)
    if m: d = json.loads(m.group(2)); rows[(d['file'].split('/')[-1][:-5], m.group(1))] = d
tags = ['det1','det2','s1','s2','s3','s4','s5','s6','s7','s8','ios','n2a','n2b','lenswide','lensnarrow','lenslearned','bench35','floor95','plain','blur2','drop30','fps15','turn90','turn270','shadow','delay200','wall25','wall40','room','nocam']
order = [(p, t) for p in ['heart', 'rosetta'] for t in tags] + [(p + '_sensors_only', t) for p in ['heart', 'rosetta'] for t in ['s1','s2','s3','s4']] + [(k, 'c') for k in ['ctl_heart_never_lowered','ctl_heart_no_lift_and_cut','ctl_heart_paused_7s_tipped_back_30','ctl_heart_paused_7s_upright','ctl_rosetta_no_wiggle']]
lab = {'det1':'as shown','det2':'repeated','ios':'iPhone signs','n2a':'2x shake, seed 11','n2b':'2x shake, seed 12','lenswide':'lens 10% wider','lensnarrow':'lens 12% narrower','lenslearned':'second pour','bench35':'bench 35 cm below','floor95':'floor 95 cm below','plain':'plain surface','blur2':'2x motion blur','drop30':'30% frames lost','fps15':'camera at 15 fps','turn90':'pictures turned 90','turn270':'pictures turned 270','shadow':'phone shadow in view','delay200':'camera 0.2 s late','wall25':'leaning start, wall 25 cm','wall40':'upright start, wall 40 cm','room':'wall, bench edge, clutter','nocam':'camera off','c':''}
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
