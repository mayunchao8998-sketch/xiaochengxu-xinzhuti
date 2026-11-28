const assert=require('assert'),fs=require('fs');const {mkPage}=require('./mpload');
const c=mkPage('pages/pickup-tool/exportsign/index.js',{call:async()=>null});
assert.strictEqual(c.properties.receipt.value,false,'默认旧宿主不改');assert.strictEqual(c.properties.lite.value,false);
const w=fs.readFileSync(require('path').join(__dirname,'..','miniprogram/pages/pickup-tool/exportsign/index.wxml'),'utf8');assert(w.includes('wx:if="{{receipt}}"'));assert(w.includes('class="receipt-seal"'));assert(w.includes('wx:if="{{!receipt}}"'));
// 2026-10-10 Pa 路（Codex 0003 二-9，P109）：深色回执卡无批准原文，提货导出改回画布单据轮廓（按 10-05 批准图）；receipt 分支保留、默认 false
const p=fs.readFileSync(require('path').join(__dirname,'..','miniprogram/pages/planexport/index.wxml'),'utf8');assert(p.includes('<exportsign id="es" lite="{{lite}}"'));assert(!/<exportsign[^>]*receipt=/.test(p));
console.log('d1079 receipt 分支保留、默认不变；提货导出走画布单据轮廓');
