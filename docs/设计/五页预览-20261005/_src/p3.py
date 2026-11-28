# -*- coding: utf-8 -*-
from lib import *
# 各岗首屏化：不动看板首屏（D14 冻结），格名一律可追到代码，对照表见 说明.md
row=lambda a,b,p:'<div class=row2><div class=a><div class=b>%s</div><div class=s>%s</div></div><span class=pill>%s</span></div>'%(a,b,p)
boss=ph('审批','<div class=glass><div class=sec>今天要处理</div>'+cells(('需用计划','2',1),('单据申请','3',1),('注册申请','1',1))+row('P20261004-018 客户甲','合计 32.500 吨','待批')+'</div>',tabbar(['审批','看板','流水','我的'],'审批'))
sales=ph('计划','<div class=glass><div class=sec>今天要处理</div>'+cells(('客户计划待审核','3',1),('计划待补车牌','1',1),('锁货待补司机','1',1))+row('P20261004-018 客户甲','1 车','待审核')+'</div>',tabbar(['看板','计划','流水','我的'],'计划'))
kt=tabbar(['看板','出入库','流水','我的'],'出入库',('出入库',))
keep=ph('出入库','<div class=glass><div class=seg><div class=on>提货</div><div>入库</div></div>'+cells(('提货申请单待导出','2',1),('出库单待确认','1',1))+row('CK20261004-07　32.500 吨','客户甲','待导出')+'</div>',kt)
keep2=ph('出入库','<div class=glass><div class=seg><div>提货</div><div class=on>入库</div></div>'+cells(('到货通知单待导出','1',1))+row('Φ16 × 12m　32.500 吨','晋A·***** · 今天','待导出')+'</div>',kt)
buy=ph('结算','<div class=glass><div class=sec>今天要处理</div>'+cells(('采购单待对结算','2',1))+row('供应商甲 10 月上期','FAKE_供应商甲','待对结算')+'</div>',tabbar(['看板','结算','流水','我的'],'结算'))
out('各岗首屏化：「今天要处理」','看板首屏冻结（D14），不动；把各岗待办放到各岗落地页签首屏。格子按该岗 qTodo 实际有的项显示，有几项画几格，不凑数；格名为原文缩写，对照表见 说明.md。点格只看该类；数为 0 时显示「没有」。领导放审批页，业务经理放计划页，库管放「出入库」页签（用户 10-04 定 A：提货、入库合成一个页签、页内分段，4 个页签），提货段放两格、入库段放一格，物采放结算页。',G(cell('领导 · 审批页',boss),cell('业务经理 · 计划页',sales))+G(cell('库管 · 出入库 · 提货段',keep),cell('库管 · 出入库 · 入库段',keep2),cell('物采 · 结算页',buy)),'各岗首屏化',3,1420)
# settle 跨岗一致：格名照 cloudfunctions/api/index.js 13476～13526 原文缩写，对照表见 说明.md
st_tab=ph('结算','<div class=glass><div class=sec>今天要处理</div>'+cells(('采购单待对结算','2',1))+'</div>',tabbar(['看板','结算','流水','我的'],'结算'))
sale_cells=lambda a,b,c,d:cells(('计划待补车牌',a,1),('锁货待补司机',b,1),('待开结算单',c,1),('待开销项票',d,1))
sale_list='<div class=glass><div class=sec>销售待结算</div><div class=row2><div class=a><div class=b>CK20261004-07　32.500 吨</div><div class=s>客户甲</div></div><span class=pill>待结算</span></div></div>'
st_sub=ph('结算','<div class=glass><div class=sec>今天要处理</div>'+sale_cells('1','1','2','3')+'</div>'+sale_list,'',back=True)
st_ops=ph('结算','<div class=glass><div class=sec>今天要处理</div><div class=row2><span class=a style="color:#80848A">没有</span></div></div>'+sale_list,'',back=True)
out('settle 跨岗一致','物采从页签进（无返回键、底栏在）；业务经理、运维从「我的」子页进（有返回键、无底栏）；库管、领导、客户、闻喜库进不来。三帧页头、「今天要处理」标题相同，格子按各岗 qTodo 实际项显示。运维的「我的待办」只含亲手办的计划/改单/注册审批，链路类待办只进「其他环节」，settle 只取 mine 里的三种，所以运维这里是空，画「没有」。',G(cell('物采 · 页签进入',st_tab),cell('业务经理 · 子页进入',st_sub),cell('运维 · 子页进入',st_ops)),'settle跨岗一致',3,850)
