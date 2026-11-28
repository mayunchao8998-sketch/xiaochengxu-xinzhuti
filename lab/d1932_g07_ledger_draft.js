// d1932 · 2026-10-16 G07 出账稿（ai/ledgerdraft.js、动作 qLedgerDraft；封存时 weeklyreport.riskFacts 加 risk.unbilled）
// 样本见 g56_fixture.js：10-05～10-11 一周，Φ25 出 10 吨售 8,500 成本 9,000 → 毛利 −500（亏损单 O1，业务甲·演练客户，未开票）；
//   Φ20 在库成本 121,600／125 吨＝972.8，现价 910，浮亏 −7,850；Φ16 浮亏 −100 → 跌价风险 −7,950。上期（09-28～10-04）人为改成：收入 10,000 成本 8,000 毛利 2,000、无亏损单、未开票 0 单、只有 Φ20 跌价。
//   1 本期六项：收入 8,500／成本 9,000／毛利 −500；亏损单 1 张带单位与业务经理与原因；跌价 −7,950；未开票 1 单 · 10.0 吨
//   2 与上期差异逐项：毛利 2,000 → −500（−2,500）、亏损单 0 → 1 张（+1 张）、跌价 −7,850 → −7,950（−100）、未开票 0 → 1 单（+1 单），每条带出处
//   3 读不到上期：差异写「暂不可用」；旧快照没有 risk：亏损／跌价／未开票写「暂不可用」，收入成本毛利照出；没有封存快照：整稿暂不可用
//   4 封存口径：寄存货、已开票、作废单不进未开票；寄存货不进收入成本；全文没有「未回款」「回款」
//   5 越权：分公司／科室领导、业务经理、库管、物采、客户、闻喜库、未登录一律拒，返回里无数；公司领导（含老账号、贸易分公司）和运维可读
//   6 只读不改账：调用前后库不变；事后业务数据变了不影响输出
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S, as } = require('./load');
const F = require('./g56_fixture');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const clone = x => JSON.parse(JSON.stringify(x));
const ords = () => { const o = F.orders(); o.forEach(x => { if (x._id === 'O1') { x.customerName = '演练客户'; x.salesManager = '业务甲'; } }); return o; };
const prevDoc = () => { const d = F.sealed({ orders: ords() });
  d._id = 'role:boss|2026-09-28|2026-10-04|1'; d.period = Object.assign({}, d.period, { current: ['2026-09-28', '2026-10-04'], compare: ['2026-09-21', '2026-09-27'] });
  d.summary.saleFen = 1000000; d.summary.cogsFen = 800000; d.summary.grossFen = 200000;
  d.risk.lossOrders = []; d.risk.unbilled = { count: 0, milli: 0 }; d.risk.specs = d.risk.specs.filter(s => s.specKey === F.P20); return d; };
const seed = (snaps) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-b0', _openid: 'o-b0', name: '老领导', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 'u-a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'u-bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
    // 2026-11-03 问499 全量新红：贸易分公司领导（无 bookAll）新口径只看自营账；本夹具测「同公司领导全看」，补 bookAll:true
    { _id: 'u-bT', _openid: 'o-bT', name: '贸易领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司', bookAll: true },
    { _id: 'u-s', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'u-k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'u-p', _openid: 'o-p', name: '物采', role: 'purchase', status: 'active', phoneVerified: true },
    { _id: 'u-g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '甲公司' },
    { _id: 'u-w', _openid: 'o-w', name: '闻喜库', role: 'wenxi', status: 'active', phoneVerified: true }
  ];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  S.weekly_report_snap = snaps; S.orders = ords(); S.plans = F.plans();
};
const call = async (ai, o) => { as(o); return ai.main({ action: 'qLedgerDraft' }); };
async function suite(ai, tag, WR) {
  const cur = F.sealed({ orders: ords() }, WR);
  seed([cur, prevDoc()]);
  let r = await call(ai, 'o-b'); const d = r.data || {};
  const cv = k => (d.cells || []).find(c => c.k === k) || {};
  ok(r.ok && d.status === 'ok' && d.periodText === '10/05–10/11' && d.basis === '先进先出', tag + '1 本期 10/05–10/11 先进先出（实得 ' + d.periodText + '）');
  ok(cv('收入').v === '8,500' && cv('先进先出成本').v === '9,000' && cv('毛利').v === '-500', tag + '1b 收入 8,500／成本 9,000／毛利 −500（实得 ' + (d.cells || []).map(c => c.v) + '）');
  ok(d.loss && d.loss.n === 1 && d.loss.rows[0].code === 'O1' && d.loss.rows[0].who === '业务甲·演练客户' && d.loss.rows[0].grossYuan === -500 && d.loss.rows[0].reason === '售价低于账面成本层', tag + '1c 亏损单 1 张 O1 业务甲·演练客户 −500 并带原因（实得 ' + JSON.stringify(d.loss && d.loss.rows[0]) + '）');
  ok(d.drop && d.drop.totalYuan === -7950 && d.drop.rows[0].spec === F.P20 && /在库成本 972\.8，现价 910/.test(d.drop.rows[0].text), tag + '1d 跌价风险 −7,950；Φ20 在库成本 972.8 现价 910（实得 ' + (d.drop && d.drop.totalYuan) + ' ' + (d.drop && d.drop.rows[0] && d.drop.rows[0].text) + '）');
  ok(d.unbilled && d.unbilled.count === 1 && d.unbilled.tons === '10.000' && d.unbilled.text === '1 单 · 10.000 吨', tag + '1e 已出库未开票 1 单 · 10.000 吨（实得 ' + (d.unbilled && d.unbilled.text) + '）');
  const df = k => (d.diff || []).find(x => x.k === k) || {};
  ok(df('毛利').prev === '2,000' && df('毛利').cur === '-500' && df('毛利').delta === '-2,500', tag + '2 毛利 上期 2,000 → 本期 −500（−2,500）（实得 ' + df('毛利').text + '）');
  ok(df('亏损单').prev === '0 张' && df('亏损单').cur === '1 张' && df('亏损单').delta === '+1 张', tag + '2b 亏损单 0 → 1 张（+1 张）');
  ok(df('跌价风险').prev === '-7,850' && df('跌价风险').cur === '-7,950' && df('跌价风险').delta === '-100', tag + '2c 跌价 −7,850 → −7,950（−100）（实得 ' + df('跌价风险').text + '）');
  ok(df('已出库未开票').prev === '0 单' && df('已出库未开票').cur === '1 单' && df('已出库未开票').delta === '+1 单', tag + '2d 未开票 0 → 1 单（+1 单）');
  ok((d.diff || []).length === 4 && d.diff.every(x => /周报封存快照 10\/05–10\/11 第 1 版；上期取 周报封存快照 09\/28–10\/04 第 1 版/.test(x.source)), tag + '2e 四项差异都带出处（本期与上期两份封存快照）');
  ok(!/未回款|回款/.test(JSON.stringify(d)), tag + '4b 全文没有「回款」（先款后货）');
  ok(/出账稿 · 10\/05–10\/11 · 先进先出/.test(d.text) && /收入 8,500/.test(d.text) && /亏损单：1 张/.test(d.text) && /已出库未开票：1 单 · 10\.000 吨/.test(d.text) && /与上期差异：/.test(d.text), tag + '1f 复制稿文本含各项');
  // 3 降级
  seed([cur]); r = await call(ai, 'o-b');
  ok(r.ok && r.data.diff.every(x => x.status === 'unavailable' && /暂不可用/.test(x.text)) && r.data.cells[2].v === '-500', tag + '3 读不到上期：差异四项写「暂不可用」，本期照出');
  const old = clone(cur); delete old.risk; seed([old, prevDoc()]); r = await call(ai, 'o-b'); const o = r.data;
  ok(o.status === 'ok' && o.cells[2].v === '-500' && o.loss.status === 'unavailable' && o.drop.status === 'unavailable' && o.unbilled.status === 'unavailable' && /亏损单：暂不可用/.test(o.text), tag + '3b 旧快照无 risk：亏损／跌价／未开票写「暂不可用」，收入成本毛利照出');
  const nou = clone(cur); delete nou.risk.unbilled; seed([nou]); r = await call(ai, 'o-b');
  ok(r.data.unbilled.status === 'unavailable' && r.data.drop.status === 'ok', tag + '3c 只缺未开票：该项暂不可用，其余照出');
  seed([]); r = await call(ai, 'o-b');
  ok(r.ok && r.data.status === 'unavailable' && r.data.label === '暂不可用' && !r.data.cells, tag + '3d 没有封存快照：整稿暂不可用，不回落实时数');
  seed([Object.assign(clone(cur), { snapshotStatus: 'preview_not_sealed' })]); r = await call(ai, 'o-b');
  ok(r.data.status === 'unavailable', tag + '3e 只有未封存的预览快照：不用它');
  S.__throwOn = { weekly_report_snap: 'boom' }; seed([cur]); S.__throwOn = { weekly_report_snap: 'boom' }; r = await call(ai, 'o-b'); S.__throwOn = null;
  ok(r.ok && r.data.status === 'unavailable', tag + '3f 快照读失败：暂不可用');
  // 5 越权
  seed([cur, prevDoc()]);
  for (const x of ['o-bE', 'o-s', 'o-k', 'o-p', 'o-g', 'o-w', 'o-nobody']) {
    const q = await call(ai, x), js = JSON.stringify(q);
    ok(!q.ok && !/8,500|9,000|O1|972|rows|cells|1 单/.test(js), tag + '5 ' + x + ' 被拒且无数（' + (q.msg || q.err || '') + '）');
  }
  for (const x of ['o-b', 'o-b0', 'o-bT', 'o-a']) { const q = await call(ai, x); ok(q.ok && q.data.status === 'ok' && q.data.cells[0].v === '8,500', tag + '5b ' + x + ' 可读'); }
  ok(ai._t.NO_QUOTA.indexOf('qLedgerDraft') >= 0 && JSON.stringify(ai._t.ALLOW.qLedgerDraft) === '["boss","admin"]', tag + '5c 不占模型额度；岗位表只有 boss／admin');
  // 6 只读
  const before = JSON.stringify(S.orders) + JSON.stringify(S.weekly_report_snap) + JSON.stringify(S.plans);
  await call(ai, 'o-b'); await call(ai, 'o-a');
  ok(before === JSON.stringify(S.orders) + JSON.stringify(S.weekly_report_snap) + JSON.stringify(S.plans), tag + '6 调用前后订单／快照／计划不变');
  const first = JSON.stringify((await call(ai, 'o-b')).data);
  S.orders.push(F.IN('Z', '2026-10-13', F.P20, 500, 800));
  ok(first === JSON.stringify((await call(ai, 'o-b')).data), tag + '6b 事后来一批入库，输出逐字相同（只认封存值）');
}
// 封存口径（api 侧 riskFacts.unbilled）
function sealSuite(WR, tag) {
  const base = ords();
  const mk = (extra) => F.sealed({ orders: base.concat(extra) }, WR).risk.unbilled;
  const u0 = mk([]);
  ok(u0 && u0.count === 1 && u0.milli === 10000, tag + '4 基线：O1 一单、10 吨未开票');
  const inv = Object.assign(F.OUT('O2', '2026-10-09', F.P25, 5, 4500), { saleInvoiceStatus: 'invoiced' });
  const stockIn = Object.assign(F.IN('K1', '2026-10-02', F.P25, 30, 900), { stockOwner: '外单位' });
  const stockOut = Object.assign(F.OUT('K2', '2026-10-09', F.P25, 8, 7000), { stockOwner: '外单位' });
  const vo = Object.assign(F.OUT('O3', '2026-10-09', F.P25, 2, 1800), { voided: true });
  const late = F.OUT('O4', '2026-10-13', F.P25, 2, 1800);
  const um = mk([inv, vo, late]);
  ok(um && um.count === 1 && um.milli === 10000, tag + '4a 已开票、作废、封存日之后的单不进未开票（实得 ' + JSON.stringify(um) + '）');
  let ur; try { ur = mk([stockIn, stockOut]); } catch (e) { ur = e.message; }
  ok(ur && ur.count === 1 && ur.milli === 10000, tag + '4c 寄存货的出库不进未开票（实得 ' + JSON.stringify(ur) + '）');
  // 寄存货在取数口径（weekly_sources）里就被挡掉：封存前不进订单源，所以不进收入、成本、未开票
  const WS = require('../cloudfunctions/api/weekly_sources.js');
  const rows = { orders: base.concat([stockIn, stockOut]), prices: F.prices(), plans: F.plans(), users: [], millstock: [{ _id: 'CONFIG' }] };
  const fake = { readAll: async (nm) => ({ data: rows[nm] }), stableJson: JSON.stringify, db: { collection: nm => ({ where: () => ({ count: async () => ({ total: rows[nm].length }) }) }) } };
  WS.load(fake).then(src => {
    const sd = F.sealed({ orders: src.orders.rows }, WR);
    ok(src.orders.rows.every(x => !x.stockOwner) && sd.summary.saleFen === 850000 && sd.summary.cogsFen === 900000 && sd.risk.unbilled.count === 1, tag + '4d 寄存货被取数口径挡在封存之外：收入 8,500、成本 9,000、未开票仍 1 单');
  });
  const pi = Object.assign(F.OUT('O5', '2026-10-09', F.P25, 5, 4500), { saleInvoiceStatus: 'none' });
  const u5 = mk([pi]); ok(u5 && u5.count === 2 && u5.milli === 15000, tag + '4e 开票状态为 none 的算未开票（2 单 15 吨）');
}
(async () => {
  console.log('\n【d1932】G07 出账稿');
  const WR = load('cloudfunctions/api/weeklyreport.js');
  const ai = load('cloudfunctions/ai/index.js');
  sealSuite(WR, ''); await suite(ai, '', WR);
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = async (tag, file, from, to, useWR) => {
    let a2, w2 = null; try { if (useWR) { w2 = load('cloudfunctions/api/weeklyreport.js', { replace: Array.isArray(from) ? from.map((f, i) => ({ from: f, to: to[i] })) : [{ from, to }] }); a2 = ai; } else a2 = load(file, { replace: [{ from, to }] }); } catch (e) { ok(false, '反证 ' + tag + ' 加载失败：' + e.message); return; }
    const b0 = bad, n0 = n, log = console.log, lines = []; console.log = x => lines.push(x);
    try { if (useWR) sealSuite(w2, ''); await suite(a2, '', w2 || WR); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log; const red = lines.filter(l => /❌/.test(l)); bad = b0; n = n0;
    ok(red.length > 0, '反证 ' + tag + '：去掉修复后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 56) + '…）');
  };
  await rev('业务经理也给', 'cloudfunctions/ai/index.js', "qLedgerDraft: ['boss', 'admin'],", "qLedgerDraft: ['boss', 'admin', 'sales', 'keeper', 'purchase', 'guest'],");
  await rev('分公司领导也给', 'cloudfunctions/ai/index.js', "if (me.role === 'boss' && data.unitScope(me)) return fail('没有权限，请联系运维开通');\n    let doc = await weekDocOf(me, e);\n", "let doc = await weekDocOf(me, e);\n");   // 2026-11-22 问1293-02：锚点随问1231-01 在 qLossRisk 里多了 bookDeny 一行、旧 let prev 已不在，改认紧跟 unitScope 行的 weekDocOf 注释尾；反证内容不变（撤掉分公司领导硬拦）
  // 2026-10-17 审核：NO_QUOTA 名单续了 histList 等（N15）；周报 FIFO 入口多了坏单隔开 badSet（9612951e），两处锚点跟着改
  await rev('占额度', 'cloudfunctions/ai/index.js', "'qLossRisk', 'qLedgerDraft', 'exportDo', 'exportBudget', 'exportTable',", "'qLossRisk', 'exportDo', 'exportBudget', 'exportTable',");
  await rev('上期取成最新一期', 'cloudfunctions/ai/index.js', "prev = await data.sealedWeekBoss(doc.period.compare[0], require('./bookgate.js').bookRead(me, e).scopeKey);", "prev = await data.sealedWeekBoss();");
  // 2026-10-16 整合：10-15 起 FIFO 入口（sources.orders.rows.filter）已先剔寄存货，未开票这道闸成了第二道；反证要两道一起拿掉才能红
  await rev('未开票把寄存货算进去', null, ["if (!o || o.voided === true || !inBk(o, bk) || (o.mode", "inBk(o, bkOf(sources)) && !badSet.has(o) && o.date <= period.current[1]"], ["if (!o || o.voided === true || (o.mode", "!badSet.has(o) && o.date <= period.current[1]"], true);
  await rev('未开票把已开票算进去', null, " || o.saleInvoiceStatus === 'invoiced') return;\n        if (!ymdOk(o.date)", ") return;\n        if (!ymdOk(o.date)", true);
  console.log(bad ? ('\n❌ d1932 有 ' + bad + ' 处不对（共 ' + n + ' 条）') : ('\n✅ d1932 全部通过（共 ' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
