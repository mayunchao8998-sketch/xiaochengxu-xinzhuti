# -*- coding: utf-8 -*-
from mE_common import *
def mode(t, cel=False): return pc(t, 'cel' if cel else '', svg(ICON_THINK, '#1F5A5C' if cel else '#43464A', 16, 1.9))
def pg(kind):
    b = TOP() + UM('三级螺纹 25 还剩几吨') + ANS
    if kind == 'old': return b + IBX()
    if kind == 'auto': return b + IBX(mid=mode('自动'))
    if kind == 'deep':
        b = TOP() + UM('三级螺纹 25 上月毛利为什么低')
        b += '<div class=gl style="margin:16px 16px 0 56px;padding:12px 16px"><div style="display:flex;align-items:center;gap:12px;min-height:44px"><span class=dts style="display:flex;gap:6px"><i style="width:8px;height:8px;border-radius:50%%;background:rgba(66,146,150,.75)"></i><i style="width:8px;height:8px;border-radius:50%%;background:rgba(66,146,150,.5)"></i><i style="width:8px;height:8px;border-radius:50%%;background:rgba(66,146,150,.25)"></i></span><span style="font-size:14px;color:#43464A">正在多想一会</span><span style="margin-left:auto">%s</span></div>%s</div>' % (pc('停止'), GRID([('预计耗时（秒）', '15'), ('已等待（秒）', '6')]))
        return b + IBX(mid=mode('多想', True), send='stop')
def sheet(sel):
    rows = [('自动', '—', '—'), ('快答', '3', '1'), ('多想', '15', '3')]
    h = ''
    for n, t, q in rows:
        h += '<div class="opr%s"><span>%s</span><div class=rt><div><div class=k>预计耗时（秒）</div><div class=v>%s</div></div><div><div class=k>额度（次）</div><div class=v>%s</div></div></div></div>' % (' on' if n == sel else '', n, t, q)
    return SH('回答方式', h)
r1 = [FR('改前　输入栏只有拍单据和发送', pg('old')), FR('改后　输入栏多一个档位胶囊，默认自动', pg('auto'))]
r2 = [FR('改后　点胶囊：半屏三选一，列出预计耗时与额度', pg('auto'), False, sheet('自动')), FR('改后　选多想：胶囊染青瓷，等待区写预计耗时', pg('deep'))]
r3 = [FR('改后 .lite　档位胶囊', pg('auto'), True), FR('改后 .lite　选择半屏', pg('auto'), True, sheet('快答'))]
build('L380-多想快答档位', 'L380 领导手动选「多想一会」与「快答」', '公司领导、贸易分公司领导的问 AI 页。三档：自动、快答、多想。第三排 .lite 降级。', [r1, r2, r3])
