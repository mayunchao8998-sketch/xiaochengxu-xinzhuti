from PIL import Image, ImageDraw, ImageFont
import sys
FP="/System/Library/AssetsV2/com_apple_MobileAsset_Font8/86ba2c91f017a3749571a82f2c6d890ac7ffb2fb.asset/AssetData/PingFang.ttc"
idx={}
for i in range(30):
    try:
        f=ImageFont.truetype(FP,20,index=i); n=f.getname()
        if n[0]=='PingFang SC': idx[n[1]]=i
    except Exception: break
def F(sz,w='Regular'): return ImageFont.truetype(FP,sz,index=idx[w])
W,H=3840,2160
im=Image.new('RGB',(W,H),'#000000'); d=ImageDraw.Draw(im)
FG='#F5F5F7'; GR='#86868B'; OR='#FF9F0A'; CARD='#1C1C1E'; LINE='#3A3A3C'
ML=200
d.text((ML,130),'从建龙发货到流程结束',font=F(112,'Semibold'),fill=FG)
d.text((ML,290),'一车钢材，十二步，每一步有人办、有单据留',font=F(52),fill=GR)
rows=[
 ('进货入库',[('建龙','发货',''),('物采','导入发货表','每车生成一张入库单'),('库管','到货核实','拍实物凭证'),('','进库存','核实后才算能发的货')]),
 ('销售出库',[('客户','提提货计划','自提或我方送货'),('业务经理','确认',''),('公司领导','审批',''),('库管','导出提货单',''),('闻喜库','出库','拍四张单据、填数量'),('库管','确认','')]),
 ('结算收尾',[('业务经理','销售结算','开票、回款'),('物采','上传建龙结算单','逐车比对、回填'),('物采','进项发票核销','票、单、货对平'),('','流程结束','采购、销售两头结清')]),
]
top=470; rh=400; cw=458; ch=280; gap=72; x0=ML+330
n=0
prev=None
for r,(name,nodes) in enumerate(rows):
    y=top+r*(rh+50)
    d.text((ML,y+ch/2-70),name,font=F(60,'Semibold'),fill=OR)
    d.text((ML,y+ch/2+14),['第 1～3 步','第 4～9 步','第 10～12 步'][r],font=F(36),fill=GR)
    for c,(role,act,sub) in enumerate(nodes):
        st = act in('流程结束','进库存')
        if not st: n+=1
        x=x0+c*(cw+gap)
        end = act in('流程结束',); stock = act=='进库存'
        fill = OR if end else CARD
        d.rounded_rectangle((x,y,x+cw,y+ch),40,fill=fill,outline=None if end else LINE,width=3)
        tc='#000000' if end else FG; sc='#3A2A00' if end else GR
        d.text((x+40,y+30),('状态' if act=='进库存' else '终点') if st else '%02d'%n,font=F(34,'Medium'),fill=sc)
        if role:
            tw=d.textlength(role,font=F(34,'Medium'))
            d.rounded_rectangle((x+cw-40-tw-36,y+26,x+cw-40,y+26+56),28,fill='#2C2C2E')
            d.text((x+cw-40-tw-18,y+31),role,font=F(34,'Medium'),fill=OR)
        d.text((x+40,y+100),act,font=F(54,'Semibold'),fill=tc)
        if sub: d.text((x+40,y+190),sub,font=F(36),fill=sc)
        if c>0:
            ax=x-gap; ay=y+ch/2
            d.line((ax+12,ay,x-14,ay),fill=GR,width=5)
            d.polygon([(x-10,ay),(x-30,ay-13),(x-30,ay+13)],fill=GR)
    # 行间连接
    if r<len(rows)-1:
        lx=x0+(len(nodes)-1)*(cw+gap)+cw/2; ly=y+ch
        ny=y+rh+50; nx=x0+cw/2; my=ly+(ny-ly)/2
        d.line((lx,ly+10,lx,my),fill=GR,width=5); d.line((lx,my,nx,my),fill=GR,width=5); d.line((nx,my,nx,ny-14),fill=GR,width=5)
        d.polygon([(nx,ny-8),(nx-13,ny-28),(nx+13,ny-28)],fill=GR)
# 支线
by=top+3*(rh+50)+10
d.line((ML,by,W-ML,by),fill=LINE,width=3)
notes=[('直发','建龙直接发给客户，不进库。领导审批后直接进结算，不走提货单、闻喜库出库和库管确认。'),
       ('退回','业务经理或领导不同意、库存不够，退回提交人，改后重提。单据拍得不清，库管退回闻喜库重拍。')]
for i,(k,v) in enumerate(notes):
    yy=by+50+i*90
    d.text((ML,yy),k,font=F(44,'Semibold'),fill=OR)
    d.text((ML+330,yy),v,font=F(44),fill=FG)
im.save(sys.argv[1]); print(idx,n)
