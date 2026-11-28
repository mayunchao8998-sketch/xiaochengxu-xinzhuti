# -*- coding: utf-8 -*-
from gen import *
def f(k,v,ph=False): return '<div class=f><span class=k>%s</span><span class="v%s">%s</span></div>'%(k,' ph2' if ph else '',v)
def own(name=None):
    r = ('<span class=av>%s</span><span class=nm>%s</span><span class=arr>›</span>'%(name[0],name)) if name else '<span class=tag><i></i>未指定</span><span class=arr>›</span>'
    return '<div class=own><span class=k>业务经理</span><div class=r>%s</div></div>'%r
def chips(sel=None): return '<div class=chips>%s</div>'%''.join('<span class="c%s">%s</span>'%(' on' if n==sel else '',n) for n in ('张建国','李晓东','王海涛'))
def phone(title, inner, extra=''): return '<div class=ph><div class=hd>%s</div>%s%s</div>'%(title,inner,extra)
def cell(cap,p): return '<div class=cw><div class=cp>%s</div>%s</div>'%(cap,p)

plan = lambda sel: phone('提计划', '<div class=glass><div class=sec>单车计划</div>'+f('项目名称','文水县城南片区改造')+f('项目地点','山西省 吕梁市 文水县')+f('详细地址','城南路 18 号')+own(sel)+(chips(sel) if True else '')+f('销售去向','对外')+f('规格','Φ16 × 12m')+'</div>')
add = lambda sel: phone('出入库 · 直发录入', '<div class=glass><div class=sec>直发</div>'+f('对方单位','太原华远建设')+own(sel)+chips(sel)+f('项目名称','华远·东岸')+f('项目地点','太原市 小店区')+f('规格','Φ20 × 9m')+f('数量','32.5 吨')+'</div>')
conf = lambda sel: phone('确认客户计划 · P20261004-018', '<div class=glass><div class=sec>客户提交</div>'+f('公司','吕梁建工集团')+own(sel)+chips(sel)+f('项目名称','吕梁·西山')+f('规格','Φ16 × 12m')+f('车数','3 车')+'</div>')
G=lambda *c:'<div class=grid>%s</div>'%''.join(c)

# 图 1：三页，已选
b = G(cell('① 计划页（运维代录）· 已选',plan('李晓东')), cell('② 出入库页（运维代录直发）· 已选',add('张建国')), cell('③ 计划确认页（运维代确认）· 客户指名的预填',conf('王海涛')))
shot(page('运维代录·选业务经理（三页位置）','同一个「业务经理」行出现在三页：计划页放在详细地址之下、出入库页放在对方单位之下、确认页放在公司之下（只读行之后）。选中后头像圆＋姓名加粗；下方「最近用过」一点即选。',b),'图1-三页位置',3*375+2*28+80,680)

# 图 2：没选 / 选中 / 其他岗位
def sales_only(): return phone('提计划 · 业务经理本人', '<div class=glass><div class=sec>单车计划</div>'+f('项目名称','文水县城南片区改造')+f('项目地点','山西省 吕梁市 文水县')+f('详细地址','城南路 18 号')+f('销售去向','对外')+f('规格','Φ16 × 12m')+'</div>')
b = G(cell('没选时：琥珀「未指定」胶囊（空心点＋短字）',plan(None)), cell('选中后：头像圆＋加粗姓名',plan('李晓东')), cell('运维以外：整行不出现，录的单照旧归本人',sales_only()))
shot(page('运维代录·选业务经理（三种状态）','没选不拦提交（服务端留空），但「未指定」会在提交前摘要里再出现一次；运维以外的岗位无此行。',b),'图2-没选与选中与他岗',3*375+2*28+80,680)

# 图 3：弹层 + 摘要
lst=[('张建国','贸易分公司'),('李晓东','贸易分公司'),('王海涛','某分公司'),('赵 敏','公司领导')]
def sheet(sel):
    rows='<div class="li none"><span class=av>—</span>不指定</div>'
    for n,u in lst: rows+='<div class="li%s"><span class=av>%s</span>%s<span class=u>%s</span></div>'%(' on' if n==sel else '',n[0],n,('✓ ' if n==sel else '')+u)
    return '<div class=sheetw></div><div class=sheet><div class=grab></div><div class=st>选择业务经理<span class=x>✕</span></div>%s</div>'%rows
p_sheet=phone('提计划', '<div class=glass><div class=sec>单车计划</div>'+f('项目名称','文水县城南片区改造')+own('李晓东')+'</div>', sheet('李晓东'))
def summ(sel):
    r=('<span class=av style="display:inline-flex;vertical-align:middle;margin-right:6px;width:22px;height:22px;font-size:11px">%s</span>%s'%(sel[0],sel)) if sel else '<span class=tag><i></i>未指定</span>'
    return phone('提计划', '<div class=glass><div class=sec>提交前核对</div><div class=sum><span class=k>项目</span><span>文水县城南片区改造</span></div><div class=sum><span class=k>业务经理</span><span>%s</span></div><div class=sum><span class=k>车数</span><span>1 车</span></div></div><div class=btn>确认提交</div>'%r)
b=G(cell('点击业务经理行 → 弹层（选中行抬亮＋对勾，首行「不指定」可清除）',p_sheet), cell('提交前摘要·已选',summ('李晓东')), cell('提交前摘要·未指定（琥珀胶囊再出现一次，不拦）',summ(None)))
shot(page('运维代录·选业务经理（弹层与摘要）','弹层沿用全站 sheet：顶沿高光、玻璃体、遮罩 .42；列表行为玻璃行，选中行抬亮；无说明性文字。',b),'图3-弹层与摘要',3*375+2*28+80,680)
