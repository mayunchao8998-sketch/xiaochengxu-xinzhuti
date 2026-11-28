// d5170 · 落地B1 aiask：失败行编号在前重试在后同行；回底钮中性玻璃
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs=require('fs'),path=require('path');
const W=fs.readFileSync(path.join(__dirname,'..','miniprogram/pages/aiask/index.wxml'),'utf8');
const S=fs.readFileSync(path.join(__dirname,'..','miniprogram/pages/aiask/index.wxss'),'utf8');
let bad=0,n=0;const ok=(c,m)=>{n++;console.log((c?'  ✅ ':'  ❌ ')+m);if(!c)bad++;};
const blk=t=>{const i=t.indexOf('class="errln"');return i<0?'':t.slice(i,t.indexOf('</view>\n',t.indexOf('class="rt"',i))+8);};
const ordOk=t=>{const b=blk(t);const e=b.indexOf('qb-eid'),r=b.indexOf('class="rt"'),c=b.indexOf('class="cpl"');return e>0&&r>e&&c>e;};
ok(ordOk(W),'wxml：.errln 内编号 .qb-eid 在重试 .rt／.cpl 之前');
const sw=W.replace(/(class="errln"[\s\S]*?)(\s*<view class="qb-eid"[^\n]*)(\n\s*<view class="cpl"[^\n]*)(\n\s*<text class="rt"[^\n]*)/,'$1$3$4$2');
ok(sw!==W&&!ordOk(sw),'反证：编号挪到重试后必红');
ok(!/class="cdre"/.test(W),'限流重试不再另起一行（无 .cdre）');
ok(/\.errln\{[^}]*display:flex[^}]*flex-wrap:nowrap/.test(S),'wxss：.errln 单行不换行');
const tp=t=>/\.page\.v8:not\(\.incog\) \.toend\{ background:linear-gradient\(158deg,rgba\(255,255,255,/.test(t);
ok(tp(S),'回底钮：非无痕为中性白玻璃，不再青瓷染色');
ok(!tp(S.replace('.page.v8:not(.incog) .toend{ background:linear-gradient(158deg,rgba(255,255,255,','.x{ background:linear-gradient(158deg,rgba(92,170,172,')),'反证：改回青瓷必红');
ok(/\.toend\{ position:fixed; right:32rpx;/.test(S),'回底钮位置仍问066：右侧页边 32rpx');
console.log(bad?'\n❌ d5170 '+bad+' 项不对':'\n✅ d5170 全部通过（'+n+' 项）');process.exit(bad?1:0);
