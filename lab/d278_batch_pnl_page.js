// d278 · 经营报告「批次价格涨跌」（规格-周报批次价格涨跌-20260924 §一～§七；审核 09-24 定 A；用户直接下令）
// 2026-09-24 云会话代码：原 lab/d265 改号 d278（d265 换成设计的新版草稿），留着管报告页那层；导出按 D25 ⑥ 改成凭证
// 三层：① utils/price.js batchLots 真本（小程序 / 云函数逐字同一份）算法；② 服务端 qBatchPnl 与 export batchpnl / report 的权限；③ 报告页排版、Excel 行、Word 一节
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 5));
global.wx = global.wx || {};
const P = require('../cloudfunctions/api/price.js');
const SP = 'Φ20×12 HRB400E', SPK = P.normSpec ? P.normSpec(SP) : 'Φ20×12HRB400E';
const PR = [{ diameter: 20, category: '螺纹钢', date: '2026-09-10', mill: 3500, spread: 100 },
            { diameter: 20, category: '螺纹钢', date: '2026-09-16', mill: 3600, spread: 100 },
            { diameter: 20, category: '螺纹钢', date: '2026-09-22', mill: 3550, spread: 100 }];
const IN = (code, date, w, x) => Object.assign({ code: code, mode: 'in', date: date, items: [Object.assign({ spec: SP, weight: w }, x || {})] });
const OUT = (code, date, w, sale, x) => Object.assign({ code: code, mode: 'out', wxStatus: 'done', date: date, items: [{ spec: SP, weight: w, saleAmount: sale === null ? 0 : w * sale }] }, x || {});

(async () => {
  console.log('\n【d278】批次价格涨跌');

  console.log('\n① batchLots 算法（utils/price.js 真本）');
  const ORD = [
    IN('RK-B', '2026-09-12', 10, { settled: true, costPrice: 3420 }),
    IN('RK-A', '2026-09-12', 5),                                          // 同一天：按单号 A 先出
    IN('RK-C', '2026-09-17', 20),
    Object.assign(IN('RK-C2', '2026-09-17', -2), { correctsCode: 'RK-C' }),   // 订正笔：抵回 RK-C 这一批，不另成一批
    OUT('CK-1', '2026-09-16', 8, 3560),                                    // 拆两批：RK-A 5 + RK-B 3
    OUT('CK-2', '2026-09-18', 10, null),                                   // 没售价：分摊、不算毛利
    OUT('CK-3', '2026-09-23', 20, 3400),                                   // 拆：RK-C 剩 15（18−3）；多出 5 → 未对上批次
    Object.assign(IN('RK-V', '2026-09-12', 99), { voided: true }),         // 作废不算
    { code: 'ZF-1', mode: 'direct', date: '2026-09-12', items: [{ spec: SP, weight: 50, saleAmount: 50 * 3600 }] },   // 直发不算
    IN('RK-LATE', '2026-09-30', 30)                                        // 期末之后：截断
  ];
  const r = P.batchLots(ORD, PR, { start: '2026-09-01', end: '2026-09-24', today: '2026-09-24' });
  const lots = (r.specs[0] || {}).lots || [];
  const by = c => lots.filter(L => L.code === c)[0] || {};
  ok(lots.map(L => L.code).join() === 'RK-A,RK-B,RK-C', '批次：同日按单号（A 先 B 后）、作废 / 直发 / 期末之后都不成批、订正笔不另成一批（' + lots.map(L => L.code).join() + '）');
  ok(by('RK-A').outs.length === 1 && by('RK-A').outs[0].w === 5 && by('RK-B').outs[0].code === 'CK-1' && by('RK-B').outs[0].w === 3, '先进先出：CK-1 的 8 吨拆成 RK-A 5 + RK-B 3');
  ok(by('RK-C').inW === 18, '订正笔抵回原批：RK-C 20 − 2 = 18（' + by('RK-C').inW + '）');
  ok(by('RK-A').est === true && by('RK-B').est === false && by('RK-B').cost === 3420 && by('RK-A').cost === 3400, '成本：已结算按结算价、没结算按入库日指导价挂「估」');
  ok(by('RK-B').gpTon === 140 && by('RK-B').gpSum === 420, '缺售价的 7 吨照分摊、不算毛利：RK-B 只算 CK-1 那 3 吨（每吨 +140、合计 +420）');
  const um = (r.specs[0] || {}).unmatched || [];
  ok(um.length === 1 && um[0].code === 'CK-3' && um[0].w === 5 && by('RK-C').gpSum === 15 * (3400 - 3500), '超卖：CK-3 多出 5 吨进「未对上批次」、不进毛利（RK-C 只算 15 吨）');
  ok(by('RK-C').gpTon === -100 && r.sum.earn === 2 && r.sum.lose === 1 && r.sum.n === 3, '顶上：赚 2 批、亏 1 批（每吨毛利正负），共 3 批');
  ok(by('RK-A').g0 === 3400 && by('RK-A').gLast === 3500 && by('RK-A').gChg === 100 && by('RK-C').gLast === 3450, '指导价：入库日 → 最后一次出库日（RK-C 最后出 09-23 取 3450）');
  const r2 = P.batchLots(ORD.concat([Object.assign(IN('RK-D', '2026-09-24', 6), { items: [{ spec: 'Φ16×12 HRB400E', weight: 6 }] })]), PR, { start: '2026-09-01', end: '2026-09-24', today: '2026-09-24' });
  const D = r2.specs.reduce((a, sp) => a.concat(sp.lots), []).filter(L => L.code === 'RK-D')[0];   // 另一个规格，免得把 CK-3 超卖那 5 吨接走
  ok(D && D.gpTon === null && D.gToday === true && r2.sum.n === 4 && r2.sum.earn === 2 && r2.sum.lose === 1, '没出库的批次：取今日指导价、写「未出库」，不算赚也不算亏');
  // 本期 / 全部在库
  const rW = P.batchLots(ORD, PR, { start: '2026-09-18', end: '2026-09-24', today: '2026-09-24' });
  ok(rW.specs[0].lots.map(L => L.code).join() === 'RK-B,RK-C', '本期批次：本期有出库（09-18 CK-2 在 RK-B、09-23 在 RK-C）或本期入库的批次，RK-A 不在（' + rW.specs[0].lots.map(L => L.code).join() + '）');
  const rA = P.batchLots(ORD.concat([Object.assign(IN('RK-D', '2026-09-24', 6), { items: [{ spec: 'Φ16×12 HRB400E', weight: 6 }] })]), PR, { end: '2026-09-24', all: true, today: '2026-09-24' });
  ok(rA.specs[0].lots.map(L => L.code).join() === 'RK-D', '全部在库：只剩还有余量的批次（RK-D）');
  // 期末截断：历史区间不被后来的出库改写
  const rH = P.batchLots(ORD, PR, { start: '2026-09-01', end: '2026-09-17', today: '2026-09-24' });
  const Bh = rH.specs[0].lots.filter(L => L.code === 'RK-B')[0];
  ok(Bh && Bh.outW === 3 && Bh.left === 7, '期末截断：09-17 看 RK-B，只认到那天的出库（已出 3、剩 7）');
  // 和先进先出盈亏引擎同源：逐规格剩余吨、超卖一致（2026-10-03 V1-2：fifoRemain 已删，参照改成 shared/fifo.js；手算值不变）
  const FF = require('../shared/fifo.js');
  const fifoRem = (os, prices) => { const R = FF.fifoBuild(os, (it, o) => P.lineCost(it, o.date, prices), { asOf: '2026-09-24' }); const L = FF.fifoLeft(R)[SPK] || { milli: 0, costFen: 0 };
    return { [SPK]: { weight: L.milli / 1000, cost: L.costFen / 100, over: (FF.fifoSum(R).reasons.UNMATCHED || 0) / 1000 } }; };
  const fr = fifoRem(ORD.filter(o => String(o.date) <= '2026-09-24'), PR);
  const rAll = P.batchLots(ORD, PR, { end: '2026-09-24', all: true });
  const leftSum = rAll.specs.reduce((s, sp) => s + sp.lots.reduce((a, L) => a + L.left, 0), 0);
  const overSum = rAll.specs.reduce((s, sp) => s + sp.unmatched.reduce((a, u) => a + u.w, 0), 0);
  ok(Math.abs(leftSum - fr[SPK].weight) < 0.001 && Math.abs(overSum - fr[SPK].over) < 0.001, '和 shared/fifo.js 同源：剩余 ' + leftSum.toFixed(3) + ' / ' + fr[SPK].weight + '，超卖 ' + overSum.toFixed(3) + ' / ' + fr[SPK].over);
  const srcP = require('fs').readFileSync(path.join(__dirname, '..', 'miniprogram/utils/price.js'), 'utf8');
  ok(srcP.indexOf('function fifoRemain') < 0 && /g\.lots\.sort\(fifoCmp\); g\.outs\.sort\(fifoCmp\)/.test(srcP), 'fifoRemain 已删；batchLots 用 fifoCmp（入库日、同日按单号）');
  // 同日按单号：引擎剩的是哪一批的成本也跟着一样（B 结算 3420、A 估 3400；出 5 吨后剩 B 的 10 吨）
  const fr2 = fifoRem([IN('RK-B', '2026-09-12', 10, { settled: true, costPrice: 3420 }), IN('RK-A', '2026-09-12', 5), OUT('CK-1', '2026-09-16', 5, 3560)], PR);
  ok(fr2[SPK].cost === 34200, 'shared/fifo.js 同日也按单号先出 A：剩 B 10 吨 × 3420 = 34200（' + fr2[SPK].cost + '）');

  console.log('\n② 服务端权限（qBatchPnl、export batchpnl / report）');
  const api = load('cloudfunctions/api/index.js');
  // 2026-09-27 T4：这里测 65 落地后复用的正式导出排版，去掉写死拒那一行再加载；真文件一律拒见 d421
  const ex = load('cloudfunctions/export/index.js', { drop: [require('./load').FORMAL_OFF] });
  const U = (id, role, x) => Object.assign({ _id: 'u' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('top', 'boss', { orgUnit: '公司领导' }), U('old', 'boss', { orgUnit: '' }), U('br', 'boss', { orgUnit: '电商分公司' }), U('ad', 'admin'),
    U('s', 'sales', { orgUnit: '电商分公司' }), U('p', 'purchase'), U('k', 'keeper'), U('g', 'guest', { company: '山西测试甲', companyKey: '山西测试甲' }), U('w', 'wenxi')];
  S.orders = ORD.filter(o => o.mode !== 'direct').map((o, i) => Object.assign({ _id: 'o' + i, createTime: new Date() }, o, { voided: o.voided === true }));
  S.orders.filter(o => o.code === 'CK-1')[0].ticketNo = 'SJTH-202609-001';
  S.prices = PR.map((p, i) => ({ _id: 'pp' + i, date: p.date, spread: p.spread, items: [{ diameter: p.diameter, category: p.category, mill: p.mill }] }));
  const Q = { action: 'qBatchPnl', start: '2026-09-01', end: '2026-09-24' };
  as('o-top'); let q = await api.main(Q);
  ok(q.ok && q.data.sum.n === 3 && q.data.specs[0].lots.length === 3, '公司领导：拿到（' + (q.ok ? q.data.sum.n + ' 批' : q.msg) + '）');
  const outCodes = q.ok ? q.data.specs[0].lots[0].outs.map(y => y.code) : [];
  ok(outCodes.indexOf('SJTH-202609-001') >= 0 && outCodes.indexOf('CK-1') < 0, '出库单号按对外单号（提货单号）显示');
  as('o-old'); q = await api.main(Q); ok(!q.ok && q.msg === '无权限或不存在', '没填单位的老领导（问499 修补三：得哨兵、什么单都不归）：拒，与不存在同一句');
  as('o-ad'); q = await api.main(Q); ok(q.ok, '运维：拿到');
  const deny = [];
  for (const who of ['br', 's', 'p', 'k']) { as('o-' + who); const x = await api.main(Q); if (x.ok || x.msg !== '无权限或不存在') deny.push(who + ':' + (x.ok ? 'ok' : x.msg)); }
  ok(!deny.length, '★ 分公司领导、业务经理、物采、库管：一律「无权限或不存在」（漏的：' + (deny.join('、') || '无') + '）');
  const gw = [];
  for (const who of ['g', 'w']) { as('o-' + who); const x = await api.main(Q); if (x.ok) gw.push(who); }
  ok(!gw.length, '客户、闻喜库：拿不到（在总闸就拦下）');
  const ROW = ['Φ20×12 HRB400E', 'RK-A', '2026-09-12', 5, 3400, '估', 3400, '2026-09-16', 'SJTH-202609-001', 5, 3560, 3500, 60, 100, 160, 800, 0];
  as('o-br'); let e = await ex.main({ type: 'batchpnl', start: '2026-09-01', end: '2026-09-24', rows: [ROW] });
  ok(!e.ok && e.msg === '无权限或不存在', '★ 分公司领导导 Excel：拒「无权限或不存在」');
  as('o-s'); e = await ex.main({ type: 'batchpnl', start: '2026-09-01', end: '2026-09-24', rows: [ROW] });
  ok(!e.ok, '业务经理导 Excel：拒');
  as('o-top'); const vq = await api.main(Q); e = await ex.main({ type: 'batchpnl', voucher: vq.data.voucher, start: '2026-09-01', end: '2026-09-24', rows: [ROW] });   // 2026-09-24 D25 ⑥：凭证
  ok(e.ok && /^经营报告-批次价格涨跌-20260901-20260924\.xlsx$/.test(e.fileName || ''), '公司领导导 Excel：出「批次价格涨跌」（' + (e.ok ? e.fileName : e.msg) + '）');
  // Word：分公司领导那一节服务端丢掉
  const srcEx = require('fs').readFileSync(path.join(__dirname, '..', 'cloudfunctions/export/index.js'), 'utf8');
  ok(/const BRANCH_KEYS = \[[^\]]*\]/.test(srcEx) && !/BRANCH_KEYS = \[[^\]]*batchpnl/.test(srcEx), /* 2026-09-24 改白名单（§128-3），行为在 d267 ④ 实跑 */ 'Word：分公司领导导出时服务端把「批次价格涨跌」一节丢掉（防前端带进来）');
  as('o-br'); e = await ex.main({ type: 'report', report: { title: 't', sections: [{ key: 'batchpnl', h: '四、批次价格涨跌', lines: ['x'] }, { h: '一、经营概况', lines: ['y'] }] } });
  ok(e.ok, '分公司领导 Word 报告照旧能导');

  console.log('\n③ 报告页');
  const mkR = (me, resp) => {
    const calls = [];
    wx.cloud = Object.assign({}, wx.cloud, { callFunction: async o => ({ result: { ok: true, data: { user: me } } }) });
    const pg = mkPage('pages/report/index.js', { me: me, call: async (a, d) => { calls.push(a); if (a === 'qBatchPnl') { if (resp === 'err') throw new Error('网络'); return resp; } return {}; } });
    pg.setData({ start: '2026-09-01', end: '2026-09-24' });
    return { pg, calls };
  };
  const TOP = S.users[0], BR = S.users[2];
  as('o-top'); const resp = (await api.main(Q)).data;
  // 18号定稿以后，页面不再独立调用 qBatchPnl；旧排版只保留服务端凭证/行算法回归。
  const NEW_REPORT = require('fs').readFileSync(path.join(__dirname, '..', 'miniprogram/pages/report/index.js'), 'utf8');
  const NEW_WXML = require('fs').readFileSync(path.join(__dirname, '..', 'miniprogram/pages/report/index.wxml'), 'utf8');
  ok(/call\('qWeeklyReport'/.test(NEW_REPORT) && !/loadBatch\s*\(/.test(NEW_REPORT),
    '新版周报由权威服务取数，不恢复独立旧批次查询');
  ok(/毛利从哪来/.test(NEW_WXML) && !/账面成本层，不等于实物批次/.test(NEW_WXML), // 10-09 用户令删该灰字
    '批次并进毛利块，成本层用途明确');
  ok(!/exportBatchXls\s*\(|batchDocLines\s*\(/.test(NEW_REPORT),
    '页面不恢复已暂停的Excel及Word组装');
  const modernRows = P.batchPnlRows(resp);
  ok(modernRows.length && modernRows.every(x => x.length === P.BATCH_HEADER.length)
    && modernRows.filter(x => x[1] === '未对上批次').length === 1
    && modernRows.filter(x => x[1] === 'RK-B').length === 2,
    '服务端旧凭证排版仍按一次分摊一行，缺批另列，不向前端收伪造行');
  console.log(bad ? '\n❌ d278 有 ' + bad + ' 处不对' : '\n✅ d278 全部通过');
  process.exit(bad ? 1 : 0);
  // 以下是被18号定稿撤销的旧独立批次页面契约，仅留历史原文，不执行。
  if (false) {
  let t = mkR(TOP, resp); t.pg.loadBatch(); await flush(); await flush();
  ok(t.pg.data.bpOn && t.pg.data.bp && t.pg.data.bp.n === 3 && t.pg.data.bp.earn === 2 && t.pg.data.bp.lose === 1, '公司领导：出这一块，顶上 3 批 · 赚 2 · 亏 1');
  const lotA = t.pg.data.bp.specs[0].lots[0];
  ok(lotA.est === true && lotA.cost === '3,400' && /^↑/.test(lotA.gChg) && lotA.gCls === 'up' && lotA.gpCls === 'up', '批次行：成本挂「估」、指导价涨绿、毛利绿');
  // 2026-09-29 用户令「太乱，重新弄」：迷你柱去掉，出库进度并进批次行（pct）
  ok(!t.pg.data.bp.specs[0].bars && t.pg.data.bp.specs[0].lots.length === 3 && t.pg.data.bp.specs[0].lots.every(L => L.pct >= 0 && L.pct <= 100) && t.pg.data.bp.specs[0].um.length === 1, '迷你柱去掉、每批带出库进度；未对上批次单列');
  // 2026-09-24 D25 ⑥：Excel 行由服务端排（price.js batchPnlRows，同一份）；页面导出只传凭证
  const rows = P.batchPnlRows(resp);
  ok(rows.length && rows.every(x => x.length === P.BATCH_HEADER.length) && rows.filter(x => x[1] === '未对上批次').length === 1 && rows.filter(x => x[1] === 'RK-B').length === 2 && rows.filter(x => x[2] === '先进先出测算').length === rows.length - 1,
    'Excel 行：' + P.BATCH_HEADER.length + ' 列、一行一次分摊（RK-B 两次出库两行）、未对上批次单独一行、逐行标「先进先出测算」');
  const xs = []; const cf0 = wx.cloud.callFunction;
  wx.cloud.callFunction = async o => { if (o && o.name === 'export') xs.push(o.data || {}); return { result: { ok: false, msg: '演练不真导' } }; };
  t.pg.exportBatchXls(); await flush(); wx.cloud.callFunction = cf0;
  ok(xs.length === 1 && xs[0].type === 'batchpnl' && xs[0].voucher === resp.voucher && !('rows' in xs[0]), '★ 页面导出 Excel 只传凭证号，不传行（' + JSON.stringify(Object.keys(xs[0] || {})) + '）');
  const doc = t.pg.batchDocLines();
  ok(doc && doc.key === 'batchpnl' && doc.lines.some(l => /赚 2 批、亏 1 批/.test(l.t)) && /先进先出测算/.test(doc.lines[0].t) && /取数截至/.test(doc.lines[0].t), 'Word 一节：key=batchpnl、写赚 / 亏、先进先出测算、取数截至');
  ok(!/总毛利/.test(JSON.stringify(t.pg.data.bp)), '顶上不放总毛利');
  t = mkR(BR, resp); t.pg.loadBatch(); await flush(); await flush();
  ok(t.pg.data.bpOn === false && t.calls.indexOf('qBatchPnl') < 0 && t.pg.batchDocLines() === null, '★ 分公司领导：这一块不出、不去取、Word 不带这一节');
  t = mkR(TOP, 'err'); t.pg.loadBatch(); await flush(); await flush();
  ok(t.pg.data.bpErr && !t.pg.data.bp, '取不到：出「加载失败，重试」');
  const W = require('fs').readFileSync(path.join(__dirname, '..', 'miniprogram/pages/report/index.wxml'), 'utf8');
  const i3 = W.indexOf('<!-- 三 · 价格 -->'), iB = W.indexOf('批次价格涨跌'), i4 = W.indexOf('<!-- 四 · 库存与周转 -->');
  ok(i3 < iB && iB < i4 && /先进先出测算/.test(W) && /加载失败，重试/.test(W), '位置：「价格与成本传导」之后、「库存与周转」之前；标签「先进先出测算」（D25 ③）');

  // 2026-09-24 返修 16 / 18（审核 5d）
  { const W = require('fs').readFileSync(require('path').join(__dirname, '..', 'miniprogram/pages/report/index.wxml'), 'utf8');
    const outRow = (W.match(/<view class="bpout"[^\n]*/) || [''])[0];
    // 2026-09-29 用户令「太乱，重新弄」：印记只留标题一处，展开行不再重复（d421-20/21、d485）
    ok(outRow && !/bptag/.test(outRow), '返修 16 → 09-29 用户令：展开的每一行（bpout）不再重复印记');
    ok(!/按出库吨加权/.test(W) && !/暂估转结算/.test(W), '返修 18：周报页面不写说明句（「指导价入→出」不带括号解释，不写猜的原因）');
    ok(/wx:if="\{\{L\.reval\}\}">重估<text wx:if="\{\{L\.revalWhy\}\}"> \{\{L\.revalWhy\}\}<\/text>/.test(W), '返修 18：重估标在具体那一批上（「重估」+ 实际原因，查不到只标「重估」）'); }
  console.log(bad ? '\n❌ d278 有 ' + bad + ' 处不对' : '\n✅ d278 全部通过');
  process.exit(bad ? 1 : 0);
  }
})().catch(e => { console.error(e); process.exit(2); });
function r3x(n) { return Math.round(n * 100) / 100; }
