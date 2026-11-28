(function(){
var TAP='.t,.sg3 div,.acts2 span,.hp span,.hp2,.src,.sw,.eye2,.mem .x,.hd3 .bk,.cap2,.gobtn,.st4,.say2,.w,.sc2,.rc,.fu span,.dis span,.chk span,.op,.pb div,.plan .b div,.hrow2,.q4>div,.ibar .snap,.ibar .vc,.ibar .pl,.stop,.go,.dg2 .bs div';
var res=[];
document.querySelectorAll('.ph').forEach(function(ph,fi){
 var cap=(ph.closest('.cw')||{}).querySelector?ph.closest('.cw').querySelector('.cp').textContent:'';
 var fr=ph.getBoundingClientRect();
 function R(el){var r=el.getBoundingClientRect();return {l:r.left-fr.left,t:r.top-fr.top,r:r.right-fr.left,b:r.bottom-fr.top,w:r.width,h:r.height}}
 function d(el){return el.tagName.toLowerCase()+(el.className&&typeof el.className=='string'?'.'+el.className.trim().split(/\s+/).join('.'):'')}
 var F={frame:cap,lite:ph.classList.contains('lite'),non4:[],hot:[],overlap:[],cards:[],gaps:[],inset:[],safe:[],font:[],rows:[],cap:[]};
 var els=ph.querySelectorAll('*');
 // 1 non-4
 els.forEach(function(el){
  if(el.closest('svg')||el.classList.contains('hb')||el.classList.contains('cap0')||el.closest('.cap0'))return;
  var cs=getComputedStyle(el);
  ['paddingTop','paddingRight','paddingBottom','paddingLeft','marginTop','marginRight','marginBottom','marginLeft','rowGap','columnGap'].forEach(function(p){
   var v=parseFloat(cs[p]);if(isNaN(v)||v===0)return;
   if(/margin(Left|Right)/.test(p)&&Math.abs(v)>60)return; // auto
   if(Math.abs(v/4-Math.round(v/4))>0.01)F.non4.push([d(el),p,v]);
  });
 });
 // 2 hot
 var taps=[];
 ph.querySelectorAll(TAP).forEach(function(el){
  var r=R(el);if(r.w===0||r.h===0)return;
  var a=getComputedStyle(el,'::after');var hw=r.w,hh=r.h,cx=(r.l+r.r)/2,cy=(r.t+r.b)/2;
  if(a&&a.content!=='none'&&a.position==='absolute'){var pw=parseFloat(a.width),ph_=parseFloat(a.height);if(!isNaN(pw))hw=pw;if(!isNaN(ph_))hh=ph_}
  taps.push({el:el,n:d(el),hot:{l:cx-hw/2,r:cx+hw/2,t:cy-hh/2,b:cy+hh/2},w:hw,h:hh,vis:r});
  if(hw<43.99||hh<43.99)F.hot.push([d(el),+hw.toFixed(1),+hh.toFixed(1)]);
 });
 for(var i=0;i<taps.length;i++)for(var j=i+1;j<taps.length;j++){
  var a=taps[i],b=taps[j];
  if(a.el.contains(b.el)||b.el.contains(a.el))continue;
  var ox=Math.min(a.hot.r,b.hot.r)-Math.max(a.hot.l,b.hot.l),oy=Math.min(a.hot.b,b.hot.b)-Math.max(a.hot.t,b.hot.t);
  if(ox>1&&oy>1)F.overlap.push([a.n,b.n,+ox.toFixed(1),+oy.toFixed(1)]);
 }
 // visual gaps between adjacent tappables (<8)
 for(var i=0;i<taps.length;i++)for(var j=i+1;j<taps.length;j++){
  var a=taps[i].vis,b=taps[j].vis;if(taps[i].el.contains(taps[j].el)||taps[j].el.contains(taps[i].el))continue;
  var gx=Math.max(a.l,b.l)-Math.min(a.r,b.r),gy=Math.max(a.t,b.t)-Math.min(a.b,b.b);
  var g=Math.max(gx,gy); if((gx<0&&gy<0))continue;
  // only truly adjacent: overlap on the other axis
  var ox=Math.min(a.r,b.r)-Math.max(a.l,b.l),oy=Math.min(a.b,b.b)-Math.max(a.t,b.t);
  if((gx>=0&&oy>0&&gx<7.99)||(gy>=0&&ox>0&&gy<7.99)){
    var nm=taps[i].n+'|'+taps[j].n; if(!/sc2|sg3/.test(nm))F.gaps.push([taps[i].n,taps[j].n,+Math.max(gx,gy).toFixed(1)]);}
 }
 // 4 cards left edges
 Array.prototype.forEach.call(ph.children,function(c){
  var cl=c.className||'';
  if(/^(g|tc|gr|caps|stk2|wg|say2|big|sec2|gh2|hp)\b|\bg\b/.test(cl)&&!/ibar|sheet3|scrim|dg2/.test(cl)){var r=R(c);F.cards.push([d(c),+r.l.toFixed(1),+(375-r.r).toFixed(1),+r.t.toFixed(1)]);}
 });
 // 5 vertical gap between consecutive card siblings
 var ch=Array.prototype.filter.call(ph.children,function(c){return /\bg\b|\btc\b|\bcaps\b|\bstk2\b|\bwg\b/.test(c.className||'')&&!/scrim|sheet3|dg2|ibar/.test(c.className)});
 for(var i=1;i<ch.length;i++){var a=R(ch[i-1]),b=R(ch[i]);var g=b.t-a.b;if(g>0&&Math.abs(g/4-Math.round(g/4))>0.01)F.gaps.push(['siblingY',d(ch[i-1])+'>'+d(ch[i]),+g.toFixed(2)]);}
 // 6 text inset in cards
 ph.querySelectorAll('.g,.sc2,.w,.sheet3,.tc').forEach(function(card){
  var cr=R(card),minL=1e9,minR=1e9;
  var tw=document.createTreeWalker(card,NodeFilter.SHOW_TEXT);var n;
  while(n=tw.nextNode()){if(!n.textContent.trim())continue;if(n.parentElement.closest('.rw.bad'))continue;
   var rg=document.createRange();rg.selectNodeContents(n);var rs=rg.getClientRects();
   for(var k=0;k<rs.length;k++){var rr=rs[k];if(rr.width==0)continue;var l=rr.left-fr.left-cr.l,r=cr.r-(rr.right-fr.left);
    // skip texts that are inside their own sub-card (nested .g)
    var inner=n.parentElement.closest('.g,.sc2,.w,.sheet3,.tc');if(inner!==card)continue;
    minL=Math.min(minL,l);minR=Math.min(minR,r);}
  }
  if(minL<1e8&&(minL<15.5||minR<15.5))F.inset.push([d(card),+minL.toFixed(1),+minR.toFixed(1)]);
 });
 // 7 safe areas
 var cp=R(ph.querySelector('.cap0'));
 els.forEach(function(el){
  if(el.closest('.cap0')||el.closest('.sb')||el.classList.contains('cap0')||el.closest('svg'))return;
  var cls=el.className||'';if(typeof cls!='string')cls='';
  var r=R(el);if(r.w===0)return;
  if(/scrim|edge|hb|orb|sheet3|dev|docv|glow/.test(cls))return;
  if(el.closest('.orb'))return;
  if(el.closest('.tp')&&!el.matches('.tp')){ // topbar items vs capsule
    var gx=r.l-cp.r; var gx2=cp.l-r.r; if(gx2<8&&r.t<cp.b+8&&r.b>cp.t-8&&r.r>cp.l-8)F.safe.push(['capsule',d(el),+gx2.toFixed(1)]);
  }
  if(/\b(ibar|q4|foot|pb)\b/.test(cls)&&r.b>812-34+0.5)F.safe.push(['home',d(el),+(812-r.b).toFixed(1)]);
  if(el.closest('.sheet3')&&!el.matches('.sheet3')&&r.b>812-34+0.5)F.safe.push(['home',d(el),+(812-r.b).toFixed(1)]);
  if(r.t<54&&!el.closest('.sb')&&r.h>0&&!/ph/.test(cls))F.safe.push(['status',d(el),+r.t.toFixed(1)]);
 });
 var tpb=ph.querySelector('.tp,.hd3');if(tpb){var r=R(tpb);F.cap.push(['navbar top/height',+r.t.toFixed(1),+r.h.toFixed(1)]);}
 F.cap.push(['capsule',+cp.l.toFixed(1),+cp.t.toFixed(1),+cp.w.toFixed(1),+cp.h.toFixed(1),'rightGap',+(375-cp.r).toFixed(1)]);
 // 8 font
 var seen={};
 els.forEach(function(el){
  if(el.closest('svg'))return;var own=false;for(var c=el.firstChild;c;c=c.nextSibling)if(c.nodeType==3&&c.textContent.trim())own=true;if(!own)return;
  var cs=getComputedStyle(el);var fs=parseFloat(cs.fontSize),lh=parseFloat(cs.lineHeight);
  if(fs<11)F.font.push(['size<11',d(el),fs]);
  if(!isNaN(lh)){var q=lh/fs;if(q<1.29||q>1.41)F.font.push(['lh',d(el),+q.toFixed(2)]);}
 });
 // 9 rows
 ph.querySelectorAll('.rw,.hrow2,.mem,.tbl .r,.op,.cap2').forEach(function(el){var r=R(el);if(r.h<43.99)F.rows.push([d(el),+r.h.toFixed(1)]);});
 res.push(F);
});
var pre=document.createElement('pre');pre.id='audit';pre.textContent=JSON.stringify(res);document.body.appendChild(pre);
})();
