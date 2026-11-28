// -*- coding: utf-8 -*-
// 演练 d6958 · 问894 续导出「补断言」：H3 台账集采账批次、M2 流水价金冲突待核、M3 流水出库没售价待核、M6 台账规格行与批次行同判据、L2 台账成本到分
//   都走真入口 main（不靠导出内部名），样本手工配到只有对应修法才对；改前基线（a4d0e9b23）必须红、改后绿。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6958_q894_export_asserts.js
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./load'); const { load, S, as } = L;
const XLSX = require('xlsx-js-style');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + '：' + JSON.stringify(a));
const files = {};
L.stub.uploadFile = async o => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const gridOf = r => { const wb = XLSX.read(files[String(r.fileID).replace('cloud://lab/', '')], { type: 'buffer' }); return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }); };
const Y = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 4), D = Y + '-01-15', H = '物资贸易总部';
const U = (id, role, unit) => ({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true, orgUnit: unit });
const base = (ow) => ({ date: D, voided: false, createTime: new Date(), photos: [], orgUnit: ow || '贸易分公司', stockOwner: ow || undefined });
const inn = (id, ow, spec, w, cp, ca, x) => Object.assign({ _id: id, code: id, mode: 'in', party: '供', totalWeight: w, items: [{ spec, weight: w, pieces: 0, settled: true, unitPrice: cp, costPrice: cp, costAmount: ca }] }, base(ow), x || {});
const out = (id, ow, spec, w, sp, x) => Object.assign({ _id: id, code: id, mode: 'out', wxStatus: 'done', party: '客', totalWeight: w, channel: 'external', items: [{ spec, weight: w, pieces: 0, price: sp, unitPrice: sp, salePrice: sp, saleAmount: sp == null ? undefined : w * sp }] }, base(ow), x || {});
function seed(orders) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin', ''), U('ph', 'purchase', H), U('pb', 'purchase', '贸易分公司')];
  S.orders = orders; S.prices = []; S.plans = []; S.exports = []; S.oplogs = []; S.counters = []; S.switches = []; S.millstock = [];
}
const col = (g, name) => g.find(r => r.indexOf(name) >= 0).indexOf(name);
(async () => {
  console.log('\n【d6958】问894 续导出 补断言（H3／M2／M3／M6／L2）');
  const mod = load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF].filter(Boolean) });
  const run = async (who, type, end) => { as(who); const r = await mod.main({ type, start: Y + '-01-01', end: end || Y + '-01-31' }); if (!r || !r.ok) throw new Error('出表失败：' + (r && r.msg)); return gridOf(r); };

  // ── 台账 H3＋L2：本部（寄存账本）物采导台账。入库 10 吨、单价 3111.111（金额 31111.11），出 2.5 吨 → 在库 7.5 吨
  seed([inn('IN1', H, 'Φ12×9000', 10, 3111.111, 31111.11), out('OUT1', H, 'Φ12×9000', 2.5, 3555)]);
  let g = await run('o-ph', 'ledger');
  if (process.env.DUMP) console.log(JSON.stringify(g));
  const hdr = g.find(r => r.indexOf('规格') >= 0), cc = hdr.indexOf('在库成本（元）'), pw = hdr.indexOf('有价在库（吨）');
  const specRow = g.find(r => /^Φ12/.test(String(r[1]))), lotRows = g.filter(r => /^\s*第\d+批/.test(String(r[1])));
  ok(cc > 0 && specRow, '台账表头有「在库成本(元)」、规格行在');
  eq(specRow && specRow[pw], 7.5, '续H3 本部寄存账本：规格行有价在库吨＝7.5（stockOwner 单不被 FIFO 池滤光）');
  eq([lotRows.length, lotRows[0] && lotRows[0][pw], lotRows[0] && lotRows[0][cc]], [1, 7.5, 23333.33], '续H3 本部寄存账本有 1 行批次行，剩余 7.5 吨、成本 23333.33');
  const cost = specRow && specRow[cc];
  eq(typeof cost === 'number' && Math.abs(cost * 100 - Math.round(cost * 100)) < 1e-6, true, '续L2 台账在库成本到分（至多 2 位小数）：' + cost);
  ok(Math.abs(cost - 23333.33) < 0.005, '续L2 在库成本＝23333.33（7.5×3111.111 四舍五入到分）');

  // ── 台账 L2（自营账本，与 H3 无关）：在库成本到分。样本取剩余成本带分以下尾数的批次（3 批各 3.333 吨、单价 3111.111，出 1 吨）
  seed([inn('IN5', '', 'Φ12×9000', 3.333, 3111.111, 10369.33), out('OUT5', '', 'Φ12×9000', 1, 3555)]);
  g = await run('o-pb', 'ledger');
  if (process.env.DUMP) console.log(JSON.stringify(g));
  const h5 = g.find(r => r.indexOf('规格') >= 0), sp5 = g.find(r => /^Φ12/.test(String(r[1]))), c5 = sp5 && sp5[h5.indexOf('在库成本（元）')];
  eq(typeof c5 === 'number' && Math.abs(c5 * 100 - Math.round(c5 * 100)) < 1e-6, true, '续L2 自营台账在库成本到分（至多 2 位小数）：' + c5);

  // 续L2 实测：stockRemain 的在库成本本来就是整分（3000 组随机单试过无一例有分以下尾数），所以行为上改前改后一样，行为断言抓不到；另钉源码：成本取到分，不再 toFixed(4)（改前此条红）
  { const sx = require('fs').readFileSync(path.join(__dirname, '..', 'cloudfunctions/export/index.js'), 'utf8');
    ok(/fxOn \? Math\.round\(rr\.cost \* 100\) \/ 100/.test(sx) && !/rr\.cost\.toFixed\(4\)/.test(sx), '续L2 源码：台账规格行在库成本 Math.round(×100)/100，不留 toFixed(4)'); }

  // ── 台账 M6：结存 0.0005 吨（0.5 公斤，正好卡在旧判据 end2 > 0.0005 的边上）。引擎有 1 毫吨的批次，批次行与合计都印了，规格行却因另要求结存>0.0005 而空白——同一规格三处判据不一
  seed([inn('IN2', '', 'Φ14×9000', 0.0005, 3000, 1.5)]);
  g = await run('o-pb', 'ledger');
  if (process.env.DUMP) console.log(JSON.stringify(g));
  const h2 = g.find(r => r.indexOf('规格') >= 0), sp2 = g.find(r => /^Φ14/.test(String(r[1]))), lot2 = g.find(r => /^\s*第\d+批/.test(String(r[1]))), tot2 = g.find(r => r[0] === '合计');
  const P2 = h2.indexOf('有价在库（吨）'), C2 = h2.indexOf('在库成本（元）');
  eq([sp2 && sp2[P2], sp2 && sp2[C2]], [lot2 && lot2[P2], lot2 && lot2[C2]], '续M6 规格行的有价在库吨、在库成本与批次行一致');
  eq([sp2 && sp2[P2], sp2 && sp2[C2], tot2 && tot2[P2], tot2 && tot2[C2]], [0.001, 1.5, 0.001, 1.5], '续M6 规格行、批次行、合计行同判据：有取到价的层就都印');

  // ── 流水 M2：已结算行单价与金额冲突印「待核」；负数订正行带负金额
  seed([inn('IN3', '', 'Φ16×9000', 20, 3000, 90000), inn('IN4', '', 'Φ18×9000', -2, 3000, -6000)]);
  g = await run('o-a', 'flow');
  if (process.env.DUMP) console.log(JSON.stringify(g));
  const cp = col(g, '采购单价(元/吨)'), ca = col(g, '采购金额(元)'), sc = col(g, '规格');
  const r16 = g.find(r => /^Φ16/.test(String(r[sc]))), r18 = g.find(r => /^Φ18/.test(String(r[sc])));
  eq([r16 && r16[cp], r16 && r16[ca]], ['—', '—'], '续M2 单价 3000×20 吨≠金额 90000：单价、金额印「—」（问1166 不出待核），不落到 吨×单价');
  eq(r18 && r18[ca], -6000, '续M2 负数订正行（−2 吨）金额取 −6000，不当 0、不当待核');

  // ── 流水 M3：出库行没录售价（或金额）印「待核」，不印 0.00，销售合计不含它；表尾写旁注
  seed([out('OUT3', '', 'Φ20×9000', 4, 3500), out('OUT4', '', 'Φ22×9000', 3, null)]);
  g = await run('o-a', 'flow');
  if (process.env.DUMP) console.log(JSON.stringify(g));
  const sp = col(g, '销售单价(元/吨)'), sa = col(g, '销售金额(元)');
  const r22 = g.find(r => /^Φ22/.test(String(r[sc]))), tot = g.find(r => r[0] === '合计（出库）');
  eq([r22 && r22[sp], r22 && r22[sa]], ['—', '—'], '续M3 没录售价的出库行：售价、金额印「—」（问1166 不出待核）');
  eq(tot && tot[sa], 14000, '续M3 销售金额合计只含有价的行（4×3500）');
  ok(g.some(r => /注：有 1 行出库没录售价或金额（合计 3\.000 吨），单价、金额印「—」/.test(String(r[0]))) && !g.some(r => /待核/.test(String(r[0]))), '续M3 表尾旁注写明缺价行数与吨数、不出「待核」');

  // ── 续 r2：price.js r2 把 NaN／null／认不出的数一律当 0（探针实测 r2(NaN)=r2(null)=r2('32.5吨')=0）。前端里真能走到显示的只有 brief.js 自检明细（单头合计、逐行算得、差、进出吨），
  //   认不出的数点名「认不出」，不再印成「0」；r2 本身不动（五处镜像、主包余量只有几百字节）
  { const B = require('../miniprogram/utils/brief.js');
    const mk = (ts, sa, w) => [{ _id: 'i', code: 'i', mode: 'in', date: Y + '-01-10', voided: false, items: [{ spec: 'Φ12×9000', weight: 10, settled: true, costPrice: 3000, costAmount: 30000 }] },
      { _id: 'o', code: 'o', mode: 'out', date: Y + '-01-12', voided: false, wxStatus: 'done', totalSale: ts, items: [{ spec: 'Φ12×9000', weight: w, salePrice: 4000, saleAmount: sa }] }];
    const chk = (ts, sa, w, re) => (B.buildBrief(mk(ts, sa, w), [], { fundLimit: 1e6 }, Y + '-01-12').checks || []).find(x => re.test(x.name));
    const c0 = chk(8000, 8000, 2, /累计销售/), c1 = chk('abc', 8000, 2, /累计销售/), c2 = chk(8000, 'abc', 2, /累计销售/), c3 = chk(8000, 8000, '2吨', /在库吨/);
    eq(c0 && [c0.ok, c0.detail], [true, '单头合计 8000，逐行算得 8000，差 0'], '续r2 对照：数都认得时明细照旧');
    eq(c1 && [c1.ok, c1.detail], [false, '单头合计 认不出，逐行算得 8000，差 认不出'], '续r2 单头合计认不出：点名「认不出」，不印「0」，检查不过');
    eq(c2 && [c2.ok, c2.detail], [false, '单头合计 8000，逐行算得 认不出，差 认不出'], '续r2 行金额认不出：点名「认不出」，不印「逐行算得 0」');
    eq(c3 && [c3.ok, /出 认不出/.test(c3.detail)], [false, true], '续r2 出库吨认不出：进出吨点名「认不出」，检查不过');
    const c4 = chk(8000, 8000, 2, /当日销售额/), c5 = chk(8000, 'abc', 2, /当日销售额/);
    eq(c4 && [c4.ok, c4.detail], [true, '逐行算得 8000，不取单头 totalSale'], '续brief 对照：当日销售额金额都认得时照旧');
    eq(c5 && [c5.ok, c5.detail], [false, '逐行算得 认不出（1 行），不取单头 totalSale'], '续brief 当日销售额有一行金额认不出：印「认不出（1 行）」，不印 0，检查不过'); }


  // ── 续M13：周转天数以 kpi 为准（kpi.js 写明「经营指标一份算法」，看板同用）：同一份数据，周报 ext.turnoverDays 与 kpi.periodKpi().turnDays 逐位相等，
  //   且不等于旧算法「期末库存÷日均销量」（样本手配成两套定义数不同）
  { const W = require('../cloudfunctions/api/weeklyreport.js'), K = require('../cloudfunctions/api/kpi.js');
    const sRows = r => ({ complete: true, stable: true, rows: r });
    const mkO = (id, mode, d, w) => ({ _id: id, code: id, mode, date: d, voided: false, wxStatus: 'done', orgUnit: '贸易分公司', items: [{ spec: 'Φ12×9000', weight: w, pieces: 0, settled: true, costPrice: 3000, costAmount: w * 3000, salePrice: 3500, saleAmount: w * 3500 }] });
    const os = [mkO('A1', 'in', Y + '-01-02', 30), mkO('B1', 'out', Y + '-01-12', 10), mkO('A2', 'in', Y + '-01-20', 30), mkO('B2', 'out', Y + '-01-25', 10)];
    const SRC = { orders: sRows(os), prices: sRows([]), plans: sRows([]), users: sRows([]), millstock: sRows([]) };
    const today = Y + '-01-31', per = { kind: 'custom', start: Y + '-01-10', end: Y + '-01-31' };
    const ext = W.reportExt({ sources: SRC, period: per, today }), kp = K.periodKpi(os, [], Y + '-01-10', Y + '-01-31');
    const oldWay = Math.round(40 / (20 / 22) * 10) / 10;   // 旧口径：期末库存40吨 ÷（出货20吨÷22天）＝44.0；kpi：平均库存35吨，次数0.571，天数38.5
    if (process.env.DUMP) console.log(JSON.stringify(ext).slice(0, 300));
    ok(ext && ext.ver && typeof kp.turnDays === 'number', '续M13 样本：周报 ext 与 kpi 都给出周转天数');
    ok(ext.turnoverDays === kp.turnDays && Object.is(ext.turnoverDays, kp.turnDays), '续M13 同一份数据：导出 ext.turnoverDays 与 kpi.periodKpi().turnDays 逐位相等：' + ext.turnoverDays + ' / ' + kp.turnDays);
    ok(ext.turnoverDays !== oldWay, '续M13 样本能分出两套定义（旧「期末库存÷日均销量」＝' + oldWay + '，不是 kpi 的数）'); }

  console.log('\n' + (bad ? '❌ d6958 有 ' + bad + ' 处不对' : '✅ d6958 全部通过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('❌ 演练崩了：', e); process.exit(1); });
