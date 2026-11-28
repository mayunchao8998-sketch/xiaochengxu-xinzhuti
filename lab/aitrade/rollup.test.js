// AI 贸易 · tradeResults 不传 caseId＝按岗位整表（22 §8 执行结果块，10-04 待办 T07，审核裁定）：本人任务最新结果＋领导范围汇总；老的带 caseId 路径回包不变
'use strict';
const F = require('./fixtures');
const cases = [];
const T = (id, name, fn) => cases.push({ id: id, name: name, fn: fn });
const KEY = 'lab-only-sign-key-0123456789abcdef';
const SC = 'role:boss';
const userOf = uid => F.S.users.find(u => u._id === uid);
function tk(id, uid, role, caseId, over) {
  return Object.assign({ _id: id, caseId: caseId, version: 1, taskKind: 'verify', userId: uid, role: role, scopeKey: SC, recipientScope: role === 'boss' ? SC : 'role:' + role, recipientOrgUnit: userOf(uid).orgUnit || '', state: 'open', rev: 1,
    linkedBusinessRefs: [], createdAt: '2026-10-04T01:00:00.000Z', updatedAt: '2026-10-04T01:00:00.000Z' }, over || {});
}
function rs(id, task, caseId, role, org, over) {
  return Object.assign({ _id: id, taskId: task, caseId: caseId, recipientScope: role === 'boss' ? SC : 'role:' + role, recipientOrgUnit: org, resultVer: 1, asOf: '2026-10-04', quantityMilli: 40000, pendingMilli: 0, grossFen: 100000, paymentStage: 'unknown', createdAt: '2026-10-04T02:00:00.000Z' }, over || {});
}
const orgS1 = () => userOf('U-S1').orgUnit || '', orgB1 = () => userOf('U-B1').orgUnit || '', orgS2 = () => userOf('U-S2').orgUnit || '';
function seed() {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  const S = F.S;
  S.ai_trade_cases = [
    { _id: 'case-r1', type: 'OLD_STOCK_SALE', scopeKey: SC, state: 'open', currentVersion: 1, rev: 1, decision: null, taskIds: [] },
    { _id: 'case-r2', type: 'STOCK_CHECK', scopeKey: SC, state: 'open', currentVersion: 1, rev: 1, decision: null, taskIds: [] },
    { _id: 'case-r3', type: 'QUICK_TRADE', scopeKey: 'unit:别的单位', state: 'open', currentVersion: 1, rev: 1, decision: null, taskIds: [] }];
  S.ai_trade_tasks = [tk('tS1', 'U-S1', 'sales', 'case-r1'), tk('tS1b', 'U-S1', 'sales', 'case-r2'), tk('tS2', 'U-S2', 'sales', 'case-r1', { recipientOrgUnit: orgS2() }),
    tk('tSame', 'U-S3off', 'sales', 'case-r1', { recipientOrgUnit: orgS1() }), tk('tB1', 'U-B1', 'boss', 'case-r1'), tk('tB1b', 'U-B1', 'boss', 'case-r2'), tk('tB1x', 'U-B1', 'boss', 'case-r3')];
  S.ai_trade_results = [
    rs('r1', 'tS1', 'case-r1', 'sales', orgS1(), { quantityMilli: 40000, pendingMilli: 8000, grossFen: 111111 }), rs('r1old', 'tS1', 'case-r1', 'sales', orgS1(), { resultVer: 0, quantityMilli: 1 }),
    rs('r2', 'tS1b', 'case-r2', 'sales', orgS1(), { quantityMilli: 12000, grossFen: 222222 }),
    rs('rsame', 'tSame', 'case-r1', 'sales', orgS1(), { quantityMilli: 55555 }),
    rs('r3', 'tS2', 'case-r1', 'sales', orgS2(), { quantityMilli: 99000, grossFen: 999999 }),
    rs('rb1', 'tB1', 'case-r1', 'boss', orgB1(), { quantityMilli: 100000, pendingMilli: 5000, grossFen: 300000 }),
    rs('rb2', 'tB1b', 'case-r2', 'boss', orgB1(), { quantityMilli: 20000, grossFen: 400000 }),
    rs('rbx', 'tB1x', 'case-r3', 'boss', orgB1(), { quantityMilli: 777000, grossFen: 777777 })];
}
const roll = async (who, over) => { F.as('oT-' + who); return F.call(Object.assign({ action: 'tradeResults' }, over || {})); };

T('RU01', '整表：业务经理只拿自己任务的最新结果＋案例号＋标题，没有金额、没有汇总、没有别人的', async ck => {
  seed();
  const r = await roll('S1'), s = JSON.stringify(r);
  ck(r.ok && r.data.myResults.length === 2 && r.data.summary === null, '本人 2 个任务、无汇总（' + JSON.stringify(r.data.myResults.map(x => x.taskId)) + '）');
  const a = r.data.myResults.find(x => x.taskId === 'tS1'), b = r.data.myResults.find(x => x.taskId === 'tS1b');
  ck(a && a.caseId === 'case-r1' && a.title === '老库存找销路' && a.quantityMilli === 40000 && a.pendingMilli === 8000 && a.partial === true && a.resultVer === 1, '每个任务取最新一版，带 caseId 与标题，待核大于 0 为 partial');
  ck(b && b.caseId === 'case-r2' && b.title === '库存核实' && b.partial === false, '另一案例的任务也在');
  ck(['grossFen', '111111', '222222', '999999', '777777', 'tS2', 'tB1', 'tSame', '55555', 'resultVer":0'].every(k => s.indexOf(k) < 0), '不带金额、不带别人的任务和旧版本');
  const k = await roll('K1');
  ck(k.ok && k.data.myResults.length === 0 && k.data.summary === null, '没有任务的岗位：空列表，不报错');
});

T('RU02', '整表：越权——别单位、别人的拿不到；案例范围对不上的任务丢掉不报错', async ck => {
  seed();
  const s2 = await roll('S2'), s = JSON.stringify(s2);
  ck(s2.ok && s2.data.myResults.length === 1 && s2.data.myResults[0].taskId === 'tS2' && s.indexOf('tS1') < 0 && s.indexOf('40000') < 0, '另一单位的业务经理只看到自己的');
  const b4 = await roll('B4');
  ck(b4.ok && b4.data.myResults.length === 0 && (!b4.data.summary || !b4.data.summary.results), '范围外的领导：没有任务、没有汇总，拿不到 B1 的数');
  const b1 = await roll('B1');
  ck(b1.ok && b1.data.myResults.map(x => x.taskId).sort().join() === 'tB1,tB1b', '案例属于别的单位范围（case-r3）：该任务丢掉，不报错（' + b1.data.myResults.map(x => x.taskId) + '）');
  F.S.ai_trade_cases = F.S.ai_trade_cases.filter(c => c._id !== 'case-r2');
  const b1b = await roll('B1');
  ck(b1b.ok && b1b.data.myResults.map(x => x.taskId).join() === 'tB1', '案例缺失：该任务丢掉');
  const g = await roll('G1a');
  ck(g.ok === false || (g.data && g.data.myResults.length === 0), '客户：不出别人的数');
});

T('RU03', '整表：领导汇总——范围内各任务最新版相加；别范围案例的不计；grossFen 任一为 null 就回 null；回款阶段 unknown', async ck => {
  seed();
  const r = await roll('B1'), x = r.data.summary && r.data.summary.results;
  ck(r.ok && x && x.tasks === 2 && x.quantityMilli === 120000 && x.pendingMilli === 5000 && x.grossFen === 700000 && x.paymentStage === 'unknown', '2 个任务：数量 120000、待核 5000、毛利 700000 分（' + JSON.stringify(x) + '）');
  ck(JSON.stringify(r.data.summary).indexOf('777') < 0 && JSON.stringify(r.data.summary).indexOf('U-') < 0, '别范围案例的不计，汇总无人名');
  F.S.ai_trade_results.find(q => q._id === 'rb2').grossFen = null;
  const n = await roll('B1');
  ck(n.data.summary.results.grossFen === null && n.data.summary.results.quantityMilli === 120000, 'grossFen 有一个 null：整体 null，其余照常');
  F.S.ai_trade_results.push(rs('rb1v2', 'tB1', 'case-r1', 'boss', orgB1(), { resultVer: 2, quantityMilli: 110000, pendingMilli: 0, grossFen: 350000 }));
  const v = await roll('B1');
  ck(v.data.summary.results.quantityMilli === 130000 && v.data.summary.results.pendingMilli === 0, '同一任务只取最新版');
  F.S.ai_trade_results = [];
  const e = await roll('B1');
  ck(e.ok && e.data.summary && e.data.summary.results === undefined && e.data.myResults.length === 0, '没有结果行：不出 results（页面写「暂无执行结果」），不当 0');
  const s = await roll('S1');
  ck(s.data.summary === null, '非领导没有汇总');
});

T('RU04', '整表：超限与读失败——领导汇总只置 unavailable；本人任务超限报失败；单任务读失败标 unavailable', async ck => {
  seed();
  for (let i = 0; i < 501; i++) F.S.ai_trade_results.push(rs('big' + i, 'tZ' + (i % 7), 'case-r1', 'boss', orgB1(), { resultVer: 100 + i }));
  const b = await roll('B1');
  ck(b.ok && b.data.summary.results && b.data.summary.results.unavailable === true && b.data.summary.results.quantityMilli === undefined && b.data.myResults.length === 2, '行超 500：summary.results＝unavailable，myResults 照常');
  seed();
  F.S.__throwOn = { ai_trade_results: 'boom' };
  const t = await roll('B1'); F.S.__throwOn = null;
  ck(t.ok && t.data.summary.results.unavailable === true && t.data.myResults.length === 2 && t.data.myResults.every(x => x.unavailable === true && x.quantityMilli === undefined && x.caseId && x.title), '结果集合读抛错：汇总与每条本人结果都标 unavailable（保留 caseId、标题），不当 0');
  seed();
  for (let i = 0; i < 101; i++) F.S.ai_trade_tasks.push(tk('tm' + i, 'U-S1', 'sales', 'case-r1'));
  const o = await roll('S1');
  ck(o.ok === false && o.code === 'LIST_READ_FAILED' && o.completion === 'unknown' && !o.data, '本人任务超 100：LIST_READ_FAILED，不回截断的');
  seed();
  F.S.__throwOn = { ai_trade_tasks: 'boom' };
  const f = await roll('S1'); F.S.__throwOn = null;
  ck(f.ok === false && f.code === 'LIST_READ_FAILED', '任务读失败：明说失败');
  seed();
  const w = F.snapNew(); await roll('B1'); ck(JSON.stringify(w) === JSON.stringify(F.snapNew()), '只读：不写任何集合');
});

T('RU05', '老路径：传 caseId 的回包不变（无 caseId／title 字段，仍带 myTasks／items／summary 计数）', async ck => {
  seed();
  F.as('oT-S1');
  const r = await F.call({ action: 'tradeResults', caseId: 'case-r1' });
  ck(r.ok && Object.keys(r.data).sort().join() === 'caseId,caseState,decision,items,myResults,myTasks,nextCursor,nextReviewAt,summary,version', '回包字段集合不变');
  ck(r.data.myResults.length === 1 && Object.keys(r.data.myResults[0]).sort().join() === 'asOf,at,partial,paymentStage,pendingMilli,quantityMilli,resultVer,taskId', 'myResults 单条字段不变（没有 caseId、title）');
  const bad = [await roll('S1', { caseId: null }), await roll('S1', { caseId: '' }), await roll('S1', { caseId: { $ne: '' } })];
  ck(bad.every(x => x.ok === false && x.code === 'BAD_REQUEST'), '传了但不合法的 caseId（null、空串、对象）仍是参数不完整，不会掉进整表');
});
module.exports = { cases: cases };
