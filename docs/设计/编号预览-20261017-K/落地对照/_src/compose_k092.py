import json, os, sys
from PIL import Image
D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D); import ktag
R = os.path.dirname(D); S = R + '/_tmp/s5'
for lite in (False, True):
    sfx = '-lite' if lite else ''; cols = []; recs = []
    for v, nm in (('before', '改前'), ('B', '青瓷')):
        im = Image.open(f'{S}/K09-2{sfx}__{v}.png').convert('RGB'); rj = json.load(open(f'{S}/K09-2{sfx}__before.png.json'))
        k = rj['#k'][0]; im = im.crop((0, 0, 750, k[1] + k[3] + 24)); o, r = ktag.wrap(im, f'K09-2 主档｜选中档｜次档｜已勾｜未勾 {nm}' + (' lite' if lite else ''), [rj['[data-k]'][0]], 'K09-2'); cols.append(o); recs.append(r)
    o = Image.new('RGB', (cols[0].width * 2 + 20, cols[0].height), (255, 255, 255)); o.paste(cols[0], (0, 0)); o.paste(cols[1], (cols[0].width + 20, 0))
    fn = f'K09-2-主档选中次档已勾未勾对比条{sfx}.png'; o.save(f'{R}/{fn}'); ktag.log(fn, recs[0], dict(recs[1], off=cols[0].width + 20)); print(fn, o.size)
