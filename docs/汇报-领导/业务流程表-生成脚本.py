from PIL import Image, ImageDraw, ImageFont
import sys
FP="/System/Library/AssetsV2/com_apple_MobileAsset_Font8/86ba2c91f017a3749571a82f2c6d890ac7ffb2fb.asset/AssetData/PingFang.ttc"
IDX={'R':3,'M':7,'S':11}
_c={}
def F(sz,w='R'):
    k=(sz,w)
    if k not in _c:_c[k]=ImageFont.truetype(FP,sz,index=IDX[w])
    return _c[k]
m=Image.new('RGB',(10,10)); md=ImageDraw.Draw(m)
NOBR='，。、；：）》」'
def wrap(t,f,w):
    out=[]
    for para in t.split('\n'):
        cur=''
        for ch in para:
            if md.textlength(cur+ch,font=f)>w and cur and ch not in NOBR:
                out.append(cur);cur=ch
            else:cur+=ch
        out.append(cur)
    return out
ROLE={'物采':'#0A6CFF','建龙':'#6E6E73','客户':'#B25000','业务经理':'#248A3D','公司领导':'#C8102E','库管':'#7D3CC8','闻喜库':'#00727A'}
cols=[('步',110),('谁办',300),('干什么',420),('要填什么',900),('要传、要出的单据',900),('小程序里怎么点',760),('办完交给谁',430)]
rows=[
('物采','给建龙下计划','线下办','—','线下办，不在小程序里','建龙'),
('建龙','发货','—','出：《产品销售综合报表》发货明细（Excel 表）','线下','物采'),
('物采','导入发货表','不用手填，系统自己读表','传：建龙发货明细 Excel 表\n出：入库单（一个发货通知单号一张）\n出：到货通知单，单号 DH-年月-序号','「一键导入」→ 选择文件 → 确认导入 → 导出到货通知单·发闻喜库','到货通知单发闻喜库\n货进库存'),
('客户\n业务经理','提提货计划','客户名称、项目名称、项目地点、详细地址\n提货方式：自提 / 我方送货\n每行货：规格、件数、吨数\n每车：车牌号码、司机姓名、联系电话、身份证号\n业务经理另填：单价、销售去向、回款方式','出：提货申请单，单号 JH-年月-序号\n传：客户可传银行流水照片，最多 9 张','「提计划」→ 提交计划（客户）\n「提计划」→ 提交审批（业务经理）','客户提的 → 业务经理\n业务经理提的 → 公司领导'),
('业务经理','确认客户的计划','每行货的单价（必填）\n可补：项目名称、项目地点、联系人、联系人电话\n退回客户：必须写原因','—','「提计划」→ 提交领导审批','公司领导'),
('公司领导','审批','批准：不用填\n驳回：必须写原因\n库存不够：点「退回改吨数」','出：出库单，单号 SJTH-年月-序号','「待审批」→ 批准 / 驳回','库管'),
('库管','导出提货申请单','补齐每车：车牌、司机、电话、身份证号','出：提货申请单（发库房）','「提货」→ 确认无误·导出提货申请单','闻喜库'),
('闻喜库','出库','照盖章出库单，一个规格一个规格填：\n实发件数（盘螺填过磅吨数）','拍四组照片，每车一份，缺一组交不了：\n盖章提货单、盖章出库单、车头照片、车尾照片','「提货任务」→ 点这辆车 → 提交','库管'),
('库管','确认出库','核对照片和实发数量\n可改每个规格的实发吨数\n照片不清：退回闻喜库重拍','—','「提货」→ 确认无误·转业务经理开结算','业务经理'),
('业务经理','开销售结算单','每个规格：吨数、单价（元/吨）','出：销售结算单，单号 XS-年月-序号\n可导出：Excel、PDF、建投出库单、财务对账单','「提货」→ 开销售结算单','销售这头结清'),
('物采','和建龙对结算','不用手填，系统逐车比对','传：建龙结算单 Excel 表\n出：对账表（可导出 Excel）\n结果分：已匹配、数量不符、未登记、作废重开、我方多出','「结算对账」→ 上传建龙结算单 → 回填金额','物采接着办下一步'),
('物采','进项发票核销','不用手填，票、单、货对平才能核销','传：建龙进项发票压缩包（zip，里面有开票明细和移交单）','「发票对账」→ 上传建龙进项发票 → 核销·标记建龙票已核','流程结束'),
]
notes=[('直发','建龙直接发给客户、不进库的，业务经理在「直发录入」里填：对方单位、项目名称、项目地点、日期、时间、规格、数量、金额。单号 ZF 开头。公司领导批准后直接开销售结算单，不走第 7、8、9 步。'),
       ('退回','被驳回的计划，提交人改完重新提交。闻喜库拍的照片不清或数量对不上，库管退回重拍。销售结算单开出后要改，在单据详情里点「申请修改」。')]
W=sum(c[1] for c in cols)+2*140; ML=140
fb=F(40); fh=F(40,'S'); LH=58; PAD=26
# 量高
hs=[]
for r in rows:
    cells=[r[0],r[1],r[2],r[3],r[4],r[5]]
    mx=0
    for (name,w),t in zip(cols[1:],cells):
        mx=max(mx,len(wrap(t,fb,w-2*PAD)))
    hs.append(mx*LH+2*PAD+8)
top=330; HH=96
nl=[wrap(v,fb,W-2*ML-220) for k,v in notes]
H=top+HH+sum(hs)+70+sum(len(x)*LH+24 for x in nl)+150
im=Image.new('RGB',(W,H),'#FFFFFF'); d=ImageDraw.Draw(im)
d.text((ML,90),'厂边库业务流程：从给建龙下计划到流程结束',font=F(84,'S'),fill='#000000')
d.text((ML,215),'每一步：谁办、填什么、传什么单据、办完交给谁',font=F(44),fill='#555555')
# 表头
x=ML; d.rectangle((ML,top,W-ML,top+HH),fill='#1D1D1F')
for name,w in cols:
    d.text((x+PAD,top+(HH-48)/2),name,font=F(42,'S'),fill='#FFFFFF'); x+=w
y=top+HH
for i,(r,h) in enumerate(zip(rows,hs)):
    if i%2: d.rectangle((ML,y,W-ML,y+h),fill='#F5F5F7')
    x=ML
    d.text((x+PAD,y+PAD),'%d'%(i+1),font=F(48,'S'),fill='#000000'); x+=cols[0][1]
    for j,((name,w),t) in enumerate(zip(cols[1:],r)):
        f=fb; col='#1D1D1F'
        lines=wrap(t,f,w-2*PAD)
        for k,ln in enumerate(lines):
            if j==0: d.text((x+PAD,y+PAD+k*LH),ln,font=fh,fill=ROLE.get(ln,'#000'))
            elif j==1: d.text((x+PAD,y+PAD+k*LH),ln,font=fh,fill='#000000')
            elif j==5 and ln=='流程结束': d.text((x+PAD,y+PAD+k*LH),ln,font=fh,fill='#C8102E')
            else: d.text((x+PAD,y+PAD+k*LH),ln,font=f,fill=col)
        x+=w
    y+=h
    d.line((ML,y,W-ML,y),fill='#C7C7CC',width=2)
# 竖线、外框
x=ML
for name,w in cols[:-1]:
    x+=w; d.line((x,top+HH,x,y),fill='#D8D8DC',width=2)
d.rectangle((ML,top,W-ML,y),outline='#1D1D1F',width=4)
y+=70
for (k,v),ls in zip(notes,nl):
    d.text((ML,y),k,font=F(42,'S'),fill='#000000')
    for n,ln in enumerate(ls): d.text((ML+220,y+n*LH),ln,font=fb,fill='#1D1D1F')
    y+=len(ls)*LH+24
im.save(sys.argv[1]); im.save(sys.argv[1].replace('.png','.pdf'),resolution=300); print(W,H)
