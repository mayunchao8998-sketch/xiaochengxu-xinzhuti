// d1764 · 2026-10-11 用户定：看板（kpi.periodKpi）与周报（weeklyreport.js）同期毛利同数；周报页负数半元取整同向。
// 2026-10-17 审核：962106ab N22「较比较期」按所选期改说，周报默认「比上周」，期望照改；问094-6-02 再改「比上周同期」
// 编号说明：原拟 d1762，已被 d1762_runall_tap_hint 占用，顺延 d1763 又与盘螺守卫撞号，合并时改 d1764。
// 修一：有待核吨的出库行，看板与周报同一规则。2026-11-08 问820 审核裁定改为「待核只算缺的那部分」：配上的部分照常计入销售额(计毛利)、成本、毛利、出库吨，缺的部分按吨数比例分出收入记待核；已计＋待核＝整行（取代 10-11 的整行剔除，下方手算同步改，每处注原值）。
//   ① 最小例子：入库 6 吨@3000，出库 10 吨@4500 → 周报与看板：毛利 0、成本 0、计毛利销售额 0、待核 10 吨；看板销售额流水仍 45000、出货吨 10
//   ② 无待核：两边原值不变（销售额 / 成本 / 毛利 / 毛利率逐项相等，且等于手算）
//   ③ 部分待核（一行全配上、一行半配）与退货（对已待核出库的更正）：钱与吨两边相等
//        已知差别（不在本演练钉死，见交回）：退货待核行的「待核吨」周报按绝对值累加、看板按行正负（d1754 钉「净变动」）
//   ④ 周报页负半元：grossFen=−1250 及差额 −1250，卡片/合计行/因素标题三处都是 −13，正半元 1250 → 13
//   ⑤ 反证：分别撤掉两处修复（读源码时字符串还原），对应断言变红
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
require('./clock_after_launch');
const ROOT = path.join(__dirname, '..');
const REPORT_REL = 'miniprogram/pages/report/index.js';
const KPI_FILES = ['miniprogram/utils/kpi.js', 'cloudfunctions/api/kpi.js', 'cloudfunctions/ai/kpi.js', 'cloudfunctions/dailyExportMail/kpi.js'];

// 反证开关：只在本进程里改「读到的源码」，不碰磁盘上的文件
const realRead = fs.readFileSync;
let mode = 'normal';
fs.readFileSync = function (f, ...a) {
  let s = realRead.call(fs, f, ...a);
  if (typeof s !== 'string') return s;
  const rel = path.relative(ROOT, String(f));
  if (mode === 'revertPage' && rel === REPORT_REL) {
    s = s.rg('x.gross = yuan2(x.grossFen)', 'x.gross = yuanOf(x.grossY)').rg('tot.gross = yuan2(tot.grossFen)', 'tot.gross = yuanOf(tot.grossY)');
    s = s.rg('grp(String(Math.abs(roundYuanFen(fen))))', 'grp(String(Math.abs(Math.round(fen / 100))))').rg('grossY: roundYuanFen(m.grossFen)', 'grossY: Math.round(m.grossFen / 100)').rg('const total = Sd.grossFen - C.grossFen;', 'const total = Math.round((Sd.grossFen - C.grossFen) / 100);');
  }
  return s;
};
function loadKpi(rel) {
  const Module = require('module'), file = path.join(ROOT, rel);
  let src = realRead.call(fs, file, 'utf8');
  if (mode === 'revertKpi') src = src.rg('f.cogs += kC; f.okSale += kS; f.okW += kM;', 'if (!(X.pendMilli > 0)) { f.cogs += kC; f.okSale += kS; f.okW += kM; }');   // 反证：把配上的部分也丢掉（回到整行剔除）
  const m = { exports: {} }, fn = require('vm').runInThisContext(Module.wrap(src), { filename: file });
  fn.call(m.exports, m.exports, Module.createRequire(file), m, file, path.dirname(file));
  return m.exports;
}

async function run() {
  const fails = []; let n = 0;
  const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) fails.push(m); };
  const W = require(path.join(ROOT, 'cloudfunctions/api/weeklyreport'));
  const PRICE = require(path.join(ROOT, 'cloudfunctions/api/price'));
  const KPI = loadKpi('cloudfunctions/api/kpi.js');
  const src = rows => ({ rows, complete: true, stable: true });
  const sp = 'Φ16×9000';
  const weekly = orders => W.build({ today: '2026-10-09', asOfMs: Date.parse('2026-10-09T02:00:00Z'), period: { kind: 'custom', start: '2026-10-01', end: '2026-10-09' }, comparePeriod: ['2026-09-20', '2026-09-30'],
    sources: { orders: src(orders), prices: src([]), users: src([]), plans: src([]), millstock: src([{ _id: 'CONFIG', fundLimit: 4800000 }]) } });
  const board = orders => KPI.periodKpi(orders, PRICE.expandPrices([]), '2026-10-01', '2026-10-09');
  const inn = (code, date, w, p) => ({ code, _id: code, mode: 'in', date, items: [{ spec: sp, weight: w, costPrice: p, costAmount: w * p, settled: true }] });
  const out = (code, date, w, price, extra) => Object.assign({ code, _id: code, mode: 'out', wxStatus: 'done', date, items: [{ spec: sp, weight: w, saleAmount: w * price, salePrice: price, settled: true }] }, extra || {});
  const close = (a, b) => Math.abs(a - b) < 0.005;
  // 毛利口径四数 + 待核：周报分/毫吨 → 元/吨
  const same = (name, orders, opt) => {
    const r = weekly(orders), s = r.summary, k = board(orders);
    ok(r.ready === true && k.ready !== false, name + '：两边都 ready');
    ok(close(k.gross, s.grossFen / 100), name + '：毛利 看板 ' + k.gross + ' = 周报 ' + s.grossFen / 100);
    ok(close(k.cost, s.cogsFen / 100), name + '：成本 看板 ' + k.cost + ' = 周报 ' + s.cogsFen / 100);
    ok(close(k.gSale, s.saleFen / 100), name + '：计毛利销售额 看板 ' + k.gSale + ' = 周报 ' + s.saleFen / 100);
    ok(close(k.outW - k.noAvgW, s.quantityMilli / 1000), name + '：计毛利吨 看板（出货吨−待核吨）' + (k.outW - k.noAvgW) + ' = 周报 ' + s.quantityMilli / 1000);
    if (!(opt && opt.skipPendW)) ok(close(k.noAvgW, s.pendingMilli / 1000), name + '：待核吨 看板 ' + k.noAvgW + ' = 周报 ' + s.pendingMilli / 1000);
    if (k.gSale > 0.0005) ok(close(k.rate, s.grossRatePct), name + '：毛利率 看板 ' + k.rate + ' = 周报 ' + s.grossRatePct);
    ok(close(k.sale, k.gSale + k.pendSale), name + '：看板 销售额 = 计毛利销售额 + 待核收入（等式不破）');
    return { r, s, k };
  };

  console.log('\n【d1764】修一：看板与周报同期毛利（模式 ' + mode + '）');
  // ① 最小例子
  const o1 = [inn('I1', '2026-09-25', 6, 3000), out('O1', '2026-10-05', 10, 4500)];
  const a = same('① 最小例子', o1);
  ok(a.s.quantityMilli === 6000 && a.s.saleFen === 2700000 && a.s.grossFen === 900000 && a.s.pendingMilli === 4000, '① 周报：计毛利 6 吨、销售额 27000、毛利 9000、待核 4 吨（手算；问820 改为只待核缺的 4 吨，原整行 0／0／0／10）');
  ok(a.k.gross === 9000 && a.k.cost === 18000 && a.k.gSale === 27000 && a.k.noAvgW === 4, '① 看板：毛利 9000、成本 18000、计毛利销售额 27000、待核 4 吨（手算 6×(4500−3000)；原整行 0／0／0／10）');
  ok(close(a.k.gSale + a.k.pendSale, a.k.sale) && close(a.k.pendSale, 18000), '① 守恒：已计 27000 ＋ 待核收入 18000 ＝ 整行 45000（4×4500）');
  ok(a.k.sale === 45000 && a.k.outW === 10 && a.k.pendSale === 18000, '① 看板销售额流水 45000、出货吨 10、待核收入 18000（缺的 4 吨；原 45000）');
  // ② 无待核
  const o2 = [inn('I1', '2026-09-25', 10, 3000), out('O1', '2026-10-05', 6, 4500)];
  const b = same('② 无待核', o2);
  ok(b.k.sale === 27000 && b.k.gSale === 27000 && b.k.cost === 18000 && b.k.gross === 9000 && b.k.noAvgW === 0 && b.k.outW === 6, '② 手算：销售额 27000、成本 18000、毛利 9000、待核 0、出货 6 吨（回归，原值不变）');
  // ③a 部分待核：O1 4 吨全配上，O2 5 吨只配上 2 吨（共入 6 吨）
  const o3 = [inn('I1', '2026-09-25', 6, 3000), out('O1', '2026-10-02', 4, 4000), out('O2', '2026-10-05', 5, 4500)];
  const c = same('③a 部分待核', o3);
  ok(c.k.gross === 7000 && c.k.cost === 18000 && c.k.gSale === 25000 && c.k.noAvgW === 3 && c.k.outW === 9, '③a 手算：O1（4 吨）毛利 4000＋O2 配上 2 吨毛利 3000＝7000，成本 12000＋6000，缺的 3 吨待核，出货 9 吨（问820；原整行 4000／12000／16000／5）');
  // ③b 退货：对已整行待核的出库做更正 −2 吨
  const o4 = [inn('I1', '2026-09-25', 6, 3000), out('O1', '2026-10-02', 10, 4500), out('C1', '2026-10-06', -2, 4500, { correctsCode: 'O1' })];
  const d = same('③b 退货（更正落在本期）', o4, { skipPendW: true });
  ok(d.k.gross === 9000 && d.k.cost === 18000 && d.k.gSale === 27000 && d.k.noAvgW === 2, '③b 手算：10 吨行配上 6 吨（毛利 9000／成本 18000）、缺 4 吨；冲回 2 吨先冲缺的 → 待核 2 吨，已计部分不动（问820；原整行 0／0／0）');
  // ③c 退货落在后一期：待核行在上期，冲回行在本期
  const o5 = [inn('I1', '2026-09-25', 6, 3000), out('O1', '2026-09-28', 10, 4500), out('C1', '2026-10-06', -2, 4500, { correctsCode: 'O1' })];
  same('③c 退货（原单在上期）', o5, { skipPendW: true });

  // 其余三份镜像逐字一致
  const base = realRead.call(fs, path.join(ROOT, KPI_FILES[0]), 'utf8');
  ok(KPI_FILES.every(f => realRead.call(fs, path.join(ROOT, f), 'utf8') === base), '四份 kpi.js（小程序＋api＋ai＋dailyExportMail）逐字一致');

  // ④ 页面三处
  console.log('\n【d1764】修二：周报页负／正半元取整同向');
  const { mkPage } = require('./mpload');
  const sum = g => ({ quantityMilli: 1000, saleFen: 100000, cogsFen: 100000 - g, grossFen: g, afterFundingFen: g, pendingMilli: 0, grossRatePct: null, pendingAlert: false });
  async function page(gross, prevGross) {
    const r = { ready: true, summary: sum(gross), comparison: sum(prevGross), specs: [{ specKey: sp, quantityMilli: 1000, saleFen: 100000, cogsFen: 100000 - gross, grossFen: gross, details: [] }],
      factors: { displayYuan: { volume: 0, price: 0, cost: 0 } }, bottlenecks: [] };
    const pg = mkPage('pages/report/index.js',{ call: async () => r });
    pg.data = Object.assign({}, pg.data, { kind: 'week', fundOk: false });
    pg.setData({});
    pg.load();
    await new Promise(res => setTimeout(res, 20));
    const v = pg.data.v, y = v.cards.filter(x => x.key === 'gross')[0];
    return { card: y.val, tot: v.specs.tot.gross, row: v.specs.rows[0].gross, head: v.factors.head };
  }
  const neg = await page(-1250, 0);   // 本期 −1250 分、比较期 0 → 差额 −1250
  ok(neg.card === '−12.50', '④ 负半元 卡片毛利（元两位）：' + neg.card + '（应 −12.50）');
  ok(neg.tot === '−12.50' && neg.row === '−12.50' && neg.card === neg.tot, '④ 负半元 合计行／规格行与卡片同为两位：' + neg.tot + ' / ' + neg.row + '（应 −12.50）');
  ok(/比上周同期 −12\.50 元/.test(neg.head), '④ 负半元 因素标题（差额 −1250 分，元两位）：' + neg.head + '（应 −12.50）');
  const pos = await page(1250, 0);
  ok(pos.card === '12.50' && pos.tot === '12.50' && pos.row === '12.50' && /比上周同期 \+12\.50 元/.test(pos.head), '④ 正半元 卡片、合计行、规格行是 12.50，因素标题 +12.50：' + pos.card + ' / ' + pos.tot + ' / ' + pos.head);
  return { fails, n };
}

(async () => {
  const modes = {};
  for (const m of ['normal', 'revertKpi', 'revertPage']) {
    mode = m;
    // 反证需要重新加载页面与 kpi：清 require 缓存里不会被影响（mkPage、loadKpi 每次自己读源码）
    const o = console.log; if (m !== 'normal') console.log = () => {};
    try { modes[m] = await run(); } finally { console.log = o; }
    console.log(m === 'normal' ? '正常模式：断言 ' + modes[m].n + ' 条，失败 ' + modes[m].fails.length : '⑤ 反证 ' + m + '：红 ' + modes[m].fails.length + ' 条' + (modes[m].fails.length ? '（首条：' + modes[m].fails[0] + '）' : ''));
  }
  let bad = modes.normal.fails.length;
  const kRed = modes.revertKpi.fails.filter(x => /^[①②③]/.test(x)).length, pRed = modes.revertPage.fails.filter(x => /^④/.test(x)).length;
  if (kRed === 0) { console.log('  ❌ ⑤ 撤掉 kpi 修复后第①③组断言没有变红 —— 演练没有咬住'); bad++; } else console.log('  ✅ ⑤ 撤掉 kpi 修复：①③组断言红 ' + kRed + ' 条');
  if (pRed === 0) { console.log('  ❌ ⑤ 撤掉页面取整修复后第④组断言没有变红 —— 演练没有咬住'); bad++; } else console.log('  ✅ ⑤ 撤掉页面取整修复：④组断言红 ' + pRed + ' 条');
  console.log(bad === 0 ? 'd1764 看板与周报同期毛利同数、负半元取整同向：通过' : 'd1764 失败 ' + bad + ' 项');
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
