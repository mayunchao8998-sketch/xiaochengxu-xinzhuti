// d1642 · F1 路 3（P119）：列表标签照定稿（运维乙档-2）：出单中｜已锁｜待审批｜待核库存；帧 7「状态正常」的已锁计划能进列表、点开出服务端那句、没有按钮
const F = require('./_f1x');
const { S, as } = require('./load');
const FILE = 'miniprogram/pages/opsfix/plan.js';
const mk = (id, extra) => Object.assign({ _id: id, schemeCode: 'P-' + id, rows: [], totalWeight: 1 }, extra);
const DATA = {
  approved: [mk('A1', { status: 'approved', issuing: true, orderId: 'O1' }), mk('A2', { status: 'approved' }), mk('A3', { status: 'approved', lockPlanDate: '2026-10-03' }), mk('A4', { status: 'approved', ovHold: true })],
  locked: [mk('L1', { status: 'locked', issuing: true }), mk('L2', { status: 'locked' })],
  pending: [mk('Q1', { status: 'pending', issuing: true })]
};
async function run(text) {
  const cfg = F.loadPage('pages/opsfix/plan.js', {
    'utils/api.js': { call: (a, d) => Promise.resolve(a === 'qPlans' ? DATA[d.status] : { planId: d.planId, code: d.planId, how: '', why: '这张计划状态正常，没有可修的', rev: 0 }), alert() {} },
    'utils/submitFlow.js': { submitFlow: () => Promise.resolve({}) },
    'utils/role.js': { guardPage: () => true }, 'utils/specs.js': { specShort: s => s }, 'utils/stview.js': { short: () => '待导出' }, 'unitStock.js': { lite: () => false } }, text);
  const p = F.inst(cfg); p.onLoad(); await F.tick(); await F.tick();
  const tags = {}; p.data.list.forEach(x => { tags[x.code] = x.tag; });
  return tags;
}
// 问1166 旧：'P-A4': '待核库存'（挂起标签改「库存占用」，全站不再出待核）
const want = { 'P-A1': '出单中', 'P-A2': '待审批', 'P-A3': '已锁', 'P-A4': '库存占用', 'P-L1': '已锁', 'P-Q1': '已锁', 'P-L2': '已锁' };
const good = t => JSON.stringify(Object.keys(want).map(k => t[k])) === JSON.stringify(Object.keys(want).map(k => want[k]));
(async function () {
  console.log('【d1642】修计划状态：标签照定稿、状态正常的已锁计划进列表');
  const cur = F.rd('miniprogram/' + 'pages/opsfix/plan.js');
  const t1 = await run(cur);
  F.ok(good(t1) && !/待核|磅差|‰/.test(JSON.stringify(t1)), '修后：出单中有单＝出单中｜已批没锁＝待审批｜已批锁价来＝已锁｜挂起＝库存占用（问1166 旧：待核库存）｜出单中没单＝已锁｜状态正常的已锁（帧 7）进列表　' + JSON.stringify(t1));
  const und = cur.replace('function card(p) {\n  const tag = tagOf(p);', 'function card(p) {\n  const tag = p.issuing === true ? \'出单中\' : (p.ovHold ? \'待核库存\' : SV.short(p.st));');
  F.ok(und !== cur, '撤修改动到了 card');
  const t2 = await run(und);
  F.ok(!good(t2), '撤修红：回到 SV.short 就是「待导出」、issuing 一律出单中　' + JSON.stringify(t2));
  const t3 = await run(F.baseText('miniprogram/pages/opsfix/plan.js'));
  F.ok(!good(t3), '修前红（c0400557）　' + JSON.stringify(t3));
  // 帧 7：服务端对没卡住的已锁计划回「状态正常」、无去向
  const api = require('./_f1x').loadApi();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.__sent = [];
  S.users = [{ _id: 'a', _openid: 'o-FAKEadmin', name: 'FAKE_运维', role: 'admin', status: 'active', phoneVerified: true }];
  S.plans = [{ _id: 'PN', schemeCode: 'P-FAKE-N', status: 'locked' }]; S.orders = [];
  as('o-FAKEadmin'); const r = await api.main({ action: 'qPlanRepair', planId: 'PN' });
  F.ok(r.ok && r.data.how === '' && /状态正常/.test(r.data.why), '帧 7：服务端回「这张计划状态正常，没有可修的」、无去向（页面无 go 即无按钮）：' + (r.ok ? r.data.why : r.msg));
  F.done('d1642');
})().catch(e => { console.error(e); process.exit(2); });
