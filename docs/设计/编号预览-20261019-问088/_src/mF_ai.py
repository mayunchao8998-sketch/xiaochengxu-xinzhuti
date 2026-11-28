# -*- coding: utf-8 -*-
from mF_common import *
SC = '查了：库存、待出库'
def cells(z, d, k): return cells3(z, d, k)
C1 = cells('86.400', '28.000', '58.400')
C2 = cells('84.600', '28.000', '56.600')

def fr(lab, body, lite=False, ex=''): return FR(lab, body, lite, ex)

# ---------------- L389 回答详略三档 ----------------
CHIP = pc('详略 简洁')
def sheet389(sel=0, low=False):
    names = ['简洁', '正式', '讲解']
    rows = ''
    for i, n in enumerate(names):
        dm = low and i > 0
        rows += '<div class="opr%s%s"><span class="rad%s"></span>%s%s</div>' % (' on' if i == sel else '', ' dm' if dm else '', ' on' if i == sel else '', n, '<span class=tg2>额度不足</span>' if dm else '')
    return SH('回答详略', rows)
def ans389(mode):
    body = HD(CHIP) + UM(Q)
    if mode == '简洁': body += A('三级螺纹 25：', C1, SC)
    elif mode == '正式': body += A('三级螺纹 25 当前库存如下：', C1 + '<div style="margin-top:8px"><span class=src>出处 ›</span></div>', SC)
    else: body += A('三级螺纹 25 当前库存如下。<br>可用＝在库减待出，待出指已批准、还没过磅的货。', C1 + '<div style="margin-top:8px"><span class=src>出处 ›</span></div>', SC)
    return body + acts('plain') + IBX()
def base389(chip=True):
    return HD(CHIP if chip else '') + UM(Q) + A('三级螺纹 25：', C1, SC) + acts('plain') + IBX()
rows = [
 [fr('L389 改前　顶栏没有详略入口', base389(False)), fr('L389-1 改后　顶栏多一枚「详略 简洁」胶囊', base389(True))],
 [fr('L389-2 点胶囊：半屏三档，默认简洁', base389(True), False, sheet389(0)), fr('L389-3 额度不足（仅公司领导、贸易分公司领导、运维帧出现）：正式、讲解置灰，简洁仍可选', base389(True), False, sheet389(0, True))],
 [fr('L389-4 选「简洁」的回答：只出数格', ans389('简洁')), fr('L389-5 选「讲解」的回答：数格加两行文字', ans389('讲解'))],
 [fr('L389-1 .lite　胶囊', base389(True), True), fr('L389-2 .lite　半屏', base389(True), True, sheet389(1))],
]
build('L389-回答详略三档', 'L389 回答详略预设三档（简洁／正式／讲解）', '全岗位的问 AI 页。简洁档永远可选；「额度不足」标签只给公司领导、贸易分公司领导、运维，其余岗位不显示。第四排为 .lite 降级。', rows)

# ---------------- L394 过程视图 ----------------
PR = '<span class=pl2>过程</span>'
def acts394(role):
    return ACTS(PR if role == '运维' else '')
BEFORE = HD() + UM(Q) + A('三级螺纹 25 现在这样：', C1, SC) + ACTS('') + IBX(left='')
def base394(role='运维'):
    return HD() + UM(Q) + A('三级螺纹 25 现在这样：', C1, SC) + acts394(role) + IBX(left='' if role == '运维' else True)
def step(nm, sub, t, n, m, chev=False, sb=False):
    return '<div class="stl3%s"><div class=nm>%s%s%s</div><div class=c3><div><div class=k>时间</div><div class=v>%s</div></div><div><div class=k>次数</div><div class=v>%s</div></div><div><div class=k>模型</div><div class=v>%s</div></div></div></div>' % (' sb' if sb else '', nm, ' ' + CHEV if chev else '', '<small>%s</small>' % sub if sub else '', t, n, m)
def sheet394(expand=False):
    sm = GRID([('步骤（步）', '6'), ('用时（秒）', '4.2'), ('模型', '混元')], 'sum')
    r = step('理解问题', '', '09:41:06', '1', '混元') + step('查库存', '', '09:41:07', '3', '—', True)
    if expand:
        r += step('查库存', '', '09:41:07', '1', '—', sb=True) + step('查库存', '', '09:41:08', '1', '—', sb=True) + step('查库存', '', '09:41:09', '1', '—', sb=True)
    r += step('查待出库', '', '09:41:09', '1', '—') + step('生成回答', '', '09:41:10', '1', '混元')
    return SH('过程', sm + '<div style="margin:0 -16px">%s</div>' % r)
rows = [
 [fr('L394 改前　回答下只有四枚动作胶囊', BEFORE), fr('L394-1 改后　运维、公司领导多一枚「过程」', base394())],
 [fr('L394-2 点「过程」：每步时间、次数、模型，查库存 3 次折叠', base394(), False, sheet394()), fr('L394-3 点「查库存 ›」展开三次明细', base394(), False, sheet394(True))],
 [fr('L394-4 业务经理的同一回答：不显示「过程」', base394('业务经理')), fr('L394-2 .lite　过程半屏', base394(), True, sheet394())],
]
build('L394-过程视图', 'L394 运维与公司领导的「过程视图」', '问 AI 页回答下方。业务岗不显示入口。第三排右为 .lite 降级。', rows)

# ---------------- L395 语音输入 ----------------
def wave():
    hs = [10, 18, 28, 16, 34, 22, 12, 30, 20, 36, 14, 26, 18, 32, 12, 22, 28, 16, 10]
    return '<div class=wv>%s</div>' % ''.join('<i style="height:%dpx"></i>' % h for h in hs)
def rec(t='0:06'):
    return '<div class="rec gl"><div class=rw><span class=rl>录音中</span><span class=rt2>%s</span></div>%s<div class=bt>%s%s</div></div>' % (t, wave(), pc('取消'), pc('完成', 'cel'))
def b395(kind):
    h = HD() + UM('盘螺 8 还剩几吨') + A('盘螺 8 现在这样：', cells('42.000', '10.000', '32.000'), SC) + acts('plain')
    if kind == 'old': return h + IBX()
    if kind == 'mic': return h + IBX(mid=mic())
    if kind == 'rec': return h + IBX(mid=mic(True))
    if kind == 'wait': return h + IBX(text='识别中…', mid=mic(), send='dim')
    if kind == 'fill': return h + IBX(text='三级螺纹 25 还剩几吨<i class=cur></i>', mid=mic())
    if kind == 'edit': return h + IBX(text='三级螺纹 32 还剩几吨<i class=cur></i>', mid=mic())
    if kind == 'sent': return HD() + UM('三级螺纹 32 还剩几吨') + WAIT('正在查库存') + IBX(mid=mic(), send='stop')
rows = [
 [fr('L395 改前　输入栏没有语音钮', b395('old')), fr('L395-1 改后　输入栏多一枚话筒钮', b395('mic'))],
 [fr('L395-2 按住话筒：录音浮层，取消／完成', b395('rec'), False, rec()), fr('L395-3 松手后识别中，发送钮置灰', b395('wait'))],
 [fr('L395-4 识别出的文字先填进输入框，光标在末尾，不直接发', b395('fill')), fr('L395-5 改了几个字再点发送，才发出去', b395('edit'))],
 [fr('L395-2 .lite　录音浮层', b395('rec'), True, rec()), fr('L395-4 .lite　识别后填入', b395('fill'), True)],
]
build('L395-语音输入先填框', 'L395 语音输入的文字先填进输入框，可编辑后再发', '库管、业务经理的问 AI 页（闻喜库不接 AI，不画）。第四排为 .lite 降级。', rows)

# ---------------- L399 重答版本 ----------------
def b399(kind):
    if kind == 'one': return HD() + UM(Q) + A('三级螺纹 25 现在这样：', C1, SC) + ACTS() + IBX()
    if kind == '2/2': return HD() + UM(Q) + A('三级螺纹 25 重新查了：', C2, SC) + ACTS(pager=PAGER(2, 2)) + IBX()
    if kind == '1/2': return HD() + UM(Q) + A('三级螺纹 25 现在这样：', C1, SC) + ACTS(pager=PAGER(1, 2)) + IBX()
    if kind == '3/3': return HD() + UM(Q) + A('三级螺纹 25 重新查了：', cells('84.600', '30.000', '54.600'), SC) + ACTS(pager=PAGER(3, 3)) + IBX()
rows = [
 [fr('L399 改前　只有一版，没有切换', b399('one')), fr('L399-1 改后　重答后出现「2/2」，左右切换', b399('2/2'))],
 [fr('L399-2 点左箭头：回到第 1 版，数据与第 2 版并排可比', b399('1/2')), fr('L399-3 再重答一次：「3/3」', b399('3/3'))],
 [fr('L399-1 .lite　2/2', b399('2/2'), True), fr('L399-2 .lite　1/2', b399('1/2'), True)],
]
# L399 取消，并入问072（不再重出，已有文件保留原样）
