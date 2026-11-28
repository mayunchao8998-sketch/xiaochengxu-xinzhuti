// d3640 · 2026-10-24 F2 六条修复：F2-01 提交三态防重、F2-02 寄存货通知直达、F2-03 链状态读 state12、F2-05 回填确认分行、F2-06 搜索报错人话、F2-07 结算页返回恢复
// 反证：撤掉任一处（MUT=名），对应断言必须变红。
const L = require('./lib_d313x');
const vm = require('vm');
const M = {
  f01a: ['miniprogram/pages/aimem/index.js', "submitFlow('aiMemOp', { op: 'pref', patch })", "call('aiMemOp', { op: 'pref', patch })"],
  f01aa: ['miniprogram/pages/aimem/index.js', "submitFlow('aiMemOp', { op: 'gate', patch })", "call('aiMemOp', { op: 'gate', patch })"],   // 问495：管理页放行开关写动作
  f01ab: ['miniprogram/pages/aimem/index.js', "submitFlow('aiMemOp', { op: 'gateGet' })", "call('aiMemOp', { op: 'gateGet' })"],
  f01b: ['miniprogram/pages/remindcfg/index.js', "submitFlow('setRemindCfg'", "call('setRemindCfg'"],
  f01c: ['miniprogram/pages/notices/index.js', "submitFlow('markNoticeRead', { ids: [nid] })", "call('markNoticeRead', { ids: [nid] })"],
  f01d: ['miniprogram/pages/reqverify/index.js', "submitFlow('reqVerifyDecide'", "call('reqVerifyDecide'"],
  f03: ['miniprogram/pages/pickup-tool/logic-salesplan.js', "var status = (p.st && p.st.code && CODE_STATUS[p.st.code]) || p.status;", "var status = p.status;"],
  f03b: ['miniprogram/pages/pickup-tool/logic-salesplan.js', "keeper_export: 'approved', approved: p.status === 'locked' ? 'locked' : 'approved' };", "keeper_export: 'pending', approved: p.status === 'locked' ? 'locked' : 'approved' };"],   // CX-16：keeper_export 映射被改坏
  f03c: ['miniprogram/pages/pickup-tool/logic-salesplan.js', "approved: p.status === 'locked' ? 'locked' : 'approved' };", "approved: 'approved' };"],   // CX-16：approved 不再分 locked
  f05: ['miniprogram/pages/detail/index.js', "'结算价（元/吨）' + money(r.price)", "Number(r.price).toFixed(2) + ' 元/吨'"],
  f06: ['miniprogram/pages/search/index.js', "humanErr(err, '没能搜索，请重试')", "(err && err.message) || '没能搜索，请重试'"],
  f07: ['miniprogram/pages/settle/index.js', "restoreCtx(this, '/pages/settle/index')", "restoreCtx(this, '/pages/x/index')"]
};
L.mutate(M);
const S = L.src, ok = L.ok;
// ---- F2-01 ----
console.log('== F2-01 提交三态防重 ==');
ok(/submitFlow\('aiMemOp'/.test(S('miniprogram/pages/aimem/index.js')) && !/[^w]call\('(aiMemOp|delAiMem)'/.test(S('miniprogram/pages/aimem/index.js')), '1 aimem：aiMemOp、delAiMem 全走 submitFlow，无裸 call');
const rc = S('miniprogram/pages/remindcfg/index.js') + S('miniprogram/pages/remindcfg/interview.js') + S('miniprogram/pages/remindcfg/draft.js');
ok(/submitFlow\('setRemindCfg'/.test(rc) && /submitFlow\('submitRuleDraft'/.test(rc) && /submitFlow\('reviewRuleDraft'/.test(rc) && !/[^w]call\('(setRemindCfg|submitRuleDraft|reviewRuleDraft)'/.test(rc), '2 remindcfg 三个动作走 submitFlow，无裸 call');
// 2026-10-25 问088补 L402（f5c8a339）到货提醒多一处 markNoticeRead，同样走 submitFlow：计数 4 → 5，仍逐处精确计数、不许走 call
ok(!/[^w]call\('markNoticeRead'/.test(S('miniprogram/pages/notices/index.js')) && (S('miniprogram/pages/notices/index.js').match(/submitFlow\('markNoticeRead'/g) || []).length === 6, '3 notices：markNoticeRead 六处全走 submitFlow（五处原有＋问331 全部已读）');
ok(!/[^w]call\('(auditMissDone|reqVerifyDecide)'/.test(S('miniprogram/pages/reqverify/index.js')) && /submitFlow\('reqVerifyDecide'/.test(S('miniprogram/pages/reqverify/index.js')), '4 reqverify：两个动作走 submitFlow');
ok(!/modal\(\{ title: '[^']*', content: String\(\(err && err\.message\)/.test(S('miniprogram/pages/aimem/index.js') + rc) && (S('miniprogram/pages/aimem/index.js') + rc).split("alert('").length - 1 >= 6, '5 提交类失败改走 alert（结果未明弹三条出路，不再说「没办成」；校验类 r.msg 提示不动）');
// ---- F2-02 ----
console.log('== F2-02 寄存货通知直达 ==');
// ---- F2-03 ----
console.log('== F2-03 链状态读 state12 ==');
{
  const src = S('miniprogram/pages/pickup-tool/logic-salesplan.js');
  const i = src.indexOf('function buildChain('); let d = 0, j = src.indexOf('{', i);
  for (let k = j; k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}') { d--; if (!d) { j = k; break; } } }
  const keys = (src.match(/var CHAIN_KEYS = (\[[^\]]*\])/) || [])[1];
  const sb = {}; vm.createContext(sb); vm.runInContext('var CHAIN_KEYS = ' + keys + ';\n' + src.slice(i, j + 1) + '\nresult = buildChain;', sb);
  const bc = sb.result, J = x => JSON.stringify(x);
  const base = { status: 'pending', customerName: 'A', items: [] };
  const withSt = (code) => bc(Object.assign({}, base, { st: { code: code } }));
  ok(J(withSt('rejected')) !== J(bc(base)), '9 st.code=rejected 时链与按 status=pending 画的不同（读 st）');
  ok(J(withSt('canceled')) !== J(bc(base)), '10 st.code=canceled 时链不同');
  ok(J(bc(Object.assign({}, base, { st: { code: 'pending_approval' } }))) === J(bc(base)), '11 st 与 status 一致时链不变（只换来源，节点结构不动）');
  ok(J(bc({ status: 'rejected' })) === J(withSt('rejected')), '12 无 st 退回 status：status=rejected 与 st.code=rejected 画得一样');
  // CX-16：keeper_export / approved 两个 code 对按 p.status 旧算法逐档一致（含已批后的结算、开票标志位各档）
  const flagSets = [{}, { wbConfirmed: true }, { wbConfirmed: true, saleSettled: true }, { wbConfirmed: true, saleSettled: true, saleInvoiced: true }];
  const same = (code, pstatus, want) => flagSets.every(f => J(bc(Object.assign({}, base, f, { status: pstatus, st: { code: code } }))) === J(bc(Object.assign({}, base, f, { status: want }))));
  ok(same('keeper_export', 'approved', 'approved'), '12a st.code=keeper_export 且 p.status=approved：阶段、按钮与旧算法（按 status=approved）逐档一致');
  ok(same('approved', 'approved', 'approved'), '12b st.code=approved 且 p.status=approved：与旧算法（status=approved）逐档一致');
  ok(same('approved', 'locked', 'locked'), '12c st.code=approved 且 p.status=locked：与旧算法（status=locked，锁货卡在提货环、不随结算标志位前进）逐档一致');
  ok(bc(Object.assign({}, base, { wbConfirmed: true, status: 'locked', st: { code: 'approved' } })).phase === 3 && bc(Object.assign({}, base, { wbConfirmed: true, status: 'approved', st: { code: 'approved' } })).phase === 4, '12d locked 档 phase=3、approved+库管已确认 phase=4（两档不同，防映射塌成一种）');
  ok(bc(Object.assign({}, base, { status: 'approved', st: { code: 'keeper_export' } })).phase === 3 && J(withSt('keeper_export')) !== J(bc(base)), '12e keeper_export 落在提货环（phase 3），与待审批的链不同');
}
// ---- F2-05 ----
console.log('== F2-05 回填确认分行 ==');
ok(/报价（元\/吨）/.test(S('miniprogram/pages/detail/index.js')) && /结算价（元\/吨）' \+ money\(r\.price\)/.test(S('miniprogram/pages/detail/index.js')) && !/toFixed\(2\) \+ ' 元\/吨'/.test(S('miniprogram/pages/detail/index.js')), '13 规格、报价、结算价分行，标签带单位，金额走 money');
ok(/本单差额（元）/.test(S('miniprogram/pages/detail/index.js')), '14 差额标签带单位');
// ---- F2-06 ----
console.log('== F2-06 搜索报错人话 ==');
ok(/humanErr\(err, '没能搜索，请重试'\)/.test(S('miniprogram/pages/search/index.js')) && !/title: \(err && err\.message\)/.test(S('miniprogram/pages/search/index.js')), '15 search 不直接显示 err.message');
{
  const a = S('miniprogram/utils/api.js');
  const i = a.indexOf('const NET_RE'), j = a.indexOf('\n}\n', a.indexOf('function humanErr')) + 3;
  const sb = {}; vm.createContext(sb); vm.runInContext(a.slice(i, j) + '\nresult = humanErr;', sb);
  const h = sb.result;
  ok(h({ message: 'cloud.callFunction:fail errCode: -404011 timeout' }, 'x') === '网络不太好，请稍后再试', '16 云端超时原文 -> 网络不太好');
  ok(h({ message: 'TypeError: undefined is not a function' }, 'x') === '服务暂不可用，请稍后再试或联系管理员', '17 技术报错 -> 服务暂不可用');
  ok(h({ message: '没有权限' }, 'x') === '没有权限', '18 业务中文提示原样');
  ok(h(null, '没能搜索，请重试') === '没能搜索，请重试', '19 空错误用兜底');
}
// ---- F2-07 ----
console.log('== F2-07 结算页返回恢复 ==');
{
  const s = S('miniprogram/pages/settle/index.js');
  ok(/restoreCtx\(this, '\/pages\/settle\/index'\)/.test(s) && /saveCtx\('\/pages\/settle\/index'/.test(s) && /onPageScroll/.test(s), '20 settle：onShow 恢复、进详情前存、记滚动位置');
}
L.done(__filename, M);
