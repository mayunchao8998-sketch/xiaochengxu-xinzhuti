# -*- coding: utf-8 -*-
from mA_common import *
gen.CSS += '''
.nv{display:flex;align-items:center;justify-content:center;height:44px;margin-top:8px;font-size:16px;font-weight:700;color:#23272B}
.dc{position:relative;margin:12px 16px 0;height:380px;border-radius:16px;overflow:hidden;background:linear-gradient(180deg,rgba(255,255,255,.86),rgba(255,255,255,.62));box-shadow:inset 0 0 0 1px rgba(255,255,255,.7),0 8px 24px -8px rgba(60,66,72,.2)}
.dc .pp2{position:absolute;left:24px;right:24px;top:28px;bottom:28px;background:#fff;border-radius:6px;box-shadow:0 1px 6px rgba(60,66,72,.18);padding:14px 14px;font-size:11px;color:#3A3E44}
.dc .hd{display:flex;justify-content:space-between;font-weight:700;font-size:12px;margin-bottom:10px}
.dc .ln{height:8px;border-radius:4px;background:#E4E5E7;margin:8px 0}
.dc .ln.s{width:60%}.dc .ln.m{width:80%}
.dc.blur .pp2{filter:blur(2.4px)}
.dc.tilt .pp2{transform:rotate(-14deg) scale(.92)}
.dc.small .pp2{left:110px;right:110px;top:150px;bottom:150px;padding:4px;overflow:hidden}
.dc.small .pp2 .ln{height:4px;margin:4px 0}.dc.small .hd{font-size:7px}
.cb{position:absolute;border:2px solid rgba(66,146,150,.9);border-radius:8px;box-shadow:0 0 0 999px rgba(37,39,60,.38)}
.cb.lt{box-shadow:0 0 0 999px rgba(37,39,60,.38)}
.lite .cb{box-shadow:0 0 0 999px rgba(37,39,60,.5)}
.sk4{display:flex;margin:12px 16px 0;border-radius:16px;padding:12px 0;background:linear-gradient(180deg,rgba(255,255,255,.86),rgba(255,255,255,.62));box-shadow:inset 0 0 0 1px rgba(255,255,255,.7),0 4px 16px -8px rgba(60,66,72,.2)}
.sk4>div{flex:1;text-align:center;min-width:0}.sk4 .sv{font-size:20px;font-weight:700;font-variant-numeric:tabular-nums}.sk4 .sk{font-size:11px;color:#5F6368;margin-top:2px}
.lite .sk4,.lite .dc{background:#FAFAF8;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}
.flrow{display:flex;align-items:center;gap:12px;margin:12px 16px 0;padding:12px 16px;border-radius:16px;background:linear-gradient(180deg,rgba(255,255,255,.86),rgba(255,255,255,.62));box-shadow:inset 0 0 0 1px rgba(255,255,255,.7),0 4px 16px -8px rgba(60,66,72,.2);font-size:15px;font-weight:600}
.flrow .ic{width:32px;height:36px;border-radius:6px;background:rgba(92,170,172,.22);display:flex;align-items:center;justify-content:center;font-size:10px;color:#1F5A5C}
.lite .flrow{background:#FAFAF8;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}
.pnl{margin:12px 16px 0;padding:12px 16px;border-radius:16px;background:linear-gradient(180deg,rgba(255,255,255,.86),rgba(255,255,255,.62));box-shadow:inset 0 0 0 1px rgba(255,255,255,.7),0 4px 16px -8px rgba(60,66,72,.2)}
.lite .pnl{background:#FAFAF8;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}
.pnl .tt{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:700;margin-bottom:8px}.pnl .tt .tk{margin-left:auto}
.ty{display:flex;align-items:center;height:48px;border-top:.5px solid rgba(60,66,72,.12);font-size:15px}.ty:first-child{border:0}.ty .nw{margin-left:auto}
'''
def doc(cls='', head='入库单　RK-1012-03'):
    return '<div class="dc %s"><div class=pp2><div class=hd><span>%s</span><span>2026-10-12</span></div><div class="ln"></div><div class="ln m"></div><div class="ln"></div><div class="ln s"></div><div class="ln m"></div><div class="ln"></div><div class="ln s"></div></div></div>' % (cls, head)
def NV(t='拍单据'): return '<div class=nv>%s</div>' % t
# ---- L088 质量门 ----
def l088():
    run = NV() + doc() + '<div style="text-align:center;margin-top:24px;font-size:15px">识别中</div>'
    def gate(tag, cls, w, h, extra=''):
        return NV() + doc(cls) + '<div class=pnl style="margin-top:16px"><div class=tt>%s</div>%s</div>' % (tag, cells([('宽（像素）', w), ('高（像素）', h)] + ([extra] if extra else []), 'cells3')) + barb(('取消', False), ('重拍', True))
    blur = gate(tk('太糊', 'am'), 'blur', '1,280', '960', ('清晰度', '低'))
    small = gate(tk('太小', 'rd'), 'small', '180', '140', ('最短边（像素）', '180'))
    tilt = gate(tk('歪斜', 'am'), 'tilt', '1,280', '960', ('倾斜角（度）', '14'))
    r = [pair('改前　拍糊了也直接进识别', '改后　太糊：不上传，让重拍', run, blur),
         pair('改后　太小：宽或高小于 200 像素', '改后　歪斜：让重拍', small, tilt),
         pair('改后　太糊 .lite 降级', '改后　歪斜 .lite 降级', blur, tilt, True)]
    r[2] = pair('改后　太糊 .lite 降级', '改后　歪斜 .lite 降级', blur, tilt, True)
    mk('L088-图像质量门', 'L088 上传前图像质量门：太糊、太小、歪斜让重拍', '落点：发票、出库单拍照入口。用数格亮出宽高，不写说明性文字；按钮是取消、重拍。第二排为太小与歪斜；第三排为 .lite 降级。', r, h=3 * 890 + 130)
# ---- L101 裁剪保留抬头和编号 ----
def l101():
    def crop(box, head_cut):
        return NV('裁剪') + '<div class=dc style="height:420px;margin-top:12px">' + '<div class=pp2><div class=hd><span>入库单　RK-1012-03</span><span>2026-10-12</span></div><div class=ln></div><div class="ln m"></div><div class=ln></div><div class="ln s"></div><div class="ln m"></div><div class=ln></div><div class="ln s"></div><div class=ln></div><div class="ln m"></div></div><div class=cb style="%s"></div></div>' % box + barb(('重拍', False), ('确认', True))
    b = crop('left:60px;right:60px;top:90px;bottom:60px', True)
    a = crop('left:12px;right:12px;top:16px;bottom:16px', False)
    r = [pair('改前　默认框居中放大，抬头和单据编号被裁掉', '改后　默认框含抬头和单据编号', b, a),
         pair('改前　.lite 降级', '改后　.lite 降级', b, a, True)]
    mk('L101-裁剪保留抬头编号', 'L101 裁剪默认范围保留单据抬头和编号，不为放大字而裁掉', '落点：拍照裁剪框默认范围。左改前、右改后；第二排为 .lite 降级。', r, h=2 * 890 + 130)
# ---- L102 入库单、到货单 ----
def l102():
    sh = lambda items: NV() + doc() + '<div class=scrim3></div><div class=sheetb><div class=grab></div><div class=sht>选单据类型<span class=x>×</span></div>' + ''.join('<div class=ty>%s</div>' % i for i in items) + '</div>'
    b = sh(['出库资料'])
    a = sh(['出库资料', '入库单', '到货单'])
    def res(ok):
        rows = [('行 1　三级螺纹 25', '20', '40.000'), ('行 2　盘螺 8', '10', '26.400')]
        body = '<div class=pnl style="margin-top:12px"><div class=tt>入库单　RK-1012-03%s</div>%s<div style="height:8px"></div>%s</div>' % (tk('合计一致') if ok else tk('合计对不上', 'am'), cells([('行 1 件数', '20'), ('行 1 吨数（吨）', '40.000')]) + cells([('行 2 件数', '10'), ('行 2 吨数（吨）', '26.400')]), cells([('合计件数', '30'), ('合计吨数（吨）', '66.400' if ok else '68.400')]))
        return NV('识别结果') + body + barb(('重拍', False), ('带进入库登记', True))
    r = [pair('改前　库管可选类型：只有出库资料', '改后　加入库单、到货单两类', b, a),
         pair('改后　校验通过：合计等于行和', '改后　合计对不上：提示核对', res(True), res(False)),
         pair('改后　选类型 .lite 降级', '改后　结果 .lite 降级', a, res(False), True)]
    r[2] = pair('改后　选类型 .lite 降级', '改后　结果 .lite 降级', a, res(False), True)
    mk('L102-入库单到货单类', 'L102 新增入库单、到货单类，校验件数、吨数与合计等于行和', '落点：库管（闻喜库除外）拍单据的类型与识别结果。校验不通过标「合计对不上」。第三排为 .lite 降级。', r, h=3 * 890 + 130)
# ---- L104 结算对账页事实表 ----
def l104():
    fl = '<div class=flrow><div class=ic>xlsx</div>建龙结算单-10月.xlsx<span style="margin-left:auto;color:#80848A">›</span></div>'
    st = '<div class=sk4><div><div class=sv>31</div><div class=sk>已匹配（行）</div></div><div><div class=sv style="color:#8A6A1E">3</div><div class=sk>数量不符（行）</div></div><div><div class=sv style="color:#8A3F37">2</div><div class=sk>未登记（行）</div></div><div><div class=sv>1</div><div class=sk>我方多出（行）</div></div></div>'
    fact = '<div class=pnl><div class=tt>事实表%s</div>%s<table class=tbl2 style="margin-top:8px"><tr><th>行号</th><th>规格</th><th class=n>吨位（吨）</th><th class=n>单价（元/吨）</th></tr><tr><td>P1-03</td><td>三级螺纹 25</td><td class=n>40.000</td><td class=n>3,450.00</td></tr><tr><td>P2-11</td><td>三级螺纹 32</td><td class=n>26.400</td><td class=n>3,520.00</td></tr><tr><td>P4-07</td><td>盘螺 8</td><td class=n>18.000</td><td class=n>3,610.00</td></tr></table></div>' % (tk('已去重 2 行', 'am'), cells([('抽取页数', '4'), ('抽取行数', '38'), ('去重后（行）', '36')], 'cells3'))
    base = TOP() if False else NV('结算')
    b = base + fl + st
    a = base + fl + fact + st
    r = [pair('改前　上传后直接出四宫格', '改后　先出事实表（规格、吨位、单价、行号），去重后再比对', b, a),
         pair('改前　.lite 降级', '改后　.lite 降级', b, a, True)]
    mk('L104-结算事实表', 'L104 多页导入抽取后先生成事实表，去重后再比对和提问', '落点：采、库的结算对账页。事实表在四宫格之上；下方比对口径不变。左改前、右改后；第二排为 .lite 降级。', r, h=2 * 890 + 130)
# ---- L105 导入页三处 ----
def l105():
    pick = '<div class=flrow><div class=ic>xlsx</div>发货明细-10月.xlsx<span style="margin-left:auto;font-size:13px;color:#516180">重新选择</span></div>'
    kind_b = '<div class=pnl><div class=tt>这是一张发货表</div><div class="bar2" style="position:static;margin-top:12px"><div class="bb k">开始导入</div></div></div>'
    kind_a = '<div class=pnl><div class=tt>这是一张发货表</div>%s<div style="height:8px"></div><div class=ty style="height:44px"><span>缺车号</span><span class=nw>%s</span></div><div class=ty style="height:44px"><span>吨位对不上</span><span class=nw>%s</span></div><div class=ty style="height:44px"><span>单价异常</span><span class=nw>%s</span></div><div class="bar2" style="position:static;margin-top:12px"><div class="bb">逐处查看</div><div class="bb k">开始导入</div></div></div>' % (cells([('缺车号（行）', '3'), ('吨位对不上（行）', '2'), ('单价异常（行）', '1')], 'cells3'), tk('第 12、27、30 行', 'am'), tk('第 8、19 行', 'am'), tk('第 33 行', 'am'))
    b = NV('导入') + pick + kind_b
    a = NV('导入') + pick + kind_a
    r = [pair('改前　文件一到只认类型', '改后　类型加「需要人看的三处」', b, a), pair('改前　.lite 降级', '改后　.lite 降级', b, a, True)]
    mk('L105-导入先给三处', 'L105 导入文件一到，先给类型加「需要人看的三处」', '落点：库（非闻喜库）、采的导入页。三处为缺车号、吨位对不上、单价异常，数格给行数，胶囊给行号。左改前、右改后；第二排为 .lite 降级。', r, h=2 * 890 + 130)
l088(); l101(); l102(); l104(); l105()
