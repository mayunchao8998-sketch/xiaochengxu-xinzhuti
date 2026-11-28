import io
import sys
f='/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/p078/real/%s.html'%sys.argv[1]
h=io.open(f,encoding='utf-8').read()
js='''<script>(function(){var w=document.querySelector(".wbscan");if(!w)return;var c=w;while(c&&!/(^| )card( |$)/.test((c.className||"").toString()))c=c.parentElement;
var q=c;while(q&&q!==document.body){Array.prototype.slice.call(q.parentElement.children).forEach(function(e){if(e!==q&&e.tagName!=="STYLE"&&e.tagName!=="SCRIPT")e.style.display="none"});q=q.parentElement}
Array.prototype.slice.call(c.querySelectorAll("*")).forEach(function(e){if(e.children.length<3&&/示例/.test(e.textContent)&&!e.contains(w)){var p=e;while(p.parentElement&&p.parentElement!==c&&p.parentElement.children.length<2)p=p.parentElement;if(!p.contains(w))p.style.display="none"}})})()</script></body>'''
h=(h+js.replace('</body>','')) if 'querySelector(".wbscan")' not in h else h
io.open(f,'w',encoding='utf-8').write(h)
