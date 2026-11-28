# -*- coding: utf-8 -*-
# 计算后样式对账：落地帧（__before，真 wxss）对定稿目标帧（__B，kover 覆盖）。比背景图、背景色、阴影、字色、描边、不透明度。
import io, json, os, re, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S = R + '/_tmp/' + (sys.argv[1] if len(sys.argv) > 1 else 's3')
if os.path.exists(S + '/meta.json'): meta = json.load(io.open(S + '/meta.json', encoding='utf-8'))['meta']
else: meta = [{'id': f[:-len('__before.png.css.json')], 'name': ''} for f in sorted(os.listdir(S)) if f.endswith('__before.png.css.json')]
def n(x): return re.sub(r'\s+', '', re.sub(r'(\d+\.\d{2})\d+', r'\1', x or ''))
bad = 0; tot = 0
for m in meta:
    f = S + '/' + m['id']
    try:
        a = json.load(io.open(f + '__before.png.css.json', encoding='utf-8')); b = json.load(io.open(f + '__B.png.css.json', encoding='utf-8'))
    except Exception as e:
        print('缺', m['id']); continue
    for i, (x, y) in enumerate(zip(a, b)):
        tot += 1
        d = [k for k in ('bi', 'bc', 'bs', 'co', 'bt', 'op') if n(x[k]) != n(y[k])]
        if d:
            bad += 1; print(m['id'], m['name'], x['cls'], '差:', ','.join(d))
            for k in d: print('   落地', k, x[k][:230]); print('   目标', k, y[k][:230])
print('共', tot, '控件，不一致', bad)
