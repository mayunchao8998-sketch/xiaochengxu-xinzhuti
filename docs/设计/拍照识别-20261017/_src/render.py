# -*- coding: utf-8 -*-
# 渲染 + 度量：render(html, png, w) → 追加度量脚本，dump-dom 读 scrollHeight/溢出/可见叶子文本，再按实高截图
import io, os, re, json, subprocess
import html as H
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
UD = '/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/p078/ud2'
MEASURE = r'''<script>(function(){function go(){var W=document.documentElement.clientWidth;var out={h:Math.max(document.documentElement.scrollHeight,document.body.scrollHeight),sw:document.documentElement.scrollWidth,cw:W,ov:0,ovl:[],txt:[],lab:[]};
var LAB=/(^| )(k|ihm-label|items-title|grade|no|del-row|add-item|save|smt|unit|ihm-unit|smu|wbsn|wbtip|btn|plate|sec-title|arrow|photo-head|stit|ct|cl|ctt|lbl|st|ttl|rk)( |$)/;
document.querySelectorAll("body *").forEach(function(e){if(e.tagName==="SCRIPT"||e.tagName==="STYLE")return;var r=e.getBoundingClientRect();var vis=r.width>0&&r.height>0;var p=e,hid=false;while(p&&p!==document.body){var cs=getComputedStyle(p);if(cs.display==="none"||cs.visibility==="hidden"){hid=true;break}p=p.parentElement}
if(hid||!vis)return;if(r.right>W+0.5||r.left<-0.5){out.ov++;if(out.ovl.length<8)out.ovl.push((e.className||e.tagName)+"|"+Math.round(r.left)+","+Math.round(r.right))}
var t="";for(var i=0;i<e.childNodes.length;i++){if(e.childNodes[i].nodeType===3)t+=e.childNodes[i].nodeValue}t=t.replace(/\s+/g," ").trim();
if(t&&e.closest&&!e.closest("[data-new]")){out.txt.push(t);if(LAB.test(e.className||""))out.lab.push(t)}
if(e.tagName==="INPUT"&&!e.closest("[data-new]")){out.txt.push("«"+(e.value||("(空)"+e.placeholder))+"»")}});
var d=document.createElement("div");d.id="__m";d.style.display="none";d.textContent=JSON.stringify(out);document.body.appendChild(d)}
if(document.readyState==="complete")setTimeout(go,50);else window.addEventListener("load",function(){setTimeout(go,50)})})()</script>'''
M2 = '<script>' + io.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'measure2.js'), encoding='utf-8').read() + '</script>'
def render(html, png, w=750, minh=1200, maxh=3600, transp=False):
    s = io.open(html, encoding='utf-8').read()
    tmp = os.path.splitext(html)[0] + '.m.html'
    s2 = s.replace('width:750px', 'width:%dpx' % w) if w != 750 else s
    io.open(tmp, 'w', encoding='utf-8').write(s2 + '<style>*{animation:none!important;transition:none!important}</style>' + MEASURE)
    r = subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--user-data-dir=' + UD, '--hide-scrollbars', '--force-device-scale-factor=1',
        '--window-size=%d,%d' % (w, minh), '--virtual-time-budget=2500', '--dump-dom', 'file://' + tmp], capture_output=True, text=True, timeout=120)
    m = re.search(r'<div id="__m"[^>]*>(.*?)</div>', r.stdout, re.S)
    info = json.loads(H.unescape(m.group(1)))
    hh = min(maxh, max(minh, info['h']))
    tmp2 = os.path.splitext(html)[0] + '.m2.html'
    io.open(tmp2, 'w', encoding='utf-8').write(s2 + '<style>*{animation:none!important;transition:none!important}</style>' + M2)
    r2 = subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--user-data-dir=' + UD, '--hide-scrollbars', '--force-device-scale-factor=1',
        '--window-size=%d,%d' % (w, hh), '--virtual-time-budget=2500', '--dump-dom', 'file://' + tmp2], capture_output=True, text=True, timeout=120)
    os.remove(tmp2)
    m2 = re.search(r'<div id="__m2"[^>]*>(.*?)</div>', r2.stdout, re.S)
    info['m2'] = json.loads(H.unescape(m2.group(1))) if m2 else None
    subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--user-data-dir=' + UD, '--hide-scrollbars', '--force-device-scale-factor=1',
        '--window-size=%d,%d' % (w, hh), '--virtual-time-budget=2500'] + (['--default-background-color=00000000'] if transp else []) + ['--screenshot=' + png, 'file://' + tmp], capture_output=True, timeout=120)
    os.remove(tmp)
    info['H'] = hh
    return info
if __name__ == '__main__':
    import sys
    i = render(sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 750)
    print({k: v for k, v in i.items() if k not in ('txt', 'lab')}); print(i['lab'][:60])
