// d2132 · 2026-10-16 N09 AI 建议结果账：建议 → 领导决定 → 单据 → 回款 → 账本毛利。
// 只公司领导（服务端再核）；毛利走 profit.actual（FIFO）；只写「关联销售 X 吨，账本毛利 Y 元」；待核不出数；费用不全不出净收益；只读不写、不新增集合。
// 反证：临时改源码（不动仓库），对应断言必须变红。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const F = require('./aitrade/fixtures');
const S = F.S;
const ROOT = path.join(__dirname, '..');
const OC = path.join(ROOT, 'cloudfunctions/aitrade/outcome.js');
const M = n => require(path.join(F.FN_DIR, n));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SP = 'Φ16×9000';
const ISO = '2026-10-02T02:00:00.000Z';

function seed(opt) {
  opt = opt || {};
  F.fresh(); F.tradeOn({});
  const ids = M('ids.js');
  S.prices = []; S.plans = [{ _id: 'P1', code: 'TJ-1009', status: 'approved' }];
  const line = (w, amt) => ({ spec: SP, weight: w, pieces: 0, settled: true, costPrice: amt / w, costAmount: amt });
  const sale = (w, amt) => ({ spec: SP, weight: w, pieces: 0, saleAmount: amt });
  S.orders = [
    { _id: 'in1', code: 'in1', mode: 'in', date: '2026-09-20', voided: false, items: [line(20, 60000)] },
    { _id: 'o1', code: 'o1', mode: 'out', wxStatus: 'done', date: '2026-09-25', voided: false, planId: 'P1', totalWeight: 5, payStatus: 'paid', freight: 100, items: [sale(5, 25000)] },
    { _id: 'o2', code: 'o2', mode: 'out', wxStatus: 'done', date: '2026-09-26', voided: false, totalWeight: 8, payStatus: 'unpaid', freight: 100, items: [sale(8, 40000)] },
    { _id: 'o3', code: 'o3', mode: 'out', wxStatus: 'done', date: '2026-09-27', voided: false, totalWeight: 2, payStatus: 'paid', items: [sale(2, 12000)] },
    { _id: 'o4', code: 'o4', mode: 'out', wxStatus: 'done', date: '2026-09-28', voided: false, totalWeight: 4, payStatus: 'unpaid', items: [sale(4, 22000)] }
  ];
  if (opt.pending) S.orders.push({ _id: 'o9', code: 'o9', mode: 'out', wxStatus: 'done', date: '2026-09-29', voided: false, totalWeight: 3, payStatus: 'unpaid', items: [{ spec: 'Φ99×9000', weight: 3, pieces: 0, saleAmount: 9000 }] });
  S.ai_trade_cases = []; S.ai_trade_tasks = []; S.ai_trade_versions = [];
  const mk = (id, over, refs, dec) => {
    S.ai_trade_cases.push(Object.assign({ _id: id, type: 'OLD_STOCK_SALE', scopeKey: 'role:boss', specKey: SP, currentVersion: 1, state: 'open', createdAt: ISO, updatedAt: ISO, taskIds: [],
      decision: dec === undefined ? { version: 1, decision: 'approve', scenarioId: 'sell_now', byUserId: 'U-B0', at: '2026-10-02T03:00:00.000Z' } : dec }, over || {}));
    S.ai_trade_tasks.push({ _id: 'd-' + id, caseId: id, taskKind: 'decide', role: 'boss', userId: 'U-B0', recipientScope: 'role:boss', recipientOrgUnit: '公司领导', state: 'decided', createdAt: ISO });
    if (refs) S.ai_trade_tasks.push({ _id: 'v-' + id, caseId: id, taskKind: 'verify', role: 'sales', userId: 'U-S1', recipientScope: 'role:sales', recipientOrgUnit: '物资贸易总部', state: 'done', createdAt: ISO, linkedBusinessRefs: refs });
    S.ai_trade_versions.push({ _id: ids.versionId(id, 1), facts: {}, scenarios: [{ id: 'sell_now', quantityMilli: 25000 }] });
  };
  mk('cA', { type: 'OLD_STOCK_SALE' }, [{ kind: 'plan', id: 'P1', at: ISO }]);
  mk('cB', { type: 'QUICK_TRADE' }, [{ kind: 'order', id: 'o2', at: ISO }]);
  mk('cC', { type: 'OLD_STOCK_SALE' }, [{ kind: 'order', id: 'o3', at: ISO }, { kind: 'order', id: 'o4', at: ISO }]);
  mk('cD', {}, null, { version: 1, decision: 'reject', scenarioId: null, byUserId: 'U-B0', at: ISO });   // 领导不采纳
  mk('cE', {}, null);                                                                      // 采纳了没出单
  mk('cF', { createdAt: '2026-07-01T02:00:00.000Z' }, [{ kind: 'order', id: 'o1', at: ISO }]);   // 旧的，不在本月本季
  mk('cU', { scopeKey: 'unit:电商分公司' }, null);                                          // 单位范围的案例不进公司领导账
  if (opt.pending) mk('cG', {}, [{ kind: 'order', id: 'o9', at: ISO }]);
}
const call = async (who, action, ev) => { F.as('oT-' + who); return F.call(Object.assign({ action: action }, ev || {})); };
async function patched(from, to, fn) {
  const orig = fs.readFileSync;
  fs.readFileSync = function (p) { let t = orig.apply(this, arguments); if (String(p) === OC && typeof t === 'string') t = t.split(from).join(to); return t; };
  try { return await fn(); } finally { fs.readFileSync = orig; }
}
const snap = () => JSON.stringify(Object.keys(S).filter(k => !/^__/.test(k)).sort().map(k => [k, S[k]]));

async function main() {
  console.log('\n【d2132】N09 AI 建议结果账');
  seed();
  // 1 数字：本月
  let r = await call('B0', 'tradeOutcomeBook', { period: 'month' });
  const d = r.data;
  console.log('  原值 ' + JSON.stringify(r));
  ok(r.ok && d.head.advice === 5 && d.head.approved === 4, '1 本月建议 5（cA～cE，旧案例与单位案例不进）、领导采纳 4（cA cB cC cE）');
  ok(d.head.quantityMilli === 19000 && d.head.grossFen === 4200000, '2 关联销售 19 吨、账本毛利 42,000 元（销售 9.9 万－成本 5.7 万，FIFO）');
  // 与 profit.actual 逐数相等
  const srcs = { orders: await M('source.js').readAll('orders', {}, { maxRows: 100 }), prices: await M('source.js').readAll('prices', {}, { maxRows: 100 }) };
  const pa = await M('profit.js').actual({ businessRefs: ['o1', 'o2', 'o3', 'o4'], asOf: '2026-10-03', scope: 'role:boss' }, { sources: srcs, actor: { role: 'boss', orgUnit: '公司领导' } });
  ok(pa.ready && pa.grossFen === d.head.grossFen && pa.quantityMilli === d.head.quantityMilli, '3 与 profit.actual（同一 FIFO 引擎）逐数相等');
  const byTitle = {}; d.items.forEach(i => { byTitle[i.caseId] = i; });
  ok(d.items.length === 3 && byTitle.cA.ledger.grossFen === 1000000 && byTitle.cA.ledger.quantityMilli === 5000 && byTitle.cB.ledger.grossFen === 1600000 && byTitle.cC.ledger.grossFen === 1600000, '4 三件出单的各自毛利 10,000／16,000／16,000 元，提计划引用也解析到出库单');
  ok(byTitle.cA.pay === 'paid' && byTitle.cB.pay === 'none' && byTitle.cC.pay === 'part', '5 回款三态：已齐／未回款／回款中（按销售单已回款吨数）');
  // 2 季度、月份切换
  F.setClock(Date.parse('2026-11-10T01:00:00Z'));
  const rm = await call('B0', 'tradeOutcomeBook', { period: 'month' }), rq = await call('B0', 'tradeOutcomeBook', { period: 'quarter' });
  ok(rm.ok && rm.data.head.advice === 0 && rq.ok && rq.data.head.advice === 5 && rq.data.from === '2026-10-01', '6 11 月：本月 0 条，本季（10-01 起）5 条');
  F.setClock(F.CLOCK);
  // 3 详情
  r = await call('B0', 'tradeOutcomeDetail', { caseId: 'cA' });
  console.log('  详情原值 ' + JSON.stringify(r));
  const dt = r.data;
  ok(r.ok && dt.advice.type === '老库存找销路' && dt.advice.quantityMilli === 25000 && dt.decision.decision === 'approve' && dt.decision.by === '合成B0', '7 详情：建议（类型、25 吨）、领导决定（合成B0 采纳）');
  ok(dt.docs.plans.join() === 'TJ-1009' && dt.docs.shippedMilli === 5000 && dt.pay.stage === 'paid' && dt.ledger.grossFen === 1000000, '8 单据（提计划 TJ-1009、出库 5 吨）、回款、毛利');
  ok(dt.fees.freight === true && dt.net === null, '9 运费已录；杂费没有来源→费用不全，净收益不出（null，不当 0）');
  r = await call('B0', 'tradeOutcomeDetail', { caseId: 'cC' });
  ok(r.ok && r.data.fees.freight === false && r.data.pay.paidMilli === 2000 && r.data.pay.totalMilli === 6000, '10 有销售单没录运费→运费缺；回款 2／6 吨');
  const OCM = require(OC);
  ok(OCM.netOf(1000, 100, 50, 20) === 830 && OCM.netOf(1000, 100, 50, null) === null && OCM.netOf(1000, null, 50, 20) === null && OCM.netOf(null, 1, 1, 1) === null, '11 netOf：四项齐才出，缺一项就 null');
  // 4 待核
  seed({ pending: true });
  r = await call('B0', 'tradeOutcomeBook', { period: 'month' });
  const g = r.data.items.find(i => i.caseId === 'cG');
  ok(r.ok && g && g.ledger.state === 'pending' && g.ledger.grossFen === undefined && r.data.head.grossFen === null, '12 有对不上成本的销售（Φ99 无库存）→ 该件待核、不出毛利，合计也待核，不出少算的数');
  r = await call('B0', 'tradeOutcomeDetail', { caseId: 'cG' });
  ok(r.ok && r.data.ledger.state === 'pending' && r.data.net === null, '13 详情同样待核、净收益不出');
  // 5 隔离
  seed();
  const WHO = { B3: '单位领导（电商分公司）', S1: '业务经理', P1: '物采', K1: '库管', G1a: '客户', W1: '闻喜库' };
  for (const a of ['tradeOutcomeBook', 'tradeOutcomeDetail']) {
    for (const w of Object.keys(WHO)) {
      const x = await call(w, a, { caseId: 'cA' });
      ok(x && x.ok === false && !x.data, '14 ' + a + ' ' + WHO[w] + ' 被拒（' + x.code + '）');
    }
  }
  for (const a of ['tradeOutcomeBook', 'tradeOutcomeDetail']) { const x = await call('A1', a, { caseId: 'cA' }); ok(x && x.ok === true && !!x.data, '14b ' + a + ' 运维（10-29 用户令）可读（' + x.code + '）'); }
  const t4 = await call('B4', 'tradeOutcomeBook', {});
  ok(t4.ok === true, '15 贸易分公司领导按公司领导口径（FULL_UNITS）可看，同 tradeDecide 判据；单位领导不可');
  ok(OCM.bossOk({ role: 'boss', scopeKey: 'unit:电商分公司' }) === false && OCM.bossOk({ role: 'admin', scopeKey: 'role:admin' }) === true && OCM.bossOk({ role: 'keeper', scopeKey: 'role:admin' }) === false && OCM.bossOk({ role: 'boss', scopeKey: 'unit:电商分公司' }) === false && OCM.bossOk({ role: 'boss', scopeKey: 'role:boss', unitScope: '华东' }) === false && OCM.bossOk({ role: 'boss', scopeKey: 'role:boss' }) === true, '16 服务端判据 bossOk：boss＋role:boss＋无 unitScope，或运维（10-29 用户令）；单位领导、库管仍拒');
  r = await call('B0', 'tradeOutcomeDetail', { caseId: 'cU' });
  ok(r.ok === false && r.code === 'TASK_NOT_FOUND', '17 单位范围案例读不到（TASK_NOT_FOUND）');
  r = await call('B0', 'tradeOutcomeDetail', { caseId: '../x' });
  ok(r.ok === false && r.code === 'BAD_REQUEST', '18 caseId 形状不对→参数不完整');
  // 6 只读
  seed();
  const before = snap();
  await call('B0', 'tradeOutcomeBook', { period: 'quarter' }); await call('B0', 'tradeOutcomeDetail', { caseId: 'cB' });
  ok(snap() === before, '19 调完整个库一字不动（含 ai_trade_* 和业务集合），没新增集合');
  const idx = fs.readFileSync(path.join(ROOT, 'cloudfunctions/aitrade/index.js'), 'utf8');
  const wa = (idx.match(/const WRITE_ACTIONS = \[([^\]]*)\]/) || [])[1] || '';
  ok(!/Outcome/.test(wa) && /tradeOutcomeBook: \['boss', 'admin'\]/.test(idx) && /tradeOutcomeDetail: \['boss', 'admin'\]/.test(idx), '20 两动作登记为 ALLOW boss、admin，不在 WRITE_ACTIONS');
  // 7 页面排版与注册
  const O = require(path.join(ROOT, 'miniprogram/pages/aioutcome/aiOutcome.js'));   // 2026-10-17 审核：eb07fe33 挪进 aioutcome 分包
  seed();
  const vm = O.bookVM((await call('B0', 'tradeOutcomeBook', {})).data);
  ok(vm.items.find(i => i.caseId === 'cA').line === '关联销售 5.000 吨，账本毛利 10,000.00 元' && vm.head.qty === '19.000' && vm.head.gross === '42,000.00', '21 一行只写「关联销售 5 吨，账本毛利 10,000 元」；合计 19 吨、42,000 元');
  const dv = O.detailVM((await call('B0', 'tradeOutcomeDetail', { caseId: 'cA' })).data);
  ok(dv.steps.length === 5 && dv.steps[4].s === '关联销售 5.000 吨，账本毛利 10,000.00 元' && dv.net === null && dv.fees.map(f => f.v).join() === '已录,已算,缺', '22 五步链路；费用 已录／已算（FIFO 资金费）／缺；净收益不出');
  const all = vm.items.map(i => i.line).concat(dv.steps.map(s => s.s)).join('|');
  ok(!/·/.test(all), '23 页面文字里没有「·」串数');
  const appj = JSON.parse(fs.readFileSync(path.join(ROOT, 'miniprogram/app.json'), 'utf8'));
  const sp = (appj.subpackages || appj.subPackages).find(x => x.root === 'pages/aioutcome');
  ok(sp && sp.pages.indexOf('index') >= 0 && sp.pages.indexOf('detail') >= 0, '24 两页在新分包 pages/aioutcome 注册（不改 aitrade 原分包，d1881 只增不改）');
  const pg = n => fs.readFileSync(path.join(ROOT, 'miniprogram/pages', /^list/.test(n) ? 'aitrade' : 'aioutcome', n), 'utf8');
  ok(/hideShareMenu/.test(pg('index.js')) && /hideShareMenu/.test(pg('detail.js')) && !/wx\.navigateTo/.test(pg('index.js')), '25 页面自己隐藏分享菜单、跳转走 go()');
  ok(/\['boss', 'admin'\]\.indexOf\(require\('\.\.\/\.\.\/utils\/role\.js'\)\.getRole\(\)\) < 0/.test(pg('index.js')) && /\['boss', 'admin'\]\.indexOf\(require\('\.\.\/\.\.\/utils\/role\.js'\)\.getRole\(\)\) < 0/.test(pg('detail.js')) && !/getRole\(\) !== 'boss'/.test(pg('index.js') + pg('detail.js')) && /\.lite \.card/.test(pg('index.wxss')), '26 页面守卫只放 boss、admin（问188），.lite 降级帧已写');
  ok(/\(role === 'boss' \|\| role === 'admin'\) && scopeLabel === '公司范围'/.test(pg('list.wxml')) && !/建议结果账/.test(fs.readFileSync(path.join(ROOT, 'miniprogram/pages/mine/index.wxml'), 'utf8')), '27 入口只在领导 AI 页（公司范围的领导），「我的」里不放');

  // ——反证——
  console.log('\n  —— 反证（临时改源码，应变红）——');
  const redo = async (name, from, to, check) => {
    const res = await patched(from, to, async () => { seed(); return check(); });
    ok(res === true, '反证 ' + name + '：改动后断言变红');
  };
  const src0 = fs.readFileSync(OC, 'utf8');
  for (const s of ['return !!actor && ((actor.role === \'boss\' && actor.scopeKey === \'role:boss\'', 'if (r.pendingMilli !== 0 || ', 'c.decision && c.decision.decision === \'approve\'', 'grossFen: r.grossFen, fundingFen', 'if (![grossFen, freightFen, fundingFen, otherFen].every(isInt)) return null;']) if (src0.indexOf(s) < 0) { ok(false, '反证锚点找不到：' + s); }
  await redo('a 单位领导也放行', "return !!actor && ((actor.role === 'boss' && actor.scopeKey === 'role:boss'", "return !!actor && ((actor.role === 'boss'", async () => { const x = await call('B3', 'tradeOutcomeBook', {}); return x.ok === true; });
  await redo('b 待核照出数', 'if (r.pendingMilli !== 0 || ', 'if (', async () => { seed({ pending: true }); const x = await call('B0', 'tradeOutcomeBook', {}); const g = x.data.items.find(i => i.caseId === 'cG'); return g.ledger.state === 'ok'; });
  await redo('c 没采纳也算采纳', "c.decision && c.decision.decision === 'approve'", "c.decision", async () => { const x = await call('B0', 'tradeOutcomeBook', {}); return x.data.head.approved !== 4; });
  await redo('d 毛利改取销售额', 'grossFen: r.grossFen, fundingFen', 'grossFen: r.saleFen, fundingFen', async () => { const x = await call('B0', 'tradeOutcomeBook', {}); return x.data.head.grossFen !== 4200000; });
  await redo('e 费用缺项也出净收益', 'if (![grossFen, freightFen, fundingFen, otherFen].every(isInt)) return null;', 'if (!isInt(grossFen)) return null;', async () => { const x = await call('B0', 'tradeOutcomeDetail', { caseId: 'cA' }); return x.data.net !== null; });
  await redo('f 详情改写库', "const caseId = ev && ev.caseId;", "const caseId = ev && ev.caseId; await store.trade('ai_trade_audit').add({ data: { x: 1 } });", async () => { const b = snap(); await call('B0', 'tradeOutcomeDetail', { caseId: 'cA' }); return snap() !== b; });
  // 恢复后再核一次
  seed();
  const again = await call('B0', 'tradeOutcomeBook', {});
  ok(again.ok && again.data.head.grossFen === 4200000, '恢复后：数字回到 42,000 元');
  console.log('d2132：' + (bad ? bad + ' 红' : '全绿'));
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.log('  ❌ 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
