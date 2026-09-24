// ============ 演练四十六 · 任一领导签了就算过，但要留底 ============
// 2026-09-03 用户定。改之前是「名单里在职的领导必须全签」，实际跑下来的结果是：
// 库里 5 条改单/作废申请，signed 全空、终审人全是运维——两个 boss 挂着，
// 只签一个卡在 1/2，而这单同时被「一单只能有一条待审批」锁着，谁也重提不了，
// 最后只能靠运维越权捞。审批这条链等于没跑起来。
//
// 改成任一即可之后，**留底不能跟着一起丢**，所以这份演练一半在验「签一个就过」，
// 另一半在验「痕迹还在」：
//   ① 两人名单，一个领导签了 → 直接落地，不再回 pending
//   ② requests 里 signers（全名单）和 signed（谁几点签的）都在——留底靠这两样
//   ③ 单据日志只写「会签：某某 时间」，**不写谁没签**
//        2026-09-03 用户定：不少领导注册账号只是想看看，本来就不打算审批，
//        在单据上写一句「未签：某某」等于替他表态、还显得他失职。
//   ④ 运维越权落地时，日志同样不点名谁没签
//   ⑤ 驳回照旧任一即可
//   ⑥ 不在名单的领导仍然拒；名单里的人全不在岗，明确报错不死等
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (openid, ev) => { as(openid); return await api.main(ev); };

function seed() {
  S.users = [
    { _id: 'u-k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active' },
    { _id: 'u-a', _openid: 'o-a', name: '马芸超', role: 'admin',  status: 'active' },
    { _id: 'u-b1', _openid: 'o-b1', name: '杨晓锋', role: 'boss', status: 'active' },
    { _id: 'u-b2', _openid: 'o-b2', name: '张浩宇', role: 'boss', status: 'active' }
  ];
  S.orders = [{ _id: 'o1', _openid: 'o-k', code: 'SJTH-202609-009', mode: 'out',
    channel: 'external', party: '山西超跃钢铁有限公司', date: '2026-09-03', voided: false,
    settleStatus: 'none', saleSettleStatus: 'none', logs: [],
    items: [{ spec: 'Φ18×12000', pieces: 15, weight: 36, salePrice: 3140, saleAmount: 113040 }],
    totalWeight: 36, totalPieces: 15, totalSale: 113040 }];
  S.requests = [];
  S.oplogs = [];
}
async function apply() {
  const r = await call('o-k', { action: 'applyRequest', type: 'void', orderId: 'o1', reason: '录错了' });
  return r.data && r.data.id;
}
const lastLog = () => {
  const lg = (S.orders[0].logs || []);
  return lg.length ? lg[lg.length - 1] : {};
};

(async function () {
  console.log('\n======== ① 两人名单，一个领导签了就落地 ========');
  seed();
  let id = await apply();
  const req0 = S.requests[0];
  ok((req0.signers || []).length === 2, '名单是 2 人：'
    + (req0.signers || []).map(x => x.name).join('、'));
  let r = await call('o-b1', { action: 'reviewRequest', id: id, pass: true });
  ok(r.ok === true, '杨晓锋批准返回成功');
  ok(!(r.data && r.data.pending), '没有停在「等其他领导」这个中间态');
  ok(S.requests[0].status === 'approved', '申请已 approved');
  ok(S.orders[0].voided === true, '单据真的作废了（落地执行过）');

  console.log('\n======== ② + ③ 留底在 requests 里，日志只写谁签的 ========');
  const sg = S.requests[0].signed || [];
  ok(sg.length === 1 && sg[0].name === '杨晓锋', 'signed 里记着杨晓锋这一票');
  ok(!!sg[0].at, '这一票带着时间戳');
  ok((S.requests[0].signers || []).length === 2, 'signers 全名单也还在 —— 要追责查这两样');
  const sign = String(lastLog().sign || '');
  console.log('     单据日志：' + sign);
  ok(/会签：杨晓锋/.test(sign), '日志写了是谁签的');
  ok(sign.indexOf('未签') < 0 && sign.indexOf('张浩宇') < 0,
    '日志里不点名谁没签 —— 只是来看看的领导，不该被写成失职');

  console.log('\n======== ④ 运维越权落地，同样不点名 ========');
  seed();
  id = await apply();
  r = await call('o-a', { action: 'reviewRequest', id: id, pass: true });
  ok(r.ok === true, '运维越权成功');
  const sign2 = String(lastLog().sign || '');
  console.log('     单据日志：' + sign2);
  ok(/运维 马芸超 执行/.test(sign2), '注明是运维执行的');
  ok(sign2.indexOf('未签') < 0, '不列谁没签');
  ok((S.requests[0].signers || []).length === 2, '但 signers 名单照旧留在 requests 里');

  console.log('\n======== ⑤ 驳回照旧任一即可 ========');
  seed();
  id = await apply();
  r = await call('o-b2', { action: 'reviewRequest', id: id, pass: false, note: '数不对' });
  ok(r.ok === true && S.requests[0].status === 'rejected', '张浩宇一个人就能驳回');
  ok(S.orders[0].voided !== true, '驳回后单据没被作废');

  console.log('\n======== ⑥ 名单之外的人、名单全不在岗 ========');
  seed();
  id = await apply();
  S.users.push({ _id: 'u-b3', _openid: 'o-b3', name: '新领导', role: 'boss', status: 'active' });
  r = await call('o-b3', { action: 'reviewRequest', id: id, pass: true });
  ok(r.ok === false && r.msg === '无权限或不存在', '不在名单的领导被拒：' + r.msg);   /* 2026-09-24 C7 批 E4（口径审核员）：tableGate 读单后一律「无权限或不存在」 */
  // 名单里两位都不再是 boss
  S.users.forEach(u => { if (u._id === 'u-b1' || u._id === 'u-b2') u.role = 'keeper'; });
  r = await call('o-b1', { action: 'reviewRequest', id: id, pass: true });
  ok(r.ok === false, '已不在岗的原名单成员批不动：' + r.msg);

  console.log(bad ? '\nd46 不通过：' + bad + ' 项' : '\nd46 通过');
  process.exit(bad ? 1 : 0);
})();
