# -*- coding: utf-8 -*-
# 问081 度量与截图：meas.py 变体 宽度rpx → 生成 json 与 png（2 倍）
import io, os, re, json, subprocess, sys, html as H
SP = os.path.dirname(os.path.abspath(__file__))
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
UD = SP + '/ud'
K = 402 / 750.0
JS = r'''<script>(function(){
function R(e){var q=e.getBoundingClientRect();return [q.left,q.top,q.right,q.bottom]}
function vis(e){var q=e.getBoundingClientRect();if(q.width<=0||q.height<=0)return false;var p=e;while(p&&p.nodeType==1){var c=getComputedStyle(p);if(c.display==="none"||c.visibility==="hidden"||c.opacity==="0")return false;p=p.parentElement}return true}
function go(){var out=[];document.querySelectorAll(".x-phone").forEach(function(ph,i){var pr=R(ph);var mp=ph.querySelector(".mp")||ph;var o={i:i,phone:pr,ov:0,ovl:[],el:{},texts:[]};
mp.querySelectorAll("*").forEach(function(e){if(e.tagName==="SCRIPT"||e.tagName==="STYLE")return;if(!vis(e))return;var q=e.getBoundingClientRect();if(q.right>pr[2]+0.5||q.left<pr[0]-0.5){o.ov++;if(o.ovl.length<6)o.ovl.push((e.className||e.tagName)+"|"+Math.round(q.left-pr[0])+","+Math.round(q.right-pr[0]))}});
var sels={hdb:".chathd .hdb",chathd:".chathd",newc:".newc",ghost:".ghost",incogtag:".incogtag",bar:".bar",foot:".foot",welcome:".welcome",dockq:".dockq",inbar:".inbar",hero:".welcome > *",gi:".gi",hdt:".hdt"};
for(var k in sels){o.el[k]=[];ph.querySelectorAll(sels[k]).forEach(function(e){if(vis(e)){var r=R(e);var cs=getComputedStyle(e);var a=getComputedStyle(e,"::after");o.el[k].push({r:r,cls:e.className,txt:(e.textContent||"").trim().slice(0,12),pl:cs.paddingLeft,pr:cs.paddingRight,af:a.content!=="none"&&a.content!==""?[a.top,a.bottom,a.left,a.right]:null})}})}
var w=document.createTreeWalker(mp,NodeFilter.SHOW_TEXT);var n;while(n=w.nextNode()){var t=n.nodeValue.replace(/\s+/g,"");if(!t)continue;var pe=n.parentElement;if(!vis(pe))continue;var rg=document.createRange();rg.selectNodeContents(n);var rr=rg.getBoundingClientRect();if(rr.width<=0)continue;o.texts.push({t:n.nodeValue.trim().slice(0,14),r:[rr.left,rr.top,rr.right,rr.bottom],cls:pe.className||pe.tagName})}
out.push(o)});
var d=document.createElement("pre");d.id="__m";d.textContent=JSON.stringify(out);document.body.appendChild(d)}
if(document.readyState==="complete")setTimeout(go,80);else window.addEventListener("load",function(){setTimeout(go,80)})})()</script>'''
def run(v, w, shot=True):
    s = io.open('%s/%s.html' % (SP, v), encoding='utf-8').read()
    ph = int(round(w * K))
    s = s.replace('.x-phone{width:402px', '.x-phone{width:%dpx' % ph).replace('max-width:402px', 'max-width:%dpx' % ph)
    s += '<style>*{animation:none!important;transition:none!important}</style>'
    tmp = '%s/_%s_%d.html' % (SP, v, w)
    io.open(tmp, 'w', encoding='utf-8').write(s + JS)
    W = 3 * (ph + 80) + 200 if w == 750 else 3 * (ph + 80) + 200
    base = [CHROME, '--headless=new', '--disable-gpu', '--user-data-dir=' + UD, '--hide-scrollbars', '--window-size=%d,2600' % W, '--virtual-time-budget=3000']
    r = subprocess.run(base + ['--force-device-scale-factor=1', '--dump-dom', 'file://' + tmp], capture_output=True, text=True, timeout=150)
    m = re.search(r'<pre id="__m">(.*?)</pre>', r.stdout, re.S)
    data = json.loads(H.unescape(m.group(1)))
    json.dump(data, io.open('%s/m_%s_%d.json' % (SP, v, w), 'w', encoding='utf-8'), ensure_ascii=False)
    if shot:
        subprocess.run(base + ['--force-device-scale-factor=2', '--screenshot=%s/s_%s_%d.png' % (SP, v, w), 'file://' + tmp], capture_output=True, text=True, timeout=150)
    os.remove(tmp)
    return data
if __name__ == '__main__':
    d = run(sys.argv[1], int(sys.argv[2]))
    for o in d: print(o['i'], [round(x) for x in o['phone']], 'ov', o['ov'], {k: len(v) for k, v in o['el'].items() if v})
