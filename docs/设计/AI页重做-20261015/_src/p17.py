# -*- coding: utf-8 -*-
from p16 import *
def head(on='问 AI'): return topb(on)
def fr(lab,inner,lite=False,extra=''): return cell(lab,P(inner,lite,extra))
def bottom(): return inputb(True)+q4(QA['业务经理'])+'<div class=foot>内容由AI生成</div>'
ncards='<div class=cells2><div><div class=k>在库（吨）</div><div class=v>86.400</div>%s</div><div><div class=k>待出（吨）</div><div class=v>28.000</div>%s</div><div><div class=k>可用（吨）</div><div class=v>58.400</div>%s</div></div>'%(SRC,SRC,SRC)
def build17():
    f1=fr('① 回答：查了什么＋数据截至＋每个数带出处',head()+'<div class=ub>三级螺纹 25 还剩几吨</div>'+A('三级螺纹 25 现在这样：',ncards)+ACTS+bottom())
    f2=fr('② 点出处：到原单原行',head()+'<div class=ub>三级螺纹 25 还剩几吨</div>'+A('三级螺纹 25 现在这样：',ncards)+'<div class=scrim2></div><div class="sheet3 srcsheet"><div class=tt>出处</div><div class="g" style="margin-top:0;padding:4px 16px"><div class=rw style="border:0"><span class=a>批次</span><span class=b>FAKE_0830</span></div><div class=rw><span class=a>原单</span><span class=b>入库单 FAKE_RK-0915</span></div><div class=rw><span class=a>原行</span><span class=b>第 2 行</span></div><div class=rw><span class=a>数量</span><span class=b>86.400 吨</span></div></div><div class=pb style="position:static;margin-top:16px"><div class=m>去原单</div></div></div>')
    f3=fr('③ 问题含糊：给 2～4 个选项胶囊',head()+'<div class=ub>华澳那批怎么样了</div><div class=hi style="align-items:flex-start;gap:8px">'+orb(32)+'<div class=bubA>你指的是哪一个？</div></div><div class=dis><span>FAKE_华澳 提货计划</span><span>FAKE_华澳 出库单</span><span>FAKE_华澳 销项发票</span><span>FAKE_华澳 待开票</span></div>'+bottom())
    f4=fr('④ 正在回答：停止',head()+'<div class=ub>FAKE_华澳 这周能提哪些货</div><div class=hi style="align-items:flex-start;gap:8px">'+orb(32)+'<div class=bubA>正在查库存和待出库…</div></div><div class=stop>停止</div>'+bottom(),False,'<div class=edge></div>').replace('class="ph"','class="ph eg"')
    f5=fr('⑤ 回答下方五个动作＋改了再问',head()+'<div class=ub>FAKE_华澳 这周能提哪些货</div>'+A('FAKE_华澳 本周能提：','<div class=tbl><div class=r><span>三级螺纹 25</span><b>28.000 吨</b></div><div class=r><span>三级螺纹 32</span><b>12.500 吨</b></div></div>')+'<div class=acts2><span>重新回答</span><span>改了再问</span><span>复制</span><span>去原页</span><span>👎</span></div><div class=fu><span>帮我提计划</span><span>只看三级螺纹</span></div>'+bottom())
    f6=fr('⑥ 改了再问：回到输入栏可编辑',head()+'<div class=ub style="box-shadow:0 0 0 2px rgba(176,136,58,.7)">FAKE_华澳 这周能提哪些货</div>'+'<div style="position:absolute;left:16px;right:16px;bottom:132px;height:56px;border-radius:28px;display:flex;align-items:center;padding:0 4px 0 16px;background:rgba(255,255,255,.9);box-shadow:inset 0 1px 0 #fff,0 8px 22px rgba(60,66,90,.12);font-size:15px">FAKE_华澳 这周能提哪些货<span style="margin-left:auto;width:44px;height:44px;border-radius:50%;background:#5F6A74;color:#fff;display:flex;align-items:center;justify-content:center">↑</span></div>'+q4(QA['业务经理'])+'<div class=foot>内容由AI生成</div>')
    f7=fr('⑦ 点踩：原因选项',head()+'<div class=ub>三级螺纹 25 还剩几吨</div>'+A('三级螺纹 25 现在这样：',ncards)+'<div class=scrim2></div><div class="sheet3 srcsheet"><div class=tt>哪里不对</div><div class=chk><span>数不对</span><span class=on>不是我问的</span><span>漏了东西</span><span>太慢</span></div><div class=pb style="position:static;margin-top:16px"><div class=m>提交</div></div></div>')
    out2('问AI-补充','问 AI 补充件（出处／查了什么／含糊选项／动作行／点踩）','用户 10-15 晚确认方案后新增；视觉跟整体重做版',[[f1,f2,f3],[f4,f5,f6],[f7]])
    # 第二批
    m=lambda ic_,t:'<div class=mem>%s<span>%s</span><span class=x>✕</span></div>'%(ic(ic_,32,None,17),t)
    g1=fr('「我的」· AI 记住的（第二批）',topb('问 AI').replace(topb('问 AI'),'')+'<div class=hd3><span class=bk>‹</span><b>AI 记住的</b></div><div class="g" style="margin:12px 16px 0;padding:4px 0">'+m('box','常问：三级螺纹 25 库存')+m('plan','常办：FAKE_华澳 提货计划')+m('yen','关注：FAKE_恒基 待开票')+m('truck','默认：只看本人经手')+'</div>')
    sw=lambda on:'<span class="sw%s"></span>'%('' if on else ' off')
    rrow=lambda ic_,t,s,on:'<div class=mem>%s<div><div style="font-weight:600">%s</div><div style="font-size:12px;color:#80848A;margin-top:4px">%s</div></div>%s</div>'%(ic(ic_,32,None,17),t,s,sw(on))
    g2=fr('自定时提醒设置（第二批）','<div class=hd3><span class=bk>‹</span><b>提醒</b></div><div class="g" style="margin:12px 16px 0;padding:4px 0">'+rrow('check','待批提醒','每天 09:00',True)+rrow('box','压库超过天数','超过 60 天时',True)+rrow('doc','待收进项票','每周一 10:00',False)+'</div>')
    g3=fr('复杂请求先列步骤卡（第三批）',head()+'<div class=ub>把华澳这周能提的货都提个计划，发给库管</div><div class=hi style="align-items:flex-start;gap:8px">'+orb(32)+'<div style="flex:1"><div class="g plan" style="border-radius:20px 20px 20px 6px"><div class=h>我打算这样办</div><div class=s><i>1</i>查 FAKE_华澳 本周可提库存</div><div class=s><i>2</i>起草提货计划 3 行，共 46.500 吨</div><div class=s><i>3</i>带进提计划页，你确认后提交</div><div class=b><div>不办了</div><div class=m>同意，开始</div></div></div></div></div>'+bottom())
    out2('第二三批预览','第二批（记住的、定时提醒）与第三批（步骤卡）预览','用户令：先出图；落地由审核另派',[[g1,g2,g3]])
build17()

def build18():
    def pair(lab,fn):
        return [fr(lab,fn(False),False),fr(lab+' · .lite',fn(True),True)]
    def uq(q): return '<div class=ub>%s</div>'%q
    def bub(x): return '<div class=hi style="align-items:flex-start;gap:8px">'+orb(32)+'<div class=bubA>%s</div></div>'%x
    foot=lambda m='snap': inputb(m)+q4(QA['业务经理'])+'<div class=foot>内容由AI生成</div>'
    def f13(l): return head()+uq('FAKE_陈经理的客户 FAKE_青云 待开票多少')+bub('这个你没有权限看。')+'<div class=dis><span>问你名下客户的待开票</span></div>'+foot()
    def f14(l):
        c='<div class=cells2><div><div class=k>在库（吨）</div><div class=v>—</div></div><div><div class=k>待出（吨）</div><div class=v>28.000</div>%s</div><div><div class=k>可用（吨）</div><div class=v>—</div></div></div><div style="text-align:right;margin-top:12px"><span class=go>去导入</span></div>'%SRC
        return head()+uq('FAKE_批次 0911 还剩几吨')+A('缺：FAKE_批次 0911 入库单据未导入',c,'查了：库存、待出库　·　数据截至 09:41')+foot()
    def f15(l): return head()+uq('三级螺纹 25 还剩几吨')+bub('库存没查到，稍后再试。')+'<div class=stop style="margin-left:56px">重试</div>'+foot()
    def f16a(l): return topb('问 AI')+'<div class=scrim2></div><div class=sheet3>'+''.join('<div class=op>%s%s</div>'%(ic(i,36,None,20),n) for i,n in [('scan','照片'),('list','Excel'),('doc','PDF')])+'</div>'
    def f16b(l):
        fc='<div class=g style="margin:12px 16px 0 auto;width:fit-content;padding:12px 16px;display:flex;gap:12px;align-items:center">'+ic('list',36,None,18)+'<div><div style="font-size:14px;font-weight:600">FAKE_发货表.xlsx</div><div style="font-size:12px;color:#80848A">共 3 页</div></div></div>'
        return topb('问 AI')+fc+uq('这份里华澳是多少吨')+A('FAKE_华澳 合计 46.500 吨。 读了第 2 页 '+SRC,'','查了：FAKE_发货表.xlsx　·　数据截至 09:41')+ACTS+inputb('plus')+q4(QA['运维'])+'<div class=foot>内容由AI生成</div>'
    def f17(l): return head()+uq('三级螺纹 25 还剩几吨')+A('三级螺纹 25 现在这样：',ncards)+ACTS+'<div class=acts2 style="color:#5F6368;margin-top:12px"><span>已记下</span></div>'+foot()
    def f18(l):
        c='<div class=cells2><div><div class=k>在库（吨）</div><div class=v>52.000</div>%s</div><div><div class=k>待出（吨）</div><div class=v>10.000</div>%s</div><div><div class=k>可用（吨）</div><div class=v>42.000</div>%s</div></div>'%(SRC,SRC,SRC)
        return head()+uq('三级螺纹 25 还剩几吨')+uq('不对，是 32 的')+A('改了：三级螺纹 32 现在这样：',c)+ACTS+foot()
    L=lambda a,b: pair(a,b)
    items=[]
    for lab,fn in [('13 拒绝',f13),('14 缺数据',f14),('15 工具失败',f15),('16a 上传：选文件',f16a),('16b 上传后文件卡＋出处',f16b),('17 点踩后已记下',f17),('18 被纠正',f18)]:
        items+=pair(lab,fn)
    # 3 columns: normal row then lite row
    norm=[items[i] for i in range(0,len(items),2)]; lite=[items[i] for i in range(1,len(items),2)]
    rows=[norm[0:3],norm[3:6],[norm[6]],lite[0:3],lite[3:6],[lite[6]]]
    out2('问AI-补充二','问 AI 补充二（拒绝／缺数据／工具失败／上传文件／点踩后／被纠正，各带 .lite）','审核退改 13～18',rows)
build18()
