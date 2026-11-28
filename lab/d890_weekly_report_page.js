// 2026-10-26 修：默认期周一周二是上周，比较行标签随期走（index.js cmpW：lastWeek→比上上周），期望按实际默认期取，不再写死「比上周同期」（周一跑会红，数值与格式断言不变）。
// d890：18 号领导周报页接 qWeeklyReport（10-04）。
// 2026-10-17 审核：962106ab N22「较比较期」按所选期改说，周报默认「比上周」，期望照改
// 覆盖：十态（正常／加载／空／错误／异常提示／W≤0／分公司领导／.lite／版本不同／旧请求丢弃）、未就绪不出 0、
//       分公司领导只看本单位且无批次层、额度行只给 role==='boss' 且全公司范围（运维也不出）、谁卖的出名字不出 openid。
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const { mkPage, ROOT } = require('./mpload.js');
const W = require('../cloudfunctions/api/weeklyreport');

let pass = 0;
function ck(c, m) { assert(c, m); pass++; }
const tick = () => new Promise(r => setTimeout(r, 0));
const settle = async () => { for (let i = 0; i < 8; i++) await tick(); };

// ---- 真服务端出数（d600 同一组假数据，业务经理名 FAKE_）----
const source = rows => ({ complete: true, stable: true, rows });
const docs = [
  { _id: 'i1', code: 'IN-A', mode: 'in', date: '2026-09-01', items: [{ spec: 'Φ16×9000', weight: 25, settled: true, costPrice: 3000, costAmount: 75000 }] },
  { _id: 'i2', code: 'IN-B', mode: 'in', date: '2026-09-21', items: [{ spec: 'Φ16×9000', weight: 15, settled: true, costPrice: 3200, costAmount: 48000 }] },
  { _id: 'o1', code: 'OUT-A', mode: 'out', wxStatus: 'done', date: '2026-09-20', orgUnit: '集采分公司', salesOpenid: 'FAKE_openid_a', payStatus: 'unpaid', items: [{ spec: 'Φ16×9000', weight: 10, saleAmount: 33000 }] },
  { _id: 'o2', code: 'OUT-B', mode: 'out', wxStatus: 'done', date: '2026-09-28', orgUnit: '集采分公司', customerName: 'FAKE_客户乙', salesOpenid: 'FAKE_openid_a', payStatus: 'unpaid', items: [{ spec: 'Φ16×9000', weight: 20, saleAmount: 68000 }] }
];
const input = { sources: { orders: source(docs), prices: source([]), plans: source([]),
  users: source([{ _id: 'manager-a', _openid: 'FAKE_openid_a', role: 'sales', status: 'active', name: 'FAKE_经理甲' }]),
  millstock: source([{ _id: 'CONFIG', fundBatches: [{ amount: 200000 }] }]) }, today: '2026-10-03', asOfMs: Date.parse('2026-10-02T16:40:00Z'),
  period: { kind: 'custom', start: '2026-09-28', end: '2026-09-28' }, comparePeriod: ['2026-09-20', '2026-09-20'] };
const FULL = W.build(input);
ck(FULL.ready && FULL.managers[0].managerName === 'FAKE_经理甲' && FULL.comparisonManagers[0].managerRef === 'manager-a', '服务端：谁卖的带名字和比较期');
ck(!/FAKE_openid_a|salesOpenid/.test(JSON.stringify(FULL)), '服务端：不下发 openid');
{ const m = FULL.managers[0], c = m.customers || [];
  ck(c.length === 1 && c[0].customerName === 'FAKE_客户乙' && c.reduce((a, x) => a + x.grossFen, 0) === m.grossFen && c.reduce((a, x) => a + x.quantityMilli, 0) === m.quantityMilli, '服务端：经理下按客户分层，合计＝经理行'); }

const BOSS = { _id: 'u1', role: 'boss', status: 'active', orgUnit: '公司领导' };
const TRADE = { _id: 'u4', role: 'boss', status: 'active', orgUnit: '贸易分公司' };
const ADMIN = { _id: 'u2', role: 'admin', status: 'active' };
const UNIT = { _id: 'u3', role: 'boss', status: 'active', orgUnit: '集采分公司' };

async function open(me, reply, opt) {
  opt = opt || {};
  wx._store = { user_role: me.role };
  wx.getDeviceInfo = () => ({ benchmarkLevel: opt.bench === undefined ? 50 : opt.bench });
  const calls = [];
  const P = mkPage('pages/report/index.js', { me, fetchMe: async () => me, call: (a, d) => {
    calls.push([a, d]);
    if (a === 'qWeeklyReport') return typeof reply === 'function' ? reply(d) : (reply instanceof Error ? Promise.reject(reply) : Promise.resolve(JSON.parse(JSON.stringify(reply))));
    if (a === 'qTrace') return Promise.resolve(opt.trace || { people: [], pending: [] });
    if (a === 'qDaily') return Promise.resolve(opt.daily || null);
    return Promise.resolve(null);
  } });
  P.onLoad(opt.q || {});
  if (!opt.noSettle) await settle();
  P._calls = calls;
  return P;
}
const noZero = v => v.cards.every(c => c.val !== '0' && !/^0(\.0+)?$/.test(c.val));
const CMPW = P => P._calls[0][1].period.kind === 'lastWeek' ? '比上上周' : '比上周同期';   // 2026-10-26：默认期周一周二落在上周
const label = (v, k) => v.cards.filter(c => c.key === k)[0];

async function main() {
  // ① 正常态：公司领导，真服务端回包
  let P = await open(BOSS, FULL);
  let v = P.data.v;
  { // 审核 10-19：9612951e W10 周一、周二默认上周，其余日子默认本周——期望随当天星期几走，不写死
    const wd = (new Date(new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10) + 'T00:00:00Z').getUTCDay() + 6) % 7;
    const want = wd <= 1 ? 'lastWeek' : 'week';
    ck(P._calls[0][0] === 'qWeeklyReport' && P._calls[0][1].period.kind === want, '默认本周走 qWeeklyReport（周一周二为上周）'); }
  ck(v.ok && v.stamps.full && v.stamps.asOf === undefined && v.stamps.ver === '成本口径 weekly-fifo-v1' && v.stamps.cmp === '比较期 9-20～9-20', '印记：口径、完整、比较期（页顶不再有截至）');
  ck(label(v, 'gross').val === '7,000.00' && label(v, 'gross').cmp === CMPW(P) + ' +4,000.00' && label(v, 'gross').cmpCls === 'up', '毛利 7,000.00 比上周同期 +4,000.00（问094-8-08：元两位）');
  ck(label(v, 'tons').val === '20.000' && label(v, 'sale').val === '6.800' && label(v, 'sale').label === '销售额（万元）' && label(v, 'sale').unit === '', '出库量（吨）20.000、销售额（万元）6.800（9612951e W 组万元三位）');
  ck(v.factors && v.factors.cells.map(c => c.v).join('|') === '+3,000.00|+2,000.00|' + '−' + '1,000.00' && /\+4,000\.00 元/.test(v.factors.head) && /合计 \+4,000\.00 元/.test(v.factors.sum), '三因素 +3,000.00 +2,000.00 −1,000.00＝+4,000.00（元两位、千分位）');
  ck(v.specs.rows.reduce((a, x) => a + x.grossY, 0) === v.specs.tot.grossY && v.specs.tot.gross === '7,000.00' && v.specs.tot.grossFen === 700000, '规格毛利列相加＝合计（元两位）');
  ck(v.managers.length === 1 && v.managers[0].name === 'FAKE_经理甲' && v.managers[0].cmp === '+4,000.00' && v.managers[0].gross === '7,000.00', '谁卖的：名字＋较比较期');
  ck(v.inv.map(x => x.k).join(',') === 'stock,value,aged,fund' && v.inv[0].cells[1].k === '批完后（吨）' && v.inv[1].cells[0].k === '货值（万元）' && !/未结清|应收/.test(JSON.stringify(v.inv)), '公司领导：四组含额度（问965 C 三组数格）（9612951e W 组删未结清订单金额，先款后货不做应收类）');
  ck(!P.data.noCustom && P.data.fundOk, '公司领导有自选、有额度');
  // 问094-8-02／8-08：规格、经理都进统一半屏（dtOpen），批次明细是半屏里折叠的「成本层」；一行＝入库日→出库日
  ck(P.dtOpen({ currentTarget: { dataset: { k: 'spec', i: 0 } } }) && P.data.dtShow, '规格行点开进统一半屏');
  const dt = P.data.dt;
  ck(dt.kind === 'spec' && dt.foldTitle === '成本层' && dt.foldN === 2 && dt.fold[0][0] === '9-1 → 9-28', '批次明细：一行＝入库日×出库日');
  ck(dt.fold[0][1] === '15.000' && dt.fold[0][2] === '3,000.00' && dt.fold[0][3] === '3,400.00' && dt.fold[0][4] === '+400.00', '批次明细：吨、进价、售价、每吨毛利');
  ck(FULL.specs[0].details[0].inRef === 'IN-A' && FULL.specs[0].details[0].inLine === 0 && FULL.specs[0].details[0].outRef === 'OUT-B' && FULL.specs[0].details[0].outLine === 0, '服务端批次层仍带 入库单／出库单号与行下标（页面显示行号＝下标＋1）');
  ck(dt.seg1[0].v === '20.000' && dt.seg1[2].v === '+7,000.00' && /FIFO 成本 3,050/.test(dt.line), '批次合计对平规格行');
  ck(P.data.dt.title === 'Φ16×9米', '半屏标题');
  ck(v.managers[0].tap === true && /data-k="mgr"[^>]*bindtap="\{\{item.tap \? 'dtOpen' : ''\}\}"/.test(fs.readFileSync(path.join(ROOT, 'pages/report/index.wxml'), 'utf8')), '谁卖的：经理行可点开（›）');
  P.dtOpen({ currentTarget: { dataset: { k: 'mgr', key: v.managers[0].key } } });
  ck(P.data.dtShow && P.data.dt.title === 'FAKE_经理甲 的客户' && P.data.dt.foldN === 1 && P.data.dt.fold[0][0] === 'FAKE_客户乙' && P.data.dt.fold[0][2] === '7,000.00' && P.data.dt.fold[0][1] === '20.000', '点开经理：卖给哪些客户（吨、毛利）');

  // 贸易分公司领导同公司领导：有额度
  P = await open(TRADE, FULL);
  ck(P.data.v.inv.some(x => x.k === 'fund') && !P.data.noCustom, '贸易分公司领导：有额度行');

  // ② 运维：10-29 用户令「运维全部功能可用」，额度行改为出（与 permtable.fundSeeOk 同判）；其余岗位、单位领导仍无额度行（见下方各条）
  P = await open(ADMIN, FULL);
  ck(P.data.v.inv.some(x => x.k === 'fund') && P.data.fundOk && !P.data.noCustom, '运维：出额度行（10-29 用户令）');

  // ③ 分公司领导：服务端只给上周封存，千元汇总、无批次层
  const snap = JSON.parse(JSON.stringify(Object.assign({}, W.build(Object.assign({}, input, { today: '2026-10-05', period: { kind: 'lastWeek' }, comparePeriod: undefined, inScope: o => o.orgUnit === '集采分公司', scopeKey: 'unit:集采分公司' })), { snapshotStatus: 'sealed', revision: 1 })));
  const unitReply = await W.serve(UNIT, { period: { kind: 'lastWeek' } }, { today: '2026-10-05', readSnapshot: async () => snap })   // 问094-6-13：单位领导本周／本月改为本单位实时现算，封存周要显式 lastWeek;
  ck(unitReply.ready && unitReply.asOfBJ && !/details|inRef/.test(JSON.stringify(unitReply)), '服务端分公司投影：无批次层');
  // 问1081-34：周报闸白名单，已撤的电商分公司领导取周报必拒，手里有封存快照也不出数
  const goneReply = await W.serve({ _id: 'u9', role: 'boss', status: 'active', orgUnit: '电商分公司' }, { period: { kind: 'lastWeek' } }, { today: '2026-10-05', readSnapshot: async () => Object.assign({}, snap, { scopeKey: 'unit:电商分公司' }) });
  ck(goneReply.code === 'NO_PERMISSION' && !goneReply.ready && !goneReply.summary && !goneReply.specs, '已撤的电商分公司领导：周报 NO_PERMISSION、不出数');
  P = await open(UNIT, unitReply);
  v = P.data.v;
  ck(P.data.noCustom && !P.data.fundOk && P.data.kind === 'lastWeek', '分公司领导：无自选、分段落在上周');
  // 2026-10-10 K-2：单位领导库存区＝全库在库吨＋本单位出库＋货值＋库龄＋未结清，五行，无额度
  ck(!v.inv.some(x => x.k === 'fund') && v.inv.length === 3 && !/未结清|应收/.test(JSON.stringify(v.inv)) && v.inv[0].cells[0].k === '本单位在库（吨）' && v.inv[0].cells.some(c => c.k === '本单位出库（吨）'), '分公司领导：三组（问1004-115：非全库单位取本账，标「本单位在库」；本单位出库；W 组删未结清），无额度');
  P.dtOpen({ currentTarget: { dataset: { k: 'spec', i: 0 } } });
  ck(P.data.dtShow && P.data.dt.kind === 'spec' && !P.data.dt.hasFold && P.data.dt.foldN === 0, '分公司领导：弹层只有规格汇总，无成本层');
  P.dtOpen({ currentTarget: { dataset: { k: 'mgr', key: v.managers[0].key } } });
  ck(P.data.dt.foldN === 1 && P.data.dt.fold[0][0] === 'FAKE_客户乙' && unitReply.managers[0].customers.every(c => Number.isSafeInteger(c.grossFen) && c.grossFen === c.saleFen - c.cogsFen), '分公司领导：点开经理看本单位客户（盈亏到分，毛利＝销售额−成本）');
  P.setKind('custom');
  ck(P.data.kind !== 'custom', '分公司领导：自选切不进');

  // ④ 加载态：骨架，不出 0
  let release;
  P = await open(BOSS, () => new Promise(r => { release = r; }), { noSettle: true });
  ck(P.data.loading && P.data.v === null, '加载：骨架，v 为空不出数');
  release(FULL); await settle();
  ck(!P.data.loading && P.data.v.ok, '加载完成');

  // ⑤ 错误态：取数不完整 / FIFO 未就绪 / 读失败 —— 绝不出 0
  for (const bad of [{ ready: false, complete: false, code: 'SOURCE_INCOMPLETE', missing: ['orders'], summary: null, comparison: null, factors: null, blocks: [] },
    { ready: false, complete: false, code: 'FIFO_NOT_READY', missing: [], summary: null, comparison: null, factors: null, blocks: [] }, new Error('net')]) {
    P = await open(BOSS, bad);
    v = P.data.v;
    ck(!v.ok && noZero(v) && v.cards.every(c => c.val === '—' && c.cmp === '取数不完整，暂不比较'), '未就绪：四数写「—」、不比较（' + (bad.code || 'reject') + '）');
    ck(!v.stamps.full && v.noSplit === '毛利变化暂不拆分（原因：取数不完整）' && v.after.v === '—' && v.pending === '—', '未就绪：印记不完整、三因素不拆');
    ck(P.data.ai && P.data.ai.line === '数据不全，暂不研判' && !P.data.ai.can, '未就绪：AI 不研判');
    ck(!v.specs && !v.managers && !v.inv && P.data.stuckN === 0, '未就绪：其余块不出');
  }

  // ⑥ 版本不同：较比较期不出、原因写版本不同
  const vm = JSON.parse(JSON.stringify(FULL)); vm.comparison = null; vm.factors = null; vm.comparisonManagers = null; vm.bottlenecks = [{ code: 'VERSION_MISMATCH' }];
  P = await open(BOSS, vm);
  ck(P.data.v.cards.every(c => c.cmp === '版本不同，暂不比较') && P.data.v.noSplit === '毛利变化暂不拆分（原因：版本不同）' && label(P.data.v, 'gross').val === '7,000.00', '版本不同：绝对数照出，不比较不拆');
  ck(P.data.v.managers[0].cmp === '—', '版本不同：谁卖的较比较期写「—」');

  // ⑦ 异常提示：毛利率跌超 2 个百分点、待核吨超 5%
  const al = JSON.parse(JSON.stringify(FULL));
  al.summary.grossRatePct = 2.1; al.comparison.grossRatePct = 3.1; al.summary.pendingMilli = 12400; al.summary.pendingAlert = true;
  P = await open(BOSS, al);
  ck(P.data.v.alerts.length === 1 && P.data.v.alerts[0] === '缺进价或售价 12.400 吨，超过出库吨的 5%' && !/待核/.test(P.data.v.alerts.join('')), '跌 1.0 个百分点不提示，缺进价或售价超 5% 提示（问1166 口径；旧：待核吨 12.400 吨，超过出库吨的 5%）；再出现「待核」即红');
  al.summary.grossRatePct = 0.5;
  P = await open(BOSS, al);
  // 问1166-05：问1166 把「缺进价或售价」条排到「毛利率」条前（index.js 两行 push 顺序对调；旧顺序：毛利率在前、待核吨在后）；这里按现序钉死，两条原文都断言，顺序再变即红，已报审核
ck(P.data.v.alerts.length === 2 && P.data.v.alerts[0] === '缺进价或售价 12.400 吨，超过出库吨的 5%' && P.data.v.alerts[1] === '毛利率' + CMPW(P) + '跌 2.6 个百分点' && !/待核/.test(P.data.v.alerts.join('')), '跌超 2 个百分点提示（现序：缺进价或售价条在前；旧：毛利率条在前）');
  ck(P.data.v.pending === '12.400', '缺进价或售价吨照显示（旧名：待核吨）');

  // ⑧ W≤0：比率写「—」，绝对数照出可为负，5% 不判
  const wz = JSON.parse(JSON.stringify(FULL));
  Object.assign(wz.summary, { quantityMilli: -2000, saleFen: -96000, cogsFen: 30000, grossFen: -126000, afterFundingFen: -436000, grossRatePct: null, pendingMilli: 4000, pendingAlert: false });
  P = await open(BOSS, wz);
  v = P.data.v;
  ck(label(v, 'rate').val === '—' && label(v, 'rate').cmp === CMPW(P) + ' —' && label(v, 'gross').val === '−1,260.00' && label(v, 'tons').val === '−2.000', 'W≤0：毛利率「—」，毛利、吨照出为负');
  ck(v.alerts.length === 0 && v.pending === '4.000' && P.data.ai === null, 'W≤0：不提示、缺进价或售价吨照出、无 AI 行（旧：待核照出）');
  ck(v.specs.tot.price === '—' && v.specs.tot.gpt === '—', 'W≤0：合计行比率「—」');

  // ⑨ 空：卡在哪整块不出；有数才列
  const em = JSON.parse(JSON.stringify(FULL)); em.bottlenecks = [];
  P = await open(BOSS, em);
  ck(P.data.stuckN === 0 && P.data.v.stuck.length === 0, '空：卡在哪不出');
  const st = JSON.parse(JSON.stringify(FULL)); st.bottlenecks = [{ code: 'ESTIMATE_NOT_SETTLED', quantityMilli: 12000 }, { code: 'SALE_SETTLEMENT_PENDING', count: 3 }, { code: 'APPROVAL_DELAYED', count: 2 }, { code: 'FUND_LIMIT_UNKNOWN' }];
  P = await open(BOSS, st, { trace: { pending: [{ whoName: 'FAKE_甲', n: 1 }, { whoName: 'FAKE_乙', n: 1 }, { whoName: '', n: 3 }] } });
  ck(P.data.v.stuck.map(x => x.label + x.v + x.u).join('|') === '暂估没转实际价12.000吨|结算没核3批|等审批超过 24 小时2单', '卡在哪：只列有数的');
  ck(P.data.who.length === 2 && P.data.stuckN === 4, '卡在谁手里：按人汇总');

  // ⑩ .lite
  P = await open(BOSS, FULL, { bench: 10 });
  ck(P.data.lite === true, '.lite：低端机实色');
  const wxml = fs.readFileSync(path.join(ROOT, 'pages/report/index.wxml'), 'utf8');
  const wxss = fs.readFileSync(path.join(ROOT, 'pages/report/index.wxss'), 'utf8');
  ck(/class="(?:v\d+ )?page \{\{lite \? 'lite' : ''\}\}(?: \{\{mo\}\})?"/.test(wxml) && /\.lite \.kc,\.lite \.card\{ ?background:#FAF8F4;[^}]*border:1rpx solid var\(--sand-6\)/.test(wxss) && /\.lite \.seg\{ ?background:#F3F0EB/.test(wxss), '.lite 规则齐');

  // 旧请求后回来丢掉
  const rs = [];
  P = await open(BOSS, () => new Promise(r => rs.push(r)), { noSettle: true });
  P.setKind('month');
  rs[1](FULL); await settle();
  rs[0](Object.assign(JSON.parse(JSON.stringify(FULL)), { summary: Object.assign({}, FULL.summary, { grossFen: 1 }) })); await settle();
  ck(label(P.data.v, 'gross').val === '7,000.00' && P._calls.filter(c => c[0] === 'qWeeklyReport').length === 2, '快切：旧请求结果丢弃');

  // 静态：分段四项、AI 入口在分段前、额度行文字
  ck(/>本周</.test(wxml) && />上周</.test(wxml) && />本月</.test(wxml) && />自选</.test(wxml), '分段：本周／上周／本月／自选');
  ck(wxml.indexOf('<ai-entry for="boss"') < wxml.indexOf('class="seg"'), 'AI 入口在分段前');
  ck(!/fundLimit|getConfig|loadPriced|fifoBuild/.test(fs.readFileSync(path.join(ROOT, 'pages/report/index.js'), 'utf8')), '页面不自算 FIFO、不读额度配置');

  console.log('d890：通过 ' + pass + '、失败 0');
}
main().catch(e => { console.error(e); console.log('d890：失败 ' + (e && e.message)); process.exitCode = 1; });
