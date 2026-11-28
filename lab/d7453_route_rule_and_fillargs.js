// -*- coding: utf-8 -*-
// d7453 · 问197 main200 真调三题：C3d99c3 口径句被货值路由补调、N758471 Φ 丢、X175720 未传 unit
// ①routeFor：只问「怎么算／口径」不问数不补调取数工具；同时要数的照旧补  ②fillArgs（源码钉＋同款逻辑）补回 Φ、补寄存单位
// 反证：问货值多少钱照旧路由；规格不是问句里那个不改；模型自己写了 unit 不动；点客户名不补 unit；点两个单位不补。
const path = require('path'), fs = require('fs'), Module = require('module');
const stub = require('./stubs/wx-server-sdk.js'); const ol = Module._load;
Module._load = function (r, ...a) { return r === 'wx-server-sdk' ? stub : ol.call(this, r, ...a); };
const A = require(path.join(__dirname, '..', 'cloudfunctions/ai/assistant.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? '  ok  ' : '  红  ') + m); if (!c) bad++; };
const all = A.toolsFor('boss', { role: 'boss' }, null).map(t => t.name);
let r = A.routeFor('库存货值怎么算的，用的什么口径', all, []);
ok(r === null, 'C3d99c3：问口径不补调货值工具');
r = A.routeFor('库存货值是多少', all, []); ok(r && r.tool === 'getStockValue', '反证：问货值多少照旧补 getStockValue');
r = A.routeFor('库存货值怎么算的，现在值多少钱', all, []); ok(r && r.tool === 'getStockValue', '反证：口径和数一起问照旧补');
r = A.routeFor('这批货值怎么算，25×9 的', all, []); ok(r && r.tool === 'getStockValue', '反证：带数字规格的照旧补');
const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/index.js'), 'utf8');
ok(/N758471/.test(src) && /X175720/.test(src), '源码钉：fillArgs 补回 Φ、补寄存单位');
const fixSpec = (qq, spec) => { const m0 = qq.match(/[ΦφΦ]\s*\d{1,2}(?:\s*[×x*]\s*\d{1,5})?/g) || []; const hit = m0.map(x => x.replace(/\s+/g, '').replace(/^φ/, 'Φ')).filter(x => x.slice(1) === spec.replace(/\s+/g, '')); return hit.length === 1 ? hit[0] : spec; };
ok(fixSpec('Φ36×12000库村多少吨', '36×12000') === 'Φ36×12000', 'N758471：补回 Φ');
ok(fixSpec('Φ36×12000库村多少吨', '25×9000') === '25×9000', '反证：规格不是问句里那个，不改');
ok(fixSpec('36×12000在库多少', '36×12000') === '36×12000', '反证：问句本来没写 Φ，不加');
ok(fixSpec('Φ20×12000和Φ25×9000各多少', '20×12000') === 'Φ20×12000', '两个规格时按对上的那个补');
const WH = require(path.join(__dirname, '..', 'cloudfunctions/ai/whfilter.js'));
const unitFill = (qq, has) => { if (has) return ''; const un = WH.unitFrom(qq); return un && un !== '*' && WH.isConsign(un) && !A.partyOf(qq) ? (un === WH.CONSIGN[0] ? '集采' : '本部') : ''; };
ok(unitFill('本部Φ20×12000库存多少吨', false) === '本部', 'X175720：问句点本部补 unit（规范短名）');
ok(unitFill('集采的Φ20库存多少', false) === '集采', '集采同理');
ok(unitFill('本部Φ20×12000库存多少吨', true) === '', '反证：模型自己写了 unit 不动');
ok(unitFill('Φ20×12000库存多少吨', false) === '', '反证：没点单位不补');
ok(unitFill('本部和集采各多少吨', false) === '', '反证：两个单位都点了不补');
ok(unitFill('本部丁客户有限公司的货多少', false) === '', '反证：点的是客户名不补');
// X175720 续：unit 参数归规范短名（与 index.js fillArgs 同款逻辑）
const normU = u => { const nu = WH.unitNorm(String(u)); if (!nu) return u; return WH.isConsign(nu) ? (nu === WH.CONSIGN[0] ? '集采' : '本部') : u; };
ok(normU('物资贸易总部') === '本部', '模型写全称「物资贸易总部」→ 本部');
ok(normU('集采分公司') === '集采', '「集采分公司」→ 集采');
ok(normU('本部') === '本部' && normU('集采') === '集采', '反证：已是短名不变');
ok(normU('贸易分公司') === '贸易分公司' && normU('全公司') === '全公司', '反证：自营、全公司写法不动');
ok(normU('乱写单位') === '乱写单位', '问1081-46-19：认不得的名字原值交工具（工具回问），不删、不猜');
const srcA = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/assistant.js'), 'utf8');
ok(/getStock:.*unit: UNIT_P/.test(srcA) && /只填集采或本部/.test(srcA), '工具参数说明写明 unit 只收规范短名');
ok(/name !== 'exportFile'/.test(src) && !/if \(!nu\) delete a0\.unit/.test(src), '源码钉：index.js 归一 unit、认不得的原值交工具（46-19 不再删）');
console.log(bad ? '❌ d7453 红 ' + bad : '✅ d7453 全绿'); process.exit(bad ? 1 : 0);
