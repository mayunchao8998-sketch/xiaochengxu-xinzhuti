// 演练九一 · 2026-09-18：作废之后还有路（unvoid），计划确认之后也能撤（withdraw）
// 用户口径：「少拉货多拉货都要预留修改入口」「一切需要人输入东西的地方都要留好修改入口」。
// 作废单原来是死路一条——点错了只能新建一张，单号还对不上。撤回同理：业务经理一确认，客户就没出口了。
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const call = async (who, ev) => { as(who); return await api.main(ev); };
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const ord = id => S.orders.find(o => o._id === id);
const pln = () => S.plans[0];
const pendId = () => (S.requests.find(r => r.status === 'pending') || {})._id;

function seed(planStatus) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active' },
    { _id: 's', _openid: 'o-s', name: '李杰', role: 'sales', status: 'active' },
    { _id: 's2', _openid: 'o-s2', name: '姚旭升', role: 'sales', status: 'active' },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active' },
    { _id: 'g', _openid: 'o-g', name: '高超', role: 'guest', status: 'active', company: '山西立昂钢铁有限公司' },
    { _id: 'g2', _openid: 'o-g2', name: '别的客户', role: 'guest', status: 'active', company: '某某公司' }
  ];
  S.requests = []; S.counters = []; S.oplogs = [];
  S.orders = [
    { _id: 'IN1', mode: 'in', voided: false, verified: true, date: '2026-09-01', totalWeight: 100,
      items: [{ spec: 'Φ16×9000', weight: 100, pieces: 40 }] },
    { _id: 'O9', mode: 'out', voided: true, voidBy: '库管', date: '2026-09-17', code: 'SJTH-202609-099', exported: true,
      party: '山西立昂钢铁有限公司', salesOpenid: 'o-s', salesManager: '李杰', planId: 'P1',
      totalWeight: 30, totalSale: 99000,
      items: [{ spec: 'Φ16×9000', weight: 30, pieces: 12, salePrice: 3300, saleAmount: 99000 }], logs: [] }
  ];
  S.plans = [{ _id: 'P1', schemeCode: 'JH-202609-030', status: planStatus, mode: 'out', _openid: 'o-g',
    customerName: '山西立昂钢铁有限公司', salesOpenid: 'o-s', salesManager: '李杰', planDate: '2026-09-17',
    totalWeight: 30, orderId: 'O9', exported: true, logs: [],
    rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 30, pieces: 12, quotePrice: 3300 }] }];
}

(async () => {
  console.log('\n【d91】撤销作废 · 计划撤回');

  console.log('\n══ ① 作废单不再是死路：业务经理能提「申请恢复」 ══');
  seed('approved');
  let r = await call('o-s', { action: 'applyRequest', orderId: 'O9', type: 'edit', reason: '改车牌', changes: { fields: { truck: '晋L1' } } });
  ok(!r.ok && /可以申请恢复/.test(r.msg || ''), '对作废单提别的申请仍拒，但话里给出路：' + r.msg);
  r = await call('o-s', { action: 'applyRequest', orderId: 'O9', type: 'unvoid', reason: '当时点错了，这车货确实拉走了' });
  ok(r.ok, '申请恢复可以提：' + (r.msg || '已提交'));
  ok(S.requests.some(x => x.type === 'unvoid' && x.status === 'pending'), '申请落库，类型 unvoid');
  ok((ord('O9').logs || []).some(l => /申请恢复/.test(l.act)), '作废单上留痕「申请恢复」');

  console.log('\n══ ② 领导批准 → 单子回来，库存跟着回来 ══');
  r = await call('o-b', { action: 'reviewRequest', id: pendId(), pass: true, note: '核实过，确实拉走了' });
  let o = ord('O9');
  ok(r.ok && o.voided === false && o.unvoidBy === '杨晓锋', '批准后 voided 归 false，记下谁批的');
  ok((o.logs || []).some(l => /批准恢复/.test(l.act)), '留痕「批准恢复」');
  ok(Math.abs(o.totalWeight - 30) < 0.001 && o.items[0].weight === 30, '单据内容一个字没变，只是不再作废');
  r = await call('o-s', { action: 'applyRequest', orderId: 'O9', type: 'unvoid', reason: '再恢复一次' });
  ok(!r.ok && /没有作废/.test(r.msg || ''), '已经恢复的单不能再恢复：' + r.msg);

  console.log('\n══ ③ 恢复后库存对不上：照恢复，但挂提示给领导（事后只能记）══');
  seed('approved');
  S.orders.find(x => x._id === 'IN1').items[0].weight = 10;   // 库里只剩 10 吨，这单 30 吨
  S.orders.find(x => x._id === 'IN1').totalWeight = 10;
  await call('o-s', { action: 'applyRequest', orderId: 'O9', type: 'unvoid', reason: '误作废，货真拉走了' });
  r = await call('o-b', { action: 'reviewRequest', id: pendId(), pass: true, note: '' });
  o = ord('O9');
  ok(r.ok && o.voided === false, '照样恢复，没被库存拦住');
  ok((o.actualAlerts || []).some(x => /恢复后库存对不上/.test(x)), '挂了提示：' + (o.actualAlerts || []).join('；'));
  ok(o.actualAlertAck === false, '这条提示是「待领导知悉」状态');

  console.log('\n══ ④ 越权：别的业务经理、库管都提不了恢复 ══');
  seed('approved');
  for (const [who, label] of [['o-s2', '别的业务经理'], ['o-g', '客户']]) {
    const rr = await call(who, { action: 'applyRequest', orderId: 'O9', type: 'unvoid', reason: '我来恢复' });
    ok(!rr.ok, label + ' 提不了：' + rr.msg);
  }

  console.log('\n══ ⑤ 计划撤回：确认前不用申请，确认后要领导批 ══');
  seed('customer_submitted');
  ord('O9').voided = false;   // 撤回场景里这张提货单还好好的
  r = await call('o-g', { action: 'applyPlanWithdraw', planId: 'P1', reason: '工地不要了' });
  ok(!r.ok && /直接撤回/.test(r.msg || ''), '还没确认时告诉他直接撤就行：' + r.msg);
  seed('approved');
  ord('O9').voided = false;
  r = await call('o-g', { action: 'applyPlanWithdraw', planId: 'P1', reason: '工地那边停工了' });
  ok(r.ok, '客户可以提撤回申请：' + (r.msg || '已提交'));
  ok(r.data && r.data.exported === true, '返回里标明「提货申请单已出」，前端据此出警示');
  const rq = S.requests.find(x => x.type === 'withdraw');
  ok(rq && rq.kind === 'plan' && rq.planId === 'P1', '走的是计划审批那条路（kind=plan）');
  ok(rq && (rq.diffs || []).length === 2, '审批卡上摆事实：撤哪张、多少吨');
  ok((pln().logs || []).some(l => /申请撤回计划/.test(l.act)), '计划上留痕');

  console.log('\n══ ⑥ 批准撤回 → 计划撤掉、随行提货单一并作废，措辞是「撤回」不是「作废」 ══');
  r = await call('o-b', { action: 'reviewRequest', id: pendId(), pass: true, note: '同意' });
  ok(r.ok, '领导批准：' + (r.msg || 'ok'));
  ok(pln().status === 'canceled' && pln().withdrawn === true, '计划状态 canceled，并标明是撤回不是我方作废');
  ok(ord('O9').voided === true, '随行的提货单一并作废');
  ok((ord('O9').logs || []).some(l => /批准撤回（随计划）/.test(l.act)), '提货单留痕写的是「撤回」：'
    + (ord('O9').logs || []).map(l => l.act).join('、'));

  console.log('\n══ ⑦ 已开结算的不给撤；别人的计划也撤不了 ══');
  seed('approved');
  ord('O9').voided = false;
  ord('O9').saleSettleStatus = 'settled';
  r = await call('o-g', { action: 'applyPlanWithdraw', planId: 'P1', reason: '不要了' });
  ok(!r.ok && /结算/.test(r.msg || ''), '已开结算单的拒，并说清怎么办：' + r.msg);
  seed('approved');
  ord('O9').voided = false;
  r = await call('o-g2', { action: 'applyPlanWithdraw', planId: 'P1', reason: '我来撤' });
  ok(!r.ok, '别的客户撤不了：' + r.msg);
  r = await call('o-s2', { action: 'applyPlanWithdraw', planId: 'P1', reason: '我来撤' });
  ok(!r.ok, '别的业务经理撤不了：' + r.msg);
  r = await call('o-k', { action: 'applyPlanWithdraw', planId: 'P1', reason: '我来撤' });
  ok(!r.ok, '库管撤不了：' + r.msg);

  console.log('\n══ ⑧ 提了之后能自己撤回这条申请 ══');
  seed('approved');
  ord('O9').voided = false;
  await call('o-g', { action: 'applyPlanWithdraw', planId: 'P1', reason: '先提一条' });
  r = await call('o-g', { action: 'cancelRequest', id: pendId() });
  ok(r.ok, '客户可以撤回自己提的申请：' + (r.msg || 'ok'));
  ok(pln().status === 'approved', '撤回申请之后计划原样还在');


  console.log('\n══ ⑨ 界面接上了（撤回这条链前端也要有）══');
  const fs = require('fs'), path = require('path');
  const MP = path.join(__dirname, '..', 'miniprogram');
  const R = f => fs.readFileSync(path.join(MP, f), 'utf8');
  const mpW = R('pages/myplan/index.wxml'), mpJ = R('pages/myplan/index.js');
  const paW = R('components/pg-approve/index.wxml'), paJ = R('pages/planapprove/logic.js');
  const dtW = R('pages/detail/index.wxml'), dtJ = R('pages/detail/index.js');
  // 2026-09-23 待办 C1：撤回 / 申请撤回 / 撤回申请 / 不同意撤回挪进计划详情钉底栏（按 acts），动作在 utils/planActs.js——改查新家
  const paU = R('utils/planActs.js');
  ok(/key: 'applyWd', label: '申请撤回'/.test(dtJ) && /(call|submitFlow)\('applyPlanWithdraw'/.test(paU), '客户：确认之后详情里出「申请撤回」');
  ok(/key: 'cancelMine', label: '撤回'/.test(dtJ) && /(call|submitFlow)\('cancelMyPlan'/.test(paU) && /action: 'cancelMyPlan', [^\n]*states: \['to_submit'\]/.test(R('utils/permtable.js')), '确认前仍是直接撤，两种态分开（权限表 to_submit 一行、申请撤回另一行）');
  ok(/撤回申请待审批/.test(dtW) && /key: 'cancelWd', label: '撤回申请'/.test(dtJ) && /(call|submitFlow)\('cancelRequest'/.test(paU), '待审时显示状态并能撤回这条申请');
  ok(!/如需撤回请联系业务经理/.test(mpW), '「已开结算，如需撤回请联系业务经理」已删（2026-09-29 用户：说明性小字全删）');
  ok(/withdraws/.test(paW) && /passWithdraw/.test(paJ) && /key: 'denyWd', label: '不同意'/.test(dtJ), '审批页：撤回申请是一张卡能批；不同意（要写原因）在详情里');
  ok(/已出提货申请单，批准撤回后提货申请单同时作废/.test(paW), '已出提货单的有警示（库房那时可能在备货）');
  // 2026-09-23 待办 3.3 D5：申请恢复收进钉底栏「更多」
  ok(/d\.canApply && o\.voided\) list\.push\(\{ key: 'unvoid', label: '申请恢复'/.test(dtJ) && /this\.applyUnvoid\(\)/.test(dtJ) && /moreBtn \|\| stPri/.test(dtW), '作废单详情页有「申请恢复」（「更多」里，钉底栏作废单也出）');

  // 提交申请之后那一屏（2026-09-20 审核裁）：三段式缺一段＝没做完，且表单必须收起。
  // 表单留在下面还能编辑＝界面说谎（他改一个字会以为改了这次申请）；
  // 撞官方 2.2⑤：结果页要「最为强烈和明确的」告知已完成。
  const rqW = R('pages/request/index.wxml').replace(/<!--[\s\S]*?-->/g, '');   // 先剥注释，只看上屏的字
  ok(/wx:if="\{\{ready && !error && !okDone\}\}"/.test(rqW), '提交成功后整张表单收起，不留一张还能填的表在下面');
  ok(/class="rqdt">\{\{typeText\}\}[\s\S]{0,80}\{\{code\}\}/.test(rqW), '结果卡第①段：单号（他回头问进度、跟人对，靠的就是这串号）');
  ok(/class="rqds">已提交/.test(rqW), '第②段：状态');
  ok(/class="rqds">[^<]*等 领导/.test(rqW), '第③段：等谁——写岗位名，不写「待审批」（2026-09-23 设计 6.3 复核 §四-11 改为「已提交 · 等 领导」）');
  ok(/class="diffs rqdd"[\s\S]{0,1200}\{\{d\.from\}\}[\s\S]{0,600}\{\{d\.to\}\}/.test(rqW) && /class="dk">旧<[\s\S]{0,900}class="dk">新</.test(rqW), '「改成什么」搬进结果卡（原值 → 新值），不用他回头翻一张没用的表单');

  console.log(bad === 0 ? '\n✅ d91 全部通过' : ('\n❌ d91 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
