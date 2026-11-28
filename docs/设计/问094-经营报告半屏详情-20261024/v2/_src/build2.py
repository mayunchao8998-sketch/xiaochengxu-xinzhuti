# -*- coding: utf-8 -*-
import sys, os, json
from sheets2 import *
from home2 import home_html
H = os.path.join(OUT2, '_src', 'html')
FR = [('正常', 'ok', False, False), ('lite', 'ok', True, False), ('失败', 'fail', False, False), ('额度用尽', 'quota', False, False), ('展开', 'ok', False, True)]
def one(S, tag, state, lite, exp, period='本周', unit=None, D=None, name=None):
    D = D or D0
    home = home_html(D, period, bool(unit))
    html = page_html(S, state, lite, exp, period, unit, False, home, '')
    base = name or ('%s-%s-%s' % (S['id'], S['name'], tag))
    hp = os.path.join(H, base + '.html')
    with io.open(hp, 'w', encoding='utf-8') as f: f.write(html)
    h = dump_attr(hp)
    shoot2(hp, os.path.join(OUT2, base + '.png'))
    return base, h
if __name__ == '__main__':
    only = sys.argv[1:] 
    res = {}
    for S in all_sheets():
        if only and S['id'] not in only: continue
        for tag, st, lt, ex in FR:
            b, h = one(S, tag, st, lt, ex)
            res[b] = h; print(b, h, flush=True)
    json.dump(res, io.open(os.path.join(H, 'h_%s.json' % ('_'.join(only) or 'all')), 'w', encoding='utf-8'), ensure_ascii=False)
