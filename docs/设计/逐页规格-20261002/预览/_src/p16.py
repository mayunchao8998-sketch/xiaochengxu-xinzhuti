# -*- coding: utf-8 -*-
import common
from common import *
common.CSS+='.ph.sm{height:420px}'
def f(title,card,cls='',lg=None,marks=''):
    return frame(cls+' sm',title,'<div class="pg" style="top:60px">'+card+'</div>'+marks,lg)
CUST=('山西某某建设工程集团有限责任公司太原第三分公司','张建国','客户','138****5521')
L=['先单位、后姓名：单位一行在上，姓名在下且字号最大','单位过长单行省略，不换行、不缩小']
A=[f('A 保留品牌字 · 客户（长公司名）',uc(*CUST[:1],*CUST[1:]),lg=L+['左上「山晋国贸」保留；单位行已是「山晋国贸」时左上不出，不重复'],marks=mk(1,150,120)+mk(2,150,150)),
 f('A · 分公司领导',uc('晋城分公司','李某某','分公司领导','139****0021')),
 f('A · 科室',uc('财务科','王某某','科室','137****8812')),
 f('A · 公司领导／运维（单位行＝山晋国贸，左上不重复）',uc('山晋国贸','马某某','运维','150****3388')),
 f('A · .lite 降级（客户）',uc(*CUST[:1],*CUST[1:]),cls='lite')]
B=[f('B 去掉品牌字 · 客户（长公司名）',uc(CUST[0],*CUST[1:],brand=False)),
 f('B · 分公司领导',uc('晋城分公司','李某某','分公司领导','139****0021',brand=False)),
 f('B · 公司领导／运维',uc('山晋国贸','马某某','运维','150****3388',brand=False)),
 f('B · .lite 降级',uc(CUST[0],*CUST[1:],brand=False),cls='lite')]
write('16-我的页身份卡-新旧两版',A+B)
