// -*- coding: utf-8 -*-
// 2026-10-19 问085 y3「我的数」三处定稿数落地（d3190）：
//   ① 盯出入｜本周：入库（吨）、出库（吨），明细行求和、三位小数（原为车数）；
//   ② 库存展开（公司领导）：今日出库（吨）／在途（吨）／批次；在途＝已批准计划里还没出库的吨数；贸易分公司业务经理仍只有「在库」；
//   ③ 运维智能体失败任务：今日失败／待重试／累计（外发通知终态失败、RETRY_ 排队、累计）。
// 反证：①逐条撤修（每条须红）；②把 mine.js 整个换回改前版本（git 里最近一版不含 sumT 的）须红。
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S, as } = require('./load');
const F = require('./g56_fixture');
const cp = require('child_process'), fs = require('fs');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, extra || {});
const seed = () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('b', 'boss', { orgUnit: '公司领导' }), U('a', 'admin'), U('bE', 'boss', { orgUnit: '电商分公司' }), U('sT', 'sales', { orgUnit: '贸易分公司' }), U('k', 'keeper')];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true, fundLimit: 5000000 }];
  const O = (id, mode, date, items, extra) => Object.assign({ _id: id, code: id, mode, date, voided: false, party: '客户甲', totalWeight: 0, wxStatus: mode === 'in' ? undefined : 'done', items: items.map(w => ({ spec: 'Φ25×12000', weight: w })) }, extra || {});
  // 今天 10-15（周四），本周一 10-12
  S.orders = F.orders().concat([
    O('T1', 'out', '2026-10-15', [1.234, 2.001], { planId: 'P1' }), O('T2', 'direct', '2026-10-15', [2]), O('T3', 'out', '2026-10-15', [9], { voided: true }),
    O('T4', 'out', '2026-10-13', [0.5], { planId: 'P1' }), O('T5', 'out', '2026-10-13', [-0.25], { correctsCode: 'T4' }), O('T6', 'out', '2026-10-09', [30]),
    O('T7', 'out', '2026-10-14', [3], { planId: 'P2', voided: true }),
    O('N1', 'in', '2026-10-13', [1.25, 2.25]), O('N2', 'in', '2026-10-15', [0.125]), O('N3', 'in', '2026-10-09', [50]), O('N4', 'in', '2026-10-14', [7], { voided: true })]);
  // 本周出库 = 1.234+2.001+2+0.5-0.25 = 5.485；今日出库 = 5.235；本周入库 = 3.5+0.125 = 3.625
  const PL = (id, st, w, date) => ({ _id: id, schemeCode: 'FA-' + id, status: st, planDate: date || '2026-10-10', totalWeight: w, createTime: new Date('2026-10-10T01:00:00Z') });
  S.plans = [PL('P1', 'approved', 10), PL('P2', 'approved', 8.5), PL('P3', 'pending', 20), PL('P4', 'approved', 5, '2026-08-01'), PL('P5', 'approved', 5), PL('P6', 'locked', 4)];
  S.orders.push(O('T8', 'out', '2026-10-11', [7], { planId: 'P5' }));
  // 在途 = P1 剩 10-(1.234+2.001+0.5)=6.265 ＋ P2 8.5（作废的不抵）＋ P5 已出超量 0 ＝ 14.765；P3 待批、P4 超 30 天、P6 锁货不算
  S.ai_trade_outbox = [{ _id: 'x1', state: 'failed', updatedAt: '2026-10-15T01:00:00.000Z' }, { _id: 'x2', state: 'blocked', updatedAt: '2026-10-15T00:30:00.000Z' }, { _id: 'x3', state: 'unknown', updatedAt: '2026-10-01T01:00:00.000Z' },
    { _id: 'x4', state: 'accepted', updatedAt: '2026-10-15T01:00:00.000Z' }, { _id: 'x5', state: 'pending', reason: 'RETRY_-1', updatedAt: '2026-10-15T01:00:00.000Z' }, { _id: 'x6', state: 'pending', reason: 'RETRY_-1', updatedAt: '2026-10-15T01:00:00.000Z' }, { _id: 'x7', state: 'pending', reason: 'DAILY_CAP', updatedAt: '2026-10-15T01:00:00.000Z' }];
  // 今日失败 2（x1、x2）；待重试 2（x5、x6，x7 顺延不算）；累计 3（x1、x2、x3）
  S.prices = F.prices ? F.prices() : [];
  S.ai_trade_tasks = [];
};
const card = (r, k) => (r.ok ? r.data.cards : []).filter(c => c.key === k)[0];
const val = c => (c ? c.cells.map(x => x.k + x.v).join() : '无');
async function suite(ai) {
  seed();
  as('o-b'); let r = await ai.main({ action: 'qMine' });
  const io = r.ok && r.data.widgets && r.data.widgets.io;
  ok(io && io.title === '盯出入' && io.sub === '本周' && io.cells.map(c => c.k + c.u).join() === '入库吨,出库吨', '1 公司领导盯出入标签是 入库（吨）、出库（吨），不再是车（实得 ' + (io ? io.cells.map(c => c.k + c.u) : '无') + '）');
  const inFix = F.orders().filter(o => o.mode === 'in' && !o.voided && o.date >= '2026-10-12' && o.date <= '2026-10-15').reduce((a, o) => a + (o.items || []).reduce((b, i) => b + Number(i.weight || 0), 0), 0);
  const outFix = F.orders().filter(o => (o.mode === 'out' || o.mode === 'direct') && !o.voided && o.date >= '2026-10-12' && o.date <= '2026-10-15').reduce((a, o) => a + (o.items || []).reduce((b, i) => b + Number(i.weight || 0), 0), 0);
  const e3 = x => (Math.round(x * 1000) / 1000).toFixed(3);
  ok(io && io.cells[0].v === e3(3.625 + inFix) && io.cells[1].v === e3(5.485 + outFix), '2 本周吨数：入库 ' + e3(3.625 + inFix) + '、出库 ' + e3(5.485 + outFix) + '（明细行求和，作废不算，直发与更正单并入出库，上周的不算；实得 ' + (io ? io.cells.map(c => c.v) : '无') + '）');
  ok(io && io.cells.every(c => /^-?\d+\.\d{3}$/.test(c.v)), '3 吨数三位小数');
  as('o-k'); r = await ai.main({ action: 'qMine' });
  const ik = r.ok && r.data.widgets && r.data.widgets.io;
  ok(ik && ik.cells[0].v === io.cells[0].v && ik.cells[1].v === io.cells[1].v && ik.cells.map(c => c.u).join() === '吨,吨', '4 库管盯出入同样是吨');
  as('o-bE'); r = await ai.main({ action: 'qMine' });
  ok(!(r.ok && r.data.widgets && r.data.widgets.io), '5 单位领导没有盯出入');
  as('o-b'); r = await ai.main({ action: 'qMine' });
  const sc = card(r, 'stock');
  ok(sc && sc.cells.map(c => c.k + c.u).join() === '今日出库吨,在途吨,批次', '6 公司领导库存展开三格：今日出库（吨）／在途（吨）／批次（实得 ' + val(sc) + '）');
  ok(sc && sc.cells[0].v === e3(5.235 + F.orders().filter(o => (o.mode === 'out' || o.mode === 'direct') && !o.voided && o.date === '2026-10-15').reduce((a, o) => a + (o.items || []).reduce((b, i) => b + Number(i.weight || 0), 0), 0)), '7 今日出库吨＝今天出库＋直发明细行求和（作废不算；实得 ' + (sc && sc.cells[0].v) + '）');
  ok(sc && sc.cells[1].v === '14.765', '8 在途＝已批准计划还没出库的吨数 14.765（P1 剩 6.265＋P2 8.5；待批、锁货、满 30 天的老计划、已出够的不算；作废出库不抵；实得 ' + (sc && sc.cells[1].v) + '）');
  ok(sc && /^\d+$/.test(sc.cells[2].v) && Number(sc.cells[2].v) > 0, '9 批次是在库还剩货的入库单数（整数；实得 ' + (sc && sc.cells[2].v) + '）');
  ok(sc && sc.main.u === '吨' && /^\d+\.\d{3}$/.test(sc.main.v), '10 库存大数仍是吨三位小数');
  as('o-sT'); r = await ai.main({ action: 'qMine' });
  const st = card(r, 'stock');
  ok(st && st.cells.map(c => c.k).join() === '在库', '11 贸易分公司业务经理库存仍只有「在库」一格（出库按名下算，不与全公司在库混口径；实得 ' + val(st) + '）');
  as('o-a'); r = await ai.main({ action: 'qMine' });
  const fc = card(r, 'fail');
  ok(fc && fc.cells.map(c => c.k + c.v).join() === '今日失败2,待重试2,累计3' && fc.main.v === '2' && fc.main.u === '条', '12 运维智能体失败任务：今日失败 2、待重试 2、累计 3，大数取今日失败（实得 ' + val(fc) + '）');
  ok(!/应收|回款|赊|欠款|未付|逾期/.test(JSON.stringify([io, sc, fc])), '13 先款后货：没有应收类字样');
  ok(!(r.ok && r.data.cards.some(c => c.key === 'stock')), '14 运维没有库存卡');
  const AM = require(path.join(__dirname, '..', 'miniprogram/pages/aiask/aimine.js'));
  as('o-b'); const qb = (await ai.main({ action: 'qMine' })).data;
  ok(AM.build('boss', qb, [], null).io.cells.map(c => c.k).join() === '入库,出库', '15 前端底部左格接上吨数小组件');
}
(async () => {
  console.log('\n【d3190】我的数：盯出入吨数、库存展开、失败任务三格');
  await suite(load('cloudfunctions/ai/index.js'));
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  let redN = 0, total = 0;
  const run = async (tag, edits) => {
    total++;
    const saved = [];
    const back = () => { saved.slice().reverse().forEach(x => { fs.writeFileSync(x.fp, x.orig); delete require.cache[x.fp]; }); };
    let i2;
    try {
      for (const e of edits) {
        const fp = path.join(__dirname, '..', e.file), orig = fs.readFileSync(fp, 'utf8');
        if (e.whole === undefined && orig.indexOf(e.from) < 0) throw new Error('找不到原文：' + e.from);
        saved.push({ fp, orig }); fs.writeFileSync(fp, e.whole !== undefined ? e.whole : orig.split(e.from).join(e.to)); delete require.cache[fp];
      }
      i2 = load('cloudfunctions/ai/index.js');
    } catch (e) { back(); console.log('  ❌ 反证 ' + tag + ' 加载失败：' + e.message); return; }
    const b0 = bad, n0 = n, log = console.log, lines = []; console.log = x => lines.push(x);
    try { await suite(i2); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log; back(); const red = lines.filter(l => /❌/.test(l)); bad = b0; n = n0;
    if (red.length > 0) redN++;
    console.log((red.length > 0 ? '  ✅ ' : '  ❌ ') + '反证 ' + tag + '：撤掉后红了 ' + red.length + ' 条');
    if (!red.length) bad++;
  };
  const MINE = 'cloudfunctions/ai/mine.js';
  // 改前版本：git 里最近一版不含 sumT 的 mine.js
  let old = null;
  try {
    const hs = cp.execSync('git log --format=%H -- ' + MINE, { cwd: path.join(__dirname, '..') }).toString().trim().split('\n');
    for (const h of hs) { const t = cp.execSync('git show ' + h + ':' + MINE, { cwd: path.join(__dirname, '..'), maxBuffer: 1 << 24 }).toString(); if (t.indexOf('const sumT') < 0) { old = t; break; } }
  } catch (e) { old = null; }
  if (old) await run('整个 mine.js 换回改前版本（车数、两格库存、外发失败／待核实）', [{ file: MINE, whole: old }]);
  else { total++; console.log('  ❌ 反证 找不到改前版本的 mine.js'); bad++; }
  await run('出库吨漏掉直发', [{ file: MINE, from: "(o.mode === 'out' || o.mode === 'direct')", to: "o.mode === 'out'" }]);
  await run('入库吨不限本周', [{ file: MINE, from: "isIn(o) && inSpan(o, weekStart, today)", to: "isIn(o)" }]);
  await run('今日出库不限今天', [{ file: MINE, from: "isOut(o) && inSpan(o, today, today)", to: "isOut(o) && inSpan(o, '2000-01-01', today)" }]);
  await run('在途不扣已出库', [{ file: MINE, from: "(shipped[String(p._id)] || 0)", to: "0" }]);
  await run('在途把待批计划也算', [{ file: MINE, from: "p.status === 'approved' && String(p.planDate", to: "p.status !== 'rejected' && String(p.planDate" }]);
  await run('在途不限 30 天', [{ file: MINE, from: "String(p.planDate || '') >= cut)", to: "true)" }]);
  await run('业务经理库存也给三格', [{ file: MINE, from: "if (role === 'boss') {\n        cells = [];", to: "if (true) {\n        cells = [];" }]);
  await run('今日失败不限今天', [{ file: MINE, from: "state: FAILS, updatedAt: cmd.gte(today) }", to: "state: FAILS }" }]);
  await run('待重试把顺延也数', [{ file: MINE, from: "regexp: '^RETRY_'", to: "regexp: '^(RETRY_|DAILY_CAP)'" }]);
  await run('累计只数 failed', [{ file: MINE, from: "const all = await cnt(() => OB().where({ state: FAILS })", to: "const all = await cnt(() => OB().where({ state: 'failed' })" }]);
  await run('前端不接盯出入', [{ file: 'miniprogram/pages/aiask/aimine.js', from: "empty: !cards.length, io: io", to: "empty: !cards.length, io: null" }]);
  console.log(bad ? ('\n❌ d3190 有 ' + bad + ' 处不对（共 ' + n + ' 条正例，反证 ' + redN + '/' + total + ' 全红）') : ('\n✅ d3190 正例全过，反证 ' + redN + '/' + total + ' 全红'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
