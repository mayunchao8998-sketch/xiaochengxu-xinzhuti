// AI 贸易 T08 · tradeResults（手册 02 §4）：本人的任务与反馈；领导另给范围内计数；非领导拿不到别人反馈；先筛后翻页；读失败明说
'use strict';
const F = require('./fixtures');
const cases = [];
const T = (id, name, fn) => cases.push({ id: id, name: name, fn: fn });
const KEY = 'lab-only-sign-key-0123456789abcdef';
const SC = 'role:boss';
function tk(id, uid, role, over) {
  const o = F.S.users.find(u => u._id === uid);
  return Object.assign({ _id: id, caseId: 'case-r1', version: 1, taskKind: 'verify', userId: uid, role: role, scopeKey: SC, recipientScope: role === 'boss' ? SC : 'role:' + role, recipientOrgUnit: o.orgUnit || '', state: 'open', rev: 1, createdAt: '2026-10-04T01:00:00.000Z', updatedAt: '2026-10-04T01:00:00.000Z' }, over || {});
}
function fb(id, taskId, uid, at, over) { return Object.assign({ _id: id, caseId: 'case-r1', taskId: taskId, version: 1, actorUserId: uid, action: 'tradeFeedback', structuredResult: null, decision: null, reason: '备注' + id, createdAt: at }, over || {}); }
async function seed() {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  const S = F.S;
  S.ai_trade_cases = [{ _id: 'case-r1', type: 'OLD_STOCK_SALE', scopeKey: SC, state: 'open', currentVersion: 1, rev: 1, decision: null, taskIds: [] }];
  S.ai_trade_tasks = [tk('tB', 'U-B1', 'boss', { taskKind: 'decide', state: 'decided' }), tk('tS1', 'U-S1', 'sales'), tk('tS2', 'U-S2', 'sales', { recipientOrgUnit: '集采分公司', state: 'done' }), tk('tP', 'U-P1', 'purchase', { taskKind: 'quote' }),
    tk('tOldUnit', 'U-S1', 'sales', { recipientOrgUnit: '集采分公司' }), tk('tOldRole', 'U-S1', 'purchase', { recipientScope: 'role:sales' })];
  S.ai_trade_feedback = [
    fb('f1', 'tS1', 'U-S1', '2026-10-04T02:00:00.000Z'), fb('f2', 'tS1', 'U-S1', '2026-10-04T03:00:00.000Z'), fb('f3', 'tS1', 'U-S1', '2026-10-04T03:00:00.000Z'),
    fb('f4', 'tS2', 'U-S2', '2026-10-04T04:00:00.000Z', { reason: '别人的秘密反馈' }), fb('f5', 'tP', 'U-P1', '2026-10-04T05:00:00.000Z', { reason: '采购报价反馈' }),
    fb('f7', 'tS1', 'U-B1', '2026-10-04T07:00:00.000Z', { reason: '领导对销售任务的留言' }), fb('f8', 'tOldUnit', 'U-S1', '2026-10-04T08:00:00.000Z', { reason: '换单位前的反馈' }), fb('f9', 'tOldRole', 'U-S1', '2026-10-04T09:00:00.000Z', { reason: '换岗前的反馈' }),
    fb('f6', 'tB', 'U-B1', '2026-10-04T06:00:00.000Z', { action: 'tradeDecide', decision: 'reject', reason: '领导决定' })];
}
const res = async (who, over) => { F.as('oT-' + who); return F.call(Object.assign({ action: 'tradeResults', caseId: 'case-r1' }, over || {})); };

T('RS01', '结果：销售只拿自己的任务和反馈，没有汇总、没有别人的反馈', async ck => {
  await seed();
  const r = await res('S1'), s = JSON.stringify(r);
  ck(r.ok && r.data.myTasks.length === 1 && r.data.myTasks[0].taskId === 'tS1', '只有本人任务');
  ck(r.data.items.map(i => i.feedbackId).join() === 'f3,f2,f1' && r.data.summary === null, '只有本人 3 条反馈（时间倒序，同刻按 _id）、无汇总');
  ck(['别人的秘密反馈', '采购报价反馈', '领导决定', '领导对销售任务的留言', '换单位前的反馈', '换岗前的反馈', 'U-S2', 'U-P1', 'U-B1', 'tOld'].every(k => s.indexOf(k) < 0), '返回里没有别人的反馈内容（含别人写在我任务上的）、没有旧单位/旧岗位的记录、没有别人的 userId');
});

T('RS02', '结果：领导（本范围）拿本人记录＋各状态计数，不带人、不带别人反馈；范围外的领导、非参与者找不到', async ck => {
  await seed();
  const r = await res('B1'), s = JSON.stringify(r);
  ck(r.ok && r.data.items.length === 1 && r.data.items[0].feedbackId === 'f6', '领导的反馈只有自己的');
  ck(r.data.summary && r.data.summary.total === 1, '汇总只按「同收件范围＋同单位」：销售任务属于别的范围，不计入（' + JSON.stringify(r.data.summary) + '）');
  ck(['别人的秘密反馈', '采购报价反馈', 'U-S1', 'U-S2'].every(k => s.indexOf(k) < 0), '汇总无人名、无别人内容');
  // 同范围内再有一条领导任务 → 汇总累加，仍只有计数
  F.S.ai_trade_tasks.push(tk('tB2', 'U-B2', 'boss', { taskKind: 'decide', state: 'superseded' }));
  const r2 = await res('B1');
  ck(r2.data.summary.total === 2 && r2.data.summary.byState.decided === 1 && r2.data.summary.byState.superseded === 1 && JSON.stringify(r2.data.summary).indexOf('U-B2') < 0, '同范围其他领导的任务只进计数');
  const out = await res('B4'), nob = await res('G1a'), s2 = await res('S3off'), k = await res('K1');
  ck([out, nob, k].every(x => x.ok === false && x.code === 'CASE_NOT_FOUND'), '范围外领导 / 客户 / 库管：同一个「找不到」');
  ck(s2.ok === false, '停用账号进不来');
  F.S.ai_trade_cases[0].scopeKey = 'unit:别的单位';
  const sc = await res('B1');
  ck(sc.ok === false && sc.code === 'CASE_NOT_FOUND', '案例属于别的单位范围：即使有旧任务，领导也读不到');
});

T('RS03', '结果：先筛后翻页——游标不重不漏、别人的记录不占页位', async ck => {
  await seed();
  const a = await res('S1', { limit: 2 }), b = await res('S1', { limit: 2, cursor: a.data.nextCursor });
  ck(a.ok && a.data.items.length === 2 && a.data.nextCursor && b.ok && b.data.items.length === 1 && b.data.nextCursor === null, '3 条按 2+1 翻完（别人的 f4～f6 不占页）');
  ck(a.data.items.concat(b.data.items).map(i => i.feedbackId).join() === 'f3,f2,f1', '不重不漏');
  const bad = [await res('S1', { limit: 0 }), await res('S1', { limit: 21 }), await res('S1', { limit: 1.5 }), await res('S1', { cursor: 'xx' }), await res('S1', { cursor: { $gt: '' } }), await res('S1', { caseId: { $ne: '' } }), await res('S1', { caseId: '' })];
  ck(bad.every(x => x.ok === false && x.code === 'BAD_REQUEST'), '非法 limit / cursor / caseId 全部参数不完整');
});

T('RS04', '结果：换范围 / 换岗后旧记录读不到；读失败明说', async ck => {
  await seed();
  F.S.users.find(u => u._id === 'U-S1').orgUnit = '贸易分公司';
  ck((await res('S1')).code === 'CASE_NOT_FOUND', '销售换单位后，旧单位下的任务不再可读');
  F.S.users.find(u => u._id === 'U-S1').orgUnit = '仓储物流分公司';
  F.S.users.find(u => u._id === 'U-S1').role = 'purchase';
  ck((await res('S1')).code === 'CASE_NOT_FOUND', '换岗后原岗位任务不再可读');
  F.S.users.find(u => u._id === 'U-S1').role = 'sales';
  F.S.__throwOn = { ai_trade_feedback: '读超时' };
  const r = await res('S1');
  F.S.__throwOn = null;
  ck(r.ok === false && r.code === 'LIST_READ_FAILED' && r.completion === 'unknown' && !r.data, '读失败：LIST_READ_FAILED / unknown，不回空列表');
  F.S.ai_trade_cases = [];
  ck((await res('S1')).code === 'CASE_NOT_FOUND', '案例缺失：找不到，不冒充空结果');
  const w = F.snapNew(); await res('S1'); ck(JSON.stringify(w) === JSON.stringify(F.snapNew()), '只读：不写任何集合');
});
module.exports = { cases: cases };
