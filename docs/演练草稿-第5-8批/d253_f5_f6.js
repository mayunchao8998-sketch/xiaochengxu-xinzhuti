// d253 · 第 5 批：F5 客户存货分阶段改单 / 撤单 · F6 通知单版本（演练断言-第5-8批 第 5 批；设计 09-24 草稿，给代码抄进 lab/）
// 动作名 cancelCustStock / applyCustChange / reviewCustChange / requestCustCancel / stopNotice，字段 versions / notices / rev 按规格写；代码定了别的名字就改这里
// 草稿：第 5 批还没做，现在跑会红——先红后绿
// 云会话设计 09-25 改两处（审核结论 5f 第 5、11 条）：导出在前客户撤单不自动转申请取消；闻喜库 / 客户调现场已停用、导出新版回岗位那句
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
// 动作真存在、真按业务拒——没做的功能回「未知操作」、客户 / 闻喜库按岗位整体拦的话，都不许借来空过
const real = r => r && (r.ok || !/未知操作|客户账号无权进行此操作|闻喜库账号仅可/.test(r.msg || ''));
const NO_ACCESS = '无权限或不存在';
const A = '山西测试甲钢铁有限公司', B = '山西测试乙路桥有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const job = (id, status, x) => Object.assign({ _id: id, code: 'KH-' + id, customerOpenid: 'o-g', companyKey: A, company: A, direction: 'out', status: status,
  truck: '晋测·A0001', rows: [{ spec: 'Φ20×12', pieces: 30, weight: 12 }], wenxiBills: [], logs: [], rev: 1 }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('w', 'wenxi'),
    U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' }), U('g2', 'guest', { company: B, companyKey: B, companyRole: 'owner' })];
  S.customer_stock_jobs = [job('ne', 'keeper_export'), job('ex', 'wenxi_pending', { exported: true, noticeVer: 1, notices: [{ ver: 1, status: 'active', at: new Date() }] }),
    job('op', 'wenxi_pending', { exported: true, wenxiBills: [{ ver: 1, current: true, head: ['h'] }] }), job('dn', 'completed', { ledgered: true })];
  S.customer_stock_ledger = [{ companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: 'Φ20×12', pieces: 200, weight: 80 }];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.diff_cases = [];
}
const J = id => S.customer_stock_jobs.find(j => j._id === id);
(async () => {
  console.log('\n【d253】F5 / F6');

  console.log('\nF5 分阶段改单 / 撤单');
  seed();
  as('o-g'); let r = await api.main({ action: 'qCustStockDoc', id: 'ne' });
  const acts = (r.ok && r.data && r.data.job && r.data.job.acts) || [];
  ok(acts.indexOf('cancelCustStock') >= 0 && acts.indexOf('applyCustChange') >= 0, '未导出：「更多」里有撤单、改单（' + acts.join('、') + '）');
  as('o-g'); r = await api.main({ action: 'cancelCustStock', id: 'ne', reason: '' });
  ok(real(r) && !r.ok, '撤单原因必填');
  as('o-g'); r = await api.main({ action: 'cancelCustStock', id: 'ne', reason: '计划改了' });
  ok(r.ok && J('ne').status === 'canceled', '未导出撤单：canceled');
  as('o-g'); r = await api.main({ action: 'cancelCustStock', id: 'ex', reason: '计划改了' });
  ok(real(r) && !r.ok && J('ex').status === 'wenxi_pending', '已导出：不能直接撤（只能申请取消）');
  // 审核 09-24 云端定（云会话-审核结论 5f 第 5 条）：导出在前、客户后撤——不自动转「申请取消」。系统不替客户生成取消申请，客户自己点「申请取消」、写原因
  ok(real(r) && !r.ok && !J('ex').changePending && !/cancel/.test(JSON.stringify(J('ex').versions || [])), '★ 导出在前客户点撤单：拒，不自动生成取消申请（现在 changePending=' + JSON.stringify(J('ex').changePending || null) + '）');
  as('o-g'); r = await api.main({ action: 'qCustStockDoc', id: 'ex' });
  const acts2 = (r.ok && r.data && r.data.job && r.data.job.acts) || [];
  ok(acts2.indexOf('requestCustCancel') >= 0 && acts2.indexOf('cancelCustStock') < 0, '　已导出：「更多」只出「申请取消」，不出撤单（' + acts2.join('、') + '）');
  as('o-g'); r = await api.main({ action: 'requestCustCancel', id: 'ex', reason: '' });
  ok(real(r) && !r.ok && !J('ex').changePending, '　申请取消要客户自己写原因（不写拒）');
  as('o-g'); r = await api.main({ action: 'requestCustCancel', id: 'ex', reason: '工地停工' });
  ok(r.ok && J('ex').changePending && J('ex').changePending.kind === 'cancel' && J('ex').status === 'wenxi_pending', '　客户自己点「申请取消」写原因：才有一条取消申请，主状态不动（' + ((r && r.msg) || 'ok') + '）');
  seed();
  as('o-g'); r = await api.main({ action: 'applyCustChange', id: 'ne', rows: [{ spec: 'Φ20×12', pieces: 25, weight: 10 }], reason: '少要点' });
  const v = J('ne').versions || [];
  ok(r.ok && v.length === 2 && v[0].version === 1 && v[1].version === 2, '改单追加 versions，原版保留');
  as('o-k'); r = await api.main({ action: 'reviewCustChange', id: 'ne', pass: true, seenRev: 1 });
  ok(r.ok || /版本|刚被/.test(r.msg || ''), '库管同意改单带 seenRev（过期的拒「这张单刚被客户改过」）');
  seed();
  as('o-g2'); r = await api.main({ action: 'cancelCustStock', id: 'ne', reason: 'x' });
  ok(real(r) && !r.ok && r.msg === NO_ACCESS, '越权：别家撤单「无权限或不存在」');

  console.log('\nF6 通知单版本');
  seed();
  as('o-g'); r = await api.main({ action: 'qCustStockDoc', id: 'ex' });
  const ns = (r.ok && r.data && r.data.job && r.data.job.notices) || [];
  ok(ns.length === 1 && ns[0].ver === 1 && ns[0].status === 'active', '版本表：第 1 版 active');
  as('o-g'); r = await api.main({ action: 'requestCustChange', id: 'ex', rows: [{ spec: 'Φ20×12', pieces: 25, weight: 10 }], reason: '改' });
  as('o-k'); r = await api.main({ action: 'reviewCustChange', id: 'ex', pass: true });
  ok((J('ex').notices || [])[0] && J('ex').notices[0].status === 'voiding', '同意变更：第 1 版「作废中」');
  as('o-k'); r = await api.main({ action: 'stopNotice', id: 'ex', how: '电话', who: '' });
  ok(real(r) && !r.ok, '现场已停用：「通知了谁」必填');
  as('o-k'); r = await api.main({ action: 'stopNotice', id: 'ex', how: '电话', who: '闻喜库 · 赵刚' });
  ok(r.ok && J('ex').notices[0].status === 'void', '现场已停用：第 1 版 void');
  as('o-w'); r = await api.main({ action: 'stopNotice', id: 'ex', how: '电话', who: 'x' });
  ok(r && !r.ok && J('ex').notices && J('ex').notices[0] && J('ex').notices[0].status === 'void', '越权：闻喜库不能点「现场已停用」（前提：库管那次已停用成功）');
  // 审核 09-24 云端定（5f 第 11 条）：闻喜库、客户调「现场已停用」「导出新版」——岗位整体不能做的，读单前就回岗位那句（C7 E4 定），不回「无权限或不存在」
  //   岗位句按岗位白名单总闸：客户「客户账号无权进行此操作」、闻喜库「闻喜库账号仅可…」；判据：是岗位句、且单子没被读（别家单、不存在的单回话一样）
  const ROLE_MSG = { 'o-g': /^(客户账号无权进行此操作$|你的岗位不能)/, 'o-w': /^(闻喜库账号仅可|你的岗位不能)/ };   // 两种岗位句都认（白名单总闸 / 权限表总闸）
  for (const who of ['o-g', 'o-w']) {
    for (const act of ['stopNotice', 'exportNoticeV2']) {
      seed();
      const before = JSON.stringify(J('ex'));
      as(who); const ra = await api.main({ action: act, id: 'ex', how: '电话', who: 'x', seenRev: 1 });
      as(who); const rb = await api.main({ action: act, id: 'no-such-id', how: '电话', who: 'x', seenRev: 1 });
      ok(ra && !ra.ok && ROLE_MSG[who].test(ra.msg || '') && rb && rb.msg === ra.msg && JSON.stringify(J('ex')) === before,
        '★ 越权：' + (who === 'o-g' ? '客户' : '闻喜库') + '调「' + (act === 'stopNotice' ? '现场已停用' : '导出新版') + '」回岗位那句、和查不存在的单一样、单子不动（现在：' + (ra && ra.msg) + '）');
    }
  }

  console.log(bad ? '\n❌ d253 有 ' + bad + ' 处不对' : '\n✅ d253 全部通过');
  process.exit(bad ? 1 : 0);
})();
