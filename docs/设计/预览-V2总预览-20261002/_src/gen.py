# -*- coding: utf-8 -*-
HEAD='<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="v2.css"><style>%s</style></head><body>'
def page(name,body,extra=''):
    open(name,'w').write(HEAD%extra+body+'</body></html>')
def tabbar(items,on,badge=None,lite=''):
    h='<div class="tab g1">'
    for i,(ic,t) in enumerate(items):
        b=''
        if badge and i in badge:b='<em class="%s">%s</em>'%badge[i]
        h+='<div class="%s"><u>%s</u>%s%s</div>'%('on' if i==on else '',ic,t,b)
    return h+'</div>'
def frame(cls,title,inner,sb=True):
    return '<div class="col"><div class="cap">%s</div><div class="ph %s"><div class="sb"><span>9:41</span><span>●●● 100%%</span></div>%s</div></div>'%(title,cls,inner)
def row(k,v,a='',cls='',ph=False,unit=''):
    return '<div class="row %s"><span class="k">%s</span><span class="v %s">%s</span>%s%s</div>'%(cls,k,'ph2' if ph else '',v,('<span class="unit">%s</span>'%unit) if unit else '',('<span class="a">%s</span>'%a) if a else '')

# ───────── 03 客户操作页 ─────────
def customer(cls):
    tabs=[('▦','现货'),('✎','提计划'),('☰','我的计划')]
    inner='''<div class="scroll">
<div class="lt"><h1>提计划</h1><div class="rbtn g2">⋯</div></div>
<div class="brand"><div class="n">6.200<small>吨</small></div><div class="s">第 1 车 · 金额 —</div></div>
<div class="gh">客户</div><div class="grp">%s%s%s</div>
<div class="gh" style="padding-top:12px"></div><div class="grp">%s%s%s%s</div>
</div>
<div class="abar g2"><div class="t">合计<b>6.200 吨</b></div><div class="btn">提交计划</div></div>%s'''%(
 row('客户名称','山西某某建设有限公司'),row('项目地点','太原 · 小店区','›'),row('业务经理','王经理','›'),
 row('车辆','<span class="plate">晋A·12345</span>&nbsp; 张师傅'),row('规格','HRB400E Φ18','›'),
 row('吨数','6.200','',cls='focus',unit='吨'),row('单价','请输入','缺单价',cls='err',ph=True,unit='元/吨'),
 tabbar(tabs,1))
    return frame(cls,'客户操作页 · 提计划 · '+('正常态' if not cls else '.lite 降级态'),inner)

# ───────── 04 领导审批页 ─────────
SEG5='<div class="seg g2" style="padding:3px 2px">%s</div>'
def seg5(on,bad=None):
    names=['待我办','等别人','我发起','已完成','异常']
    out=''
    for i,n in enumerate(names):
        b=''
        if n=='待我办' and bad!='x':b='<i style="margin-left:3px">3</i>'
        if n=='异常':
            if bad=='unk':b='<i style="margin-left:3px;min-width:0;padding:0 4px;white-space:nowrap;background:var(--warnbg);color:var(--warnfg)">未知</i>'
            elif bad=='3':b='<i style="margin-left:3px">3</i>'
            elif bad=='x':b='<i style="margin-left:3px">3</i>'
        out+='<b class="%s" style="font-size:13px;padding:0;white-space:nowrap">%s%s</b>'%('on' if i==on else '',n,b)
    return SEG5%out
def approve(cls,mode=''):
    tabs=[('✓','审批'),('▦','看板'),('☰','流水'),('◉','我的')]
    def head(t,chip):return '<div class="row" style="min-height:46px"><span class="v" style="font-weight:600">%s</span>%s</div>'%(t,chip)
    sumr=lambda t:'<div class="row" style="min-height:40px"><span class="v" style="font-weight:400;color:var(--ink3);font-size:14px">%s</span></div>'%t
    spec=lambda n,p:'<div class="row" style="min-height:46px"><span class="v" style="font-weight:500">%s</span>%s</div>'%(n,p)
    price=lambda x:'<span style="font-weight:700;color:var(--num)">%s</span><span class="unit">元/吨</span>'%x
    miss='<span class="chip chk">未录入</span>'
    det='<div class="row" style="min-height:44px"><span class="v" style="font-weight:600;color:var(--ink-g)">看详情</span><span class="a">›</span></div>'
    acts='<div class="row" style="padding:10px 14px;gap:10px;min-height:64px"><div style="flex:1;font-weight:600;color:var(--ink-g)">看详情 ›</div><div class="btn out" style="width:78px;height:44px;padding:0">驳回</div><div class="btn" style="width:112px;height:44px;padding:0">批准</div></div>'
    prof=lambda t:'<div class="row" style="min-height:40px"><span class="v" style="font-weight:600;color:var(--in);font-size:14px">%s</span><span class="chip">暂估</span></div>'%t
    def card(no,nm,tn,amt,pay,rows):
        return '<div class="ac"><div class="top"><div class="stamp">待审批</div><div class="no">%s</div><div class="nm">%s</div><div class="m"><div><small>合计</small><b>%s<u>吨</u></b></div><div><small>金额</small><b>%s%s</b></div><div><small>付款</small><b class="t">%s</b></div></div></div>%s</div>'%(no,nm,tn,amt,'<u>元</u>' if amt!='—' else '',pay,rows)
    one=card('JH-0912','山西某某建设','6.200','29,884','先货后款',spec('螺纹钢 HRB400E Φ18',price('4,820'))+sumr('6.200 吨 · 1 辆车')+prof('毛利 6,156 元 · 4.7%')+acts)
    multi_rows=spec('螺纹钢 HRB400E Φ16',price('4,780'))+spec('螺纹钢 HRB400E Φ20',price('4,860'))+spec('盘螺 HPB300 Φ8',miss)
    exp=card('JH-0915','晋城某某商贸','9.800','—','先款后货','<div class="row" style="min-height:46px"><span class="v" style="font-weight:600">共 3 个规格</span><span class="a" style="color:var(--ink3);font-size:14px">收起 ▴</span></div>'+multi_rows+sumr('9.800 吨 · 2 辆车')+prof('毛利 —')+acts)
    coll=card('JH-0915','晋城某某商贸','9.800','—','先款后货','<div class="row" style="min-height:46px"><span class="v" style="font-weight:600">共 3 个规格</span><span class="a" style="color:var(--ink3);font-size:14px">展开 ▾</span></div>'+sumr('9.800 吨 · 2 辆车')+acts)
    if mode=='exc':
        ex=lambda t,r,c:'<div class="grp" style="margin-bottom:12px">'+head(t,'<span class="chip %s">%s</span>'%(c,r))+sumr('9.800 吨 · 2 辆车')+det+'</div>'
        body=seg5(4,'3')+ex('晋城某某商贸 · JH-0915','改单待处理','warn')+ex('运城某某工程 · JH-0918','缺单价','chk')+ex('太原某某物流 · JH-0921','超时未处理','warn')
        ttl='异常有数'
    elif mode=='unk':
        body=seg5(4,'unk')+'<div class="sbar er" style="margin-bottom:12px"><span>异常读取失败</span><a>重试</a></div><div class="grp"><div class="row" style="min-height:52px"><span class="v" style="color:var(--ink3)">异常数：未知</span></div></div>'
        ttl='异常读取失败'
    elif mode=='scr':
        inner='<div class="scroll" style="padding-top:78px">%s</div><div class="topnav g1"><div class="lt"><h1>待审批</h1><div class="rbtn g2">⌕</div></div>%s</div>%s'%(one+coll,seg5(0,'3'),tabbar(tabs,0,{0:('', '3')}))
        return frame(cls,'领导审批页 · 列表滚到栏下 · 正常态',inner)
    elif mode=='exp':
        body=seg5(0,'3')+exp
        ttl='多规格展开'
    else:
        body=seg5(0,'3')+one+coll
        ttl='B6 规格+销售价'
    inner='<div class="scroll"><div class="lt"><h1>待审批</h1><div class="rbtn g2">⌕</div></div>%s</div>%s'%(body,tabbar(tabs,0,{0:('', '3')}))
    return frame(cls,'领导审批页 · %s · '%ttl+('正常态' if not cls else '.lite 降级态'),inner)

# ───────── 05 闻喜库 ─────────
def wx_list(cls):
    def truck(plate,drv,rows,btn):
        r=''.join('<div class="row" style="min-height:54px;font-size:17px"><span class="v" style="font-weight:500">%s</span><span style="color:var(--num);font-weight:600">%s</span></div>'%(a,b) for a,b in rows)
        return '<div class="grp"><div class="row" style="min-height:60px"><span class="plate" style="font-size:18px;padding:4px 10px">%s</span><span class="v" style="margin-left:12px;font-size:17px">%s</span><span class="chip warn" style="height:26px;font-size:14px">待上传</span></div>%s<div class="row" style="padding:10px 12px">%s</div></div>'%(plate,drv,r,btn)
    big='<div class="btn" style="flex:1;height:56px;font-size:18px;border-radius:28px">上传凭证</div>'
    inner='''<div class="scroll">
<div class="lt"><h1>提货任务</h1></div>
<div class="seg g2" style="height:52px"><b class="on" style="font-size:17px">待上传<i style="height:20px;line-height:20px;font-size:13px">2</i></b><b style="font-size:17px">已完成</b><b style="font-size:17px">库存</b></div>
%s<div style="height:14px"></div>%s</div>'''%(
 truck('晋H·12345','李师傅',[('HRB400E Φ18','4.800 吨'),('HRB400E Φ20','1.400 吨')],big),
 truck('晋H·67890','赵师傅',[('HPB300 Φ8','5.000 吨')],big))
    return frame(cls,'闻喜库 · 提货任务 · '+('正常态' if not cls else '.lite 降级态'),inner)
def wx_sheet(cls):
    def slot(t,done):
        if done:return '<div style="flex:1;height:96px;border-radius:12px;background:linear-gradient(135deg,rgba(111,140,123,.55),rgba(92,112,100,.70));box-shadow:inset 0 1px 0 rgba(255,255,255,.45);display:flex;align-items:flex-end;padding:8px;font-size:16px;font-weight:600;color:#fff">%s ✓</div>'%t
        return '<div style="flex:1;height:96px;border-radius:12px;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.34));box-shadow:inset 0 1px 0 #fff,0 0 0 1px rgba(60,66,72,.14);display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:16px;font-weight:600;color:var(--ink2);gap:4px"><span style="font-size:24px">◎</span>%s</div>'%t
    inner='''<div class="scroll"><div class="lt"><h1>提货任务</h1></div><div class="seg g2" style="height:52px"><b class="on">待上传</b><b>已完成</b><b>库存</b></div><div class="grp"><div class="row" style="min-height:60px"><span class="plate" style="font-size:18px">晋H·12345</span></div></div></div>
<div class="mask"></div><div class="sheet"><div class="sh-hd g2" style="height:60px;font-size:18px;border-radius:22px 22px 0 0">上传凭证<i>✕</i></div>
<div style="padding:14px 16px 0"><div style="display:flex;gap:10px;margin-bottom:10px">%s%s</div><div style="display:flex;gap:10px">%s%s</div>
<div class="gh" style="font-size:15px">实发件数</div><div class="grp"><div class="row" style="min-height:56px;font-size:17px"><span class="v">HRB400E Φ18</span><span class="row focus" style="min-height:42px;width:110px;border-radius:8px;padding:0 10px;justify-content:flex-end;font-size:18px;font-weight:600">96<span class="unit">件</span></span></div>
<div class="row" style="min-height:56px;font-size:17px"><span class="v">HRB400E Φ20</span><span class="row" style="min-height:42px;width:110px;border-radius:8px;padding:0 10px;justify-content:flex-end;font-size:18px;color:var(--ink4);border-top:0">件数</span></div></div>
<div style="display:flex;align-items:center;gap:12px;margin-top:14px"><span class="chip warn" style="height:30px;font-size:15px">还差 2 组</span><div class="btn dis" style="flex:1;height:56px;font-size:18px">提交</div></div></div></div>'''%(slot('盖章提货单',1),slot('盖章出库单',1),slot('车头照片',0),slot('车尾照片',0))
    return frame(cls,'闻喜库 · 上传凭证（四组照片）· '+('正常态' if not cls else '.lite 降级态'),inner)

# ───────── 06 并排 ─────────
OLD='''<style>.old .oc{background:#FFFDFA;border-radius:14px;padding:14px;margin-bottom:14px;box-shadow:0 10px 28px rgba(60,40,20,.20),0 2px 6px rgba(60,40,20,.12)}
.old .oc .oc2{background:#FFFDFA;border-radius:10px;padding:10px;box-shadow:0 4px 12px rgba(60,40,20,.14);margin-top:8px}
.old .hint{font-size:11px;color:#8C867C;margin-top:6px}.old .tri{display:flex;gap:8px;margin-bottom:14px}.old .tri div{flex:1;height:64px;border-radius:12px;color:#fff;font-size:14px;padding:10px;font-weight:600;box-shadow:0 8px 18px rgba(60,40,20,.28)}
.old .f{display:flex;justify-content:space-between;font-size:14px;padding:9px 0;border-bottom:1px dashed #E3DED3}.old .f span:first-child{color:#8C867C}
.old .ob{height:42px;border-radius:10px;background:#436E4D;color:#fff;display:flex;align-items:center;justify-content:center;font-size:15px;box-shadow:0 6px 14px rgba(67,110,77,.4)}</style>'''
def old_cust():
    inner='''<div class="scroll old" style="padding-top:8px"><div class="tri"><div style="background:#4A3728">现货</div><div style="background:#B8923A">提计划</div><div style="background:#8A7F73">我的计划</div></div>
<div class="oc"><div style="font-weight:600">客户信息</div><div class="hint">请填写客户名称、地点，提交后由业务经理确认</div><div class="oc2"><div class="f"><span>客户名称</span><span>山西某某建设有限公司</span></div><div class="f"><span>项目地点</span><span>太原 小店区 ›</span></div></div></div>
<div class="oc"><div style="font-weight:600">第 1 车</div><div class="oc2"><div class="f"><span>车辆</span><span>晋A·12345 张师傅</span></div><div class="f"><span>规格</span><span>HRB400E Φ18 ›</span></div><div class="f"><span>吨数</span><span>6.200 吨</span></div></div></div>
<div class="ob">提交计划</div></div>'''
    return '<div class="col"><div class="cap">现状（示意重绘）· 提计划</div><div class="ph"><div class="sb"><span>9:41</span><span>●●● 100%</span></div>'+inner+'</div></div>'
def old_appr():
    inner='''<div class="scroll old" style="padding-top:8px"><div style="font-size:18px;font-weight:600;margin:6px 4px 14px">待审批</div>
<div class="oc"><div style="display:flex;justify-content:space-between;font-weight:600"><span>山西某某建设 · JH-0912</span><span style="color:#96601F;font-size:12px">待审批</span></div><div class="oc2"><div class="f"><span>吨数</span><span>6.200 吨</span></div><div class="f"><span>车数</span><span>1 辆</span></div></div><div style="text-align:right;margin-top:10px;font-size:13px;color:#436E4D;text-decoration:underline">看详情</div>
<div style="display:flex;gap:8px;margin-top:10px"><div class="ob" style="flex:1;background:#fff;color:#B24A38;box-shadow:inset 0 0 0 1px #B24A38">驳回</div><div class="ob" style="flex:1">批准</div></div></div>
<div class="oc"><div style="display:flex;justify-content:space-between;font-weight:600"><span>晋城某某商贸 · JH-0915</span><span style="color:#96601F;font-size:12px">待审批</span></div><div class="oc2"><div class="f"><span>吨数</span><span>9.800 吨</span></div><div class="f"><span>车数</span><span>2 辆</span></div></div></div></div>'''
    return '<div class="col"><div class="cap">现状（示意重绘）· 待审批</div><div class="ph"><div class="sb"><span>9:41</span><span>●●● 100%</span></div>'+inner+'</div></div>'

page('03-客户操作页.html','<div class="board">'+customer('')+customer('lite')+'</div>')
page('04-领导审批页.html','<div class="board">'+approve('')+approve('lite')+approve('','exp')+approve('','exc')+approve('','unk')+approve('','scr')+'</div>')
page('05-闻喜库现场作业页.html','<div class="board">'+wx_list('')+wx_sheet('')+wx_list('lite')+wx_sheet('lite')+'</div>')
def realold(img,cap):return '<div class="col"><div class="cap">%s</div><div style="width:375px;height:812px;display:flex;align-items:center"><img src="%s" style="width:375px;border-radius:20px;box-shadow:0 8px 24px rgba(60,40,20,.2)"></div></div>'%(cap,img)
page('06-新旧并排.html','<div class="board">'+realold('old-plan.png','现状（真实页面渲染 09-24 复核图）· 提计划')+customer('')+realold('old-appr.png','现状（真实页面渲染 09-24 复核图）· 审批')+approve('')+'</div>',OLD.replace('<style>','').replace('</style>',''))
