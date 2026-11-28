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
def NV(t): return "<div class=nv>%s</div>" % t
def l143():
    info = AN(cells([('在库（吨）', '86.400'), ('待出（吨）', '28.000'), ('可用（吨）', '58.400')]) + prow(('按此提', True)), '查了：库存、待出库')
    draft = AN(SL('提货计划草稿') + kv([('规格', '三级螺纹 25')]) + cells([('吨位（吨）', '20.000'), ('提货日', '10-20')]) + prow(('提交计划', True), '修改'), '查了：库存')
    q1 = '三级螺纹 25 还有多少'
    q2 = '提 三级螺纹 25 二十吨'
    r = [pair('改前　问库存：直接生成可提交的草稿', '改后　意图不明：只给信息，不生成草稿', TOP() + UM(q1) + draft, TOP() + UM(q1) + info),
         pair('改后　明说「提」：才生成草稿', '改后　点「按此提」等同明说提', TOP() + UM(q2) + draft, TOP() + UM(q1) + info + UM('提') + draft),
         pair('改后　信息 .lite 降级', '改后　草稿 .lite 降级', TOP() + UM(q1) + info, TOP() + UM(q2) + draft, True)]
    mk('L143-意图不明只给信息', 'L143 意图不明只给信息，明说「提」才生成草稿', '落点：客户帮提计划、业务经理提计划页的 AI。「按此提」是青瓷胶囊，点了才进草稿。第三排为 .lite 降级。', r, h=3 * 890 + 130)
def conf(title, rows, ok):
    return '<div class=scrim3></div><div class=sheetb><div class=grab></div><div class=sht>%s<span class=x>×</span></div>%s%s</div>' % (title, kv(rows), btns(('取消', False), (ok, True)))
def l164():
    base = TOP() + UM('导出某某钢构本月结算')
    done = AN(TX('已生成 结算明细.xlsx') + prow(('导出 Excel', True)), '查了：销售单')
    exp = base + AN(TX('结算明细.xlsx'), '查了：销售单')
    send = TOP() + UM('把结算明细发给某同事')
    sdone = AN(TX('已发给某同事'), '')
    q3 = TOP() + UM('把 三级螺纹 25 库存减 20 吨')
    no = AN(TX('改单、核减库存需你在库存页操作') + prow(('去库存页', True)), '')
    r = [pair('改前　导出：点了直接外发', '改后　导出前先确认', base + done, base + done, False, '', conf('确认导出', [('文件', '结算明细.xlsx'), ('行数', '3 行'), ('数据截至', '10-19 09:41')], '确认导出')),
         pair('改前　站内发给同事：直接发出', '改后　发给他人前先确认', send + sdone, send + AN(TX('结算明细.xlsx'), ''), False, '', conf('确认发送', [('收件人', '某同事'), ('内容', '结算明细.xlsx')], '确认发送')),
         pair('改后　改单、核减库存：AI 不做', '改后　导出确认 .lite 降级', q3 + no, base + done, True, '', conf('确认导出', [('文件', '结算明细.xlsx'), ('行数', '3 行'), ('数据截至', '10-19 09:41')], '确认导出'))]
    r[2] = [FR('改后　改单、核减库存：AI 不做', q3 + no), FR('改后　导出确认 .lite 降级', base + done, True, conf('确认导出', [('文件', '结算明细.xlsx'), ('行数', '3 行'), ('数据截至', '10-19 09:41')], '确认导出'))]
    mk('L164-动作三级可逆', 'L164 动作按可逆性分三级：只读不确认，外发先确认，改单核减 AI 不做', '落点：导出、站内发给同事（E01、E05）。只读问答不加确认；半屏确认只出现在导出与发给他人。第三排右为 .lite 降级。', r, h=3 * 890 + 130)
def l166():
    def wk(partial):
        secs = [('价格研判', tk('完成')), ('库存研判', tk('完成')), ('客户研判', tk('完成')), ('回款研判', tk('未完成', 'am') if partial else tk('完成'))]
        body = cells([('已完成（段）', '3' if partial else '4'), ('未完成（段）', '1' if partial else '0'), ('用时（秒）', '285' if partial else '172')], 'cells3') + '<div style="height:8px"></div>' + ''.join('<div class=ty style="height:44px"><span>%s</span><span class=nw>%s</span></div>' % s for s in secs)
        return body
    fail = AN(TX('周报研判没取到'), '查了：周报')
    part = AN(wk(True) + prow(('补做回款研判', True)), '查了：周报')
    full = AN(wk(False), '查了：周报')
    base = TOP() + UM('本周研判')
    r = [pair('改前　超过 300 秒：整份没取到', '改后　到点交已有部分，未完成段标明', base + fail, base + part),
         pair('改后　未超时：四段全完成', '改后　.lite 降级', base + full, base + part, True)]
    r[1] = [FR('改后　未超时：四段全完成', base + full), FR('改后　.lite 降级', base + part, True)]
    mk('L166-研判超时交已有部分', 'L166 周报研判设最长时间，到点交付已有部分并标明未完成', '落点：周报研判，云函数 300 秒限制前。数格给已完成、未完成段数与用时。第二排右为 .lite 降级。', r, h=2 * 890 + 130)
def l167():
    seg = '<div style="display:flex;gap:8px;margin:12px 16px 0">%s%s</div>' % (tk('近 14 天', ''), tk('全部', 'gy'))
    kg = '<div class=pnl>%s</div>' % cells([('调用（次）', '1,284'), ('失败（次）', '12'), ('平均耗时（秒）', '3.200')], 'cells3')
    byf = '<div class=pnl><div class=tt>按功能</div><table class=tbl2><tr><th></th><th class=n>调用次数</th><th class=n>成功</th></tr><tr><td>问 AI</td><td class=n>962</td><td class=n>956</td></tr><tr><td>周报研判</td><td class=n>182</td><td class=n>178</td></tr><tr><td>拍单据识别</td><td class=n>140</td><td class=n>138</td></tr></table></div>'
    cost = '<div class=pnl><div class=tt>token 成本日表%s</div>%s<table class=tbl2 style="margin-top:8px"><tr><th>功能</th><th class=n>token（万）</th><th class=n>成本（元）</th><th></th></tr><tr><td>问 AI</td><td class=n>12.480</td><td class=n>62.40</td><td></td></tr><tr><td>周报研判</td><td class=n>9.860</td><td class=n>49.30</td><td></td></tr><tr><td>拍单据识别</td><td class=n>3.120</td><td class=n>15.60</td><td>%s</td></tr></table></div>' % (tk('10-19'), cells([('今日 token（万）', '25.460'), ('今日成本（元）', '127.30'), ('较昨日（%）', '+36')], 'cells3'), tk('异常', 'am'))
    role = '<div class=pnl><div class=tt>按岗位%s</div><table class=tbl2><tr><th>岗位</th><th class=n>token（万）</th><th class=n>成本（元）</th></tr><tr><td>业务经理</td><td class=n>11.200</td><td class=n>56.00</td></tr><tr><td>库管</td><td class=n>3.060</td><td class=n>15.30</td></tr><tr><td>物采</td><td class=n>2.800</td><td class=n>14.00</td></tr><tr><td>公司领导</td><td class=n>8.400</td><td class=n>42.00</td></tr><tr style="font-weight:700"><td>合计</td><td class=n>25.460</td><td class=n>127.30</td></tr></table></div>' % tk('10-19')
    base = NV('AI 使用统计') + seg
    b = base + kg + byf
    a = base + kg + byf + cost
    a2 = base + cost + role
    r = [pair('改前　运维统计页：只有次数与成功', '改后　加 token 成本日表（按功能）', b, a),
         pair('改后　成本日表（按岗位）', '改后　.lite 降级', a2, a, False)]
    r[1] = [FR('改后　成本日表（按岗位）', a2), FR('改后　.lite 降级', a, True)]
    mk('L167-token成本日表', 'L167 运维统计页按功能和岗位记混元 token 成本日表，异常可一天内溯源', '落点：运维额度、AI 使用统计页。异常行用琥珀标记。左改前、右改后；第二排为按岗位视图与 .lite 降级。', r, h=2 * 890 + 130)
import os
for _n in os.environ.get('ONLY','l143 l164 l166 l167').split(): globals()[_n]()
