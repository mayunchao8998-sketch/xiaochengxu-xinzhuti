# -*- coding: utf-8 -*-
from mB_common import *

# ===== L245 运维预演 =====
def pre(state, role=0, q='三级螺纹 25 还剩几吨'):
    roles = SEG(['业务经理', '物采', '库管', '客户'], role, 'margin:12px 16px 0')
    inp = '<div class=g style="margin:12px 16px 0;padding:12px 16px"><div style="display:flex;align-items:center;gap:8px"><span class=cz>测试库</span></div><div class=ed style="margin:12px 0">%s<i></i></div><div style="display:flex;justify-content:flex-end"><span class="vp sm">运行</span></div></div>' % (q if state != 'empty' else '')
    if state == 'empty': inp = inp.replace('<i></i>', '<span style="color:#9A9EA3">输入问法</span>')
    out = ''
    if state == 'run':
        steps = [('理解问题', '通过'), ('查库存', '成功'), ('查待出库', '成功'), ('核对数字', '通过')]
        tl = ''.join('<div class=tl><span class=n>%d</span><div class=a>%s</div><span class=cz>%s</span></div>' % (i + 1, a, b) for i, (a, b) in enumerate(steps))
        out = GP(NC(('步数（步）', '4'), ('耗时（秒）', '2.4')), 'padding:12px 16px') + GP(tl)
    if state == 'deny':
        steps = [('理解问题', '通过', 'cz'), ('查结算', '拒绝', 'cw2')]
        tl = ''.join('<div class=tl><span class=n>%d</span><div class=a>%s</div><span class=%s>%s</span></div>' % (i + 1, a, c, b) for i, (a, b, c) in enumerate(steps))
        out = GP(NC(('步数（步）', '2'), ('耗时（秒）', '0.9')), 'padding:12px 16px') + GP(tl)
    return HD('AI 质检') + QSEG(0) + roles + inp + out
def L245(lite):
    return [FR(cap_('改前', '运维「我的」：没有预演入口'), mine_adm(), lite), FR(cap_('改后', '业务工具多「AI 质检」'), mine_adm('AI 质检'), lite)], \
           [FR(cap_('改后', 'AI 质检 → 预演：选岗位、输入问法'), pre('empty'), lite), FR(cap_('改后', '运行后：每一步工具调用'), pre('run'), lite)], \
           [FR(cap_('改后', '岗位选库管：越权的一步被拒'), pre('deny', 2, '某某钢构 结算多少'), lite), FR(cap_('改后 .lite', '运行后降级'), pre('run'), True)]
a = L245(False)
OUTB('L245-运维预演', 'L245 运维用任一岗位身份在测试库预演问法，看每一步调用日志', '左改前、右改后。落在：AI 质检页「预演」页签（页面为新增，入口放「我的」业务工具，位置暂定）。', a, 2)

# ===== L266 分诊 =====
def wrong_old(lite=False):
    rows = [('三级螺纹 25 还剩几吨', '业务经理', ['数不对']), ('盘螺 8 本周出了多少', '库管', ['漏了东西']), ('某某钢构 提货多少吨', '业务经理', ['不是我问的']), ('今天的价差是多少', '物采', ['数不对', '太慢'])]
    r = ''.join('<div class=wr><div class=q><span>%s</span><span>%s</span></div><div class=tg>%s</div></div>' % (q, f, ''.join('<span class=cw2>%s</span>' % t for t in ts)) for q, f, ts in rows)
    return HD('错题') + SEG(['dev 4', '上次 5'], 0, 'margin:12px 16px 0') + GP(r)
def tri(sel=0, lite=False, run=False):
    rows = [('三级螺纹 25 还剩几吨', '取数'), ('盘螺 8 本周出了多少', '取数'), ('某某钢构 提货多少吨', '意图分类'), ('今天的价差是多少', '表述')]
    if sel: rows = [r for r in rows if r[1] == ['', '意图分类', '取数', '表述'][sel]]
    r = ''.join('<div class=wr><div class=q><span>%s</span></div><div class=tg><span class=cz>%s</span></div></div>' % x for x in rows)
    body = HD('AI 质检') + QSEG(1) + SEG(['全部 4', '意图分类 1', '取数 2', '表述 1'], sel, 'margin:8px 16px 0')
    if run: return body + GP(NC(('已分诊（条）', '3'), ('待分诊（条）', '1')), 'padding:12px 16px') + '<div style="display:flex;justify-content:flex-end;margin:12px 16px 0"><span class="vp sm">继续分诊</span></div>'
    return body + GP(r)
def L266(lite):
    return [FR(cap_('改前', '错题页：只有失败原因标签'), wrong_old(), lite), FR(cap_('改后', 'AI 质检 → 分诊：每条归到一个队'), tri(0), lite)], \
           [FR(cap_('改后', '点「取数」：只看这个队'), tri(2), lite), FR(cap_('改后', '离线分诊进行中'), tri(0, run=True), lite)], \
           [FR(cap_('改后 .lite', '分诊列表降级'), tri(0), True), FR(cap_('改后 .lite', '分诊进行中降级'), tri(0, run=True), True)]
OUTB('L266-自动分诊', 'L266 点踩与线上留痕自动分诊：意图分类、取数、表述各归各队', '左改前、右改后。落在：AI 质检页「分诊」页签；改前为现有错题页。离线用混元，不加模型。', L266(False), 2)

# ===== L267 采纳率 =====
def stats_old():
    rows = [('提计划草稿', '128', '124'), ('报价草稿', '64', '63'), ('库存问答', '312', '305')]
    r = ''.join('<div class=tb4><div class=c1>%s</div><div class=cm>%s</div><div class=cm>%s</div></div>' % x for x in rows)
    return HD('AI 使用统计') + SEG(['近 14 天', '全部'], 0, 'margin:12px 16px 0') + '<div class=gl2>按功能</div>' + GP('<div class="tb4 h"><div class=c1></div><div class=cm style="width:72px">调用次数</div><div class=cm>成功</div></div>' + r)
def adopt(kind=0, detail=False):
    rows = [('业务经理', '40', '28', '8', '4'), ('物采', '22', '15', '5', '2'), ('库管', '9', '7', '1', '1')] if kind == 0 else [('业务经理', '16', '9', '5', '2'), ('物采', '11', '8', '2', '1'), ('库管', '3', '3', '0', '0')]
    h = '<div class="tb4 h"><div class=c1>岗位</div><div class=cm>给出</div><div class=cm>采纳</div><div class=cm>改写</div><div class=cm>放弃</div></div>'
    r = ''.join('<div class=tb4><div class=c1>%s</div>%s</div>' % (x[0], ''.join('<div class=cm>%s</div>' % v for v in x[1:])) for x in rows)
    body = HD('AI 质检') + QSEG(2) + SEG(['草稿', '价格提示'], kind, 'margin:8px 16px 0')
    if detail:
        return body + GP('<div class=qr><div class=t><b>业务经理</b></div>%s</div>' % NC(('给出（条）', '40'), ('采纳（条）', '28'), ('改写（条）', '8'), ('放弃（条）', '4'))) + '<div class=gl2>单位：条</div>'
    return body + GP(h + r)
def L267(lite):
    return [FR(cap_('改前', 'AI 使用统计：只有调用次数和成功'), stats_old(), lite), FR(cap_('改后', 'AI 质检 → 采纳：草稿按岗位'), adopt(0), lite)], \
           [FR(cap_('改后', '切到「价格提示」'), adopt(1), lite), FR(cap_('改后', '点一个岗位：四个数并排'), adopt(0, True).replace('<div class=gl2>单位：条</div>', ''), lite)], \
           [FR(cap_('改后 .lite', '采纳表降级'), adopt(0), True)]
OUTB('L267-建议采纳率', 'L267 AI 建议被采纳、改写、放弃的比例，按岗位看', '左改前、右改后。落在：AI 质检页「采纳」页签；改前为现有 AI 使用统计。', L267(False), 2)

# ===== L308 权限白名单 =====
def perm(role, off=()):
    rows = ''
    for a, on in [('通知', True), ('生成草稿', True)]:
        rows += SR(a, SW(on and a not in off))
    for a in ['提交', '审批', '出库']:
        rows += SR(a, '<span class=cg>%s不开放</span>' % LOCK)
    return HD('AI 权限') + SEG(['业务经理', '物采', '库管'], ['业务经理', '物采', '库管'].index(role), 'margin:12px 16px 0') + PG(rows, st='margin-top:12px')
def chat308(new):
    base = TOP() + UM('把这张出库单提交了')
    if not new: return base + A('已提交出库单 CK-1012-03。', '', '执行了：提交出库')
    return base + A('提交需要您在出库页点。已为您生成草稿 CK-1012-03。', '', '执行了：生成草稿') + PL('去出库页', '改草稿')
def L308(lite):
    return [FR(cap_('改前', '运维「我的」：没有权限配置入口'), mine_adm(), lite), FR(cap_('改后', '业务工具多「AI 权限」'), mine_adm('AI 权限'), lite)], \
           [FR(cap_('改后', '业务经理：通知、生成草稿可开关'), perm('业务经理'), lite), FR(cap_('改后', '物采：通知关掉'), perm('物采', ('通知',)), lite)], \
           [FR(cap_('改前', 'AI 可以直接提交'), chat308(False), lite), FR(cap_('改后', 'AI 只生成草稿'), chat308(True), lite)], \
           [FR(cap_('改后 .lite', '权限页降级'), perm('业务经理'), True)]
OUTB('L308-动作白名单', 'L308 AI 动作按岗位白名单：只允许通知、生成草稿', '左改前、右改后。落在：运维权限配置页（新增，入口放「我的」业务工具，位置暂定）。', L308(False), 2)

# ===== L311 分级 =====
def quota(state):
    def row(n, used, lim, denied, tag=None, warn=False):
        t = '<div class=t><b>%s</b>%s<span class=sp></span><span style="color:#5F6368;font-size:13px">每天 %s 次</span></div>' % (n, ('<span class=cw2>%s</span>' % tag) if tag else '', lim)
        cs = NC(('已用（次）', used), ('额度（次）', lim), *((('被拒（次）', denied),) if denied is not None else ()))
        return '<div class=qr>%s%s<div class=bar4><i style="width:%s%%"></i></div></div>' % (t, cs, str(int(int(used) * 100 / int(lim))))
    if state == 'old':
        rows = row('业务经理', '8', '20', None) + row('物采', '5', '20', None) + row('客户', '3', '3', None, '已用完')
    elif state == 'new':
        rows = row('业务经理', '8', '20', '0') + row('物采', '5', '20', '1') + row('客户', '1', '3', '2')
    else:
        rows = row('业务经理', '8', '20', '0') + row('物采', '5', '20', '1') + row('客户', '1', '1', '6', '已降档')
    return HD('AI 使用统计') + SEG(['近 14 天', '全部'], 0, 'margin:12px 16px 0') + '<div class=gl2>岗位额度</div>' + GP(rows)
def sheet311(lite):
    return quota('down') + '<div class=scrim3></div><div class=sheetB><div class=grab></div><div class=sht>客户</div>%s<div style="display:flex;gap:12px;margin-top:16px"><span class="vs blk" style="flex:1;width:auto">保持降档</span><span class="vp blk" style="flex:1;width:auto">恢复原额度</span></div></div>' % NC(('原额度（次）', '3'), ('现额度（次）', '1'), ('被拒（次）', '6'))
def L311(lite):
    return [FR(cap_('改前', '岗位额度：没有被拒次数'), quota('old'), lite), FR(cap_('改后', '每个岗位多一格「被拒（次）」'), quota('new'), lite)], \
           [FR(cap_('改后', '被拒达到阈值：该岗位额度降档'), quota('down'), lite), FR(cap_('改后', '点开该岗位：可一键恢复，不封号'), sheet311(lite), lite)], \
           [FR(cap_('改后 .lite', '降档状态降级'), quota('down'), True), FR(cap_('改后 .lite', '降档详情降级'), sheet311(True), True)]
OUTB('L311-越权分级', 'L311 反复试探越权：被拒次数进统计，达阈值额度降档，不封号', '左改前、右改后。落在：运维「AI 使用统计」岗位额度每行加「被拒（次）」；改前为现有岗位额度。', L311(False), 2)
