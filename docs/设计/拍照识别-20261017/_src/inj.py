# -*- coding: utf-8 -*-
# 改后 = 改前同一份真渲染 html + 注入（只做三件事：识别值染青瓷、把握低的染琥珀并标待核对、加识别状态条／入口）
import io, os
R = '/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/p078/real/'
A = '/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/p078/aft/'
CSS = r'''<style>
*{animation:none!important;transition:none!important}
:root{--qhl:radial-gradient(120% 90% at 16% 0%,rgba(255,255,255,.42),rgba(255,255,255,0) 62%);
--qtg:linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%);
--qam:linear-gradient(158deg,rgba(214,168,76,.40) 0%,rgba(214,168,76,.20) 52%,rgba(255,255,255,.40) 100%);
--qed:linear-gradient(158deg,rgba(120,138,176,.36) 0%,rgba(120,138,176,.18) 52%,rgba(255,255,255,.40) 100%);
--qms:linear-gradient(158deg,rgba(70,76,82,.16) 0%,rgba(70,76,82,.08) 52%,rgba(255,255,255,.40) 100%);
--qwg:linear-gradient(158deg,rgba(255,255,255,.60) 0%,rgba(255,255,255,.34) 52%,rgba(255,255,255,.50) 100%)}
.t-ai{}
.tfill{position:absolute;left:8px;top:8px;right:8px;bottom:8px;border-radius:24px;z-index:-1;pointer-events:none}
.tfill.low{background:var(--qhl),var(--qam);box-shadow:inset 0 2px 0 rgba(255,255,255,.7),inset 0 0 0 2px rgba(176,136,58,.32)}
.tfill.edit{background:var(--qhl),var(--qed);box-shadow:inset 0 2px 0 rgba(255,255,255,.7)}
.t-miss{border-radius:24px;box-shadow:inset 0 0 0 2px rgba(70,76,82,.22)!important}
.t-miss input::placeholder{font-size:32px!important;font-weight:400!important;color:#80848A!important}
.t-miss .v.input::placeholder{font-size:32px!important;font-weight:400!important}
.wbtip{display:none!important}
.btns .btn,.acf .btn{flex:1 1 auto!important;min-width:128px;font-size:28px!important}
.rowt .k:not(.kw){width:auto!important}
.rowt .itag{font-size:18px;padding:4px 10px;margin-left:12px}
.btn,button.btn,.save,.submit{padding-left:24px!important;padding-right:24px!important;white-space:nowrap!important;min-height:88px;box-sizing:border-box}
.rowt{margin-left:-16px!important;margin-right:-16px!important;padding-left:16px!important;padding-right:16px!important;border-radius:24px}
/* 胶囊：上高光层＋::after 两侧亮边＋多层阴影＋渐变底（app.wxss 522～530 配方） */
.rtag,.itag,.pill,.bt{isolation:isolate;overflow:hidden;--qph:linear-gradient(180deg,rgba(255,255,255,.34),rgba(255,255,255,0) 54%);--qae:rgba(255,255,255,.35);
 background:var(--qph) 2px 2px/calc(100% - 4px) 100% no-repeat,var(--qcb,var(--qtg));
 box-shadow:inset 0 3px 0 rgba(255,255,255,.55),inset 0 -2px 0 rgba(31,90,92,.16),inset 0 0 0 2px rgba(255,255,255,.34),0 12px 28px rgba(30,36,40,.10),0 2px 4px rgba(30,36,40,.08);
 text-shadow:0 2px 0 rgba(255,255,255,.55)}
.itag,.pill,.bt{position:relative}
.rtag::after,.itag::after,.pill::after,.bt::after{content:'';position:absolute;z-index:-1;left:0;top:0;right:0;bottom:0;border-radius:inherit;pointer-events:none;
 box-shadow:inset 8px 0 8px -6px rgba(255,255,255,.95),inset -8px 0 8px -6px rgba(255,255,255,.95),inset 0 -12px 16px -12px var(--qae);
 -webkit-mask-image:linear-gradient(180deg,transparent 0,rgba(0,0,0,1) 30%,rgba(0,0,0,1) 70%,transparent 100%);mask-image:linear-gradient(180deg,transparent 0,rgba(0,0,0,1) 30%,rgba(0,0,0,1) 70%,transparent 100%)}
.rtag{position:absolute;top:12px;right:14px;font-size:20px;line-height:1;padding:6px 12px;border-radius:999px;white-space:nowrap;z-index:2;font-weight:600}
.rowt .rtag{top:6px;font-size:18px;padding:5px 10px}
.itag{font-size:20px;line-height:1;padding:6px 12px;border-radius:999px;white-space:nowrap;font-weight:600;margin:0 0 0 12px;flex-shrink:0;align-self:center}
.rtag.ai,.itag.ai,.pill.ai{color:#1F5A5C;--qcb:var(--qtg)}
.rtag.low,.itag.low,.pill.low{color:#7A5A1E;--qcb:var(--qam)}
.rtag.edit,.itag.edit,.pill.edit{color:#3F4F78;--qcb:var(--qed)}
.rtag.miss,.itag.miss,.pill.miss{color:#43464A;--qcb:var(--qms)}
.pill{display:inline-flex;align-items:center;padding:8px 20px;border-radius:999px;font-size:24px;font-weight:600;white-space:nowrap}
.bt{flex:1;min-width:0;height:88px;border-radius:44px;display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:700;white-space:nowrap}
.bt.m{color:#1F5A5C;--qcb:var(--qtg);box-shadow:inset 0 3px 0 rgba(255,255,255,.55),inset 0 -2px 0 rgba(31,90,92,.16),inset 0 0 0 2px rgba(66,146,150,.42),0 12px 28px rgba(30,36,40,.10),0 2px 4px rgba(30,36,40,.08)}
.bt.s{color:#3E5A4A;--qph:linear-gradient(180deg,rgba(255,255,255,.80),rgba(255,255,255,0) 50%);--qae:rgba(60,76,68,.18);--qcb:linear-gradient(180deg,rgba(252,252,250,.99),rgba(244,244,241,.99));
 box-shadow:inset 0 3px 0 rgba(255,255,255,.95),inset 0 -2px 0 rgba(60,76,68,.18),inset 0 0 0 2px rgba(255,255,255,.7),0 12px 28px rgba(30,36,40,.12),0 2px 4px rgba(30,36,40,.08)}
.sbar{margin:16px 32px 0;padding:20px 24px;border-radius:40px;display:flex;align-items:center;gap:20px;background:var(--qhl),var(--qtg);backdrop-filter:blur(20px) saturate(1.4);-webkit-backdrop-filter:blur(20px) saturate(1.4);box-shadow:inset 0 2px 0 rgba(255,255,255,.85),inset 0 0 0 2px rgba(255,255,255,.4),0 12px 36px rgba(66,146,150,.14);font-size:28px;line-height:1.4;color:#25272A;position:relative}
.sbar.in{margin:16px 0 16px}
.sbar.fail{background:var(--qhl),var(--qwg);box-shadow:inset 0 2px 0 #fff,0 12px 36px rgba(60,66,72,.10);flex-wrap:wrap}
.sbar .sth{width:88px;height:88px;border-radius:24px;position:relative;overflow:hidden;flex-shrink:0;display:flex;align-items:center;justify-content:center}
.sbar .sth.ph{background:linear-gradient(150deg,#9A9588,#6F6B60);box-shadow:inset 0 0 0 2px rgba(255,255,255,.9),0 8px 20px rgba(30,36,40,.22)}
.sbar .sth.ph .sh{position:absolute;left:14px;top:10px;width:60px;height:70px;background:linear-gradient(170deg,#FCF9F1,#E8E2D2);transform:rotate(-5deg);border-radius:4px;box-shadow:0 2px 6px rgba(0,0,0,.30)}
.sbar .sth.ph .sh b{position:absolute;left:7px;height:3px;border-radius:2px;background:rgba(40,46,52,.58)}
.sbar .sth.ph::after{content:'';position:absolute;left:0;top:0;right:0;bottom:0;border-radius:inherit;background:linear-gradient(135deg,rgba(255,255,255,.38),rgba(255,255,255,0) 46%);pointer-events:none}
.sbar .sth.ic{background:var(--qhl),var(--qtg);color:#1F5A5C;box-shadow:inset 0 2px 0 rgba(255,255,255,.85),inset 0 0 0 2px rgba(255,255,255,.45),0 8px 20px rgba(66,146,150,.18)}
.sbar .sth.ic.fail{background:var(--qhl),var(--qam);color:#7A5A1E;box-shadow:inset 0 2px 0 rgba(255,255,255,.85),inset 0 0 0 2px rgba(255,255,255,.45),0 8px 20px rgba(176,136,58,.20)}
.sbar .sth svg{display:block}
.sbar .sbm{flex:1;min-width:0}.sbar .s1{font-size:28px;font-weight:600}.sbar .s2{font-size:24px;color:#43464A;margin-top:6px}
.sbar .sx{font-size:26px;color:#1F5A5C;font-weight:600;padding:16px 8px;flex-shrink:0}
.sbar .sbr{height:8px;border-radius:4px;background:rgba(66,146,150,.18);margin-top:14px;overflow:hidden}.sbar .sbr i{display:block;width:46%;height:100%;background:linear-gradient(90deg,rgba(66,146,150,.30),rgba(66,146,150,.45));border-radius:4px}
.sbar .pl{display:flex;gap:12px;margin-top:10px;flex-wrap:wrap}
.sbar .acts{display:flex;gap:20px;width:100%;margin-top:4px}
.entry{display:flex;gap:20px;margin:16px 32px 0}.entry.in{margin:16px 0 0}.entry .bt{flex:1}
.skl{background:linear-gradient(90deg,rgba(92,170,172,.14),rgba(92,170,172,.38),rgba(92,170,172,.14))!important;border-radius:20px!important;height:44px!important;width:46%!important;min-height:0!important;color:transparent!important;flex:none!important}
.skl::placeholder{color:transparent!important}
.sin.skl,.sinw.skl{width:160px!important}
.wsc{background:var(--qhl),var(--qtg)!important;box-shadow:inset 0 2px 0 rgba(255,255,255,.8),0 8px 24px rgba(66,146,150,.12)!important}
</style>'''
PRE = r'''<script>
function Q(s,r){return (r||document).querySelector(s)}function QA(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))}
function inp(f){return Q("input",f)}
function rtag(f,cls,txt){f.style.position="relative";var s=document.createElement("span");s.className="rtag "+cls;s.textContent=txt;s.setAttribute("data-new","1");f.appendChild(s)}
function itag(line,cls,txt){var s=document.createElement("span");s.className="itag "+cls;s.textContent=txt;s.setAttribute("data-new","1");var k=Q(".k",line);k.parentNode.insertBefore(s,k.nextSibling)}
function fill(f,cls){f.style.position="relative";f.style.isolation="isolate";var b=document.createElement("i");b.className="tfill "+cls;b.setAttribute("data-new","1");f.insertBefore(b,f.firstChild)}
function tint(f,cls,txt,inline){f.classList.add("t-"+cls);if(cls==="low"||cls==="edit")fill(f,cls);if(txt){if(inline)itag(f,cls,txt);else rtag(f,cls,txt)}}
function skl(f){var i=inp(f);if(i){i.value="";i.placeholder="";i.classList.add("skl")}else{var v=Q(".v",f);if(v)v.classList.add("skl")}}
function clr(f){var i=inp(f);if(i)i.value=""}
function mk(html,cls){var d=document.createElement("div");d.className=cls;d.setAttribute("data-new","1");d.innerHTML=html;return d}
var PLb='<span class="pill ai">已识别 @A@</span>';
function pills(a,l,e,m){return '<div class="pl">'+(a!=null?'<span class="pill ai">已识别 '+a+'</span>':'')+(l?'<span class="pill low">待核对 '+l+'</span>':'')+(e?'<span class="pill edit">已改 '+e+'</span>':'')+(m?'<span class="pill miss">未识别 '+m+'</span>':'')+'</div>'}
var ICO='<svg width="44" height="44" viewBox="0 0 44 44" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6h14l8 8v22a2 2 0 0 1-2 2H12a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"/><path d="M26 6v8h8"/><path d="M16 23h12M16 30h12"/></svg>';
var PH='<div class="sth ph"><div class="sh"><b style="top:8px;width:26px"></b><b style="top:18px;width:44px"></b><b style="top:26px;width:38px"></b><b style="top:34px;width:44px"></b><b style="top:42px;width:30px"></b><b style="top:50px;width:40px"></b></div></div>';
function thumb(k){return k==="ph"?PH:'<div class="sth ic'+(k==="fail"?' fail':'')+'">'+ICO+'</div>'}
function sb(t1,t2,x,cls,extra,k){return mk(thumb(k||"ph")+'<div class="sbm"><div class="s1">'+t1+'</div>'+(t2||'')+(extra||'')+'</div>'+(x?'<div class="sx">'+x+'</div>':''),"sbar "+(cls||""))}
function addTop(el){var p=Q(".page");p.insertBefore(el,p.firstChild)}
var ADD={plate:function(){return Q(".fplate")},tk:function(){return Q(".f-ticket")},pt:function(){return Q(".f-party")},dr:function(){return Q(".f-driver")},
 sp:function(i){return QA(".card.item")[i].querySelector(".f-spec .field")},pc:function(i){return QA(".card.item")[i].querySelector(".f-pc")},wt:function(i){return QA(".card.item")[i].querySelector(".f-wt")}};
</script>'''
def js(body): return '<script>(function(){%s})()</script>' % body
SCN = {}
# ---- 入库登记页（pages/add） ----
SCN['a1'] = ('addf_a', js('''var e=mk('<div class="bt m">拍照识别</div><div class="bt s">相册</div>',"entry");addTop(e);'''))
SCN['a9'] = ('addf_a', js('''addTop(sb("识别中",null,'取消','in','<div class="sbr"><i></i></div>','rec'));
[ADD.plate(),ADD.tk(),ADD.pc(0),ADD.wt(0),ADD.pc(1),ADD.wt(1)].forEach(function(f){skl(f)});'''))
SCN['a10'] = ('addf_a', js('''addTop(sb("已回填",pills(5,4),"重拍","in"));
[ADD.plate(),ADD.tk(),ADD.pt()].forEach(function(f){tint(f,"ai","识别")});[0,1].forEach(function(i){tint(ADD.sp(i),"ai","识别")});
[0,1].forEach(function(i){tint(ADD.pc(i),"low","待核对");tint(ADD.wt(i),"low","待核对")});'''))
SCN['a5'] = ('addf_b', js('''addTop(sb("已回填",pills(5,3,1),"重拍","in"));
[ADD.plate(),ADD.tk(),ADD.pt()].forEach(function(f){tint(f,"ai","识别")});[0,1].forEach(function(i){tint(ADD.sp(i),"ai","识别")});
tint(ADD.pc(0),"low","待核对");tint(ADD.pc(1),"low","待核对");tint(ADD.wt(0),"edit","识别 12.480");tint(ADD.wt(1),"low","待核对");'''))
SCN['a11'] = ('addf_a', js('''addTop(mk(thumb("fail")+'<div class="sbm"><div class="s1">只认出车牌</div></div><div class="acts"><div class="bt s">重拍</div><div class="bt s">手工填写</div></div>',"sbar fail in"));
tint(ADD.plate(),"ai","识别");tint(ADD.tk(),"miss","看不清");clr(ADD.tk());
[0,1].forEach(function(i){clr(ADD.pc(i));clr(ADD.wt(i));tint(ADD.pc(i),"miss","未识别");tint(ADD.wt(i),"miss","未识别")});
QA(".ihm-value").forEach(function(v){var u=Q(".ihm-unit",v);var n=v.firstChild;n.nodeValue="—";if(u)u.style.display="none"});
var sn=Q(".smn");if(sn)sn.textContent="—";'''))
# ---- 出库详情页（pages/detail 出库单卡） ----
def detail_lines(): return 'var L=QA(".card .line");var W=Q(".wbscan");var NO=Q("input.sin",W.parentNode).parentNode;var SP=QA(".sinw")[0].parentNode;var TT=QA(".card .line").filter(function(l){var k=Q(".k",l);return k&&k.textContent.indexOf("实发合计")>=0})[0];'
SCN['d6'] = ('detail', js('''Q(".wbscan").classList.add("wsc");'''))
SCN['d2'] = ('detail', js(detail_lines()+'''W.parentNode.insertBefore(sb("识别中",null,'取消',"in",'<div class="sbr"><i></i></div>','rec'),W.nextSibling);
skl(NO);skl(SP);var tv=Q(".v",TT);tv.classList.add("skl");'''))
SCN['d3'] = ('detail', js(detail_lines()+'''W.parentNode.insertBefore(sb("已回填",pills(1,1),"重拍","in"),W.nextSibling);
NO.classList.add("rowt");SP.classList.add("rowt");tint(NO,"ai","识别",1);tint(SP,"low","待核对",1);'''))
SCN['d4'] = ('detailtip', js(detail_lines()+'''W.parentNode.insertBefore(mk(thumb("fail")+'<div class="sbm"><div class="s1">只认出车牌</div></div><div class="acts"><div class="bt s">重拍</div><div class="bt s">手工填写</div></div>',"sbar fail in"),W.nextSibling);
clr(NO);clr(SP);NO.classList.add("rowt");SP.classList.add("rowt");tint(NO,"miss","看不清",1);tint(SP,"miss","未识别",1);Q(".v",TT).textContent="—";'''))
SCN['i7'] = ('inv2', js('''var P=Q(".pick");var e=mk('<div class="bt m">拍照识别</div><div class="bt s">相册</div>',"entry in");P.parentNode.insertBefore(e,P.nextSibling);
var b=sb("已回填",null,"重拍","in");b.querySelector(".s1").insertAdjacentHTML("afterend",pills(1,2));e.parentNode.insertBefore(b,e.nextSibling);
var hs=QA(".hs");hs[2].classList.add("t-low");fill(hs[2],"low");var hl=Q(".hsl",hs[2]);hl.style.cssText="display:flex;align-items:center;justify-content:center;gap:8px";var tt=document.createElement("span");tt.className="itag low";tt.textContent="待核对";tt.style.margin="0";tt.style.fontSize="18px";tt.style.padding="5px 10px";tt.setAttribute("data-new","1");hl.appendChild(tt);
var ir=Q(".irow");tint(Q(".il",ir),"ai","识别");var ia=Q(".iamt",ir);ia.classList.add("t-low");fill(ia,"low");ia.style.cssText+=";display:flex;align-items:center;padding:8px 16px";var t2=document.createElement("span");t2.className="itag low";t2.textContent="待核对";t2.style.margin="0 12px 0 0";t2.setAttribute("data-new","1");ia.insertBefore(t2,ia.firstChild.nextSibling);'''))
# 核对弹层（pages/detail 加 components/ai-confirm）
SCN['c3'] = ('cf', js('''var R=QA(".acf-row");function t(row,cls,txt){row.classList.add("t-"+cls);if(cls==="low"||cls==="edit")fill(row,cls);var s=document.createElement("span");s.className="itag "+cls;s.textContent=txt;s.setAttribute("data-new","1");var k=Q(".acf-k",row);k.parentNode.insertBefore(s,k.nextSibling)}
t(R[1],"ai","识别");t(R[2],"low","待核对");'''))

def build(key, w=750):
    base, body = SCN[key]
    h = io.open(R + base + '.html', encoding='utf-8').read()
    fn = A + key + ('_%d' % w if w != 750 else '') + '.html'
    io.open(fn, 'w', encoding='utf-8').write(h + CSS + PRE + body)
    return fn
