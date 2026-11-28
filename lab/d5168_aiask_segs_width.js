// d5168 · 落地清单裁定追加：问AI 顶栏 .segs 有宽度（三段不再压成 0 宽重叠）
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs=require('fs'),path=require('path');
const S=fs.readFileSync(path.join(__dirname,'..','miniprogram/pages/aiask/index.wxss'),'utf8');
let bad=0,n=0;const ok=(c,m)=>{n++;console.log((c?'  ✅ ':'  ❌ ')+m);if(!c)bad++;};
const pred=t=>/\.nav \.segs\{[^}]*flex:1 1 0[^}]*min-width:0/.test(t);
ok(pred(S),'.nav .segs 占满余宽且 min-width:0');
const m=S.replace('.nav .segs{ flex:1 1 0;','.nav .segs{ flex:0 1 auto;');ok(m!==S&&!pred(m),'反证：去掉 flex:1 1 0 必红');
console.log(bad?'\n❌ d5168 '+bad+' 项不对':'\n✅ d5168 全部通过（'+n+' 项）');process.exit(bad?1:0);
