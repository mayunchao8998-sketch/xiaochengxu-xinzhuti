# -*- coding: utf-8 -*-
from mC_common import *
PARA2 = '三级螺纹 25 出得比上期多，盘螺 8 本期无出库。'
CARET = '<i></i>'
LK = '<span class=clk>%s</span>' % sv(P_LOCK, '#8A8E93', 16)
def bar(*b): return '<div class=cbar>%s</div>' % ''.join(b)
def cmpb(chip, txt):
    return '<div class=cmp><span class=ph2><span class=cin><span class=cch>%s</span>%s%s</span></span><span class=go3>%s</span></div>' % (chip, txt, CARET, sv(P_SEND, TEAL, 20, 2.2))
UNDO = '<span class=cwh>%s撤销</span>' % sv(P_UNDO, '#3E5A4A', 16)
# ---------- L329
def f329(lite):
    a = DOCFR('改前　全屏文稿：只有复制、导出', doc() + BAR0, lite)
    fl = '<div class=cfl style="top:520px"><span class=m>改这段</span><span>复制</span></div>'
    b = DOCFR('改后-1　选中一段：浮条「改这段」', doc(parac='sel') + fl + BAR0, lite)
    c = DOCFR('改后-2　底部说怎么改：输入框带选中片段芯片', doc(parac='sel') + cmpb('说明', '改成一句话'), lite)
    tg = '<div class=dpara style="margin-top:8px;display:flex;gap:8px"><span class="ctag">已改 1 处</span><span class="ctag g">数字已对来源</span></div>'
    d = DOCFR('改后-3　只改这一段：高亮，数字重新对来源，可撤销', doc(para=PARA2, parac='chg', extra=tg) + bar(UNDO, '<span class=cpl>导出</span>'), lite)
    return [a, b], [c, d]
V3TAG = '<span class="ctag g" style="position:relative">V3<span style="position:absolute;left:-8px;right:-8px;top:50%;height:44px;transform:translateY(-50%)"></span></span>'
# ---------- L335
R3 = [('三级螺纹 25', '20.000', '4,050.00', '81,000.00'), ('三级螺纹 32', '12.500', '4,120.00', '51,500.00'), ('盘螺 8', '6.000', '4,280.00', '25,680.00')]
def f335(lite):
    a = DOCFR('改前　单版稿：改了就覆盖，回不去', doc() + BAR0, lite)
    rows = [docrow(0), docrow(1), docrow(2, R3, chg={2: '4,280.00', 3: '25,680.00'})]
    b = DOCFR('改后-1　每次改留一版：页头版本，改动格高亮，可回上一版', doc(sub='<span>数据截至 09:41</span>' + V3TAG, rows=rows, tot=('38.500', '158,180.00')) + bar('<span class=cwh>%s上一版</span>' % sv(P_UNDO, '#3E5A4A', 16), '<span class=cwh>复制</span>', '<span class=cpl>导出</span>'), lite)
    vers = ''.join('<div class=lrow><div class=a>%s<small>%s</small></div><div class=n>%s</div></div>' % v for v in [('V3　当前', '09:52　盘螺 8 单价', '<span class="ctag g">当前</span>'), ('V2', '09:47　说明段改写', '<span class="cwh sm">回到此版</span>'), ('V1', '09:41　首稿', '<span class="cwh sm">回到此版</span>')])
    c = DOCFR('改后-2　版本半屏：一键回上一版', doc(sub='<span>数据截至 09:41</span>' + V3TAG, rows=rows, tot=('38.500', '158,180.00')) + sheet('<div class=sht2>版本记录</div>' + vers), lite)
    slots = [LK, LK, sv(P_PEN, TEAL, 16)]
    rows2 = [docrow(0, cls='lk', slot=slots[0]), docrow(1, cls='lk', slot=slots[1]), docrow(2, cls='sel', slot=slots[2])]
    d = DOCFR('改后-3　选中盘螺 8 一行改写：其余各格逐字锁定', doc(rows=rows2, slot=slots, para=None) + cmpb('盘螺 8', '单价改 4,280.00'), lite)
    return [a, b], [c, d]
# ---------- L349
I3 = '<i style="width:20px;height:20px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-style:normal;font-size:11px;font-weight:700;color:#7A5518;background:linear-gradient(158deg,rgba(214,170,90,.5),rgba(255,255,255,.6));box-shadow:inset 0 0 0 1px rgba(176,136,58,.5)">3</i>'
def np3(h): return h.replace('<div class=dpara><div class=h>说明</div>', '<div class=dpara><div class=h style="display:flex;align-items:center;gap:8px">%s说明</div>' % I3)
def f349(lite):
    a = DOCFR('改前　全屏文稿：只能整稿重说', doc() + BAR0, lite)
    mk = lambda n: '<i>%d</i>' % n
    cnt = '<div class=cells2 style="flex:0 0 108px;height:auto"><div><div class=k>批注（条）</div><div class=v>3</div></div></div>'
    rows = [docrow(0, slot=mk(1)), docrow(1, slot=''), docrow(2, slot=mk(2))]
    para = PARA + ''
    b = DOCFR('改后-1　多处先留批注：行首编号，底部累计，一次发给 AI', np3(doc(rows=rows, slot=['', '', ''], para=PARA, parac='')) + bar(cnt, '<span class=cpl>一起发给 AI</span>'), lite)
    lst = ''.join('<div class=lrow><div class=a>%s<small>%s</small></div><div class=n>%s</div></div>' % v for v in [('1　三级螺纹 25', '单价改 4,060.00', '<span class=ctag>涉金额</span>'), ('2　盘螺 8', '吨数改 6.500', '<span class=ctag>涉金额</span>'), ('3　说明', '改成一句话', '<span class="ctag g">仅文字</span>')])
    c = DOCFR('改后-2　批注半屏：涉及钱数的条单独标出', np3(doc(rows=rows, slot=['', '', ''], para=PARA)) + sheet('<div class=sht2>批注</div>' + lst + '<div class=btnrow><span class=cwh>继续批注</span><span class=cpl>一起发给 AI</span></div>'), lite)
    rows2 = [docrow(0, slot=mk(1)), docrow(1, slot=''), docrow(2, slot=mk(2))]
    cells = '<div class=cells2 style="flex:1;height:auto"><div><div class=k>已改（处）</div><div class=v>1</div></div><div><div class=k>待确认（处）</div><div class=v>2</div></div></div>'
    d = DOCFR('改后-3　发送后：说明已改，两处涉钱数的留待确认', np3(doc(rows=rows2, slot=['', '', ''], para='三级螺纹 25 出得比上期多，盘螺 8 没有出库。', parac='chg')) + bar(cells, '<span class=cpl style="flex:0 0 120px">确认钱数</span>'), lite)
    return [a, b], [c, d]
# ---------- L351
def f351(lite):
    tag = '<span class=ctag>系统生成，未经核对</span>'
    a = DOCFR('改前　给财务的稿件：页头没有标注', doc(right=XBTN) + BAR0, lite)
    b = DOCFR('改后　页头只加一枚标签', doc(sub='<span>数据截至 09:41</span>' + tag) + BAR0, lite)
    return [a, b]
a, b = f329(False); al, bl = f329(True)
save('L329-就地改稿', 'L329 周报、出账稿选中一段，说怎么改，就地改', '第一排改前｜改后-1；第二排改后-2｜改后-3；第三排 .lite 降级（改后-1｜改后-3）。', [a, b, [al[1], bl[1]]])
a, b = f335(False); al, bl = f335(True)
save('L335-版本栈与锁定', 'L335 草稿版本栈与局部锁定改写', '第一排改前｜改后-1；第二排改后-2｜改后-3；第三排 .lite 降级（改后-2｜改后-3）。', [a, b, [bl[0], bl[1]]])
a, b = f349(False); al, bl = f349(True)
save('L349-多处批注', 'L349 在文稿多处先留批注，再一次发给 AI', '第一排改前｜改后-1；第二排改后-2｜改后-3；第三排 .lite 降级（改后-1｜改后-2）。', [a, b, [al[1], bl[0]]])
x = f351(False); xl = f351(True)
save('L351-稿头标签', 'L351 给财务的稿件页头标「系统生成，未经核对」', '第一排改前｜改后；第二排 .lite 降级。', [x, [xl[1]]], rh=890)
