// -*- coding: utf-8 -*-
// d6060 · 问666 ①：G12「帮甲家客户提个计划」选错工具（实调 getMySales）——修在工具描述边界＋选工具词表。
//   1 提计划类问句（业务经理、运维）本轮不展开 getMySales、展开 draftPlan；draftPlan 描述写明「提计划、拟计划、下计划…一律用本工具」
//     问1276 重钉：原钉的是 getMySales 描述里「提、拟、下计划用 draftPlan」，09287a5b3 问953-t7 已按「别和谁混进选工具词表各写一次」把它从描述挪走；现在改钉真正起作用的两处——选工具结果（行为，比原来严）和 draftPlan 自己的边界句
//   2 选工具词表：「帮甲家客户提个计划」「拟个计划」「起草计划」「下计划」都点到 draftPlan；「查我名下销售」不点 draftPlan
//   3 业务经理问「帮甲家客户提个计划」，本轮展开的工具里有 draftPlan
// 反证 D6060_MUT=desc（撤 draftPlan 描述里的「一律用本工具」）→ 1b 红；=kw（撤词表新增说法）→ 2 红。末行「共 N 项，通过 M，失败 K」。

'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
function hook(MUT, table) {
  if (!MUT) return;
  const rd = fs.readFileSync; let hit = false;
  fs.readFileSync = function (f, ...r) {
    const t = rd.call(this, f, ...r); const m = table[MUT];
    if (!m) { console.log('未知撤修 ' + MUT); process.exit(3); }
    if (String(f) !== path.join(AI, m[0]) || typeof t !== 'string') return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修没生效：锚点不在'); process.exit(3); }
    hit = true; return t.replace(m[1], m[2]);
  };
  process.on('exit', () => { if (!hit) console.log('撤修没生效：没读到 ' + table[MUT][0]); });
}
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const fin = () => { console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K); process.exit(K ? 1 : 0); };
hook(process.env.D6060_MUT || '', {
  desc: ['assistant.js', "下计划（含替某家客户提）一律用本工具，", "下计划（含替某家客户提），"],
  kw: ['toolsel.js', "draftPlan: R('提计划|(?:拟|起草|下)(?:个|一个|张|份)?(?:提货)?计划|草稿|", "draftPlan: R('提计划|草稿|"]
});
require('./load');
const asst = require(path.join(AI, 'assistant.js'));
const TS = require(path.join(AI, 'toolsel.js'));
const T = asst.TOOLS, dsc = n => String((T[n] || {}).description || '');
['sales', 'admin'].forEach(r => ['帮甲家客户提个计划，明天 Φ18 30 吨', '提个计划', '帮客户拟个计划'].forEach(q => { const v = TS.create(r, asst.toolsFor(r), q, [], null).vis; ok(v.has('draftPlan') && !v.has('getMySales'), '1 ' + r + '「' + q + '」展开 draftPlan、不展开 getMySales'); }));
ok(/提计划、拟计划、下计划/.test(dsc('draftPlan')) && /一律用本工具/.test(dsc('draftPlan')), '1b draftPlan 描述写明提计划类一律用它'); 
['帮甲家客户提个计划，明天 Φ18 30 吨', '帮客户拟个计划', '起草计划', '下计划'].forEach(q => ok(TS.KW.draftPlan.test(TS.fix(q)), '2 词表点到 draftPlan：' + q));
ok(!TS.KW.draftPlan.test('查我名下销售排行'), '2b 「查我名下销售排行」不点 draftPlan');
const tools = asst.toolsFor ? asst.toolsFor('sales') : null;
if (tools) { const v = TS.create('sales', tools, '帮甲家客户提个计划，明天 Φ18 30 吨', [], null); ok(v.vis.has('draftPlan'), '3 业务经理本轮展开 draftPlan'); }
else ok(false, '3 找不到 toolsFor');
fin();
