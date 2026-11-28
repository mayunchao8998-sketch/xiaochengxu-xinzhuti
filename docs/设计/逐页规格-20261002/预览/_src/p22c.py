# -*- coding: utf-8 -*-
# 22 补帧 §9：领导详情「暂缓」选复查日、「拒绝」确认。数据均为合成。
from p22 import *
common.CSS+='''
.dpk{display:flex;gap:8px;margin:2px 0 14px}
.dpk div{flex:1;height:56px;border-radius:18px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(118,112,104,.12);font-size:14px;font-weight:600;line-height:1.25}
.dpk div small{font-size:12px;font-weight:500;color:var(--ink3);font-variant-numeric:tabular-nums}
.dpk div.on{background:linear-gradient(180deg,#fff,rgba(255,255,255,.86));box-shadow:inset 0 1px 0 #fff,0 2px 8px rgba(40,46,50,.14);color:var(--ink-g)}
.dpk div.on small{color:var(--ink-g)}
.lite .dpk div{background:#E9E6E0}.lite .dpk div.on{background:#fff;box-shadow:inset 0 0 0 1.5px #46594E}
.shl{font-size:12px;font-weight:600;color:var(--ink3);margin:2px 4px 8px}
'''
def detail(extra_tl=None,cls=''):
    sch=('<div class="sc on"><div class="h"><span class="rd"></span>按当前条件销售<span class="mr2" style="margin-left:auto">%s</span></div>'%gc('方案 A')
         +nq(('数量','80.000','吨'),('收入','24.800','万元'),('毛利','+0.800','万元','up'))+'</div>'
         +'<div class="sc"><div class="h"><span class="rd"></span>持有 14 天再卖<span class="mr2" style="margin-left:auto">'+gc('方案 C')+'</span></div>'
         +nq(('数量','80.000','吨'),('新增资金','0.050','万元'),('复查日','10-17','',''))+'</div>')
    rows=[('d-i','已生成','10-03 09:00'),('d-w','等你决定','已等 1 天')]
    if extra_tl: rows=[('d-i','已生成','10-03 09:00')]+[extra_tl]
    return pg(hd('山晋智能体建议 · 公司范围','需要决定：HRB400E Φ25 老库存 80.000 吨怎么出','10-08 前','版本 2')+sec('方案')+card(sch,'padding:0')+rk(('拒绝','line'),('安排核实','line'),('问AI','line'))+sec('进度')+card(tl(*rows),'padding:0'),back='‹ 山晋智能体建议')+dock('方案 A','按当前条件销售','确认方案','暂缓')
def sheet(sel,cust='选日期',title='暂缓'):
    ch=''.join('<div class="%s">%s<small>%s</small></div>'%('on' if i==sel else '',a,b) for i,(a,b) in enumerate([('明天','10-05'),('三天后','10-07'),('一周后','10-11'),(cust[0],cust[1])]))
    return ('<div class="mask"></div><div class="sheet" style="height:372px"><div class="sh-hd">%s<i>✕</i></div><div style="padding:14px 16px">'
      '<div class="shl">复查日</div><div class="dpk">%s</div>'
      '<div class="shl">暂缓原因</div><div class="grp" style="margin-bottom:14px"><div class="row" style="min-height:64px;align-items:flex-start;padding-top:14px;color:var(--ink4)">暂缓原因</div></div>'
      '<div style="display:flex;gap:10px"><div class="btn line" style="flex:1">取消</div><div class="btn" style="flex:1">暂缓</div></div></div></div>')%(title,ch)
def F(title,inner,leg=None,cls=''): return frame(cls,title,inner,leg)
def main():
    fr=[
     F('暂缓 · 点「暂缓」弹半屏',detail()+sheet(1,('选日期',''))+mk(1,350,560)+mk(2,350,640),['点「暂缓」：同一块半屏里选复查日、写原因，一步提交，不再有第二屏；复查日四档，默认「三天后」；原因必填（服务端 REASON_REQUIRED）','「选日期」点开系统日期选择器，最早明天（服务端要求复查日在今天之后）']),
     F('暂缓 · 选了自定义日期',detail()+sheet(3,('10-15','')).replace('10-15<small></small>','选日期<small>10-15</small>')+mk(1,350,640),['自定义选中：该档下方显示所选日期，其余三档不变']),
     F('暂缓 · 提交后',detail()+'<div class="sp2"></div><div class="tst">已暂缓，10-07 复查</div>'+mk(1,350,380),['结果提示一句，含复查日；不写「已完成」']),
     F('暂缓 · 提示消失后',detail(('d-w','已暂缓','复查日 10-07'))+mk(1,350,700),['提示消失后详情进度加一行「已暂缓」，副行写复查日']),
     F('拒绝 · 点「拒绝」',detail()+mk(1,350,420),['点「拒绝」弹系统弹窗（wx.showModal，不自绘）：标题「拒绝这条建议」，带输入框占位「拒绝原因」，按钮「拒绝」（危险色）／「取消」；原因必填，空则轻提示「要写原因」。该弹窗兼作二次确认，不多一步','做法同全站驳回：planActs.js:88 reject、reqActs.js:28']),
     F('拒绝 · 提交后回列表',pg(h1('山晋智能体建议',SCOPE)+seg(['待我决定<i>2</i>','正在跟进','观察机会','已关闭'],0)+'<div style="height:10px"></div>'+card(tkrow('d-w','需要决定：Φ18 补货缺口 40.000 吨',mini(('在途','10.000 吨')),gc('10-09 前'),'30.000','吨缺口')))+tabbar(TB['boss'],1)+'<div class="sp2"></div><div class="tst">已拒绝</div>'+mk(1,350,380),['拒绝后这条建议关闭，回到列表，该条从「待我决定」消失；结果提示一句']),
     F('暂缓 · .lite 降级态',detail(cls='lite')+sheet(1,('选日期','')),['.lite：半屏实底，档位去玻璃，选中档白底＋绿描边'],cls='lite'),
    ]
    write('22-AI贸易暂缓与拒绝',fr)
if __name__=='__main__': main()
