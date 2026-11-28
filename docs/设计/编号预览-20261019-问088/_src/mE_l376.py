# -*- coding: utf-8 -*-
from mE_common import *
def RETRY(n=2, sec=4, fail=False):
    if fail:
        return ('<div class="gl" style="margin:16px 16px 0 56px;padding:12px 16px"><div style="font-size:14px;color:#43464A;margin-bottom:4px">网络不稳，没有查到</div>%s<div style="display:flex;justify-content:flex-end;margin-top:8px">%s</div></div>'
                % (GRID([('已重试（次）', '3'), ('共（次）', '3')]), pc('重新提问', 'cel')))
    return ('<div class="gl" style="margin:16px 16px 0 56px;padding:12px 16px"><div style="display:flex;align-items:center;gap:12px;min-height:44px"><span class=dts style="display:flex;gap:6px"><i style="width:8px;height:8px;border-radius:50%%;background:rgba(66,146,150,.75)"></i><i style="width:8px;height:8px;border-radius:50%%;background:rgba(66,146,150,.5)"></i><i style="width:8px;height:8px;border-radius:50%%;background:rgba(66,146,150,.25)"></i></span><span style="font-size:14px;color:#43464A">网络不稳，正在重试</span><span style="margin-left:auto">%s</span></div>%s</div>'
            % (pc('停止'), GRID([('第几次', str(n)), ('共（次）', '3'), ('倒计时（秒）', str(sec))])))
def ai(kind):
    b = TOP() + UM('三级螺纹 25 还剩几吨')
    b += WAIT('正在查库存…') if kind == 'old' else (RETRY() if kind == 'new' else RETRY(fail=True))
    return b + IBX(send='stop', dis=True)
def ex(kind):
    b = TOP() + UM('导出张一这月流水')
    if kind == 'old': b += WAIT('正在生成流水文件…', False)
    elif kind == 'new': b += RETRY()
    return b + IBX(send='stop', dis=True)
r1 = [FR('改前　问 AI 等待态：只有转圈和一句话', ai('old')), FR('改后　状态区：第几次、共几次、倒计时，写明原因', ai('new'))]
r2 = [FR('改前　导出等待态：只有转圈', ex('old')), FR('改后　导出等待态：同一状态区', ex('new'))]
r3 = [FR('改后　三次用完：写明已重试次数，给重新提问', ai('fail')), FR('改后 .lite　重试状态区', ai('new'), True)]
build('L376-弱网重试', 'L376 弱网重试：状态区写明第几次与倒计时', '全岗位问 AI 页、导出的等待态。每排左右各一格；第三排左为用完次数，右为 .lite 降级。', [r1, r2, r3])
