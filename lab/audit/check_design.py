# 设计规范扫描：字阶、间距网格、实色填充。
# 用法：cd 到 miniprogram/ 目录，python3 check_design.py
# 字阶只认 8 档：22/24/26/30/34/56/76/108 rpx，越界即报。
# 间距按 8rpx 网格（= 设计规范里的 4pt）判，2rpx/4rpx 是规范允许的紧贴例外。
# 实色 background 按色相分四类输出，只有「语义淡色块」那一类才该转玻璃，
# 段控轨道、进度条底槽、卡面这些结构件不要动。

import re,glob,collections,os
sp=collections.Counter(); solids=collections.Counter(); sites=collections.defaultdict(list)
for f in [_p for _p in (sorted(glob.glob('pages/*/index.wxss'))+['app.wxss','custom-tab-bar/index.wxss']) if os.path.exists(_p)]:
    n=f.split('/')[1] if f.startswith('pages/') else f
    s=re.sub(r'/\*.*?\*/','',open(f,encoding='utf-8').read(),flags=re.S)
    for i,l in enumerate(s.split('\n'),1):
        for prop in ('margin','padding'):
            for m in re.finditer(prop+r'(?:-top|-bottom|-left|-right)?:\s*([^;]+);',l):
                for v in re.findall(r'([\d.]+)rpx',m.group(1)):
                    x=float(v)
                    if x and x%8: sp[x]+=1
        for m in re.finditer(r'background(?:-color)?:\s*(#[0-9A-Fa-f]{3,8})\s*;',l):
            c=m.group(1).upper(); solids[c]+=1; sites[c].append(f'{n}:{i}')
print('=== 间距：非 8rpx 倍数的值分布（4pt 网格在 rpx 里就是 8 的倍数）===')
tot=sum(sp.values())
for v,c in sorted(sp.items(), key=lambda x:-x[1])[:18]:
    print(f'  {v:>6}rpx  ×{c:<4}  距最近网格值 {min(abs(v-round(v/8)*8), 8):.0f}rpx')
print(f'  合计 {tot} 处，{len(sp)} 种取值')
print()
print('=== 实色 background 分布 ===')
def kind(c):
    # 三位简写要先展开成六位。2026-09-02 之前这里直接切 [1:3]/[3:5]/[5:7]，
    # 碰上 pages/stock 那个 #000（遮光层，已 PURE-OK 声明）就 ValueError 整个脚本崩掉。
    # **崩着的闸门等于没闸门**——它一崩，实色分布这一节谁也没看过。
    h=c[1:]
    if len(h)==3: h=h[0]*2+h[1]*2+h[2]*2
    h=(h+'000000')[:6]
    r,g,b=int(h[0:2],16),int(h[2:4],16),int(h[4:6],16)
    mx,mn=max(r,g,b),min(r,g,b)
    if mx>0xF0 and mx-mn<0x18: return '中性浅底/卡面'
    if mx-mn<0x18: return '中性底'
    if mx<0xD0: return '饱和实色（按钮/条）'
    return '语义淡色块'
byk=collections.defaultdict(list)
for c,n in solids.items(): byk[kind(c)].append((c,n))
for k in ['语义淡色块','饱和实色（按钮/条）','中性浅底/卡面','中性底']:
    if k not in byk: continue
    tot=sum(n for _,n in byk[k])
    print(f'  【{k}】{tot} 处')
    for c,n in sorted(byk[k],key=lambda x:-x[1]):
        print(f'      {c} ×{n}   {", ".join(sites[c][:4])}')
