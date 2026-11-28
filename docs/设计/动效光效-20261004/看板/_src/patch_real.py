# 把预览底色与组件取值改成实机 wxss 原值（app.wxss .bgin、stock/index.wxss .card/.dp-*/.kmeter/.truck/.gicon）
s=open('run.py',encoding='utf-8').read()
R='../../../../../miniprogram/'
W=open(R+'pages/stock/index.wxss',encoding='utf-8').read()
BGIN="radial-gradient(78% 46% at 14% 18%,rgba(150,170,202,.30) 0%,rgba(150,170,202,0) 58%),radial-gradient(72% 46% at 90% 40%,rgba(212,162,120,.26) 0%,rgba(212,162,120,0) 58%),radial-gradient(64% 42% at 46% 88%,rgba(90,130,170,.18) 0%,rgba(90,130,170,0) 55%),linear-gradient(120deg,rgba(255,255,255,.5) 0%,rgba(255,255,255,0) 44%),linear-gradient(165deg,#F2F0EC 0%,#EAE7E2 58%,#E3DFD8 100%)"
def rep(a,b):
    global s
    assert a in s,a[:50]
    s=s.replace(a,b)
rep(".cell{background:linear-gradient(165deg,#F8F1E4,#F0E6D4 58%,#E9DDC8)}\n.cell.lite{background:linear-gradient(165deg,#F8F1E4,#F0E6D4 58%,#E9DDC8)}",
 ".cell,.cell.lite{background:"+BGIN+"}\n.rc{position:relative;padding:20px;border-radius:22px;background:linear-gradient(180deg,rgba(255,255,255,.72) 0%,rgba(255,255,255,.54) 55%,rgba(255,255,255,.46) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,1),inset 0 0 0 1px rgba(255,255,255,.78),inset 0 -10px 20px -12px rgba(255,255,255,.6),0 0 0 .5px rgba(120,108,92,.16),0 1px 2px rgba(60,50,40,.04),0 10px 30px -6px rgba(60,50,40,.10)}")
rep(".k small{display:block;font-size:11px;color:#8C8272}",".k small{display:block;font-size:11px;color:#766F65}")
rep("color:#968B79;letter-spacing:0;margin-left:4px","color:#8C867C;letter-spacing:0;margin-left:4px")
rep("rgba(247,196,120,.62),rgba(247,196,120,0)","rgba(255,255,255,.85),rgba(255,255,255,0)")
rep("border:1.5px solid rgba(94,139,110,.55)","border:1.5px solid rgba(255,255,255,.95);box-shadow:0 0 6px rgba(255,255,255,.8)")
rep("background:rgba(140,128,112,.16);position:relative;margin-top:12px}","background:rgba(140,128,112,.16);box-shadow:inset 0 .5px 1px rgba(120,108,92,.20);position:relative;margin-top:12px}")
rep("color:#968B79;font-weight:400;margin-left:3px","color:#8C867C;font-weight:400;margin-left:3px")
rep("rgba(180,220,170,.55) 38%,rgba(180,220,170,0) 70%","rgba(255,255,255,.55) 38%,rgba(255,255,255,0) 70%")
rep("return ('<div class=\"k k5\">","return ('<div class=\"k k5 rc\">")
rep("return '<div class=\"k k6\">%s</div>'","return '<div class=\"k k6 rc\" style=\"padding:8px 14px\">%s</div>'")
rep("font-size:13px;font-variant-numeric:tabular-nums;position:relative;overflow:hidden}","font-size:14px;color:#1F1E1D;font-variant-numeric:tabular-nums;position:relative;overflow:hidden}")
rep(".dr b{margin-left:auto;font-weight:600}",".dr b{margin-left:auto;font-weight:600;color:#2A251C}")
rep(".dr .c.up{color:#B0603F}",".dr .c.up{color:#B24A38}")
ICON=W.split('.gicon.ginv{background-image:url("')[1].split('")')[0]
rep(".gc i{display:block;width:40px;height:40px;border-radius:12px;background:radial-gradient(circle at 36% 28%,#B7CDBE,#5E8B6E);position:relative;box-shadow:inset 0 1px 0 rgba(255,255,255,.55)}",
 ".gc i{display:block;width:40px;height:40px;background:url(\""+ICON+"\") center/40px no-repeat;position:relative}")
rep("font-size:11px;color:#6B6254;gap:6px","font-size:12px;color:#3D3A35;gap:8px")
tin=W.split('.truck.in{')[1].split('background-image:url("')[1].split('");')[0]
tout=W.split('.truck.out{')[1].split('background-image:url("')[1].split('");')[0]
rep(".ln .rd{position:absolute;left:0;right:0;top:48px;height:2px;background:rgba(140,128,112,.28)}",".ln .rd{position:absolute;left:0;right:0;top:35px;height:1px;background:repeating-linear-gradient(90deg,rgba(140,134,124,.30) 0 7px,rgba(140,134,124,0) 7px 14px)}")
rep(".tk{position:absolute;top:26px;left:0;width:48px;height:22px;border-radius:5px;background:linear-gradient(180deg,#9A8E7B,#6E665A)}",".tk{position:absolute;top:6px;left:0;width:48px;height:22px;background:url(\""+tin+"\") center/48px 22px no-repeat}")
rep(".tk.o{top:56px;background:linear-gradient(180deg,#B77A5C,#8E4F34)}",".tk.o{top:37px;background:url(\""+tout+"\") center/48px 22px no-repeat}")
rep("rgba(255,226,160,.95),rgba(255,226,160,0)","rgba(255,255,255,.95),rgba(255,255,255,0)")
rep(".ln{position:relative;height:96px",".ln{position:relative;height:70px")
rep('<span style="color:#436E4D">进 3','<span style="color:#436E4D;font-size:11px">进 3')
rep('<span style="color:#BC5A36">出','<span style="color:#BC5A36;font-size:11px">出')
rep("'<div class=\"k k8\"><div class=\"ln\">","'<div class=\"k k8\" style=\"margin-top:6px\"><div class=\"ln\">")
for a,b in [("暖色柔光","白色柔光"),("暖光","白光"),("颜色取封面同一暖调，不改底色","纯白无色，不改底色"),("暖色光锥","白色光锥")]: s=s.replace(a,b)
open('run.py','w',encoding='utf-8').write(s)
