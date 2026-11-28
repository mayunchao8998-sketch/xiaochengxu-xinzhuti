# -*- coding: utf-8 -*-
# W08v2 / W13 / W14 界面预览（审核 10-17 派）。只出图；沿用 w.py 的样式与组件。样例均为虚构。
import os
_here=os.path.dirname(os.path.abspath(__file__))
_src=open(os.path.join(_here,'w.py'),encoding='utf-8').read()
_src=_src[:_src.index('import math\nfor pg')]
g=dict(__file__=os.path.join(_here,'w.py'),__name__='w2base')
exec(compile(_src,'w.py','exec'),g)
globals().update({k:v for k,v in g.items() if not k.startswith('__')})
frames.clear()

CSSW2='''<style>
.u .rl{display:flex;align-items:center;gap:10px;min-height:54px;padding:0 16px;border-bottom:.5px solid rgba(120,108,92,.14);font-size:14px;color:#2A251C}.u .rl:last-child{border:0}
.u .rl .nm{flex:1;font-weight:500}.u .rl .ar{color:#B3ACA0}
.u .rp{display:inline-flex;align-items:center;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;color:#3E5240;background:rgba(255,255,255,.85);box-shadow:0 0 0 .5px rgba(120,108,92,.22),inset 0 1px 0 rgba(255,255,255,.9)}
.u .rp.b{color:#6A5A3C}
.u .chips2{display:flex;gap:8px;padding:10px 0 4px}.u .chips2 div{flex:1;text-align:center;padding:10px 0;border-radius:14px;font-size:14px;color:#4B463F;background:rgba(118,112,104,.12)}
.u .chips2 div.on{background:rgba(255,255,255,.94);font-weight:600;color:#2A251C;box-shadow:inset 0 1px 0 #fff,0 2px 8px rgba(60,50,40,.12)}
.u .sk{display:inline-block;margin-left:8px;padding:2px 8px;border-radius:999px;font-size:11px;color:#766F65;background:rgba(118,112,104,.14)}
.u .fd .i .sk{margin-left:8px}
.u .gh2{font-size:12px;color:#766F65;padding:10px 4px 2px}
.u .chain{display:flex;margin:12px 0 2px}.u .chain .s{flex:1;text-align:center;position:relative;font-size:11px;color:#A29A8F}
.u .chain .s i{display:block;width:12px;height:12px;border-radius:50%;margin:0 auto 6px;background:rgba(118,112,104,.22);position:relative;z-index:1}
.u .chain .s:before{content:'';position:absolute;left:-50%;right:50%;top:5px;height:2px;background:rgba(118,112,104,.22)}.u .chain .s:first-child:before{display:none}
.u .chain .s.on{color:#2A251C}.u .chain .s.on i{background:#6E8270}.u .chain .s.on:before{background:#6E8270}
.u .chain .s.cur i{box-shadow:0 0 0 4px rgba(110,130,112,.28)}.u .chain .s.cur{font-weight:600}
.u .dock2{position:absolute;left:0;right:0;bottom:0;padding:10px 16px 22px;display:flex;align-items:center;gap:12px}
</style>'''

def uacct_unit(rows):
    r=''.join('<div class=rl><span class=nm>%s</span><span class=rp>%s</span><span class=ar>›</span></div>'%x for x in rows)
    return hd('晋南甲货栈')+'<div class=pg style="padding-top:2px">'+gl('<div class=lk><span>对接单位</span><span class=v>贸易分公司<span class=ar>›</span></span></div><div class=lk><span>状态</span><span class=v>启用<span class=ar>›</span></span></div>')+'<div class=gsec style="padding-left:6px">已绑账号</div>'+gl(r)+'</div>'
BOUND=[('示例客户甲','业务经理'),('示例客户乙','业务经理'),('示例客户丙','领导')]
def role(on): return '<div class=chips2><div%s>业务经理</div><div%s>领导</div></div>'%(' class=on' if on==0 else '',' class=on' if on==1 else '')
def acct2(n,s,on): return '<div class=pk><div class="rad%s"></div><span>%s</span><span class=s>%s</span></div>'%(' on' if on else '',n,s)

add('W08v2','a','已绑列表：每行账号名＋岗位，一个单位可绑多个；底栏「绑定账号」','qExtConsignors（boundUsers 需新增）',U(uacct_unit(BOUND),ft(bt('绑定账号',True))))
add('W08v2','b','点「绑定账号」半屏：选客户账号，再选岗位（业务经理｜领导）','bindExtUser {userId, consignorId, extRole}',U(uacct_unit(BOUND),sheet('绑定账号',acct2('示例客户丁','未绑定',True)+acct2('示例客户戊','未绑定',False)+'<div class=gh2>岗位</div>'+role(0),bt('取消')+bt('绑定',True))))
add('W08v2','c','点已绑的一行半屏：改岗位或解绑','bindExtUser {extRole} 改岗；{consignorId:""} 解绑',U(uacct_unit(BOUND),sheet('示例客户乙','<div class=gh2>岗位</div>'+role(0),bt('解绑')+bt('保存',True))))

# ===== W13 手工入库选货主 =====
def own_val(txt,ext=False): return txt+('<span class=sk>寄存</span>' if ext else '')
def addpage(owner,ext,party,cur=None):
    f=[fd('车牌号','车牌号',ph=True),fd('建龙发货单号','单号',ph=True),
       fd('货主',own_val(owner,ext)+' ›',cur=(cur=='own')),
       fd('供货单位',party,cur=(cur=='party')),
       fd('司机','司机姓名',ph=True),fd('库房','闻喜承岳库 ›'),fd('到货日期','2026-10-17 ›'),fd('卸车时间','09:30 ›')]
    return hd('入库')+'<div class=pg style="padding-top:2px"><div class="gl fm">'+''.join(f)+'</div></div>'
def own_pk(txt,sk,on): return '<div class=pk><div class="rad%s"></div><span>%s</span>%s</div>'%(' on' if on else '',txt,('<span class=s>%s</span>'%sk) if sk else '')
def own_sheet(sel):
    L=own_pk('自营','',sel==0)+'<div class=gh2>内部单位寄存</div>'+own_pk('贸易分公司寄存','',sel==1)+own_pk('建材分公司寄存','',sel==2)+'<div class=gh2>外部单位寄存</div>'+own_pk('晋南甲货栈','寄存',sel==3)+own_pk('太行乙仓储','寄存',sel==4)
    return sheet('货主',L,bt('取消')+bt('确定',True))
DOCK=ft(bt('提交',True))
add('W13','a','手工入库默认：货主「自营」，供货单位带出建龙、可改','add 页（入库）；qPlanSuggest {ownersOnly}',U(addpage('自营',False,'山西建龙实业'),DOCK))
add('W13','b','点「货主」半屏：自营｜内部单位寄存｜外部单位寄存','stockOwnerList（需加 kind 字段）',U(addpage('自营',False,'山西建龙实业'),own_sheet(0)))
add('W13','c','选了外部货主：货主行带「寄存」小标；供货单位改成别的厂家','add 页提交加 stockOwner（外部全称）',U(addpage('晋南甲货栈',True,'示例钢铁公司',cur='party'),DOCK))
def impowner(sel,sheetOn):
    pg=hd('导入')+'<div class=pg style="padding-top:2px"><div class="gl fm">'+fd('入库库房','闻喜承岳库 ›')+fd('货源',('自营' if sel==0 else '晋南甲货栈<span class=sk>寄存</span>')+' ›')+'</div></div>'
    return pg
IL=own_pk('自营','',False)+own_pk('贸易分公司寄存','',False)+own_pk('建材分公司寄存','',False)+own_pk('晋南甲货栈','寄存',True)+own_pk('太行乙仓储','寄存',False)
add('W13','d','导入发货表页的货源下拉：内部项照现样（名＋「寄存」连写），外部项名后加「寄存」小标','qPlanSuggest {ownersOnly}（返回加 kind）',U(impowner(3,1),sheet('货源',IL,bt('取消')+bt('确定',True))))

# ===== W14 外部领导审批 =====
def tabs(on,first='待审批',n=''): return seg([first+(' '+n if n else ''),'库存','流水','账单'],on)
def title(): return '<div class=ttl style="font-size:22px">晋南甲货栈</div>'
def planrow(code,by,t,tons,st=None,go=True):
    return '<div class=row>'+rt('<span>%s</span>'%code,st or '')+mrow(mcell('合计',tons,'吨'),mcell('提交人',by),mcell('提交',t))+('<div class=sub style="text-align:right;color:#6E8270;font-weight:600">看详情 ›</div>' if go else '')+'</div>'
PL=gl(planrow('JH2610018','示例乙','10-17 09:20','12.480')+planrow('JH2610016','示例乙','10-16 15:42','7.020'))
add('W14','a','我的寄存多一段「待审批」：只列本货主的待审计划，点卡进详情','qExtPlans {seg:"todo"}（需新增）',U(hd('我的寄存')+'<div class=pg>'+title()+tabs(0,'待审批','2')+PL+'</div>'))
SPR=gl(tr(['规格','件数','吨'],'1.6fr 1fr 1fr',h=True,rights=(1,2))+tr(['Φ20 HRB400E','186','12.480'],'1.6fr 1fr 1fr',rights=(1,2)),'margin-top:12px')
def detail(extra=''):
    head=gl('<div class=row>'+rt('<span style="font-size:17px">JH2610018</span>',tg('待审批','am'))+mrow(mcell('合计','12.480','吨'),mcell('货主','晋南甲货栈'),mcell('提交人','示例乙'))+mrow(mcell('提交','10-17 09:20'),mcell('车牌','晋M·C2468'),mcell('司机','示例司机'))+'</div>')
    return hd('计划详情')+'<div class=pg style="padding-top:2px">'+head+SPR+'</div>'
add('W14','b','计划详情：规格、件数、吨数；底栏「驳回」「通过」，无单价无金额','extApprovePlan / extRejectPlan（需新增）',U(detail(),ft(bt('驳回'),bt('通过',True))))
add('W14','c','点「驳回」半屏：原因必填','extRejectPlan {planId, reason}',U(detail(),sheet('驳回计划','<div class="gl fm" style="margin-top:6px">'+fd('原因','规格与吨数对不上',cur=True)+'</div>',bt('取消')+bt('确认驳回',True))))
def done_row(code,st,tons,t): return '<div class=rl><span class=nm>%s</span>%s<span style="width:78px;text-align:right">%s<span class=sub style="display:inline;margin-left:2px">吨</span></span></div>'%(code,st,tons)
DN=gl(done_row('JH2610014',tg('已通过','ok'),'9.500','10-15')+done_row('JH2610012',tg('已驳回','gr'),'4.200','10-14')+done_row('JH2610009',tg('已通过','ok'),'15.060','10-11'))
add('W14','d','往下滑「已审」：已通过、已驳回的本货主计划','qExtPlans {seg:"done"}（需新增）',U(hd('我的寄存')+'<div class=pg>'+title()+tabs(0,'待审批','2')+'<div class=gsec style="padding-left:6px">已审 3 ︿</div>'+DN+'</div>'))
def chain(n,cur):
    L=['已提','已批','已导出','闻喜库已拍','库管已确认']
    return '<div class=chain>%s</div>'%''.join('<div class="s%s%s"><i></i>%s</div>'%(' on' if i<n else '',' cur' if i==cur else '',t) for i,t in enumerate(L))
def pcard(code,st,tons,t,n,cur):
    return '<div class=row>'+rt('<span>%s</span>'%code,st)+mrow(mcell('合计',tons,'吨'),mcell('提交',t))+chain(n,cur)+'</div>'
PG=gl(pcard('JH2610018',tg('已通过','ok'),'12.480','10-17 09:20',2,1)+pcard('JH2610013',tg('待库管确认','am'),'6.000','10-14 11:05',4,3)+pcard('JH2610008',tg('已完成','ok'),'8.640','10-10 16:30',5,4))
add('W14e','a','外部业务经理在「我的寄存」看自己计划的进度：已提、已批、已导出、闻喜库已拍、库管已确认','qExtPlans {seg:"mine"}（需新增）',U(hd('我的寄存')+'<div class=pg>'+title()+seg(['计划','库存','流水','账单'],0)+PG+'</div>'))

TT={'W08v2':('W08-绑定客户账号-v2','绑定时选岗位（业务经理｜领导），已绑列表显示岗位','方案 §十 2','运维、公司领导'),
 'W13':('W13-手工入库选货主','手工入库页与导入页选货主','方案 §十 3','库管、运维、业务经理（入库权限岗）'),
 'W14':('W14-外部领导审批','外部领导审批本货主计划','方案 §十 1','客户号绑岗位「领导」的外部账号'),
 'W14e':('W14e-外部业务经理看进度','外部业务经理看自己计划的进度','方案 §十 1','客户号绑岗位「业务经理」的外部账号')}
for pg in ['W08v2','W13','W14','W14e']:
    fs=frames[pg]; t=TT[pg]
    cs=[cell('%s%s · %s　（%s）'%(pg.replace('v2','v2'),s,ti,api),p) for s,ti,api,p in fs]
    rows=[G(*cs[i:i+3]) for i in range(0,len(cs),3)]
    body=CSS10+CSS11+CSSW+CSSW2+''.join(rows)
    hh=lib.page(t[0].replace('-',' ',1),'%s；%s；谁看得到：%s。样例数据均为虚构。'%(t[1],t[2],t[3]),body)
    n=min(3,len(cs))
    gen.shot(hh,t[0],3*391+2*28+80 if n==3 else n*391+(n-1)*28+80,110+len(rows)*660+30)
    print(t[0],len(cs))
