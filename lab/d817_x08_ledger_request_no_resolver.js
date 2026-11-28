// X-08（台账逐动作路径之三）：request（改单／作废／资料申请）× 六岗 × 四种申请状态。
// 现状：resolveBiz 没有 request 的 resolver，任何岗位、任何状态都只得到与不存在逐字相同的拒绝；台账只给 boss/admin 写 /pages/approve/index，
// 其余岗位写「未登记父页，必须单独验」。本演练把这个现状钉死并登记为缺口，不改业务代码。闻喜库不碰。
// 2026-10-05 终版合并期望值改：wyi-a 3ccff754（乙组 E10）给 resolveBiz 补了 request 落点（BIZ_PARENT.request，读权同 actListRequests：
// 领导按单位、运维、其余只认本人的），缺口已补；本演练改钉新口径——看得见的回父页，看不见的与不存在逐字同。
const { load, S, as } = require('./load');
const ST12 = require('../cloudfunctions/api/state12');
const ledger = require('./v14ledger');
const api = load('cloudfunctions/api/index.js');
const roles = ['boss', 'admin', 'keeper', 'purchase', 'sales', 'guest'];
const NOPE = '无权限或不存在';
const PARENT = { boss: '/pages/approve/index', admin: '/pages/approve/index', guest: '/pages/myplan/index', sales: '/pages/mine/index', keeper: '/pages/mine/index', purchase: '/pages/mine/index' };
const SEES = { boss: 1, admin: 1, sales: 1 };   // sales 是样本申请人（_openid）
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
function seed(doc) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [...roles, 'wenxi'].map(role => ({ _id: 'FAKE_USER_' + role, _openid: 'FAKE_' + role, role, status: 'active', phoneVerified: true,
    company: role === 'guest' ? 'FAKE_COMPANY' : '山西建投物资贸易有限公司', companyKey: role === 'guest' ? 'FAKE_COMPANY' : '', orgUnit: role === 'boss' ? '公司领导' : '物资贸易总部' }));
  S.requests = [doc]; S.orders = []; S.plans = []; S.customer_stock_jobs = []; S.reqResults = []; S.oplogs = []; S.counters = [];
}
const call = (type, id) => api.main({ action: 'resolveBiz', bizType: type, bizId: id });
(async () => {
  const text = ledger.render();
  const states = { pending: 'pending_approval', approved: 'completed', rejected: 'rejected', canceled: 'canceled' };
  for (const st of Object.keys(states)) {
    const doc = { _id: 'FAKE_REQ', status: st, type: 'void', bizId: 'FAKE_ORDER', applicantOpenid: 'FAKE_sales', _openid: 'FAKE_sales', logs: [], rev: 1 };
    ok(ST12.of('request', doc).code === states[st], '样本落在统一状态 ' + states[st]);
    for (const r of roles) {
      seed(doc); as('FAKE_' + r);
      const got = await call('request', 'FAKE_REQ'), abs = await call('request', 'FAKE_ABSENT');
      if (SEES[r]) ok(got.ok && got.data.ok === true && got.data.currentId === 'FAKE_REQ' && got.data.parent === PARENT[r], r + ' × ' + states[st] + ' request 可核权，返回 ' + PARENT[r]);
      else ok(got.ok && got.data.ok === false && got.data.reason === NOPE && got.data.currentId === '' && JSON.stringify(got) === JSON.stringify(abs),
        r + ' × ' + states[st] + ' request 看不见：与不存在逐字同');
      const row = text.split('\n').find(l => l.indexOf('| request | ' + r + ' | ' + states[st] + ' |') === 0);
      const want = PARENT[r];
      ok(!!row && row.indexOf(want + '／通知→核权') > 0, '台账 request/' + r + '/' + states[st] + ' 写「' + want + '」');
    }
  }
  // 对照：同一份样本换成有 resolver 的类型，是否同样拒绝由 d815/d816 另管；这里只确认 request 的拒绝不是类型名拼错造成
  seed({ _id: 'FAKE_REQ', status: 'pending' }); as('FAKE_boss');
  const typo = await call('requests', 'FAKE_REQ'), real = await call('request', 'FAKE_REQ');
  ok(real.data.ok === true && typo.data.ok === false && JSON.stringify(typo) !== JSON.stringify(real), 'request 已登记（未知类型 requests 仍拒绝）');
  if (bad) { console.log('❌ d817 有 ' + bad + ' 项失败'); process.exit(1); }
  console.log('✅ d817 全部通过');
})().catch(e => { console.error(e); process.exit(1); });
