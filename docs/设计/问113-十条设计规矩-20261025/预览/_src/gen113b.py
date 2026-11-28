# -*- coding: utf-8 -*-
"""问113-P4（批 C 字号地板 24rpx 的拥挤度）与 P5（批 D 圆角 6 档＋左色条改圆点）生成器。
只出图，不碰小程序代码；沿用 gen113.py 的渲染做法与实机还原（页面底色、卡片底色、底栏照实机原样）。
示例数全部为编的示意。
用法：python3 gen113b.py            出 P4、P5
      python3 gen113b.py measure    只打印 P4 折行／截断实测（不落盘交付件）
"""
import io, os, re, sys, json, subprocess, hashlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen113 as g

SRC = g.SRC
OUT = g.OUT
R = g.R
CH = g.CH


# ---------------- 通用：字号地板、选择器加作用域 ----------------
TOKMAP = {20: 24, 21: 24, 22: 24, 23: 24, 24: 24, 25: 24, 26: 28, 27: 28, 28: 28, 29: 28, 30: 32, 31: 32, 32: 32,
          34: 32, 36: 40, 38: 40, 40: 40, 42: 40, 44: 40}


def floor_css(css):
    """把 rpx 字号并到 24/28/32/40 四档（最小 24rpx）；底栏 .tx／.dot 与状态栏不动（完全照实机原样）。"""
    parts = css.split('}')
    out = []
    for r in parts[:-1]:
        if '{' not in r:
            out.append(r)
            continue
        sel, body = r.split('{', 1)
        if re.search(r'\.(tx|dot|sbar)\b', sel):
            out.append(r)
            continue
        body = re.sub(r'font-size:\s*(\d+)rpx', lambda m: 'font-size:%drpx' % TOKMAP[int(m.group(1))], body)
        out.append(sel + '{' + body)
    return '}'.join(out) + '}' + parts[-1]


def scope(css, pre):
    """给每条规则的选择器加前缀（逗号分隔逐个加）；@规则不处理。"""
    parts = css.split('}')
    out = []
    for r in parts[:-1]:
        if '{' not in r:
            out.append(r)
            continue
        sel, body = r.split('{', 1)
        sel = ','.join(pre + ' ' + s.strip() for s in sel.split(','))
        out.append(sel + '{' + body)
    return '}'.join(out) + '}' + parts[-1]


# ---------------- 任务中心：照实机 wxss 还原（只取首屏用到的块）----------------
TC_REAL = '''
.page{padding:8rpx 32rpx 0;color:#25272A}
.gl{position:relative;border-radius:36rpx;margin-top:16rpx;background:linear-gradient(180deg,rgba(255,255,255,.46),rgba(255,255,255,.22));border:2rpx solid rgba(255,255,255,.58);backdrop-filter:blur(18px) saturate(1.7);box-shadow:inset 0 2rpx 0 rgba(255,255,255,.92),inset 2rpx 0 0 rgba(255,255,255,.5),inset 0 -2rpx 0 rgba(50,56,62,.10),0 20rpx 52rpx rgba(40,44,48,.09)}
.gl::after{content:'';position:absolute;left:0;right:0;top:0;height:42%;border-radius:inherit;background:linear-gradient(180deg,rgba(255,255,255,.34),rgba(255,255,255,0));pointer-events:none}
.gl.gr{background:linear-gradient(180deg,rgba(214,128,112,.20),rgba(255,255,255,.18))}
.strip{display:flex;gap:16rpx;margin-top:16rpx}
.tile{flex:1;height:116rpx;margin-top:0;border-radius:32rpx;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center}
.tile .tl{font-size:22rpx;font-weight:500;color:#5F6367}
.tile .tn{font-size:42rpx;font-weight:700;line-height:1.15;margin-top:8rpx}
.tile.on{background:linear-gradient(180deg,rgba(255,255,255,.95),rgba(255,255,255,.66));box-shadow:inset 0 2rpx 0 #FEFEFC,0 16rpx 40rpx rgba(40,44,48,.14),0 0 0 2rpx rgba(255,255,255,.7)}
.tile.on .tl{color:#25272A;font-weight:700}
.tile.er .tl,.tile.er .tn{color:#8F4F43}
.gh{display:flex;align-items:center;padding:32rpx 32rpx 16rpx}
.gdot{width:16rpx;height:16rpx;border-radius:50%;background:#6B8F7A}
.gt{font-size:28rpx;font-weight:700;margin-left:16rpx}
.gn{margin-left:auto;font-size:24rpx;font-weight:600;color:#5F6367}
.t-plan{--m:#8E9964;--d:#3E4800;--m45:rgba(142,153,100,.45);--m80:rgba(142,153,100,.8);--dn:#B0B892;--cu:#8B9166;--ct:#A7AF86;--cb:#7D8758}
.t-set{--m:#57A19C;--d:#004D4A;--m45:rgba(87,161,156,.45);--m80:rgba(87,161,156,.8);--dn:#89BDBA;--cu:#669492;--ct:#7CB6B2;--cb:#4D8E89}
.ci{flex:none;width:68rpx;height:68rpx;border-radius:22rpx;position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;margin-right:24rpx;background:linear-gradient(180deg,var(--ct),var(--cb));border:2rpx solid rgba(255,255,255,.6);box-shadow:inset 0 3rpx 0 rgba(255,255,255,.8),inset 0 -2rpx 0 rgba(10,30,22,.25),0 10rpx 24rpx var(--m45)}
.ci::before{content:'';position:absolute;left:0;right:0;top:0;height:50%;background:linear-gradient(180deg,rgba(255,255,255,.5),rgba(255,255,255,0))}
.ci.s{width:60rpx;height:60rpx;border-radius:20rpx}
.ci svg{width:32rpx;height:32rpx;position:relative}
.own{flex:none;display:inline-flex;align-items:center;height:44rpx;padding:0 24rpx;border-radius:22rpx;font-size:24rpx;font-weight:600;color:#5F6367;background:rgba(70,76,82,.10);border:2rpx solid rgba(255,255,255,.5);box-sizing:border-box}
.own.me{color:#FEFEFC;background:linear-gradient(180deg,rgba(98,128,112,.92),rgba(62,92,76,.92));border-color:rgba(255,255,255,.45);box-shadow:inset 0 2rpx 0 rgba(255,255,255,.5),0 0 16rpx rgba(111,140,123,.4)}
.ng{display:flex}
.gc{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center}
.gc + .gc{border-left:1rpx solid rgba(90,78,62,.16)}
.ck{font-size:22rpx;color:#7A7E84}
.cv{margin-top:8rpx;font-size:30rpx;font-weight:700;color:#25272A;white-space:nowrap}
.cu{text-decoration:none;font-size:20rpx;font-weight:400;color:#7A7E84;margin-left:8rpx}
.cv.am{color:#7A6540}
.stp{display:flex;gap:8rpx;height:12rpx}
.stp .sg{display:block;flex:1;border-radius:6rpx;background:rgba(60,66,72,.13);box-shadow:inset 0 2rpx 0 rgba(255,255,255,.5)}
.stp .sg.dn{background:linear-gradient(180deg,var(--dn),var(--m));box-shadow:inset 0 2rpx 0 rgba(255,255,255,.7)}
.stp .sg.cu{background:linear-gradient(180deg,var(--cu),var(--d));box-shadow:inset 0 2rpx 0 rgba(255,255,255,.5),0 0 16rpx var(--m80)}
.pill{position:relative;display:inline-flex;align-items:center;height:64rpx;padding:0 32rpx;border-radius:32rpx;font-size:26rpx;font-weight:600;color:#FEFEFC;white-space:nowrap;background:linear-gradient(180deg,rgba(98,128,112,.96),rgba(48,74,60,.96));box-shadow:inset 0 3rpx 0 rgba(255,255,255,.55),inset 0 -2rpx 0 rgba(10,26,18,.28),inset 0 0 0 2rpx rgba(255,255,255,.24),0 12rpx 28rpx rgba(30,36,40,.16)}
.pill .ar{position:relative;font-size:32rpx;margin-left:8rpx}
.pill.s{height:56rpx;font-size:25rpx;padding:0 24rpx;border-radius:28rpx}
.l1{display:flex;align-items:center}
.mx{flex:1;min-width:0}
.stl{flex:1;min-width:0;font-size:25rpx;font-weight:600;color:var(--d);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.stl.am{color:#7A6540}
.l3{display:flex;align-items:center;justify-content:space-between}
.ovp{flex:none;display:inline-flex;align-items:center;height:40rpx;padding:0 16rpx;margin-right:16rpx;border-radius:999rpx;font-size:22rpx;font-weight:600;color:#7A6540;background:linear-gradient(180deg,rgba(196,160,96,.30),rgba(196,160,96,.16));box-shadow:inset 0 2rpx 0 rgba(255,255,255,.55)}
.ovp.s{margin:0 0 0 16rpx}
.c1{border-radius:44rpx;padding:32rpx;margin-bottom:24rpx}
.c1 .tp{flex:1;font-size:24rpx;font-weight:600;color:#5F6367}
.c1 .sp{font-size:36rpx;font-weight:700;margin-top:8rpx;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.c1 .pt{font-size:25rpx;color:#5F6367;margin-top:16rpx;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.c1 .ng{margin-top:24rpx;padding:16rpx 0;border-top:1rpx solid rgba(90,78,62,.2);border-bottom:1rpx solid rgba(90,78,62,.2)}
.c1 .stp{margin-top:24rpx}
.c1 .l3{margin-top:24rpx}
.c2{border-radius:36rpx;padding:24rpx 32rpx;margin-bottom:16rpx}
.sp.s{font-size:30rpx;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sp.s .sm{font-size:24rpx;font-weight:600;color:#5F6367;margin-right:16rpx}
.pt.s{font-size:24rpx;color:#5F6367;margin-top:8rpx;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tnr{flex:none;margin-left:16rpx;text-align:right}
.tnr .tb{font-size:30rpx;font-weight:700}
.tnr .tu{font-size:20rpx;font-weight:400;color:#7A7E84;margin-left:4rpx}
.tnr .td{font-size:22rpx;color:#7A7E84;margin-top:4rpx}
.c2 .stp{margin-top:16rpx}
.c2 .l3{margin-top:16rpx}
.c2 .ng.wt{margin-top:16rpx;padding:8rpx 0}
.c2 .ng.wt .gc{align-items:flex-start}
'''

# 改后的处理（只对任务中心首条卡数格：按内容分配列宽、标签不折行）
TC_FIX = '''
.c1 .ng .gc{flex:1 1 auto;padding:0 8rpx}
.ck{white-space:nowrap}
.c2 .sp.s{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
'''

ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="12" height="9"/><path d="M14 10h4l3 3v3h-7z"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/></svg>'


def c1_html(dn):
    return ('<div class="gl c1 t-plan"><div class="l1"><div class="ci"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:16px;height:16px"><rect x="2" y="7" width="12" height="9"/><path d="M14 10h4l3 3v3h-7z"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/></svg></div>'
            '<div class="tp">提货计划</div><div class="ovp">超时</div><div class="own me">你</div></div>'
            '<div class="sp">Φ22×12米 螺纹钢</div><div class="pt">山西翔恒商贸有限公司</div>'
            '<div class="ng"%s><div class="gc"><div class="ck">吨数</div><div class="cv">31.205<span class="cu">吨</span></div></div>'
            '<div class="gc"><div class="ck">车数</div><div class="cv">2</div></div>'
            '<div class="gc"><div class="ck">日期</div><div class="cv">10-27</div></div>'
            '<div class="gc"><div class="ck">已等待（小时）</div><div class="cv am">26</div></div></div>'
            '<div class="stp"><i class="sg dn"></i><i class="sg dn"></i><i class="sg cu"></i><i class="sg"></i></div>'
            '<div class="l3"><div class="stl am">待你审批</div><div class="pill"><span class="pb">审批</span><span class="ar">›</span></div></div></div>') % dn(2)


def c2_html(dn):
    return ('<div class="gl c2 t-set"><div class="l1"><div class="ci s"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:16px;height:16px"><circle cx="12" cy="12" r="8"/><path d="M8 12l3 3 5-6"/></svg></div>'
            '<div class="mx"><div class="sp s"%s><span class="sm">过磅确认</span>Φ16×12米 钢筋</div><div class="pt s">山西翔恒商贸有限公司</div></div>'
            '<div class="ovp s">超时</div><div class="tnr"><div class="tb">7.800<span class="tu">吨</span></div><div class="td">10-26</div></div></div>'
            '<div class="stp"><i class="sg dn"></i><i class="sg cu"></i><i class="sg"></i></div>'
            '<div class="ng wt"><div class="gc"><div class="ck">已等待（小时）</div><div class="cv am">9</div></div></div>'
            '<div class="l3"><div class="stl am">待你确认</div><div class="pill s"><span class="pb">确认</span><span class="ar">›</span></div></div></div>') % dn(3)


def tc_phone(mode, badges=False):
    """mode: B 改前（实机），U 只抬字号未处理，A 抬字号并处理。"""
    dn = (lambda n: ' data-n="%d"' % n) if badges else (lambda n: '')
    h = '<div class="phone P%s"><div class="scr">' % mode + g.sbar() + '<div class="page">'
    tiles = [('该我办', '3', 'on'), ('等别人办', '5', ''), ('已开始', '2', ''), ('有异常', '1', 'er gr'), ('已完成', '12', '')]
    h += '<div class="strip"%s>' % dn(1)
    for nm, n, c in tiles:
        h += '<div class="gl tile %s"><div class="tl">%s</div><div class="tn">%s</div></div>' % (c, nm, n)
    h += '</div>'
    h += '<div class="gh"><div class="gdot"></div><div class="gt">该我办的</div><div class="gn">3</div></div>'
    h += c1_html(dn) + c2_html(dn)
    h += '<div style="height:200px"></div></div></div>'
    h += g.tabbar('x') + '</div>'
    return h


def tc_snip(mode, which):
    card = c1_html(lambda n: '') if which == 'c1' else c2_html(lambda n: '')
    return '<div class="phone P%s snip"><div class="page">%s</div></div>' % (mode, card)


def tc_css():
    real = TC_REAL.replace('.sg', '.sg')
    css = scope(real, '.PB') + scope(floor_css(real), '.PU') + scope(floor_css(real), '.PA') + scope(TC_FIX, '.PA')
    return css


# ---------------- 审批页：直接用 gen113 的实机还原 ----------------
def ap_phone(mode, badges=False):
    h = g.page_before(False)
    h = h.replace('class="phone B"', 'class="phone P%s"' % mode)
    h = h.replace('提交 · 10-25 08:40', '提交于 10-25 08:40').replace('刘建国 提交 · 10-25 09:12 · 业务经理 杨晓锋', '刘建国 提交于 10-25 09:12　业务经理 杨晓锋')
    if badges:
        for old, n in (('<div class="abn-g">', 4), ('<div class="ap-kv">', 5), ('<div class="ap-by">', 6), ('<div class="c1sum">', 7)):
            h = h.replace(old, old[:-1] + ' data-n="%d">' % n)
    return h


AP_FIX = '''
'''


def ap_css():
    base = g.before_css()
    fl = floor_css(base)
    c = base.replace('.B ', '.PB ').replace('.B{', '.PB{')
    u = fl.replace('.B ', '.PU ').replace('.B{', '.PU{')
    a = fl.replace('.B ', '.PA ').replace('.B{', '.PA{') + AP_FIX
    return c + u + a


# ---------------- 渲染 ----------------
MEASURE_JS = '''
<script>
(function(){
 var out=[];
 document.querySelectorAll('.phone').forEach(function(ph,pi){
  ph.querySelectorAll('.scr *').forEach(function(el){
   var tn=[].filter.call(el.childNodes,function(n){return n.nodeType===3&&n.textContent.trim()});
   if(!tn.length) return;
   var rg=document.createRange(), tops={}, w=0, left=1e9, right=-1e9;
   tn.forEach(function(n){rg.selectNodeContents(n);[].forEach.call(rg.getClientRects(),function(r){tops[Math.round(r.top)]=1;left=Math.min(left,r.left);right=Math.max(right,r.right)})});
   var cs=getComputedStyle(el);
   var pr=el.getBoundingClientRect();
   out.push({p:ph.className.split(' ')[1],cls:el.className,t:tn.map(function(n){return n.textContent.trim()}).join('|'),lines:Object.keys(tops).length,
     fs:cs.fontSize,sw:el.scrollWidth,trunc:el.scrollWidth>el.clientWidth+0.5,cw:Math.round(el.clientWidth*10)/10,tw:Math.round((right-left)*10)/10,
     pw:Math.round(el.parentElement.clientWidth*10)/10});
  });
 });
 var pre=document.createElement('pre'); pre.id='meas'; pre.textContent=JSON.stringify(out); document.body.appendChild(pre);
})();
</script>
'''

P4_STYLE = '''
.PB .stp .sg,.PU .stp .sg,.PA .stp .sg{display:block;flex:1;height:100%;border-radius:3px;font-size:inherit;position:static;margin-left:0;align-items:initial}
.PB .stp,.PU .stp,.PA .stp{height:6px;align-items:stretch}
.phone{min-height:812px}
.PB,.PU,.PA{background:#F6F5F2}
.PB .tabw{display:none}
.PB .sbar,.PU .sbar,.PA .sbar{color:#1F1E1D}
.PB .bar,.PU .bar,.PA .bar{position:absolute;left:20px;right:20px;bottom:20px;height:58px;border-radius:29px;display:flex;z-index:20;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.50));backdrop-filter:blur(16px);box-shadow:inset 0 0 0 1px rgba(255,255,255,.55),inset 2px 2.5px 1px -1px #fff,inset -1.5px -2.5px 1px -1px rgba(255,255,255,.85),inset 0 0 16px 2px rgba(255,255,255,.30),0 0 0 0.5px rgba(60,50,40,.12),0 8px 22px -4px rgba(40,30,20,.16)}
.PB .pillw,.PU .pillw,.PA .pillw{position:absolute;left:0;top:0;bottom:0;width:25%;padding:4px}
.PB .pillg,.PU .pillg,.PA .pillg{height:100%;border-radius:25px;background:linear-gradient(180deg,rgba(255,255,255,.9),rgba(255,255,255,.6));box-shadow:inset 0 0 0 1px rgba(255,255,255,.7),0 2px 6px rgba(0,0,0,.08)}
.PB .it,.PU .it,.PA .it{flex:1;position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;justify-content:center}
.PB .it img,.PU .it img,.PA .it img{width:23px;height:23px}
.PB .icwrap,.PU .icwrap,.PA .icwrap{position:relative;width:23px;height:23px}
.PB .dot,.PU .dot,.PA .dot{position:absolute;top:-4px;right:-7px;min-width:8px;height:14px;padding:0 4px;box-sizing:border-box;border-radius:7px;background:linear-gradient(180deg,rgba(204,128,114,.95),rgba(165,88,74,.88));color:#fff;font-size:11px;line-height:14px;text-align:center;font-weight:600;box-shadow:inset 0 1px 0 rgba(255,255,255,.55),inset 0 -1px 0 rgba(90,30,20,.25),0 0 0 1px rgba(255,255,255,.45)}
.PB .tx,.PU .tx,.PA .tx{font-size:11px;line-height:1.15;color:#766F65;margin-top:3px}
.PB .tx.on,.PU .tx.on,.PA .tx.on{color:#1F1E1D;font-weight:600}
'''


def page_html(title, body, css, extra=''):
    return ('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>%s</title><style>%s%s%s%s</style></head><body>%s%s</body></html>'
            % (title, g.TOK_SAND, g.BASE_CSS, g.STAGE_CSS, css, body, extra))


def dump_dom(path):
    r = subprocess.run(['perl', '-e', 'alarm 120; exec @ARGV', CH, '--headless=new', '--disable-gpu', '--hide-scrollbars',
                        '--window-size=1900,1200', '--virtual-time-budget=3000', '--dump-dom', 'file://' + path],
                       stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    return r.stdout.decode('utf-8', 'replace')


def measure():
    css = R(tc_css() + ap_css()) + P4_STYLE
    body = '<div class="stage"><div class="row">'
    for m in 'BUA':
        body += '<div class="col">' + tc_phone(m) + '</div>'
    for m in 'BUA':
        body += '<div class="col">' + ap_phone(m) + '</div>'
    body += '</div></div>'
    html = page_html('measure', body, css, MEASURE_JS)
    p = '/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/m113.html'
    io.open(p, 'w', encoding='utf-8').write(html)
    dom = dump_dom(p)
    m = re.search(r'<pre id="meas">(.*?)</pre>', dom, re.S)
    import html as H
    return json.loads(H.unescape(m.group(1)))



def pick(res, p, cls, text=None, nth=0):
    L = [x for x in res if x['p'] == p and (x['cls'] == cls or cls in x['cls'].split()) and (text is None or x['t'] == text)]
    return L[nth]


P4_STAGE = """
.stage{padding:28px 36px 40px}
.row{margin-top:20px}
.col{padding:0 48px}
.capb{white-space:nowrap}
.snipr{display:flex;gap:36px;margin-top:28px;align-items:flex-start}
.snipc{width:375px}
.snipc .phone{min-height:0;border-radius:24px;padding-bottom:12px;box-shadow:0 0 0 0.5px rgba(0,0,0,.15)}
.snipc .page{padding:0 16px}
.snipc .sbar{display:none}
.lg{margin-top:28px;font-size:13px;color:#21201c;line-height:1.55}
.lg h3{font-size:15px;margin-bottom:8px}
.lg table{border-collapse:collapse;width:100%}
.lg td,.lg th{padding:7px 10px;text-align:left;vertical-align:top;border-bottom:0.5px solid #cfceca}
.lg th{font-size:12px;color:#63635e;font-weight:600}
.lg td.n{width:34px}
.lg td.n b{display:inline-block;width:22px;height:22px;border-radius:50%;background:#1F5A5C;color:#fff;text-align:center;line-height:22px;font-size:12px}
.ok{color:#2f6b4a}.bad{color:#9a3a30}
"""


def build_p4():
    res = measure()
    # ---- 实测取数（单位 px，换 rpx 乘 2）----
    tl_b = pick(res, 'PB', 'tl', '等别人办'); tl_u = pick(res, 'PU', 'tl', '等别人办'); tl_a = pick(res, 'PA', 'tl', '等别人办')
    ck_b = pick(res, 'PB', 'ck', '已等待（小时）', 0); ck_u = pick(res, 'PU', 'ck', '已等待（小时）', 0); ck_a = pick(res, 'PA', 'ck', '已等待（小时）', 0)
    sp_b = pick(res, 'PB', 'sp s'); sp_u = pick(res, 'PU', 'sp s'); sp_a = pick(res, 'PA', 'sp s')
    nm_b = pick(res, 'PB', 'nmk', '待批（张）'); nm_a = pick(res, 'PU', 'nmk', '待批（张）')
    al_b = pick(res, 'PB', 'ap-l', '合计（吨）'); al_u = pick(res, 'PU', 'ap-l', '合计（吨）'); al_a = pick(res, 'PA', 'ap-l', '合计（吨）')
    by_b = pick(res, 'PB', 'ap-by'); by_u = pick(res, 'PU', 'ap-by'); by_a = pick(res, 'PA', 'ap-by')
    g_b = pick(res, 'PB', 'c1g-rate'); g_a = pick(res, 'PA', 'c1g-rate')
    # 断言：图上说的话必须被实测支撑
    assert tl_u['lines'] == 1 and tl_a['lines'] == 1
    assert ck_b['lines'] == 1 and ck_u['lines'] == 2 and ck_a['lines'] == 1, (ck_b['lines'], ck_u['lines'], ck_a['lines'])
    assert not sp_b['trunc'] and sp_u['trunc'] and (not sp_a['trunc']), (sp_b['trunc'], sp_u['trunc'], sp_a['trunc'])
    for r in (al_u, al_a, by_u, by_a):
        assert r['lines'] == 1 and not r['trunc']
    bad = [x for x in res if x['p'] in ('PA',) and x['lines'] > 1 and 'sp' not in x['cls'].split()]
    assert not bad, bad
    rpx = lambda v: '%g' % round(v * 2, 1)
    css = R(tc_css() + ap_css()) + P4_STYLE + R(P4_STAGE)
    cols = ''
    cols += '<div class="col" data-side="left">%s<div class="capb">任务中心　改前（实机）</div></div>' % tc_phone('B')
    cols += '<div class="col" data-side="right">%s<div class="capb">任务中心　改后（24rpx 地板＋处理）</div></div>' % tc_phone('A', True)
    cols += '<div class="col" data-side="left">%s<div class="capb">审批页　改前（实机）</div></div>' % ap_phone('B')
    cols += '<div class="col" data-side="right">%s<div class="capb">审批页　改后（24rpx 地板）</div></div>' % ap_phone('A', True)
    snips = ('<div class="snipr">'
             '<div class="snipc">%s<div class="capb">② 仅抬字号，未处理（首条卡数格）：折行</div></div>'
             '<div class="snipc">%s<div class="capb">② 处理后：列宽按内容分配，标签不折行</div></div>'
             '<div class="snipc">%s<div class="capb">③ 仅抬字号，未处理（紧凑卡）：标题截断</div></div>'
             '<div class="snipc">%s<div class="capb">③ 处理后：标题允许两行</div></div></div>') % (
        tc_snip('U', 'c1'), tc_snip('A', 'c1'), tc_snip('U', 'c2'), tc_snip('A', 'c2'))
    rows = [
        (1, '任务中心　五格 tile', '标签 22rpx、数字 42rpx；最长标签「等别人办」%s 余 %srpx' % (rpx(tl_b['tw']) + 'rpx', rpx(tl_b['pw'] - tl_b['tw'])),
         '标签 24rpx、数字 40rpx；「等别人办」%srpx，余 %srpx，不折行' % (rpx(tl_u['tw']), rpx(tl_u['pw'] - tl_u['tw'])), '<span class="ok">不动</span>。余量变小但不折行；三位数计数（如 128）实测仍在格内'),
        (2, '任务中心　首条卡四格数格', '标签 22rpx；「已等待（小时）」%srpx 贴着列宽 %srpx，余 %srpx' % (rpx(ck_b['tw']), rpx(ck_b['pw']), rpx(ck_b['pw'] - ck_b['tw'])),
         '<span class="bad">折行</span>：标签 24rpx 需 %srpx，等分列宽 %srpx，「（小时）」掉到第二行，数字被顶下去，四格不再对齐' % (rpx(168 / 2), rpx(ck_u['pw'])),
         '列宽按内容分配（flex:1 1 auto、列内边距 8rpx）并标签不折行；该列 %srpx，余 %srpx。用词不改' % (rpx(ck_a['pw']), rpx(ck_a['pw'] - ck_a['tw']))),
        (3, '任务中心　紧凑卡标题行', '标题行 30rpx；本例标题取临界长度，刚好放下，没有省略号',
         '<span class="bad">截断</span>：标题 32rpx，内容 %srpx 超出可用 %srpx，末字「筋」被省略号吃掉' % (rpx(sp_u['sw']), rpx(sp_u['cw'])),
         '标题允许两行（line-clamp 2）；卡高多一行，「超时」胶囊、吨数日期列都不动。用词不改'),
        (4, '审批页　三格数格（待批、异常、正常）', '标签 22rpx；「待批（张）」%srpx，格宽 %srpx' % (rpx(nm_b['tw']), rpx(nm_b['pw'])),
         '标签 24rpx；「待批（张）」%srpx，不折行，余量 %srpx 以上' % (rpx(nm_a['tw']), rpx(nm_a['pw'] - nm_a['tw'] - 12)), '<span class="ok">不动</span>'),
        (5, '审批页　封面带三列', '标签 20rpx；「合计（吨）」%srpx，列宽 %srpx' % (rpx(al_b['tw']), rpx(al_b['cw'])),
         '标签 24rpx；「合计（吨）」%srpx，余 %srpx，不折行；数字 40rpx 本来就不变' % (rpx(al_u['tw']), rpx(al_u['cw'] - al_u['tw'])),
         '<span class="ok">不动</span>。金额数字 40rpx 不受地板影响：千万元级（13 字符）实测余 6px，亿元级会溢出，属改前就有的边界，非本批引入'),
        (6, '审批页　封面带提交行', '22rpx；内容 %srpx，可用 %srpx' % (rpx(by_b['tw']), rpx(by_b['cw'])),
         '24rpx；内容 %srpx，余 %srpx，不折行' % (rpx(by_u['tw']), rpx(by_u['cw'] - by_u['tw'])), '<span class="ok">不动</span>'),
        (7, '审批页　毛利行', '标签 24rpx 已达地板；「暂估」芯片 22rpx', '芯片 24rpx；整行 %srpx 宽放下，不折行' % rpx(g_a['cw']), '<span class="ok">不动</span>'),
    ]
    leg = '<div class="lg"><h3>实测结果（圆标编号对应屏上标注；数值为 headless Chrome 实测，px 已换算 rpx）</h3><table><tr><th></th><th>位置</th><th>改前（实机）</th><th>仅抬字号到 24rpx 后</th><th>处理</th></tr>'
    for n, w, b, u, t in rows:
        leg += '<tr><td class="n"><b>%d</b></td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>' % (n, w, b, u, t)
    leg += '</table></div>'
    leg += ('<div class="lg"><h3>映射与例外</h3>字号并到 24/28/32/40 四档：20、21、22、23、25 并 24；26、27 并 28；29、30 并 28 或 32（30 并 32）；34 并 32；36、38、42、44 并 40。'
            '底栏（22rpx 字、徽标、药丸）完全照实机原样，不在地板内。两栏文案统一去「·」，以便只比字号这一个变量；示例数为编的示意。</div>')
    html = ('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>问113-P4 字号地板24rpx拥挤度</title><style>%s%s%s%s</style></head><body><div class="stage">'
            '<div class="h1">问113-P4（批 C）　最小字号抬到 24rpx　改前｜改后（任务中心五格、审批页三列数格）</div>'
            '<div class="sub">改前照实机当前样式；改后只动字号（并到 24/28/32/40），页面、卡片、底栏底色与材质都是实机原样。圆标编号只在屏外，对应下表。</div>'
            '<div class="row">%s</div>%s%s</div>%s</body></html>') % (g.TOK_SAND, g.BASE_CSS, g.STAGE_CSS, css, cols, snips, leg, g.BADGE_JS)
    return html


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'measure':
        res = measure()
        json.dump(res, io.open(os.path.join(SRC, 'm113.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
        for r in res:
            if r['lines'] > 1 or r['trunc']:
                print(r['p'], r['cls'], r['t'], 'lines', r['lines'], 'trunc', r['trunc'], 'fs', r['fs'], 'cw', r['cw'], 'tw', r['tw'])
        print(len(res), 'elements measured')
    else:
        out = {}
        p = g.shot(build_p4(), '问113-P4-字号地板拥挤度', 2000, 2700); g.autocrop(p); out['P4'] = p
        for k, v in out.items():
            print(k, v, hashlib.md5(open(v, 'rb').read()).hexdigest())
