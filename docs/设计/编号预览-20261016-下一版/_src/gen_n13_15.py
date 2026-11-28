# -*- coding: utf-8 -*-
# N13 审批空状态 / N14 回答页排版 / N15 历史会话。只新增本目录文件。
import os
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'_n10base.py'),encoding='utf-8').read())
CSS=CSS+'''
.seg2{display:flex;margin:8px 12px 0;background:rgba(70,76,82,.10);border-radius:12px;padding:3px}
.seg2 div{flex:1;text-align:center;font-size:13px;padding:6px 0;border-radius:10px;color:#43464A}
.seg2 div.on{background:rgba(255,255,255,.92);font-weight:600;box-shadow:inset 0 1px 0 #fff,0 2px 6px rgba(60,66,72,.10)}
.ait{display:inline-block;font-size:10px;font-weight:600;line-height:1;padding:3px 6px;border-radius:999px;color:#fff;background:linear-gradient(135deg,#3E6FD8,#8B5CF6);margin-left:6px;vertical-align:1px}
.bt{display:inline-flex;align-items:center;height:28px;padding:0 14px;border-radius:14px;font-size:12.5px;font-weight:600;color:#25272A;background:linear-gradient(180deg,rgba(255,255,255,.9),rgba(255,255,255,.55));box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(120,108,92,.2),0 2px 6px rgba(60,66,72,.1)}
.bt.d{color:#fff;background:linear-gradient(#5A7064,#46594E)}
.bt.r{color:#8A3A34}
/* N13 */
.an{animation:fu .4s ease-out both;animation-delay:calc(var(--d,0s) - var(--t,0s))}
@keyframes fu{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
.done{display:flex;flex-direction:column;align-items:center;margin-top:14px}
.ring{width:84px;height:84px;border-radius:50%;display:flex;align-items:center;justify-content:center;
background:linear-gradient(180deg,rgba(255,255,255,.8),rgba(255,255,255,.5));backdrop-filter:blur(30px);
box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(120,108,92,.16),0 10px 30px -6px rgba(60,50,40,.14);
animation:pop .5s ease-out both;animation-delay:calc(.15s - var(--t,0s))}
@keyframes pop{0%{transform:scale(.86)}60%{transform:scale(1.06)}100%{transform:scale(1)}}
.ring svg{width:60px;height:60px}
.rg1{stroke-dasharray:176;stroke-dashoffset:176;animation:dr .45s ease-out forwards;animation-delay:calc(0s - var(--t,0s))}
.ck1{stroke-dasharray:40;stroke-dashoffset:40;animation:dr .3s ease-out forwards;animation-delay:calc(.4s - var(--t,0s))}
@keyframes dr{to{stroke-dashoffset:0}}
.done .tx{margin-top:10px;font-size:15px;font-weight:600;animation:fu .4s ease-out both;animation-delay:calc(.55s - var(--t,0s))}
.sl{display:flex;align-items:center;margin:16px 20px 0;font-size:12.5px;color:#43464A;font-weight:600}
.sg{margin:8px 12px 0;padding:10px 14px 10px;border-radius:18px;position:relative;
background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.32));border:1px solid rgba(255,255,255,.72);backdrop-filter:blur(24px);
box-shadow:inset 0 1px 0 #fff,0 10px 28px rgba(60,66,72,.12)}
.sg .t{font-size:14px;font-weight:600;line-height:1.35}
.sg .cells{margin:4px 0 0}.sg .ce{padding:4px 0}.sg .ce .n{font-size:16px;margin-top:1px}.sg .ce .l{font-size:10.5px}
.sg .ft{display:flex;align-items:center;margin-top:6px;font-size:10.5px;color:#5F6368}.sg .ft span:first-child{flex:1}
.days{display:flex;gap:8px;align-items:flex-end;height:46px;margin:6px 6px 0;padding-top:14px}
.days div{flex:1;text-align:center;font-size:10.5px;color:#5F6368;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%}
.days b{flex:none;display:block;width:100%;max-width:26px;border-radius:5px 5px 2px 2px;background:rgba(95,99,104,.28);margin-bottom:2px}
.days div.mx b{background:linear-gradient(#6C86C4,#4F69A8)}.days div.td{color:#25272A;font-weight:600}
.days em{font-style:normal;font-size:10px;color:#43464A;font-variant-numeric:tabular-nums}
.prop{display:flex;height:8px;border-radius:4px;overflow:hidden;margin:6px 0 0;gap:2px}
.prop i{display:block}
.tk2{margin:8px 12px 0;padding:10px 14px;border-radius:18px;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.32));border:1px solid rgba(255,255,255,.72);backdrop-filter:blur(24px);box-shadow:inset 0 1px 0 #fff,0 10px 28px rgba(60,66,72,.12)}
.tk2 .t{display:flex;align-items:center;font-size:14px;font-weight:600}.tk2 .t span{margin-left:auto;font-size:11px;font-weight:400;color:#5F6368}
.tk2 .cells{margin:4px 0}.tk2 .ce .n{font-size:16px}.tk2 .a{display:flex;gap:8px;justify-content:flex-end;margin-top:4px}
.lite .ring,.lite .sg,.lite .tk2,.lite .bt,.lite .seg2 div.on{background:#FAFAF8!important;backdrop-filter:none!important;box-shadow:none!important;border:.5px solid rgba(60,66,72,.22)!important}
.lite .bt.d{background:#43464A!important;color:#fff}.lite .days div.mx b{background:#5F6368}.lite .ait{background:#43464A}
.lite .an,.lite .ring,.lite .done .tx,.lite .rg1,.lite .ck1{animation:none!important;opacity:1;stroke-dashoffset:0}
html.shot .f1 .an,html.shot .f1 .ring,html.shot .f1 .tx,html.shot .f1 .rg1,html.shot .f1 .ck1{--t:3s}
/* N14 回答排版 */
.ans{margin:12px 14px 0;display:flex;flex-direction:column;gap:8px}
.cb{align-self:flex-start;max-width:86%;padding:9px 14px;border-radius:16px 16px 16px 4px;font-size:15px;font-weight:600;line-height:1.45;
background:linear-gradient(180deg,rgba(255,255,255,.9),rgba(255,255,255,.62));border:1px solid rgba(255,255,255,.8);box-shadow:inset 0 1px 0 #fff,0 6px 16px rgba(60,66,72,.1)}
.oc,.sc{padding:11px 14px;border-radius:16px;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.34));border:1px solid rgba(255,255,255,.72);backdrop-filter:blur(24px);box-shadow:inset 0 1px 0 #fff,0 8px 22px rgba(60,66,72,.1)}
.oc p,.sc p{font-size:13px;line-height:1.7;color:#25272A}
.oc a,.sc a{color:#3E6FD8;text-decoration:none;font-weight:600}
.oc .lk{display:flex;gap:16px;margin-top:6px;font-size:12.5px}
.oc .cells{margin:6px 0 0}.oc .ce .n{font-size:17px}
.sc h4{font-size:13.5px;font-weight:600;margin-bottom:3px}
.ftl{margin-top:8px;padding-top:7px;border-top:.5px solid rgba(60,66,72,.14);font-size:10.5px;color:#5F6368;line-height:1.5;display:flex}
.ftl span:first-child{flex:1}.ftl b{font-weight:600;color:#3E6FD8}
.srcl{margin-top:6px;font-size:11.5px}
.srcl div{display:flex;padding:5px 0;border-bottom:.5px solid rgba(60,66,72,.1)}.srcl div:last-child{border:0}
.srcl span{flex:1;color:#25272A}.srcl em{font-style:normal;width:86px;color:#5F6368;font-variant-numeric:tabular-nums}.srcl i{font-style:normal;width:40px;text-align:right;color:#5F6368}
.fw{display:flex;gap:8px;flex-wrap:wrap;margin-top:2px}
.fw span{padding:6px 12px;border-radius:15px;font-size:12.5px;color:#43464A;background:linear-gradient(180deg,rgba(255,255,255,.8),rgba(255,255,255,.5));box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(120,108,92,.18)}
.oldm .m1{margin:10px 18px 0;font-size:13px;line-height:1.4}
.oldm .m2{margin:6px 12px 0;padding:8px 10px;border-radius:12px;background:rgba(255,255,255,.55);font-size:12px;color:#43464A}
.oldm .m3{margin:6px 16px 0;padding:6px 0;font-size:12.5px;line-height:1.9;color:#25272A}
.oldm .m3 b{display:block;font-size:12.5px;margin-top:6px}
.oldm .tg{display:inline-block;font-size:10px;padding:1px 6px;border-radius:6px;background:rgba(95,99,104,.16);color:#43464A;margin-right:4px}
.oldm .sx{margin:4px 18px 0;font-size:10.5px;color:#80848A}
.badtag{position:absolute;left:12px;top:-8px;font-size:10px;color:#fff;background:#A8483F;padding:1px 6px;border-radius:6px}
.lite .cb,.lite .oc,.lite .sc,.lite .fw span{background:#FAFAF8!important;backdrop-filter:none!important;box-shadow:none!important;border:.5px solid rgba(60,66,72,.22)!important}
.lite .oldm .m2{background:#F2F2F0}
/* N15 */
.hl{margin:8px 12px 0;display:flex;flex-direction:column;gap:8px}
.hg{margin:10px 20px 0;font-size:11.5px;color:#5F6368}
.hr{position:relative;padding:11px 14px;border-radius:16px;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.34));border:1px solid rgba(255,255,255,.72);backdrop-filter:blur(24px);box-shadow:inset 0 1px 0 #fff,0 8px 22px rgba(60,66,72,.1)}
.hr .q{font-size:13.5px;font-weight:600;line-height:1.4;padding-right:44px}
.hr .a{font-size:12px;line-height:1.6;color:#43464A;margin-top:3px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.hr .tm{position:absolute;right:14px;top:12px;font-size:10.5px;color:#80848A}
.sw{position:relative}
.sw .hr{transition:transform .2s}
.sw.open .hr{margin-right:76px}
.sw .dl{position:absolute;right:0;top:0;bottom:0;width:68px;border-radius:16px;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:600;color:#fff;
background:linear-gradient(180deg,rgba(176,84,76,.92),rgba(150,62,56,.92));box-shadow:inset 0 1px 0 rgba(255,255,255,.4)}
.hbtn{margin-left:auto;font-size:12px;color:#43464A;padding:5px 11px;border-radius:14px;background:linear-gradient(180deg,rgba(255,255,255,.85),rgba(255,255,255,.5));box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(120,108,92,.2)}
.hbtn.hot{box-shadow:inset 0 1px 0 #fff,0 0 0 2px rgba(62,111,216,.45)}
.cf{position:absolute;left:0;right:0;bottom:0;padding:12px 16px 22px;border-radius:24px 24px 0 0;background:linear-gradient(180deg,rgba(255,255,255,.9),rgba(246,246,244,.82));box-shadow:inset 0 1px 0 #fff;backdrop-filter:blur(28px)}
.cf .ct{font-size:15px;font-weight:600;text-align:center}.cf .cs{font-size:12.5px;color:#43464A;text-align:center;margin-top:6px;line-height:1.5}
.cf .cb2{display:flex;gap:10px;margin-top:14px}.cf .cb2 div{flex:1;height:44px;border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:600;background:rgba(70,76,82,.12);color:#43464A}
.cf .cb2 div.rd{color:#fff;background:linear-gradient(#B8564D,#9A423A)}
.scr{position:absolute;inset:0;background:rgba(37,39,42,.38)}
.lite .hr,.lite .cf,.lite .hbtn{background:#FAFAF8!important;backdrop-filter:none!important;box-shadow:none!important;border:.5px solid rgba(60,66,72,.22)!important}
.lite .sw .dl,.lite .cf .cb2 div.rd{background:#43464A!important;box-shadow:none}
'''
def page(title,meta,body): return '<!doctype html><meta charset=utf-8><style>%s</style><h1>%s</h1><div class=meta>%s</div>%s%s'%(CSS,title,meta,body,SCRIPT)
def shot(name,title,meta,body,n,rows=1):
    p=os.path.join(OUT,name+'.html'); open(p,'w',encoding='utf-8').write(page(title,meta,body))
    subprocess.run([CH,'--headless=new','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=2','--window-size=%d,%d'%(W(n),H(rows)),'--screenshot='+os.path.join(OUT,name+'.png'),'file://'+p+'#shot'],check=True,capture_output=True)
AIT='<span class=ait>AI</span>'
def seg2(a,b): return '<div class=seg2><div class=on>%s</div><div>%s</div></div>'%(a,b)
# ---------------- N13
def done(t=None):
    st=' style="--t:%ss"'%t if t is not None else ''
    return ('<div class=done%s><div class=ring><svg viewBox="0 0 60 60" fill="none" stroke-linecap="round" stroke-linejoin="round">'
            '<circle cx="30" cy="30" r="28" stroke="rgba(95,99,104,.20)" stroke-width="2"/>'
            '<circle class=rg1 cx="30" cy="30" r="28" stroke="#5A7064" stroke-width="3" transform="rotate(-90 30 30)"/>'
            '<path class=ck1 d="M19 31 L27 39 L41 22" stroke="#46594E" stroke-width="4"/></svg></div><div class=tx>暂无待审批事项</div></div>')%st
def days(v,mx,td):
    return '<div class=days>'+''.join('<div class="%s%s"><em>%d</em><b style="height:%dpx"></b>周%s</div>'%('mx ' if n==max(v) else '','td' if l==td else '',n,n*7+4,l) for l,n in zip('一二三四五',v))+'</div>'
def sgc(i,title,cs,mid,src,btn):
    return '<div class="sg an" style="--d:%.2fs"><div class=t>%s%s</div>%s%s<div class=ft><span>出处 › %s</span><span class=bt>%s</span></div></div>'%(.7+i*.12,title,AIT,cells(*[C(a,b) for a,b in cs],cls='c3'),mid,src,btn)
def n13cards():
    c1=sgc(0,'本周已批 9 单，周三最多',[('已批','9 单'),('计划吨数','412.000 吨'),('驳回','1 单')],days([2,1,3,2,1],3,'五'),'已处理记录','看已处理')
    prop='<div class=prop><i style="flex:6;background:#6C86C4"></i><i style="flex:2;background:#B0883A"></i><i style="flex:1;background:#8A9199"></i></div>'
    c2=sgc(1,'最近批的多是计划单',[('计划单','6 单'),('出库修改','2 单'),('资料修改','1 单')],prop,'已处理记录','看计划单')
    c3=sgc(2,'FAKE_华澳 60 吨批后 3 天没出库',[('待出库','60.000 吨'),('已等','3 天'),('车辆','2 辆')],'','出库计划','看出库')
    return c1,c2,c3
def n13():
    c1,c2,c3=n13cards()
    lab='<div class="sl an" style="--d:.6s">AI 建议%s</div>'%AIT
    f1=ph('待审批','',lite=False)
    def screen(t=None,cards=(1,1,1),lite=False,cls=''):
        c=n13cards()
        inner=seg2('待办 0','已处理')+done(t)+lab+''.join(x for k,x in zip(cards,c) if k)
        inner='<div class="%s" %s>%s</div>'%(cls,('style="--t:%ss"'%t) if t is not None else '',inner)
        return ph('待审批',inner,lite=lite)
    fa=screen(cls='f1')
    fb=screen(t=.95)
    pend=('<div class=tk2><div class=t>计划单<span>FAKE_华澳 · 10-16</span></div>'+cells(C('吨数','60.000 吨'),C('车辆','2 辆'),C('金额','23.1 万'),cls='c3')+'<div class=a><span class="bt r">驳回</span><span class="bt d">批准</span></div></div>'
          '<div class=tk2><div class=t>出库修改<span>10-16</span></div>'+cells(C('原吨数','40.000 吨'),C('改为','38.500 吨'),cls='c3')+'<div class=a><span class="bt r">驳回</span><span class="bt d">批准</span></div></div>')
    pend=pend.replace(' · ','　')
    fc=ph('待审批',seg2('待办 2','已处理')+pend)
    fd=screen(lite=True,cls='f1')
    body=row(fr('① 空状态首屏：顶部完成态，下方 AI 建议三张（页面下滑可见全部）',fa),fr('② 动画中帧（约 0.95 秒）：圆环与对勾已画完，第一张卡浮入过半、第二张刚开始',fb),fr('③ 有待审批时：原列表原样，不出 AI 建议块（对照）',fc),fr('④ .lite 降级：不动、实色细线',fd))
    shot('N13-审批空状态','N13　审批页空状态（待办为 0 时）','完成态圆环描边 0.45 秒、对勾 0.3 秒、轻弹一次；三张卡依次浮入每张 0.4 秒、间隔 0.12 秒；页面隐藏、减弱动态效果、.lite 全部静止',body,4)
# ---------------- N14
def ans(concl,para,links,cs,subs,foot,srcopen=False,extra=''):
    h='<div class=ans><div class=cb>%s</div><div class=oc><p>%s</p>%s%s<div class=ftl><span>查了：%s</span><b>%s</b></div>%s</div>'%(concl,para,('<div class=lk>%s</div>'%''.join('<a>%s ›</a>'%x for x in links)) if links else '',cells(*[C(a,b) for a,b in cs],cls='c3') if cs else '',foot[0],'出处 ▴' if srcopen else '出处 ▾',foot[2] if len(foot)>2 else '')
    h+=''.join('<div class=sc><h4>%s</h4><p>%s</p></div>'%(a,b) for a,b in subs)
    return h+extra+'</div>'
def _stock(srcopen):
    base=ans('三级螺纹 25 在库 86.400 吨','共 3 个批次，库龄最长 41 天。',['看库存','看批次'],
      [('在库','86.400 吨'),('已占用','25.000 吨'),('可用','61.400 吨')],
      [('按批次','0905 批 40.200 吨，库龄 41 天。<br>0922 批 28.700 吨，库龄 24 天。<br>1008 批 17.500 吨，库龄 8 天。'),('占用情况','2 张计划单占用，均待提货。')],
      ('库存表、计划单　数据截至 10-16 09:40',''),srcopen)
    if srcopen:
        sl='<div class=srcl><div><span>库存表</span><em>10-16 09:40</em><i>3 条</i></div><div><span>计划单</span><em>10-16 09:40</em><i>2 条</i></div></div>'
        base=base.replace('</div><div class=sc>',sl+'</div><div class=sc>',1)
    return base
def advice():
    return ans('这周先提三级螺纹 25，再看 12×9','FAKE_华澳 这周能提 3 种货，共 61.400 吨。',['去提计划'],
      [('可提','3 种'),('合计','61.400 吨'),('最长库龄','41 天')],
      [('先提哪个','三级螺纹 25 的 0905 批，库龄 41 天。'),('为什么','老货先出，库龄压力降下来。'),('要留意','12×9 比上周跌 40 元/吨，先核挂牌价。')],
      ('库存表、价格、计划单　数据截至 10-16 09:40',''))
def n14():
    um=lambda t:'<div class=um>%s</div>'%t
    ib='<div class=ib>问点什么<s>↑</s></div>'
    fw=lambda a:'<div class=fw style="margin:10px 14px 0">%s</div>'%''.join('<span>%s</span>'%x for x in a)
    old=('<div class=oldm><div class=um style="margin-top:10px">三级螺纹 25 还剩几吨</div>'
         '<div class=m1>三级螺纹 25 目前在库 86.400 吨。</div>'
         '<div class=m2>按批次：0905 批 40.200 吨 / 0922 批 28.700 吨 / 1008 批 17.500 吨</div>'
         '<div class=g style="margin-top:6px;padding:6px 10px"><div class=cells><div class=ce><div class=l>在库</div><div class=n>86.400</div></div><div class=ce><div class=l>可用</div><div class=n>61.400</div></div></div></div>'
         '<div class=m3><b>占用</b>25.000 吨已被计划单占用。<b>建议</b>先提库龄长的批次。</div>'
         '<div class=sx>查了：库存表　数据截至 10-16 09:40</div>'
         '<div style="margin:8px 12px 0;font-size:11.5px;color:#4A5A6E">出处 ▾　　有用　没用</div>'
         '<div class=fw style="margin:6px 12px 0"><span>看批次</span><span>占用的计划单</span></div></div>')
    f1=ph('AI 助手',old)
    new=ph('AI 助手',um('三级螺纹 25 还剩几吨')+_stock(False)+fw(['占用的计划单','哪个批次先提'])+ib)
    f1=row(fr('① 现状：同一页里字号、间距、左右边距各不相同，结论、小块、说明混在一起',f1),fr('① 新版：一句结论气泡＋总答卡（含数格、链接）＋分块卡＋底部一行',new))
    f2=ph('AI 助手',um('三级螺纹 25 还剩几吨')+_stock(False)+fw(['占用的计划单','哪个批次先提'])+ib)
    f3=ph('AI 助手',um('FAKE_华澳 这周能提哪些货')+advice().replace('<div class=cb>','<div class=cb>'+AIT+' ',1)+fw(['去提计划','看价格走势'])+ib)
    f4=ph('AI 助手',_stock(True).replace('class=ans','class=ans style="margin-top:8px"')+fw(['占用的计划单','哪个批次先提'])+ib)
    f5=ph('AI 助手',um('三级螺纹 25 还剩几吨')+_stock(False)+fw(['占用的计划单','哪个批次先提'])+ib,lite=True)
    body=f1+row(fr('② 库存类问答',f2),fr('③ 多分块的建议类问答（带 AI 标）',f3),fr('④ 出处展开：在总答卡内展开，不弹层',f4),fr('⑤ .lite 降级',f5))
    p=os.path.join(OUT,'N14-回答页排版.html')
    shot('N14-回答页排版','N14　回答页排版（照支付宝「阿宝」的层次）','结论气泡 → 总答卡（段落、链接、数格、「查了：… 数据截至」一行）→ 分块卡（粗小标题＋1～3 行）；卡间距统一 8，左右边距统一 14，正文行高 1.7',body,4,rows=2)
# ---------------- N15
def hrow(q,a,t,sw=False):
    r='<div class=hr><div class=q>%s</div><div class=a>%s</div><div class=tm>%s</div></div>'%(q,a,t)
    return '<div class="sw%s">%s%s</div>'%(' open' if sw else '',r,'<div class=dl>删除</div>' if sw else '')
HS=[('今天',[('三级螺纹 25 还剩几吨','在库 86.400 吨，可用 61.400 吨，已占用 25.000 吨。','09:41'),('12×9 今天的挂牌价','12×9 今天 3,860 元/吨，比上周低 40 元。','08:52')]),
    ('昨天',[('FAKE_华澳 这周能提哪些货','这周先提三级螺纹 25，再看 12×9，共 61.400 吨可提。','16:20'),('批次 0905 入库差几吨','0905 批账面 40.200 吨，实收 40.050 吨，差 0.150 吨。','11:05')]),
    ('更早',[('盘螺 8 什么时候到','计划 10-14，预计 10-16 到，待收 60.000 吨。','10-14')])]
def hlist(sw=None):
    h='<div class=hl>'
    for g_,rs in HS:
        h+='<div class=hg style="margin:2px 8px 0">%s</div>'%g_
        for i,(q,a,t) in enumerate(rs): h+=hrow(q,a,t,sw==(g_,i))
    return h+'</div>'
def n15():
    ib='<div class=ib>问点什么<s>↑</s></div>'
    entry=ph('AI 助手',rig(False,sm=True)+'<div class=gt>晚上好</div><div style="margin:12px 14px 0;display:flex;align-items:center;font-size:13px;color:#43464A">最近消息<span class="hbtn hot">全部历史</span></div>'
             '<div class=hl>'+hrow('三级螺纹 25 还剩几吨','在库 86.400 吨，可用 61.400 吨。','09:41')+hrow('12×9 今天的挂牌价','12×9 今天 3,860 元/吨。','08:52')+'</div>'+ib)
    lst=ph('历史会话',hlist())
    swp=ph('历史会话',hlist(('今天',0)))
    cf=ph('历史会话',hlist(('今天',0))+'<div class=scr></div><div class=cf><div class=ct>删除这条会话？</div><div class=cs>三级螺纹 25 还剩几吨<br>删除后不能恢复</div><div class=cb2><div>取消</div><div class=rd>删除</div></div></div>')
    emp=ph('历史会话','<div class=none style="margin-top:120px">还没有聊过</div><div style="text-align:center;margin-top:12px"><span class=hbtn>去问一个</span></div>')
    old=ph('三级螺纹 25 还剩几吨','<div class=um>三级螺纹 25 还剩几吨</div>'+_stock(False)+'<div class=ib style="color:#80848A">继续问…<s>↑</s></div>')
    ll=ph('历史会话',hlist(),lite=True)
    lo=ph('三级螺纹 25 还剩几吨','<div class=um>三级螺纹 25 还剩几吨</div>'+_stock(False)+'<div class=ib style="color:#80848A">继续问…<s>↑</s></div>',lite=True)
    body=row(fr('a　入口：AI 页「最近消息」右侧「全部历史」',entry),fr('b　列表：按今天、昨天、更早分组，行内粗标题＋两行以内结论',lst),fr('c　左滑：行左移露出「删除」',swp),fr('d　二次确认：底部半屏，取消／删除',cf))
    body+=row(fr('e　空态',emp),fr('f　打开旧会话：回答用 N14 的层次，底部「继续问…」',old),fr('g　.lite 列表',ll),fr('h　.lite 旧会话',lo))
    shot('N15-历史会话','N15　历史会话（重出，提问换成库存／价格／提货）','与 N14 同一套卡片语言；旧图 AI历史会话-20261015/历史会话.png 不动',body,4,rows=2)
n13(); n14(); n15()
