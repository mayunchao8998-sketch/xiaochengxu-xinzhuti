# -*- coding: utf-8 -*-
from gen import *
X='''.stage{position:relative;border-radius:20px;padding:22px 24px 26px;margin:0 40px 28px;overflow:hidden;isolation:isolate;background:linear-gradient(165deg,#F2F0EC 0%,#EAE7E2 58%,#E3DFD8 100%)}
.stage>*{position:relative}.stage h2{font-size:20px;font-weight:700;margin-bottom:16px}
.cells{display:flex;flex-wrap:wrap;gap:18px 20px}.cell{width:280px}.cell .l{font-size:13px;font-weight:700;color:#3D3A35;margin-bottom:6px}
.tabm{position:relative!important;left:0!important;right:0!important;bottom:0!important;width:280px;height:54px}
.sk{height:12px;border-radius:6px;background:var(--line);animation:none}
.sheetm{position:relative;width:280px;height:250px;overflow:hidden;border-radius:14px;background:rgba(40,32,24,.42)}.sheetm .sheet{position:absolute}
body{padding-top:30px}'''
def cell(l,h):return '<div class="cell"><div class="l">%s</div>%s</div>'%(l,h)
def mt(mod=''):
    items=[('▦','现货'),('✎','提计划'),('☰','我的')]
    h='<div class="tab g1 tabm">'
    for i,(ic,t) in enumerate(items):
        on=' on' if i==1 else ''
        st=''
        extra=''
        if i==1 and mod=='press':st=';background:rgba(120,110,96,.20)'
        if i==1 and mod=='sub':extra='<span style="position:absolute;bottom:3px;left:20%;right:20%;height:3px;border-radius:2px;background:var(--in)"></span>'
        bd=''
        if i==1 and mod=='num':bd='<em>8</em>'
        if i==1 and mod=='err':bd='<em class="e">!</em>'
        if i==1 and mod=='unk':bd='<em class="u">?</em>'
        if i==1 and mod=='load':bd='<em style="background:var(--line);color:transparent">·</em>'
        h+='<div class="%s" style="%s"><u>%s</u>%s%s%s</div>'%(on.strip(),st,ic,t,bd,extra)
    return h+'</div>'
def li(extra='',body=None,rowstyle=''):
    body=body or '<span class="v" style="font-weight:600">晋城某某商贸 · JH-0915</span><span class="chip warn">待审批</span>'
    return '<div class="grp" style="%s"><div class="row" style="min-height:52px;%s">%s</div></div>'%(extra,rowstyle,body)
def fr(cls='',v='6.200',ph=False,unit='吨',extra=''):
    return '<div class="grp"><div class="row %s" style="min-height:50px">%s<span class="k" style="width:60px">吨数</span><span class="v %s">%s</span><span class="unit">%s</span></div>%s</div>'%(cls,'',('ph2' if ph else ''),v,unit,extra)
def comps(lite):
    c='lite' if lite else ''
    s='<div class="stage %s"><h2>导航 / 标签栏（G1）</h2><div class="cells">'%c
    for l,m in [('选中',''),('按下','press'),('角标数字','num'),('加载','load'),('错误','err'),('提交中','sub'),('结果未明','unk')]:s+=cell(l,mt(m).replace('class="tab g1','class="tab g1'))
    s+=cell('空（无角标）',mt('')) +'</div></div>'
    s+='<div class="stage %s"><h2>卡片 / 列表项（G3）</h2><div class="cells">'%c
    sk='<div style="flex:1"><div class="sk" style="width:60%%;margin-bottom:8px"></div><div class="sk" style="width:35%%"></div></div>'
    cells=[('默认',li()),('按下',li('background:rgba(255,255,255,.75)')),('选中',li('box-shadow:inset 0 1px 0 #fff,0 6px 16px rgba(40,44,48,.18)',None).replace('待审批</span>','待审批</span><span style="color:var(--in);margin-left:8px;font-weight:700">✓</span>')),('禁用',li('opacity:.38')),
     ('加载',li('',sk)),('空','<div class="grp"><div class="row" style="min-height:52px;justify-content:center;color:var(--ink3)">暂无单据</div></div>'),
     ('错误',li('',' <span class="v" style="color:var(--out);font-weight:500">读取失败</span><span style="color:var(--ink-g);font-weight:600">重试</span>')),
     ('提交中',li('',None).replace('待审批','提交中')),('成功',li('',None).replace('chip warn">待审批','chip in">已提交')),('结果未明',li('',None).replace('chip warn">待审批','chip warn">结果待确认'))]
    for l,h in cells:s+=cell(l,h)
    s+='</div></div><div class="stage %s"><h2>表单控件（G3）</h2><div class="cells">'%c
    forms=[('默认',fr()),('按下','<div class="grp" style="background:rgba(255,255,255,.78)"><div class="row" style="min-height:50px"><span class="k" style="width:60px">吨数</span><span class="v">6.200</span><span class="unit">吨</span></div></div>'),
      ('选中（聚焦）',fr('focus')),('禁用',fr('dis')),('加载','<div class="grp"><div class="row" style="min-height:50px"><span class="k" style="width:60px">吨数</span><div class="sk" style="width:90px"></div></div></div>'),
      ('空',fr('',' 请输入',True)),('错误','<div class="grp"><div class="row err" style="min-height:50px"><span class="k" style="width:60px">吨数</span><span class="v ph2">请输入</span><span class="a">缺吨数</span><span class="unit">吨</span></div></div>'),
      ('提交中','<div class="grp" style="opacity:.6"><div class="row" style="min-height:50px"><span class="k" style="width:60px">吨数</span><span class="v">6.200</span><span class="unit">提交中</span></div></div>'),
      ('成功','<div class="grp"><div class="row" style="min-height:50px"><span class="k" style="width:60px">吨数</span><span class="v">6.200</span><span class="unit">吨</span><span style="color:var(--in);font-weight:700;margin-left:8px">✓</span></div></div>'),
      ('结果未明','<div class="grp"><div class="row" style="min-height:50px;background:var(--warnbg)"><span class="k" style="width:60px">吨数</span><span class="v">6.200</span><span class="chip warn">结果待确认</span></div></div>')]
    for l,h in forms:s+=cell(l,h)
    s+='</div></div><div class="stage %s"><h2>状态条（吸顶）</h2><div class="cells">'%c
    for l,k,t,a in [('提示','','有 3 项待办','查看'),('加载','','正在更新','…'),('错误','er','读取失败','重试'),('成功','ok','已提交','' ),('结果未明','un','结果待确认','查看最新状态')]:
        s+=cell(l,'<div class="sbar %s"><span>%s</span><a>%s</a></div>'%(k,t,a))
    s+='</div></div><div class="stage %s"><h2>弹层（玻璃）</h2><div class="cells">'%c
    def sh(body,btn,top=''):
        return '<div class="sheetm"><div class="sheet" style="top:30px"><div class="sh-hd g2" style="height:44px;font-size:15px">选择规格<i style="top:0;height:44px;line-height:44px">✕</i></div><div style="padding:12px 14px">%s<div style="margin-top:10px;display:flex;gap:8px">%s</div></div></div></div>'%(body,btn)
    rows='<div class="grp"><div class="row" style="min-height:42px">HRB400E Φ18</div><div class="row" style="min-height:42px">HRB400E Φ20</div></div>'
    s+=cell('默认',sh(rows,'<div class="btn" style="flex:1;height:42px;font-size:15px">确定</div>'))
    s+=cell('提交中',sh(rows,'<div class="btn dis" style="flex:1;height:42px;font-size:15px">提交中</div>'))
    s+=cell('结果未明',sh('<div class="sbar un" style="height:60px;font-size:14px;flex-direction:column;align-items:flex-start;justify-content:center">结果待确认</div>','<div class="btn line" style="flex:1;height:42px;font-size:15px">查看最新状态</div><div class="btn line" style="width:70px;height:42px;font-size:15px;padding:0">关闭</div>'))
    s+=cell('错误',sh('<div class="sbar er" style="height:44px">读取失败<a>重试</a></div>','<div class="btn dis" style="flex:1;height:42px;font-size:15px">确定</div>'))
    s+=cell('空',sh('<div style="height:70px;display:flex;align-items:center;justify-content:center;color:var(--ink3)">暂无可选项</div>','<div class="btn dis" style="flex:1;height:42px;font-size:15px">确定</div>'))
    s+=cell('成功',sh('<div style="height:70px;display:flex;align-items:center;justify-content:center;color:var(--in);font-weight:700;font-size:16px">✓ 已完成</div>',''))
    return s+'</div></div>'
page('02-组件关键状态.html',comps(0)+'<div style="height:10px"></div>'+'<div style="margin:0 40px 12px;font-size:15px;font-weight:700">.lite 降级态</div>'+comps(1),X)

# ── 01 tokens ──
def sw(n,h,u,txt='#1F1E1D',ln=''):return '<div style="width:170px"><div style="height:56px;border-radius:10px;background:%s;box-shadow:inset 0 0 0 1px rgba(0,0,0,.08);display:flex;align-items:flex-end;padding:6px 8px;font-size:12px;font-weight:600;color:%s">%s</div><div style="font-size:12px;margin-top:4px;font-weight:700">%s</div><div style="font-size:11px;color:#6B655B">%s</div></div>'%(h,txt,h,n,u)
colors=[('--bg','#F3F0EA','页面底（沿用现行，不改）'),('--glass','白 30→18%','内容玻璃 G3'),('--slate','#5C646B','着色顶块','#fff'),('--chip','灰 10%','标签胶囊'),('--ink','#25272A','主文字','#fff'),('--ink3','#5F6368','二级文字','#fff'),
 ('--in-fill','#6F8C7B','灰绿·填充'),('--in','#3E5A4A','灰绿·文字','#fff'),('--btn','#5A7064→#46594E','按钮','#fff'),('--out','#8F4F43','灰红·文字','#fff'),('--outf','#A5675A','灰红·填充','#fff'),('--outs','#C08A80','灰红·柔'),
 ('--direct','#5A6679','进行中','#fff'),('--warnfg','#7A6540','警示·文字','#fff'),('--warnbg','赭灰 18%','警示·底'),('--line','灰 12%','发丝线')]
cs=''.join(sw(*c[:3],txt=(c[3] if len(c)>3 else '#1F1E1D')) for c in colors)
type_=''.join('<div style="display:flex;align-items:baseline;gap:16px;padding:5px 0;border-bottom:1px solid #EBE6DD"><span style="width:60px;font-size:12px;color:#6B655B">%s</span><span style="font-size:%spx;font-weight:%s">山晋国贸 6.200 吨</span></div>'%(a,b,c) for a,b,c in [('56rpx 数字',28,700),('40rpx 页标题',20,700),('34rpx 小标题',17,600),('30rpx 正文',15,500),('26rpx 小字',13,400),('24rpx 注释',12,400),('20rpx 角标',10,500)])
sp=''.join('<div style="display:flex;align-items:center;gap:10px;font-size:12px"><span style="width:40px">%s</span><div style="height:12px;width:%spx;background:var(--in-fill);border-radius:2px"></div></div>'%(a,b) for a,b in [('8',4),('16',8),('24',12),('32',16),('48',24)])
rd=''.join('<div style="text-align:center;font-size:12px"><div style="width:70px;height:48px;background:linear-gradient(180deg,rgba(255,255,255,.7),rgba(255,255,255,.35));border:1px solid #fff;border-radius:%spx;margin-bottom:4px"></div>%s</div>'%(a,b) for a,b in [(6,'12 输入'),(12,'24 卡'),(22,'44 弹层'),(24,'胶囊')])
def mat(cls,lite=''):
    return '<div class="stage %s" style="margin:0;padding:18px;width:300px;height:262px"><div style="position:absolute;z-index:-1;left:26px;top:60px;width:120px;height:70px;border-radius:14px;background:#5C646B"></div><div style="position:absolute;z-index:-1;right:30px;top:120px;width:110px;height:80px;border-radius:14px;background:#6F8C7B;opacity:.45"></div><div style="position:absolute;z-index:-1;left:60px;top:176px;width:170px;height:30px;border-radius:12px;background:#43464A;opacity:.55"></div><div style="font-weight:700;margin-bottom:10px;font-size:13px">%s</div><div class="g1" style="height:46px;border-radius:23px;margin-bottom:8px;display:flex;align-items:center;padding:0 16px;font-size:13px">G1 导航</div><div class="g2" style="height:40px;border-radius:20px;margin-bottom:8px;display:flex;align-items:center;padding:0 16px;font-size:13px">G2 浮层 / 工具条 / 胶囊</div><div class="brand" style="padding:8px 14px;font-size:13px;margin-bottom:8px">品牌块（着色玻璃）</div><div class="grp" style="padding:10px 14px;font-size:13px">G3 内容玻璃 · 卡片 / 表单</div></div>'%(lite,'正常' if not lite else '.lite')
body='''<div style="padding:30px 40px;display:grid;grid-template-columns:1fr 1fr;gap:28px 50px;width:1500px">
<div style="grid-column:1/3"><h2 style="font-size:20px;margin-bottom:12px">色彩 token（浅色；深色标「下期」，本版未实现）</h2><div style="display:flex;flex-wrap:wrap;gap:14px">%s</div></div>
<div><h2 style="font-size:20px;margin-bottom:8px">字阶</h2>%s</div>
<div><h2 style="font-size:20px;margin-bottom:8px">间距 / 圆角 / 点击区</h2><div style="display:flex;flex-direction:column;gap:8px;margin-bottom:16px">%s</div><div style="display:flex;gap:16px;margin-bottom:16px">%s</div><div style="font-size:13px;font-weight:600">最小点击区 88rpx（44px）· 闻喜库主按钮 ≥104rpx · 正文 ≥32rpx</div></div>
<div style="grid-column:1/3"><h2 style="font-size:20px;margin-bottom:8px">对比度自检（文字色 对 底渐变两端 #F3F0EA / #E3DFD8）</h2><div style="font-size:13px;line-height:1.9;font-weight:600">主字 #25272A 13.2 / 11.3 · 二级 #43464A 8.3 / 7.1 · 三级 #5F6368 5.3 / 4.6 · 灰绿字 #3E5A4A 6.7 / 5.7 · 灰红字 #8F4F43 5.5 / 4.7 · 警示字 #7A6540 4.9 / 4.2 · 进行中 #5A6679 5.1 / 4.4 · 占位 #80848A 3.3 / 2.8（仅占位、禁用）<br>文字多数落在玻璃或白色高亮行上，对比高于上列；警示字、进行中字落在渐变最深端时低于 4.5，只用于玻璃胶囊内。</div></div>
<div style="grid-column:1/3"><h2 style="font-size:20px;margin-bottom:12px">材质 G1 / G2 / G3 / S0</h2><div style="display:flex;gap:30px">%s%s<div style="font-size:13px;line-height:1.85;font-weight:600;width:640px">做法依据（Apple Liquid Glass / HIG Materials；Microsoft Fluent Acrylic）：玻璃靠边光、背后内容、模糊加饱和、噪点、大而淡的投影来显透，不靠填充，也不靠背景色块。<br>① 边光：顶沿、左沿 1px 白线 .85→0 渐隐，底沿内侧 1px rgba(50,56,62,.10)<br>② 填充：G3 白 .30→.18 · G2 .36→.24 · G1 .40→.28 · 弹层 .44→.32；可读性靠 600 字重与文字对比<br>③ 背后有东西：导航与页签浮在内容上，滚过时被模糊透出（04 第 6 帧）；着色顶块、印章压在玻璃边缘<br>④ 背景模糊 22–28px · saturate 1.7（G1 26 · G2 24 · G3 22 · 弹层 28 · 着色块 24）<br>⑤ 噪点：feTurbulence 约 2–3%% （小程序用 120×120 平铺 PNG 近似）<br>⑥ 投影：y 8–14 · blur 24–36 · 黑 7–12%% ，≤1 层，无硬黑边<br>⑦ 着色玻璃：slate #5C646B .78→.58 + 同款边光与噪点，不用实色<br>S0 页面底：现行渐变，不加任何色块<br>.lite：G1/G2/G3/着色块全部不透明，去阴影、噪点、边光；backdrop-filter 在 iOS 有效，安卓部分机型无效或卡顿，故照旧降级</div></div></div>
</div>'''%(cs,type_,sp,rd,mat(''),mat('lite','lite'))
page('01-tokens.html',body,X)
