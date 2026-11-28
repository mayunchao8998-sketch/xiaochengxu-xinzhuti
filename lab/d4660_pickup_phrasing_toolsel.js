// -*- coding: utf-8 -*-
// d4660 · 问259-B：「要提货／待提／今天提／该提／能提货」这一类还没提的口语问法，必须展开在途计划类工具 getPlanProgress（领导 boss 看全公司，销售 sales 看自己名下，两岗都判）。
// 同时钉反向：已经提走的问法（提了多少、提货了多少吨、昨天提货的…）不得为此展开 getPlanProgress，仍归出库（词表不能写成见「提」就开）。
// 先红后绿：撤掉 toolsel.js 里的 PICKUP 词表（本文件内存里复刻撤修）后，正向句有红；还原后全绿。
// 反证：b1 撤修副本必须红且红满 8 句以上；b2 反向句在撤修副本上也不展开（说明反向钉的是词表不放宽）；b3 句数写死不得少。
const fs = require('fs'), path = require('path'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
require('./load');
const asst = require('../cloudfunctions/ai/assistant.js');
const SEL = require('../cloudfunctions/ai/toolsel.js');
const POS = ['今天有哪些计划要提货', '今天有哪些要提货的', '哪些客户要提货', '今天谁要提货', '待提的有多少', '还有多少待提', '今天要提多少', '今天提货的有哪些',
  '今天该提哪些', '哪几单该提了', '能提货的有哪些', '哪些单子可以提货了', '现在能提多少', '明天要提几车', '今天提货计划有几个', '有没有要提的',
  '等着提货的有哪些', '排队提货的有几个', '今天谁来提', '款到了能提的有哪些', '已批准还没提的', '提货的车今天几辆', '今天预约提货的', '待提货的单子',
  '要提的货有多少', '哪些货该提了', '今天有几家来提货', '即将提货的客户'];
const NEG = ['今天提了多少', '提货了多少吨', '昨天提货的有哪些', '上周提了几车'];
let bad = 0;
const fails = [];
const ok = (c, m) => { if (!c) { bad++; fails.push(m); } };
const run = (S, qs, role) => { const tl = asst.toolsFor(role); return qs.filter(q => !S.create(role, tl, q, []).vis.has('getPlanProgress')); };
console.log('\n【d4660】「要提货／待提／今天提／该提／能提货」类问法展开 getPlanProgress');
ok(POS.length >= 28 && NEG.length >= 4, 'b3 句数不得少于 28 正 4 反（现 ' + POS.length + '／' + NEG.length + '）');
['boss', 'sales'].forEach(role => {
  run(SEL, POS, role).forEach(q => ok(false, role + '「' + q + '」没展开 getPlanProgress'));
  const tl = asst.toolsFor(role);
  NEG.forEach(q => ok(!SEL.create(role, tl, q, []).vis.has('getPlanProgress'), role + '「' + q + '」已提走的问法不该展开 getPlanProgress'));
});
// 撤修副本：把 PICKUP 词表置空，再跑一遍，必须红
const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'toolsel.js'), 'utf8');
ok(/\|' \+ PICKUP\)/.test(src), 'b1 toolsel.js 里须有「|\' + PICKUP)」接入点（现没有，撤修副本无从构造）');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd4660-'));
const mutSrc = src.replace(/\|' \+ PICKUP\)/, "')").replace(/require\('\.\//g, "require('" + path.join(__dirname, '..', 'cloudfunctions', 'ai') + '/');
fs.writeFileSync(path.join(dir, 'toolsel.js'), mutSrc);
const MUT = require(path.join(dir, 'toolsel.js'));
const mutRed = run(MUT, POS, 'boss').length;
ok(mutRed >= 8, 'b1 撤修副本应至少红 8 句（现红 ' + mutRed + '）');
NEG.forEach(q => ok(!MUT.create('boss', asst.toolsFor('boss'), q, []).vis.has('getPlanProgress'), 'b2 撤修副本上反向句也不该展开：' + q));
try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* 临时目录清不掉不影响判分 */ }
fails.forEach(f => console.log('  ❌ ' + f));
console.log('  正向 ' + POS.length + ' 句×2 岗位，反向 ' + NEG.length + ' 句×2 岗位；撤修副本红 ' + mutRed + ' 句');
console.log(bad ? '\n❌ d4660 有 ' + bad + ' 项不过' : '\n✅ d4660 全部通过');
process.exit(bad ? 1 : 0);
