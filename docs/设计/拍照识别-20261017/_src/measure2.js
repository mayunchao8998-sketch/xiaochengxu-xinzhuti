(function(){
function vis(e){var p=e;while(p&&p!==document.documentElement){var cs=getComputedStyle(p);if(cs.display==='none'||cs.visibility==='hidden'||cs.opacity==='0')return false;p=p.parentElement}return true}
function go(){
 var out={tOv:0,tOvL:[],tOcc:0,tOccL:[],bOcc:0,bOccL:[],tint:[],maxBlock:0,maxBlockL:'',nTint:0,btn:[],btnMin:null};
 var items=[];
 var tw=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);var n;
 while((n=tw.nextNode())){var s=n.nodeValue.replace(/\s+/g,' ').trim();if(!s)continue;var pe=n.parentElement;if(!pe||pe.tagName==='SCRIPT'||pe.tagName==='STYLE'||pe.id==='__m'||pe.id==='__m2')continue;if(!vis(pe))continue;
  var rg=document.createRange();rg.selectNodeContents(n);var rs=rg.getClientRects();for(var i=0;i<rs.length;i++){var r=rs[i];if(r.width>1&&r.height>1){var fs=parseFloat(getComputedStyle(pe).fontSize)||16;var hh=Math.min(r.height,fs*1.05);var cy0=(r.top+r.bottom)/2;items.push({l:r.left,t:cy0-hh/2,r:r.right,b:cy0+hh/2,el:pe,txt:s,node:n})}}}
 document.querySelectorAll('input,textarea').forEach(function(e){if(!vis(e))return;var r=e.getBoundingClientRect();if(r.width<2||r.height<2)return;var v=e.value||e.placeholder||'';if(!v)return;var cs=getComputedStyle(e);
  var sp=document.createElement('span');sp.style.cssText='position:absolute;visibility:hidden;white-space:pre;font:'+cs.font;sp.textContent=v;document.body.appendChild(sp);var w=sp.getBoundingClientRect().width;var h=sp.getBoundingClientRect().height;document.body.removeChild(sp);
  var pl=parseFloat(cs.paddingLeft)||0,pr=parseFloat(cs.paddingRight)||0;var l;if(cs.textAlign==='right'||cs.textAlign==='end')l=r.right-pr-w;else if(cs.textAlign==='center')l=r.left+(r.width-w)/2;else l=r.left+pl;
  var cy=(r.top+r.bottom)/2;items.push({l:l,t:cy-h/2,r:l+w,b:cy+h/2,el:e,txt:v,node:e})});
 var SH=document.querySelector('.acf');if(SH){var sr=SH.getBoundingClientRect();items=items.filter(function(it){if(SH.contains(it.el))return true;return !(it.r>sr.left&&it.l<sr.right&&it.b>sr.top&&it.t<sr.bottom)})}
 function nm(e){return (e.className&&e.className.toString?e.className.toString():e.tagName).split(' ').slice(0,2).join('.')}
 for(var i=0;i<items.length;i++){for(var j=i+1;j<items.length;j++){var a=items[i],b=items[j];if(a.node===b.node)continue;var w=Math.min(a.r,b.r)-Math.max(a.l,b.l),h=Math.min(a.b,b.b)-Math.max(a.t,b.t);if(w>1&&h>1&&w*h>6){out.tOv++;if(out.tOvL.length<8)out.tOvL.push(a.txt.slice(0,8)+'|'+nm(a.el)+' x '+b.txt.slice(0,8)+'|'+nm(b.el))}}}
 function fixedAnc(e){var p=e;while(p&&p!==document.body){var ps=getComputedStyle(p).position;if(ps==='fixed'||ps==='sticky')return p;p=p.parentElement}return null}
 items.forEach(function(it){var cx=(it.l+it.r)/2,cy=(it.t+it.b)/2;var h=document.elementFromPoint(cx,cy);if(!h)return;var pe=it.el;if(pe===h||pe.contains(h)||h.contains(pe))return;if(/mask/.test(h.className&&h.className.toString?h.className.toString():''))return;out.tOcc++;if(out.tOccL.length<8)out.tOccL.push(it.txt.slice(0,8)+'|'+nm(pe)+' 被 '+nm(h))});
 var all=document.querySelectorAll('body *');var nodes=[];
 function chroma(c){var m=c.match(/rgba?\(([^)]*)\)/);if(!m)return null;var p=m[1].split(',').map(function(x){return parseFloat(x)});var a=p.length>3?p[3]:1;return {r:p[0],g:p[1],b:p[2],a:a}}
 function hue(c){var mx=Math.max(c.r,c.g,c.b),mn=Math.min(c.r,c.g,c.b),d=mx-mn;if(!d)return -1;var h;if(mx===c.r)h=((c.g-c.b)/d)%6;else if(mx===c.g)h=(c.b-c.r)/d+2;else h=(c.r-c.g)/d+4;h*=60;if(h<0)h+=360;return h}
 function tintOf(e){var cs=getComputedStyle(e);var s=(cs.backgroundImage||'')+' '+(cs.backgroundColor||'');var re=/rgba?\([^)]*\)/g,m;while((m=re.exec(s))){var c=chroma(m[0]);if(!c)continue;var ch=Math.max(c.r,c.g,c.b)-Math.min(c.r,c.g,c.b);if(ch>=28&&c.a>=.14){var h=hue(c);return h<70||h>=330?'暖':h<170?'绿':h<205?'青':h<270?'蓝':'紫'}}return null}
 all.forEach(function(e){if(e.tagName==='SCRIPT'||e.tagName==='STYLE'||!vis(e))return;var r=e.getBoundingClientRect();
  // 元素框被遮挡
  if(r.width>=80&&r.height>=40&&!fixedAnc(e)){var cs=getComputedStyle(e);var hasBg=(cs.backgroundImage!=='none')||(parseFloat((chroma(cs.backgroundColor)||{a:0}).a)>0.3);if(hasBg&&r.width<720){var pts=[[r.left+r.width/2,r.bottom-4],[r.left+r.width/2,r.top+4],[r.left+r.width*0.25,r.bottom-4],[r.left+r.width*0.75,r.bottom-4]];var bad=0;pts.forEach(function(p){var h=document.elementFromPoint(p[0],p[1]);if(!h||e===h||e.contains(h)||h.contains(e))return;if(fixedAnc(h))return;bad++});if(bad>=2){out.bOcc++;if(out.bOccL.length<8)out.bOccL.push(nm(e)+'@'+Math.round(r.top))}}}
  var t=tintOf(e);if(t&&r.width>=80&&r.height>=40&&r.width<720)nodes.push({e:e,t:t,r:r})});
 // 仅保留最外层同色节点
 var keep=nodes.filter(function(a){return !nodes.some(function(b){return b!==a&&b.t===a.t&&b.e.contains(a.e)})});
 out.nTint=keep.length;
 var par=keep.map(function(_,i){return i});function f(x){while(par[x]!==x){par[x]=par[par[x]];x=par[x]}return x}
 for(var i=0;i<keep.length;i++)for(var j=i+1;j<keep.length;j++){var a=keep[i],b=keep[j];if(a.t!==b.t)continue;var A=a.r,B=b.r;var ox=Math.min(A.right,B.right)-Math.max(A.left,B.left),oy=Math.min(A.bottom,B.bottom)-Math.max(A.top,B.top);
  var gx=Math.max(A.left,B.left)-Math.min(A.right,B.right),gy=Math.max(A.top,B.top)-Math.min(A.bottom,B.bottom);
  if((ox>=8&&gy<=12)||(oy>=8&&gx<=12))par[f(i)]=f(j)}
 var cnt={};keep.forEach(function(a,i){var k=f(i);cnt[k]=(cnt[k]||0)+1});
 Object.keys(cnt).forEach(function(k){if(cnt[k]>out.maxBlock){out.maxBlock=cnt[k];out.maxBlockL=keep[k].t}});
 out.tint=keep.map(function(a){return a.t+':'+nm(a.e)+':'+Math.round(a.r.width)+'x'+Math.round(a.r.height)});
 // 按钮文字左右留白
 document.querySelectorAll('button,.bt,.btn,.save,.submit').forEach(function(e){if(!vis(e))return;var r=e.getBoundingClientRect();if(r.width<2)return;var tn=null;for(var i=0;i<e.childNodes.length;i++){if(e.childNodes[i].nodeType===3&&e.childNodes[i].nodeValue.trim())tn=e.childNodes[i]}if(!tn)return;var rg=document.createRange();rg.selectNodeContents(tn);var q=rg.getBoundingClientRect();var L=Math.round((q.left-r.left)*10)/10,R=Math.round((r.right-q.right)*10)/10;var cut=(q.left<r.left-0.5||q.right>r.right+0.5);out.btn.push(tn.nodeValue.trim().slice(0,12)+'|L'+L+'|R'+R+(cut?'|切':''));var m=Math.min(L,R);if(cut)m=-1;if(out.btnMin===null||m<out.btnMin)out.btnMin=m});
 var d=document.createElement('div');d.id='__m2';d.style.display='none';d.textContent=JSON.stringify(out);document.body.appendChild(d)}
if(document.readyState==='complete')setTimeout(go,120);else window.addEventListener('load',function(){setTimeout(go,120)})
})();
