'use strict';
// -*- coding: utf-8 -*-
// d5761 · 问501／问526（11-03）集采赊销应收的到期日与利息（arcalc 纯算，不碰库）
//   ① 三种起算：出库日／月结（出库当月月末）／开票日（没开票不计息、到期日显示「待开票」，开票后按开票日起算）
//   ② 日息直接乘、年化除 365；到期前按利率、过到期日按逾期利率
//   ③ 先本后息：回款先冲本金（资金扣款项最先、再按到期日），本金清了再冲利息，多的记客户资金
//   ④ 免息为 0；利息不算进货款应收余额
//   ⑤ 对账单按业务日期分月（回款按回款日，不按记录时间）
//   反证：D5761_MUT=0..N 撤掉某条修复 → 必须变红（本文件无参数运行时会逐个子进程跑一遍）
//   跑法：perl -e 'alarm 300; exec @ARGV' node lab/d5761_q501_ar_interest.js
const path = require('path'), fs = require('fs'), cp = require('child_process');
const L = require('./load');
const MUTS = [
  ['C0 年化不除 365', "return unit === 'day' ? r / 1000 : r / 100 / 365;", "return unit === 'day' ? r / 1000 : r / 100;"],
  ['C1 过到期日不换逾期利率', 'it.r2 = dailyRate(t.overdueRate == null ? t.rate : t.overdueRate, t.rateUnit);', 'it.r2 = it.r1;'],
  ['C2 月结按出库日起算', "it.start = t.startBy === 'month' ? monthEnd(it.date) : it.date;", 'it.start = it.date;'],
  ['C3 开票日起算的没开票也计息', "if (!isDate(d)) { it.pending = true; it.dueDate = ''; return; }", 'if (!isDate(d)) { it.start = it.date; it.dueDate = addDays(it.date, t.days); it.r1 = dailyRate(t.rate, t.rateUnit); it.r2 = it.r1; return; }'],
  ['C4 先息后本', "    od.forEach(function (it) { if (c.amt > 0 && it.left > 0) take(it, c); });\n    od.forEach(function (it) { const l = intLeft(it); if (c.amt > 0 && l > 0) { const t = Math.min(l, c.amt); it.intPaid += t; c.amt -= t; } });",
    "    od.forEach(function (it) { const l = intLeft(it); if (c.amt > 0 && l > 0) { const t = Math.min(l, c.amt); it.intPaid += t; c.amt -= t; } });\n    od.forEach(function (it) { if (c.amt > 0 && it.left > 0) take(it, c); });"],
  ['C5 对账单按记录时间分月', "function bizDate(e) { return String(e.kind === 'pay' ? (e.payDate || ymd(e.at))", "function bizDate(e) { return String(e.kind === 'pay' ? (ymd(e.at))"],
  ['C6 天数不查范围', "if (!Number.isInteger(days) || days < 1 || days > 365) return", 'if (false) return'],
  ['C7 逾期利率不缺省为利率', "ou = t.overdueRate == null || t.overdueRate === '' ? rate : Number(t.overdueRate)", 'ou = Number(t.overdueRate) || 0'],
  ['C8 资金扣款项不最先冲', "return (a.kind === 'fund' ? 0 : 1) - (b.kind === 'fund' ? 0 : 1) || ", 'return '],
  // 问1305-25：下面两条改的是 orgunits.js（第 4 项 'ou'），不是 arcalc
  ['C9 unitPayTerm 恒真（山晋也能先货后款）', "function unitPayTerm(u) { return unitRule(u, 'payTerm') === true; }", 'function unitPayTerm(u) { return true; }', 'ou'],
  ['C10 山晋国贸进了 payTerm 配置表', "'集采分公司': { countRule: '本部', profitRule: '本部', pending: '', payTerm: true }", "'集采分公司': { countRule: '本部', profitRule: '本部', pending: '', payTerm: true },\n  '山晋国贸': { payTerm: true }", 'ou']
];
const MI = process.env.D5761_MUT === undefined ? -1 : Number(process.env.D5761_MUT);
const MU = MI >= 0 ? MUTS[MI] : null;
const C = L.load('cloudfunctions/api/arcalc.js', { replace: MU && !MU[3] ? [{ from: MU[1], to: MU[2] }] : [] });
const OUM = L.load('cloudfunctions/api/orgunits.js', { replace: MU && MU[3] === 'ou' ? [{ from: MU[1], to: MU[2] }] : [] });
let bad = 0, n = 0;
const ok = (c, m) => { n++; if (!c) bad++; if (MI < 0) console.log((c ? '  ✅ ' : '  ❌ ') + m); };
const T = (o) => Object.assign({ days: 10, startBy: 'ship', rateUnit: 'day', rate: 0.5, overdueRate: 1 }, o || {});
const ship = (id, date, fen, terms, x) => Object.assign({ _id: id, kind: 'ship', customerKey: 'k', outKey: 'K' + id, outCode: 'CK-' + id, shipDate: date, at: date + 'T02:00:00Z', amountFen: fen, payTerm: 'credit', terms: terms, dueDate: '' }, x || {});
const pay = (id, date, fen, x) => Object.assign({ _id: id, kind: 'pay', customerKey: 'k', payDate: date, at: date + 'T03:00:00Z', amountFen: -fen, allocTo: [] }, x || {});
const item = (r, id) => r.all.find(i => i.key === 'K' + id);

(async () => {
  if (MI < 0) console.log('\n【d5761】集采赊销应收：起算、利息、先本后息');
  // ① 起算
  let r = C.ledger([ship('a', '2026-10-10', 100000, T({ days: 30, rate: 0, overdueRate: 0 }))], '2026-11-03');
  ok(item(r, 'a').dueDate === '2026-11-09', '① 出库日起算：10-10 出库、30 天 → 到期 11-09（实得 ' + item(r, 'a').dueDate + '）');
  r = C.ledger([ship('b', '2026-10-10', 100000, T({ days: 30, startBy: 'month', rate: 0, overdueRate: 0 }))], '2026-11-03');
  ok(item(r, 'b').dueDate === '2026-11-30', '① 月结：10 月出库按 10-31 起算、30 天 → 到期 11-30（实得 ' + item(r, 'b').dueDate + '）');
  r = C.ledger([ship('c', '2026-10-10', 100000, T({ days: 30, startBy: 'invoice' }))], '2026-12-31');
  ok(item(r, 'c').dueDate === '' && item(r, 'c').pending === true && r.interestFen === 0, '① 开票日起算没开票：到期日空（待开票）、不计息（利息 ' + r.interestFen + ' 分）');
  r = C.ledger([ship('c', '2026-10-10', 100000, T({ days: 30, startBy: 'invoice', rate: 0, overdueRate: 0 }))], '2026-11-03', { invDates: { 'CK-c': '2026-10-20' } });
  ok(item(r, 'c').dueDate === '2026-11-19', '① 开票日起算已开票 10-20：到期 11-19（实得 ' + item(r, 'c').dueDate + '）');
  // ② 日息：1000.00 元，0.5‰/日，到期 10 天（10-01→10-11），逾期 1‰/日；算到 10-21：到期前 10 天 5.00 元 + 逾期 10 天 10.00 元 = 15.00 元
  r = C.ledger([ship('d', '2026-10-01', 100000, T())], '2026-10-21');
  ok(r.interestFen === 1500, '② 日息跨到期日：10 天×0.5‰ + 10 天×1‰ ＝ 15.00 元（实得 ' + (r.interestFen / 100).toFixed(2) + '）');
  r = C.ledger([ship('d', '2026-10-01', 100000, T())], '2026-10-11');
  ok(r.interestFen === 500, '② 到期当天只按利率：10 天×0.5‰ ＝ 5.00 元（实得 ' + (r.interestFen / 100).toFixed(2) + '）');
  // 年化 3.65%＝每日 0.01%：1000.00 元 × 20 天 ＝ 2.00 元；逾期年化 7.3% 时后 10 天翻倍 → 1.00 + 2.00 ＝ 3.00 元
  r = C.ledger([ship('e', '2026-10-01', 100000, T({ rateUnit: 'year', rate: 3.65, overdueRate: 3.65 }))], '2026-10-21');
  ok(r.interestFen === 200, '② 年化 3.65% 除 365：20 天 2.00 元（实得 ' + (r.interestFen / 100).toFixed(2) + '）');
  r = C.ledger([ship('e', '2026-10-01', 100000, T({ rateUnit: 'year', rate: 3.65, overdueRate: 7.3 }))], '2026-10-21');
  ok(r.interestFen === 300, '② 年化逾期 7.3%：前 10 天 1.00 + 后 10 天 2.00 ＝ 3.00 元（实得 ' + (r.interestFen / 100).toFixed(2) + '）');
  // ③ 先本后息：10-21 回款 1000.00 元 → 本金清零、利息 15.00 元还挂着；再回 20.00 元 → 利息清、多 5.00 元记客户资金
  let es = [ship('d', '2026-10-01', 100000, T()), pay('p1', '2026-10-21', 100000)];
  let st = C.customerState(es, '2026-10-21');
  ok(st.balanceFen === 0 && st.interestFen === 1500, '③ 回 1000.00 元先冲本金：货款余额 0、利息 15.00 元（实得 余额 ' + st.balanceFen + '、利息 ' + st.interestFen + '）');
  es.push(pay('p2', '2026-10-21', 2000));
  st = C.customerState(es, '2026-10-21');
  ok(st.interestFen === 0 && st.prepaidFen === 500 && st.balanceFen === -500, '③ 再回 20.00 元：利息清 0、多 5.00 元记客户资金（实得 利息 ' + st.interestFen + '、资金 ' + st.prepaidFen + '）');
  // 本金冲完后不再计息
  st = C.customerState([ship('d', '2026-10-01', 100000, T()), pay('p1', '2026-10-11', 100000)], '2026-10-31');
  ok(st.interestFen === 500, '③ 10-11 还清本金后不再计息：只有到期前 5.00 元（实得 ' + st.interestFen + '）');
  // 资金扣款项（fund）最先冲：同到期日下回款先补资金扣款
  st = C.customerState([ship('f', '2026-10-01', 50000, null, { kind: 'fund', payTerm: 'cash', terms: undefined, dueDate: '2026-10-01', outKey: 'Kf#fund' }), ship('g', '2026-09-01', 50000, T({ rate: 0, overdueRate: 0, days: 1 })), pay('p3', '2026-10-02', 50000)], '2026-10-02');
  ok(st.open.length === 1 && st.open[0].key === 'Kg', '③ 回款先冲资金扣款项，再冲赊销到期最早的（剩 ' + st.open.map(x => x.key).join(',') + '）');
  // ④ 免息
  r = C.ledger([ship('h', '2026-01-01', 100000, T({ rate: 0, overdueRate: 0 }))], '2026-11-03');
  ok(r.interestFen === 0, '④ 免息：逾期也 0（实得 ' + r.interestFen + '）');
  st = C.customerState([ship('d', '2026-10-01', 100000, T())], '2026-10-21');
  ok(st.balanceFen === 100000 && st.interestFen === 1500, '④ 利息单列：货款余额仍 1000.00 元、利息另计 15.00 元');
  // ⑤ 对账单按回款日分月：10-15 回款、11-02 才录入，算在 10 月
  const stm = C.statement([ship('i', '2026-10-01', 100000, T({ rate: 0, overdueRate: 0, days: 30 })), pay('p4', '2026-10-15', 30000, { at: '2026-11-02T03:00:00Z' })], '2026-10');
  ok(stm.payFen === 30000 && stm.closingFen === 70000, '⑤ 10-15 的回款 11-02 才录：算 10 月回款 300.00 元、期末 700.00 元（实得 回款 ' + stm.payFen + '）');
  // 条件校验
  ok(C.checkTerms(T({ days: 0 })).ok === false && C.checkTerms(T({ days: 366 })).ok === false && C.checkTerms(T({ days: 1.5 })).ok === false, '条件：天数 0／366／1.5 拒');
  ok(C.checkTerms(T({ rate: 10.5 })).ok === false && C.checkTerms(T({ rateUnit: 'year', rate: 36.1 })).ok === false && C.checkTerms(T({ rate: -1 })).ok === false, '条件：日息 >10‰、年化 >36%、负利率 拒');
  ok(C.checkTerms(T({ startBy: 'x' })).ok === false && C.checkTerms(T({ rateUnit: 'm' })).ok === false && C.checkTerms(null).ok === false, '条件：起算、利率单位不认的、没填 拒');
  const ck = C.checkTerms({ days: 30, startBy: 'ship', rateUnit: 'day', rate: 0.3 });
  ok(ck.ok && ck.terms.overdueRate === 0.3, '条件：逾期利率不填＝利率');
  ok(C.ckNorm('FAKE_ 甲​建司 ') === C.ckNorm('FAKE_甲建司'), '客户键：空格、零宽字符归一');

  // 问1305-25：山晋国贸（自营）不得先货后款——只有配置表里 payTerm 的集采、本部才选；其余单位、空值一律不是
  for (const u of ['山晋国贸', '山晋国际贸易（海南）有限公司', '贸易分公司', '公司领导', '', undefined, null, 'toString', '__proto__']) ok(OUM.unitPayTerm(u) === false, '⑥ 单位「' + u + '」不是付款方式单位（不得赊销）');
  ok(OUM.unitPayTerm('集采分公司') === true && OUM.unitPayTerm('物资贸易总部') === true, '⑥ 集采、本部仍是付款方式单位');
  ok(Object.keys(OUM.UNIT_RULES).filter(k => OUM.UNIT_RULES[k].payTerm === true).sort().join('|') === '物资贸易总部|集采分公司', '⑥ payTerm 配置表只有集采、本部两家');

  if (MI >= 0) { process.exit(bad ? 2 : 0); }
  // 撤修反证：每条变异都必须让上面至少一条变红
  for (let i = 0; i < MUTS.length; i++) {
    const x = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D5761_MUT: String(i) }), encoding: 'utf8', timeout: 120000 });
    ok(x.status !== 0, '反证 ' + MUTS[i][0] + '：变红（退出码 ' + x.status + '）' + (x.stderr ? '　' + String(x.stderr).split('\n')[0] : ''));
  }
  console.log(bad ? '❌ d5761 有 ' + bad + ' 项红' : '✅ d5761 全部通过（' + n + ' 项）');
  process.exit(bad ? 2 : 0);
})().catch(e => { console.error(e); process.exit(2); });
