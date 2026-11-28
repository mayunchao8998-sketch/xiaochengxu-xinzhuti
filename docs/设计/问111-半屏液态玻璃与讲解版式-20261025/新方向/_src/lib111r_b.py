# -*- coding: utf-8 -*-
"""问111-R 共用重皮库（A 套）：把旧生成器的 CSS 机械改成「问113 十条规矩」口径，再叠加新方向覆盖层。
只出图，不碰小程序代码。字号只用 12/14/16/20px（＝24/28/32/40rpx），底栏 11px（22rpx）为实机例外；
圆角只用 22/16/12/8/4/999px（＝44/32/24/16/8/999rpx 六档，glass_sheet.css 的 40/24 在预览里覆盖成 22/16）。"""
import io, os, re, sys, json, subprocess, tempfile, hashlib
from PIL import Image, ImageChops

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..', '..'))
OUTDIR = os.path.abspath(os.path.join(HERE, '..'))
SHARED_CSS = os.path.abspath(os.path.join(HERE, '..', '..', '_共用', 'glass_sheet.css'))
D113 = os.path.join(ROOT, 'docs', '设计', '问113-十条设计规矩-20261025', '预览', '_src')
sys.path.insert(0, D113)
import gen113 as R113          # 只读取 tokens()、b64()，不执行其渲染
CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
BG = (0xD6, 0xD3, 0xCD)

FS = [12, 14, 16, 20]
RD = [4, 8, 12, 16, 22]


def _fs(m):
    v = float(m.group(1))
    if v <= 12: n = 12
    elif v <= 14.5: n = 14
    elif v <= 15: n = 14
    elif v <= 18: n = 16
    else: n = 20
    return 'font-size:%dpx' % n


def _mr1(v):
    v = float(v)
    if v <= 0: return '0'
    if v >= 100: return '999px'
    if v <= 5: return '4px'
    if v <= 9: return '8px'
    if v <= 13: return '12px'
    if v <= 19: return '16px'
    return '22px'


def _rad(m):
    toks = m.group(1).split()
    out = []
    for t in toks:
        mm = re.fullmatch(r'(-?[\d.]+)px', t)
        out.append(_mr1(mm.group(1)) if mm else t)
    return 'border-radius:' + ' '.join(out)


def rcss(css):
    css = re.sub(r'font-size:\s*([\d.]+)px', _fs, css)
    css = re.sub(r'border-radius:\s*([^;}]+)', _rad, css)
    return css


def R(css):
    return re.sub(r'(-?\d*\.?\d+)rpx', lambda m: ('%g' % (float(m.group(1)) / 2.0)) + 'px', css)


TOK = R113.tokens('sand')
ICON = {k: R113.b64(k) for k in ('approve-m', 'board-m', 'list-d', 'mine-m')}

# ---------------- 底栏：完全照实机 custom-tab-bar（22rpx 字、实心红角标、胶囊） ----------------
BAR_CSS = R('''
.rbar{position:absolute;left:40rpx;right:40rpx;bottom:108rpx;height:116rpx;border-radius:58rpx;display:flex;z-index:30;
  background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.50));backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);
  box-shadow:inset 0 0 0 2rpx rgba(255,255,255,.55),inset 4rpx 5rpx 2rpx -2rpx #fff,inset -3rpx -5rpx 2rpx -2rpx rgba(255,255,255,.85),inset 0 0 32rpx 4rpx rgba(255,255,255,.30),0 0 0 1rpx rgba(60,50,40,.12),0 16rpx 44rpx -8rpx rgba(40,30,20,.16)}
.rbar .pw{position:absolute;top:0;left:0;height:116rpx;width:25%;z-index:0}
.rbar .pw i{position:absolute;left:8rpx;right:8rpx;top:8rpx;height:100rpx;border-radius:50rpx;background:rgba(222,217,209,.72)}
.rbar .it{flex:1;position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;justify-content:center}
.rbar .icw{position:relative;width:46rpx;height:46rpx}
.rbar .icw img{width:46rpx;height:46rpx;display:block}
.rbar .dt{position:absolute;top:-8rpx;right:-14rpx;min-width:16rpx;height:28rpx;padding:0 8rpx;box-sizing:border-box;border-radius:14rpx;background:#D9534F;color:#FDFBF7;font-size:22rpx;line-height:24rpx;text-align:center;border:2rpx solid rgba(255,253,250,.9)}
.rbar .tx{font-size:22rpx;line-height:1.15;color:#766F65;margin-top:6rpx}
.rbar .tx.on{color:#1F1E1D;font-weight:600}
''')


def rtabbar(active=2, badge=3):
    names = [('审批', 'approve-m'), ('看板', 'board-m'), ('流水', 'list-d'), ('我的', 'mine-m')]
    h = '<div class=rbar><div class=pw style="left:%d%%"><i></i></div>' % (active * 25)
    for i, (t, ic) in enumerate(names):
        d = '<div class=dt>%d</div>' % badge if (i == 0 and badge) else ''
        h += '<div class=it><div class=icw><img src="%s">%s</div><span class="tx%s">%s</span></div>' % (ICON[ic], d, ' on' if i == active else '', t)
    return h + '</div>'


def rsbar(title='流水'):
    return ('<div class=sb><span>9:41</span><span class=si><svg width="18" height="12" viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5" width="3" height="7" rx="1"/><rect x="10" y="2" width="3" height="10" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>'
            '<svg width="26" height="12" viewBox="0 0 26 12"><rect x="0.5" y="0.5" width="22" height="11" rx="3.5" fill="none" stroke="currentColor" stroke-opacity=".5"/><rect x="2" y="2" width="16" height="8" rx="2"/></svg></span></div>'
            '<div class=nav>%s</div><div class=cap2></div>' % title)


# ---------------- 新方向覆盖层 ----------------
EXTRA = '''
.ph{border-radius:22px;
 background:radial-gradient(70% 36% at 12% 14%,rgba(214,200,170,.38),transparent 68%),radial-gradient(70% 36% at 96% 46%,rgba(190,200,205,.40),transparent 68%),radial-gradient(70% 30% at 20% 90%,rgba(214,200,170,.30),transparent 68%),#F6F5F2;
 --numink:var(--n12);--gray:var(--n11);--gray2:var(--n10);--line:var(--na6);--red:var(--r11);--warnfg:var(--y11);--grn:var(--c10);--kink:var(--c11);
 --kgp:linear-gradient(158deg,var(--ca5),var(--ca3) 55%,rgba(255,255,255,.5));
 --kgs:linear-gradient(158deg,var(--ca4),var(--ca2) 55%,rgba(255,255,255,.55));
 --kgf:linear-gradient(158deg,var(--ca3),var(--ca1) 55%,rgba(255,255,255,.55));
 --krh:none;
 --kshp:inset 0 1px 0 rgba(255,255,255,.9),0 0 0 .5px var(--ca8);
 --ksht:inset 0 1px 0 rgba(255,255,255,.9),0 0 0 .5px var(--ca7)}
.ph.lite{--kgp:var(--c3);--kgs:var(--c2);--kgf:var(--c2);--kshp:inset 0 0 0 .5px var(--c8);--ksht:inset 0 0 0 .5px var(--c7)}
.sb{font-size:14px}.sb .si svg{fill:currentColor;vertical-align:middle;margin-left:6px}
.nav{font-size:16px}
.cap2{border-radius:999px;height:32px;box-shadow:inset 0 0 0 .5px var(--na6)}
.srch,.mp,.chip{border-radius:999px;background:var(--na3)}
.seg{border-radius:999px}.seg div{border-radius:999px}
.seg div.on{box-shadow:inset 0 1px 0 #fff,0 0 0 .5px var(--na6)}
.chip.on{color:var(--c11)}
.glass{border-radius:22px;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.40));box-shadow:inset 0 1px 0 rgba(255,255,255,.9),0 0 0 .5px var(--na5),0 8px 24px -8px var(--na4)}
.sum.glass{border-radius:16px}
.grp{border-radius:22px}
.row{border-top:.5px solid var(--na6)}
.rin,.pill,.tag,.badge,.chipd,.kbtn,.bt .bd,.chip{border-radius:999px}
.pill.done{background:var(--na4);color:var(--n11);box-shadow:0 0 0 .5px var(--na5)}
.pill.warn,.badge,.bt .bd{color:var(--y11);background:linear-gradient(180deg,var(--ya4),rgba(255,255,255,.5));box-shadow:inset 0 1px 0 rgba(255,255,255,.9),0 0 0 .5px var(--ya6)}
.lite .pill.warn,.lite .badge,.lite .bt .bd{background:var(--y3)}
.lite .pill.done{background:var(--n3)}
.bd2{border-radius:999px}
.bd2.g{color:var(--c11);background:var(--ca4);box-shadow:inset 0 0 0 .5px var(--ca8)}
.bd2.a{color:var(--y11);background:var(--ya4);box-shadow:inset 0 0 0 .5px var(--ya6)}
.plate{border-radius:4px}
.st.g{color:var(--c11)}.st.g i{background:var(--c9);box-shadow:0 0 0 3px var(--ca4)}
.st.a{color:var(--y11)}.st.a i{background:var(--y9);box-shadow:0 0 0 3px var(--ya4)}
.bead.g{background:var(--c9);box-shadow:0 0 0 3px var(--ca4)}
.bead.c{background:var(--c8);box-shadow:0 0 0 4px var(--ca5),0 0 10px var(--ca8)}
.bead.t{background:var(--n8);box-shadow:none}
.bead.a{background:var(--y9);box-shadow:0 0 0 3px var(--ya4)}
.ti::before{width:.5px;background:var(--na7)}
.ti{border-top:.5px solid var(--na5)}
.sp.r{border-top:.5px solid var(--na5)}
.sp .ch,.ti .cv{color:var(--c11)}
.six{border-top:.5px solid var(--na6);border-bottom:.5px solid var(--na6)}
.six>div:nth-child(even)::before,.six>div:nth-child(n+3)::after{background:var(--na6)}
.sum>div+div{border-left:.5px solid var(--na6)}
.ft{border-top:.5px solid var(--na6)}
.handle{background:var(--na6);border-radius:999px}
.mask,.mask2{background:rgba(33,32,28,.12)}
/* 讲解层图形：青瓷只用玻璃染色 Alpha 与 0.5px 细线 */
.eq,.dl,.bt.r,.bt.t,.mini{border-color:var(--na6)}
.bt.r{border-top:.5px solid var(--na5)}.bt.t{border-top:.5px solid var(--na7)}
.stk div{border-radius:8px}
.stk div:nth-child(odd){background:var(--na5)}.stk div:nth-child(even){background:var(--na3)}
.stk div.first{box-shadow:0 0 0 .5px var(--c9),inset 0 0 0 1px var(--ca6)}
.stk div.est{background:repeating-linear-gradient(135deg,var(--na5) 0 4px,var(--na2) 4px 8px);box-shadow:0 0 0 .5px var(--y9)}
.ax .nd i{border-radius:999px}
.ax .nd.done i{background:var(--ca7);box-shadow:0 0 0 .5px var(--c9)}
.ax .nd.cur i{background:var(--ca8);box-shadow:0 0 0 .5px var(--c9),0 0 0 5px var(--ca4),0 0 12px var(--ca7)}
.ax .nd.todo i{background:transparent;box-shadow:inset 0 0 0 .5px var(--n9)}
.ax .nd::before,.ax .nd::after{height:.5px;background:var(--na7)}
.ax .nd.done::before,.ax .nd.cur::before,.ax .nd.done::after{background:var(--c9)}
.dvz .ax0{width:.5px;background:var(--n9)}
.dvz .bar{border-radius:8px;background:linear-gradient(180deg,var(--ca7),var(--ca5));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),0 0 0 .5px var(--c8)}
.dvz .bar.neg{background:linear-gradient(180deg,var(--ra6),var(--ra4));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),0 0 0 .5px var(--r9)}
.dvz .bar.est{background:repeating-linear-gradient(135deg,var(--ca7) 0 4px,var(--ca3) 4px 8px)}
.chipd{color:var(--c11);background:rgba(255,255,255,.55);box-shadow:inset 0 1px 0 rgba(255,255,255,.9),0 0 0 .5px var(--ca8)}
.chipd u{color:var(--c11)}
.kbtn{border-radius:999px}
/* 真液态玻璃：glass_sheet.css 的 40/24 圆角在预览里覆盖成六档的 22/16 */
.gs{border-radius:22px 22px 0 0}
.gs-pane{border-radius:16px;box-shadow:0 1px 0 rgba(255,255,255,.9) inset,0 0 0 .5px var(--na6),0 6px 18px rgba(40,44,52,.06)}
.gs::before{padding:1px}
.gs.lite{box-shadow:0 0 0 .5px var(--na6),0 -12px 32px rgba(40,44,52,.10)}
.six.gs-pane{border:0}
.sec.gs-pane{border-radius:16px}
.hdr,.sub,.cap{font-family:-apple-system,"PingFang SC",sans-serif}
.hdr{font-size:20px;font-weight:700;color:var(--n12)}
.sub{font-size:14px;color:var(--n11)}
.cap{font-size:14px;font-weight:600;color:var(--n11);margin-bottom:8px}
.colp{display:flex;gap:28px;align-items:flex-start}
.colp img{display:block;border-radius:22px;box-shadow:0 0 0 .5px rgba(0,0,0,.12)}
body{background:#D6D3CD}
.side{font-size:14px;line-height:22px;color:var(--n11)}
.side b{font-size:14px;color:var(--n12)}
''' + BAR_CSS


EXTRA_B = ''


def build_css(base_css):
    return TOK + rcss(base_css) + EXTRA + '.rbar{z-index:2}.mask,.mask2{z-index:35}.gs,.sheet,.gsheet{z-index:40}'


# ---------------- 渲染 ----------------
def run_chrome(args, timeout=120):
    for k in range(4):
        ud = tempfile.mkdtemp(prefix='w111r_')
        try:
            r = subprocess.run([CH, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--user-data-dir=' + ud] + args,
                               capture_output=True, timeout=timeout)
            if r.returncode == 0:
                return r
        except subprocess.TimeoutExpired:
            pass
    raise RuntimeError('chrome failed')


def shot(html_path, png_path, w, bg=BG, h=3600):
    run_chrome(['--force-device-scale-factor=2', '--window-size=%d,%d' % (w, h), '--screenshot=' + png_path, 'file://' + html_path])
    im = Image.open(png_path).convert('RGB')
    box = ImageChops.difference(im, Image.new('RGB', im.size, bg)).getbbox()
    if box:
        im.crop((0, 0, im.size[0], min(im.size[1], box[3] + 48))).save(png_path)


MEASURE_JS = r'''<script>
window.addEventListener('load',function(){
 document.querySelectorAll('.area').forEach(function(a){var s=a.getAttribute('data-scroll');if(s==='end')a.scrollTop=1e5;else a.scrollTop=+s||0;});
 var out=[];
 document.querySelectorAll('.phone').forEach(function(p,idx){
  var fs={},rd={},bad={dot:0,leftbar:0,avatar:0,tint:0,fs:0,rd:0,ovf:0,hot:0};
  var okR={'0px':1,'4px':1,'8px':1,'12px':1,'16px':1,'22px':1,'999px':1,'50%':1};
  var barfs={},barrd={};
  var els=p.querySelectorAll('*');
  var neu=function(c){var m=c.match(/rgba?\(([^)]+)\)/g)||[];return m.every(function(x){var n=x.replace(/rgba?\(|\)/g,'').split(/[ ,\/]+/).map(Number);if(n.length>3&&n[3]===0)return true;return Math.max(n[0],n[1],n[2])-Math.min(n[0],n[1],n[2])<=10;});};
  els.forEach(function(e){
   var inbar=!!e.closest('.rbar');
   var cs=getComputedStyle(e);
   var hasText=false;e.childNodes.forEach(function(n){if(n.nodeType===3&&n.nodeValue.trim())hasText=true;});
   if(hasText&&cs.display!=='none'){var f=cs.fontSize;if(inbar)barfs[f]=1;else{fs[f]=(fs[f]||0)+1;}}
   ['borderTopLeftRadius','borderTopRightRadius','borderBottomLeftRadius','borderBottomRightRadius'].forEach(function(k){
     var v=cs[k];if(v==='0px')return;var px=parseFloat(v);var key=(px>=900?'999px':v);
     if(v.indexOf('%')>=0)key=v;
     if(inbar){barrd[key]=1;return;}
     rd[key]=(rd[key]||0)+1;if(!okR[key])bad.rd++;});
   if(!inbar){
    var bl=parseFloat(cs.borderLeftWidth)||0;if(bl>0.51&&cs.borderLeftStyle!=='none')bad.leftbar++;
    var br=parseFloat(cs.borderRightWidth)||0;
    var t=(e.textContent||'').trim();var r=e.getBoundingClientRect();
    if(e.children.length===0&&t.length===1&&/[一-龥]/.test(t)&&Math.abs(r.width-r.height)<1&&r.width>=24&&parseFloat(cs.borderTopLeftRadius)>=r.width/2-1)bad.avatar++;
    if(/avatar|face|head-?img/i.test(e.className||''))bad.avatar++;
    if(e.scrollWidth>e.clientWidth+1&&cs.textOverflow!=='ellipsis'&&cs.overflowX!=='auto'&&e.children.length===0){bad.ovf++;(window.__o=window.__o||[]).push((e.className||e.tagName)+':'+(e.textContent||'').slice(0,14));}
   }
  });
  // 字号：集合必须 ⊆ {12,14,16,20}
  Object.keys(fs).forEach(function(k){if(['12px','14px','16px','20px'].indexOf(k)<0)bad.fs++;});
  // 半屏／讲解层／分段：背景无品牌色（排除按钮、胶囊、芯片、徽标、图形条）
  var ex='.bars,.grab,.btn3,.chip3,.dr,.pg,.stk,.lg,.mc,.spark,.act,.opt,.chip,.seg,.kbtn,.pill,.tag,.badge,.rin,.bead,.st,.plate,.handle,.chipd,.gfx,.gchip,.gbtn,.more,.bd,.bd2,.stk,.ax,.dv,.rbar,.mask,.mask2,.nbg';
  p.querySelectorAll('.gs,.gs *,.gs-pane,.gs-pane *').forEach(function(e){if(e.closest(ex))return;var cs=getComputedStyle(e);if(!neu(cs.backgroundColor)||!neu(cs.backgroundImage)){bad.tint++;(window.__o=window.__o||[]).push('T:'+(e.className||e.tagName)+':'+cs.backgroundColor+cs.backgroundImage.slice(0,60));}});
  p.querySelectorAll('.gs').forEach(function(e){var bf=getComputedStyle(e).backdropFilter||'';if(!e.classList.contains('lite')&&bf==='none')bad.tint++;});
  // 热区
  p.querySelectorAll('.ti,.sp.r,.kbtn,.chip,.chipd,.ft .go,.six>div[data-t]').forEach(function(e){if(e.closest('.thumb'))return;if(e.getBoundingClientRect().height<43.5)bad.hot++;});
  var txt=p.innerText||'';
  if(txt.indexOf('·')>=0)bad.dot++;
  var d={ovl:(window.__o||[]).splice(0),idx:idx,cap:(p.getAttribute('data-id')||''),fontsPx:Object.keys(fs).sort(),minFont:Math.min.apply(null,Object.keys(fs).map(parseFloat)),radii:Object.keys(rd).sort(),barFonts:Object.keys(barfs),barRadii:Object.keys(barrd),bad:bad,lite:p.classList.contains('lite')};
  out.push(d);
 });
 var alltxt=document.body.innerText;
 document.body.setAttribute('data-chk',JSON.stringify({frames:out,dotAll:alltxt.indexOf('·')>=0}));
});</script>'''


def measure(html_path, w):
    r = run_chrome(['--force-device-scale-factor=2', '--dump-dom', '--window-size=%d,3600' % w, 'file://' + html_path], timeout=150)
    m = re.search(rb'data-chk="([^"]*)"', r.stdout)
    if not m:
        return None
    return json.loads(m.group(1).decode('utf-8').replace('&quot;', '"'))


def crop_old_phone(png_in, png_out, x0=48, x1=798, y0=150):
    """从旧版 PNG（2x）里把手机那一块裁出来，作左栏「改前」。"""
    im = Image.open(png_in).convert('RGB')
    reg = im.crop((x0, y0, x1, im.size[1]))
    box = ImageChops.difference(reg, Image.new('RGB', reg.size, BG)).getbbox()
    reg = reg.crop((0, 0, reg.size[0], min(reg.size[1], box[3] + 2)))
    reg.save(png_out)
    return reg.size
