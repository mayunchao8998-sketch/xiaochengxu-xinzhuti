# -*- coding: utf-8 -*-
import sys
from nlib import *
import nlib; _mc=nlib._mc
SRC='<span class=src>出处 ›</span>'
def P(cap,title,inner,lt=False,back=True): return fr(cap,ph(title,inner,back,lt))
def sheet(code,name,title,meta,frames):
    fs=[]
    for i,f in enumerate(frames):
        L='abcd'[i]; lt=' .lite' if 'class="dev lite"' in f else ''
        fs.append(f.replace('<div class=cp>','<div class=cp>%s%s '%(code,L),1))
    shot('%s-%s'%(code,name),'%s %s'%(code,title),meta,row(*fs),len(frames))
def trow(a,sub,t,st,k=''):
    cls={'r':'hlr','a':'hla'}.get(k,'')
    chp={'r':chip('超期','rd'),'a':chip('超期','am')}.get(k,chip('正常','gn'))
    return '<div class="rw %s"><div class=a>%s<div class=s>%s</div></div><div style="text-align:right"><div class=b style="font-size:12.5px">%s</div><div style="margin-top:3px">%s%s</div></div></div>'%(cls,a,sub,t,chp,('<span style="font-size:10.5px;color:#7A302A;margin-left:5px">%s</span>'%st) if st else '')
# ---------------- N01
def n01(lt=False):
    inner=g(cells(C('日报封存','10-15'),C('周报封存','10-11'),C('结果未明','7','am'),C('投递失败','3','neg'),cls='c4'),'封存与积压')
    rows=[trow('每日邮件导出','每天 07:00','今天 07:02','' ),
          trow('库存每日自检','每天 02:00','10-14 02:03','超 2 天','r'),
          trow('日报封存','每天 23:50','昨天 23:51',''),
          trow('周报封存','每周日 23:55','10-11 23:58',''),
          trow('价格库同步','每天 09:10','今天 09:10',''),
          trow('站内消息重试','每 30 分钟','今天 09:30',''),
          trow('结果未明回查','每小时','今天 08:00','超 1 小时','a')]
    inner+=g(''.join(rows),'定时任务最近一次成功')
    return P('运维「我的」› 运维健康','运维健康',inner,lt)
def n01t():
    c1=tk('库存每日自检超期','09:41',cells(C('最近成功','10-14','','02:03'),C('已超','2 天','neg'),C('周期','每天')),'运维健康','去看')
    c2=tk('结果未明回查超期','08:42',cells(C('最近成功','今天','','08:00'),C('已超','1 小时','am'),C('积压','7','am')),'运维健康','去看','am')
    inner=tabs('待办 2','已办')+c1+c2
    return P('任务中心（运维）','任务中心',inner)
sheet('N01','运维健康页','运维健康页','「我的」二级页，仅运维；超期项高亮并自动出任务到任务中心',[n01(),n01t(),n01(True)])
# ---------------- N02
def n02(lt=False):
    z=tk('自营池 期末对不上','10-16 02:10',
         cells(C('期初','1,240.50'),C('入','360.00'),C('出','412.30'),C('期末','1,186.70'),cls='c4')+
         cells(C('应为','1,188.20'),C('差','-1.50','neg'),C('差异单','2')))
    j=g(cells(C('期初','820.00'),C('入','0.00'),C('出','150.00'),C('期末','670.00'),cls='c4')+cells(C('应为','670.00'),C('差','0.00','pos')),'寄存池','<span class="chip gn">对得上</span>')
    d=g(rw('FAKE_CK-1015-007 出库','-0.90','neg','自营 10-15')+rw('FAKE_RK-1015-003 入库','-0.60','neg','自营 10-15'),'差异单号（吨）')
    return P('任务 › 库存自检','库存自检差异',z+j+d,lt)
def n02t():
    c1=tk('库存自检 自营池差异','02:10',cells(C('差','-1.50 吨','neg'),C('差异单','2')),'FAKE_CK-1015-007 等','去看')
    return P('任务中心（运维）','任务中心',tabs('待办 1','已办')+c1)
def n02b():
    inner=tabs('待办 0','已办')+'<div style="padding:40px 20px;text-align:center;color:#80848A;font-size:13px">暂无待办</div>'
    return P('任务中心（业务经理）','任务中心',inner)
sheet('N02','自检差异任务','自检差异任务','给运维的任务；自营、寄存分池核「期初＋入－出＝期末」；业务经理等其他岗位的任务中心里没有这张卡',[n02(),n02t(),n02b(),n02(True)])
# ---------------- N03
def n03a(lt=False):
    t1=tb([1.5,1,1.2,1.2],['岗位','在册','本周活跃','上周活跃'],[['业务经理','7','6','6'],['库管','3','3','3'],['物采','2','2','2'],['财务','2','2','1'],['公司领导','3','3','3'],['运维','1','1','1']])
    t2=tb([1.9,.8,.8,.8],['岗位 动作','步数','秒数','次数'],[['业务经理 提计划','5','48','63'],['库管 登记出库','4','31','88'],['物采 录入采购价','3','26','41'],['财务 核对回款','6','72','29'],['公司领导 审批','2','14','112']])
    return P('「我的」› 使用记录','使用记录',tabs('本周','上周','4 周')+g(t1,'每周活跃人数')+g(t2,'高频动作'),lt)
def n03b(lt=False):
    t1=tb([1.5,1,1,1],['岗位','给出','采纳','采纳率'],[['业务经理','38','22','58%'],['公司领导','24','18','75%'],['物采','12','6','50%'],['库管','12','7','58%']])
    inner=g(cells(C('给出','86'),C('采纳','53','pos'),C('未采纳','33')),'AI 建议')+g(t1,'按岗位')
    t3=tb([2,1,1],['','本周','上周'],[['客户 打开次数','312','287'],['闻喜库 打开次数','46','51']])
    inner+=g(t3,'客户与闻喜库')
    return P('使用记录（下滑）','使用记录',inner,lt)
sheet('N03','使用记录周表','使用记录周表','「我的」二级页，仅运维；只记动作不记单据内容；客户与闻喜库只计次数',[n03a(),n03b(),n03a(True)])
# ---------------- N05
def n05(boss=True,lt=False):
    if boss: rows=[['FAKE_华澳','1,120,000','980,000','140,000'],['FAKE_宏远','860,000','640,000','220,000'],['FAKE_恒基','1,402,400','1,402,400','0'],(['FAKE_兴泰<small>2 笔已付款未见到账</small>','480,000','193,500','286,500'],'')]; top=cells(C('有效应收','3,862,400'),C('已核到账','3,215,900','pos'),C('应收余额','646,500','am'),C('待核','92,000','am'),cls='c4 c4w'); side=cells(C('退款','28,000'),C('冲销','12,600'),C('超收','5,300'))
    else: rows=[['FAKE_华澳','1,120,000','980,000','140,000'],['FAKE_宏远','860,000','640,000','220,000']]; top=cells(C('有效应收','1,980,000'),C('已核到账','1,620,000','pos'),C('应收余额','360,000','am'),C('待核','0'),cls='c4 c4w'); side=cells(C('退款','28,000'),C('冲销','0'),C('超收','0'))
    inner=g(top,'应收余额')+g(side,'退款、冲销、超收')
    body=tb([1.7,1.1,1.1,1],['客户','有效应收','已核到账','余额'],rows)
    if boss: body=body.replace('286,500','286,500 '+chip('待核','am'),1).replace('193,500','193,500')
    inner+=g(body,'客户明细')
    return P('应收（公司领导）' if boss else '应收（业务经理）','应收余额',inner,lt)
sheet('N05','应收余额','应收余额','公司领导、业务经理按现有看数权限；业务经理只见自己的客户；应收页顶部摘要与客户明细',[n05(),n05(False),n05(True,True)])
# ---------------- N07
def n07a(lt=False):
    t=tb([1.1,1.2,1.2,1.2],['项目','业务发生日','资料收到日','调整后入账'],[['销售收入','4,236,000','4,198,000','4,236,000'],['采购成本','3,860,500','3,812,500','3,860,500'],['运费','96,000','96,000','96,000']])
    inner='<div class=sec style="padding:6px 16px 0">10 月 '+chip('试结','am')+'</div>'+g(cells(C('差异项','4'),C('差异金额','86,000','am'),C('迟到发票','2 张')))+g(t,'试结表（元）')
    return P('月末试结（领导、运维）','月末试结',inner,lt)
def n07b(lt=False):
    t=tb([1.45,.9,.9,.95,1],['差异项','发生日','收到日','入账期间','金额'],[
      ['迟到发票<small>FAKE_FP-0928</small>','09-28','10-09','10 月','48,000'],
      ['迟到发票<small>FAKE_FP-0930</small>','09-30','10-12','10 月','26,500'],
      ['采购入库<small>FAKE_RK-1029</small>','10-29','<span class=am>未收</span>','10 月','9,800'],
      ['跨月结算<small>FAKE_JS-1031</small>','10-31','11-01','10 月','1,700']])
    inner='<div class=sec style="padding:6px 16px 0">10 月 '+chip('试结','am')+'</div>'+g(t,'差异清单')+g(cells(C('合计','86,000','am'),C('迟到发票','2 张'),C('待收资料','1 项')))
    return P('月末试结 › 差异清单','差异清单',inner,lt)
sheet('N07','月末试结','月末试结','公司领导、运维；试结可反复重算，不锁账；迟到发票作为差异项列出',[n07a(),n07b(),n07a(True)])
# ---------------- N09
def n09a(lt=False):
    def it(t,stage,k,txt):
        return '<div class=rw style="min-height:62px"><div class=a><div style="font-weight:600">%s</div><div class=s style="font-size:12px;color:#43464A;margin-top:3px">%s</div></div><div>%s</div></div>'%(t,txt,chip(stage,k))
    items=it('补货三级螺纹 18','回款已齐','gn','关联销售 5 吨，账本毛利 2,500 元')+it('12×9 压库降价','回款中','am','关联销售 12 吨，账本毛利 3,600 元')+it('询价补货 12×9','未回款','','关联销售 8 吨，账本毛利 1,900 元')
    inner=tabs('本月','本季')+g(cells(C('建议','24'),C('领导采纳','11'),C('关联销售','25 吨'),C('账本毛利','8,000 元'),cls='c4'),'建议结果')+g(items,'已采纳并出单')
    return P('AI › 建议结果账（公司领导）','建议结果账',inner,lt)
def n09b(lt=False):
    st='''<div class=step><div class=no>1</div><div class=bd><b>AI 建议</b><div class=s>10-08 压库降价 12×9 25 吨</div></div></div>
<div class=step><div class=no>2</div><div class=bd><b>领导决定</b><div class=s>FAKE_马总 采纳 10-08</div></div></div>
<div class=step><div class=no>3</div><div class=bd><b>单据</b><div class=s>提计划 FAKE_P1009 已出库 12 吨</div></div></div>
<div class=step><div class=no am>4</div><div class=bd><b>回款</b><div class=s>已到账 6 吨，余 6 吨未到</div></div><div>%s</div></div>
<div class=step><div class=no>5</div><div class=bd><b>账本毛利</b><div class=s style="color:#25272A;font-size:13px;margin-top:3px">关联销售 12 吨，账本毛利 3,600 元</div></div></div>'''%chip('回款中','am')
    st=st.replace('class=no am','class="no am"')
    fee=g(cells(C('运费','已录'),C('利息','未算','am'),C('杂费','缺','am'))+'<div class=rw><div class=a>净收益</div><div class=b>不出</div><div style="margin-left:8px">%s</div></div>'%chip('费用不全','am'),'费用')
    return P('建议结果账 › 压库降价 12×9','建议结果',g(st,'链路')+fee,lt)
sheet('N09','AI建议结果账','AI 建议结果账','公司领导；建议→领导决定→单据→回款→账本毛利；只写关联销售吨数与账本毛利；费用不全不出净收益',[n09a(),n09b(),n09a(True)])
# ---------------- N08
def n08(used,lt=False):
    lim=800; left=lim-used; need=67
    ok=left>=need
    txt='够。补 200 吨约 67 万，在可用范围内。' if ok else '不够。补 200 吨约 67 万，超出可用 %d 万。'%(need-left)
    cl=cells(C('额度','%d 万'%lim),C('已用','%d 万'%used),C('可用','%d 万'%left,'' if ok else 'am'))
    body='<div class=chat><div class=um>这周补 200 吨三级螺纹，钱够吗</div><div class=ar>%s<div class=at>%s<div class=g style="padding:8px 14px 10px">%s<div style="margin-top:4px;font-size:12px;color:#5F6368">可用现金 FAKE_建龙 预付额度%s</div></div></div></div></div>'%(_mc.av(28),txt,cl,SRC)
    body+='<div class=ib>问点什么<s>↑</s></div>'
    return P('问 AI','问 AI',body,lt,False)
sheet('N08','智能体可用现金','智能体可用现金','公司领导、贸易分公司领导、运维问资金时；数取对 FAKE_建龙 的预付额度台账，现有数据，不另录入',[n08(560),n08(760),n08(560,True)])
