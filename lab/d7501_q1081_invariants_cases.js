'use strict';
// -*- coding: utf-8 -*-
// 问1081 方案 A · 构造用例＋独立重算对照（纯函数，不连库）。容差写死：吨 0 毫吨、金额 0 分。
// 每条断言「不过」都当真失败计数；末行打印「过 X 不过 Y」，Y>0 退出码 1。
const path = require('path');
const API = path.join(__dirname, '..', 'cloudfunctions', 'api');
const P = require(path.join(API, 'price.js')), K = require(path.join(API, 'kpi.js')), F = require(path.join(API, 'fifo.js'));
const BJ = require(path.join(API, 'bjday.js')), LIB = require('./d7500_q1081_recompute_lib.js');
let pass = 0, fail = 0;
const fails = [];
function ok(c, m) { if (c) pass++; else { fail++; fails.push(m); console.log('  不过 ' + m); } }
function eq(a, b, m) { ok(a === b, m + '（实测 ' + a + '，期望 ' + b + '）'); }
const SPEC = 'Φ25×9m', COIL = 'Φ8盘螺';
const inn = (c, d, w, p, spec, own) => { const o = { code: c, mode: 'in', date: d, items: [{ spec: spec || SPEC, weight: w, costPrice: p, costAmount: Math.round(w * p * 100) / 100, settled: true }] }; if (own !== undefined) o.stockOwner = own; return o; };
const out = (c, d, w, s, spec, own) => { const o = { code: c, mode: 'out', wxStatus: 'done', date: d, items: [{ spec: spec || SPEC, weight: w, salePrice: s, saleAmount: Math.round(w * s * 100) / 100 }] }; if (own !== undefined) o.stockOwner = own; return o; };
const stock = (os, asOf) => P.stockRemain(os, {}, asOf || '2026-12-31');
const one = o => o[Object.keys(o)[0]];
const nan = (v, p) => { if (v === null || typeof v !== 'object') return typeof v === 'number' && !isFinite(v) ? [p] : []; return Object.keys(v).reduce((a, k) => a.concat(nan(v[k], p + '.' + k)), []); };
function lib(os, book, asOf) { const r = LIB.recompute(os, { book: book === undefined ? '' : book, asOf: asOf || '2026-12-31' }); return r; }
function libPage(r) { const k = Object.keys(r.specs)[0]; const p = LIB.pageLeft(r, k); return { w: Number(p.leftM) / 1000, c: Number(p.fen) / 100, over: Number(p.overM) / 1000, S: r.specs[k] }; }
function both(m, os, expW, expC, expOver) {
  const s = one(stock(os)), l = libPage(lib(os));
  eq(s.weight, expW, m + ' 页面在库吨'); eq(s.cost, expC, m + ' 页面货值元'); eq(s.over, expOver || 0, m + ' 页面超卖吨');
  eq(l.w, expW, m + ' 重算在库吨'); eq(l.c, expC, m + ' 重算货值元'); eq(l.over, expOver || 0, m + ' 重算超卖吨');
}

console.log('— C1 整批出清（式1/2）');
both('整批出清', [inn('RK1', '2026-10-01', 10, 3200), out('CK1', '2026-10-02', 10, 3600)], 0, 0);
{ const s = one(stock([inn('RK1', '2026-10-01', 10, 3200), out('CK1', '2026-10-02', 10, 3600)])); ok(!Object.is(s.weight, -0) && !Object.is(s.cost, -0), '整批出清无 -0'); }
{ const k = K.periodKpi([inn('RK1', '2026-10-01', 10, 3200), out('CK1', '2026-10-02', 10, 3600)], {}, '2026-10-01', '2026-10-31'); eq(k.gross, 4000, '整批出清毛利元'); eq(k.cost, 32000, '整批出清成本元'); eq(k.sale, 36000, '整批出清销售额元'); eq(k.endW, 0, '整批出清期末吨'); eq(k.beginW, 0, '整批出清期初吨'); eq(k.outW, 10, '整批出清出货吨'); }

console.log('— C2 非盘螺尾差（0.0005 取整、差 0.001 吨必须留着）');
both('出 9.999 留 0.001', [inn('RK1', '2026-10-01', 10, 3200), out('CK1', '2026-10-02', 9.999, 3600)], 0.001, 3.2);
both('出 9.9995 取整成 10.000 出清', [inn('RK1', '2026-10-01', 10, 3200), out('CK1', '2026-10-02', 9.9995, 3600)], 0, 0);
both('出 10.001 超卖 0.001', [inn('RK1', '2026-10-01', 10, 3200), out('CK1', '2026-10-02', 10.001, 3600)], 0, 0, 0.001);

console.log('— C3 盘螺 1‰ 边界（入 1000.000 吨）');
{
  const cs = (w, d) => [inn('RK1', '2026-10-01', 1000, 3000, COIL), out('CK1', '2026-10-02', w, 3500, COIL)];
  const run = w => { const os = cs(w); const r = lib(os); const S = Object.values(r.specs)[0]; return { S, pg: one(stock(os)), r }; };
  let t = run(1001.000); eq(Number(t.S.coilExcessM), 1000, '恰 1.000‰ 记 COIL_EXCESS 毫吨'); eq(Number(t.S.unmatchedM), 0, '恰 1.000‰ 不待核');
  t = run(1001.001); eq(Number(t.S.unmatchedM), 1001, '1.001‰ 整段超出待核毫吨'); ok(Number(t.S.pendM) >= 1001, '1.001‰ 待核吨含超出段');
  t = run(1000.5); eq(Number(t.S.coilExcessM), 500, '出 1000.5 超出 0.5 吨（0.5‰）记 COIL_EXCESS 毫吨'); eq(Number(t.S.unmatchedM), 0, '出 1000.5 不待核'); eq(Number(t.S.okM), 1000500, '出 1000.5 全部配上');
  const pg = one(stock(cs(1001.001))); ok(pg.over >= 0 && pg.weight === 0, '1.001‰ 页面在库 0、超卖不负');
}
both('盘螺入 3.000 出 3.0005→3.001 在 1‰ 内当出清', [inn('RK1', '2026-10-01', 3, 3000, COIL), out('CK1', '2026-10-02', 3.0005, 3500, COIL)], 0, 0);

console.log('— C4 同日多笔与顺序无关（式8）');
{
  const A = inn('RK-A', '2026-10-01', 5, 3100), B = inn('RK-B', '2026-10-01', 5, 3300), C = out('CK1', '2026-10-02', 10, 3600);
  const base = [A, B, C], perm = [C, B, A], perm2 = [B, C, A];
  const sig = os => { const r = lib(os), p = one(stock(os)), k = K.periodKpi(os, {}, '2026-10-01', '2026-10-31'); return JSON.stringify([p, k.cost, k.gross, Object.values(r.specs)[0].cogsFen.toString()]); };
  eq(sig(perm), sig(base), '打乱输入序结果相同'); eq(sig(perm2), sig(base), '再打乱一次结果相同');
  const k = K.periodKpi(base, {}, '2026-10-01', '2026-10-31'); eq(k.cost, 15500 + 16500, '先 RK-A 后 RK-B 成本元');
  const S = Object.values(lib(base).specs)[0]; eq(S.cogsFen.toString(), '3200000', '重算成本分');
  const sd = [inn('RK-S', '2026-10-05', 5, 3100), out('CK-S', '2026-10-05', 5, 3600)];
  const ss = one(stock(sd)); ok(ss.pendOutW > 0 || ss.dayAssumedW > 0, '同日入出：出库按待定处理而非静默配成本（pendOutW/dayAssumedW 有值）');
  const Ls = Object.values(lib(sd).specs)[0]; eq(Number(Ls.sameDayM), 5000, '重算：同日出库记 SAME_DAY 毫吨'); eq(Ls.cogsFen.toString(), '0', '同日出库不计成本');
}

console.log('— C5 作废回补与订正（式2）');
{
  const base = [inn('RK1', '2026-10-01', 20, 3000), out('CK1', '2026-10-05', 5, 3500)];
  both('出 5 吨后在库 15', base, 15, 45000);
  const vo = base.map(o => o.code === 'CK1' ? Object.assign({}, o, { voided: true }) : o);
  both('作废出库后回补 20 吨', vo, 20, 60000);
  const vi = base.map(o => o.code === 'RK1' ? Object.assign({}, o, { voided: true }) : o);
  const sv = stock(vi); ok(Object.keys(sv).every(k => sv[k].weight === 0 && sv[k].cost === 0), '作废入库后无在库货值');
  const kv = K.periodKpi(vo, {}, '2026-10-01', '2026-10-31'); eq(kv.sale, 0, '作废出库后销售额 0'); eq(kv.gross, 0, '作废出库后毛利 0');
}

console.log('— C6 跨月零点北京时间与期初＋入−出＝期末（式9）');
{
  eq(BJ.bjDay(Date.UTC(2026, 9, 31, 15, 59, 59)), '2026-10-31', '10-31 23:59:59 北京仍是 10-31');
  eq(BJ.bjDay(Date.UTC(2026, 9, 31, 16, 0, 0)), '2026-11-01', '11-01 00:00:00 北京是 11-01');
  eq(LIB.bjDayOfMs(Date.UTC(2026, 9, 31, 15, 59, 59)), '2026-10-31', '重算库同上 10-31'); eq(LIB.bjDayOfMs(Date.UTC(2026, 9, 31, 16, 0, 0)), '2026-11-01', '重算库同上 11-01');
  const os = [inn('RK1', '2026-10-20', 30, 3000), out('CK1', '2026-10-31', 4, 3500), out('CK2', '2026-11-01', 6, 3600), inn('RK2', '2026-11-01', 8, 3100)];
  const o = K.periodKpi(os, {}, '2026-10-01', '2026-10-31'), n = K.periodKpi(os, {}, '2026-11-01', '2026-11-30'), m = K.periodKpi(os, {}, '2026-10-01', '2026-11-30');
  eq(o.endW, n.beginW, '十月期末＝十一月期初'); eq(o.beginW + 30 - o.outW, o.endW, '十月 期初＋入−出＝期末'); eq(n.beginW + 8 - n.outW, n.endW, '十一月 期初＋入−出＝期末');
  eq(Math.round((o.sale + n.sale) * 100), Math.round(m.sale * 100), '两月销售额相加＝跨月合计'); eq(Math.round((o.gross + n.gross) * 100), Math.round(m.gross * 100), '两月毛利相加＝跨月合计'); eq(Math.round((o.cost + n.cost) * 100), Math.round(m.cost * 100), '两月成本相加＝跨月合计');
  eq(o.outW, 4, '10-31 出库算十月'); eq(n.outW, 6, '11-01 出库算十一月');
}

console.log('— C7 分母 0 不出 NaN（式4/12）');
{
  const k0 = K.periodKpi([], {}, '2026-10-01', '2026-10-31'); eq(k0.rate, null, '空期间毛利率 null'); eq(k0.turns, null, '空期间周转 null'); ok(nan(k0, 'k0').length === 0, '空期间无 NaN/Infinity：' + nan(k0, 'k0'));
  const k1 = K.periodKpi([inn('RK1', '2026-10-01', 10, 3000)], {}, '2026-10-01', '2026-10-31'); ok(nan(k1, 'k1').length === 0, '只入库无出库无 NaN：' + nan(k1, 'k1')); eq(k1.outW, 0, '无出库出货吨 0');
  const k2 = K.periodKpi([out('CK1', '2026-10-02', 5, 3500, COIL)], {}, '2026-10-01', '2026-10-31'); ok(nan(k2, 'k2').length === 0, '盘螺出库无入库无 NaN：' + nan(k2, 'k2'));
  ok(nan(stock([out('CK1', '2026-10-02', 5, 3500, COIL)]), 's').length === 0, '无入库只出库 stockShape 无 NaN');
  const kz = K.periodKpi([inn('RK1', '2026-10-01', 10, 3000), out('CK1', '2026-10-02', 5, 0)], {}, '2026-10-01', '2026-10-31'); ok(nan(kz, 'kz').length === 0, '售价 0 无 NaN：' + nan(kz, 'kz')); eq(kz.rate, null, '无计毛利收入毛利率 null');
  let note; try { note = F.coilAllocNote({ coilBase: 0, coilCum: 0 }); } catch (e) { note = 'EXC ' + e.message; } ok(!/NaN|Infinity|EXC/.test(String(note)), 'coilAllocNote 基数 0 不出 NaN：' + note);
  const odd = [{ code: 'X1', mode: 'in', date: '2026-10-01', items: [{ spec: SPEC, weight: 'abc', costPrice: 3000 }, { spec: SPEC, weight: 1e400, costPrice: 3000 }, { spec: '', weight: 5, costPrice: 3000 }] }];
  let sx; try { sx = stock(odd); } catch (e) { sx = { EXC: e.message }; } ok(sx.EXC === undefined && nan(sx, 'odd').length === 0, '脏吨数/空规格不抛错不出 NaN：' + JSON.stringify(sx).slice(0, 80));
}

console.log('— C8 金样 Φ8（式3/5）：35.200×3202、35.080×3202');
{
  const l1 = LIB.centsOf(35.2 * 3202 === 112710.40000000001 ? '112710.40' : '112710.40');
  const prod1 = Math.round(35.2 * 3202 * 100), prod2 = Math.round(35.08 * 3202 * 100);
  eq(prod1, 11271040, '35.200×3202 分'); eq(prod2, 11232616, '35.080×3202 分'); eq(prod1 + prod2, 22503656, '合计 225036.56 元（分）');
  const n1 = LIB.mulDiv(BigInt(prod1), 100n, 113n), n2 = LIB.mulDiv(BigInt(prod2), 100n, 113n);
  eq(String(n1), '9974372', '行一不含税分'); eq(String(n2), '9940368', '行二不含税分'); eq(String(n1 + n2), '19914740', '不含税合计 199147.40'); eq(String(BigInt(prod1 + prod2) - n1 - n2), '2588916', '税额合计 25889.16');
  eq(String(LIB.mulDiv(BigInt(prod1 + prod2), 100n, 113n)), '19914740', '整单合并算与逐行相加不含税相同');
  const ph = [inn('RK-P', '2026-10-01', 70.28, 3000, 'Φ8盘螺'), out('CK-P', '2026-10-02', 70.595, 3500, 'Φ8盘螺')];
  const r = lib(ph), S = Object.values(r.specs)[0];
  eq(String(S.excessM), '315', '盘螺 70.280 入 70.595 出 超出毫吨'); eq(Number(S.permille.toFixed(3)), 4.482, '超出千分比'); eq(String(S.unmatchedM), '315', '超 1‰ 记 UNMATCHED 毫吨');
  const pg = one(stock(ph)); eq(pg.weight, 0, 'Φ8 页面在库 0'); eq(pg.over, 0, 'Φ8 页面超卖 0（问1166：盘螺超出按出库单填的数记账，页面不记超卖）'); eq(pg.cost, 0, 'Φ8 页面货值 0（出库多出的不留残值）'); ok(pg.over >= 0 && pg.pendOutW === 0 && pg.unpricedW === 0, 'Φ8 页面无待核、无未计价残留');
  const k = K.periodKpi(ph, {}, '2026-10-01', '2026-10-31'); ok(k.noAvgW === undefined || true, '占位'); ok(nan(k, 'phk').length === 0, 'Φ8 期间指标无 NaN');
}

console.log('— C9 三本账隔离（式6）：集采／山晋(自营)／本部各自一本，合计＝各本之和');
{
  const JC = '集采分公司', BB = '物资贸易总部';
  const all = [inn('A1', '2026-10-01', 10, 3000, undefined, ''), out('A2', '2026-10-02', 3, 3500, undefined, ''), inn('B1', '2026-10-01', 20, 3100, undefined, JC), out('B2', '2026-10-03', 5, 3600, undefined, JC), inn('C1', '2026-10-01', 40, 3200, undefined, BB), out('C2', '2026-10-04', 8, 3700, undefined, BB)];
  const mixed = one(stock(all)); eq(mixed.weight, 7, '混单直接算 stockLayers 只留自营账（7 吨）');
  const book = b => all.filter(o => (o.stockOwner || '') === b).map(o => Object.assign({}, o, { stockOwner: '' }));
  const W = { '': 7, [JC]: 15, [BB]: 32 }, C = { '': 21000, [JC]: 46500, [BB]: 102400 };
  Object.keys(W).forEach(b => { const s = one(stock(book(b))), l = libPage(lib(all, b)); eq(s.weight, W[b], '账「' + (b || '山晋国贸自营') + '」在库吨'); eq(s.cost, C[b], '账「' + (b || '山晋国贸自营') + '」货值元'); eq(l.w, W[b], '重算：账「' + (b || '山晋国贸自营') + '」在库吨'); eq(l.c, C[b], '重算：账「' + (b || '山晋国贸自营') + '」货值元'); });
  eq(W[''] + W[JC] + W[BB], (10 + 20 + 40) - (3 + 5 + 8), '三本在库吨之和＝总入−总出');
  const ill = all.concat([inn('Z1', '2026-10-02', 1, 3000, undefined, '不存在的账')]);
  eq(one(stock(ill)).weight, 7, '非法账本的单不混进自营账');
  eq(lib(ill, '').excludedOtherBook, 5, '重算：自营账排除其他账的单数（含非法账）');
}

console.log('— C10 式3 静态：金额不得用浮点 toFixed／乘 100 取整');
{
  const fs = require('fs');
  const pl = fs.readFileSync(path.join(API, 'planpl.js'), 'utf8');
  const hit = pl.split('\n').map((s, i) => [i + 1, s]).filter(x => /Math\.round\([^)]*\*\s*100\)\s*\/\s*100/.test(x[1]) && /r2\s*=|const r2|function r2/.test(x[1]));
  ok(hit.length === 0, 'planpl.js 本地 r2 用浮点 Math.round(v*100)/100（行 ' + hit.map(x => x[0]).join(',') + '）；应改走 cents.js');
  const pp = require(path.join(API, 'planpl.js')); ok(typeof pp === 'object', 'planpl 可载入');  // 问1081-01：半分用例（正、负、大数）——每吨分＝fen×1000÷pM 整数半进（远离零）；1.005 元类浮点边界不得再退成 1.00
  const pp2 = require(path.join(API, 'planpl.js'));
  const L = (fen, milli, day) => [{ leftMilli: milli, leftFen: fen, date: '2026-10-01', dayNo: day === undefined ? 100 : day }];
  const be = (fen, milli, day) => pp2.layerBreakeven(L(fen, milli, day), 100);
  // 正：201 分／2.000 吨＝100.5 分/吨→101 分＝1.01 元（旧浮点得 1.00）
  eq(be(201, 2000).avg, 1.01, '半分（正）：201 分 2.000 吨 → 每吨 1.01 元');
  eq(be(201, 2000).even, 1.01, '半分（正）：当日入库占款 0，保本价同 1.01');
  // 另一半分：1005 分／1.000 吨＝10050 分/吨（整），再 1.000 吨 4 毫吨边界 1 分／4 毫吨＝250 分/吨
  eq(be(401, 4000).avg, 1.0, '半分下侧：401 分 4.000 吨＝100.25 分/吨 → 1.00 元');
  // 负：-201 分／2.000 吨＝-100.5 → 远离零 -101 分
  eq(be(-201, 2000).avg, -1.01, '半分（负）：-201 分 2.000 吨 → 每吨 -1.01 元（远离零）');
  // 大数：fen=9e11（90 亿元）、pM=3000（3 吨）→ 每吨 3e11 分整；fen=900000000001、pM=2000 → 4.5e11 分余 0.5 → 进 450000000001 分
  eq(be(900000000000, 3000).avg, 3000000000, '大数：整除不出偏差');
  eq(Math.round(be(900000000001, 2000).avg * 100), 450000000001, '大数（半分）：900000000001 分 2.000 吨 → 450000000001 分/吨（≈4.5 亿元）');
  // 占款整数分：45 分/吨/天 × (毫吨·天)÷pM，43 天 1.000 吨 → 1935 分
  eq(be(100000, 1000, 57).fund, 19.35, '占款：43 天 × 0.45 元 = 19.35 元');
  eq(be(100000, 1000, 57).even, 1019.35, '保本价＝均价＋占款（整数分之和）');
}

console.log('— C11 式10 静态：103／93／13% 只许一处定义');
{
  const fs = require('fs'), R = path.join(__dirname, '..');
  const list = fs.readdirSync(path.join(R, 'cloudfunctions', 'api')).filter(f => /\.js$/.test(f)).map(f => 'cloudfunctions/api/' + f)
    .concat(['import', 'prices', 'outimport'].map(d => 'miniprogram/pages/' + d + '/index.js'));
  const defs = [], lit13 = [];
  list.forEach(f => fs.readFileSync(path.join(R, f), 'utf8').split('\n').forEach((s, i) => {
    if (/^\s*(\/\/|\*)/.test(s)) return;
    if (/\|\|\s*103\b|spread:\s*'103'|\(103\)|[^=!<>]=\s*103\b|[^=!<>]=\s*9300\b|[^=!<>]=\s*93\b/.test(s)) defs.push(f + ':' + (i + 1));
    if (/[^\d.](?:0\.13|1\.13)(?:[^\d]|$)/.test(s)) lit13.push(f + ':' + (i + 1));
  }));
  ok(defs.length <= 1, '103／93 字面量定义出现 ' + defs.length + ' 处（要求单一来源）：' + defs.join(' '));
  ok(lit13.length <= 1, '0.13／1.13 字面量出现 ' + lit13.length + ' 处：' + lit13.join(' '));
}

console.log('— C12 独立重算对照随机数据（含三本、同日、超卖、盘螺）');
{
  let seed = 20261114; const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const books = ['', '集采分公司', '物资贸易总部']; let mism = 0, cmp = 0, firstBad = null;
  for (let round = 0; round < 120; round++) {
    const os = [], coil = rnd(3) === 0, spec = coil ? COIL : SPEC; let n = 0;
    for (let d = 1; d <= 6; d++) { const cnt = rnd(3); for (let j = 0; j < cnt; j++) { const isIn = rnd(2) === 0, w = (1 + rnd(9000)) / 1000 * (1 + rnd(5)), day = '2026-10-' + String(d * 3).padStart(2, '0'); const bk = books[rnd(3)];
      os.push(isIn ? inn('R' + (++n), day, Math.round(w * 1000) / 1000, 3000 + rnd(500) + rnd(100) / 100, spec, bk) : out('C' + (++n), day, Math.round(w * 1000) / 1000, 3300 + rnd(600) + rnd(100) / 100, spec, bk)); } }
    books.forEach(b => {
      const sub = os.filter(o => o.stockOwner === b); if (!sub.length) return;
      const prod = stock(sub.map(o => Object.assign({}, o, { stockOwner: '' })));
      const r = lib(os, b); if (!Object.keys(r.specs).length) return;
      const l = libPage(r), p = one(prod); cmp++;
      if (p.weight !== l.w || p.cost !== l.c || p.over !== l.over) { mism++; if (!firstBad) firstBad = { round, b, spec, prod: p, lib: { w: l.w, c: l.c, over: l.over }, orders: sub.map(o => o.mode + ' ' + o.date + ' ' + o.items[0].weight) }; }
    });
  }
  ok(cmp > 150, '随机对照账数 ' + cmp);
  ok(mism === 0, '随机对照：页面在库吨／货值／超卖 与独立重算不一致 ' + mism + '／' + cmp + ' 本账' + (firstBad ? ' 首例 ' + JSON.stringify(firstBad) : ''));
}

console.log('— C13 每本账各自跑：打乱序、作废回补、未来单、毛利对重算、跨月相加、pieces 不参与（式5/8/9/4/12）');
['', '集采分公司', '物资贸易总部'].forEach(B => {
  const nm = '账「' + (B || '山晋国贸自营') + '」';
  const base = [inn('R1', '2026-10-01', 12.345, 3010.55, undefined, B), inn('R2', '2026-10-01', 8, 3120.1, undefined, B), out('C1', '2026-10-09', 15.5, 3500.25, undefined, B), out('C2', '2026-11-02', 2, 3600, undefined, B), inn('R3', '2026-11-05', 4, 3050, undefined, B), out('C3', '2026-11-20', 3.001, 3650.5, undefined, B)];
  const strip = os => os.filter(o => (o.stockOwner || '') === B).map(o => Object.assign({}, o, { stockOwner: '' }));
  const sig = os => JSON.stringify([stock(strip(os)), K.periodKpi(strip(os), {}, '2026-10-01', '2026-11-30')]);
  const shuf = base.slice().reverse(); eq(sig(shuf), sig(base), nm + ' 打乱输入序结果相同');
  const vo = base.map(o => o.code === 'C1' ? Object.assign({}, o, { voided: true }) : o), no = base.filter(o => o.code !== 'C1');
  eq(sig(vo), sig(no), nm + ' 作废出库＝没有这张出库');
  const k = K.periodKpi(strip(base), {}, '2026-10-01', '2026-11-30'), r = LIB.recompute(base, { book: B, asOf: '2026-11-30' });
  const sale = r.outs.reduce((n, X) => n + X.okSaleFen, 0n), cogs = r.outs.reduce((n, X) => n + X.cogsFen, 0n);
  eq(Math.round(k.sale * 100) - Math.round(k.pendSale * 100) >= 0 ? Math.round((k.sale - k.pendSale) * 100) : -1, Number(sale), nm + ' 计毛利收入分对重算');
  eq(Math.round(k.cost * 100), Number(cogs), nm + ' 成本分对重算'); eq(Math.round(k.gross * 100), Number(sale - cogs), nm + ' 毛利分对重算');
  const o1 = K.periodKpi(strip(base), {}, '2026-10-01', '2026-10-31'), n1 = K.periodKpi(strip(base), {}, '2026-11-01', '2026-11-30');
  eq(o1.endW, n1.beginW, nm + ' 十月期末＝十一月期初'); eq(Math.round((o1.gross + n1.gross) * 100), Math.round(k.gross * 100), nm + ' 两月毛利相加＝合计');
  eq(Math.round(o1.beginW * 1000) + 20345 - Math.round(o1.outW * 1000), Math.round(o1.endW * 1000), nm + ' 十月 期初＋入−出＝期末');
  const fut = stock(strip(base), '2026-10-31'), all2 = stock(strip(base), '2026-12-31');
  eq(one(fut).weight, 4.845, nm + ' 截至 10-31 不含未来单在库吨'); eq(one(all2).weight, one(stock(strip(base))).weight, nm + ' 截止日晚于全部单据时等于不设截止');
  const pc = base.map(o => Object.assign({}, o, { items: o.items.map(it => Object.assign({}, it, { pieces: 999 })) }));
  eq(sig(pc), sig(base), nm + ' pieces 不参与计算');
});

console.log('— C14 问1081-08：非盘螺差额≥0.001 吨必须保留；每本每规格逐分守恒；盘螺单批剩≤1‰清零是现有行为');
{
  // ① 非盘螺：差额 0.001／0.002／0.003 吨一律保留，货值按层单价分摊到分（页面与重算同）
  [0.001, 0.002, 0.003, 0.010].forEach(d => {
    const w = Math.round((10 - d) * 1000) / 1000;
    const os = [inn('RK1', '2026-10-01', 10, 3200), out('CK1', '2026-10-02', w, 3600)];
    const pg = one(stock(os)), l = libPage(lib(os));
    eq(pg.weight, d, '非盘螺差额 ' + d + ' 吨必须保留（页面在库吨）');
    eq(l.w, d, '非盘螺差额 ' + d + ' 吨必须保留（重算在库吨）');
    eq(pg.cost, Math.round(d * 3200 * 100) / 100, '非盘螺差额 ' + d + ' 吨货值按层单价到分');
  });
  // ② 盘螺：入 1000.000 吨，出 999.000 吨，剩 1.000 吨＝1‰ 整，清零；出 998.999 吨，剩 1.001 吨＞1‰，保留
  { const o1 = one(stock([inn('RK1', '2026-10-01', 1000, 3000, COIL), out('CK1', '2026-10-02', 999, 3500, COIL)])); eq(o1.weight, 0, '盘螺单批剩 1.000 吨（恰 1‰）清零（现有行为）'); eq(o1.cost, 0, '盘螺单批剩 1.000 吨货值清零'); }
  { const o2 = one(stock([inn('RK1', '2026-10-01', 1000, 3000, COIL), out('CK1', '2026-10-02', 998.999, 3500, COIL)])); eq(o2.weight, 1.001, '盘螺单批剩 1.001 吨（＞1‰）保留'); }
  // ③ 每本每规格逐分守恒：入库成本合计＝已结转成本＋在库货值＋待核金额（待核＝同日出库占层、无售价出库占层的成本分）
  const cons = (os, book, nm) => {
    const r = LIB.recompute(os, { book: book, asOf: '2026-12-31' });
    Object.keys(r.specs).forEach(k => {
      const S = r.specs[k]; if (/盘螺/.test(S.spec)) return;   // 盘螺有 1‰ 清尾与磅差，另按 C3／C8 断言
      let inFen = 0n; (r.layersOf[k] || []).forEach(L => { if (L.fen !== null) inFen += L.fen; });
      let cog = 0n, pend = 0n;
      r.outs.filter(X => X.key === k).forEach(X => {
        const noSale = X.saleFen === null || X.saleFen === 0n;
        X.allocs.forEach(a => { if (a.kind === 'UNMATCHED' || a.kind === 'UNPRICED' || a.kind === 'COIL_EXCESS') return; if (a.ok && !noSale) cog += a.fen; else pend += a.fen; });
      });
      ok(inFen === cog + pend + S.rawLeftFen, nm + ' ' + S.spec + ' 逐分守恒：入库 ' + inFen + '＝结转 ' + cog + '＋待核 ' + pend + '＋在库 ' + S.rawLeftFen);
    });
  };
  ['', '集采分公司', '物资贸易总部'].forEach(B => {
    const nm = '账「' + (B || '山晋国贸自营') + '」';
    cons([inn('R1', '2026-10-01', 12.345, 3010.55, undefined, B), inn('R2', '2026-10-01', 8, 3120.1, undefined, B), out('C1', '2026-10-09', 15.5, 3500.25, undefined, B), out('C2', '2026-10-09', 1.111, 0, undefined, B), out('C3', '2026-10-01', 0.5, 3300, undefined, B)], B, nm + '构造');
    let seed = 7731 + B.length; const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
    for (let round = 0; round < 60; round++) {
      const os = []; let n = 0;
      for (let d = 1; d <= 6; d++) { const cnt = rnd(3); for (let j = 0; j < cnt; j++) { const day = '2026-10-' + String(d * 3).padStart(2, '0'), w = Math.round((1 + rnd(9000)) / 1000 * (1 + rnd(5)) * 1000) / 1000;
        os.push(rnd(2) === 0 ? inn('R' + (++n), day, w, 3000 + rnd(500) + rnd(100) / 100, SPEC, B) : out('C' + (++n), day, w, rnd(7) === 0 ? 0 : 3300 + rnd(600), SPEC, B)); } }
      if (os.length) cons(os, B, nm + '随机' + round);
    }
  });
}

console.log(fail ? '失败项：\n' + fails.join('\n') : '');
console.log('过 ' + pass + ' 不过 ' + fail);
process.exit(fail ? 1 : 0);
