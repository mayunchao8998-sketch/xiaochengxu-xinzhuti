import os,re
from PIL import Image,ImageDraw,ImageFont
D=os.path.dirname(os.path.abspath(__file__)); R=os.path.dirname(D); S1=R+'/_tmp/s1'
F=lambda s:ImageFont.truetype('/System/Library/Fonts/STHeiti Medium.ttc',s)
BG=(244,243,240)
# K10：全站对比，每方案一张：today / mine / ask-answer / ask-drawer 四帧并排（各取上 1300px，缩 0.5）
def k10(sc,name):
    fr=['today','mine','ask-answer','ask-drawer']; ims=[]
    for f in fr:
        i=Image.open(f'{S1}/{f}__{sc}.png').convert('RGB'); i=i.crop((0,0,750,min(i.size[1],1300))); ims.append(i.resize((375,int(i.size[1]/2))))
    h=max(i.size[1] for i in ims); W=len(ims)*375+5*8; out=Image.new('RGB',(W,h+50),BG); d=ImageDraw.Draw(out)
    d.text((8,10),f'K10-1  替代黄色方案 {name}（用户已定）  全站对比（今天先办｜我的数｜问 AI 回答｜点踩抽屉）',fill=(40,40,40),font=F(20))
    for n,i in enumerate(ims): out.paste(i,(8+n*383,44))
    out.save(f'{R}/K10-1-全站对比-{name}.png')
k10('B','青瓷雾青')
# K09：色板 token
exec(open(D+'/tok.py').read()) if os.path.exists(D+'/tok.py') else None
import json,subprocess
js=subprocess.check_output(['node','-e',"console.log(JSON.stringify(require('%s/kover.js').SCHEME))"%D]).decode(); S=json.loads(js)
def rgba(s):
    m=re.match(r'rgba\((\d+),(\d+),(\d+),([\d.]+)\)',s)
    if m: return tuple(int(m.group(i)) for i in (1,2,3))+(float(m.group(4)),)
    h=s.lstrip('#'); return (int(h[0:2],16),int(h[2:4],16),int(h[4:6],16),1.0)
def blend(c,bg=(238,236,232)): a=c[3]; return tuple(int(c[i]*a+bg[i]*(1-a)) for i in range(3))
def stops(g): return [rgba(x) for x in re.findall(r'rgba\([^)]*\)',g)]
def grad(g,w,h,bg=(238,236,232)):
    st=stops(g); im=Image.new('RGB',(w,h))
    pos=[0,.52,1] if len(st)==3 else [0,1]
    for x in range(w):
        t=x/max(1,w-1)
        for k in range(len(st)-1):
            if pos[k]<=t<=pos[k+1]:
                u=(t-pos[k])/(pos[k+1]-pos[k]); c=tuple(st[k][j]*(1-u)+st[k+1][j]*u for j in range(4)); break
        col=blend(c,bg)
        for y in range(h): im.putpixel((x,y),col)
    return im
rows=[('--kgp 主按钮／胶囊（青瓷渐变 .34→.17→白，另加 2px 青瓷环）','gp','lp'),('--kgs 选中档（.26→.12→白）','gs','ls'),('--kgc 次级胶囊（白玻璃）','gc','lc'),('--kgf 库存卡（.22→.11→白）','gf','lfog')]
W=1500; out=Image.new('RGB',(W,120+len(rows)*150),BG); d=ImageDraw.Draw(out)
d.text((20,14),'K09-1  青瓷渐变 token（问029 追加：不透明度全部 ≤ .42，不用实青、不用白字压青底）　左：渐变　右：lite 实色浅染',fill=(40,40,40),font=F(22))
y=60
for lab,a,l in rows:
    d.text((20,y),lab,fill=(60,60,60),font=F(18)); y+=30
    out.paste(grad(S['B'][a],680,68),(20,y)); d.rounded_rectangle((720,y,944,y+68),16,fill=blend(rgba(S['B'][l])),outline=(255,255,255))
    d.text((20,y+72),S['B'][a][:120],fill=(80,80,80),font=F(12)); d.text((720,y+72),f'{l} {S["B"][l]}',fill=(80,80,80),font=F(12))
    y+=118
d.text((20,y),'深青字 ink：#1F5A5C　　次级字：#3E5A4A　　青瓷环 ring：rgba(66,146,150,.42)　　光泽层 SHEEN：105deg 白 .66 扫过一次',fill=(60,60,60),font=F(16))
out.crop((0,0,W,y+40)).save(R+'/K09-1-色板token.png')
print('ok')
