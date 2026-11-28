# -*- coding: utf-8 -*-
# ② AI 运行状态运维出口（审核 10-10 派，总清单第 77 行）。落在 aistats 页「按功能」之后、「岗位额度」之前
from p10 import *
CSS11='''<style>
.u .ai{padding:13px 16px;border-bottom:.5px solid rgba(120,108,92,.14)}.u .ai:last-child{border:0}
.u .at{display:flex;align-items:center;justify-content:space-between}.u .an{font-size:15px;font-weight:600;color:#2A251C}
.u .ar{display:flex;align-items:center;gap:8px}.u .go{font-size:13px;color:#3E5240;font-weight:600}
.u .gl2{font-size:12px;color:#766F65;padding:14px 6px 8px}
.u .hdai{padding:6px 6px 8px;font-size:26px;font-weight:700;color:#2A251C}
.u .ask{margin:0 16px;padding:11px 14px;border-radius:22px;background:rgba(255,255,255,.7);box-shadow:0 0 0 .5px rgba(120,108,92,.18);font-size:14px;color:#2A251C;display:flex;align-items:center;justify-content:space-between}
.u .ask.off{color:#A29A8F;background:rgba(118,112,104,.10);box-shadow:none}
.u .bub{margin:8px 16px;padding:12px 14px;border-radius:16px;background:rgba(255,255,255,.7);font-size:14px;color:#2A251C}
.u .inbar{position:absolute;left:16px;right:16px;bottom:28px;height:46px;border-radius:23px;display:flex;align-items:center;justify-content:space-between;padding:0 16px;background:rgba(118,112,104,.10);font-size:14px;color:#A29A8F}
.u .btn2{display:inline-block;padding:7px 14px;border-radius:14px;background:rgba(255,255,255,.9);box-shadow:0 0 0 .5px rgba(120,108,92,.18);font-size:13px;font-weight:600;color:#3E5240}
</style>'''
def tg(t,c): return '<span class="tg %s"><i></i>%s</span>'%(c,t)
def ai(name,state,cls,cells,act): return '<div class=ai><div class=at><span class=an>%s</span><span class=ar>%s<span class=go>%s</span></span></div>%s</div>'%(name,tg(state,cls),act,CSt(*cells))
def stat(rows):
    return '<div class=hd2><span class=bk>‹</span><b>AI 使用统计</b></div><div class=pg><div class=gl2 style="padding-top:0">运行状态</div><div class=gl>'+''.join(rows)+'</div></div>'
R_OK=ai('AI 助手','正常','ok',[('最后成功','10-10 09:12')],'')
R_BUD=ai('每日批量','预算用完','am',[('原因','岗位额度已满'),('最后成功','10-09 18:00')],'调额度 ›')
R_SW=ai('客户侧 AI','总开关已关','gr',[('原因','运维手动关闭'),('最后成功','10-08 17:40')],'去开启 ›')
R_SRC=ai('定时研判','来源不认','am',[('原因','定时器来源未登记'),('最后成功','10-09 06:00')],'查看 ›')
R_FACT=ai('库龄提醒','事实源缺','am',[('原因','库存快照缺少今日'),('最后成功','10-09 06:00')],'查看 ›')
R_TO=ai('AI 自检','超时','am',[('原因','模型 30 秒无回应'),('最后成功','10-10 08:50')],'重试 ›')
R_NT=ai('到期通知','通知失败','am',[('原因','订阅消息被拒'),('最后成功','10-09 18:00')],'重发 ›')
f1=U(stat([R_OK,R_BUD,R_SW,R_SRC]))
f2=U(stat([R_FACT,R_TO,R_NT]))
def sheet(title,state,cls,cells,btns):
    return '<div class=hd2><span class=bk>‹</span><b>AI 使用统计</b></div><div class=pg><div class=gl2 style="padding-top:0">运行状态</div><div class=gl>'+R_BUD+R_TO+'</div></div><div class=shadow></div><div class=sh><div class=grab></div><div class=at style="margin-bottom:10px"><span class=sht style="margin:0">%s</span>%s</div>%s<div class=ft style="position:static;padding:16px 0 0">%s</div></div>'%(title,tg(state,cls),CSt(*cells),btns)
f3=U(sheet('AI 自检','超时','am',[('原因','模型 30 秒无回应'),('最后成功','10-10 08:50'),('已连续失败','2次')],'<div class=bt>关闭</div><div class="bt main">立即重试</div>'))
f3b=U('<div class=hd2><span class=bk>‹</span><b>AI 使用统计</b></div><div class=pg><div class=gl2 style="padding-top:0">运行状态</div><div class=gl>'+ai('AI 自检','正常','ok',[('最后成功','10-10 10:21')],'')+R_BUD+'</div></div>')
f4=U('<div class=pg><div class=hdai>计划</div><div class=ask><span>问AI</span><span class=go style="color:#8C867C">›</span></div></div>')
f5=U('<div class=pg><div class=hdai>计划</div><div class="ask off"><span>问AI</span>%s</div></div>'%tg('暂不可用','gr'))
f6=U('<div class=hd2><span class=bk>‹</span><b>AI 助手</b></div><div class=pg style="padding-top:20px"><div class=bub style="margin:0">今天哪几个规格库存最紧？</div></div><div class=inbar><span>问点什么</span>%s</div>'%tg('暂不可用','gr'))
f7=U('<div class=pg><div class=hdai>计划</div></div>')
body=CSS10+CSS11+'<div class=lab>A · 运维看的块（落在 AI 使用统计页「按功能」之后、「岗位额度」之前；每能力一行：状态｜原因｜最后成功｜处理）</div>'+G(cell('A1 · 一屏 4 行：正常 / 预算 / 开关 / 定时来源',f1),cell('A2 · 下滑：事实源 / 超时 / 通知失败',f2),cell('A3 · 点「重试 ›」半屏：原因＋最后成功＋就地处理',f3),cell('A4 · 重试成功后该行回「正常」',f3b))+'<div class=lab>B · 业务页（只给状态，不写原因、不写说明）</div>'+G(cell('B1 · 平时：入口照旧',f4),cell('B2 · 临时不可用（预算/超时等）：入口灰态＋状态点',f5),cell('B3 · 对话页：输入条灰态＋状态点',f6),cell('B4 · 总开关关：入口整个不出现，页面与无 AI 时完全一致',f7))
out('AI 运行状态与停用显示（补画）','总清单第 77 行：预算缺、开关关、定时来源不认、事实源缺、超时、通知失败 → 原因＋最后成功时间＋运维出口。仅运维／领导只读可见块；业务页只显状态。',body,'AI运行状态',4,1400)
