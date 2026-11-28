// -*- coding: utf-8 -*-
// d4852 审核裁定-3：①「未提及」「暂无数据源」是占位，整项不下发（正文小句、数格、表格列、摘要）；
// ②「待核」不逐项挂：未核准项只在第一句点名一次，「已核对」随之不出；记账口径里的「几吨待核」不动。
const fs = require('fs'), path = require('path'), Module = require('module');
const O = require('../cloudfunctions/ai/outfmt1031.js');
const A = require('../cloudfunctions/ai/ansfmt.js');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
// ---- ① 占位词 ----
const p1 = O.sweep({ text: '预付款流入：暂无数据源（还没有登记预付批次）。共 3 车、10.000 吨。', cells: [{ k: '合同到期', v: '未提及' }, { k: '提货（吨）', v: '10.000' }, { k: '预付', v: '暂无数据源' }] }, null);
ok(!/暂无数据源|未提及/.test(JSON.stringify(p1)), '①正文小句、数格里的占位词整项不下发 ' + JSON.stringify(p1).slice(0, 90));
ok(p1.cells.length === 1 && p1.cells[0].k === '提货（吨）', '①有值的数格留着');
ok(/共 3 车/.test(p1.text), '①同一回答里有数的句子留着');
const p2 = O.sweep({ text: '好。', table: [{ 规格: 'A', 预付: '暂无数据源' }, { 规格: 'B', 预付: '未提及' }] }, null);
ok(!/暂无数据源|未提及/.test(JSON.stringify(p2)) && p2.table[0].预付 === '—', '①表格单元格占位词写「—」');
const s1 = A.sumFill('对方：某某钢构\n期间：本月\n提货单数：2\n提货：86.4 吨\n回款：29.808 万元\n结算方式：先款后货', '某某钢构 往来摘要');
ok(!JSON.stringify(s1).includes('未提及') && !s1.kv2.find(x => x.k === '合同到期') && s1.cells.length === 3, '①摘要缺项整项不出（不写未提及）');
ok(O.isMissing('未提及') && O.isMissing('暂无数据源（未登记）') && O.placeholderIn('合同到期未提及'), '①isMissing／placeholderIn 认这两个词');
ok(!O.isMissing('0') && !O.isMissing('无货源方'.slice(0, 0) + '12.000'), '反证：有值不当占位');
// ---- ② 待核 ----
const q1 = O.sweep({ text: '采购入库待核（来源单号对不上）。销售待核（来源单号对不上）。毛利 3.000 万元。', cells: [{ k: '毛利（万元）', v: '待核' }, { k: '销售（吨）', v: '12.000' }], table: [{ 项目: '入库', 吨: '待核' }], verified: true, chk: { ok: 1 } }, null);
const first = String(q1.text).split('。')[0];
ok(/采购入库/.test(first) && /销售/.test(first) && /没核上/.test(first), '②未核准项首句点名一次 ' + first);
ok((JSON.stringify(q1).match(/待核/g) || []).length === 0, '②不再逐项挂「待核」');
ok(q1.verified === false && !q1.chk, '②verified=false，「已核对」不出');
ok(q1.cells.length === 1 && q1.cells[0].v === '12.000' && q1.table[0].吨 === '—', '②核准的数格留着，表格缺值写「—」');
const q2 = O.sweep({ text: '库存 10.000 吨。本期有 3.000 吨待核，未计入毛利。', verified: true, chk: { ok: 1 } }, null);
ok(/3\.000 吨待核/.test(q2.text) && q2.verified === true, '反证：记账口径「几吨待核」是业务名词，不动');
const q3 = O.sweep({ text: '销售待核，来源单号对不上。其余照常。', verified: true, chk: { ok: 1 } }, null);
ok(q3.text === '销售待核，来源单号对不上。其余照常。' && q3.verified === false && !q3.chk, '只有一处且在首句：文字不动，已核对不出');
const q4 = O.sweep({ text: '销售 12.000 吨。', cells: [{ k: '销售（吨）', v: '12.000' }], verified: true, chk: { ok: 1 } }, null);
ok(q4.verified === true && q4.chk, '反证：无待核的回答不被动');
const q5 = O.sweep({ brief: { lead: '本周销售待核。', pts: ['采购入库待核，来源单号对不上', '毛利待核，来源单号对不上'], secs: [{ h: '毛利', cells: [{ k: '毛利（万元）', v: '待核' }, { k: '销售（吨）', v: '5.000' }] }] }, verified: true, chk: { ok: 1 } }, null);
ok(!/待核/.test(JSON.stringify(q5.brief)) && q5.verified === false && !q5.chk, '②半屏 brief：分节数格、要点、结论里的待核同样收走');
// ---- 反证：撤掉待核收口 → 逐项挂的待核还在 ----
const f = path.join(__dirname, '../cloudfunctions/ai/outfmt1031.js');
const src = fs.readFileSync(f, 'utf8');
const old = src.replace('    pendFix(d, last && last.result);   //', '    //');
ok(old !== src, '构造撤修版');
const m = new Module(f, module); m.filename = f; m.paths = Module._nodeModulePaths(path.dirname(f)); m._compile(old, f);
const r = m.exports.sweep({ text: '采购入库待核。销售待核。', cells: [{ k: '毛利（万元）', v: '待核' }], verified: true, chk: { ok: 1 } }, null);
ok(/待核/.test(JSON.stringify(r)) && r.chk, '反证：撤修后待核逐项挂着、已核对还在（本演练会红）');
console.log(bad ? '未通过 ' + bad : '全部通过');
process.exit(bad ? 1 : 0);
