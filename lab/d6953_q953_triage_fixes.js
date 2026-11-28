// -*- coding: utf-8 -*-
// d6953 问953：真调 20 轮分诊后的三处程序层修。
//  ① 工具层：getRunout 没点名规格＝各规格总览（原来反问「请说是哪个规格」，模型/固定取数都被卡死）；点名规格仍是一行；全无货如实说
//  ② 归因闸：无据归因句撤掉后，固定句「原因没法确定，不乱猜」只在用户问了原因/问题时留；没问原因的问句整句撤掉不留尾巴
//  ③ 下一步补句：回答是「没有数据」的陈述时，不再补「核对成本层和卖价」；有数的毛利回答仍补
// 反证：把 ASKWHY 改成恒真 → ②a 变红；nextStepFor 不看 text → ③a 变红；总览分支删掉 → ①a 变红
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const asst = require(path.join(AI, 'assistant.js')), AT = require(path.join(AI, 'attrib.js')), PF = require(path.join(AI, 'postfix.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = 'Φ16×9000', B = 'Φ12×12000';
const orders = [
  { _id: 'I1', code: 'I1', mode: 'in', date: '2026-09-01', items: [{ spec: A, weight: 100, costAmount: 300000, costPrice: 3000, settled: true }] },
  { _id: 'I2', code: 'I2', mode: 'in', date: '2026-09-01', items: [{ spec: B, weight: 50, costAmount: 150000, costPrice: 3000, settled: true }] },
  { _id: 'O1', code: 'O1', mode: 'out', wxStatus: 'done', date: '2026-10-10', items: [{ spec: A, weight: 4, saleAmount: 12000, salePrice: 3000 }] },
  { _id: 'O2', code: 'O2', mode: 'out', wxStatus: 'done', date: '2026-10-12', items: [{ spec: B, weight: 10, saleAmount: 30000, salePrice: 3000 }] }];
const mk = os => ({ orders: async () => os, prices: async () => [], plans: async () => [], priceDocs: async () => [] });
const me = { role: 'boss', status: 'active', _openid: 'o-b', orgUnit: '贸易分公司' };
(async () => {
  const r = await asst.answer(me, 'runout', {}, '2026-10-14', mk(orders));
  const rows = r.table || [];
  const a = rows.find(x => x.规格 === A) || {}, b = rows.find(x => x.规格 === B) || {};
  ok(rows.length === 2 && !/请说是哪个规格/.test(r.text || ''), '①a 没点名规格：各规格各一行、不反问（' + rows.length + ' 行）');
  ok(a.近14天日均出库吨 === '0.286' && a.在库吨 === '96.000' && a.预计可撑天 === 336, '①b ' + A + ' 手算 96÷(4÷14)＝336 天：' + JSON.stringify(a));
  ok(b.近14天日均出库吨 === '0.714' && b.在库吨 === '40.000' && b.预计可撑天 === 56, '①b ' + B + ' 手算 40÷(10÷14)＝56 天：' + JSON.stringify(b));
  const one = await asst.answer(me, 'runout', { spec: A }, '2026-10-14', mk(orders));
  ok((one.table || []).length === 1 && one.table[0].规格 === A, '①c 点名规格仍只一行');
  const none = await asst.answer(me, 'runout', {}, '2026-10-14', mk([]));
  ok(!(none.table || []).length && /没有在库货/.test(none.text || ''), '①d 全无货如实说没有：' + none.text);

  const say = '本月成交 30.000 吨。因为客户资金紧张导致销量偏低。';
  let x = AT.fix(say, [], '本月出了多少货');
  ok(/30\.000 吨/.test(x.text) && !/资金紧张/.test(x.text) && !/不乱猜/.test(x.text) && x.n === 1, '②a 没问原因：无据归因句撤掉、不留固定句、数字句留：' + x.text);
  x = AT.fix(say, [], '本月销量为什么偏低');
  ok(/不乱猜/.test(x.text) && !/资金紧张/.test(x.text), '②b 问了为什么：固定句保留：' + x.text);
  x = AT.fix(say, [], '这个月卖得怎么样，有什么问题吗');
  ok(/不乱猜/.test(x.text), '②c 问「有什么问题」也算问原因（d4753 同句）');
  x = AT.fix('本月成交 30.000 吨。因为先款后货，所以按到账出货。', [], '本月出了多少货');
  ok(/先款后货/.test(x.text) && x.n === 0, '②d 业务规矩类原因照留（反证：闸没误伤）');

  const nd = PF.nextStepFor('本月毛利多少', 'boss', '本月没有查到毛利数据，单据里没有。');
  ok(!/成本层/.test(nd) && /^下一步：/.test(nd), '③a 没数据的毛利回答：下一步不再说核对成本层：' + nd);
  const nd3 = PF.nextStepFor('上个月毛利按客户看', 'boss', '没查到符合条件的数据。要看 2026-11-01 到 2026-11-11 按客户看，我可以另查。');
  ok(!/成本层/.test(nd3), '③a2 没数据回答里只有日期数字（2026-11-01）也算无数：' + nd3);
  const wd = PF.nextStepFor('本月毛利多少', 'boss', '本月毛利 12,000.00 元。');
  ok(/成本层/.test(wd), '③b 有数的毛利回答仍补成本层那句');
  const nd2 = PF.nextStepFor('本月出了多少货', 'boss');
  ok(/出处和日期/.test(nd2), '③c 不传回答文字＝旧行为不变（revise 预留字数用）');
  console.log(bad ? '❌ d6953 ' + bad + ' 项不过' : '✅ d6953 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
