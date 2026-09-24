import base64,subprocess,sys,re
C="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
def run(a,b,out):
    da=base64.b64encode(open(a+'.png','rb').read()).decode(); db=base64.b64encode(open(b+'.png','rb').read()).decode()
    html=f"""<html><body><pre id=r>wait</pre><script>
const L=s=>new Promise(r=>{{const i=new Image();i.onload=()=>r(i);i.src='data:image/png;base64,'+s}});
Promise.all([L('{da}'),L('{db}')]).then(([A,B])=>{{
 const w=Math.max(A.width,B.width),h=Math.max(A.height,B.height);
 const g=(I)=>{{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.drawImage(I,0,0);return x.getImageData(0,0,w,h)}};
 const a=g(A),b=g(B);const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.drawImage(A,0,0);
 x.fillStyle='rgba(255,255,255,.6)';x.fillRect(0,0,w,h);const o=x.getImageData(0,0,w,h);
 let n=0,x0=w,y0=h,x1=-1,y1=-1;
 for(let i=0;i<a.data.length;i+=4){{const d=Math.max(Math.abs(a.data[i]-b.data[i]),Math.abs(a.data[i+1]-b.data[i+1]),Math.abs(a.data[i+2]-b.data[i+2]));
  if(d>8){{n++;const p=i/4,X=p%w,Y=(p-X)/w;x0=Math.min(x0,X);y0=Math.min(y0,Y);x1=Math.max(x1,X);y1=Math.max(y1,Y);o.data[i]=255;o.data[i+1]=0;o.data[i+2]=0;o.data[i+3]=255}}}}
 x.putImageData(o,0,0);if(n){{x.strokeStyle='#f0f';x.lineWidth=4;x.strokeRect(x0-4,y0-4,x1-x0+8,y1-y0+8)}}
 document.getElementById('r').textContent='SIZE '+A.width+'x'+A.height+' vs '+B.width+'x'+B.height+' DIFF '+n+' BOX '+[x0,y0,x1,y1].join(',')+' IMG '+c.toDataURL();
}});</script></body></html>"""
    open('d.html','w').write(html)
    o=subprocess.run([C,'--headless=new','--disable-gpu','--virtual-time-budget=5000','--dump-dom','file://'+__import__('os').path.abspath('d.html')],capture_output=True,text=True).stdout
    m=re.search(r'SIZE (\S+) vs (\S+) DIFF (\d+) BOX (\S+) IMG data:image/png;base64,([A-Za-z0-9+/=]+)',o)
    if not m: print('FAIL',o[:300]); return
    print(a,'vs',b,': size',m[1],m[2],'diffpx',m[3],'box',m[4]); open(out,'wb').write(base64.b64decode(m[5]))
import os
rows=[l.rstrip('\n').split('\t') for l in open('done.txt',encoding='utf-8') if l.strip()]
for tag,cfg,key,pg in rows:
    if not (os.path.exists(tag+'_b.png') and os.path.exists(tag+'_a.png')): print(tag,'MISSING',cfg,pg); continue
    print(tag,cfg,key,pg,end=' :: '); run(tag+'_b',tag+'_a','diff_'+tag+'.png')
