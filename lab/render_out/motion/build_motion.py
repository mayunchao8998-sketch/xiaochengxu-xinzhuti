# -*- coding: utf-8 -*-
# E11 动效比对：定稿（docs/设计/动效光效-20261004/_src 的 CSS 与 effects.py）对 代码（miniprogram wxss）。
# 只读；Chrome 用自己起的 headless（--user-data-dir 自建，进程自行退出）。不改小程序代码。
import os, re, sys, json, subprocess, shutil, tempfile
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
MP = os.path.join(ROOT, 'miniprogram')
DES = os.path.join(ROOT, 'docs', '设计', '动效光效-20261004')
OUT = os.path.dirname(os.path.abspath(__file__))
TMP = os.path.join(OUT, '_tmp'); os.makedirs(TMP, exist_ok=True)
CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
UD = tempfile.mkdtemp(prefix='e11chrome')

def rd(p): return open(p, encoding='utf-8').read()
def px(css):
    css = re.sub(r'(-?\d*\.?\d+)rpx', lambda m: ('%g' % (float(m.group(1)) / 2)) + 'px', css)
    return css.replace(':active', '.is-active')

app = rd(os.path.join(MP, 'app.wxss')).split('\n')
s = [i for i, l in enumerate(app) if '==V2 全局 begin' in l][0]
e = [i for i, l in enumerate(app) if '==V2 动效 end' in l][0]
CODE_CSS = px('\n'.join(app[s:e + 1]))
for f in ['components/roll-num/index.wxss', 'components/sheet/index.wxss', 'components/usercard/index.wxss', 'custom-tab-bar/index.wxss']:
    CODE_CSS += '\n' + px(rd(os.path.join(MP, f)))
det = rd(os.path.join(MP, 'pages/detail/index.wxss'))
m = re.search(r'/\* ==== V2 丙 06.*?@keyframes fxpop[^\n]*\n', det, re.S)
CODE_CSS += '\n' + px(m.group(0))
CODE_CSS += '\nview,text{display:block}.dg{display:inline-block}.rn{display:inline-flex}text{display:inline}\n'
CODE_CSS += '.dot{position:relative;display:inline-block;width:6px;height:6px;border-radius:50%}\n'
CODE_CSS += '.cell{position:relative;width:272px;overflow:hidden;border-radius:24px;box-shadow:0 0 0 1px rgba(255,255,255,.55),0 8px 22px rgba(30,36,40,.12);background:linear-gradient(165deg,#F2F0EC,#EAE7E2 58%,#E3DFD8)}.cell .pad{position:absolute;inset:0;padding:16px}.cw{display:flex;flex-direction:column;gap:9px;align-items:center}.cp{font:700 13px sans-serif;color:#3A3D41}.rowc{display:flex;gap:22px;align-items:flex-start;padding:0 40px}body{margin:0;background:#CFCFCC;font-family:-apple-system,"PingFang SC",sans-serif}\n'

HARNESS = r'''
function fl(){document.body.offsetWidth}
function M(el,pe){var t=getComputedStyle(el,pe||null).transform;return t==='none'?new DOMMatrix():new DOMMatrix(t)}
function W(el,pe){return parseFloat(getComputedStyle(el,pe||null).width)||1}
function seekAll(root,t){root.getAnimations({subtree:true}).forEach(function(a){a.pause();a.currentTime=t})}
function fin(root){root.getAnimations({subtree:true}).forEach(function(a){a.finish()})}
function cnt(root){return root.getAnimations({subtree:true}).filter(function(a){var d=a.effect.getComputedTiming().duration;return d>50}).length}
function r3(x){return Math.round(x*1000)/1000}
'''

def page(items_js, css_extra='', body='', flag=''):
    return ('<!doctype html><html><head><meta charset="utf-8"><style>' + CODE_CSS + css_extra + '</style></head><body>' + body +
            '<pre id="out"></pre><script>' + HARNESS + items_js + '</script></body></html>')

def chrome(args, html_path, shot=None, w=1900, h=400, reduce=False):
    cmd = [CH, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
           '--user-data-dir=' + UD, '--no-first-run', '--disable-background-networking', '--disable-component-update', '--virtual-time-budget=4000']
    if reduce: cmd.append('--force-prefers-reduced-motion')
    if shot:
        if os.path.exists(shot): os.remove(shot)
        cmd += ['--window-size=%d,%d' % (w, h), '--screenshot=' + shot]
    else: cmd.append('--dump-dom')
    cmd.append('file://' + html_path)
    of = os.path.join(TMP, '_stdout.txt')
    ud = tempfile.mkdtemp(prefix='e11chrome')
    cmd = [c if not c.startswith('--user-data-dir=') else '--user-data-dir=' + ud for c in cmd]
    import signal
    with open(of, 'w') as fo:
        pr = subprocess.Popen(cmd, stdout=fo, stderr=subprocess.DEVNULL, stdin=subprocess.DEVNULL, start_new_session=True)
        try:
            for _ in range(240):  # 最多 24 秒；截图类拿到文件即收
                try: pr.wait(timeout=0.1); break
                except subprocess.TimeoutExpired:
                    if shot and os.path.exists(shot) and os.path.getsize(shot) > 1000: import time; time.sleep(0.4); break
                    if not shot and os.path.exists(of) and '</html>' in open(of, encoding='utf-8', errors='replace').read(): break
        finally:
            try: os.killpg(pr.pid, signal.SIGTERM)  # 只杀自己起的进程组
            except Exception: pass
    shutil.rmtree(ud, ignore_errors=True)
    return open(of, encoding='utf-8', errors='replace').read()

# ------------------------------------------------------------------ 每件的代码侧（markup + 触发 + 探针）
# 触发函数 trig(cell, t)：把 cell 带到 t ms 的状态；probe(cell)：返回数值
ITEMS = {}
def item(k, **kw): ITEMS[k] = kw

item('P090', title='01 主按钮按下扫光', times=[0.06, 0.2, 0.45, 0.8], dur=900, h=150,
 mk=lambda cls: '<div class="page v1 %s"><view class="dbtn in" style="width:240px;height:48px;line-height:48px;text-align:center;margin-top:30px;color:#fff;border-radius:24px">提交</view></div>' % cls,
 js=r'''
function trig(c,t){var b=c.querySelector('.dbtn');b.classList.remove('is-active');fl();
 b.classList.add('is-active');fl(); // 按下：:active
 if(t<=108){seekAll(c,t);return}
 fin(c);fl();b.classList.remove('is-active');fl();seekAll(c,t-108)}
function probe(c){var b=c.querySelector('.dbtn');return {scale:r3(M(b).a),sweep:r3(M(b,'::before').m41/W(b,'::before')*100)}}
''')
item('P091', title='02 按下回弹与高光', times=[0.0, 0.095, 0.31, 0.52], dur=520, h=150,
 mk=lambda cls: '<div class="page v2 %s"><view class="ihno" style="width:240px;height:48px;line-height:48px;text-align:center;margin-top:30px;border-radius:24px;color:#3E5A4A">不入</view></div>' % cls,
 js=r'''
function trig(c,t){var b=c.querySelector('.ihno');b.classList.remove('is-active');fl();b.classList.add('is-active');fl();
 if(t<=94){seekAll(c,t);return}
 fin(c);fl();b.classList.remove('is-active');fl();seekAll(c,t-94)}
function probe(c){var b=c.querySelector('.ihno');return {scale:r3(M(b).a),hl:r3(parseFloat(getComputedStyle(b,'::before').opacity))}}
''')
item('P092', title='03 提示点与红点呼吸光', times=[0.0, 0.6, 1.2, 1.8], dur=2400, h=150,
 mk=lambda cls: ('<div class="page v21 %s" style="padding:40px 0 0 40px"><view class="dot dr"></view><view class="dot da" style="margin-left:30px"></view>'
   '<view class="dot dg" style="margin-left:30px"></view><view class="vt" style="display:inline-block;margin-left:30px;position:relative;width:24px;height:16px"><view class="dot" style="position:absolute;left:0;top:0;min-width:20px;height:14px;border-radius:7px;text-align:center;font-size:10px;line-height:14px;color:#fff">3</view></view></div>') % cls,
 js=r'''
function trig(c,t){seekAll(c,t)}
function probe(c){var o=c.querySelector('.dot.dr'),w=c.querySelector('.dot.da'),g=c.querySelector('.dot.dg'),b=c.querySelector('.vt .dot');
 function pe(el,p){var s=getComputedStyle(el,p);return {op:r3(parseFloat(s.opacity)),sc:r3(M(el,p).a)}}
 function rg(el,n){var s=getComputedStyle(el,'::after'),v=s.getPropertyValue('--s'+n).trim();
  if(v!=='')return {op:r3(parseFloat(s.getPropertyValue('--a'+n))),sc:r3(parseFloat(v))};  /* E11c：两圈画在 ::after 的两层渐变，--s/--a 是圈的缩放与透明度 */
  return n===1?pe(el,'::after'):null}
 return {out_halo:pe(o,'::before'),out_ring:rg(o,1),out_ring2:rg(o,2),warn_halo:pe(w,'::before'),warn_ring:rg(w,1),warn_ring2:rg(w,2),in_n:cnt(g.parentNode)?1:0,cap_sc:r3(M(b).a),cap_halo:pe(b,'::before')}}
''')
item('P093', title='04 卡片列表入场错时', times=[0.0, 0.12, 0.24, 0.5], dur=700, h=215,
 mk=lambda cls: '<div class="page v3 %s"><div style="padding:16px">%s</div></div>' % (cls, ''.join('<view class="card" style="height:40px;margin-bottom:9px;background:#fff;border-radius:12px">%d</view>' % i for i in range(1, 8))),
 js=r'''
function trig(c,t){seekAll(c,t)}
function probe(c){var r={};c.querySelectorAll('.card').forEach(function(e,i){r['c'+(i+1)]={op:r3(parseFloat(getComputedStyle(e).opacity)),ty:r3(M(e).m42)}});return r}
''')
item('P094', title='05 数字翻滚', times=[0.0, 0.2, 0.42, 0.85], dur=1000, h=150,
 mk=lambda cls: '<div class="page %s" style="padding:30px 20px;font-size:30px;font-weight:700"><view class="rn on" id="rn1">' % cls + ''.join(
   ('<view class="dg"><view class="st" data-k="%d" data-f="%d" data-t="%d" style="transform:translateY(%sem)">%s</view></view>' % (k, f, t, -1.25 * f, ''.join('<view>%d</view>' % j for j in range(10))))
   for (k, f, t) in [(6, 1, 1), (5, 2, 7), (3, 0, 4), (2, 0, 6), (1, 0, 0)]) + '</view></div>',
 js=r'''
function trig(c,t){c.querySelectorAll('.st').forEach(function(s){var k=+s.dataset.k,f=+s.dataset.f,to=+s.dataset.t;
  s.classList.remove('ch');s.style.transform='translateY('+(-1.25*f)+'em)';s.style.transitionDelay='';fl();
  s.style.transitionDelay=(k*70)+'ms';if(f!==to)s.classList.add('ch');s.style.transform='translateY('+(-1.25*to)+'em)'});fl();seekAll(c,t)}
function probe(c){var r={};c.querySelectorAll('.st').forEach(function(s){r['k'+s.dataset.k]=r3(-parseFloat(getComputedStyle(s).transform==='none'?0:new DOMMatrix(getComputedStyle(s).transform).m42)/(1.25*parseFloat(getComputedStyle(s).fontSize)))});return r}
''')
item('P095', title='06 审批状态切换（圆点弹出）', times=[0.1, 0.3, 0.55, 0.85], dur=900, h=150,
 mk=lambda cls: '<div class="page v12 %s" style="padding:40px"><view class="st1 fxok"><view class="stdot ok"></view>已同意</view></div>' % cls,
 js=r'''
function trig(c,t){seekAll(c,t)}
function probe(c){var d=c.querySelector('.stdot');return {sc:r3(M(d).a),op:r3(parseFloat(getComputedStyle(d).opacity))}}
''')
item('P096', title='07 半屏弹簧与背景虚化', times=[0.0, 0.12, 0.24, 0.46], dur=460, h=330,
 mk=lambda cls: '<div class="page %s" style="position:absolute;inset:0"><view style="padding:16px;font-size:22px;font-weight:700">寄存出库单</view><view class="sheet-mask %s" style="position:absolute;left:0;right:0;top:0;bottom:0;background:rgba(36,40,44,.30);z-index:40"></view><view class="sheet in %s" style="position:absolute;left:0;right:0;bottom:0;height:150px;background:#fff;z-index:41;border-radius:26px 26px 0 0">补核数量</view></div>' % (cls, cls, cls),
 js=r'''
function trig(c,t){seekAll(c,t)}
function probe(c){var s=c.querySelector('.sheet'),m=c.querySelector('.sheet-mask');return {ty:r3(M(s).m42),mask_op:r3(parseFloat(getComputedStyle(m).opacity)),blur:getComputedStyle(m).backdropFilter||getComputedStyle(m).webkitBackdropFilter}}
''')
item('P097', title='08 钱包卡栈展开', times=[0.0, 0.14, 0.28, 0.55], dur=600, h=245,
 mk=lambda cls: '<div class="page v7 %s" style="padding:10px 16px">%s</div>' % (cls, ''.join('<view class="s-card" style="height:70px;margin-bottom:7px;background:#fff;border-radius:12px;position:relative">%d</view>' % i for i in (1, 2, 3))),
 js=r'''
function trig(c,t){seekAll(c,t)}
function probe(c){var r={};c.querySelectorAll('.s-card').forEach(function(e,i){var m=M(e);r['c'+(i+1)]={ty:r3(m.m42),sc:r3(m.a)}});return r}
''')
item('P098', title='09 封面慢光带', times=[0.4, 0.9, 1.5, 2.1], dur=6000, h=170,
 mk=lambda cls: '<div class="page %s" style="padding:16px"><div class="wk %s" style="position:relative;overflow:hidden;height:122px;background:#4a4f55;border-radius:20px;color:#fff;padding:14px 16px">寄存出库单</div></div>' % (cls, cls),
 js=r'''
function trig(c,t){seekAll(c,t)}
function probe(c){var w=c.querySelector('.wk');var a=w.getAnimations({subtree:true}).filter(function(x){return x.pseudoElement==='::after'||true})[0];
 var tm=a?a.effect.getComputedTiming():null;
 return {tx:r3(M(w,'::after').m41/W(w,'::after')*100),iter:tm?tm.iterations:null,delay:tm?tm.delay:null,dur:tm?tm.duration:null}}
''')
item('P099', title='10 底栏选中胶囊滑动', times=[0.0, 0.1, 0.2, 0.42], dur=420, h=100,
 mk=lambda cls: '<div class="page %s" style="padding:14px 0"><div class="bar vt %s" style="position:relative;left:16px;width:340px;height:58px"><view class="pillwrap" style="width:25%%;transform:translateX(0%%)"><view class="pillg"></view></view></div></div>' % (cls, cls),
 js=r'''
function trig(c,t){var p=c.querySelector('.pillwrap');p.classList.remove('moving');p.style.transform='translateX(0%)';fl();
 p.classList.add('moving');p.style.transform='translateX(200%)';fl();seekAll(c,t)}
function probe(c){var p=c.querySelector('.pillwrap'),g=c.querySelector('.pillg');return {tx:r3(M(p).m41/W(p)*100),sx:r3(M(g).a)}}
''')


# ------------------------------------------------------------------ 定稿侧探针（设计 CSS 与 markup 原样）
DESIGN = {
 'P090': ('e1', r"""var b=c.querySelector('.e1'),w=c.querySelector('.sw');return {scale:r3(M(b).a),sweep:r3(M(w).m41/W(w)*100)}"""),
 'P091': ('e2', r"""var b=c.querySelector('.btn.e2'),h=b.querySelector('.hlp');return {scale:r3(M(b).a),hl:r3(parseFloat(getComputedStyle(h).opacity))}"""),
 'P092': ('e3', r"""function g(e){var s=getComputedStyle(e);return {op:r3(parseFloat(s.opacity)),sc:r3(M(e).a)}}
 var r=c.querySelectorAll('.ln3')[0];return {halo:g(r.querySelector('.hlo')),ring1:g(r.querySelectorAll('.rg')[0]),ring2:g(r.querySelectorAll('.rg')[1]),cap_sc:r3(M(r.querySelector('.bd')).a),cap_halo:g(r.querySelector('.bdh'))}"""),
 'P093': ('e4', r"""var r={};c.querySelectorAll('.li').forEach(function(e,i){r['c'+(i+1)]={op:r3(parseFloat(getComputedStyle(e).opacity)),ty:r3(M(e).m42)}});return r"""),
 'P094': ('e5', r"""var r={};c.querySelectorAll('.dg.ch').forEach(function(s){var st=s.querySelector('.st');var m=getComputedStyle(st).transform;var y=m==='none'?0:new DOMMatrix(m).m42;r['k'+getComputedStyle(s).getPropertyValue('--k').trim()]=r3(-y/(1.25*parseFloat(getComputedStyle(st).fontSize)))});return r"""),
 'P095': ('e6', r"""var d=c.querySelector('.ck');return {sc:r3(M(d).a),op:r3(parseFloat(getComputedStyle(d).opacity)),yellow_op:r3(parseFloat(getComputedStyle(c.querySelector('.e6w .a')).opacity)),green_op:r3(parseFloat(getComputedStyle(c.querySelector('.e6w .b')).opacity)),band:r3(M(c.querySelector('.band i')).m41/W(c.querySelector('.band i'))*100)}"""),
 'P096': ('e7', r"""var s=c.querySelector('.sheet'),m=c.querySelector('.mk7');return {ty:r3(M(s).m42),mask_op:r3(parseFloat(getComputedStyle(m).opacity)),blur:getComputedStyle(m).backdropFilter||getComputedStyle(m).webkitBackdropFilter}"""),
 'P097': ('e8', r"""var r={};c.querySelectorAll('.wc').forEach(function(e,i){var m=M(e);r['c'+(i+1)]={ty:r3(m.m42),sc:r3(m.a)}});return r"""),
 'P098': ('e9', r"""var w=c.querySelector('.shine');var a=w.getAnimations()[0];var tm=a?a.effect.getComputedTiming():null;return {tx:r3(M(w).m41/W(w)*100),iter:tm?tm.iterations:null,delay:tm?tm.delay:null,dur:tm?tm.duration:null}"""),
 'P099': ('e10', r"""var p=c.querySelector('.pill');return {tx:r3(M(p).m41/W(p)*100),sx:r3(M(p).a)}"""),
}
def design_dump(k, times_ms):
    sys.path.insert(0, os.path.join(DES, '_src'))
    sys.path.insert(0, os.path.abspath(os.path.join(DES, '..', '逐页规格-20261002', '预览', '_src')))
    cwd = os.getcwd(); os.chdir(os.path.join(DES, '_src'))
    import gen, effects as X
    os.chdir(cwd)
    fn, probe = DESIGN[k]
    mk = getattr(X, fn)
    body = ''.join('<div class="cell go still" data-t="%g" style="width:300px;height:%dpx;--d:-%gs;overflow:visible"><div class="pad">%s</div></div>' % (t, 330 if k == 'P096' else 200, t / 1000.0, mk()) for t in times_ms)
    js = 'var res=[];document.querySelectorAll(".cell").forEach(function(c){res.push({t:+c.dataset.t,v:(function(){' + probe + '})()})});document.getElementById("out").textContent=JSON.stringify(res)'
    h = ('<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="file://%s"><style>%s</style></head><body>%s<pre id="out"></pre><script>%s%s</script></body></html>'
         % (os.path.join(DES, '_src', 'v2.css'), gen.CSS + gen.EXTRA, body, HARNESS, js))
    f = os.path.join(TMP, k + '_design.html'); open(f, 'w', encoding='utf-8').write(h)
    out = chrome(None, f)
    return json.loads(re.search(r'<pre id="out">(.*?)</pre>', out, re.S).group(1).replace('&quot;', '"'))

def code_dump(k, times_ms, reduce=False, cls=''):
    it = ITEMS[k]
    body = ''.join('<div class="cell" data-t="%g" style="width:300px;height:%dpx;overflow:visible"><div class="pad">%s</div></div>' % (t, 330 if k == 'P096' else 200, it['mk'](cls)) for t in times_ms)
    js = it['js'] + 'var res=[];document.querySelectorAll(".cell").forEach(function(c){var t=+c.dataset.t;trig(c,t);res.push({t:t,v:probe(c)})});document.getElementById("out").textContent=JSON.stringify(res)'
    f = os.path.join(TMP, k + '_code%s.html' % ('_r' if reduce else '')); open(f, 'w', encoding='utf-8').write(page(js, '', body))
    out = chrome(None, f, reduce=reduce)
    return json.loads(re.search(r'<pre id="out">(.*?)</pre>', out, re.S).group(1).replace('&quot;', '"'))

def anim_count(k, cls, reduce):
    it = ITEMS[k]
    body = '<div class="cell" id="cc" style="width:300px;height:330px;overflow:visible"><div class="pad">%s</div></div>' % it['mk'](cls)
    js = it['js'] + 'var c=document.getElementById("cc");trig(c,1);document.getElementById("out").textContent=JSON.stringify(cnt(c))'
    f = os.path.join(TMP, k + '_cnt.html'); open(f, 'w', encoding='utf-8').write(page(js, '', body))
    out = chrome(None, f, reduce=reduce)
    return int(re.search(r'<pre id="out">(.*?)</pre>', out, re.S).group(1))

def code_shot(k):
    it = ITEMS[k]; ts = [t * 1000 for t in it['times']] if k != 'P098' else [t * 1000 for t in it['times']]
    cells = [('现在（末态）', it['dur'], ''), ] + [('%.2f 秒' % (t / 1000), t, '') for t in ts] + [('.lite', it['dur'] / 2, 'lite')]
    body = '<div class="rowc" style="padding-top:12px">' + ''.join('<div class="cw"><div class="cp">代码 · %s</div><div class="cell" data-t="%g" style="height:%dpx"><div class="pad">%s</div></div></div>' % (cap, t, it['h'], it['mk'](cl)) for cap, t, cl in cells) + '</div>'
    js = it['js'] + 'document.querySelectorAll(".cell").forEach(function(c){trig(c,+c.dataset.t)})'
    f = os.path.join(TMP, k + '_shot.html'); open(f, 'w', encoding='utf-8').write(page(js, '', body))
    png = os.path.join(TMP, k + '_code.png')
    chrome(None, f, shot=png, w=2136, h=it['h'] + 70)
    return png

SLUG = {'P090': '01-玻璃扫光与提交成功', 'P091': '02-按下回弹与高光', 'P092': '03-提示点与红点呼吸光', 'P093': '04-卡片列表入场错时', 'P094': '05-数字翻滚',
        'P095': '06-审批状态切换光扫', 'P096': '07-半屏弹簧与背景虚化', 'P097': '08-钱包卡栈展开收起', 'P098': '09-封面慢光带', 'P099': '10-底栏选中胶囊滑动'}
def flat(v, pre=''):
    r = {}
    for a, b in v.items():
        if isinstance(b, dict): r.update(flat(b, pre + a + '.'))
        else: r[pre + a] = b
    return r

def main(only):
    res = {}
    for k, it in ITEMS.items():
        if only and k not in only: continue
        N = 12; dense = sorted(set([it['dur'] * i / N for i in range(N + 1)] + [t * 1000 for t in it['times']]))
        d = design_dump(k, dense); c = code_dump(k, dense)
        png = code_shot(k)
        dp = os.path.join(DES, '预览', SLUG[k] + '.png')
        comp = os.path.join(OUT, k + '-' + SLUG[k] + '-并排.html')
        open(comp, 'w', encoding='utf-8').write('<!doctype html><body style="margin:0;background:#CFCFCC"><div style="font:700 20px sans-serif;padding:10px 40px">%s %s：上＝定稿（设计预览 png，起/中/中/止/.lite）　下＝代码 wxss 同时间点截帧</div><img src="file://%s" style="display:block"><img src="file://%s" style="display:block"></body>' % (k, it['title'], dp, png))
        # 并排图
        outpng = os.path.join(OUT, k + '-' + SLUG[k] + '-并排.png')
        from PIL import Image
        a = Image.open(dp); b = Image.open(png)
        W = max(a.width, b.width); im = Image.new('RGB', (W, a.height + b.height), (207, 207, 204)); im.paste(a, (0, 0)); im.paste(b, (0, a.height)); im.save(outpng)
        os.remove(comp)
        res[k] = {'design': d, 'code': c,
                  'cnt': {'normal': anim_count(k, '', False), 'reduce': anim_count(k, '', True), 'lite': anim_count(k, 'lite', False)}}
        print(k, 'ok', res[k]['cnt'], flush=True)
    json.dump(res, open(os.path.join(OUT, 'motion_numbers.json') if not only else os.path.join(TMP, 'part.json'), 'w'), ensure_ascii=False, indent=1)

if __name__ == '__main__':
    main(set(sys.argv[1:]))
