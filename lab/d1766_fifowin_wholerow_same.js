// d1766 · 待核四处同数：日报简报（dailyExportMail/brief.js）、AI 业务窗口（ai/core.js bizWindow）、
//   分公司领导单位成本窗口（api unitCostCalc → qUnitCost.fifo）都调 KPI.fifoWin，与看板 periodKpi、周报同数。
//   2026-11-08 问820 审核裁定：待核只算缺的那部分（取代 10-11 整行口径，wholeRow 选项已删），下方手算同步改，每处注原值。
// 样本：同周入库 10 吨@3000；O1 4 吨全配上；O2 10 吨只配上 6 吨（半行有价）。只待核缺的部分：O2 配上的 6 吨照常计，缺的 4 吨待核。
//   手算：计毛利收入 (4+6)×3500=35000、成本 10×3000=30000、毛利 5000；待核 4 吨、待核收入 14000；销售额 49000（已计 35000＋待核 14000＝整行）。（原整行口径：14000／12000／2000／10 吨）
// 反证（子进程里改读到的源码）：R1 日报用的 kpi.js、R2 AI 用的 kpi.js、R3 api 用的 kpi.js 各自把「配上的部分」丢掉（回到整行剔除），对应断言必须红（且只红那一处）。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const MUT = process.env.D1766_MUT || '';
if (!process.env.D1766_CHILD) {
  let FAIL = 0;
  const run = mut => { const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D1766_CHILD: '1', D1766_MUT: mut }), encoding: 'utf8' }); return { out: r.stdout + r.stderr, code: r.status }; };
  const base = run(''); process.stdout.write(base.out); if (base.code !== 0) FAIL++;
  console.log('\n══ 反证 ══');
  for (const [m, tag, re] of [['R1', '日报简报丢掉配上的部分', /日报/], ['R2', 'AI bizWindow 丢掉配上的部分', /AI/], ['R3', '单位成本窗口丢掉配上的部分', /单位窗口/]]) {
    const r = run(m); const lines = r.out.split('\n').filter(l => /❌/.test(l) && !/d1766/.test(l)); const miss = /RESULT id=0/.test(r.out);
    const own = lines.filter(l => re.test(l)).length;
    const good = !miss && own > 0 && lines.length === own;
    console.log((good ? '  ✅ ' : '  ❌ ') + m + ' ' + tag + '：' + (miss ? '没找到要改的那行' : lines.length + ' 条红（本处 ' + own + '）'));
    if (!good) FAIL++;
  }
  console.log(FAIL ? '\n❌ d1766 有 ' + FAIL + ' 处不对' : '\n✅ d1766 全过');
  process.exit(FAIL ? 1 : 0);
}
if (MUT) {
  const M = {
    R1: ['cloudfunctions/dailyExportMail/kpi.js', "f.cogs += kC; f.okSale += kS; f.okW += kM;", "if (!(X.pendMilli > 0)) { f.cogs += kC; f.okSale += kS; f.okW += kM; }"],
    R2: ['cloudfunctions/ai/kpi.js', "f.cogs += kC; f.okSale += kS; f.okW += kM;", "if (!(X.pendMilli > 0)) { f.cogs += kC; f.okSale += kS; f.okW += kM; }"],
    R3: ['cloudfunctions/api/kpi.js', "f.cogs += kC; f.okSale += kS; f.okW += kM;", "if (!(X.pendMilli > 0)) { f.cogs += kC; f.okSale += kS; f.okW += kM; }"]
  }[MUT];
  const target = path.join(ROOT, M[0]), real = fs.readFileSync;
  let hit = 0;
  fs.readFileSync = function (f, ...a) {
    let s = real.call(fs, f, ...a);
    if (typeof s === 'string' && path.resolve(String(f)) === target) { if (s.indexOf(M[1]) >= 0) hit++; s = s.split(M[1]).join(M[2]); }
    return s;
  };
  process.on('exit', () => { console.log('RESULT id=' + (hit > 0 ? 1 : 0)); });
}
require('./clock_after_launch');
const { load, S } = require('./load');
const K = require('../miniprogram/utils/kpi.js');
const core = require('../cloudfunctions/ai/core.js');
const BM = require('../cloudfunctions/dailyExportMail/brief.js');
const api = load('cloudfunctions/api/index.js');
let bad = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SP = 'Φ16×9000', E = '贸易分公司';
const inn = (id, d, w, p) => ({ _id: id, code: id, mode: 'in', voided: false, date: d, party: '甲', totalWeight: w, items: [{ spec: SP, weight: w, costPrice: p, costAmount: w * p, settled: true }], logs: [] });
const out = (id, d, w, p) => ({ _id: id, code: id, mode: 'out', wxStatus: 'done', voided: false, date: d, party: '甲', totalWeight: w, totalSale: w * p, orgUnit: E, items: [{ spec: SP, weight: w, salePrice: p, saleAmount: w * p }], logs: [] });
// 同周（2026-09-07～09-13）：入库 10 吨；O1 4 吨全配上；O2 10 吨只配上 6 吨
const ORD = [inn('I1', '2026-09-07', 10, 3000), out('O1', '2026-09-08', 4, 3500), out('O2', '2026-09-09', 10, 3500)];
const A = '2026-09-07', B = '2026-09-13', D = '2026-09-09';
const close = (a, b) => Math.abs(a - b) < 0.005;

(async () => {
  console.log('\n【d1766】整行待核：日报／AI／单位窗口 与 看板 periodKpi 同数（模式 ' + (MUT || 'normal') + '）');
  const kw = K.periodKpi(ORD, [], A, B), kd = K.periodKpi(ORD, [], D, D), kc = K.periodKpi(ORD, [], '2000-01-01', D);
  ok(kw.gSale === 35000 && kw.cost === 30000 && kw.gross === 5000 && kw.noAvgW === 4 && kw.sale === 49000 && close(kw.gSale + kw.pendSale, kw.sale), '看板 periodKpi 周（手算）：计毛利收入 35000、成本 30000、毛利 5000、待核 4 吨、销售额 49000，已计＋待核＝整行（实得 ' + [kw.gSale, kw.cost, kw.gross, kw.noAvgW, kw.sale] + '）');

  console.log('\n── 日报简报（brief.js）──');
  const bd = BM.buildBrief(ORD, [], {}, D);
  ok(close(bd.out.sale, kd.sale) && close(bd.out.cost, kd.cost) && close(bd.out.gSale, kd.gSale) && close(bd.out.pendW, kd.noAvgW), '日报 当日：销售额／成本／计毛利收入／待核吨 = 看板同日（' + [bd.out.sale, bd.out.cost, bd.out.gSale, bd.out.pendW] + ' vs ' + [kd.sale, kd.cost, kd.gSale, kd.noAvgW] + '）');
  ok(close(bd.cum.sale, kc.sale) && close(bd.cum.cost, kc.cost) && close(bd.cum.gross, kc.gross) && close(bd.cum.pendW, kc.noAvgW), '日报 累计：销售额／成本／毛利／待核吨 = 看板同期（' + [bd.cum.sale, bd.cum.cost, bd.cum.gross, bd.cum.pendW] + ' vs ' + [kc.sale, kc.cost, kc.gross, kc.noAvgW] + '）');

  console.log('\n── AI 业务窗口（bizWindow）──');
  const bw = core.bizWindow(ORD, [], A, B, null, ORD);
  ok(bw.ready !== false && close(bw.sale, kw.sale) && close(bw.cost, kw.cost) && close(bw.gSale, kw.gSale) && close(bw.noAvgW, kw.noAvgW), 'AI 周窗口：销售额／成本／计毛利收入／待核吨 = 看板（' + [bw.sale, bw.cost, bw.gSale, bw.noAvgW] + ' vs ' + [kw.sale, kw.cost, kw.gSale, kw.noAvgW] + '）');

  console.log('\n── 单位窗口（分公司领导 qUnitCost）──');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E }];
  S.orders = ORD.map(o => Object.assign({}, o)); S.requests = []; S.counters = []; S.prices = []; S.plans = [];
  S.oplogs = []; require('./load').as('o-bE');
  const u = await api.main({ action: 'qUnitCost', wins: [[A, B]], dates: [B] });
  const f = u && u.data && u.data.fifo && u.data.fifo[A + '|' + B];
  ok(!!(u && u.ok && f), '单位窗口：qUnitCost 出了窗口数据');
  if (f) ok(close(f.okSale + f.pendSale, kw.sale) && close(f.cogs, kw.cost) && close(f.okSale, kw.gSale) && close(f.pendW, kw.noAvgW), '单位窗口：销售额／成本／计毛利收入／待核吨 = 看板（' + [f.okSale + f.pendSale, f.cogs, f.okSale, f.pendW] + ' vs ' + [kw.sale, kw.cost, kw.gSale, kw.noAvgW] + '）');
  console.log(bad ? '\n❌ d1766 有 ' + bad + ' 项不过（共 ' + n + ' 项）' : '\n✅ d1766 全部通过（' + n + ' 项）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('❌ d1766 异常', e); process.exit(2); });
