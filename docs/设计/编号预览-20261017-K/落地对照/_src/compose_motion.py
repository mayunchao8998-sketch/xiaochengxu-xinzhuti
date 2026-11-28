import json,os
from PIL import Image,ImageDraw,ImageFont
D=os.path.dirname(os.path.abspath(__file__)); R=os.path.dirname(D); S2=R+'/_tmp/s2'
F=lambda s:ImageFont.truetype('/System/Library/Fonts/STHeiti Medium.ttc',s)
BOX={'K01':(0,10,750,130),'K02':(0,740,750,990),'K03':(0,660,750,1200),'K04':(0,1320,750,1500),'K05':(0,1100,750,1298),'K06':(0,980,750,1130),'K07':(0,740,750,960),'K08':(0,290,750,620)}
TITLE={'K01':'分段滑块','K02':'回答卡动作胶囊','K03':'当前步','K04':'去办主按钮','K05':'点踩抽屉','K06':'文件导出卡','K07':'缺数据动作行','K08':'库存卡'}
spec=json.load(open(S2+'/mspec.json'))
for s in spec:
    k=s['k'];lite=s['lite'];row=s['row'];b=BOX[k]
    ims=[Image.open(S2+'/'+r[2]).convert('RGB') for r in row]
    h=min(b[3],ims[0].size[1])-b[1]; w=b[2]-b[0]
    ims=[i.crop((b[0],b[1],b[2],b[1]+h)) for i in ims]
    cw=w//2 if len(ims)>3 else w//2; scale=0.5
    cells=[i.resize((int(w*scale),int(h*scale))) for i in ims]
    cw,ch=cells[0].size; n=len(cells); gap=8; top=44
    W=n*cw+(n+1)*gap; H=ch+top+gap+28
    out=Image.new('RGB',(W,H),(244,243,240)); d=ImageDraw.Draw(out)
    d.text((gap,8),f"{k}-1{'-lite' if lite else ''}  {TITLE[k]}  动效分帧"+('（降级：只淡入＋位移）' if lite else ''),fill=(40,40,40),font=F(20))
    for i,(c,r) in enumerate(zip(cells,row)):
        x=gap+i*(cw+gap); out.paste(c,(x,top)); d.text((x+4,top+ch+4),f"{r[0]}  t={r[1]}s",fill=(80,80,80),font=F(16))
    out.save(R+f"/{k}-1-{TITLE[k]}-动效分帧{'-lite' if lite else ''}.png")
print('ok')
