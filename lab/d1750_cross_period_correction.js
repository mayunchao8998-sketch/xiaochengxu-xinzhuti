// d1750 · 2026-10-10 终审 P1-3：跨期更正的利润等式。
// 手算样本：9 月入 10 吨@3000(30,000)、出 5 吨@3500(17,500)；10 月更正 −1 吨/−3500。
//   9 月：销售额 17,500＝计毛利收入 17,500＋待核 0，成本 15,000，毛利 2,500，出库 5 吨
//   10 月：销售额 −3,500＝计毛利收入 −3,500＋待核 0，成本 −3,000，毛利 −500，出库 −1 吨
// 造数：更正单用真写入路径生成（applyRequest correct → reviewRequest 批准），再按「业务日期与原单不同」的数据把更正单改到目标日（导入、历史单即这种形状）。
// 出口：看板 periodKpi（前端正本＋api／ai／日报三份镜像）、AI core.bizWindow、日报 buildBrief（日／累计）、周报 weeklyreport(custom 区间)。
const assert = require('assert');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const call = async (who, ev) => { as(who); return await api.main(ev); };
const K = require('../miniprogram/utils/kpi.js'), KA = require('../cloudfunctions/api/kpi.js'), KI = require('../cloudfunctions/ai/kpi.js'), KM = require('../cloudfunctions/dailyExportMail/kpi.js');
const B = require('../miniprogram/utils/brief.js'), BM = require('../cloudfunctions/dailyExportMail/brief.js');
const CORE = require('../cloudfunctions/ai/core.js');
const W = require('../cloudfunctions/api/weeklyreport.js');
const fs = require('fs');
let bad = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const near = (a, b) => Math.abs(a - b) < 0.0051;
const SP = 'Φ16×9000';
const src = rows => ({ rows, complete: true, stable: true });

function seed(y1, m1, d1, outDate) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active' },
    { _id: 's', _openid: 'o-s', name: '李杰', role: 'sales', status: 'active' }
  ];
  S.requests = []; S.counters = []; S.oplogs = []; S.prices = [];
  S.orders = [
    { _id: 'I1', mode: 'in', voided: false, date: d1, code: 'IN-1', party: '厂', items: [{ spec: SP, weight: 10, costPrice: 3000, costAmount: 30000, settled: true }], logs: [] },
    { _id: 'O1', mode: 'out', wxStatus: 'done', voided: false, date: outDate, code: 'OUT-1', party: '山西立昂钢铁有限公司', salesOpenid: 'o-s', salesManager: '李杰', channel: 'external', payStatus: 'paid',
      totalWeight: 5, totalSale: 17500, items: [{ spec: SP, weight: 5, salePrice: 3500, saleAmount: 17500, settled: true }], logs: [] }
  ];
}
// 真路径生成更正单，再把它的业务日期改到 corrDate（与原单日期不同的数据）
async function correct(corrDate) {
  let r = await call('o-s', { action: 'applyRequest', orderId: 'O1', type: 'correct', reason: '少记 1 吨', correct: { items: [{ spec: SP, weight: -1, pieces: 0, salePrice: 3500, saleAmount: -3500 }] } });
  assert(r.ok, '提更正失败 ' + JSON.stringify(r));
  r = await call('o-b', { action: 'reviewRequest', id: S.requests[0]._id, pass: true });
  assert(r.ok, '批准更正失败 ' + JSON.stringify(r));
  const c = S.orders.find(o => o.correctsCode === 'OUT-1');
  assert(c && c.items[0].weight === -1, '没生成更正单');
  c.date = corrDate;
  if (c.items[0].saleAmount === undefined || c.items[0].saleAmount === 0) c.items[0].saleAmount = -3500;
  return c;
}
const plain = () => JSON.parse(JSON.stringify(S.orders));
const gap = o => ({ rows: o });

// 把一个期间的全部出口摆出来，并核对守恒、出口一致
function exits(tag, orders, a, b) {
  const R = Object.assign({}, { k: K.periodKpi(orders, [], a, b) });
  const mirrors = [KA, KI, KM].map(M => M.periodKpi(orders, [], a, b));
  mirrors.forEach((m, i) => { try { assert.deepStrictEqual(m, R.k); } catch (e) { ok(false, tag + ' 镜像 ' + i + ' 与前端正本不一致'); } });
  const k = R.k;
  const w = CORE.bizWindow(orders, [], a, b, null, orders);
  const bw = { ready: w.ready, sale: w.sale, gSale: w.gSale, pendSale: w.pendSale, cost: w.cost, gross: w.gross, outW: w.outW };
  // 周报
  const wr = W.build({ sources: { orders: src(orders), prices: src([]), plans: src([]), users: src([]), millstock: src([{ _id: 'CONFIG', fundLimit: 200000 }]) },
    today: b, asOfMs: Date.parse(b + 'T08:00:00+08:00'), period: { kind: 'custom', start: a, end: b } });
  return { k, bw, wr };
}
function conserve(tag, k) {
  ok(near(k.gross, k.gSale - k.cost), tag + ' 毛利＝计毛利收入−成本（' + k.gross + '＝' + k.gSale + '−' + k.cost + '）');
  ok(near(k.sale - k.pendSale, k.gSale), tag + ' 销售额−待核收入＝计毛利收入（' + k.sale + '−' + k.pendSale + '＝' + k.gSale + '）');
  ok(near(k.outSale + k.directSale, k.sale) && near(k.outCost + k.directCost, k.cost), tag + ' 分项相加＝合计');
}
// 周报四项判定（纯函数，便于变异反证）：三项钱各自严格等于看板与手算；吨数只认手算吨数，不与钱互相兜底
function weeklyJudge(s, k, exp) {
  return {
    sale: s.saleFen === Math.round(k.gSale * 100) && s.saleFen === Math.round(exp.gSale * 100),
    cogs: s.cogsFen === Math.round(k.cost * 100) && s.cogsFen === Math.round(exp.cost * 100),
    gross: s.grossFen === Math.round(k.gross * 100) && s.grossFen === Math.round(exp.gross * 100),
    tons: s.quantityMilli === Math.round(exp.outW * 1000)
  };
}
function agree(tag, e, exp) {
  const k = e.k, bw = e.bw;
  ok(near(k.sale, exp.sale) && near(k.gSale, exp.gSale) && near(k.pendSale, exp.pend) && near(k.cost, exp.cost) && near(k.gross, exp.gross) && near(k.outW, exp.outW),
    tag + ' 看板 手算 销售额/计毛利收入/待核/成本/毛利/出库吨＝' + [exp.sale, exp.gSale, exp.pend, exp.cost, exp.gross, exp.outW].join('/') + ' 实得 ' + [k.sale, k.gSale, k.pendSale, k.cost, k.gross, k.outW].join('/'));
  ok(near(bw.sale, k.sale) && near(bw.gSale, k.gSale) && near(bw.pendSale, k.pendSale) && near(bw.cost, k.cost) && near(bw.gross, k.gross) && near(bw.outW, k.outW),
    tag + ' AI bizWindow 与看板逐项同数（' + [bw.sale, bw.gSale, bw.pendSale, bw.cost, bw.gross, bw.outW].join('/') + '）');
  ok(e.wr.ready === true, tag + ' 周报算得出来');
  if (e.wr.ready) {
    const s = e.wr.summary;
    // 2026-10-11 终审复核（丙）：原判是一个顶层「或」，钱对不上时靠吨数那一支也能过。拆成四项各自严格相等：三项钱各自既要等于看板、也要等于手算数；吨数单列、只认手算吨数。
    const w = weeklyJudge(s, k, exp);
    ok(w.sale, tag + ' 周报 计毛利收入分 ' + s.saleFen + ' ＝ 看板 ' + Math.round(k.gSale * 100) + ' ＝ 手算 ' + Math.round(exp.gSale * 100));
    ok(w.cogs, tag + ' 周报 成本分 ' + s.cogsFen + ' ＝ 看板 ' + Math.round(k.cost * 100) + ' ＝ 手算 ' + Math.round(exp.cost * 100));
    ok(w.gross, tag + ' 周报 毛利分 ' + s.grossFen + ' ＝ 看板 ' + Math.round(k.gross * 100) + ' ＝ 手算 ' + Math.round(exp.gross * 100));
    ok(w.tons, tag + ' 周报 有效吨（毫吨）' + s.quantityMilli + ' ＝ 手算出库吨 ' + Math.round(exp.outW * 1000));
  }
  conserve(tag, k);
}

(async () => {
  console.log('\n【d1750】跨期更正的利润等式（手算样本＋六种情形＋逐出口）');

  console.log('\n══ ① 跨月：9 月入 10 吨@3000、出 5 吨@3500；10 月更正 −1 吨/−3500 ══');
  seed(0, 0, '2026-09-01', '2026-09-02');
  await correct('2026-10-03');
  const A = plain();
  const e9 = exits('9月', A, '2026-09-01', '2026-09-30'), e10 = exits('10月', A, '2026-10-01', '2026-10-31');
  agree('9月', e9, { sale: 17500, gSale: 17500, pend: 0, cost: 15000, gross: 2500, outW: 5 });
  agree('10月', e10, { sale: -3500, gSale: -3500, pend: 0, cost: -3000, gross: -500, outW: -1 });
  ok(e9.k.basis === 'booking' && e10.k.basis === 'booking', '期间指标走 booking 归属（basis=booking）');
  // 2026-10-11 终审复核（丙）变异反证：周报汇总里只改一项、吨数不动，判定必须在那一项上红（原「或」判定会被吨数那一支放过）。
  {
    const base = Object.assign({}, e9.wr.summary), exp9 = { gSale: 17500, cost: 15000, gross: 2500, outW: 5 };
    const clean = weeklyJudge(base, e9.k, exp9);
    ok(clean.sale && clean.cogs && clean.gross && clean.tons, '变异前：未篡改的周报四项全绿');
    [['saleFen', 'sale', '只错收入'], ['cogsFen', 'cogs', '只错成本'], ['grossFen', 'gross', '只错毛利']].forEach(function (m) {
      const t = Object.assign({}, base); t[m[0]] = t[m[0]] + 100;
      const r = weeklyJudge(t, e9.k, exp9);
      ok(r[m[1]] === false && r.tons === true && Object.keys(r).filter(function (x) { return r[x] === false; }).length === 1, '变异 ' + m[2] + '（' + m[0] + ' +100 分、吨数不动）→ 红，且只在 ' + m[1] + ' 一项红');
    });
    const tt = Object.assign({}, base); tt.quantityMilli += 1000;
    const rt = weeklyJudge(tt, e9.k, exp9);
    ok(rt.tons === false && rt.sale && rt.cogs && rt.gross, '变异 只错吨数（钱不动）→ 吨数一项红');
  }
  ok(near(e9.k.gross + e10.k.gross, 2000), '9、10 月毛利合计 2,000 ＝ 售出 4 吨净额 14,000 − 成本 12,000');
  // 日报：更正落在更正日
  const b9 = B.buildBrief(A, [], {}, '2026-09-02'), b10 = B.buildBrief(A, [], {}, '2026-10-03');
  ok(near(b9.out.sale, 17500) && near(b9.out.gSale, 17500) && near(b9.out.cost, 15000) && near(b9.out.gross, 2500), '日报 9-02：销售额 17500、计毛利收入 17500、成本 15000、毛利 2500（实得 ' + [b9.out.sale, b9.out.gSale, b9.out.cost, b9.out.gross].join('/') + '）');
  ok(near(b10.out.sale, -3500) && near(b10.out.gSale, -3500) && near(b10.out.cost, -3000) && near(b10.out.gross, -500), '日报 10-03：销售额 −3500、计毛利收入 −3500、成本 −3000、毛利 −500（实得 ' + [b10.out.sale, b10.out.gSale, b10.out.cost, b10.out.gross].join('/') + '）');
  ok(near(b10.cum.sale, 14000) && near(b10.cum.cost, 12000) && near(b10.cum.gross, 2000), '日报 10-03 累计：销售额 14000、成本 12000、毛利 2000（实得 ' + [b10.cum.sale, b10.cum.cost, b10.cum.gross].join('/') + '）');
  const bm10 = BM.buildBrief(A, [], {}, '2026-10-03');
  ok(JSON.stringify(bm10.out) === JSON.stringify(b10.out) && JSON.stringify(bm10.cum) === JSON.stringify(b10.cum), '日报邮件镜像与小程序同数');
  // 看板页的等式文字：销售额−待核−成本＝毛利 用页面读的字段逐行成立
  ok(near(e9.k.sale - e9.k.pendSale - e9.k.cost, e9.k.gross) && near(e10.k.sale - e10.k.pendSale - e10.k.cost, e10.k.gross), '看板利润明细两行等式「毛利＝销售额−待核收入−成本」9、10 月都成立');

  console.log('\n══ ② 跨周：9-02 出库、9-08 更正（周 9-01～9-06、9-07～9-13）══');
  seed(0, 0, '2026-09-01', '2026-09-02'); await correct('2026-09-08');
  const W1 = plain();
  agree('周一', exits('周一', W1, '2026-09-01', '2026-09-06'), { sale: 17500, gSale: 17500, pend: 0, cost: 15000, gross: 2500, outW: 5 });
  agree('周二', exits('周二', W1, '2026-09-07', '2026-09-13'), { sale: -3500, gSale: -3500, pend: 0, cost: -3000, gross: -500, outW: -1 });

  console.log('\n══ ③ 跨年：12-30 出库、次年 1-02 更正 ══');
  seed(0, 0, '2026-12-01', '2026-12-30'); await correct('2027-01-02');
  const Y = plain();
  agree('2026', exits('2026', Y, '2026-01-01', '2026-12-31'), { sale: 17500, gSale: 17500, pend: 0, cost: 15000, gross: 2500, outW: 5 });
  agree('2027-1', exits('2027-1', Y, '2027-01-01', '2027-01-31'), { sale: -3500, gSale: -3500, pend: 0, cost: -3000, gross: -500, outW: -1 });

  console.log('\n══ ④ 更正晚于截止日：9 月期间不受 10 月才发生的更正影响 ══');
  seed(0, 0, '2026-09-01', '2026-09-02');
  const noCorr = plain();
  const before = exits('无更正', noCorr, '2026-09-01', '2026-09-30');
  await correct('2026-10-03');
  const after = exits('有更正', plain(), '2026-09-01', '2026-09-30');
  ok(JSON.stringify(before.k) === JSON.stringify(after.k), '9 月看板指标有无 10-03 更正逐字相同');
  ok(JSON.stringify(before.bw) === JSON.stringify(after.bw), '9 月 AI 指标有无 10-03 更正逐字相同');
  const mid = exits('截到10-02', plain(), '2026-09-01', '2026-10-02');
  ok(near(mid.k.gross, 2500) && near(mid.k.sale, 17500), '截止 10-02（更正尚未发生）：毛利 2500、销售额 17500（实得 ' + mid.k.gross + '／' + mid.k.sale + '）');

  console.log('\n══ ⑤ 撤销更正：真路径 uncorrect 作废更正单后，10 月回到零，9 月不变 ══');
  seed(0, 0, '2026-09-01', '2026-09-02');
  const c = await correct('2026-10-03');
  let r = await call('o-s', { action: 'applyRequest', orderId: 'O1', type: 'uncorrect', reason: '填错了' });
  assert(r.ok, JSON.stringify(r));
  r = await call('o-b', { action: 'reviewRequest', id: S.requests.find(x => x.type === 'uncorrect')._id, pass: true });
  assert(r.ok, JSON.stringify(r));
  ok(S.orders.find(o => o._id === c._id).voided === true, '更正单已作废（留痕不删）');
  const U = plain();
  agree('撤销后9月', exits('撤销后9月', U, '2026-09-01', '2026-09-30'), { sale: 17500, gSale: 17500, pend: 0, cost: 15000, gross: 2500, outW: 5 });
  agree('撤销后10月', exits('撤销后10月', U, '2026-10-01', '2026-10-31'), { sale: 0, gSale: 0, pend: 0, cost: 0, gross: 0, outW: 0 });

  console.log('\n══ ⑥ 原单作废（更正单仍在账上）：两个月都不再出现这笔 ══');
  seed(0, 0, '2026-09-01', '2026-09-02'); await correct('2026-10-03');
  S.orders.find(o => o._id === 'O1').voided = true;
  const V = plain();
  agree('原单作废9月', exits('原单作废9月', V, '2026-09-01', '2026-09-30'), { sale: 0, gSale: 0, pend: 0, cost: 0, gross: 0, outW: 0 });
  agree('原单作废10月', exits('原单作废10月', V, '2026-10-01', '2026-10-31'), { sale: 0, gSale: 0, pend: 0, cost: 0, gross: 0, outW: 0 });

  // 2026-10-17 审核：9612951e 周报 W1「订正单记批准日」——现行写入路径更正单日期＝批准当天（北京），不再挂原单业务日；已封存的周不被改写，订正盈亏落在批准那一期
  console.log('\n══ ⑦ 真路径更正（现行写入路径更正单日期＝批准日）：原月原样、批准月记负数，两边等式都成立 ══');
  seed(0, 0, '2026-09-01', '2026-09-02');
  await call('o-s', { action: 'applyRequest', orderId: 'O1', type: 'correct', reason: '少记', correct: { items: [{ spec: SP, weight: -1, pieces: 0, salePrice: 3500, saleAmount: -3500 }] } });
  await call('o-b', { action: 'reviewRequest', id: S.requests[0]._id, pass: true });
  const cs = S.orders.find(o => o.correctsCode === 'OUT-1');
  const apprDay = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10), apprM1 = apprDay.slice(0, 8) + '01';
  ok(cs && cs.date === apprDay, '现行真写入的更正单日期＝批准日 ' + apprDay + '（' + (cs && cs.date) + '）');
  const SD = exits('真路径原月', plain(), '2026-09-01', '2026-09-30');
  agree('真路径原月', SD, { sale: 17500, gSale: 17500, pend: 0, cost: 15000, gross: 2500, outW: 5 });
  conserve('真路径原月', SD.k);
  const SA = exits('真路径批准月', plain(), apprM1, apprDay);
  agree('真路径批准月', SA, { sale: -3500, gSale: -3500, pend: 0, cost: -3000, gross: -500, outW: -1 });
  conserve('真路径批准月', SA.k);

  console.log('\n══ ⑧ 孤儿更正（来源有误）：先进先出不可靠 → 利润一律待核，不退回并回原单、不当 0 ══');
  // 2026-10-11 终审 P1-X2 判据改（口径变化）：原判「basis=merged、等式照样成立」；决定改为失败关闭——来源有误时 periodKpi 不再退回并回原单，返回 ready:false＋FIFO_NOT_READY，钱字段为 null。
  seed(0, 0, '2026-09-01', '2026-09-02');
  S.orders.push({ _id: 'X1', mode: 'out', wxStatus: 'done', voided: false, code: 'OUT-X', date: '2026-10-03', correctsCode: 'NOPE', items: [{ spec: SP, weight: -1, saleAmount: -3500, salePrice: 3500 }] });
  const M = exits('孤儿', plain(), '2026-10-01', '2026-10-31');
  ok(M.k.ready === false && M.k.code === 'FIFO_NOT_READY' && Array.isArray(M.k.missing) && M.k.missing.indexOf('FIFO_SOURCE_INVALID') >= 0, '孤儿更正：看板期间指标 ready:false＋FIFO_NOT_READY＋FIFO_SOURCE_INVALID（实得 ' + [M.k.ready, M.k.code, (M.k.missing || []).join(',')].join('/') + '）');
  ok(['sale', 'cost', 'gross', 'gSale', 'pendSale', 'rate'].every(function (f) { return M.k[f] === null; }), '孤儿更正：销售额/成本/毛利/计毛利收入/待核收入/毛利率都是 null，不是 0');
  ok(M.k.basis === 'booking', '孤儿更正：basis 仍只是 booking，不再出现 merged（实得 ' + M.k.basis + '）');
  ok(M.bw.ready === false && M.bw.sale === null && M.bw.cost === null && M.bw.gross === null, '孤儿更正：AI bizWindow 同样待核、钱为 null');
  ok(M.wr.ready === false, '孤儿更正：周报同样算不出来（ready=false）');

  console.log('\n══ ⑨ 看板页等式文字取自同一组字段（静态）══');
  const pg = fs.readFileSync(__dirname + '/../miniprogram/pages/stock/index.js', 'utf8');
  // 问1166 旧：ok(/lab: '销售额（万元）'/.test(pg) && /Math\.abs\(Number\(k\.pendSale \|\| 0\)\) > 0\.0005 \? \[\{ op: '−' \}, \{ lab: Number\(k\.pendSale\) > 0 \? '待核收入（万元）' : '本期待核收入净变动（含冲回，万元）'/.test(pg) && /\{ lab: '成本（万元）', v: wan\(k\.cost\) \}, \{ op: '＝' \}, \{ lab: '毛利（万元）'/.test(pg), '页面等式（问108-P4 三格公式）：销售额 − 待核收入 − 成本 ＝ 毛利，待核格只在待核收入非 0 时出，否则简写 销售额 − 成本 ＝ 毛利');
  // 问1166：待核收入格撤，页面等式只剩 销售额 − 成本 ＝ 毛利；等式行（去掉行尾注释）不得含 待核／磅差／‰
  const eqLine = (pg.split('\n').filter(function (l) { return /^\s*eq: \[\{ lab: '销售额（万元）'/.test(l); })[0] || '').split('//')[0];
  ok(/\{ lab: '销售额（万元）', v: wan\(k\.sale\) \}\]\.concat\(Math\.abs\(Number\(k\.pendSale \|\| 0\)\) > 0\.0005 \? \[\{ op: '−' \}, \{ lab: Number\(k\.pendSale\) > 0 \? '缺进价或售价收入（万元）' : '本期缺进价或售价收入净变动（含冲回，万元）', v: wan\(k\.pendSale\) \}\] : \[\], \[\{ op: '−' \}, \{ lab: '成本（万元）', v: wan\(k\.cost\) \}, \{ op: '＝' \}, \{ lab: '毛利（万元）'/.test(eqLine) && !/待核|磅差|‰/.test(eqLine), '页面等式（问1166 新口径）：销售额 −（缺进价或售价收入，有才出）− 成本 ＝ 毛利，等式行不含 待核／磅差／‰');
  ok(/rate: gSaleR > 0\.0005 \? grossR \/ gSaleR/.test(fs.readFileSync(__dirname + '/../miniprogram/utils/kpi.js', 'utf8')), '毛利率分母取计毛利收入 gSale（与「销售额−待核收入」同一个数）');

  console.log(bad ? `\n❌ d1750 ${bad}／${n} 处不对` : `\n✅ d1750 全部通过（${n} 项）`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('❌ d1750 异常', e); process.exit(1); });
