# -*- coding: utf-8 -*-
import os
from lib import *
H='file://'+os.path.abspath('.')
row=lambda a,b,p:'<div class=row2><div class=a><div class=b>%s</div><div class=s>%s</div></div><span class=pill>%s</span></div>'%(a,b,p)
# 现在：实机看板（今天手机上看到的）＋ role.js:61 的 5 个页签
old='<div class=dev><div class=ph style="padding:0;overflow:hidden"><img style="width:375px;display:block" src="%s/board_now.png">%s</div></div>'%(H,tabbar(['看板','提货','入库','流水','我的'],'看板'))
a_tab=tabbar(['看板','出入库','流水','我的'],'出入库',('出入库',))
a_page=ph('出入库','<div class=glass><div class=seg><div>提货</div><div class=on>入库</div></div>'+cells(('到货通知单待导出','1',1))+row('Φ16 × 12m　32.500 吨','晋A·***** · 今天','待导出')+'</div>',a_tab)
a_page2=ph('出入库','<div class=glass><div class=seg><div class=on>提货</div><div>入库</div></div>'+cells(('提货申请单待导出','2',1),('出库单待确认','1',1))+row('CK20261004-07　32.500 吨','客户甲','待导出')+'</div>',a_tab)
b_tab=tabbar(['看板','提货','入库','我的'],'看板')
b_page=ph('看板','<div class=glass><div class=sec>今天要处理</div>'+cells(('到货通知单待导出','1',1),('提货申请单待导出','2',1),('出库单待确认','1',1))+'<div class=row2><span class=a>流水</span><span class=arr style="color:#80848A">›</span></div></div>',b_tab)
out('库管页签 5 收到 4（定稿 A，用户 10-04 定）','提货与入库合成「出入库」一个页签、页内分段（提货｜入库），流水保留，共 4 个页签。提货段放提货申请单待导出、出库单待确认两格；入库段放到货通知单待导出一格。格名为原文缩写，对照表见 说明.md。',G(cell('现在 5 个（实机看板）',old),cell('定稿 A · 提货段',a_page2),cell('定稿 A · 入库段',a_page)),'库管页签5收4',3,1000)
_R=os.path.abspath('../../../../miniprogram/images/tab');_T=os.path.abspath('../tab图标')
_ic={'看板':_R+'/board%s.png','出入库':_T+'/inout%s.png','流水':_R+'/list%s.png','我的':_R+'/mine%s.png'}
def tab_img(on):
    return '<style>.tb img{width:26px;height:26px;display:block}</style><div class=tb>'+''.join('<div class="%s"><img src="file://%s">%s</div>'%('on' if t==on else '',_ic[t]%('-on' if t==on else ''),t) for t in ['看板','出入库','流水','我的'])+'</div>'
ti=tab_img('出入库')
f_a=ph('出入库','<div class=glass><div class=seg><div class=on>提货</div><div>入库</div></div>'+cells(('提货申请单待导出','2',1),('出库单待确认','1',1))+row('CK20261004-07　32.500 吨','客户甲','待导出')+'</div>',ti)
f_b=ph('出入库','<div class=glass><div class=seg><div>提货</div><div class=on>入库</div></div>'+cells(('到货通知单待导出','1',1))+row('Φ16 × 12m　32.500 吨','晋A·***** · 今天','待导出')+'</div>',ti)
out('库管 · 出入库','提货与入库合成一个页签，页内分段。',G(cell('提货',f_a),cell('入库',f_b),cell('出入库图标 · 未选中｜选中','<div style="width:375px;height:200px;border-radius:24px;background:linear-gradient(165deg,#F2F0EC,#EAE7E2 58%,#E3DFD8);display:flex;align-items:center;justify-content:space-around"><img style="width:81px;height:81px" src="file://'+_T+'/inout.png"><img style="width:81px;height:81px" src="file://'+_T+'/inout-on.png"></div>')),'送用户-库管出入库A',3,1000)
