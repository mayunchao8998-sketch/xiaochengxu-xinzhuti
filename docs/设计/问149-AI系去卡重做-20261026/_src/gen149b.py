# -*- coding: utf-8 -*-
# 问149 第三轮：黄圈保留现状（像素级拷贝），只替换没被保留的块；顶部一律取现状截图。
import io, os, subprocess, base64
import numpy as np
from PIL import Image
import gen149 as G9
from gen149 import *
import base as B
S = 750.0 / 1320.0
TMP = os.path.join(OUT, u'_src', u'_base'); os.makedirs(TMP, exist_ok=True)

def load(n): return np.array(Image.open(os.path.join(REF, n)).convert('RGB')).astype(np.float64)

def inpaint(a, y0, y1, **kw):
    """phone 坐标 y0..y1 -> 原图行；每列用区域上下两侧各 6 行的均值做竖向线性渐变补底。"""
    a = a.copy(); Y0 = int(y0 / S); Y1 = int(y1 / S)
    top = a[Y0 - 8:Y0 - 2].mean(axis=0); bot = a[Y1 + 2:Y1 + 8].mean(axis=0)
    def bl(v):
        sg = 150.0; r = np.arange(-450, 451); k = np.exp(-r * r / (2 * sg * sg)); k /= k.sum()
        p = np.pad(v, ((450, 450), (0, 0)), mode='reflect')
        return np.stack([np.convolve(p[:, c], k, mode='valid') for c in range(3)], axis=1)
    top = bl(top); bot = bl(bot)
    for y in range(Y0, Y1):
        t = (y - Y0) / float(Y1 - Y0)
        a[y] = top * (1 - t) + bot * t
    return a

def save(a, n):
    p = os.path.join(TMP, n); Image.fromarray(np.clip(a, 0, 255).astype('uint8')).save(p); return p

def bgimg(p):
    return u'<img src="data:image/png;base64,%s" style="position:absolute;left:0;top:0;width:750px;height:1629px">' % base64.b64encode(open(p, 'rb').read()).decode('ascii')

def phone(bgp, inner, lite=False, extra_css=u''):
    return u'<div class="ph%s" style="--m:32px;background:#E8E6E4">%s%s</div>' % (u' lite' if lite else u'', bgimg(bgp), inner)

def at(y, html, h=None):
    return u'<div style="position:absolute;left:32px;right:32px;top:%dpx">%s</div>' % (y, html)

# ---- 底图 ----
T = load(u'现状-今天先办.png'); M = load(u'现状-我的数.png'); A = load(u'现状-问AI.png')
b_today = save(inpaint(T, 180, 504), u'today.png')
# 我的数：删额度行后，小卡组整体上移（整行原像素平移，不改内部）。两行 392..680，组间距 128 -> 小卡顶 808
SH_N = 88                       # 原图行数；平移 phone 46.02px
SY0 = int(858 / S); SY1 = int(1100 / S)
_m = inpaint(M, 384, 854); _m[SY0 - SH_N:SY1 - SH_N] = M[SY0:SY1]
_m = inpaint(_m, 1050, 1100)
b_mine = save(_m, u'mine.png')
a1 = inpaint(A, 1366, 1512)           # 四个快捷方块
b_ask_a = save(a1, u'ask_a.png')       # 暂不可用帧：输入条原样
a2 = a1.copy()                          # 正常帧：去掉「暂不可用」
for y in range(2205, 2325):
    l = a2[y, 845]; r = a2[y, 1082]
    for x in range(860, 1082):
        t_ = (x - 845) / 237.0; a2[y, x] = l * (1 - t_) + r * t_
b_ask_b = save(a2, u'ask_b.png')
a4 = A.copy()                           # 现状（正常态）：只去掉「暂不可用」，其余原样
for y in range(2205, 2325):
    l = a4[y, 845]; r = a4[y, 1082]
    for x in range(860, 1082):
        t_ = (x - 845) / 237.0; a4[y, x] = l * (1 - t_) + r * t_
b_ask_cur = save(a4, u'ask_cur_normal.png')
a3 = inpaint(A, 176, 1624 * 1.0 - 0)  # 回答帧：导航以下整片重画
b_ans = save(a3, u'ans.png')

# ---- 新内容 ----
def today_inner():
    return at(262, u'<p class=hi style="padding-top:0">上午好，马芸超。眼下 <b>3</b> 件要你办：<a>待批<i></i></a>、<a>库存<i></i></a></p>')
def mine_inner():
    return (u'<div style="position:absolute;left:32px;right:32px;top:392px">'
        + row(IC_LIST, u'智能体失败任务（条）', u'', u'0', one=True)
        + row(IC_ORB, u'AI 运行状态', u'', u'', chev=True, one=True) + u'</div>')
DOCK = [(ico(u'<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>', u'#3E9484', 40, 1.8), u'今日库存'),
        (ico(u'<rect x="5" y="4" width="14" height="16" rx="3"/><path d="M9 9h6M9 13h6"/>', u'#3F7FBF', 40, 1.8), u'本周经营'),
        (ico(u'<rect x="5" y="4" width="14" height="16" rx="3"/><path d="M9 9h6M9 13h6"/>', u'#3F7FBF', 40, 1.8), u'本月经营'),
        (ico(u'<path d="M7 3h7l4 4v14H7z"/>', u'#6B63C9', 40, 1.8), u'我的计划')]
def dock(): return u'<div class=dock style="top:1396px">%s</div>' % u''.join(u'<div>%s%s</div>' % x for x in DOCK)
def undo_btn():
    return u'<div class="pb glassp" style="position:absolute;left:520px;top:1252px;width:88px;height:88px;border-radius:50%%;display:flex;align-items:center;justify-content:center;opacity:.55">%s</div>' % UNDO
def ask_inner(down): return dock() + (u'' if down else undo_btn())

# ---- 回答帧（左：现状样式 DOM 复刻；右：新稿）----
ANS_CSS = u'''
.inp2{top:1203px;left:32px;right:32px}.dock{top:1396px}.foot2{top:1534px}
.oldcol .nv{font-size:40px;font-weight:600}.oldcol .lk{color:#3E6FD8!important;font-size:28px;font-weight:600}
.oldcol .u{font-size:32px}.oldcol .usedr{font-size:28px}
'''
def old_answer(kind):
    th = u'<div class=oldthumb><div class="pl pg glassp">%s</div><div class="pl pg glassp">%s</div></div>' % (UP, DOWN)
    oacts = u'<div class=oldacts>%s</div>' % u''.join(u'<div class="pl glassp">%s</div>' % x for x in (u'重新回答', u'改了再问', u'复制', u'去原页'))
    omode = u'<div class=oldmode><div class="mt2 teal">查数</div><div class=ms2>%s换成研判</div><div class=ms2>%s换成导出</div></div>' % (SWAP, SWAP)
    if kind == 'plain':
        body = user(Q) + B.used(1) + u'<div class=old_cb>价差 103 ＝ 到太原运费 93 ＋ 让价 10。</div><div class=old_oc><p>指导价 − 103 就是采购价，直接用工具给的结果，别自己再减一遍。</p><p>下一步：报价前先对一下当天的指导价和采购价。</p></div>' + oacts + th + omode
    elif kind == 'nums':
        body = (user(u'今日库存') + B.used(3) + u'<div class=old_cb>今日库存已核完，盘螺占大头。</div><div class=old_oc><p>库存在领导审批完才核减，未来单不算在库。货值按先进先出算。</p></div>'
                + nums([(u'在库（吨）', u'1,286.400'), (u'货值（万元）', u'482.376'), (u'规格数（个）', u'14')], u' style="margin-bottom:24px"') + u'<div class=lk>查看库存明细 ›</div>' + oacts + th + omode)
    else:
        return None
    return body
def ans_phone(inner_body, old=False, tools=True):
    g = (u'<div class="tools2" style="top:190px">%s</div>' % u'') if False else u''
    inner = (ans_tools() + u'<div class=flow style="top:196px"><div style="padding-top:88px">%s</div></div>' % inner_body
             + u'<div class="inp2 glassp"><div class="pb glassp">%s</div><div class=t>发消息问我…</div><div class="pb glassp" style="margin-right:16px;opacity:.55">%s</div><div class="pb snd">%s</div></div>' % (PLUS, UNDO, UPA)
             + dock() + u'<div class=foot2>内容由AI生成</div>')
    return phone(b_ans, inner)

def new_body(kind):
    p = G9.answer(kind)
    i = p.index(u'<div style="padding-top:88px">') + len(u'<div style="padding-top:88px">')
    j = p.index(u'</div><div class=tools>') if False else None
    return p, i

def page2(cols, name, per_row=None):
    per_row = per_row or len(cols)
    body = u'<div class=sheet style="flex-wrap:wrap;width:%dpx">%s</div>' % (96 + 822 * per_row - 72, u''.join(u'<div class=col><div class=no>%s</div>%s</div>' % (n, p) for n, p in cols))
    html = u'<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>%s</title><style>%s%s</style></head><body>%s</body></html>' % (name, CSS, ANS_CSS, body)
    hp = os.path.join(OUT, name + u'.html'); io.open(hp, 'w', encoding='utf-8').write(html)
    rows = (len(cols) + per_row - 1) // per_row
    w = 96 + 822 * per_row - 72; h = 48 + rows * (56 + 1624 + 48) + 24 * (rows - 1)
    subprocess.run(['perl', '-e', 'alarm 150; exec @ARGV', CH, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=%d,%d' % (w, h), '--screenshot=' + os.path.join(OUT, name + u'.png'), 'file://' + hp], capture_output=True, timeout=180)

def raw(n): return img_cur(n)
def rawbg(n):  # 现状：与新稿同一缩放写法（同一 img 尺寸）
    return u'<div class=cur style="position:relative;background:#E8E6E4">%s</div>' % bgimg(os.path.join(REF, n))

if __name__ == '__main__':
    CUR = lambda n: u'<div class=cur style="position:relative">%s</div>' % bgimg(os.path.join(REF, n))
    CURN = u'<div class=cur style="position:relative">%s</div>' % bgimg(b_ask_cur)
    page2([(u'问149-1 今天先办 维持现状', CUR(u'现状-今天先办.png'))], u'问149-1-今天先办-改前改后', 1)
    page2([(u'问149-2 我的数 现状', CUR(u'现状-我的数.png')), (u'问149-2 我的数 新稿', phone(b_mine, mine_inner()))], u'问149-2-我的数-改前改后')
    page2([(u'问149-3 问AI空态 现状', CURN), (u'问149-3 问AI空态 新稿', phone(b_ask_b, ask_inner(False)))], u'问149-3-问AI空态-改前改后')
    cols = []
    for k, t in (('plain', u'4a 普通文字回答'), ('nums', u'4b 数格回答')):
        cols.append((u'问149-%s 现状样式' % t, phone(b_ans, ans_tools() + u'<div class="flow oldcol" style="top:196px"><div style="padding-top:88px">%s</div></div>' % old_answer(k) + u'<div class="inp2 glassp"><div class="pb glassp">%s</div><div class=t>发消息问我…</div><div class="pb glassp" style="margin-right:16px">%s</div><div class="pb snd">%s</div></div>' % (PLUS, UNDO, UPA) + u'<div class=qk style="top:1372px">%s</div><div class=foot2>内容由AI生成</div>' % u''.join(u'<div><div class=qi>%s</div>%s</div>' % x for x in DOCK))))
        p = G9.answer(k)
        s = p.index(u'<div style="padding-top:88px">') + len(u'<div style="padding-top:88px">'); e = p.index(u'</div><div class=tools>')
        cols.append((u'问149-%s 新稿' % t, ans_phone(p[s:e][:-6])))
    p = G9.answer('draft'); s = p.index(u'<div style="padding-top:88px">') + len(u'<div style="padding-top:88px">'); e = p.index(u'</div><div class=tools>')
    cols.append((u'问149-4c 草稿回答 新稿', ans_phone(p[s:e][:-6])))
    page2(cols, u'问149-4-问AI回答-普通与数格', 3)
    PH = u'<div style="width:750px;height:1624px"></div>'
    page2([(u'问149-5a 暂不可用 现状', CUR(u'现状-问AI.png')), (u'问149-5a 暂不可用 新稿', phone(b_ask_a, ask_inner(True))),
           (u'问149-5b 降级今天先办 维持现状', CUR(u'现状-今天先办.png')), (u'', PH),
           (u'问149-5c 降级我的数 现状', CUR(u'现状-我的数.png')), (u'问149-5c 降级我的数 新稿', phone(b_mine, mine_inner(), True)),
           (u'问149-5d 降级问AI空态 现状', CURN), (u'问149-5d 降级问AI空态 新稿', phone(b_ask_b, ask_inner(False), True))], u'问149-5-暂不可用与降级帧', 4)
