// AI 贸易 T08 · 结果回核（tradeRunScan mode:reconcile → ai_trade_results；tradeResults 读结果）
'use strict';
const path = require('path');
const F = require('./fixtures');
const cases = [];
const T = (id, name, fn) => cases.push({ id: id, name: name, fn: fn });
const KEY = 'lab-only-sign-key-0123456789abcdef';
const SC = 'role:boss';
const tk = (id, uid, role, refs, over) => {
  const o = F.S.users.find(u => u._id === uid);
  return Object.assign({ _id: id, caseId: 'case-r1', version: 1, taskKind: 'verify', userId: uid, role: role, scopeKey: SC, recipientScope: role === 'boss' ? SC : 'role:' + role, recipientOrgUnit: o.orgUnit || '', state: 'open', rev: 1,
    linkedBusinessRefs: refs || [], createdAt: '2026-10-04T01:00:00.000Z', updatedAt: '2026-10-04T01:00:00.000Z' }, over || {});
};
const ord = id => [{ kind: 'order', id: id, at: '2026-10-04T01:00:00.000Z' }];
function seed() {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  const S = F.S;
  S.prices = [];
  S.orders = [
    { _id: 'R000001', code: 'RK-1', mode: 'in', date: '2026-09-01', items: [{ spec: 'Φ16×9000', weight: 80, settled: true, costPrice: 3000, costAmount: 240000 }] },
    { _id: 'R000002', code: 'RK-2', mode: 'in', date: '2026-09-10', items: [{ spec: 'Φ16×9000', weight: 50, settled: true, costPrice: 3100, costAmount: 155000 }] },
    { _id: 'R000003', code: 'CK-1', mode: 'out', wxStatus: 'done', date: '2026-09-15', orgUnit: '集采分公司', items: [{ spec: 'Φ16×9000', weight: 80, salePrice: 3300, saleAmount: 264000 }] },
    { _id: 'R000004', code: 'CK-2', mode: 'out', wxStatus: 'done', date: '2026-09-20', orgUnit: '贸易分公司', items: [{ spec: 'Φ20×9000', weight: 5, salePrice: 3200, saleAmount: 16000 }] }
  ];
  S.ai_trade_cases = [{ _id: 'case-r1', type: 'OLD_STOCK_SALE', scopeKey: SC, state: 'open', currentVersion: 1, rev: 1, decision: null, nextReviewAt: null, taskIds: [] }];
  S.ai_trade_tasks = [tk('tS1', 'U-S1', 'sales', ord('R000003')), tk('tS2', 'U-S2', 'sales', ord('R000004'), { recipientOrgUnit: '集采分公司' }), tk('tP', 'U-P1', 'purchase', []),
    tk('tPlan', 'U-S1', 'sales', [{ kind: 'plan', id: 'PL-1', at: 'x' }], { _id: 'tPlan' }), tk('tNo', 'U-S1', 'sales', ord('R999999')), tk('tB', 'U-B1', 'boss', [])];
}
// 10-04 审核补：回核自己写 lastStartedAt，连发会撞 60 秒间隔；用例默认把上一轮的起跑时刻拨回去，RC12 用 recRaw 保留间隔
const recRaw = async (who) => { F.as('oT-' + (who || 'A1')); return F.call({ action: 'tradeRunScan', mode: 'reconcile', testRunId: 'lab-rc', actionToken: await F.scanTok() }); };
const rec = async (who) => { const d = (F.S.ai_trade_runs || []).find(x => x._id === 'RUN_reconcile'); if (d) d.lastStartedAt = null; const m = (F.S.ai_trade_runs || []).find(x => x._id === 'RUN_manualgate'); if (m) m.at = 0; return recRaw(who); };   // 问092-2 #13 起放行即写 RUN_manualgate.at，拨回时一并清
const rows = () => (F.S.ai_trade_results || []).slice();

T('RC01', '回核：关联出库单的任务得到真实 FIFO 结果；回款阶段 unknown；只写结果集合和复看时间；业务数据原样', async ck => {
  seed();
  const nb = F.snapNew(), bb = F.snapBiz();
  const r = await rec();
  ck(r.ok && r.data.processed === 3 && r.data.succeeded === 3 && r.data.written === 2 && r.data.noOutbound === 1 && r.data.failed === 0 && r.data.state === 'completed', '处理 3 个（只认 order 关联；计划关联和无关联的不算）：写 2、尚无出库 1、失败 0（' + JSON.stringify(r.data) + '）');
  const a = rows().find(x => x.taskId === 'tS1'), b = rows().find(x => x.taskId === 'tS2');
  ck(a && a.quantityMilli === 80000 && a.saleFen === 26400000 && a.cogsFen === 24000000 && a.grossFen === 2400000 && a.fundingFen === 50400 && a.resultVer === 1, '80 吨：收入 26,400,000、成本 24,000,000、毛利 2,400,000、资金 50,400 分（与 profit.actual 一致）');
  ck(a.knownOtherCostFen === null && a.contributionFen === null, '已知费用无来源 → null，不当 0');
  ck(a.paymentStage === 'unknown' && b.paymentStage === 'unknown', '回款阶段一律 unknown（不把出库当回款）');
  ck(b.pendingMilli === 5000 && b.quantityMilli === 0 && b.grossFen === 0, '此前无货的 5 吨：待核 5 吨，数量/毛利同组移出');
  ck(!rows().some(x => x.taskId === 'tNo' || x.taskId === 'tPlan' || x.taskId === 'tP'), '单号不存在／仅计划关联／无关联的任务不写结果（不写 0 吨）');
  const w = F.newWrites(nb);
  ck(w.every(k => ['ai_trade_results', 'ai_trade_runs', 'ai_trade_cases'].indexOf(k) >= 0) && w.indexOf('ai_trade_results') >= 0, '只写结果集合、运行记录、案例复看时间（' + w.join() + '）');
  ck(F.bizSame(bb).length === 0, '业务集合原样');
  const cs = F.S.ai_trade_cases[0];
  ck(typeof cs.nextReviewAt === 'string' && cs.rev === 1 && cs.state === 'open', '待核/无出库 → 设了复看时间；案例 rev、状态没动');
});

T('RC02', '回核：同数据重放不出新版本；数据变了追加新版本、旧版本不改', async ck => {
  seed();
  await rec();
  const before = JSON.stringify(rows());
  const r2 = await rec();
  ck(r2.ok && r2.data.unchanged === 2 && r2.data.written === 0 && JSON.stringify(rows()) === before, '同 sourceHash 重放：unchanged 2、结果集合一字不变');
  F.S.orders.push({ _id: 'R000005', code: 'RK-3', mode: 'in', date: '2026-09-18', items: [{ spec: 'Φ20×9000', weight: 5, settled: true, costPrice: 3000, costAmount: 15000 }] });
  const r3 = await rec();
  const t2 = rows().filter(x => x.taskId === 'tS2').sort((x, y) => x.resultVer - y.resultVer);
  ck(r3.ok && t2.length === 2 && t2[1].resultVer === 2 && t2[1].pendingMilli === 0 && t2[0].pendingMilli === 5000 && JSON.stringify(t2[0]) === JSON.stringify(rows().filter(x => x.taskId === 'tS2')[0]), '来源变化 → tS2 追加 v2（原 v1 待核 5 吨保留）');
  ck(rows().filter(x => x.taskId === 'tS1').length === 1 && r3.data.written === 1 && r3.data.unchanged === 1, '判重按本任务结果指纹：只有结果变了的 tS2 出新版，tS1 不动（写 1、没变 1）');
});

T('RC06', '回核：隔天重跑、数据没变 → 不出新版本（指纹不含 asOf）', async ck => {
  seed();
  await rec();
  const before = JSON.stringify(rows());
  F.setClock(F.CLOCK + 86400000 * 2);
  const r = await rec();
  ck(r.ok && r.data.written === 0 && r.data.unchanged === 2 && JSON.stringify(rows()) === before, '时钟 +2 天（asOf 变了）：unchanged 2、结果集合一字不变（' + JSON.stringify(r.data) + '）');
  F.S.orders.find(o => o._id === 'R000001').date = '2026-08-01';   // 入库提前：数量/收入/成本都不变，只有资金成本变
  const r2 = await rec();
  const t1 = rows().filter(x => x.taskId === 'tS1');
  ck(r2.ok && t1.length === 2 && t1[0].cogsFen === t1[1].cogsFen && t1[0].fundingFen !== t1[1].fundingFen, '只有资金成本变了：也算结果变了，tS1 追加新版（资金成本进指纹）');
});

T('RC07', '读结果：超过读上限 → LIST_READ_FAILED，不返回少算的数', async ck => {
  seed();
  F.S.ai_trade_tasks.push(tk('tBr', 'U-B1', 'boss', []));
  await rec();
  const mk = (i, task, role, scope, org) => ({ _id: 'x' + task + i, taskId: task, caseId: 'case-r1', userId: 'u', role: role, recipientScope: scope, recipientOrgUnit: org, resultVer: 1000 + i, asOf: '2026-10-04', quantityMilli: 1, pendingMilli: 0, grossFen: 1, paymentStage: 'unknown', createdAt: 'x' });
  const q = async (who) => { F.as('oT-' + who); return F.call({ action: 'tradeResults', caseId: 'case-r1' }); };
  const ok0 = await q('S1');
  ck(ok0.ok && ok0.data.myResults.length === 1, '没超限：正常');
  for (let i = 0; i < 201; i++) F.S.ai_trade_results.push(mk(i, 'tS1', 'sales', 'role:sales', ''));
  const s1 = await q('S1');
  ck(s1.ok && s1.data.myResults.length === 1 && s1.data.myResults[0].resultVer === 1200 && s1.data.myTasks.length >= 1, 'S1 历史版本超 200：服务端每个任务只取最新版，照常返回（最新 v1200），myTasks 也在');
  const org = F.S.users.find(u => u._id === 'U-B1').orgUnit || '';
  for (let i = 0; i < 501; i++) F.S.ai_trade_results.push(mk(i, 'tZ' + (i % 7), 'boss', SC, org));   // 不是领导自己的任务 id：只走汇总的读
  const b = await q('B1');
  ck(b.ok && b.data.summary && b.data.summary.results && b.data.summary.results.unavailable === true && b.data.summary.results.quantityMilli === undefined, '领导汇总的行超 500：只把 summary.results 置 unavailable，不给少算的合计');
  ck(b.data.summary.total >= 1 && Array.isArray(b.data.myTasks) && 'decision' in b.data && Array.isArray(b.data.items), '其余字段（任务计数、myTasks、items、decision）照常返回');
  // 审核 10-04：汇总查询抛错同超限——只置 unavailable，其余字段照常；去掉 results.js 里这处 catch 必须转红
  F.S.ai_trade_results.length = 0;
  const keep = F.S.__throwOn; F.S.__throwOn = { ai_trade_results: 'boom' };
  const bt = await q('B1'); F.S.__throwOn = keep;
  ck(bt.ok === true && bt.data.summary && bt.data.summary.results && bt.data.summary.results.unavailable === true && bt.data.summary.byState && Array.isArray(bt.data.myTasks) && bt.data.myTasks.length >= 1 && Array.isArray(bt.data.items),
    '领导汇总查询抛错：整条不回 LIST_READ_FAILED，summary.results＝unavailable，byState、myTasks、items 仍返回（' + (bt.ok ? 'ok' : bt.code) + '）');
});

T('RC08', '回核：有失败不算完成（completed_with_errors、无 lastCompletedAt）；失败的下一轮先重试；读源连续失败 2 次熔断', async ck => {
  seed();
  const src = require(path.join(F.FN_DIR, 'source.js')), orig = src.readAll;
  let calls = 0;
  src.readAll = async (c, q, o) => { if (c === 'orders') calls++; return orig(c, q, o); };
  F.S.__throwOn = { orders: '读超时' };
  for (let i = 0; i < 6; i++) F.S.ai_trade_tasks.push(tk('tz' + i, 'U-S1', 'sales', ord('R000003')));
  let r; try { r = await rec(); } finally { F.S.__throwOn = null; }
  ck(r.ok && r.data.state === 'completed_with_errors' && r.data.failed === r.data.processed && r.data.written === 0, '读源全失败：state=completed_with_errors，全记失败（' + JSON.stringify(r.data) + '）');
  ck(r.data.failedCodes.SOURCE_INCOMPLETE === r.data.processed, '失败原因都是 SOURCE_INCOMPLETE');
  ck(calls === 2, '熔断：orders 只读了 2 次（连续失败 2 次后，其余任务不再整读），实际 ' + calls);
  const run = F.S.ai_trade_runs.find(x => x._id === 'RUN_reconcile');
  ck(run && !run.lastCompletedAt && Array.isArray(run.failedIds) && run.failedIds.length === r.data.failed, '运行记录没有 lastCompletedAt，失败任务 id 已存（' + (run && run.failedIds && run.failedIds.length) + '）');
  calls = 0;
  const r2 = await rec(); src.readAll = orig;
  ck(r2.ok && r2.data.state === 'completed' && r2.data.failed === 0 && r2.data.written >= 1, '源恢复后下一轮：全部成功，state=completed（' + JSON.stringify(r2.data) + '）');
  const run2 = F.S.ai_trade_runs.find(x => x._id === 'RUN_reconcile');
  ck(run2 && run2.lastCompletedAt && run2.failedIds.length === 0, '这时才有 lastCompletedAt，failedIds 清空');
});

T('RC09', '回核：上一轮失败的任务，下一轮先于游标重试（整圈未扫完也不等）', async ck => {
  seed();
  for (let i = 0; i < 60; i++) F.S.ai_trade_tasks.push(tk('tx' + String(i).padStart(3, '0'), 'U-S1', 'sales', ord('R000003')));
  const P = require(path.join(F.FN_DIR, 'profit.js')), orig = P.actual;
  P.actual = async (q, d) => { if (q.businessRefs.indexOf('R000004') >= 0) throw new Error('boom'); return orig(q, d); };
  let a; try { a = await rec(); } finally { P.actual = orig; }
  ck(a.ok && a.data.state === 'partial' && a.data.failed === 1 && !rows().some(x => x.taskId === 'tS2'), '第一批：partial，tS2 失败');
  const b = await rec();
  ck(b.ok && rows().some(x => x.taskId === 'tS2'), '第二批（游标在中间）先重试 tS2，成功写出');
});

T('RC03', '回核：单个任务失败不拖累整批、计入失败；读失败不写假 0', async ck => {
  seed();
  const P = require(path.join(F.FN_DIR, 'profit.js')), orig = P.actual;
  P.actual = async (q, d) => { if (q.businessRefs.indexOf('R000004') >= 0) throw new Error('boom'); return orig(q, d); };
  let r; try { r = await rec(); } finally { P.actual = orig; }
  ck(r.ok && r.data.processed === 3 && r.data.failed === 1 && r.data.written === 1 && r.data.succeeded === 2 && r.data.failedCodes.TASK_RECONCILE_FAILED === 1, '一个抛错：失败 1、写 1、其余照常（' + JSON.stringify(r.data) + '）');
  ck(rows().length === 1 && rows()[0].taskId === 'tS1', '失败的没写任何行');
  seed();
  F.S.__throwOn = { orders: '读超时' };
  const r2 = await rec(); F.S.__throwOn = null;
  ck(r2.ok && r2.data.failed === 3 - r2.data.noOutbound && r2.data.written === 0 && rows().length === 0, '订单读失败：全部记失败，一行结果都不写（没有 0 吨 0 毛利的假结果）：' + JSON.stringify(r2.data));
  ck(r2.data.failedCodes.SOURCE_INCOMPLETE >= 1, '失败原因写明 SOURCE_INCOMPLETE');
});

T('RC04', '回核：权限与批量——非运维拒；站外开着拒；每批最多 50，进度续跑', async ck => {
  seed();
  for (const w of ['B1', 'S1', 'P1', 'K1', 'G1a']) { const r = await rec(w); ck(r.ok === false && r.code === 'UNKNOWN_ACTION', w + ' 调 reconcile：拒'); }
  ck(rows().length === 0, '被拒后零写入');
  F.tradeOn({ notify: { externalEnabled: true, environment: 'production' } });
  const x = await rec();
  ck(x.ok === false && x.code === 'RUN_SCAN_NOT_ALLOWED', '站外开着且非测试名单：拒');
  seed();
  for (let i = 0; i < 60; i++) F.S.ai_trade_tasks.push(tk('tx' + String(i).padStart(3, '0'), 'U-S1', 'sales', ord('R000003')));
  const a = await rec();
  ck(a.ok && a.data.processed === 50 && a.data.state === 'partial' && a.data.more === true, '第一批正好 50、未完（' + a.data.state + '）');
  const b = await rec();
  ck(b.ok && b.data.state === 'completed' && a.data.processed + b.data.processed === 60 + 3, '第二批续跑到底，合计不重不漏（' + (a.data.processed + b.data.processed) + '）');
  const dup = rows().map(x => x.taskId + ':' + x.resultVer);
  ck(new Set(dup).size === dup.length, '没有重复版本行');
});

T('RC05', '读结果：本人只拿自己任务的数量/待核/回款阶段，无金额；领导只拿合计，无人名；别人的读不到', async ck => {
  seed();
  F.S.ai_trade_tasks.push(tk('tBr', 'U-B1', 'boss', []));
  await rec();
  // 领导范围内的结果行（回核只处理销售/客户任务的关联，这里直接放一行，专验读汇总的路径）
  F.S.ai_trade_results.push({ _id: 'rb1', taskId: 'tBr', caseId: 'case-r1', userId: 'U-B1', role: 'boss', recipientScope: SC, recipientOrgUnit: F.S.users.find(u => u._id === 'U-B1').orgUnit || '', resultVer: 1, asOf: '2026-10-04', quantityMilli: 80000, pendingMilli: 0, grossFen: 2400000, paymentStage: 'unknown', createdAt: 'x' });
  const q = async (who) => { F.as('oT-' + who); return F.call({ action: 'tradeResults', caseId: 'case-r1' }); };
  const s1 = await q('S1'), js = JSON.stringify(s1);
  ck(s1.ok && s1.data.myResults.length === 1 && s1.data.myResults[0].taskId === 'tS1' && s1.data.myResults[0].quantityMilli === 80000 && s1.data.myResults[0].paymentStage === 'unknown', '销售 S1 拿到自己 tS1 的结果');
  ck(!/grossFen|cogsFen|saleFen|fundingFen|contributionFen|2400000|24000000/.test(js) && js.indexOf('tS2') < 0 && js.indexOf('U-S2') < 0, '没有金额字段，没有别人（tS2/S2）的结果');
  const b = await q('B1'), jb = JSON.stringify(b);
  ck(b.ok && b.data.myResults.length === 1 && b.data.myResults[0].taskId === 'tBr' && !('grossFen' in b.data.myResults[0]), '领导本人任务的结果行也只给数量/回款阶段，金额只在汇总合计里');
  const sm = b.data.summary && b.data.summary.results;
  ck(sm && sm.tasks === 1 && sm.quantityMilli === 80000 && sm.grossFen === 2400000 && sm.paymentStage === 'unknown' && !sm.userId, '领导汇总只有合计（任务数/吨数/待核/毛利合计/回款阶段），没有明细和人');
  ck(b.data.summary && b.data.summary.total >= 1, '领导汇总仍在');
  const out = await q('B4'), g = await q('G1a'), k = await q('K1');
  ck([out, g, k].every(x => x.ok === false && x.code === 'CASE_NOT_FOUND'), '范围外领导/客户/库管：找不到');
  ck(!/U-S1|U-S2|tS1|tS2/.test(jb), '领导返回里没有销售的 userId / taskId');
  F.S.__throwOn = { ai_trade_results: '读超时' };
  const f = await q('S1'); F.S.__throwOn = null;
  ck(f.ok && f.data.myResults.length >= 1 && f.data.myResults.every(x => x.unavailable === true) && f.data.myTasks.length >= 1, '结果集合读失败：每个任务都明标 unavailable，不回空、不当 0；任务列表照常');
});

T('RC10', '回核：重试补岗位过滤；catch 不丢失败名单；同批去重；amountQuality 进指纹', async ck => {
  seed();
  const P = require(path.join(F.FN_DIR, 'profit.js')), orig = P.actual;
  P.actual = async (q, d) => { if (q.businessRefs.indexOf('R000004') >= 0) throw new Error('boom'); return orig(q, d); };
  try { await rec(); } finally { P.actual = orig; }
  const run = () => F.S.ai_trade_runs.find(x => x._id === 'RUN_reconcile');
  ck(JSON.stringify(run().failedIds) === '["tS2"]', '前置：失败名单 [tS2]');
  F.S.__throwOn = { ai_trade_tasks: '读超时' };
  const r1 = await rec(); F.S.__throwOn = null;
  ck(r1.ok === false && JSON.stringify(run().failedIds) === '["tS2"]', '读 prior 后抛错：失败名单保留，不被清成 []（' + JSON.stringify(run().failedIds) + '）');
  F.S.ai_trade_tasks.push(tk('tPo', 'U-P1', 'purchase', ord('R000003')));
  run().failedIds = ['tS2', 'tPo'];
  const r2 = await rec();
  ck(r2.ok && r2.data.processed === 3 && r2.data.failed === 0 && !rows().some(x => x.taskId === 'tPo'), '重试只认销售/客户任务：采购的 tPo 不处理；tS2 被重试、游标再扫到它不重复计数（processed 3＝tS1、tS2、tNo）：' + JSON.stringify(r2.data));
  seed();
  await rec();
  const P2 = require(path.join(F.FN_DIR, 'profit.js')), o2 = P2.actual;
  P2.actual = async (q, d) => { const r = await o2(q, d); return r.ready ? Object.assign({}, r, { amountQuality: 'estimated' }) : r; };
  let r3; try { r3 = await rec(); } finally { P2.actual = o2; }
  ck(r3.ok && r3.data.written === 2 && rows().filter(x => x.taskId === 'tS1').length === 2, '只改 amountQuality 也出新版');
  seed();
  await rec();
  const P3 = require(path.join(F.FN_DIR, 'profit.js')), o3 = P3.actual;
  P3.actual = async (q, d) => { const r = await o3(q, d); return r.ready ? Object.assign({}, r, { missing: ['x'] }) : r; };
  let r4; try { r4 = await rec(); } finally { P3.actual = o3; }
  ck(r4.ok && r4.data.written === 2, '只改 missing 也出新版：' + JSON.stringify(r4.data));
});

T('RC11', '读结果：单个任务的结果查询失败只标这一条不可用，其余照常；每批最多 20 个并发', async ck => {
  seed();
  F.S.ai_trade_tasks.push(tk('tS1b', 'U-S1', 'sales', ord('R000003')));
  for (let i = 0; i < 45; i++) F.S.ai_trade_tasks.push(tk('ty' + String(i).padStart(2, '0'), 'U-S1', 'sales', []));
  await rec();
  const RSm = require(path.join(F.FN_DIR, 'store.js'));
  const coll = RSm.trade('ai_trade_results'), proto = Object.getPrototypeOf(coll), ow = proto.where;
  let live = 0, peak = 0;
  proto.where = function (w) {
    const q = ow.call(this, w);
    if (!(w && typeof w.taskId === 'string')) return q;
    if (w && w.taskId === 'tS1b') return { orderBy: () => ({ limit: () => ({ get: async () => { throw new Error('boom'); } }) }) };
    return { orderBy: (...a) => { const o = q.orderBy(...a); return { limit: (n) => { const l = o.limit(n); return { get: async () => { live++; peak = Math.max(peak, live); try { await Promise.resolve(); return await l.get(); } finally { live--; } } }; } }; } };
  };
  F.as('oT-S1'); let r; try { r = await F.call({ action: 'tradeResults', caseId: 'case-r1' }); } finally { proto.where = ow; }
  ck(r.ok, '一个任务查询抛错：整条仍 ok ' + JSON.stringify(r).slice(0, 200));
  ck(peak > 0 && peak <= 20, '47 个任务：同时在查的最多 20 个（峰值 ' + peak + '）');
  const m = r.ok ? r.data.myResults : [];
  ck(m.find(x => x.taskId === 'tS1b' && x.unavailable === true) && m.find(x => x.taskId === 'tS1' && x.quantityMilli === 80000), '失败那条标 unavailable，tS1 的结果照常返回');
  ck(r.ok && r.data.myTasks.length >= 2, 'myTasks 照常');
});

module.exports = { cases: cases };

T('RC12', '回核也受手动扫描 60 秒间隔（10-04 待办 T07，随 aa7bef6 返修）：刚扫过就连发回核得 SCAN_TOO_SOON，超过 60 秒照常', async ck => {
  seed();
  F.S.ai_trade_runs = (F.S.ai_trade_runs || []).filter(x => x._id !== 'RUN_scan').concat([{ _id: 'RUN_scan', lastStartedAt: new Date().toISOString() }]);
  const r = await recRaw();
  ck(r.ok === false && r.code === 'SCAN_TOO_SOON', '60 秒内回核被拒：' + JSON.stringify(r).slice(0, 80));
  F.S.ai_trade_runs.find(x => x._id === 'RUN_scan').lastStartedAt = new Date(Date.now() - 61000).toISOString();
  { const m = F.S.ai_trade_runs.find(x => x._id === 'RUN_manualgate'); if (m) m.at = Date.now() - 61000; }
  const r2 = await recRaw();
  ck(r2.ok === true, '超过 60 秒：回核照常');
  const r3 = await recRaw();
  ck(r3.ok === false && r3.code === 'SCAN_TOO_SOON', '反证：回核后 60 秒内再回核得 SCAN_TOO_SOON（回核自己写 lastStartedAt）：' + JSON.stringify(r3).slice(0, 80));
});

T('RC13', '回核领到租约就写开始时刻（10-04 审核补）：中途崩了，60 秒内再回核仍得 SCAN_TOO_SOON', async ck => {
  seed();
  const R = require(F.FN_DIR + 'tick');
  const a = await R.acquire('reconcile', 'w-crash');
  ck(!!a && typeof (F.S.ai_trade_runs.find(x => x._id === 'RUN_reconcile') || {}).lastStartedAt === 'string', 'acquire 后 RUN_reconcile 已有 lastStartedAt');
  F.S.ai_trade_runs.find(x => x._id === 'RUN_reconcile').lease = null;   // 崩了：租约放掉但没走到结束保存
  const r = await recRaw();
  ck(r.ok === false && r.code === 'SCAN_TOO_SOON', '崩溃后 60 秒内再回核：SCAN_TOO_SOON（' + r.code + '）');
});
