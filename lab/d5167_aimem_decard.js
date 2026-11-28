// d5167 · 落地清单共病③ 问267 去卡：aimem 四页 .mg/.list 平面、图标裸线、标签纯文字（问282 点名的 aiexam/aigrant 页不在此列）
const fs=require('fs'),path=require('path');
const rd=f=>fs.readFileSync(path.join(__dirname,'..','miniprogram','pages','aimem',f),'utf8');
let bad=0,n=0;const ok=(c,m)=>{n++;console.log((c?'  ✅ ':'  ❌ ')+m);if(!c)bad++;};
const rule=(s,sel)=>(s.split('\n').filter(l=>l.indexOf(sel+'{')===0)[0]||'');
const flat=r=>r&&!/background:|border:|box-shadow|backdrop-filter|border-radius/.test(r);
const T=[['index.wxss','.list'],['index.wxss','.mg'],['gate.wxss','.mg'],['pref.wxss','.mg'],['remind.wxss','.list']];
const chk=(src)=>T.map(([f,s])=>flat(rule(src[f],s)));
const S={};['index','gate','pref','remind'].forEach(k=>S[k+'.wxss']=rd(k+'.wxss'));
chk(S).forEach((v,i)=>ok(v,T[i].join(' ')+' 平面无底无框无影'));
ok(!/^\.lite \.(mg|list)\{/m.test(S['index.wxss']+S['gate.wxss']+S['pref.wxss']+S['remind.wxss']),'lite 降级帧不把卡加回来');
ok(!/\.ric\{[^}]*(background-color|box-shadow)/.test(S['index.wxss']),'.ric 图标裸线');
ok(!/\.tg\.c[zwg]\{[^}]*(background|box-shadow)/.test(S['index.wxss']+S['gate.wxss']),'.tg 标签纯文字');
console.log('\n══ 反证 ══');
T.forEach(([f,s],i)=>{const m=Object.assign({},S);m[f]=S[f].replace(s+'{',s+'{border-radius:44rpx;background:#fff;');ok(m[f]!==S[f]&&!chk(m)[i],s+'('+f+') 加回卡样式必红');});
console.log(bad?'\n❌ d5167 '+bad+' 项不对':'\n✅ d5167 全部通过（'+n+' 项）');process.exit(bad?1:0);
