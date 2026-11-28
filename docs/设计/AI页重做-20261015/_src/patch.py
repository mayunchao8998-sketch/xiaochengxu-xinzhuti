import re
s=open('p16.py').read(); t=open('p17.py').read()
def rep(old,new):
    global s
    assert old in s,old[:60]
    s=s.replace(old,new,1)
a=s.index("def steps(st"); b=s.index("# 我的数")
new='''def steps(st,labels):
    ic_={'done':'✓','now':'!','next':''}
    return '<div class=steps>%s</div>'%''.join('<div class="st4 %s"><i>%s</i>%s</div>'%(s_,ic_[s_],l) for s_,l in zip(st,labels))
def tcard(h,why,st,labels=None,btn=None):
    tail=steps(st,labels) if st else '<div class=gobtn>%s ›</div>'%btn
    return '<div class="g tc"><div class=h>%s</div><div class=w2>%s</div>%s</div>'%(h,why,tail)
PLAN=('计划','审批','出库','回款');PLAN_KG=('计划','审批','出库');RK=('到货','拍单据','填数','入库确认');JX=('收票','核对','核销');XX=('开票信息','开票','寄出');CK=('下发','出库','客户签收');XJ=('发询价','收报价','选定')
ROLE={
'公司领导':dict(g='眼下 3 件要你办',s='上午好，FAKE_马总',caps=[('check','待批'),('box','库存')],
   cards=[('FAKE_华澳 · 提货计划 · 差你批','客户明天提货，今天批才赶得上',('done','now','next','next'),PLAN),('FAKE_批次 0830 · 压库 62 天 · 差定价确认','不定价这批继续压着',None,None,'去定价'),('FAKE_宏远 · 销项发票 · 差开票信息','客户月底前要票',('now','next','next'),XX)]),
'业务经理':dict(g='眼下 3 件要你办',s='上午好，FAKE_周经理',caps=[('plan','我的计划'),('doc','待开票')],
   cards=[('FAKE_华澳 · 提货计划 · 差车牌司机','车牌不补，库里排不了车',('now','next','next','next'),PLAN),('FAKE_恒基 · 出库单 · 差客户签收','签收后才能走结算',('done','done','now'),CK),('FAKE_宏远 · 销项发票 · 差开票信息','客户月底前要票',('now','next','next'),XX)]),
'库管':dict(g='眼下 2 件要你办',s='上午好，FAKE_老李',caps=[('truck','待出库'),('list','资料缺项')],
   cards=[('FAKE_华澳 · 出库单 · 差称重复核','车在门口等',('done','now','next'),CK),('FAKE_批次 0911 · 入库 · 差拍照单据','单据不齐不能对账',('done','now','next','next'),RK)]),
'物采':dict(g='眼下 2 件要你办',s='上午好，FAKE_小王',caps=[('doc','待对账'),('ask','询价')],
   cards=[('FAKE_钢厂甲 · 进项发票 · 差上传发票','票不到不能付款',('now','next','next'),JX),('FAKE_询价 0914 · 差回复报价','报价今天到期',('done','now','next'),XJ)]),
'运维':dict(g='眼下 1 件要你办',s='上午好，FAKE_运维',caps=[('pulse','AI 运行状态'),('list','失败任务')],
   cards=[('智能体任务 · 失败 3 条 · 差重试','失败的任务不会自己重来',None,None,'去看失败任务')]),
}
def f_today(role,lite=False,empty=False,lab=None,glyph=None):
    r=ROLE[role]
    if empty: g,s_,cards='眼下无事，有新的我盯着','上午好，FAKE_周经理',[]
    else: g,s_,cards=r['g'],r['s'],r['cards']
    av=glyph or orb(52)
    body=topb('今天先办')+'<div class="g gr">%s<div><div class=a>%s</div><div class=b>%s</div></div></div>'%(av,g,s_)
    body+='<div class=caps>%s</div>'%''.join('<div class="g cap2">%s%s<span class=ch>›</span></div>'%(ic(n),t) for n,t in r['caps'])
    if cards: body+='<div class=sec2>为你精选</div>'+''.join(tcard(*c) for c in cards)
    return cell(lab or (role+('·无待办' if empty else '')),P(body,lite))
'''
s=s[:a]+new+s[b:]
rep(".sec2{",".gobtn{margin-top:12px;height:44px;border-radius:22px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:700;color:#fff;background:linear-gradient(180deg,#7A8693,#5C6672);box-shadow:inset 0 1px 0 rgba(255,255,255,.3),0 6px 14px rgba(60,66,90,.22)}.lite .gobtn{background:#5C6672;box-shadow:none}\n.sec2{")
rep("<div class=h><span>%s</span><span>%s</span></div><div class=cells2","<div class=h><span>%s</span></div><div class=cells2")
rep("%(TINT[open_],open_,'＊＊＊＊' if masked else VAL[open_],cl)","%(TINT[open_],open_,cl)")
rep("上午好，老李。今天有 7 车要出。","上午好，FAKE_老李。今天有 7 车要出。")
rep("上午好，马总。有 3 件等你批。","上午好，FAKE_马总。有 3 件等你批。")
rep("上午好，小王。有 3 张进项票没收到。","上午好，FAKE_小王。有 3 张进项票没收到。")
a=s.index("def inputb"); b=s.index("def q4")
s=s[:a]+'''def inputb(mode='snap'):
    if mode is True: mode='snap'
    if mode=='snap': l='<span class=snap><svg width=20 height=20 viewBox="0 0 24 24" fill=none stroke="#43464A" stroke-width=1.9 stroke-linecap=round stroke-linejoin=round><path d="%s"/></svg></span>'%IC['scan'][0]
    elif mode=='plus': l='<span style="font-size:24px;padding:0 10px">＋</span>'
    else: l='<span style="width:10px"></span>'
    return '<div class=ibar>%s<span class=p>发消息或按住说话…</span><span class=vc><svg width=16 height=16 viewBox="0 0 24 24" fill=none stroke="#43464A" stroke-width=2 stroke-linecap=round><path d="M4 10v4M9 6v12M14 3v18M19 8v8"/></svg></span></div>'%l
'''+s[b:]
rep("    body+=inputb(snap)+q4(QA[role])","    body+=inputb({'客户':'none','运维':'plus'}.get(role,'snap'))+q4(QA[role])")
s=s.replace(".rt2 .b,.rt2 .cv{",".rt2 .b,.rt2 .rv{").replace(".rw .cv{",".rw .rv{").replace("<span class=cv>","<span class=rv>")
rep(".rw .b{width:86px;text-align:right;font-weight:700}",".rw .b{width:86px;text-align:right;font-weight:600}")
rep(".rw .rv{width:86px;text-align:right;color:#5F6368}",".rw .rv{width:86px;text-align:right;font-weight:600;color:#25272A}")
rep(".rw.bad .b{color:#7A5A10}",".rw.bad .b,.rw.bad .rv{color:#7A5A10}")
css17=re.search(r"CSS17='''(.*?)'''",t,re.S).group(1)
helpers="CSS17='''"+css17+"'''\n"+'''gen.CSS+=CSS17
SRC='<span class=src>出处 ›</span>'
ACTS='<div class=acts2><span>重新回答</span><span>改了再问</span><span>复制</span><span>去原页</span><span>👎</span></div>'
def A(txt,card,scope='查了：库存、待出库　·　数据截至 09:41'):
    return '<div class=hi style="align-items:flex-start">%s<div style="flex:1"><div class=g style="padding:12px 14px;border-radius:20px 20px 20px 6px"><div class=scope><i></i>%s</div><div class=tx style="font-size:14px">%s</div>%s</div></div></div>'%(orb(34),scope,txt,card)
'''
rep("def ans_frame(kind,lite=False):",helpers+"def ans_frame(kind,lite=False):")
a=s.index("def ans_frame"); b=s.index("def out2")
s=s[:a]+'''def ans_frame(kind,lite=False):
    if kind=='数格':
        tx='三级螺纹 25 现在这样：';card='<div class=cells2><div><div class=k>在库（吨）</div><div class=v>86.4</div>%s</div><div><div class=k>待出（吨）</div><div class=v>28.0</div>%s</div><div><div class=k>可用（吨）</div><div class=v>58.4</div>%s</div></div>'%(SRC,SRC,SRC)
        fu=['再看三级螺纹 32','FAKE_华澳 要多少'];lab='数格卡';q='三级螺纹 25 还剩几吨';sc='查了：库存、待出库　·　数据截至 09:41'
    elif kind=='进度':
        tx='FAKE_华澳 提货计划，卡在审批：';card=steps(('done','now','next','next'),PLAN)+'<div style="text-align:right;margin-top:10px"><span class=go style="margin:0;padding:8px 20px;font-size:14px">去原单</span></div>';fu=['谁在批','改日期'];lab='进度卡';q='FAKE_华澳 这单到哪了';sc='查了：提货计划　·　数据截至 09:41'
    else:
        tx='FAKE_华澳 本周能提：';card='<div class=tbl><div class=r><span>三级螺纹 25</span><b>28.0 吨 %s</b></div><div class=r><span>三级螺纹 32</span><b>12.5 吨 %s</b></div><div class=r><span>盘螺 8</span><b>6.0 吨 %s</b></div></div>'%(SRC,SRC,SRC);fu=['帮我提计划','只看三级螺纹'];lab='表格卡';q='FAKE_华澳 这周能提哪些货';sc='查了：库存、待出库　·　数据截至 09:41'
    body=topb('问 AI')+'<div class=ub>%s</div>'%q+A(tx,card,sc)
    body+=ACTS+'<div class=fu style="margin-left:58px">%s</div>'%''.join('<span>%s</span>'%f for f in fu)
    body+=inputb('snap')+q4(QA['业务经理'])+'<div class=foot>内容由AI生成</div>'
    return cell('回答 · '+lab+(' · .lite' if lite else ''),P(body,lite))
'''+s[b:]
rep("""    s2=cell('② 选拍哪种',P(topb('问 AI')+'<div class=scrim2></div><div class=sheet3>'+''.join('<div class=op>%s%s<span class=u>%s</span></div>'%(ic(i,36,None,20),n,u) for i,n,u in [('box','发货表','导入页'),('doc','结算单','结算页'),('list','进项发票','发票页'),('yen','销项发票','销项发票页')])+'</div>'))""",
"""    def sheet(lab,ops): return cell(lab,P(topb('问 AI')+'<div class=scrim2></div><div class=sheet3>'+''.join('<div class=op>%s%s<span class=u>%s</span></div>'%(ic(i,36,None,20),n,u) for i,n,u in ops)+'</div>'))
    s2=sheet('② 选拍哪种（业务经理）',[('doc','结算单','结算页'),('yen','销项发票','销项发票页')])
    s2b=sheet('② 物采',[('box','发货表','导入页'),('list','进项发票','发票页'),('doc','结算单','结算页')])
    s2c=sheet('② 库管',[('truck','出库资料','出库资料页')])""")
rep("识别中</div>','' ,","识别中</div><div class=stop>取消</div>','' ,")
rep("""<div class="rw bad"><span class=a>金额</span><span class=b>128,400</span><span class=rv>124,800</span></div><div class="rw bad"><span class=a>税率</span><span class=b>13%</span><span class=rv>9%</span></div>""","""<div class="rw bad"><span class=a>金额 <span class=src>出处 ›</span></span><span class=b>128,400</span><span class=rv>124,800</span></div><div class="rw bad"><span class=a>税率 <span class=src>出处 ›</span></span><span class=b>13%</span><span class=rv>9%</span></div>""")
rep("""    s6=cell('⑥ .lite 识别结果',res(True))
    out2('拍单据流程','拍单据流程（≈ 支付宝「拍资产」）','入口为输入框左侧大圆钮；识别中用 Apple Intelligence 式边缘彩光＋Gemini 式流动光晕；不一致格留空标黄',[[s1,s2,s3],[s4,s5,s6]])""",
"""    s6=cell('⑥ .lite 识别结果',res(True))
    s4b=cell('④b 点「出处」看原图那一块',P('<div class=hd3><span class=bk>‹</span><b>识别结果</b></div><div class=scrim2></div><div class="sheet3 srcsheet"><div class=t>金额 · 原图</div><div class=docv style="height:150px;margin:12px 0"><div class=d style="top:20px;bottom:20px"><u></u><u style="background:rgba(224,180,80,.5);height:16px"></u><u></u></div></div><div class=pb style="position:static"><div class=m>回到结果</div></div></div>'))
    out2('拍单据流程','拍单据流程（≈ 支付宝「拍资产」）','入口为输入框左侧大圆钮；选单据按岗位只出本岗；识别中边缘彩光＋流动光晕＋取消；不一致格留空标黄，点出处看原图',[[s1,s2,s2b],[s2c,s3,s4],[s4b,s5,s6]])""")
open('p16.py','w').write(s)
a=t.index("CSS17='''"); b=t.index("def head(")
t=t[:a]+t[b:]
a=t.index("def A(txt"); b=t.index("def fr(")
t=t[:a]+t[b:]
t=t.replace("SRC='<span class=src>出处 ›</span>'\n","")
t=t.replace("生成提货计划 3 行，共 46.5 吨</div><div class=s><i>3</i>提交审批，通知库管","起草提货计划 3 行，共 46.5 吨</div><div class=s><i>3</i>带进提计划页，你确认后提交")
t=t.replace("""+'</div><div style="text-align:center;font-size:13px;color:#5F6368">左滑或点 ✕ 删除一条</div>')""","""+'</div>')""")
t=t.replace("""+'</div><div class="g" style="margin:0 14px;padding:12px 14px"><div class=cells2><div><div class=k>每天最多</div><div class=v>3</div></div><div><div class=k>不打扰开始</div><div class=v>22:00</div></div><div><div class=k>不打扰结束</div><div class=v>07:00</div></div></div></div>')""","""+'</div>')""")
t=t.replace("'<div class=acts2><span>重新回答</span><span>改了再问</span><span>复制</span><span>去原页</span><span>👎</span></div>'","ACTS")
open('p17.py','w').write(t)
