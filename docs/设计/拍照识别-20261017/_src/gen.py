# -*- coding: utf-8 -*-
# 问044 拍照识别填数 预览生成器：python3 gen.py → 在上一级目录写 html，再用 shot.sh 截 png
import io, os
OUT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEAL1, TEAL2 = 'rgba(92,170,172,.82)', 'rgba(66,146,150,.74)'
CSS = ('''
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:-apple-system,"PingFang SC",sans-serif;background:#ECE9E3;color:#25272A;padding:26px 36px}
.no{font-size:20px;font-weight:700;letter-spacing:.5px}.ttl{font-size:14px;color:#43464A;margin:4px 0 18px}
.grid{display:flex;gap:28px;align-items:flex-start}
.cp{font-size:12px;color:#5F6368;margin-bottom:8px}
.ph{width:375px;height:760px;border-radius:26px;overflow:hidden;position:relative;background:linear-gradient(165deg,#F4F2EE,#EBE8E3 58%,#E2DED7);box-shadow:0 8px 30px rgba(60,66,72,.14)}
.ph.w320{width:320px}
.sb{height:34px;padding:12px 20px 0;font-size:12px;font-weight:600;display:flex;justify-content:space-between}
.nav{height:40px;display:flex;align-items:center;padding:0 16px;font-size:16px;font-weight:600}.nav .bk{width:28px;color:#5F6368;font-weight:400}
.g{margin:8px 16px 0;padding:4px 14px 10px;border-radius:20px;background:linear-gradient(180deg,rgba(255,255,255,.52),rgba(255,255,255,.30));box-shadow:inset 0 1px 0 rgba(255,255,255,.92),0 6px 18px rgba(60,66,72,.08)}
.sec{font-size:12px;color:#5F6368;padding:10px 0 2px;display:flex;align-items:center}
.f{display:flex;align-items:center;min-height:48px;border-bottom:.5px solid rgba(60,66,72,.12);font-size:14px;gap:8px}
.f:last-child{border:0}.f .k{width:68px;color:#5F6368;flex-shrink:0}.f .v{flex:1;text-align:right;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.f .v.e{color:#9A9EA3}
.f.ai{margin:3px -8px;padding:0 8px;border-radius:12px;background:linear-gradient(180deg,rgba(92,170,172,.20),rgba(92,170,172,.10));box-shadow:inset 0 1px 0 rgba(255,255,255,.7);border-bottom:0}
.f.low{margin:3px -8px;padding:0 8px;border-radius:12px;background:linear-gradient(180deg,rgba(214,168,76,.30),rgba(214,168,76,.16));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),0 0 0 1px rgba(176,136,58,.35);border-bottom:0}
.f.miss{margin:3px -8px;padding:0 8px;border-radius:12px;background:rgba(70,76,82,.06);box-shadow:inset 0 0 0 1px rgba(70,76,82,.22);border-bottom:0}
.f.edit{margin:3px -8px;padding:0 8px;border-radius:12px;background:linear-gradient(180deg,rgba(120,138,176,.24),rgba(120,138,176,.12));box-shadow:inset 0 1px 0 rgba(255,255,255,.7);border-bottom:0}
.tg{font-size:10.5px;padding:2px 7px;border-radius:999px;white-space:nowrap;flex-shrink:0}
.tg.ai{color:#2F6F72;background:rgba(92,170,172,.22)}.tg.low{color:#7A5A1E;background:rgba(214,168,76,.30)}.tg.edit{color:#3F4F78;background:rgba(120,138,176,.26)}.tg.miss{color:#5F6368;background:rgba(70,76,82,.12)}.tg.ok{color:#2F6F72;background:transparent}
.cells{display:flex;margin:6px 0 4px}
.cells .ce{flex:1;text-align:center;padding:6px 0;border-right:.5px solid rgba(60,66,72,.14);min-width:0}.cells .ce:last-child{border:0}
.ce .l{font-size:11px;color:#5F6368}.ce .n{font-size:20px;font-weight:600;margin-top:2px;white-space:nowrap}.ce .n.am{color:#7A5A1E}.ce .n.tl{color:#2F6F72}
.sp{display:flex;gap:10px;margin:2px 0 6px}.sp .c{flex:1;min-width:0;padding:8px 10px;border-radius:12px;background:rgba(255,255,255,.55);box-shadow:inset 0 1px 0 #fff}
.sp .c .l{font-size:11px;color:#5F6368}.sp .c .n{font-size:17px;font-weight:600;margin-top:2px;white-space:nowrap}
.sp .c.ai{background:linear-gradient(180deg,rgba(92,170,172,.22),rgba(92,170,172,.10))}.sp .c.low{background:linear-gradient(180deg,rgba(214,168,76,.32),rgba(214,168,76,.16));box-shadow:0 0 0 1px rgba(176,136,58,.35)}
.sp .c.edit{background:linear-gradient(180deg,rgba(120,138,176,.26),rgba(120,138,176,.12))}
.sp .c .s{font-size:10.5px;color:#5F6368;margin-top:3px;white-space:nowrap}
.ph-row{display:flex;gap:10px;padding:8px 0 4px}
.tile{width:64px;height:64px;border-radius:14px;background:rgba(255,255,255,.55);box-shadow:inset 0 1px 0 #fff;display:flex;align-items:center;justify-content:center;font-size:24px;color:#80848A;flex-shrink:0}
.tile.img{background:linear-gradient(135deg,#C9C4B8,#A9A394);color:#fff;font-size:11px}
.btn{height:48px;border-radius:24px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:600;gap:8px;white-space:nowrap}
.btn.m{color:#fff;background:linear-gradient(180deg,@T1@,@T2@);box-shadow:inset 0 1px 0 rgba(255,255,255,.45),0 6px 16px rgba(66,146,150,.28)}
.btn.s{color:#25272A;background:linear-gradient(180deg,rgba(255,255,255,.80),rgba(255,255,255,.52));box-shadow:inset 0 1px 0 #fff,0 3px 10px rgba(60,66,72,.10)}
.btn.old{border-radius:12px;background:#fff;color:#25272A;box-shadow:0 1px 3px rgba(0,0,0,.1);font-weight:500}
.row2{display:flex;gap:10px;margin:10px 16px 0}.row2 .btn{flex:1;min-width:0}
.scan{margin:10px 16px 0;padding:10px 14px;border-radius:20px;display:flex;align-items:center;gap:12px;background:linear-gradient(180deg,rgba(92,170,172,.26),rgba(92,170,172,.12));box-shadow:inset 0 1px 0 rgba(255,255,255,.85),0 6px 18px rgba(66,146,150,.14)}
.scan .th{width:52px;height:64px;border-radius:10px;background:linear-gradient(135deg,#CFCABE,#A9A394);position:relative;overflow:hidden;flex-shrink:0}
.scan .th i{position:absolute;left:0;right:0;top:46%;height:3px;background:rgba(255,255,255,.95);box-shadow:0 0 8px 2px rgba(92,170,172,.9)}
.scan .t1{font-size:14px;font-weight:600}.scan .t2{font-size:12px;color:#43464A;margin-top:3px}
.scan .x{margin-left:auto;font-size:13px;color:#43464A;padding:8px 4px}
.bar{height:4px;border-radius:2px;background:rgba(66,146,150,.18);margin-top:8px;overflow:hidden}.bar i{display:block;width:46%;height:100%;border-radius:2px;background:rgba(66,146,150,.8)}
.sk{display:inline-block;width:76px;height:12px;border-radius:6px;background:linear-gradient(90deg,rgba(92,170,172,.12),rgba(92,170,172,.32),rgba(92,170,172,.12))}
.foot{position:absolute;left:0;right:0;bottom:0;padding:14px 16px 22px;background:linear-gradient(180deg,rgba(236,233,227,0),rgba(236,233,227,.86) 38%,rgba(236,233,227,.96));backdrop-filter:blur(12px)}
.mask{position:absolute;inset:0;background:rgba(37,39,42,.38)}
.toast{position:absolute;left:50%;top:42%;transform:translateX(-50%);width:110px;height:110px;border-radius:14px;background:rgba(40,40,40,.85);color:#fff;font-size:14px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px}
.toast i{width:30px;height:30px;border-radius:50%;border:3px solid rgba(255,255,255,.35);border-top-color:#fff}
.dlg{position:absolute;left:0;right:0;bottom:0;padding:12px 16px 24px;border-radius:26px 26px 0 0;background:#fff}
.dlg .h{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:600;margin-bottom:6px}
.dlg .h b{font-size:11px;font-weight:500;padding:2px 8px;border-radius:999px;background:#E8EEF7;color:#5C78A8}
.dlg .r{display:flex;justify-content:space-between;padding:10px 0;border-bottom:.5px solid #eee;font-size:14px}.dlg .r span:first-child{color:#5F6368}
.dlg .n{font-size:11px;color:#9A9EA3;text-align:center;margin-top:8px}
.fail{margin:10px 16px 0;padding:12px 14px;border-radius:20px;background:linear-gradient(180deg,rgba(255,255,255,.52),rgba(255,255,255,.30));box-shadow:inset 0 1px 0 #fff,0 6px 18px rgba(60,66,72,.08),inset 3px 0 0 rgba(176,136,58,.7)}
.fail .t1{font-size:14px;font-weight:600}.fail .rd{margin-top:8px;font-size:12px;color:#43464A;line-height:1.7}
.fail .rd span{display:inline-block;padding:1px 8px;margin:2px 4px 2px 0;border-radius:8px;background:rgba(70,76,82,.09)}
.fail .acts{display:flex;gap:10px;margin-top:12px}.fail .acts .btn{flex:1;height:42px;font-size:14px}
.scrim{position:absolute;inset:0;background:rgba(40,34,28,.28)}.sheet{position:absolute;left:0;right:0;bottom:0;padding:8px 0 22px;border-radius:26px 26px 0 0;background:linear-gradient(180deg,rgba(250,249,246,.96),rgba(244,242,238,.98));box-shadow:0 -6px 24px rgba(40,34,28,.14)}.sheet .hd{width:36px;height:4px;border-radius:2px;background:rgba(60,66,72,.2);margin:0 auto 8px}.sheet .stt{display:flex;justify-content:space-between;align-items:center;padding:6px 16px;font-size:16px;font-weight:600}.sheet .cl{width:28px;height:28px;border-radius:14px;background:rgba(70,76,82,.1);display:flex;align-items:center;justify-content:center;font-weight:400}
.cmp{display:flex;align-items:center;gap:6px}
.sum{display:flex;align-items:center;gap:8px;margin:10px 16px 0}
.pill{display:inline-flex;align-items:center;gap:5px;padding:5px 12px;border-radius:999px;font-size:12px;font-weight:600;white-space:nowrap}
.pill.ai{background:rgba(92,170,172,.22);color:#2F6F72}.pill.low{background:rgba(214,168,76,.30);color:#7A5A1E}.pill.miss{background:rgba(70,76,82,.12);color:#43464A}
.line2{display:flex;justify-content:space-between;font-size:14px;padding:11px 0;border-bottom:.5px solid rgba(60,66,72,.12)}
''').replace('@T1@',TEAL1).replace('@T2@',TEAL2)

CAM = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 100-7 3.5 3.5 0 000 7z"/></svg>'

def phone(title, body, w=375, h=760, extra=''):
    return ('<div class="ph%s" style="height:%dpx"><div class="sb"><span>9:41</span><span>●●●</span></div>'
            '<div class="nav"><span class="bk">‹</span>%s</div>%s%s</div>') % (' w320' if w == 320 else '', h, title, body, extra)

def rphone(img, w=375, extra='', real_h=1520):
    # 改前：真渲染图直接放进手机框（不画任何元素）；extra 为叠层
    h = int(round(real_h * w / 750.0))
    return ('<div class="ph%s" style="height:%dpx;background:#E9E6E0"><img src="改前渲染/%s" style="display:block;width:%dpx;height:%dpx">%s</div>') % (' w320' if w == 320 else '', h, img, w, h, extra)

def f(k, v, st='', tag=''):
    t = ('<span class="tg %s">%s</span>' % (st, tag)) if tag else ''
    ve = ' e' if v in ('', '—') else ''
    return '<div class="f %s"><span class="k">%s</span><span class="v%s">%s</span>%s</div>' % (st, k, ve, v or '—', t)

def sp(items):
    # items: (label, value, state, sub)
    h = ''
    for l, n, st, s in items:
        h += '<div class="c %s"><div class="l">%s</div><div class="n">%s</div>%s</div>' % (st, l, n, ('<div class="s">%s</div>' % s) if s else '')
    return '<div class="sp">%s</div>' % h

def cells(items):
    return '<div class="cells">%s</div>' % ''.join('<div class="ce"><div class="l">%s</div><div class="n %s">%s</div></div>' % (l, c, n) for l, n, c in items)

def page(no, title, before, after, bl='改前', al='改后', width=860, h=860, wcol=None):
    s = ('<!doctype html><html><head><meta charset="utf-8"><title>%s</title><style>%s</style></head><body>'
         '<div class="no">%s</div><div class="ttl">%s</div>'
         '<div class="grid"><div><div class="cp">%s</div>%s</div><div><div class="cp">%s</div>%s</div></div>'
         '<script>document.title="W="+document.documentElement.scrollWidth+" CW="+document.documentElement.clientWidth+" PH="+Array.prototype.map.call(document.querySelectorAll(".ph"),function(p){var o=0;p.querySelectorAll("*").forEach(function(e){var r=e.getBoundingClientRect(),q=p.getBoundingClientRect();if(r.right>q.right+0.5||r.left<q.left-0.5)o++});return o}).join(",")</script>'
         '</body></html>') % (no, CSS, no, title, bl, before, al, after)
    fn = no + '.html'
    with io.open(os.path.join(OUT, fn), 'w', encoding='utf-8') as fh: fh.write(s)
    return fn

PRI = '<div class="row2"><div class="btn m">%s 拍照识别</div><div class="btn s">相册</div></div>' % CAM

def add_form(top='', mid='', photos=None, w=375):
    return (top +
      '<div class="g"><div class="sec">入库信息</div>' + mid + '</div>')

# ---------- 问044-1 入口按钮（入库登记页，库管） ----------
def s1():
    base_fields = f('车牌号', '晋MA8392') + f('单号', 'SJRK-202610-017') + f('对方单位', '建龙钢铁')
    spec = ('<div class="g"><div class="sec">Φ25 × 12000</div>' + sp([('件数', '208', '', ''), ('理论重量（吨）', '12.480', '', '')]) + '</div>'
            '<div class="g"><div class="sec">Φ20 × 9000</div>' + sp([('件数', '160', '', ''), ('理论重量（吨）', '7.890', '', '')]) + '</div>')
    before = rphone('b_addf.png')
    after = phone('登记入库', PRI + '<div class="g"><div class="sec">入库信息</div>%s</div>%s'
        '<div class="g"><div class="sec">照片</div><div class="ph-row"><div class="tile">＋</div></div></div>' % (base_fields, spec))
    return page('问044-1', '入口按钮：库管入库登记页（运维同入口）。改前为 pages/add 真渲染（现网这页没有识别入口）；主按钮青瓷染色玻璃，次按钮白玻璃', before, after)

# ---------- 问044-2 识别中 ----------
def s9():
    fl = f('车牌号', '') + f('单号', '') + f('对方单位', '建龙钢铁')
    spec = '<div class="g"><div class="sec">Φ25 × 12000</div>' + sp([('件数', '', '', ''), ('理论重量（吨）', '', '', '')]) + '</div>'
    before = rphone('b_addf.png')
    scan = ('<div class="scan"><div class="th"><i></i></div><div style="flex:1;min-width:0"><div class="t1">识别中</div>'
            '<div class="t2">车牌 单号 吨数</div><div class="bar"><i></i></div></div><div class="x">取消</div></div>')
    sk = lambda k: '<div class="f ai"><span class="k">%s</span><span class="v"><span class="sk"></span></span></div>' % k
    fl2 = sk('车牌号') + sk('单号') + f('对方单位', '建龙钢铁')
    spec2 = ('<div class="g"><div class="sec">Φ25 × 12000</div><div class="sp"><div class="c ai"><div class="l">件数</div><div class="n"><span class="sk" style="width:40px"></span></div></div>'
             '<div class="c ai"><div class="l">理论重量（吨）</div><div class="n"><span class="sk" style="width:56px"></span></div></div></div></div>')
    after = phone('登记入库', scan + '<div class="g"><div class="sec">入库信息</div>%s</div>%s' % (fl2, spec2))
    return page('问044-9', '入库登记页拍照后识别中：改后在页内显示缩略图与进度，其余可看可取消。改前为 pages/add 真渲染（现网这页没有识别，空字段渲染器会画成粗黑占位字，故改前填同一份示例值）', before, after)

# ---------- 问044-3 回填待核对 ----------
def s3a(w=375, no='问044-3', note='识别结果回填待核对：识别值染青瓷，把握低的染琥珀并标待核对；吨数、件数一律要人点一下确认'):
    top = ('<div class="sum"><span class="pill ai">已识别 5</span><span class="pill low">待核对 2</span><span class="pill miss">未识别 0</span></div>')
    fl = f('车牌号', '晋MA8392', 'ai', '识别') + f('单号', 'SJRK-202610-017', 'ai', '识别') + f('对方单位', '建龙钢铁')
    spec = ('<div class="g"><div class="sec">Φ25 × 12000</div>' + sp([('件数', '208', 'low', '待核对'), ('理论重量（吨）', '12.480', 'low', '待核对')]) + '</div>'
            '<div class="g"><div class="sec">Φ20 × 9000</div>' + sp([('件数', '160', 'ai', '识别'), ('理论重量（吨）', '7.890', 'ai', '识别')]) + '</div>')
    scan = ('<div class="scan" style="padding:8px 14px"><div class="th" style="width:36px;height:44px"></div><div style="flex:1;min-width:0"><div class="t1">已回填</div>'
            '</div><div class="x">重拍</div></div>')
    foot = '<div class="foot"><div class="btn m">提交入库</div></div>'
    old_fl = f('车牌号', '晋MA8392') + f('单号', 'SJRK-202610-017') + f('对方单位', '建龙钢铁')
    old_spec = ('<div class="g"><div class="sec">Φ25 × 12000</div>' + sp([('件数', '208', '', ''), ('理论重量（吨）', '12.480', '', '')]) + '</div>'
                '<div class="g"><div class="sec">Φ20 × 9000</div>' + sp([('件数', '160', '', ''), ('理论重量（吨）', '7.890', '', '')]) + '</div>')
    dlg = ('<div class="mask"></div><div class="dlg"><div class="h">识别结果<b>AI 识别</b></div>'
           '<div class="r"><span>车牌</span><span>晋MA8392</span></div><div class="r"><span>单号</span><span>SJRK-202610-017</span></div>'
           '<div class="r"><span>Φ25 吨数</span><span>12.480</span></div><div class="r"><span>Φ25 件数</span><span>208</span></div>'
           '<div class="r"><span>Φ20 吨数</span><span>7.890</span></div><div class="r"><span>Φ20 件数</span><span>160</span></div>'
           '<div style="display:flex;gap:10px;margin-top:14px"><div class="btn old" style="flex:1;height:44px">逐项修改</div><div class="btn old" style="flex:1;height:44px;background:#5C9A8E;color:#fff">核对无误</div></div>'
           '<div class="n">AI 建议，需人工确认</div></div>')
    before = rphone('b_addf.png', w=w)
    after = phone('登记入库', scan + top + '<div class="g"><div class="sec">入库信息</div>%s</div>%s' % (fl, spec), w=w, extra=foot)
    return before, after

def s10():
    b, a = s3a()
    return page('问044-10', '入库登记页识别结果回填待核对：识别值染青瓷，把握低的染琥珀并标待核对。改前为 pages/add 真渲染（现网无识别，示例值同改后）', b, a)

# ---------- 问044-4 失败或看不清 ----------
def s11():
    fl = f('车牌号', '晋MA8392', 'ai', '识别') + f('单号', '', 'miss', '看不清') + f('对方单位', '建龙钢铁')
    spec = ('<div class="g"><div class="sec">Φ25 × 12000</div>' + sp([('件数', '', 'miss', '未识别'), ('理论重量（吨）', '', 'miss', '未识别')]) + '</div>')
    ful = lambda l: l
    before = rphone('b_addf.png')
    failc = ('<div class="fail"><div style="display:flex;gap:12px"><div class="th" style="width:44px;height:56px;border-radius:8px;background:linear-gradient(135deg,#D8D4CA,#B9B3A4);flex-shrink:0"></div>'
             '<div style="min-width:0"><div class="t1">只认出车牌</div><div class="rd"><span>建龙钢铁</span><span>晋MA8392</span><span>12</span></div></div></div>'
             '<div class="acts"><div class="btn s">重拍</div><div class="btn s">手工填写</div></div></div>')
    after = phone('登记入库', failc + '<div class="g"><div class="sec">入库信息</div>%s</div>%s' % (fl, spec),
        extra='<div class="foot"><div class="btn m">提交入库</div></div>')
    return page('问044-11', '入库登记页识别失败或看不清：认出多少填多少，没认出的留空并标记，图上读到的字原样列出；提交不拦。改前为 pages/add 真渲染（示例值同上）', before, after)

# ---------- 问044-5 人改了数 ----------
def s5():
    top = '<div class="sum"><span class="pill ai">已识别 5</span><span class="pill low">待核对 1</span><span class="pill" style="background:rgba(120,138,176,.26);color:#3F4F78">已改 1</span></div>'
    fl = f('车牌号', '晋MA8392', 'ai', '识别') + f('单号', 'SJRK-202610-017', 'ai', '识别') + f('对方单位', '建龙钢铁')
    spec = ('<div class="g"><div class="sec">Φ25 × 12000</div>' + sp([('件数', '208', 'ai', '识别'), ('理论重量（吨）', '12.840', 'edit', '识别 12.480')]) + '</div>'
            '<div class="g"><div class="sec">Φ20 × 9000</div>' + sp([('件数', '160', 'low', '待核对'), ('理论重量（吨）', '7.890', 'ai', '识别')]) + '</div>')
    spec_b = ('<div class="g"><div class="sec">Φ25 × 12000</div>' + sp([('件数', '208', '', ''), ('理论重量（吨）', '12.840', '', '')]) + '</div>'
            '<div class="g"><div class="sec">Φ20 × 9000</div>' + sp([('件数', '160', '', ''), ('理论重量（吨）', '7.890', '', '')]) + '</div>')
    before = rphone('b5_add.png')
    after = phone('登记入库', top + '<div class="g"><div class="sec">入库信息</div>%s</div>%s' % (fl, spec),
        extra='<div class="foot"><div class="btn m">提交入库</div></div>')
    return page('问044-5', '人改了某个数后：改过的格染灰蓝，格内写出识别原值，提交后识别值与终值都留痕；同一份数据：识别 12.480，人改 12.840。改前为 pages/add 真渲染，改了没有任何标记', before, after)

# ---------- 问044-7 进项发票（物采） ----------
def s7():
    body = ('<div class="scrim"></div><div class="sheet"><div class="hd"></div><div class="stt"><span>进项发票核销</span><span class="cl">×</span></div>'
            + PRI + '<div class="sum"><span class="pill ai">已识别 3</span><span class="pill low">待核对 1</span></div>'
            '<div class="g"><div class="sec">发票</div>' + f('发票号码', '24142000000318', 'ai', '识别') + f('开票日期', '2026-10-15', 'ai', '识别')
            + sp([('价税合计（元）', '48,620.50', 'low', '待核对'), ('税额（元）', '5,593.64', 'ai', '识别')]) + '</div>'
            '<div style="padding:12px 16px 0"><div class="btn m">开始核销</div></div></div>')
    after = phone('进项发票', '', h=600, extra=body)
    return page('问044-7', '物采：进项发票与结算单拍照（压缩包入口保留），半屏弹层与改前同形态。财务岗在系统里归物采、业务经理，没有单独的财务角色。改前为 components/invoice-sheet 真渲染', rphone('b7_inv.png', real_h=1200), after)

# ---------- 问044-8 320pt ----------
def s8():
    b, a = s3(w=320)
    # 再放一屏改了数的 320
    return page('问044-8', '320pt 宽核对：问044-3 的出库详情页改后在 320 宽下不溢出（脚本量过）。改前为示意：渲染器固定 375 宽，改前图是 375 宽真渲染按比例缩到 320，没有重排', b, a, width=760)


# ---------- 出库详情页（pages/detail 出库单卡）改后：问044-2/3/4/6 ----------
PLATE = '<div style="margin:10px 0 4px"><span style="display:inline-block;padding:4px 12px;border-radius:8px;background:linear-gradient(180deg,#2F5FA8,#1E4586);color:#fff;font-size:14px;font-weight:600;letter-spacing:.5px">晋MA8392</span></div>'
def dcard(inner_top, no_f, w_cell):
    return (inner_top + '<div class="g">' + PLATE + no_f + '<div class="sec">Φ25 × 12000</div>'
            + sp([w_cell, ('计划（吨）', '12.500', '', '')]) + '</div>')
DFOOT = '<div class="foot"><div class="btn m">核对无误 确认上传</div></div>'
def dtitle(): return '出库单详情'

def s6():
    after = phone(dtitle(), PRI + dcard('', f('单据编号', 'SJTH-202610-031'), ('实发（吨）', '12.480', '', '')), extra=DFOOT)
    return page('问044-6', '出库盖章单入口（库管，出库详情页、提货计划导出页同款）：现有识别入口并入同一套按钮，权限不变。改前改后同为 pages/detail 出库单卡，同一份数据；改前为真渲染', rphone('b6_detail.png'), after)

def s2():
    scan = ('<div class="scan"><div class="th"><i></i></div><div style="flex:1;min-width:0"><div class="t1">识别中</div>'
            '<div class="t2">单号 吨数</div><div class="bar"><i></i></div></div><div class="x">取消</div></div>')
    sk = '<div class="f ai"><span class="k">单据编号</span><span class="v"><span class="sk"></span></span></div>'
    skc = ('实发（吨）', '<span class="sk" style="width:56px"></span>', 'ai', '')
    after = phone(dtitle(), dcard(scan, sk, skc))
    return page('问044-2', '出库详情页拍照后识别中：现网识别中是原生转圈遮罩，页面全锁；改后在页内显示缩略图与进度，其余可看可取消。改前为示意：底页是 pages/detail 真渲染，原生 wx.showLoading 层渲染器不含，那一层为示意', rphone('b2_detail.png', extra='<div class="mask"></div><div class="toast"><i></i>识别中</div>'), after)

def s3(w=375, no='问044-3'):
    top = '<div class="sum"><span class="pill ai">已识别 1</span><span class="pill low">待核对 1</span></div>'
    scan = ('<div class="scan" style="padding:8px 14px"><div class="th" style="width:36px;height:44px"></div><div style="flex:1;min-width:0"><div class="t1">已回填</div>'
            '</div><div class="x">重拍</div></div>')
    after = phone(dtitle(), dcard(scan + top, f('单据编号', 'SJTH-202610-031', 'ai', '识别'), ('实发（吨）', '12.480', 'low', '待核对')), w=w, extra=DFOOT)
    before = rphone('b3_confirm.png', w=w)
    return before, after

def s3p():
    b, a = s3()
    return page('问044-3', '出库详情页识别结果回填待核对：识别值染青瓷，把握低的染琥珀并标待核对；改前为核对弹层（pages/detail 加 components/ai-confirm 真渲染）再回填，改后直接回填到页内字段，同一页同一份数据', b, a)

def s4():
    failc = ('<div class="fail"><div style="display:flex;gap:12px"><div class="th" style="width:44px;height:56px;border-radius:8px;background:linear-gradient(135deg,#D8D4CA,#B9B3A4);flex-shrink:0"></div>'
             '<div style="min-width:0"><div class="t1">只认出车牌</div><div class="rd"><span>晋MA8392</span><span>12</span></div></div></div>'
             '<div class="acts"><div class="btn s">重拍</div><div class="btn s">手工填写</div></div></div>')
    after = phone(dtitle(), dcard(failc, f('单据编号', '', 'miss', '看不清'), ('实发（吨）', '', 'miss', '未识别')), extra=DFOOT)
    return page('问044-4', '出库详情页识别失败或看不清：认出多少填多少，没认出的留空并标记；提交不拦。改前为 pages/detail 真渲染（现网失败只有一行没认出来的提示）', rphone('b4_detailtip.png'), after)

for fn in (s1, s2, s3p, s4, s5, s6, s7, s8, s9, s10, s11):
    print(fn())
