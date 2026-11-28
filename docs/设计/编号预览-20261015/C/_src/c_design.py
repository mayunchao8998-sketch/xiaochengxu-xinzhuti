# -*- coding: utf-8 -*-
from lib_c import *
ROLES={
'公司领导':('上午好，FAKE_马总',['本月毛利多少','看看待批','库存压了多少','额度用了多少']),
'业务经理':('上午好，FAKE_周经理',['三级螺纹 25 还剩几吨','FAKE_华澳 这周能提哪些货','帮我提个计划','待开票有几单']),
'库管':('上午好，FAKE_老李',['今天几车要出','FAKE_批次 0911 入库差几吨','哪些单资料缺项']),
'物采':('上午好，FAKE_小王',['FAKE_钢厂甲 最新报价','本周待收发票几张','待对账几张']),
'运维':('上午好',['AI 运行状态','智能体任务失败几条','今天问 AI 用量']),
'客户':('你好',['帮我提个计划']),
}
def welcome(role):
    g,ch=ROLES[role]; guest=role=='客户'
    return top(guest=guest)+'<div class=wl>%s<div class=gt>%s</div>%s<div class=chips>%s</div></div>%s'%(big(40,104),g,inputb(guest=guest).replace('class="ib gl"','class="ib gl rel"'),''.join('<div class=chip>%s</div>'%c for c in ch),q4(role)+foot())
def a_stock(streaming=False):
    return ans(sc(),'<p><b>可用 58.4 吨。</b></p>',cellsN(('现存（吨）','86.4'),('待出库（吨）','28.0'),('可用（吨）','58.4','g')),acts())
def c01():
    old=phone(old_home(['三级螺纹 25 还剩几吨','FAKE_华澳 这周能提哪些货','帮我提个计划'],['提计划','查库存','拍单据','待开票']))
    new=lambda l:phone(welcome('业务经理'),l)
    dlg=lambda l:phone(conv(user('三级螺纹 25 还剩几吨'),a_stock()),l)
    shot('C01-AI页整体','C01 AI 页整体：安静、大留白、以输入框为中心','参照 Claude；材质仍是液态玻璃。业务经理视角。',[
      row([('<b>现行稿</b>　大形象＋气泡招呼＋彩色胶囊＋四图标快捷钮',old),('<b>新稿</b>　空对话：问候一句、输入框居中、建议胶囊在下',new(False)),('<b>新稿</b>　对话中：回答直接铺页面，输入框落到底部',dlg(False))]),
      row([('<b>.lite</b>　空对话',new(True)),('<b>.lite</b>　对话中',dlg(True))])])
def c02():
    old=phone(old_ans('FAKE_华澳 这周能提哪些货','<div class=sc>查了：库存、待出库　·　数据截至 09:41</div>FAKE_华澳 本周可提：'+cellsN(('三级螺纹 25','28.0'),('三级螺纹 32','12.5'),('盘螺 8','6.0'))+'共 46.5 吨。'))
    def new(l): return phone(conv(user('FAKE_华澳 这周能提哪些货'),ans(sc(),'<p><b>FAKE_华澳 这周能提 3 个品种。</b></p>',cellsN(('合计（吨）','46.5'),('待出库（吨）','8.0'),('本周计划（单）','3')),'',tbl(['品种','可用','本周计划'],[['三级螺纹 25','58.4','28.0'],['三级螺纹 32','15.5','12.5'],['盘螺 8','9.0','6.0']]),acts())),l)
    shot('C02-回答不套气泡','C02 用户的话在气泡，AI 回答直接铺页面，数格与表格嵌在文字流','',[
      row([('<b>现行稿</b>　AI 回答套在白色气泡卡里，数格在卡中卡',old),('<b>新稿</b>　AI 回答无气泡，数格、表格是文字流的一部分',new(False)),('<b>.lite</b>',new(True))])])
def c03():
    old=phone(top(old=True)+'<div class=ub>三级螺纹 25 还剩几吨</div><div class=oa>%s<div class=cd style="color:#5F6368">正在为您查询库存与待出库数据，请稍候，这可能需要几秒钟……<div style="height:10px;border-radius:5px;background:rgba(60,66,72,.12);margin-top:12px;width:90%%"></div><div style="height:10px;border-radius:5px;background:rgba(60,66,72,.12);margin-top:8px;width:60%%"></div></div></div>%s%s'%(orbo(30),inputb(),foot()))
    def stream(l): return phone(conv(user('三级螺纹 25 还剩几吨'),ans(sc('查了：库存、待出库'),'<p><b>可用 58.4 吨。</b></p><p>现存 86.4 吨，待出库 28.0 吨，其中 FAKE_华澳 那单占了<span style="border-right:2px solid #5F6368;margin-left:1px"></span></p>'),inp=inputb('stop'),extra='<div class=edge></div>'),l)
    def kf(t,body,l=False): return '<div class="%s"><div class=kf>%s</div></div>'%('lite' if l else '',body)
    u=user('三级螺纹 25 还剩几吨').replace('class=u','class=u style="margin:22px 20px 0 auto"')
    def mark(sz,glow,x=20): return '<div style="margin:22px 20px 0;display:flex;align-items:center;height:36px"><div class=orb style="width:%dpx;height:%dpx;opacity:.95;%s"></div></div>'%(sz,sz,glow)
    k1=u+mark(10,'')
    k2=u+mark(20,'box-shadow:0 0 0 7px rgba(175,192,230,.30),0 0 22px rgba(205,189,232,.7),inset 3px 5px 10px rgba(255,255,255,.85)')
    k3=u+'<div style="margin:18px 20px 0"><div class=a style="margin-top:0"><p style="margin:0;font-size:15px;line-height:26px"><b>可用 58<span style="opacity:.35">.4 吨</span></b></p></div></div><div style="position:absolute;left:20px;bottom:14px;display:flex;align-items:center;gap:8px"><div class=orb style="width:12px;height:12px"></div></div>'
    spec3='<div style="width:375px;font-size:13px;line-height:24px;color:#5F6368">小点：10px → 20px → 12px<br>呼吸：1.2s 循环<br>时间点：0 / 400 / 900 ms<br>流光：外圈 7px 淡蓝，22px 紫色柔光</div>'
    cols=['#F2B27E','#EC9FBC','#AE90EE','#86AAF0','#8CD4D2']
    def bar(l,a,b,c): return '<div style="display:flex;align-items:center;height:30px;font-size:13px;color:#43464A"><div style="width:176px;white-space:nowrap">%s</div><div style="flex:1;position:relative;height:10px;border-radius:5px;background:rgba(60,66,72,.10)"><div style="position:absolute;left:%s%%;width:%s%%;height:10px;border-radius:5px;background:linear-gradient(90deg,#F2B27E,#EC9FBC,#AE90EE,#86AAF0,#8CD4D2);opacity:%s"></div></div></div>'%(l,a,b,c)
    siri='<div style="width:375px;font-size:13px;line-height:24px;color:#43464A"><div style="display:flex;height:22px;border-radius:11px;overflow:hidden;margin-bottom:12px">%s</div>色序：橙　粉　紫　蓝　青，顺时针<br>流速：一圈 6 s，匀速<br>光带：外沿 2.5 px 亮线，向内渐隐约 20 px<br><div style="margin-top:8px">%s%s%s</div><div style="font-size:12px;color:#5F6368;margin-top:6px">时间轴 0～3 s；数值为建议值，以代码实测为准</div></div>'%(''.join('<div style="flex:1;background:%s"></div>'%c for c in cols),bar('出现 0–500 ms',0,17,'.55'),bar('流转 持续',17,66,'1'),bar('消失 回答流完后 400 ms',83,13,'.45'))
    shot('C03-逐字流出','C03 逐字流出：第一屏就是结论；等待只用小品牌动效','',[
      row([('<b>现行稿</b>　长句等待语＋灰条骨架',old),('<b>新稿</b>　流出中：结论在第一行，停止键＋边缘彩光',stream(False)),('<b>.lite</b>　流出中（无彩光无模糊）',stream(True))]),
      row([('<b>动效 ① 0 ms</b>　问题发出，品牌小点出现（10px）',kf(1,'<div class=ph style="width:375px;height:230px;border-radius:30px">%s</div>'%k1)),('<b>动效 ② 400 ms</b>　小点长到 20px，外圈流光',kf(1,'<div class=ph style="width:375px;height:230px;border-radius:30px">%s</div>'%k2)),('<b>动效 ③ 900 ms</b>　小点收到 12px 落在行末，结论开始逐字',kf(1,'<div class=ph style="width:375px;height:230px;border-radius:30px">%s</div>'%k3))]),
      row([('<b>标注板</b>　小品牌点（屏外）',spec3),('<b>标注板</b>　边缘光带动效（屏外）',siri)])],h=1480)
def c04():
    old=phone(old_home(['本月毛利多少','FAKE_恒基 本周提了多少','额度用了多少'],['看待批','库存','拍单据','额度']))
    def f(r,l=False): return phone(welcome(r),l)
    shot('C04-欢迎页','C04 欢迎页：一句问候＋按岗位 3～4 个建议胶囊','客户只有「帮提计划」；闻喜库无 AI，不在此图。',[
      row([('<b>现行稿</b>　公司领导（已去掉回款一条）',old),('<b>新稿</b>　公司领导',f('公司领导')),('<b>新稿</b>　业务经理',f('业务经理'))]),
      row([('<b>新稿</b>　库管',f('库管')),('<b>新稿</b>　物采',f('物采')),('<b>新稿</b>　运维',f('运维'))]),
      row([('<b>新稿</b>　客户（只有帮提计划）',f('客户')),('<b>.lite</b>　公司领导',f('公司领导',True)),('<b>.lite</b>　客户',f('客户',True))])])
def doc_table():
    return tbl(['品种','吨数','单价','金额'],[['三级螺纹 25','20.0','4,050','81,000'],['三级螺纹 32','12.5','4,120','51,500'],['盘螺 8','6.0','4,300','25,800']])+cellsN(('合计（吨）','38.5','','出处 ›'),('合计（元）','158,300','','出处 ›'))
def c05():
    chat=lambda: user('给 FAKE_恒基 出一份出账稿')+'<div class=a>'+sc('查了：出库单、价格表　·　数据截至 09:41')+'<p><b>出账稿已生成，共 3 行。</b></p><div class="doc gl"><div class=d>'+ic('doc')+'</div><div>FAKE_恒基 出账稿<small>点开查看</small></div></div>'+acts()+'</div>'
    old=phone(old_ans('给 FAKE_恒基 出一份出账稿','<div class=sc>查了：出库单、价格表</div>FAKE_恒基 出账稿：<div style="font-size:12px;line-height:20px;margin-top:6px">三级螺纹 25　20.0 吨　4,050　81,000<br>三级螺纹 32　12.5 吨　4,120　51,500<br>盘螺 8　6.0 吨　4,300　25,800<br>合计 38.5 吨　158,300 元</div>',True))
    def half(l): return phone(conv(chat(),inp='')+'<div class=scrim></div><div class=panel style="height:400px"><div class=grab></div><div class=ph2><b>FAKE_恒基 出账稿<small>3 行　·　数据截至 09:41</small></b><div class=ibtn>%s</div><div class=ibtn>%s</div><div class=ibtn>%s</div><div class=ibtn>%s</div></div><div class=a style="margin-top:6px">%s</div></div>'%(ic('copy'),ic('down2'),ic('expand'),ic('close'),doc_table()),l)
    def full(l):
        back=ic('chev',18).replace('<svg ','<svg style="transform:rotate(180deg)" ')
        return phone('<div class="panel full"><div class=ph2 style="margin-top:6px"><div class=ibtn>'+back+'</div><b style="text-align:center">FAKE_恒基 出账稿<small style="text-align:center">3 行　·　数据截至 09:41</small></b><div class=ibtn>'+ic('close')+'</div></div><div class=a style="margin-top:14px">'+doc_table()+'</div><div style="position:absolute;left:20px;right:20px;bottom:26px;display:flex;gap:10px"><div class=btn2>复制</div><div class=btn style="flex:1;margin:0;height:44px">导出</div></div></div>',l)
    def exp(l): return phone(conv(chat(),inp='')+'<div class=scrim></div><div class=sheet><div class=grab></div><div class=sh><b>导出出账稿</b></div>'+'<div style="display:flex;align-items:center;gap:12px;height:54px;padding:0 12px;border-radius:14px;margin-bottom:6px;font-size:15px;background:rgba(255,255,255,.7)">'+ic('down2',20)+'表格（Excel）</div>'+'</div>',l)
    shot('C05-文稿面板','C05 长内容在半屏／全屏文稿面板打开，可复制、可导出','以出账稿为例；业务经理视角，单价为售价，不含进价。',[
      row([('<b>现行稿</b>　长内容挤在回答气泡里，不能导出',old),('<b>新稿</b>　半屏文稿：标题、复制、导出、全屏、关闭',half(False)),('<b>新稿</b>　全屏文稿：底部复制／导出',full(False))]),
      row([('<b>新稿</b>　导出抽屉（只列导出接口现有的 Excel；复制是另一个按钮）',exp(False)),('<b>.lite</b>　半屏',half(True)),('<b>.lite</b>　全屏',full(True))])])
def c06():
    old=phone(old_ans('三级螺纹 25 还剩几吨','<div class=sc>查了：库存、待出库</div>可用 58.4 吨。'))
    def a(l): return phone(conv(user('三级螺纹 25 还剩几吨'),a_stock()),l)
    def edit(l): return phone(top()+'<div class=msgs><div class="gl" style="border-radius:20px;padding:12px 14px"><div style="font-size:15px;line-height:22px">三级螺纹 25 还剩几吨<span style="border-right:2px solid #5F6368;margin-left:1px"></span></div><div style="display:flex;gap:10px;margin-top:12px"><div class=btn2>取消</div><div class=btn style="flex:1;margin:0;height:44px">重问</div></div></div><div style="opacity:.4;margin-top:20px">%s</div></div>%s%s%s'%(a_stock().replace('<div class=acts>','<div class=acts style="display:none">'),inputb(),q4(),foot()),l)
    def dn(l): return phone(conv(user('三级螺纹 25 还剩几吨'),a_stock(),inp='')+'<div class=scrim></div><div class=sheet><div class=grab></div><div class=sh><b>哪里不对</b><div class=ibtn>%s</div></div><div style="display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 4px">%s</div><div class=btn>提交</div></div>'%(ic('close'),''.join('<div class=chip%s>%s</div>'%(' rec' if i==0 else '',t) for i,t in enumerate(['数不对','不是我问的','漏了东西','太慢']))),l)
    shot('C06-回答动作图标','C06 回答下只有小图标：复制、重答、赞、踩；用户问题可点开改了重问','',[
      row([('<b>现行稿</b>　回答下一排文字小按钮',old),('<b>新稿</b>　四个小图标：复制、重答、赞、踩',a(False)),('<b>新稿</b>　点开自己的问题：原地改，取消／重问',edit(False))]),
      row([('<b>新稿</b>　点踩后：四原因抽屉',dn(False)),('<b>.lite</b>　图标行',a(True)),('<b>.lite</b>　改问题',edit(True))])])
def c07():
    old=phone(old_ans('三级螺纹 32 这周够不够提','<div class=sc>查了：库存、计划</div>三级螺纹 32 可用 15.5 吨，本周计划 12.5 吨，余 3.0 吨，所以够提。周五 FAKE_华澳 那单最大，出库前还缺一张磅单照片，请注意。',False).replace('<div class=oact>','<div class=oact style="display:none">'))
    def new(l): return phone(conv(user('三级螺纹 32 这周够不够提'),ans(sc('查了：库存、本周计划　·　数据截至 09:41'),'<p><b>够提，还余 3.0 吨。</b></p>',cellsN(('可用（吨）','15.5'),('本周计划（吨）','12.5'),('余（吨）','3.0','g')),'<h3>要留意</h3><p>周五 FAKE_华澳 那单最大，出库前还缺<b>一张磅单照片</b>。</p>',acts())),l)
    spec='<div class=spec><h4>新稿排版标注（屏外）</h4>'+''.join('<div class=r><span>%s</span><span>%s</span></div>'%x for x in [('标题','17 / 24，字重 600；段前 18，段后 6；一条回答最多 1～2 个'),('正文','15 / 26（行距约 1.73）；段间 12；色 #25272A'),('粗体','只给结论句和关键数；一屏不超过 2 处'),('数格','标签 11 / 16 灰；数字 22 / 28，600；列等宽，0.5px 细线'),('表格','表头 12 / 18 灰；行高 42；0.5px 细线；数字右对齐'),('出处小标','10 / 14 灰'),('边距','左右 20；回答不设气泡'),('现行稿','正文 14 / 21，卡内再套数格卡，粗体无约束')])+'</div>'
    shot('C07-排版','C07 排版：行距宽松、标题少、粗体只给结论和关键数','标注字号为 px，只在屏外。',[
      row([('<b>现行稿</b>　14 / 21，挤在气泡里，无重点',old),('<b>新稿</b>　15 / 26，一处标题，粗体只给结论和一个要点',new(False)),('<b>标注</b>（不在屏幕内）',spec)]),
      row([('<b>.lite</b>',new(True))])])
if __name__=='__main__':
    c01();c02();c03();c04();c05();c06();c07()
