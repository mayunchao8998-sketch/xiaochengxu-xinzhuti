from PIL import Image, ImageDraw, ImageFont
import sys
FP="/System/Library/AssetsV2/com_apple_MobileAsset_Font8/86ba2c91f017a3749571a82f2c6d890ac7ffb2fb.asset/AssetData/PingFang.ttc"
IDX={'R':3,'M':7,'S':11}; _c={}
def F(sz,w='R'):
    if (sz,w) not in _c:_c[(sz,w)]=ImageFont.truetype(FP,sz,index=IDX[w])
    return _c[(sz,w)]
md=ImageDraw.Draw(Image.new('RGB',(9,9)))
NOBR='，。、；：）》」？'
def wrap(t,f,w):
    out=[];cur=''
    for ch in t:
        if md.textlength(cur+ch,font=f)>w and cur and ch not in NOBR: out.append(cur);cur=ch
        else:cur+=ch
    out.append(cur);return out
LANES=[('建龙','#6E6E73'),('物采','#0A6CFF'),('客户','#B25000'),('业务经理','#248A3D'),('公司领导','#C8102E'),('库管','#7D3CC8'),('闻喜库','#00727A')]
LW=660; ML=110; BM=30; PAD=26; LH=46; GAP=84
# kind, lane(s), title, fill, docs, entry
R=[
('term',(1,1),'开始',[],[],''),
('box',(1,1),'1　给建龙下计划',['线下办理'],[],''),
('box',(0,0),'2　发货',[],['出：发货明细表（Excel）'],''),
('box',(1,1),'3　导入发货表',['不用手填，系统读表','导入后货进库存'],['传：建龙发货明细表','出：入库单（一个发货通知单号一张）','出：到货通知单 DH-年月-序号，发闻喜库'],'一键导入 → 选择文件 → 确认导入'),
('box',(2,3),'6　提提货计划（客户提，或业务经理代提）',['客户名称、项目名称、项目地点、详细地址','提货方式：自提 / 我方送货','每行货：规格、件数、吨数','每车：车牌号码、司机姓名、联系电话、身份证号','业务经理另填：单价、销售去向、回款方式'],['出：提货申请单 JH-年月-序号','传：银行流水照片（客户，最多 9 张）'],'提计划 → 提交计划（客户）/ 提交审批（业务经理）'),
('box',(3,3),'7　确认客户的计划',['每行货的单价（必填）','可补：项目名称、项目地点、联系人、电话','不同意：退回客户，写原因','业务经理自己提的不用这一步'],[],'提计划 → 提交领导审批'),
('box',(4,4),'8　审批',['批准：不用填','驳回：必须写原因','库存不够：点「退回改吨数」'],['出：出库单 SJTH-年月-序号（批准后生成）'],'待审批 → 批准 / 驳回'),
('dia',(4,4),'批准？',[],[],''),
('box',(5,5),'9　导出提货申请单',['补齐每车：车牌、司机、电话、身份证号','提货单、出库单用印'],['出：提货申请单，发库房'],'提货 → 确认无误·导出提货申请单'),
('box',(6,6),'10　出库',['照盖章出库单，逐规格填实发件数','盘螺填过磅吨数'],['拍：盖章提货单','拍：盖章出库单','拍：车头照片','拍：车尾照片'],'提货任务 → 点这辆车 → 提交'),
('box',(5,5),'11　核对、确认出库',['核对四组照片和实发数量','可改每个规格的实发吨数'],[],'提货 → 确认无误·转业务经理开结算'),
('dia',(5,5),'照片清楚\n数量相符？',[],[],''),
('box',(3,3),'12　开销售结算单',['每个规格：吨数、单价（元/吨）'],['出：销售结算单 XS-年月-序号','可导出：Excel、PDF、建投出库单、财务对账单'],'提货 → 开销售结算单'),
('box',(3,3),'13　开销售发票',['线下办理'],[],''),
('term',(3,3),'销售这头办结',[],[],''),
]
R2=[
('box',(1,1),'4　和建龙对结算',['不用手填，系统逐车比对'],['传：建龙结算单（Excel）','出：对账表'],'结算对账 → 上传建龙结算单 → 回填金额'),
('box',(1,1),'5　进项发票核销',['票、单、货对平才能核销'],['传：建龙进项发票压缩包（开票明细＋移交单）'],'发票对账 → 上传建龙进项发票 → 核销'),
('term',(1,1),'采购这头办结',[],[],''),
]
ft=F(38,'S'); fb=F(32); fd=F(32,'M'); fe=F(28)
def lx(i): return ML+i*LW
geo=[]; TOP=400; y=TOP+60
for kind,(a,b),title,fill,docs,entry in R:
    x0=lx(a)+BM; x1=lx(b)+LW-BM; iw=x1-x0-2*PAD
    if kind=='term': h=96; lay=None
    elif kind=='dia': h=230; lay=None
    else:
        tl=wrap(title,ft,iw); fl=sum([wrap(s,fb,iw) for s in fill],[])
        dl=[wrap(s,fd,iw-22) for s in docs]; el=wrap('入口：'+entry,fe,iw) if entry else []
        h=PAD+len(tl)*54+ (10+len(fl)*LH if fl else 0) + (16+sum(len(x) for x in dl)*LH+8 if dl else 0) + (14+len(el)*40 if el else 0)+PAD-6
        lay=(tl,fl,dl,el)
    geo.append((x0,y,x1,y+h,lay)); y+=h+GAP
NB=y+10; NMAIN=len(R)
y=geo[3][3]+GAP
for kind,(a,b),title,fill,docs,entry in R2:
    x0=lx(a)+BM; x1=lx(b)+LW-BM; iw=x1-x0-2*PAD
    if kind=='term': h=96; lay=None
    else:
        tl=wrap(title,ft,iw); fl=sum([wrap(t,fb,iw) for t in fill],[])
        dl=[wrap(t,fd,iw-22) for t in docs]; el=wrap('入口：'+entry,fe,iw) if entry else []
        h=PAD+len(tl)*54+ (10+len(fl)*LH if fl else 0) + (16+sum(len(x) for x in dl)*LH+8 if dl else 0) + (14+len(el)*40 if el else 0)+PAD-6
        lay=(tl,fl,dl,el)
    geo.append((x0,y,x1,y+h,lay)); y+=h+GAP
R=R+R2
W=ML*2+LW*7
notes=[('适用','自营货和单位寄存货都走这一套：入库导入建龙发货表，后面对结算、进项发票核销照办；出库走提提货计划，后面各步一样。'),('图例','实线箭头＝单子往下走；红色虚线＝退回；橙色线＝直发（建龙直接发给客户、不进库）。框里黑字＝要填的，蓝底＝要传、要出的单据，灰字＝小程序里从哪进。')]
nl=[wrap(v,F(36),W-2*ML-200) for k,v in notes]
H=NB+60+sum(len(x)*54+26 for x in nl)+90
im=Image.new('RGB',(W,H),'#FFFFFF'); d=ImageDraw.Draw(im)
d.text((ML,90),'山晋国贸业务流程图',font=F(92,'S'),fill='#000')
d.text((ML,225),'从给建龙下计划，到采购、销售两头办结',font=F(46),fill='#555')
# 泳道
for i,(n,c) in enumerate(LANES):
    x=lx(i)
    if i%2==0: d.rectangle((x,TOP,x+LW,NB),fill='#FAFAFB')
    d.rectangle((x,TOP-96,x+LW,TOP),fill=c)
    tw=md.textlength(n,font=F(46,'S')); d.text((x+(LW-tw)/2,TOP-80),n,font=F(46,'S'),fill='#FFF')
for i in range(8): d.line((lx(i),TOP-96,lx(i),NB),fill='#D0D0D5',width=2)
d.line((ML,NB,W-ML,NB),fill='#D0D0D5',width=2)
INK='#1D1D1F'
def arrow(pts,dash=False,col=INK):
    for (xa,ya),(xb,yb) in zip(pts,pts[1:]):
        if not dash: d.line((xa,ya,xb,yb),fill=col,width=5)
        else:
            L=abs(xb-xa)+abs(yb-ya); n=int(L//28)
            for k in range(n+1):
                t0=k*28/L; t1=min(1,(k*28+16)/L)
                if t0<1: d.line((xa+(xb-xa)*t0,ya+(yb-ya)*t0,xa+(xb-xa)*t1,ya+(yb-ya)*t1),fill=col,width=5)
    (xa,ya),(xb,yb)=pts[-2],pts[-1]; s=16
    if yb>ya: p=[(xb,yb),(xb-s,yb-2*s),(xb+s,yb-2*s)]
    elif xb>xa: p=[(xb,yb),(xb-2*s,yb-s),(xb-2*s,yb+s)]
    else: p=[(xb,yb),(xb+2*s,yb-s),(xb+2*s,yb+s)]
    d.polygon(p,fill=col)
def label(x,y,t,col=INK):
    f=F(32,'S'); w=md.textlength(t,font=f)
    d.rectangle((x-8,y-4,x+w+8,y+44),fill='#FFFFFF'); d.text((x,y),t,font=f,fill=col)
# 连线
for i in range(len(R)-1):
    if i==NMAIN-1: a=geo[3]; b=geo[NMAIN]; ax=bx=(a[0]+a[2])/2; arrow([(ax,a[3]),(bx,b[1]-2)]); continue
    a=geo[i]; b=geo[i+1]; ax=(a[0]+a[2])/2; bx=(b[0]+b[2])/2; my=a[3]+GAP/2
    if R[i][0]=='dia': ax=(a[0]+a[2])/2
    pts=[(ax,a[3]),(ax,my),(bx,my),(bx,b[1]-2)] if ax!=bx else [(ax,a[3]),(bx,b[1]-2)]
    arrow(pts)
    if R[i][0]=='dia': label(ax+18,a[3]+4,'是（走库）' if i==7 else '是')
RED='#C8102E'
# 退回一：审批驳回 → 第4步
g=geo[7]; t=geo[4]; cx=(g[0]+g[2])/2; cy=(g[1]+g[3])/2; gx=lx(2)+12
# 第4步占满两道，回线走物采道右侧
gx=lx(2)-15
arrow([(cx-210,cy),(gx,cy),(gx,(t[1]+t[3])/2),(t[0]-2,(t[1]+t[3])/2)],dash=True,col=RED)
label(lx(2)+40,cy-52,'否：驳回，提交人改后重新提交',RED)
# 退回二：库管核对不过 → 第8步
g=geo[11]; t=geo[9]; cx=(g[0]+g[2])/2; cy=(g[1]+g[3])/2; gx=lx(7)-14
arrow([(cx+210,cy),(gx,cy),(gx,(t[1]+t[3])/2),(t[2]+2,(t[1]+t[3])/2)],dash=True,col=RED)
label(lx(6)+40,cy-52,'否：退回闻喜库重拍',RED)
# 节点
for (kind,(a,b),title,fill,docs,entry),(x0,y0,x1,y1,lay) in zip(R,geo):
    c=LANES[a][1]
    if kind=='term':
        cx=(x0+x1)/2; d.rounded_rectangle((cx-170,y0,cx+170,y1),48,fill=INK)
        tw=md.textlength(title,font=F(40,'S')); d.text((cx-tw/2,y0+20),title,font=F(40,'S'),fill='#FFF')
    elif kind=='dia':
        cx=(x0+x1)/2; cy=(y0+y1)/2
        d.polygon([(cx,y0),(cx+210,cy),(cx,y1),(cx-210,cy)],fill='#FFF8E6',outline=INK,width=4)
        ls=title.split('\n'); f=F(34,'S')
        for k,ln in enumerate(ls):
            tw=md.textlength(ln,font=f); d.text((cx-tw/2,cy-len(ls)*23+k*46-2),ln,font=f,fill=INK)
    else:
        d.rounded_rectangle((x0,y0,x1,y1),22,fill='#FFFFFF',outline=c,width=5)
        d.rounded_rectangle((x0,y0,x0+16,y1),8,fill=c)
        tl,fl,dl,el=lay; yy=y0+PAD-6; X=x0+PAD+8
        for ln in tl: d.text((X,yy),ln,font=ft,fill='#000'); yy+=54
        if fl:
            yy+=10
            for ln in fl: d.text((X,yy),ln,font=fb,fill=INK); yy+=LH
        if dl:
            yy+=16; n=sum(len(x) for x in dl)
            d.rounded_rectangle((X-8,yy-4,x1-PAD+4,yy+n*LH+6),10,fill='#E8F1FF')
            for grp in dl:
                for k,ln in enumerate(grp): d.text((X+6+(0 if k==0 else 22),yy),ln,font=fd,fill='#0A3D91'); yy+=LH
            yy+=8
        if el:
            yy+=14
            for ln in el: d.text((X,yy),ln,font=fe,fill='#6E6E73'); yy+=40

ORG='#E07A00'
# 直发录入框：业务经理道，与第 3 步同排
dt='直发录入'; dfill=['建龙直接发给客户、不进库的，从这里办','对方单位、项目名称、项目地点、日期、时间','每行货：规格、数量、金额']; ddoc=['出：直发单，单号 ZF 开头']; dent='入口：直发录入'
dx0=lx(3)+BM; dx1=lx(3)+LW-BM; diw=dx1-dx0-2*PAD
dfl=sum([wrap(t,fb,diw) for t in dfill],[]); ddl=sum([wrap(t,fd,diw-22) for t in ddoc],[])
dh=PAD+54+10+len(dfl)*LH+16+len(ddl)*LH+8+14+40+PAD-6
dy0=geo[3][1]; dy1=dy0+dh
s6=geo[6]; dg=geo[7]; s10=geo[12]
gx=lx(5)-16
arrow([(dx1,(dy0+dy1)/2),(gx,(dy0+dy1)/2),(gx,(s6[1]+s6[3])/2),(s6[2]+2,(s6[1]+s6[3])/2)],col=ORG)
label(lx(4)+30,(dy0+dy1)/2-56,'直发：送公司领导审批',ORG)
dcx=(dg[0]+dg[2])/2; dcy=(dg[1]+dg[3])/2
arrow([(dcx+210,dcy),(gx,dcy),(gx,(s10[1]+s10[3])/2),(s10[2]+2,(s10[1]+s10[3])/2)],col=ORG)
label(lx(4)+90,(s10[1]+s10[3])/2-56,'是（直发）：不走第 9、10、11 步',ORG)
d.rounded_rectangle((dx0,dy0,dx1,dy1),22,fill='#FFFFFF',outline=ORG,width=5)
d.rounded_rectangle((dx0,dy0,dx0+16,dy1),8,fill=ORG)
X=dx0+PAD+8; yy=dy0+PAD-6
d.text((X,yy),dt,font=ft,fill='#000'); yy+=54+10
for ln in dfl: d.text((X,yy),ln,font=fb,fill=INK); yy+=LH
yy+=16; d.rounded_rectangle((X-8,yy-4,dx1-PAD+4,yy+len(ddl)*LH+6),10,fill='#E8F1FF')
for ln in ddl: d.text((X+6,yy),ln,font=fd,fill='#0A3D91'); yy+=LH
yy+=22; d.text((X,yy),dent,font=fe,fill='#6E6E73')
y=NB+60
for (k,v),ls in zip(notes,nl):
    d.text((ML,y),k,font=F(38,'S'),fill='#000')
    for n,ln in enumerate(ls): d.text((ML+200,y+n*54),ln,font=F(36),fill=INK)
    y+=len(ls)*54+26
im.save(sys.argv[1]); im.save(sys.argv[1].replace('.png','.pdf'),resolution=300); print(W,H)
