# -*- coding: utf-8 -*-
# E13 统一搜索 / E14 通知 预览（乙组，审核 10-05 派）
src=open('p7.py',encoding='utf-8').read().split('# ---- 2')[0].split('\n')
ns={}
exec('\n'.join(l for l in src if not l.startswith('out(')),ns)
globals().update({k:v for k,v in ns.items() if not k.startswith('__')})
CSS8='''<style>
.sbar{display:flex;align-items:center;gap:8px;height:40px;margin:6px 12px 0;padding:0 12px;border-radius:20px;background:linear-gradient(180deg,rgba(255,255,255,.66),rgba(255,255,255,.42));border:1px solid rgba(255,255,255,.75);box-shadow:inset 0 1px 0 #fff,0 4px 14px rgba(60,66,72,.08);font-size:14px;color:#8A8D92;backdrop-filter:blur(24px)}
.mg{width:13px;height:13px;border:2px solid #6B7076;border-radius:50%;position:relative;flex:none}.mg:after{content:"";position:absolute;width:2px;height:6px;background:#6B7076;right:-4px;bottom:-5px;transform:rotate(-45deg);border-radius:1px}
.sbar .v{color:#25272A;flex:1}.sbar .cur{display:inline-block;width:1.5px;height:17px;background:#5D656C;vertical-align:-3px;margin-left:1px}
.sbar .x{width:16px;height:16px;border-radius:8px;background:rgba(95,99,104,.35);color:#fff;font-size:11px;line-height:16px;text-align:center;flex:none}
.sbar .cn{color:#43464A;font-size:14px;flex:none}
.sh{display:flex;align-items:center;gap:8px;padding:6px 12px 0}.sh .sbar{flex:1;margin:0}.sh .cn{color:#43464A;font-size:14px}
.tp{display:inline-flex;padding:2px 7px;border-radius:8px;font-size:11px;color:#43464A;background:rgba(95,99,104,.14);margin-right:6px;font-weight:400;flex:none}
.sr{display:flex;align-items:center;padding:10px 4px;border-bottom:.5px solid rgba(60,66,72,.12)}.sr:last-child{border:0}
.sr .a{flex:1;min-width:0}.sr .t1{display:flex;align-items:center;font-size:14px;font-weight:600}.sr .t2{font-size:12px;color:#5F6368;margin-top:4px}
.sr .pill{margin-left:8px;flex:none}.hl{background:rgba(214,196,160,.55);border-radius:3px;padding:0 1px}
.sk8{height:12px;border-radius:6px;background:rgba(95,99,104,.14);margin:10px 4px}
.emp{text-align:center;padding-top:96px}.emp .ic{width:64px;height:64px;margin:0 auto 14px;border-radius:32px;background:rgba(95,99,104,.10);display:flex;align-items:center;justify-content:center}
.emp .ic .mg{width:20px;height:20px;border-width:3px}.emp .ic .mg:after{width:3px;height:9px;right:-6px;bottom:-7px;background:#6B7076}
.emp .tt{font-size:15px;font-weight:600;color:#43464A}
.nr{display:flex;align-items:center;padding:11px 4px;border-bottom:.5px solid rgba(60,66,72,.12)}.nr:last-child{border:0}
.nr .dt{width:8px;height:8px;border-radius:4px;margin:0 10px 0 4px;flex:none}.nr .dt.u{background:#8F4F43}
.nr .a{flex:1;min-width:0}.nr .t1{font-size:14px}.nr.un .t1{font-weight:600}.nr .t2{font-size:12px;color:#5F6368;margin-top:4px}
.nr .pill{margin-left:8px;flex:none}.nr.rd .t1{color:#43464A}
.pill.u{color:#5F6368;background:rgba(95,99,104,.14)}
.bd{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#8F4F43;color:#fff;font-size:11px;font-weight:600;box-sizing:border-box}
.tb div{position:relative}.tb .bdg{position:absolute;top:-2px;left:calc(50% + 6px)}
.tb .bdg.d{min-width:10px;height:10px;padding:0;border-radius:5px;top:0;left:calc(50% + 8px)}
.lite2 .glass,.lite2 .sbar,.lite2 .tb{background:#FFFFFF!important;backdrop-filter:none!important;box-shadow:none!important;border:1px solid #E4E2DC!important}
.lite2.ph{background:#FAFAF8!important}
.rowb{display:flex;align-items:center;min-height:50px;padding:0 4px;font-size:14px}.rowb .a{flex:1;font-weight:600}.rowb .ar{color:#80848A;margin-left:8px}
.nc{display:flex;margin-top:5px}.nc div{width:96px;flex:none}.nc div:first-child{width:104px}.nc i{display:block;font-style:normal;font-size:11px;color:#8A8D92}.nc b{display:block;font-size:13px;font-weight:500;color:#43464A;margin-top:1px;white-space:nowrap}.t2x{font-size:12px;color:#5F6368;margin-top:4px}
</style>'''
def Q(title,inner,tab='',back=False,lite=False):
    h=ph(title,CSS7+CSS8+inner,tab,back)
    return h.replace('class=ph','class="ph lite2"',1) if lite else h
def sb(v=None,cur=False,cancel=False,x=False):
    body=('<span class=v>%s%s</span>'%(v,'<i class=cur></i>' if cur else '')) if v else '<span style="flex:1">单号 / 车号 / 客户 / 规格</span>'
    return '<div class=sbar><i class=mg></i>%s%s</div>'%(body,'<span class=x>×</span>' if x else '')
def head8(v=None,cur=True,x=False):
    return '<div class=sh>%s<span class=cn>取消</span></div>'%sb(v,cur,x=x)
def seg(on):
    return '<div class=seg style="margin:10px 12px 0">%s</div>'%''.join('<div class="%s">%s</div>'%('on' if t==on else '',t) for t in ['单号','车号','客户','规格'])
def hl(s,k): return s.replace(k,'<span class=hl>%s</span>'%k,1)
def srow(tp,t,sub,st,pc=''):
    return '<div class=sr><div class=a><div class=t1><span class=tp>%s</span>%s</div>%s</div><span class="pill %s">%s</span></div>'%(tp,t,NC(sub),pc,st)
def res(rows): return '<div class=glass style="margin:10px 12px 0;padding:2px 12px">%s</div>'%''.join(rows)
def stat(h='',seg_=None): return h

def NC(sub):
    import re as _r
    if not sub or sub.startswith('<div class=nc'): return sub
    ps=[p for p in sub.split('\u3000') if p]
    if len(ps)<2 and not any(('Φ' in p or p.endswith('吨')) for p in ps): return '<div class=t2x>%s</div>'%sub
    cells=[]
    for p in ps:
        t=_r.sub('<[^>]+>','',p)
        if 'Φ' in t: l='规格'
        elif t.endswith('吨'): l='吨数'; p=p[:-1].strip()
        elif '车' in t: l='车号'
        elif 'FAKE_客户' in t: l='客户'
        elif t.startswith('P2026'): l='原单'
        elif _r.match(r'\d\d-\d\d$',t): l='日期'
        else: l='类型'
        cells.append((l,p))
    return '<div class=nc>%s</div>'%''.join('<div><i>%s</i><b>%s</b></div>'%c for c in cells)
_uc=ucard
def ucard(): return _uc().replace('马某某','FAKE_用户').replace('150****3388','FAKE_手机号')
# ---------- 入口
def flow_pg(role):
    rows=''.join('<div class=row2 style="padding:10px 4px"><div class=a><div class=b>%s</div>%s</div></div>'%(a,NC(b)) for a,b in [('C20261003-0042','10-03　Φ20 × 9m　18.200 吨'),('C20261002-0039','10-02　Φ16 × 12m　32.500 吨'),('C20261001-0036','10-01　Φ12 × 12m　9.800 吨')])
    return Q('流水',sb()+'<div class=glass style="margin-top:10px">'+rows+'</div>',tab_img('流水'))
def myplan_pg():
    return Q('我的计划',sb()+'<div class=todo><div class=t1>P20261004-018<span class=pill>待业务经理确认</span></div>'+NC('Φ16 × 12m　32.500 吨')+'</div><div class=todo><div class=t1>P20261003-011<span class="pill g">已锁</span></div>'+NC('Φ20 × 9m　18.200 吨')+'</div>',tabbar(['现货','提计划','我的计划'],'我的计划'))
def tap_pg():
    return Q('流水',sb(),tab_img('流水')).replace('>单号 / 车号 / 客户 / 规格<','>单号 / 车号 / 客户 / 规格<')
def out8(title,meta,body,name,n,h): out(title,meta,body,name,n,h)
out('搜索 · 入口','搜索条放在「流水」页顶（领导、库管、物采、业务经理、运维）和客户的「我的计划」页顶；看板首屏、闻喜库不放。',G(cell('流水页顶 · 领导 / 库管 / 物采 / 业务经理 / 运维',flow_pg('x')),cell('我的计划页顶 · 客户',myplan_pg())),'搜索-1入口',2,860)
# ---------- 搜索页
P1=srow('计划',hl('P20261004-018','4-018'),'Φ16 × 12m　32.500 吨','出单中')
P2=srow('出库单',hl('C20261004-0042','4-004'),'FAKE_车8K236　18.200 吨','已出库','g')
P3=srow('申请',hl('R20261004-003','4-003'),'改单申请　P20261002-007','待审批')
S1=Q('搜索',head8('4-0',True,True)+seg('单号')+res([srow('计划',hl('P20261004-018','4-0'),'Φ16 × 12m　32.500 吨','出单中'),srow('出库单',hl('C20261004-0042','4-0'),'FAKE_车8K236　18.200 吨','已出库','g'),srow('申请',hl('R20261004-003','4-0'),'改单申请　P20261002-007','待审批'),srow('结算',hl('S20260930-006','4-0')if False else 'S20260930-006','FAKE_客户甲　41.000 吨','待回款')]))
S0=Q('搜索',head8(None,True)+seg('单号'))
S2=Q('搜索',head8('FAKE_车8K236',True,True)+seg('车号')+res([srow('出库单',hl('C20261004-0042','C20261004-0042'),hl('FAKE_车8K236','FAKE_车8K236')+'　18.200 吨','已出库','g'),srow('出库单',hl('C20260928-0031','C20260928-0031'),hl('FAKE_车8K236','FAKE_车8K236')+'　32.500 吨','已出库','g')]))
S3=Q('搜索',head8('客户甲',True,True)+seg('客户')+res([srow('计划','P20261004-018',hl('FAKE_客户甲','客户甲')+'　Φ16 × 12m','出单中'),srow('计划','P20260930-004',hl('FAKE_客户甲','客户甲')+'　Φ25 × 9m','待核库存','n'),srow('结算','S20260930-006',hl('FAKE_客户甲','客户甲')+'　41.000 吨','待回款')]))
S4=Q('搜索',head8('Φ16',True,True)+seg('规格')+res([srow('计划','P20261004-018','Φ16 × 12m　32.500 吨','出单中'),srow('出库单','C20261002-0039','Φ16 × 12m　32.500 吨','已出库','g'),srow('计划','P20260929-002','Φ16 × 9m　12.000 吨','已锁','n')]))
S5=Q('搜索',head8('P2026999',False,True)+seg('单号')+'<div class=emp><div class=ic><i class=mg></i></div><div class=tt>没有找到</div></div>')
S6=Q('搜索',head8('P2026',True,True)+seg('单号')+'<div class=glass style="margin:10px 12px 0;padding:6px 12px"><div class=sk8 style="width:62%"></div><div class=sk8 style="width:84%"></div><div class=sk8 style="width:48%"></div><div class=sk8 style="width:70%"></div></div>')
S7=Q('搜索',head8('4-0',True,True)+seg('单号')+res([srow('计划',hl('P20261004-018','4-0'),'Φ16 × 12m　32.500 吨','待业务经理确认'),srow('寄存',hl('U20261004-002','4-0'),'Φ20 × 9m　12.000 吨','已受理','g')]))
S8=Q('搜索',head8('4-0',True,True)+seg('单号')+res([srow('计划',hl('P20261004-018','4-0'),'Φ16 × 12m　32.500 吨','出单中'),srow('出库单',hl('C20261004-0042','4-0'),'FAKE_车8K236　18.200 吨','已出库','g'),srow('申请',hl('R20261004-003','4-0'),'改单申请　P20261002-007','待审批')]),lite=True)
out('搜索 · 搜索页','输入框、类别切换（单号/车号/客户/规格）、结果行（类型 · 单号 · 状态）、空结果。无权和不存在是同一个「没有找到」。客户只搜到本公司的计划和寄存。',G(cell('刚进入 · 键盘弹起',S0),cell('单号',S1),cell('车号',S2))+G(cell('客户名',S3),cell('规格',S4),cell('空结果 · 无权与不存在同一画面',S5))+G(cell('搜索中',S6),cell('客户视角 · 只本公司',S7),cell('.lite 降级',S8)),'搜索-2搜索页',3,2400)
# ---------- 通知
def nr(unread,t1,t2,st):
    pc={'待办':'','已办':'g','未知':'u'}[st]
    return '<div class="nr %s"><i class="dt %s"></i><div class=a><div class=t1>%s</div><div class=t2>%s</div></div><span class="pill %s">%s</span></div>'%('un' if unread else 'rd','u' if unread else '',t1,t2,pc,st)
def nhead(un,td,on):
    return '<div class=glass style="margin-top:4px">'+cells(('未读',str(un),False),('待办',str(td),False))+'</div><div class=seg style="margin:10px 12px 0">%s</div>'%''.join('<div class="%s">%s</div>'%('on' if t==on else '',t) for t in ['全部','未读'])
def nlist(rows): return '<div class=glass style="margin:10px 12px 0;padding:2px 10px">%s</div>'%''.join(rows)
R=[nr(1,'计划 P20261004-018 待你审批','10-04 16:20','待办'),nr(1,'申请 R20261004-003 待你审批','10-04 11:05','已办'),nr(0,'计划 P20261003-011 已批准','10-03 18:40','已办'),nr(1,'出库单 C20261003-0042 待核实','10-03 09:12','未知'),nr(0,'结算 S20260930-006 待回款','09-30 15:02','待办')]
N1=Q('通知',nhead(3,2,'全部')+nlist(R),back=True)
N2=Q('通知',nhead(3,2,'未读')+nlist([R[0],R[1],R[3]]),back=True)
C=[nr(1,'计划 P20261004-018 业务经理已确认','10-04 16:20','待办'),nr(0,'计划 P20261003-011 已锁货锁价','10-03 18:40','已办'),nr(0,'寄存 U20261002-004 已受理','10-02 10:30','已办')]
N3=Q('通知',nhead(1,1,'全部')+nlist(C),back=True)
N4=Q('通知',nhead(0,0,'全部')+'<div class=emp><div class=tt>没有通知</div></div>',back=True)
N5=Q('通知','<div class=emp style="padding-top:150px"><div class=tt>网络连接失败</div><div style="margin-top:14px"><span class=bt>点屏幕重试</span></div></div>',back=True)
N6=Q('通知',nhead(3,2,'全部')+nlist(R),back=True,lite=True)
out('通知 · 列表页','每行两组标记：左侧红点＝未读（无点＝已读）；右侧胶囊＝待办 / 已办 / 未知，两组互不影响。读不到对象或无权时显示「未知」，不当成待办。',G(cell('全部 · 领导视角',N1),cell('只看未读',N2),cell('客户视角 · 本公司',N3))+G(cell('没有通知',N4),cell('读取失败',N5),cell('.lite 降级',N6)),'通知-1列表',3,1600)
# 入口角标
def mine2(n,dot=True):
    bd=('<span class=bd style="margin-left:8px">%s</span>'%n) if n else ''
    nrow='<div class=glass style="margin-top:8px"><div class=rowb><div class=a>通知</div>%s<span class=ar>›</span></div></div>'%bd
    t=tab_img('我的')
    if n: t=t.replace('我的</div></div>','我的<span class="bdg bd d"></span></div></div>') if False else t.rsplit('<img',1)[0]+'<img'+t.rsplit('<img',1)[1].replace('</div></div>','<span class="bdg bd d"></span></div></div>',1)
    return Q('我的',ucard()+nrow+'<div class=sec style="padding:10px 16px 0">业务工具</div>'+tg(['单号自检','AI 使用统计','封账关闭','我的申请'])+'<div class=glass><div class=row2><div class=a><div class=b>设置</div></div></div></div>',t)
def cust2(n):
    bd=('<span class=bd style="margin-left:8px">%s</span>'%n) if n else ''
    return Q('我的计划','<div class=glass style="margin-top:4px"><div class=rowb><div class=a>通知</div>%s<span class=ar>›</span></div></div><div class=todo><div class=t1>P20261004-018<span class=pill>待业务经理确认</span></div>'.replace('%s',bd)+NC('Φ16 × 12m　32.500 吨')+'</div>',tabbar(['现货','提计划','我的计划'],'我的计划'))
out('通知 · 入口角标','「我的」页新增「通知」一行，右侧红底数字角标，「我的」页签右上角同步一个红点；没有未读就都不显示。客户在「我的计划」页顶有同样一行。',G(cell('我的页 · 有未读',mine2(3)),cell('我的页 · 没有未读',mine2(0)),cell('客户 · 我的计划页顶',cust2(2))),'通知-2入口角标',3,860)
