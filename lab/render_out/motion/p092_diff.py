# -*- coding: utf-8 -*-
# E11c：P092 两圈 13 个时间点逐点差（定稿 .rg / .rg.r2 对代码 ::after 两圈）。用法：python3 p092_diff.py [输出.json]
import sys, json
sys.argv=[sys.argv[0]]+sys.argv[1:]
import build_motion as B
it=B.ITEMS['P092']; N=12
ts=sorted(set([it['dur']*i/N for i in range(N+1)]+[t*1000 for t in it['times']]))
d=B.design_dump('P092',ts); c=B.code_dump('P092',ts)
rows=[]; worst=0
for a,b in zip(d,c):
    t=a['t']; dv=a['v']; cv=b['v']; r={'t':t}
    for name,dk,ck in [('halo','halo','out_halo'),('ring1','ring1','out_ring'),('ring2','ring2','out_ring2'),('warn_ring1','ring1','warn_ring'),('warn_ring2','ring2','warn_ring2')]:
        x=dv[dk]; y=cv.get(ck)
        if y is None: r[name]=(x,None,None); worst=max(worst,9); continue
        e=max(abs(x['op']-y['op']),abs(x['sc']-y['sc'])); r[name]=(x,y,round(e,3)); worst=max(worst,e)
    rows.append(r)
json.dump({'rows':rows,'worst':worst},open(sys.argv[1] if len(sys.argv)>1 else '/tmp/p092.json','w'),ensure_ascii=False)
print('worst',round(worst,3))
for r in rows:
    print('%6.0fms'%r['t'],' '.join('%s=%s'%(k,('缺' if r[k][1] is None else r[k][2])) for k in ['halo','ring1','ring2','warn_ring1','warn_ring2']))
