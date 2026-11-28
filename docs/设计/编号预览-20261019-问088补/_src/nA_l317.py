# -*- coding: utf-8 -*-
from nA_common import *
gen.CSS += '''
.eid{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;border-radius:16px;font-size:12px;font-weight:600;color:#1F5A5C;position:relative;background:linear-gradient(158deg,rgba(92,170,172,.30),rgba(66,146,150,.15) 52%,rgba(255,255,255,.42));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.4);font-variant-numeric:tabular-nums}
.eid:after{content:'';position:absolute;left:0;right:0;top:50%;height:44px;transform:translateY(-50%)}
.lite .eid{background:#CDE5E4;box-shadow:none}
.erw{display:flex;align-items:center;gap:8px;margin:8px 16px 0 56px}
.qres{margin:12px 16px 0;padding:12px 16px}
'''
CP = svg('M9 9h10v10H9zM5 15V5h10', '#1F5A5C', 14, 2)
def chat(eid, toast=False):
    b = HD() + UM(QQ)
    b += A('没能连上，检查一下网络再点「重答」。', '', '')
    b += '<div class=erw>%s%s</div>' % (pc('重新回答', 'cel'), ('<span class=eid>编号 E-7K3F%s</span>' % CP) if eid else '')
    return b + IBX() + ('<div class=toastx>已复制编号</div>' if toast else '')
def ops(found=True):
    b = THEAD('AI 使用统计') + '<div class=glab style="font-size:12px;color:#5F6368;padding:16px 24px 0">按编号查</div>'
    b += '<div class=sbx style="margin-top:8px">%sE-7K3F<i class=cur></i></div>' % svg('M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4', '#5F6368', 18, 2)
    if found:
        b += '<div class="qres gl"><div style="display:flex;align-items:center;gap:8px;min-height:32px"><span class=tag3>超时</span><span style="font-size:12px;color:#5F6368">10-19 09:41:07</span></div>' + GRID([('步骤', '查库存'), ('状态码', '504'), ('用时（秒）', '20')]) + '<div style="display:flex;justify-content:flex-end;margin-top:8px">%s</div></div>' % pc('看日志', 'cel')
    return b
gen.CSS += '''
.sbx{display:flex;align-items:center;gap:8px;height:44px;margin:12px 16px 0;padding:0 16px;border-radius:22px;background:rgba(255,255,255,.6);box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,50,40,.1);font-size:15px;color:#25272A}
.lite .sbx{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}
'''
rows = [
 [fr('L317 改前　出错只有一句话，反馈时没法指到哪一次', chat(False)), fr('L317-1 改后　错误行多一枚「编号 E-7K3F」，点一下复制', chat(True))],
 [fr('L317-2 点编号：复制，提示已复制', chat(True, True)), fr('L317-3 运维　AI 使用统计页「按编号查」：输入编号，直接出那一次的步骤、状态码、用时', ops())],
 [fr('L317-1 .lite　错误行编号', chat(True), True), fr('L317-3 .lite　按编号查', ops(), True)],
]
bld('L317-错误行短编号', 'L317 错误行带短编号，反馈报编号，运维按号查日志', '全岗位错误态；运维在 AI 使用统计页按号查。落点：aiask 错误行、aistats。第三排为 .lite 降级。', rows)
