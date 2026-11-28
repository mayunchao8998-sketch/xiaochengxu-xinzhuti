# -*- coding: utf-8 -*-
from lib import *
# 一、approve「改为客户」弹窗：公司全称 + 所属单位（样式同「改为内部四岗」那张 sheet，approve/index.wxml:223）
bg='<div class=glass style="margin-top:4px"><div class=sec>在册人员 · 改角色</div><div class=row2><div class=a><div class=b>贸易分公司 · FAKE_用户甲 · 业务经理</div></div><span class=pill>改角色</span></div><div class=row2><div class=a><div class=b>集采分公司 · FAKE_用户乙 · 库管</div></div><span class=pill>改角色</span></div></div>'
def sh(unit,err=False):
    u='<b style="margin-left:14px">%s</b>'%unit if unit else '<span style="margin-left:14px;color:#80848A">请选择</span>'
    return '<div class=sheetw></div><div class=sheet><div class=grab></div><div class=st>FAKE_用户甲 改为客户<span class=x>✕</span></div><div class=inp style="color:#80848A">公司全称</div><div class=inp>所属单位%s<span class=arr style="margin-left:auto;color:#80848A">›</span></div>%s<div class=btn style="margin:14px 0 0">确定改</div></div>'%(u,'<div style="color:#8F4F43;font-size:13px;margin:8px 4px 0">请选择所属部门、科室或分公司</div>' if err else '')
a1=ph('审批',bg,sh('')); a2=ph('审批',bg,sh('贸易分公司')); a3=ph('审批',bg,sh('',True))
out('审批页 · 改为客户：补「所属单位」','改为客户的弹窗在「公司全称」下加一行「所属单位」，控件、取值（27 项单位表）、报错文案与「改为内部四岗」那张弹窗一致；不选点「确定改」报错、不放行。除闻喜库、运维外全员必选单位，客户也选（10-03 用户令）。',G(cell('① 未选单位',a1),cell('② 已选单位',a2),cell('③ 未选点「确定改」',a3)),'审批-改为客户-所属单位',3,1000)
# 二、出入库流水：业务日期 + 录入时间 + 「最近录入」
def row(party,mgr,pcs,tons,plate,spec,d,ct):
    return '<div class=row2 style="flex-wrap:wrap"><div class=a><div class=b>%s · %s</div><div class=s>%s　%s</div></div><span class=b style="font-size:20px;color:#3E5A4A">+%s<span style="font-size:12px;color:#80848A">吨</span></span></div>'%(party,mgr,plate,spec,tons)+cells(('件数',pcs,0),('业务日期',d,0),('录入时间','<span style="font-size:14px;white-space:nowrap">%s</span>'%ct,0))
chips=lambda on:'<div class=seg style="margin-bottom:10px">%s</div>'%''.join('<div class="%s" style="font-size:12px">%s</div>'%('on' if t==on else '',t) for t in ['全部','未结算','未开票','最近录入'])
top=lambda on:'<div class=seg style="margin-bottom:8px"><div class=on>出入库流水</div><div>库存台账</div></div><div class=row2><span class=a>2026 年 10 月</span><span class=arr style="color:#80848A">切换 ›</span></div>'+chips(on)
r1=row('FAKE_客户乙','FAKE_用户',12,'32.500','晋A·*****','Φ16 × 12m','10-03','10-04 14:32')
r2=row('FAKE_客户乙','FAKE_用户',8,'18.200','晋B·*****','Φ20 × 9m','10-03','10-03 17:05')
r3=row('FAKE_客户乙','FAKE_用户',6,'11.800','晋C·*****','Φ25 × 9m','09-30','—')
dl=lambda t:'<div class=sec style="margin:6px 4px">%s</div>'%t
cs='<style>.dev .ph{height:720px!important}.cells .n{font-size:17px!important}.cells .ce{padding:4px 0!important}.cells{margin-top:4px!important}.row2{min-height:0!important;padding-top:6px!important;padding-bottom:2px!important}</style>'
l1=ph('流水',cs+top('全部')+dl('10-03')+'<div class=glass style="padding-top:4px;padding-bottom:4px">'+r1+'</div>'+dl('09-30')+'<div class=glass>'+r3+'</div>',tabbar(['看板','提货','入库','流水','我的'],'流水'))
l2=ph('流水',cs+top('最近录入')+dl('10-04 录入')+'<div class=glass>'+r1+'</div>'+dl('10-03 录入')+'<div class=glass>'+r2+'</div>',tabbar(['看板','提货','入库','流水','我的'],'流水'))
out('出入库流水：业务日期、录入时间、「最近录入」','每行三格：件数、业务日期（磅单日期，分日分组仍按它）、录入时间（服务端 createTime）。筛选条加「最近录入」：改按录入时间倒序、分组标签换成录入日，不改业务日期含义。旧记录没有可信录入时间的显示「—」，不伪造、不回填（实施计划 3.9）。',G(cell('默认 · 按业务日期分组',l1),cell('选「最近录入」',l2)),'流水-录入时间与最近录入',2,1000)
