// d3652 问094-6-01：公司级「暂估吨」＝本期出库中来自暂估层的出库吨（不是全账本暂估入库层吨）；暂估层剩余在库吨另给 estInStockMilli。
//   断言：暂估吨 ≤ 本期出库吨；公司级与单位级同口径；weeklysay 结论句用本期口径；反证必红。
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const WR = 'cloudfunctions/api/weeklyreport.js';
let n = 0;
const ok = (c, m) => { n++; assert(c, m); console.log('PASS', m); };
const { rows, input, ADM, E, H, J, deps, estOf, sumMilli } = require('./q094_est_fixture.js');
// 期望一律从夹具原始单据手工推出（不抄程序输出）。本期 09-28～10-03，先进先出按入库日期：
//   自营账（公司级＝贸易分公司全看）Φ16×9000：IN-A 6 吨已结算(09-01)、IN-B 10 吨暂估(09-10)、IN-C 9 吨已结算(09-11)、IN-H 10 吨暂估(09-12)；
//     OUT-A 2 吨(09-15)吃 IN-A；OUT-Z 6 吨(09-25)吃 IN-A 4＋IN-B 2；本期 OUT-B 15 吨(09-29)吃 IN-B 剩 8（暂估）＋IN-C 7（已结算）
//     → 本期出库 15.000、暂估吨 8.000、暂估层剩余在库＝IN-H 10.000（IN-B 吃光；IN-C 余 2 吨已结算不算）
//   建投物贸用户账：只有 IN-A/B/C 与三张出库，同上 → 15.000／8.000，暂估层剩余 0（IN-H 是贸易分公司的）
//   集采分公司账（寄存账，货主＝本单位，不进自营）：IN-J 5 吨暂估(09-12)，本期 OUT-J 3 吨(09-30)全吃 IN-J → 本期出库 3.000、暂估吨 3.000、暂估层剩余 5−3＝2.000
//   （改前集采本期出库 0、待结 3000：夹具原用 Φ20×9000，价表只有 Φ16 的行，无指导价的暂估层出库记「待结」不进本期；规格改回 Φ16×9000 后价能匹配）
const P = ['2026-09-28', '2026-10-03'];
const EXP = {
  self: { out: sumMilli(null, 'out', P[0], P[1]), est: 8000, estIn: 10000 },
  e: { out: sumMilli('建投物贸用户', 'out', P[0], P[1]), est: 8000, estIn: 0 },
  j: { out: sumMilli('集采分公司', 'out', P[0], P[1]), est: 3000, estIn: sumMilli('集采分公司', 'in') - sumMilli('集采分公司', 'out') }
};
async function suite(W, tweak) {
  const out = []; const q = (m, c) => out.push([m, !!c]);
  const dp = () => { const d = deps(); if (tweak) d.loadSources = async () => { const src = input().sources; tweak(src.orders.rows); src.orders.consignRows = src.orders.rows.filter(o => !!o.stockOwner); return src; }; return d; };
  const adm = await W.serve(ADM, { period: { kind: 'week' } }, dp());
  const e = await W.serve(E, { period: { kind: 'week' } }, dp()), h = await W.serve(H, { period: { kind: 'week' } }, dp()), j = await W.serve(J, { period: { kind: 'week' } }, dp());
  const a = estOf(adm), be = estOf(e), bh = estOf(h), bj = estOf(j);
  q('公司级：本期出库 15.000 吨', adm.ready && adm.summary.quantityMilli === 15000 && adm.summary.quantityMilli === EXP.self.out);
  q('公司级：暂估吨＝本期出库里分到暂估层的 8.000 吨（本期之前吃到的 2.000 吨暂估、已结算层的 7.000 吨都不算）（不是暂估入库层的 20.000 吨）', a && a.quantityMilli === EXP.self.est);
  q('公司级：暂估吨 ≤ 本期出库吨', a && a.quantityMilli <= adm.summary.quantityMilli);
  q('公司级：暂估层剩余在库 10.000 吨（只有 IN-H；已结算的 IN-C 余 2 吨不算）另走 estInStockMilli', a && a.estInStockMilli === EXP.self.estIn);
  q('电商：暂估吨 8.000（同口径）、本单位暂估层剩余在库 0', be && be.quantityMilli === EXP.e.est && be.estInStockMilli === EXP.e.estIn && e.summary.quantityMilli === EXP.e.out && be.quantityMilli <= e.summary.quantityMilli);
  q('贸易分公司（全看单位，问1081-34／问1085 后单位只剩三家，原「华东」样本改此）：同公司级，暂估吨 8.000、剩余在库 10.000', bh && bh.quantityMilli === a.quantityMilli && bh.estInStockMilli === a.estInStockMilli && bh.quantityMilli === EXP.self.est && bh.estInStockMilli === EXP.self.estIn && h.summary.quantityMilli === adm.summary.quantityMilli);
  q('单位级暂估吨各自不超过公司级（隔离没串）', be.quantityMilli <= a.quantityMilli && bh.quantityMilli <= a.quantityMilli);
  // 问1081-①（审核裁）：三家各一本账（11-02），每本账非全看单位只有一个，「各单位之和」没有意义，改成等号——自营、集采各账周报数都等于夹具原始单据手工求和的数；全看单位等于公司级照钉；「各自不超」保留
  q('集采分公司（寄存账）：本期出库、暂估吨、暂估层剩余都等于夹具原始单据手工求和（3.000／3.000／2.000），且不带自营的数', j.ready && j.summary.quantityMilli === EXP.j.out && EXP.j.out === 3000 && bj && bj.quantityMilli === EXP.j.est && bj.estInStockMilli === EXP.j.estIn && EXP.j.estIn === 2000);
  q('寄存货不串进自营账：公司级、贸易分公司、建投物贸用户的数不因集采那两张单变动（等号钉死 15.000／8.000／10.000）', adm.summary.quantityMilli === 15000 && a.quantityMilli === 8000 && a.estInStockMilli === 10000 && be.estInStockMilli === 0);
  const SAY = require('../miniprogram/pages/report/weeklysay.js');
  const note = SAY.conclusion(adm, m => (m / 1000).toFixed(3)).note;
  q('结论句的暂估说明跟本期口径：含暂估 8.000 吨（实得「' + note + '」）', /含暂估 8\.000 吨/.test(note));
  return out;
}
(async () => {
  const W = require('../' + WR);
  (await suite(W)).forEach(([m, c]) => ok(c, m));
  const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), tmps = [];
  process.on('exit', () => tmps.forEach(f => { try { fs.unlinkSync(f); } catch (x) {} }));
  const red = async (from, to, m) => {
    const s = rd(WR); assert(s.includes(from), '反证锚点没找到：' + from);
    const tmp = path.join(ROOT, path.dirname(WR), '_d3652_' + path.basename(WR)); fs.writeFileSync(tmp, s.split(from).join(to)); tmps.push(tmp); delete require.cache[tmp];
    let bad; try { bad = (await suite(require(tmp))).filter(([, c]) => !c); } catch (x) { bad = [['抛错 ' + x.message, false]]; }
    ok(bad.length > 0, '反证红：' + m + '（红了 ' + bad.length + ' 条，首条：' + (bad[0] ? bad[0][0].slice(0, 36) : '') + '）');
  };
  await red('.reduce((n, x) => (x.allocs || []).filter(a => a.est && FIFO.okKind(a.kind)).reduce(', '.reduce((n, x) => (x.allocs || []).filter(a => true).reduce(', '暂估吨把不是暂估层的出库也算上');
  await red('FIFO.fifoLayerLeft(R).filter(L => L.est && L.left > 0 &&', 'FIFO.fifoLayerLeft(R).filter(L => L.left > 0 &&', '暂估层剩余在库吨把已结算层也算上');
  await red('const estimated = R.outs.concat(R.direct).filter(x => x.date >= period.current[0] && x.date <= period.current[1] &&', 'const estimated = R.outs.concat(R.direct).filter(x => true &&', '暂估吨不限本期');
  // 反证：随便改一张单的数必须红（自营的 OUT-B、集采的 OUT-J、集采的 IN-J 各改一次）
  for (const [id, f, tag] of [['o2', o => { o.items[0].weight = 16; }, '自营 OUT-B 改成 16 吨'], ['oJ', o => { o.items[0].weight = 4; }, '集采 OUT-J 改成 4 吨'], ['iJ', o => { o.items[0].weight = 6; }, '集采 IN-J 改成 6 吨']]) {
    const bad = (await suite(W, rs => { f(rs.find(r => r._id === id)); })).filter(([, c]) => !c);
    ok(bad.length > 0, '反证红：夹具里' + tag + '，期望必须红（红了 ' + bad.length + ' 条）');
  }
  console.log('d3652 通过 ' + n + ' 条（含反证）');
})().catch(e => { console.error(e); process.exit(1); });
