# -*- coding: utf-8 -*-
from mA_common import *
Q = '螺纹还有多少'
def ask_old(opts, lite):
    return TOP() + UM(Q) + AN(TX('你问的是哪一种？') + prow(*opts))
def ans(first, sc, cs, tail, lite):
    return TOP() + UM(Q) + AN(tk(first) + '<div style="height:8px"></div>' + cells(cs), sc) + tail
def build(lite):
    r1b = ask_old(['三级螺纹 25', '三级螺纹 32', '盘螺 8'], lite)
    r1a = ans('按 三级螺纹 25 查的', '查了：库存、待出库', [('在库（吨）', '86.400'), ('待出（吨）', '28.000'), ('可用（吨）', '58.400')], '<div style="margin:8px 16px 0 56px">%s</div>' % prow(('换成 三级螺纹 32'), ('换成 盘螺 8')), lite)
    r2b = TOP() + UM(Q) + AN(TX('你问的是哪个仓？') + prow('太原仓', '晋中仓'))
    r2a = TOP() + UM(Q) + AN(tk('按 太原仓 查的') + '<div style="height:8px"></div>' + cells([('在库（吨）', '312.500'), ('待出（吨）', '96.000'), ('可用（吨）', '216.500')]) + '<div class=tx2 style="margin-top:12px">查的是你管的太原仓，对吗？</div>' + prow(('对', True), '换成 晋中仓'), '查了：库存、待出库')
    return r1b, r1a, r2b, r2a
b1, a1, b2, a2 = build(False)
c1, d1, _, _ = build(True)
rows = [pair('改前　业务经理问含糊的只读查询：先反问选项', '改后　先按最可能的一种答，首行标「按…查的」，旁挂「换成…」胶囊', b1, a1),
        pair('改前　库管问：先反问仓库', '改后　先答其所管仓，再带一句确认', b2, a2),
        pair('改前　.lite 降级', '改后　.lite 降级（首行标记＋换成胶囊）', c1, d1, True)]
mk('L017-含糊先答再核对', 'L017 含糊的只读查询：先按最可能的理解答，再核对', '落点：问 AI 对话页回答卡。写单据、涉及钱的仍先问，不在此图。左改前、右改后；第三排为 .lite 降级。', rows)
