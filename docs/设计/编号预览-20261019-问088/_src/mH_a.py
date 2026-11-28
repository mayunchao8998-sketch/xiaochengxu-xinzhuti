# -*- coding: utf-8 -*-
from mH_common import *

# ---------------- L425 客户档案上下文 ----------------
def l425():
    def chat(state, lite):
        if state == 'old':
            body = TOP() + UM('某某钢构 常拿三级螺纹 25 和盘螺 8，上次 4,000.00 元/吨，这周要什么货') + A('某某钢构 这周可提：', NG([('三级螺纹 25（吨）', '58.400'), ('盘螺 8（吨）', '12.000')], 'sz'), '查了：库存') + acts('plain')
        else:
            body = (TOP() + UM('某某钢构 这周要什么货')
                    + '<div class=row2h style="justify-content:flex-end;margin-right:16px"><span class=cx>已带上　某某钢构 档案</span></div>'
                    + A('按某某钢构 的习惯，先看这两样：', NG([('三级螺纹 25（吨）', '58.400'), ('盘螺 8（吨）', '12.000'), ('上次价（元/吨）', '4,000.00'), ('常提量（吨）', '40.000')], 'sz q2'), '查了：库存、某某钢构 档案') + acts('plain'))
        return body + IB3()
    def sheet():
        inner = ('<div class=row2h style="margin:0 0 8px"><span class=tg>三级螺纹 25</span><span class=tg>盘螺 8</span></div>'
                 + NG([('常提量（吨）', '40.000'), ('上次价（元/吨）', '4,000.00'), ('提货间隔（天）', '7')], 'sz')
                 + '<div class=hr1></div>' + KV('付款', '先款后货') + KV('档案', '仅你可见')
                 + '<div style="display:flex;gap:8px;margin-top:16px">%s%s%s</div>' % (CS('清除', 'fl'), CS('编辑', 'fl'), CM('完成', 'fl')))
        return DR('某某钢构 档案', inner)
    a = [FR('改前　问「某某钢构 这周要什么货」：每次要把习惯、上次价重新说一遍', chat('old', False), False, ''),
         FR('改后　一句话问：自动带上该客户档案，回答按档案给出', chat('new', False), False, '')]
    b = [FR('改后　点「已带上」：档案抽屉，可编辑、可清除', chat('new', False), False, sheet()),
         FR('改后　档案抽屉　.lite 降级', chat('new', True), True, sheet())]
    return [a, b]
SH('L425-客户档案上下文', 'L425 客户档案上下文：问 AI 时自动带上该客户的偏好规格、习惯、上次价', '业务经理问 AI。改后第二排为档案抽屉及 .lite 降级；档案按人隔离，客户端无此入口。', l425())

# ---------------- L426 预警带历史命中率 ----------------
def l426():
    base_card = NG([('库龄（天）', '64'), ('在库（吨）', '86.400'), ('利息超毛利（元）', '720.00', 'vw')], 'sz')
    def hit(kind):
        if kind == 'ok':
            h = ('<div class=hr1></div><div class=lb2 style="margin:8px 0 0">这类预警的历史命中<span class=nn>%s</span></div>' % TG('样本 7 次')
                 + NG([('提前（次）', '4', 'vc'), ('晚（次）', '2'), ('漏（次）', '1', 'vw'), ('误报（次）', '0')], 'sz'))
        else:
            h = ('<div class=hr1></div><div class=lb2 style="margin:8px 0 0">这类预警的历史命中<span class=nn>%s</span></div>' % TG('样本不足', 'wn')
                 + NG([('样本（次）', '2', 'vw'), ('达标线（次）', '5')], 'sz'))
        return h
    def chat(kind, lite):
        extra = hit(kind) if kind else ''
        card = '<div>%s%s</div>' % (base_card, extra)
        return TOP() + UM('三级螺纹 25 压库了吗') + A('三级螺纹 25 压库预警：已超毛利', card, '查了：库存、批次') + acts('plain') + IB3()
    return [[FR('改前　压库预警只有数，没有「这类预警靠不靠谱」', chat(None, False)), FR('改后　附历史命中：提前、晚、漏、误报次数', chat('ok', False))],
            [FR('改后　样本数不达标：只写「样本不足」，不显示命中', chat('low', False)), FR('改后　历史命中　.lite 降级', chat('ok', True), True)]]
SH('L426-预警历史命中率', 'L426 预警带历史命中率：样本达标才显示，不达标明说样本不足', '数来自问034 回测封存数据（假数）；样本达标线 5 次为占位，待业务定。', l426())
