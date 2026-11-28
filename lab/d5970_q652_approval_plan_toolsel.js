// -*- coding: utf-8 -*-
// d5970 · 问652-①：选工具词表。「待批／待审／等着批」类问句首轮必须展开 getApprovals（带亏本、成本、售价口径的再展开 getPriceCheck），
// 且不能被「只预取待审张数」的程序路径抢走（那样模型没成本售价可说，calls 为空）；「提个计划／帮X提计划」必须展开 draftPlan（挤得掉的客户类问句也一样）。
// 类别词表，不是整句匹配：同一类说法多句覆盖，另有不相干句反证不乱开。
// 撤修反证（本文件内存里复刻）：m1 撤待批词表 → 正向有红；m2 撤提计划词表 → 正向有红；m3 撤预取闸 → 综合问法被预取抢走。
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
require('./load');
const CF = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const asst = require(path.join(CF, 'assistant.js'));
const SEL = require(path.join(CF, 'toolsel.js'));
let bad = 0; const fails = [];
const ok = (c, m) => { if (!c) { bad++; fails.push(m); } };
const APPR = ['待批的计划里有没有亏本的', '今天待审的有哪些', '等着批的有几张', '等批的计划有多少', '待审批的单子有哪些', '待批的计划成本和售价怎么样', '有哪些计划在等着审', '待审的计划卖价合理吗'];
const LOSS = ['待批的计划里有没有亏本的', '待批的计划成本和售价怎么样', '待审的计划卖价合理吗'];
const PLAN = ['提个计划', '帮张三提计划', '帮甲家客户提个计划，明天 Φ18 30 吨', '给李四提一份计划', '替乙家客户提个提货计划，后天 Φ20 20 吨', '我想提个计划'];
const NEG = ['昨天提了多少吨', '今天库存还有多少', '本月毛利多少'];
const missing = (S, role, qs, tool) => qs.filter(q => !S.create(role, asst.toolsFor(role), q, []).vis.has(tool));
console.log('\n【d5970】待批类展开 getApprovals、提计划类展开 draftPlan');
const pre0 = require(path.join(CF, 'preroute.js'));
const prePick = (P, q, role) => P.pick(q, { role, allowed: asst.toolsFor(role).map(t => t.name), hasHistory: false, today: '2026-09-20', asst, staff: [{ name: '业务甲', role: 'sales', orgUnit: '电商分公司', ids: ['o-sA'] }] });
['boss', 'admin'].forEach(r => {
  missing(SEL, r, APPR, 'getApprovals').forEach(q => ok(false, r + '「' + q + '」没展开 getApprovals'));
  missing(SEL, r, LOSS, 'getPriceCheck').forEach(q => ok(false, r + '「' + q + '」没展开价格口径 getPriceCheck'));
});
['sales', 'admin'].filter(r => asst.toolsFor(r).some(t => t.name === 'draftPlan')).forEach(r => missing(SEL, r, PLAN, 'draftPlan').forEach(q => ok(false, r + '「' + q + '」没展开 draftPlan')));
['sales'].forEach(r => NEG.forEach(q => ok(!SEL.create(r, asst.toolsFor(r), q, []).vis.has('draftPlan'), r + '「' + q + '」不该展开 draftPlan')));
PLAN.forEach(q => ok(SEL.KW.draftPlan.test(q), '关键词层「' + q + '」没命中 draftPlan'));
APPR.forEach(q => ok(SEL.KW.getApprovals.test(q), '关键词层「' + q + '」没命中 getApprovals'));
NEG.forEach(q => ok(!SEL.KW.draftPlan.test(q), '关键词层「' + q + '」不该命中 draftPlan'));
// 预取闸：综合问法交回原流程，纯待审问法照旧预取（先治慢不退）
LOSS.forEach(q => ok(prePick(pre0, q, 'boss') === null, '「' + q + '」不该被预取（应交模型选待审＋价格口径）'));
const pp = prePick(pre0, '有哪些计划等着批', 'boss');
ok(pp && pp.id === 'approvals', '纯待审问法照旧预取 approvals（现 ' + JSON.stringify(pp) + '）');
// 撤修副本
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd5970-'));
let seq = 0;
const cp = (f, fn) => { const src = fs.readFileSync(path.join(CF, f), 'utf8').replace(/require\('\.\//g, "require('" + CF + '/'); const out = fn(src); if (out === src) { ok(false, '撤修没生效：' + f); } const nm = (++seq) + '_' + f; fs.writeFileSync(path.join(dir, nm), out); return require(path.join(dir, nm)); };
const PRIO_LINE = "  getApprovals: R('待批|待审|等着?批|等着?审'),";
const M1 = cp('toolsel.js', s => s.replace('|待审|等着?批|等着?审|', '|').replace("(?:待|等着?)(?:批|审).{0,12}(?:亏|成本|售价|卖价|价格|价)|", '').replace(PRIO_LINE, '  getApprovals: null,'));
const m1 = missing(M1, 'boss', APPR.concat(LOSS), 'getApprovals').length + missing(M1, 'boss', LOSS, 'getPriceCheck').length;
ok(m1 >= 3, 'm1 撤待批词表应至少红 3 项（现红 ' + m1 + '）');
// m4（问1276）：只撤「待批类专用词先行」，运维 admin 带「亏」的待批问法必须红（宽词 getMargin 等先占满 CAP，getApprovals 被挤回目录）
const M4 = cp('toolsel.js', s => s.replace(PRIO_LINE, '  getApprovals: null,'));
const m4 = missing(M4, 'admin', LOSS, 'getApprovals').length;
ok(m4 >= 1, 'm4 撤待批专用词先行应至少红 1 项（现红 ' + m4 + '）');
const M2 = cp('toolsel.js', s => s.replace("|提(?:个|一个|张|份|一份)?(?:提货)?计划|(?:帮|替|给).{1,10}提(?:个|一个|张|份)?(?:提货)?(?:计划|申请)", ''));
const m2 = PLAN.filter(q => !M2.KW.draftPlan.test(q)).length;
ok(m2 >= 1, 'm2 撤提计划词表应至少红 1 项（现红 ' + m2 + '）');
const M3 = cp('preroute.js', s => s.replace("rt.id === 'approvals' && APPR_PRICE.test(s)", 'false'));
const m3 = LOSS.filter(q => prePick(M3, q, 'boss') !== null).length;
ok(m3 >= 1, 'm3 撤预取闸应至少红 1 项（现红 ' + m3 + '）');
try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* 临时目录清不掉不影响判分 */ }
fails.forEach(f => console.log('  ❌ ' + f));
console.log('  撤修红：m1 ' + m1 + ' 项、m4 ' + m4 + ' 项、m2 ' + m2 + ' 项、m3 ' + m3 + ' 项');
console.log(bad ? '\n❌ d5970 有 ' + bad + ' 项不过' : '\n✅ d5970 全部通过');
process.exit(bad ? 1 : 0);
