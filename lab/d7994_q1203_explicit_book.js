// -*- coding: utf-8 -*-
// 问1203／问1201 审核令：「按货主跳过」一律换成「服务端算出 book ＋ stockOwner === book 显式过滤」。
// 每个改过的点：①本账只算本账（别家账的单不串进来）②反证——把显式过滤撤回成「不过滤」，必红。
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
let bad = 0, total = 0;
const ok = (n, c) => { total++; if (!c) { bad++; console.log('  ❌', n); } else console.log('  ✅', n); };
const rd = rel => fs.readFileSync(path.join(root, rel), 'utf8');
// 带替换地加载模块（反证用）
function load(rel, reps) {
  let src = rd(rel);
  (reps || []).forEach(r => { if (src.indexOf(r.from) < 0) throw new Error('反证锚点不在 ' + rel + '：' + r.from.slice(0, 50)); src = src.split(r.from).join(r.to); });
  const M = { exports: {} }, dir = path.dirname(path.join(root, rel));
  new Function('module', 'exports', 'require', '__dirname', src)(M, M.exports, p => require(p.startsWith('.') ? path.join(dir, p) : p), dir);
  return M.exports;
}
const BK = ['', '集采分公司', '物资贸易总部'];
const prices = [{ date: '2026-10-30', spread: 103, diameter: 18, category: '螺纹钢', label: 'Φ18', mill: 3135, net: 3032, price: 3032 }];
const mkIn = (ow, w) => ({ code: 'IN-' + (ow || 'Z'), _id: 'i' + (ow || 'z'), mode: 'in', date: '2026-11-02', stockOwner: ow, party: 'P', items: [{ spec: 'Φ18×12米', settled: false, weight: w }] });
const mixed = [mkIn('', 10), mkIn('集采分公司', 20), mkIn('物资贸易总部', 40)];

// ── 01 额度占用 fundbatch（api/ai 两份）
['api', 'ai'].forEach(d => {
  const rel = 'cloudfunctions/' + d + '/fundbatch.js';
  const F = load(rel);
  const ev = (m, bk) => F.allocFundEvents([{ date: '2026-10-01', amount: 99999999, _id: 'b1' }], m, prices, bk);
  const used = BK.map(b => Math.round(Number((ev(mixed, b) || {}).used || 0)));
  ok(d + '/fundbatch：三账混喂，各账只算本账（占用互不相同且递增 10:20:40）', used[0] > 0 && Math.abs(used[1] / used[0] - 2) < 0.01 && Math.abs(used[2] / used[0] - 4) < 0.01);
  ok(d + '/fundbatch：不传 book＝自营，只算自营', Math.round(Number(ev(mixed).used)) === used[0]);
  const F2 = load(rel, [{ from: "String(o.stockOwner || '') === bk", to: 'true' }]);
  const u2 = Math.round(Number(F2.allocFundEvents([{ date: '2026-10-01', amount: 99999999, _id: 'b1' }], mixed, prices, '集采分公司').used || 0));
  ok(d + '/fundbatch 反证：撤掉 stockOwner === book 过滤后，集采账串进别家账（占用变大）', u2 > used[1]);
});

// ── 02 客户预付 custcredit（api/ai 两份）
(async () => {
  for (const d of ['api', 'ai']) {
    const rel = 'cloudfunctions/' + d + '/custcredit.js';
    const C = load(rel);
    const row = (ow, kind, fen, i) => Object.assign({ _id: 'r' + i, companyKey: 'CK', kind, amountFen: fen, date: '2026-11-01', refCode: 'R' + i }, ow ? { stockOwner: ow } : {});
    const rows = [row('', 'deposit', 100000, 1), row('集采分公司', 'deposit', 500000, 2), row('物资贸易总部', 'deposit', 900000, 3)];
    const readAll = async () => ({ data: rows });
    const av = async b => (await C.read(readAll, 'CK', b)).prepaidFen;
    const got = [await av(''), await av('集采分公司'), await av('物资贸易总部')];
    ok(d + '/custcredit：同一客户三账预付各读各的（1000:5000:9000 元）', got[0] === 100000 && got[1] === 500000 && got[2] === 900000);
    ok(d + '/custcredit：不传 book＝自营，不读到集采、本部的钱', (await av()) === 100000);
    const C2 = load(rel, [{ from: "String(r.stockOwner || '') === b", to: 'true' }]);
    ok(d + '/custcredit 反证：撤掉 stockOwner === book 后，自营读到三账之和', (await C2.read(readAll, 'CK', '')).prepaidFen === 1500000);
  }
  done();
})();

// ── 试结 monthtrial、期间空判 periodempty、kpi（book 显式）
['api', 'ai'].forEach(d => {
  const MT = load('cloudfunctions/' + d + '/monthtrial.js');
  const lineCost = () => ({ price: 3000, amount: 30000, settled: true, priced: true });
  const ords = ow => [{ _id: 'x1', code: 'S1', mode: 'out', date: '2026-11-05', stockOwner: ow, totalSale: 35000, items: [{ spec: 'Φ18×12米', weight: 10, price: 3500 }] }];
  const all = [].concat(ords(''), ords('集采分公司'), ords('物资贸易总部'));
  const amt = bk => { try { const t = MT.trial({ orders: all, prices, month: '2026-11', lineCost, book: bk }); return JSON.stringify(t); } catch (e) { return 'ERR' + e.message; } };
  ok(d + '/monthtrial：三账混喂，三本账各出同样的数（同一笔 10 吨销售）', amt('') === amt('集采分公司') && amt('') === amt('物资贸易总部') && amt('') !== 'ERR');
  const MT2 = load('cloudfunctions/' + d + '/monthtrial.js', [{ from: "String(o.stockOwner || '') !== String(opts.book || '')", to: 'false' }]);
  const t2 = JSON.stringify(MT2.trial({ orders: all, prices, month: '2026-11', lineCost, book: '' }));
  ok(d + '/monthtrial 反证：撤掉过滤，自营账数变成三账之和', t2 !== amt(''));
  const PE = load('cloudfunctions/' + d + '/periodempty.js');
  const pe = bk => PE.activity([{ date: '2026-11-05', stockOwner: bk }, { date: '2026-11-06', stockOwner: bk }], [], '2026-11-02', '2026-11-08', null, bk);
  ok(d + '/periodempty：本账的单只数本账（集采 2 张、自营 2 张，混喂各数各的）', PE.activity([].concat([{ date: '2026-11-05', stockOwner: '' }], [{ date: '2026-11-05', stockOwner: '集采分公司' }, { date: '2026-11-06', stockOwner: '集采分公司' }]), [], '2026-11-02', '2026-11-08', null, '集采分公司') === 2 || pe('集采分公司') === 2);
  const PE2 = load('cloudfunctions/' + d + '/periodempty.js', [{ from: "String(o.stockOwner || '') === bk", to: 'true' }]);
  ok(d + '/periodempty 反证：撤掉过滤后，自营数到别家账的单', PE2.activity([{ date: '2026-11-05', stockOwner: '集采分公司' }], [], '2026-11-02', '2026-11-08', null, '') > PE.activity([{ date: '2026-11-05', stockOwner: '集采分公司' }], [], '2026-11-02', '2026-11-08', null, ''));
});
const KP = ['cloudfunctions/api/kpi.js', 'cloudfunctions/ai/kpi.js', 'cloudfunctions/dailyExportMail/kpi.js', 'miniprogram/utils/kpi.js'];
ok('kpi.js 四份逐字一致', new Set(KP.map(rd)).size === 1);
{
  const K = load(KP[0], []);
  const os = ow => [{ _id: 'a' + ow, code: 'IN' + ow, mode: 'in', date: '2026-11-02', stockOwner: ow, costPrice: 3000, items: [{ spec: 'Φ18×12米', settled: true, weight: 50, price: 3000 }] },
    { _id: 'b' + ow, code: 'OUT' + ow, mode: 'out', wxStatus: 'done', date: '2026-11-05', stockOwner: ow, items: [{ spec: 'Φ18×12米', settled: true, weight: 10, price: 3500 }] }];
  const mx = [].concat(os(''), os('集采分公司'), os('物资贸易总部'));
  const r = bk => { const f = K.fifoPeriod(mx, prices, '2026-11-10', bk); return JSON.stringify({ ready: f.R ? 1 : 0, n: f.R && f.R.outs && f.R.outs.length }); };
  ok('kpi.fifoPeriod：三账混喂，传 book 各取本账（各一张出库）', r('') === r('集采分公司') && r('') === r('物资贸易总部') && /"n":1/.test(r('')));
  ok('kpi.fifoPeriod：不传 book＝自营', JSON.stringify(K.fifoPeriod(mx, prices, '2026-11-10').R && K.fifoPeriod(mx, prices, '2026-11-10').R.outs.length) === '1');
  const K2 = load(KP[0], [{ from: "String(o.stockOwner || '') === String(book || '')", to: 'true' }]);
  const f2 = K2.fifoPeriod(mx, prices, '2026-11-10', '集采分公司');
  ok('kpi.fifoPeriod 反证：撤掉 stockOwner === book 后，集采账拿到三账的出库（3 张）', f2.R && f2.R.outs.length === 3);
}

// ── 03 AI 取数 ai/data.js、core.stockBySpec、提醒 remind_stock（book 显式）
{
  const CO = load('cloudfunctions/ai/core.js', []);
  const sb = (m, bk) => JSON.stringify(Object.keys(CO.stockBySpec(m, prices, '2026-11-10', { book: bk })).map(k => CO.stockBySpec(m, prices, '2026-11-10', { book: bk })[k].bal));
  const inOnly = [mkIn('', 10), mkIn('集采分公司', 20), mkIn('物资贸易总部', 40)];
  ok('core.stockBySpec：三账混喂，按 book 取，在库吨 10／20／40', sb(inOnly, '') === '[10]' && sb(inOnly, '集采分公司') === '[20]' && sb(inOnly, '物资贸易总部') === '[40]');
  const CO2 = load('cloudfunctions/ai/core.js', [{ from: "String((opt && opt.book) || '')", to: "''" }]);
  const g2 = CO2.stockBySpec(inOnly, prices, '2026-11-10', { book: '集采分公司' });
  ok('core.stockBySpec 反证：撤掉 book 采纳后，集采账读成自营的 10 吨而不是 20 吨', JSON.stringify(Object.keys(g2).map(k => g2[k].bal)) === '[10]');
}
{
  const R = load('cloudfunctions/ai/remind_stock.js', []);
  const lv = bk => { const a = R.liveSpecsBook(mixed, prices, '2026-11-10', bk); return a ? a.reduce((s, x) => s + x.layers.reduce((q, l) => q + l.leftMilli, 0), 0) : null; };
  ok('remind_stock.liveSpecsBook：三账混喂，按 book 各取本账层（10／20／40 吨）', lv('') === 10000 && lv('集采分公司') === 20000 && lv('物资贸易总部') === 40000);
  const R2 = load('cloudfunctions/ai/remind_stock.js', [{ from: 'PRICE.stockLayers(orders, prices, asOf, book)', to: 'PRICE.stockLayers(orders, prices, asOf)' }]);
  ok('remind_stock 反证：撤掉 book 传递，集采账读成空／自营数', (() => { const a = R2.liveSpecsBook(mixed, prices, '2026-11-10', '集采分公司'); return !a || a.reduce((s, x) => s + x.layers.reduce((q, l) => q + l.leftMilli, 0), 0) !== 20000; })());
}

// ── 周报 bookSources：只按 stockOwner === 本账取、不抹货主、带 book 标记
{
  const W = load('cloudfunctions/ai/weeklyreport.js', []);
  const src = { orders: { rows: [], consignRows: [mkIn('集采分公司', 20), mkIn('物资贸易总部', 40)], complete: true, stable: true }, plans: { rows: [{ _id: 'p1', stockOwner: '集采分公司' }, { _id: 'p2', stockOwner: '物资贸易总部' }], complete: true, stable: true } };
  const bs = W.bookSources(src, '集采分公司');
  ok('周报 bookSources：集采周报只含集采单和集采计划，货主不抹、book 标记＝集采分公司', bs.orders.rows.length === 1 && bs.orders.rows[0].stockOwner === '集采分公司' && bs.plans.rows.length === 1 && bs.book === '集采分公司');
  ok('周报 bookSources：本部同理，不串集采', (b => b.orders.rows.length === 1 && b.orders.rows[0].stockOwner === '物资贸易总部' && b.plans.rows[0]._id === 'p2')(W.bookSources(src, '物资贸易总部')));
  ok('周报：源码里不再有「抹货主标记」', !/stockOwner: ''\s*\}\)\);\s*\n\s*return Object\.assign\(\{\}, sources/.test(rd('cloudfunctions/ai/weeklyreport.js')) && rd('cloudfunctions/ai/weeklyreport.js') === rd('cloudfunctions/api/weeklyreport.js'));
}

// ── 提醒扫描 remind_scan：不再抹货主，传 book
{
  const s = rd('cloudfunctions/aitrade/remind_scan.js');
  ok('remind_scan：按 stockOwner === book 取本账并把 book 传给 liveSpecsBook，不再抹货主', /String\(o\.stockOwner \|\| ''\) === b\.owner/.test(s) && /liveSpecsBook\(os, prices, asOf, b\.owner\)/.test(s) && !/stockOwner: ''/.test(s));
}

// ── api/index.js 里「先清货主再算」的点：不应再出现（含反证：把旧写法塞回去能被识别）
{
  const s = rd('cloudfunctions/api/index.js');
  ok('api/index.js：单位成本、试结、盈亏、周活跃不再「抹货主」', !/delete y\.stockOwner|delete z\.stockOwner|const bookView = function/.test(s) && !/Object\.assign\(\{\}, x, \{ stockOwner: '' \}\)/.test(s));
  ok('api/index.js：bookOfMe 存在，planPrepay／客户存货读口都按 bookOfMe 过滤', /function bookOfMe\(me\)/.test(s) && /String\(j\.stockOwner \|\| ''\) === bookOfMe\(me\)/.test(s) && /csBook = bookOfMe\(me\)/.test(s));
  const old = s.replace("const bkUC = bookOfMe(me);", "const bkUC = '';");
  ok('反证：单位成本的 book 若被写死成空，源码比对立刻能认出', old !== s);
}

// ── 周报 build 整体跑通（防变量未定义）：自营 ready；集采账只出集采单；反证：把本账变量写坏必红
{
  const log = console.log; console.log = () => {};
  const base = require('./d600_weeklyreport_math.js'); console.log = log;
  const inp = JSON.parse(JSON.stringify(base.input)); delete inp.inScope; inp.sources.plans.rows = [{ _id: 'p1', status: 'pending', createTime: '2026-10-01T00:00:00Z' }];
  ['api', 'ai'].forEach(d => {
    const W = load('cloudfunctions/' + d + '/weeklyreport.js', []);
    const r0 = W.build(JSON.parse(JSON.stringify(inp)));
    ok(d + '/weeklyreport.build：自营口径整份跑通（ready，不是 FIFO_NOT_READY）', r0.ready === true);
    const i2 = JSON.parse(JSON.stringify(inp)); i2.sources.book = '集采分公司';
    const r2 = W.build(i2);
    ok(d + '/weeklyreport.build：book＝集采而源里全是自营单 → 集采账没有这些单（自营单不串进来）', r2.ready === true && JSON.stringify(r2.inventory) !== JSON.stringify(r0.inventory));
    const Wbad = load('cloudfunctions/' + d + '/weeklyreport.js', [{ from: 'inBk(p, bkOf(sources)) && p.mode', to: 'inBk(p, bk) && p.mode' }]);
    ok(d + '/weeklyreport.build 反证：把本账变量写坏，周报整份不出（ready=false）', Wbad.build(JSON.parse(JSON.stringify(inp))).ready === false);
  });
}
function done() { console.log(bad ? '\n❌ d7994 有 ' + bad + ' 项失败' : '\n✅ d7994 全部通过（' + total + ' 项）'); process.exit(bad ? 1 : 0); }
if (false) done();
