// d421 · 2026-09-27 代码：T4（Codex 第十轮落实单 T4；规格-65-上线过渡 §一、§二）
// ① 正式报告暂停：export 云函数 report（周 / 月 / 自定义 Word）、batchpnl（带有效凭证）各岗位一律「正式报告暂停导出」——不回 fileID、不上传、不写 exports / oplogs / exportLogs
// ② 别的导出照旧能出（flow）
// ③ qOrders 带 withMeta:true 回 { list, asOf, dataVer }（服务端时刻、数据指纹）；不带仍回数组（老前端不受影响）
// ④ 报告页：期间栏固定「当前测算预览 · 非正式经营周报」；拿到 meta 显示 取数截至 + 版本 dataVer/algoVer，老服务端回数组 → 「取数截至未取得」、要点不出；
//    导出 Word、导出 Excel 两个按钮不出；批次标题、每一批、每行分摊都标「先进先出测算／非实物批次追踪」；批次元信息带 algoVer
// ⑤ AI：批次毛利、入库批次、经营数随答带来源和取数截至；提示词 8-2
// ⑥ price.js 六份逐字一致（含 ALGO_VER、dataVerOf、ordersOf）
// 反证：撤掉 export 那一行写死拒（load drop FORMAL_OFF）→ ① 红
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs'), crypto = require('crypto');
const { mkPage } = require('./mpload');
const { load, S, as, FORMAL_OFF } = require('./load');
const SDK = require('wx-server-sdk');
const ROOT = path.join(__dirname, '..');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 0));
const REVERT = process.env.D421_REVERT === '1';   // 反证开关：撤修复
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true }, x || {});
const S20 = 'Φ20×12000';
const P = (date, guide) => ({ diameter: 20, category: '螺纹钢', date, mill: guide + 103, spread: 103 });
const ORDERS = [
  { _id: 'i1', code: 'SJ-RK0911-03', mode: 'in', date: '2026-09-11', items: [{ spec: S20, weight: 30, settled: true, costPrice: 3420 }] },
  { _id: 'o1', code: 'XS-0916-01', mode: 'out', wxStatus: 'done', date: '2026-09-16', party: '甲', items: [{ spec: S20, weight: 12, saleAmount: 42720 }] },
];
const PRICES = [P('2026-09-10', 3380), P('2026-09-16', 3440), P('2026-09-22', 3500)];
const reset = () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('bt', 'boss', { orgUnit: '公司领导' }), U('bb', 'boss', { orgUnit: '集采分公司' }), U('a', 'admin'), U('s', 'sales', { orgUnit: '集采分公司' }), U('k', 'keeper'), U('p', 'purchase')];
  S.orders = JSON.parse(JSON.stringify(ORDERS)); S.prices = JSON.parse(JSON.stringify(PRICES));
  S.oplogs = []; S.exportLogs = []; S.exports = [];
};

(async () => {
  console.log('\n【d421】T4 正式报告暂停 + 预览印记' + (REVERT ? '（反证：撤掉写死拒）' : ''));
  reset();
  const api = load('cloudfunctions/api/index.js');
  const ex = load('cloudfunctions/export/index.js', REVERT ? { drop: [FORMAL_OFF] } : undefined);
  const up = []; const _up = SDK.uploadFile; SDK.uploadFile = async o => { up.push(o); return _up(o); };

  // ① 正式导出一律拒、零副作用
  console.log('\n① 正式周报 / 批次 Excel 暂停');
  as('o-bt'); const q0 = await api.main({ action: 'qBatchPnl', start: '2026-09-15', end: '2026-09-24' });
  const V = q0 && q0.ok && q0.data && q0.data.voucher;
  ok(!!V, '421-0 前提：公司领导拿到有效批次凭证（' + (V ? '有' : JSON.stringify(q0 && q0.msg)) + '）');
  const REP = k => ({ title: '经营' + k, sub: '2026-09-15 — 2026-09-21', sections: [{ key: 'sum', h: '一、经营概况', lines: ['x'] }] });
  const snap = () => JSON.stringify([(S.exports || []).length, (S.oplogs || []).length, (S.exportLogs || []).length, (S.batchPnlVouchers || []).length, up.length]);
  const cases = [];
  for (const who of ['o-bt', 'o-bb', 'o-a', 'o-s', 'o-k', 'o-p']) {
    for (const k of ['周报', '月报', '自定义']) cases.push([who, 'report·' + k, { type: 'report', report: REP(k), batchVoucher: V, fileName: '经营' + k }]);
    cases.push([who, 'batchpnl', { type: 'batchpnl', voucher: V, fileName: '批次价格涨跌' }]);
  }
  let allRej = true, sideFx = [], files = [];
  for (const [who, tag, ev] of cases) {
    const s0 = snap(); as(who); const r = await ex.main(ev);
    if (!(r && r.ok === false && r.msg === '正式报告暂停导出')) allRej = false;
    if (r && r.fileID) files.push(who + ' ' + tag);
    if (snap() !== s0) sideFx.push(who + ' ' + tag);
  }
  ok(allRej, '★ 421-1 六个岗位 × 周报 / 月报 / 自定义 Word + 批次 Excel（带有效凭证）共 ' + cases.length + ' 次，全回「正式报告暂停导出」');
  ok(!files.length, '★ 421-2 一个 fileID 都不回' + (files.length ? '：' + files.slice(0, 4).join('、') : ''));
  ok(!sideFx.length && up.length === 0, '★ 421-3 零副作用：不上传、不写 exports / oplogs / exportLogs / 凭证' + (sideFx.length ? '：' + sideFx.slice(0, 4).join('、') : ''));
  // 拒在最前：写死拒那一行在 type 取出之后、任何读写之前
  const exSrc = fs.readFileSync(path.join(ROOT, 'cloudfunctions/export/index.js'), 'utf8');
  const iType = exSrc.indexOf("const type = event.type || 'flow';"), iOff = exSrc.indexOf(FORMAL_OFF);
  const mid = iType >= 0 && iOff > iType ? exSrc.slice(iType, iOff) : '';
  ok(iOff > iType && !/db\.|collection\(|uploadFile|await /.test(mid.replace(/\/\/[^\n]*/g, '')), '421-4 写死拒紧跟 type 取出，前面不碰库、不上传');

  // ② 别的导出照旧
  console.log('\n② 别的导出不受影响');
  up.length = 0; as('o-bt'); const rf = await ex.main({ type: 'flow', start: '2026-09-01', end: '2026-09-24' });
  ok(rf && rf.ok && rf.fileID && up.length === 1, '421-5 公司领导导出入库流水（flow）照出文件（' + (rf && (rf.fileName || rf.msg)) + '）');
  SDK.uploadFile = _up;

  // ③ qOrders withMeta
  console.log('\n③ qOrders 取数截至 + 数据版本');
  reset(); as('o-bt');
  const PR = require(path.join(ROOT, 'cloudfunctions/api/price.js'));
  const t0 = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
  const qm = await api.main({ action: 'qOrders', withMeta: true });
  const t1 = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
  const d = qm && qm.data;
  ok(qm && qm.ok && d && !Array.isArray(d) && Array.isArray(d.list) && d.list.length === ORDERS.length, '421-6 withMeta:true 回 { list }（' + (d && d.list ? d.list.length : '—') + ' 张）');
  ok(d && /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(d.asOf || '') && d.asOf >= t0 && d.asOf <= t1, '421-7 asOf 是服务端北京时刻 yyyy-mm-dd hh:mm（' + (d && d.asOf) + '）');
  ok(d && /^[0-9a-f]{8}$/.test(d.dataVer || '') && d.dataVer === PR.dataVerOf(d.list), '421-8 dataVer 是 list 的 8 位指纹（' + (d && d.dataVer) + '）');
  S.orders[1].items[0].weight = 13;
  const qm2 = await api.main({ action: 'qOrders', withMeta: true });
  ok(qm2.data.dataVer !== d.dataVer, '421-9 数据一变 dataVer 就变');
  const qa = await api.main({ action: 'qOrders' });
  ok(qa && qa.ok && Array.isArray(qa.data) && qa.data.length === ORDERS.length, '421-10 不带 withMeta 仍回数组（老前端照旧）');
  const qb = await api.main({ action: 'qBatchPnl', start: '2026-09-15', end: '2026-09-24' });
  ok(qb.ok && qb.data.algoVer === PR.ALGO_VER && PR.ALGO_VER === 'fifo-D25', '421-11 qBatchPnl 回 algoVer（' + (qb.data && qb.data.algoVer) + '）');

  // ④ 10-03 定稿：五块报告只读服务端 qWeeklyReport，旧 pv/loadBatch 协议已撤。
  console.log('\n④ 报告页印记、按钮');
  const top = S.users[0];
  const requests = [];
  const mk = reportResp => {
    wx.cloud = Object.assign({}, wx.cloud, { callFunction: async () => ({ result: { ok: true, data: { user: top } } }) });
    const pg = mkPage('pages/report/index.js', { me: top, call: async (a) => {
      requests.push(a);
      if (a === 'qWeeklyReport') return reportResp;
      if (a === 'qPrices') return JSON.parse(JSON.stringify(PRICES));
      if (a === 'getConfig') return { fundLimit: 1000000 };
      if (a === 'qBatchPnl') return qb.data;
      return {};
    } });
    pg.setData({ start: '2026-09-15', end: '2026-09-24' });
    return pg;
  };
  const WR = require('../cloudfunctions/api/weeklyreport');
  const report = WR.build(require('./d600_weeklyreport_math').input);
  let pg = mk(report);
  pg.load(); for (let i = 0; i < 6; i++) await flush();
  ok(pg.data.v && pg.data.v.ok && pg.data.v.stamps.asOf === undefined && pg.data.v.stamps.ver === '成本口径 ' + report.calculationVersion, '421-12 截至与口径版本全部取服务端');
  pg = mk(JSON.parse(JSON.stringify(ORDERS)));
  pg.setData({ pv: { asOf: 'x', dataVer: 'y', algoVer: 'z' } });
  pg.load(); for (let i = 0; i < 6; i++) await flush();
  ok(!pg.data.v.ok && pg.data.v.stamps.asOf === undefined && pg.data.v.cards.every(x => x.val === '—'), '421-13 老协议数组不得伪造时刻或零盈亏');
  pg = mk({ list: [], asOf: '2026-09-27 10:05' });   // 缺 dataVer
  pg.load(); for (let i = 0; i < 6; i++) await flush();
  ok(!pg.data.v.ok && !pg.data.v.stamps.full && pg.data.ai.can === false, '421-14 非完整周报不出盈亏与AI研判');
  const W = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/report/index.wxml'), 'utf8');
  const Wn = W.replace(/<!--[\s\S]*?-->/g, '');
  const iRange = Wn.indexOf('class="range"'), iReady = Wn.indexOf('wx:if="{{ready}}"');
  const iTag = Wn.indexOf('当前测算预览 · 非正式经营周报');
  ok(requests.includes('qWeeklyReport') && !requests.includes('qOrders') && !requests.includes('qBatchPnl'), '421-15 页面不再自行从旧订单计算周报');
  ok(!Wn.includes('v.stamps.asOf') && Wn.includes('{{v.stamps.ver}}') && Wn.includes("取数不完整"), '421-16 页面显示真实取数时刻、口径版本与完整性');
  ok(!/bindtap="exportDoc"/.test(Wn) && !/bindtap="exportBatchXls"/.test(Wn) && !/导出 Word 报告|导出 Excel/.test(Wn), '★ 421-17 导出 Word 报告、导出 Excel 两个按钮都不出');
  ok(pg.data.ai && !pg.data.ai.can && pg.data.ai.line === '数据不全，暂不研判', '421-18 不完整数据不提供AI结论');
  const TG = '先进先出测算／非实物批次追踪';
  // 2026-10-09 用户令删掉「账面成本层…」固定灰字（不写说明性提示语），取代原 421-19/421-20
  ok(!Wn.includes('账面成本层，不等于实物批次'), '421-19 批次明细不再挂成本层说明灰字');
  ok(!/>先进先出测算</.test(Wn), '421-21 不恢复被撤的逐行印记');
  ok(Wn.includes('{{v.stamps.ver}}'), '421-22 成本版本在统一印记显示');
  pg = mk({ list: JSON.parse(JSON.stringify(ORDERS)), asOf: '2026-09-27 10:05', dataVer: 'abcd1234' });
  pg.load(); for (let i = 0; i < 6; i++) await flush();
  ok(!pg.data.v.ok && pg.data.v.stamps.ver === '成本口径未取得', '421-23 旧订单meta不冒充新版成本版本');
  ok(typeof pg.loadBatch === 'undefined' && typeof pg.batchDocLines === 'undefined', '421-24 被撤的独立批次导出路径不恢复');

  // ⑤ AI
  console.log('\n⑤ AI 来源 + 取数截至');
  reset();
  const AI = path.join(ROOT, 'cloudfunctions', 'ai');
  const asst = require(path.join(AI, 'assistant.js')), aiData = require(path.join(AI, 'data.js'));
  S.aiconfig = [{ _id: 'CONFIG', enabled: true }];
  const me = S.users[0];
  const envT = { asOf: () => '2026-09-27 09:30', orders: aiData.orders, ownOrders: () => aiData.scopedOrders(me), prices: aiData.prices, plans: () => aiData.scopedPlans(me), priceDocs: () => aiData.all('prices', {}) };
  as('o-bt');
  const am = await asst.answer(me, 'margin', { groupBy: 'batch', from: '2026-09-15', to: '2026-09-24' }, '2026-09-24', envT);
  ok(/先进先出测算 · 取数截至 2026-09-27 09:30/.test(am.text || '') && am.data && am.data.asOf === '2026-09-27 09:30' && am.data.source === '先进先出测算', '421-25 AI 批次毛利：文字带「先进先出测算 · 取数截至」，data 带 asOf、source');
  const ib = await asst.answer(me, 'inboundBatches', { spec: S20, n: 1 }, '2026-09-24', envT);
  ok(/先进先出测算 · 取数截至 2026-09-27 09:30/.test(ib.text || '') && ib.data && ib.data.asOf === '2026-09-27 09:30', '421-26 AI 入库批次：带来源、取数截至');
  const bz = await asst.answer(me, 'bizSummary', { period: 'custom', start: '2026-09-15', end: '2026-09-21' }, '2026-09-24', envT);
  ok(/当前测算 · 取数截至 2026-09-27 09:30/.test(bz.text || '') && bz.data && bz.data.asOf === '2026-09-27 09:30', '421-27 AI 经营数：带「当前测算 · 取数截至」');
  const aiIdx = fs.readFileSync(path.join(AI, 'index.js'), 'utf8');
  ok(/asOf: stamp, ordersRaw: \(\) => \{ stamp\(\); return raw\(\); \}, orders: once\('o', \(\) => \{ stamp\(\); return raw\(\)\.then\(data\.ordersFrom\); \}\), ordersAll: once\('oa', \(\) => \{ stamp\(\); return raw\(\)\.then\(data\.ordersAllFrom\); \}\), ownOrders: once\('oo', \(\) => \{ stamp\(\); return raw\(\)\.then\(r => data\.scopedOrders\(me, r\)\); \}\)/.test(aiIdx), '421-28 AI 取数截至 = 头一回读订单时的服务端时刻（envLazy）');
  const asSrc = fs.readFileSync(path.join(AI, 'assistant.js'), 'utf8');
  ok(/'8-2\. 答批次盈亏、周报、经营测算时，把工具结果里的来源和取数截至原样带上[^']*不说成实际批次利润，不说成正式周报。'/.test(asSrc), '421-29 提示词 8-2：原样带来源和取数截至，不说成实际批次利润、正式周报');

  // ⑥ price.js 六份
  const PJ = ['miniprogram/utils/price.js'].concat(['api', 'ai', 'export', 'dailyExportMail', 'settle'].map(f => 'cloudfunctions/' + f + '/price.js'));
  const hs = PJ.map(f => crypto.createHash('md5').update(fs.readFileSync(path.join(ROOT, f))).digest('hex'));
  ok(new Set(hs).size === 1, '421-30 price.js 六份逐字一致（' + hs[0].slice(0, 8) + '）');

  console.log('\n' + (bad ? '❌ ' + bad + ' 条没过（共 ' + n + '）' : '✅ 全部 ' + n + ' 条通过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
