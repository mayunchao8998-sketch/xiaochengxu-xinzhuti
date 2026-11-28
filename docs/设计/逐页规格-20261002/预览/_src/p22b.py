# -*- coding: utf-8 -*-
# 22 补帧：建议执行后的结果展示（tradeResults 的 myResults／summary.results）。数据均为合成。
from p22 import *
common.CSS+='''
.rs{padding:12px 14px 12px;position:relative}.rs+.rs{border-top:1px solid var(--line)}
.rs .h{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:700;line-height:1.35}.rs .h .gcap{margin-left:auto}
.rs .nq{margin-top:8px}.rs .nq+.nq{margin-top:10px}
.rs.na .h{font-weight:600}.rs .na2{margin-left:auto;font-size:14px;font-weight:600;color:var(--ink3)}
.lite .rs+.rs{border-top:1px solid #D9D5CC}
'''
UNK='<span style="color:var(--ink4)">未知</span>'
def res(t,qty,pend,part=False):
    return '<div class="rs"><div class="h">%s%s</div>%s</div>'%(t,gc('部分','w') if part else '',nq(('数量',qty,'吨'),('待核数量',pend,'吨'),('回款阶段',UNK,'')))
def resna(t): return '<div class="rs na"><div class="h"><span class="dot d-w" style="margin:0"></span>%s<span class="na2">暂不可用</span></div></div>'%t
def mysec(ts='截至 10-04 09:30',inner=''): return sec('执行结果',ts)+(inner)
def summ(n,q,p,g,part=False):
    pv='<span style="color:var(--warnfg)">%s</span>'%p if part else p
    return '<div class="rs">'+nq(('任务数',n,'个'),('数量合计',q,'吨'),('待核合计',pv,'吨'))+nq(('毛利合计',g,'' if g=='—' else '万元','up' if g.startswith('+') else ''),('回款阶段',UNK,''),('',' ',''))+'</div>'
def summna(): return '<div class="rs na"><div class="h"><span class="dot d-w" style="margin:0"></span>公司汇总<span class="na2">暂不可用</span></div></div>'
def empty(): return '<div class="rs" style="text-align:center;color:var(--ink3);font-size:15px;padding:22px 14px">暂无执行结果</div>'
def blk(inner,ts='截至 10-04 09:30'): return sec('执行结果',ts)+card(inner,'padding:0')
def boss(title,inner,leg=None,cls=''):
    sg=seg(['待我决定<i>3</i>','正在跟进','观察机会','已关闭'],0)
    r=tkrow('d-e','需要决定：HRB400E Φ25 老库存 80.000 吨怎么出',mini(('库龄','62 天')),gc('10-08 前','w'),'80.000','吨')
    t=pg(h1('山晋智能体建议',SCOPE)+blk(inner)+'<div style="height:6px"></div>'+sg+'<div style="height:10px"></div>'+card(r))+tabbar(TB['boss'],1)+mk(1,350,150)
    return frame(cls,title,t,leg)
def sales(title,inner,leg=None,cls='',ts='截至 10-04 09:30'):
    sg=seg(['待我核实<i>2</i>','跟进中','已反馈'],0)
    r=tkrow('d-w','山西某某建设 Φ25 近期还要不要','客户归属：你',gc('10-06 前','w'),'40.000','吨')
    t=pg(h1('山晋智能体建议',gc('我的客户'))+blk(inner,ts)+'<div style="height:6px"></div>'+sg+'<div style="height:10px"></div>'+card(r))+tabbar([('▦','看板'),('▤','计划'),('≡','流水'),('☺','我的')],1)+mk(1,350,150)
    return frame(cls,title,t,leg)
def main():
    F=[
     boss('执行结果 · 领导汇总 · 正常',summ('4','186.400','0.000','+2.866'),['领导：「执行结果」放在列表标题下、页签上方，一块玻璃，公司汇总两行数格；毛利合计由分换万元','回款阶段本版一律「未知」，中灰字，不写 0、不写「未回款」']),
     boss('执行结果 · 领导汇总 · 部分（有待核）',summ('4','186.400','12.000','+2.866',True),['待核合计大于 0 即部分：待核数字转暖色，其余照常']),
     boss('执行结果 · 领导汇总 · 暂不可用',summna(),['超过上限回包只有 unavailable：整块只写「暂不可用」，不出任何数字，不当 0']),
     boss('执行结果 · 领导汇总 · 空',empty()),
     sales('执行结果 · 业务经理本人 · 正常',res('山西某某建设 Φ25 补货','40.000','0.000')+res('晋城某某工程 Φ18 交期','12.000','0.000'),['各岗只看自己任务：每任务一条，标题＋数量／待核数量／回款阶段三格；无金额、无成本']),
     sales('执行结果 · 业务经理本人 · 部分',res('山西某某建设 Φ25 补货','40.000','8.000',True)+res('晋城某某工程 Φ18 交期','12.000','0.000'),['有待核数量即部分：标题右侧琥珀胶囊「部分」']),
     sales('执行结果 · 业务经理本人 · 单条暂不可用',res('山西某某建设 Φ25 补货','40.000','0.000')+resna('晋城某某工程 Φ18 交期')+res('太原某某工程 Φ20 提货','25.000','0.000'),['单任务读取失败：只这一条写「标题＋暂不可用」，标题取列表里已有的那条；列表里找不到则整行不出，不写编号；其余照常']),
     sales('执行结果 · 业务经理本人 · 空',empty()),
     sales('执行结果 · 业务经理本人 · .lite 降级态',res('山西某某建设 Φ25 补货','40.000','8.000',True)+resna('晋城某某工程 Φ18 交期'),cls='lite'),
     boss('执行结果 · 领导汇总 · 毛利缺金额',summ('4','186.400','0.000','—'),['有结果缺金额（grossFen 为 null）：毛利合计写「—」，不写 0；其余照常']),
    ]
    write('22-AI贸易执行结果',F)
if __name__=='__main__': main()
