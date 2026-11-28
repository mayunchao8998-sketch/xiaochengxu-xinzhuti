# -*- coding: utf-8 -*-
# 用 Chrome headless 渲染每个 html，注入 audit.js，从渲染后 DOM 读取 getComputedStyle / getBoundingClientRect 的量测结果
import subprocess,os,re,json,sys,glob,html,tempfile
CH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
D=os.path.abspath(os.path.join(os.path.dirname(__file__),'..'))
js=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'audit.js'),encoding='utf-8').read()
tmpd=sys.argv[1] if len(sys.argv)>1 else tempfile.mkdtemp()
out={}
for f in sorted(glob.glob(D+'/*.html')):
    n=os.path.basename(f)[:-5]
    src=open(f,encoding='utf-8').read()+'<script>window.addEventListener("load",function(){'+js+'});</script>'
    p=os.path.join(tmpd,n+'.html'); open(p,'w',encoding='utf-8').write(src)
    r=subprocess.run([CH,'--headless=new','--disable-gpu','--virtual-time-budget=3000','--window-size=1400,900','--dump-dom','file://'+p],capture_output=True,text=True)
    m=re.search(r'<pre id="audit">(.*?)</pre>',r.stdout,re.S)
    out[n]=json.loads(html.unescape(m.group(1))) if m else None
    print(n,'frames',len(out[n]) if out[n] else None,file=sys.stderr)
json.dump(out,open(os.path.join(tmpd,'audit.json'),'w'),ensure_ascii=False)
