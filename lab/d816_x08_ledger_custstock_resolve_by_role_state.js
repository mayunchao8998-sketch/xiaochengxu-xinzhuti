// X-08（台账逐动作路径之二）：custstock × 六岗 × 各状态，从哪进／返回哪／重提链／读失败。
// 闻喜库不碰（wenxi 列只记录）。只读 resolveBiz；样本一律 FAKE_。
const { load, S, as } = require('./load');
const ST12 = require('../cloudfunctions/api/state12');
const ledger = require('./v14ledger');
const api = load('cloudfunctions/api/index.js');
const roles = ['boss', 'admin', 'keeper', 'purchase', 'sales', 'guest'];
// 2026-10-05 终版合并期望值改：custstock 页撤销、入口落单位寄存货（1a06e94c，10-04 用户定），BIZ_PARENT.cs 父页随之改 unitstock
// 问1184-02：pages/unitstock 已删，BIZ_PARENT.cs 父页改：客户→客户页，库管、运维→我的，领导→计划审批
const PARENT = { guest: '/pages/customer/index', keeper: '/pages/mine/index', boss: '/pages/planapprove/index', admin: '/pages/mine/index' };
const NOPE = '无权限或不存在';
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
function seed(docs) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwNth = null; S.__throwOn = null;
  S.users = [...roles, 'wenxi'].map(role => ({ _id: 'FAKE_USER_' + role, _openid: 'FAKE_' + role, role, status: 'active', phoneVerified: true,
    company: role === 'guest' ? 'FAKE_COMPANY' : '山西建投物资贸易有限公司', companyKey: role === 'guest' ? 'FAKE_COMPANY' : '', orgUnit: role === 'boss' ? '公司领导' : role === 'keeper' ? '贸易分公司' : '物资贸易总部' }));   // 2026-11-01 问361（登记没跟上）：本部、集采库管按问348 返修5 不看自营客户存货，夹具库管换贸易分公司，下面单列本部库管被拒
  S.customer_stock_jobs = docs; S.reqResults = []; S.oplogs = []; S.counters = []; S.diff_cases = []; S.cust_stock_applies = [];
}
const mk = (id, over) => Object.assign({ _id: id, customerOpenid: 'FAKE_guest', companyKey: 'FAKE_COMPANY', company: 'FAKE_COMPANY', direction: 'in',
  status: 'pending_approval', rows: [], logs: [], rev: 1, orgUnit: '物资贸易总部', truck: 'FAKE晋A1', createTime: new Date() }, over || {});
const call = (id) => api.main({ action: 'resolveBiz', bizType: 'cs', bizId: id });
// 谁能核权：客户本公司全态；运维／库管全态但看不到没提交完的；公司领导只看待审批入库；业务经理、物采无此资源
function sees(r, doc) {
  if (r === 'guest') return true;
  if (r === 'admin' || r === 'keeper') return doc.status !== 'applying';
  if (r === 'boss') return doc.status === 'pending_approval' && doc.direction === 'in';
  return false;
}
(async () => {
  const text = ledger.render();
  const reach = ['applying', 'pending_approval', 'keeper_export', 'wenxi_pending', 'keeper_confirm', 'completed', 'rejected', 'canceled', 'exception'];
  for (const st of reach) for (const dir of ['in', 'out']) {
    const doc = mk('FAKE_CS', { status: st, direction: dir });
    for (const r of roles) {
      seed([doc]); as('FAKE_' + r);
      const got = await call('FAKE_CS'), abs = await call('FAKE_ABSENT'), d = got.data;
      const tag = r + ' × ' + st + '/' + dir;
      ok(got.ok && Object.keys(d).sort().join(',') === 'currentId,ok,parent,reason', tag + ' 只回四键');
      if (sees(r, doc)) ok(d.ok === true && d.parent === PARENT[r] && d.currentId === 'FAKE_CS', tag + ' 可核权，返回 ' + PARENT[r]);
      else ok(d.ok === false && d.reason === NOPE && JSON.stringify(got) === JSON.stringify(abs), tag + ' 同一句拒绝，与不存在逐字同');
    }
  }
  // 台账格：十四个状态 × 六岗，父页与服务端 BIZ_PARENT 一致；无 resolver 的岗位不虚构父页
  for (const st of Object.keys(ST12.STATES)) for (const r of roles) {
    const row = text.split('\n').find(l => l.indexOf('| custstock | ' + r + ' | ' + st + ' |') === 0);
    const want = PARENT[r] || '未登记父页，必须单独验';
    ok(!!row && row.indexOf(want + '／通知→核权') > 0 && row.indexOf('返回 ' + want) > 0, '台账 custstock/' + r + '/' + st + ' 父页＝' + want);
  }
  // 重提链：旧单 id 进来，各可见岗位都落到唯一当前版本
  for (const r of ['guest', 'keeper', 'admin']) {
    seed([mk('FAKE_OLD', { status: 'rejected' }), mk('FAKE_NEW', { redoOf: 'FAKE_OLD', status: 'keeper_export' })]); as('FAKE_' + r);
    const d = (await call('FAKE_OLD')).data;
    ok(d.ok && d.currentId === 'FAKE_NEW' && d.parent === PARENT[r], r + ' 旧单进来落到重提后的当前版本 FAKE_NEW');
  }
  seed([mk('FAKE_OLD', { status: 'rejected' }), mk('FAKE_NEW', { redoOf: 'FAKE_OLD', status: 'pending_approval' })]); as('FAKE_boss');
  const bd = (await call('FAKE_OLD')).data;
  ok(bd.ok && bd.currentId === 'FAKE_NEW' && bd.parent === PARENT.boss, 'boss 旧单进来按当前待审批版本核权，返回领导审批页');
  // 读失败
  for (const r of ['guest', 'keeper', 'admin']) {
    seed([mk('FAKE_CS', { status: 'keeper_export' })]); as('FAKE_' + r);
    S.__throwNth = { col: 'customer_stock_jobs', doc: true, when: w => w._id === 'FAKE_CS' };
    const x = await call('FAKE_CS');
    ok(!x.ok && x.msg === '暂时办不了，请稍后再试', r + ' 读存货单失败＝可重试提示，不冒充无权');
  }
  // 问361 补严：本部、集采库管（consignUnitOf 非空）读自营客户存货单——与不存在的单逐字同一句拒绝
  for (const ou of ['物资贸易总部', '集采分公司']) {
    seed([mk('FAKE_CS')]); S.users.find(u => u._openid === 'FAKE_keeper').orgUnit = ou; as('FAKE_keeper');
    const g1 = await call('FAKE_CS'), a1 = await call('FAKE_ABSENT');
    ok(g1.data.ok === false && g1.data.reason === NOPE && JSON.stringify(g1) === JSON.stringify(a1), ou + ' 库管读自营客户存货单：同一句拒绝，与不存在逐字同');
  }
  seed([mk('FAKE_CS')]); as('FAKE_admin');
  const before = JSON.stringify(S.customer_stock_jobs), g = await call('FAKE_CS');
  ok(g.data.ok && JSON.stringify(S.customer_stock_jobs) === before, '核权只读，不补写存货单状态');
  if (bad) { console.log('❌ d816 有 ' + bad + ' 项失败'); process.exit(1); }
  console.log('✅ d816 全部通过');
})().catch(e => { console.error(e); process.exit(1); });
