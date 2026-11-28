// d3612 · 2026-10-24 隔离审查（问088 L416 补）：plan.prepayShort「预付不足」布尔事实只给审批的公司领导、运维。
// 漏洞原样：业务经理改单价反复 submitPlan，再读 qPlans／myPlans／qPlanDoc 的 prepayShort，可二分出客户公司可用预付；客户从 myPlans 读回同样能二分（qMyCredit 关着也漏）。
// 修法：index.js piiScrub 包装层对 fk:'plan' 出口，非 boss／admin 一律剥掉；actMyPlans 客户白名单删掉该字段；fieldreg 登记 only boss／admin。
const fs = require('fs'), path = require('path');
const sdk = require('wx-server-sdk');
const S = sdk.__STORE;
const { load: _load } = require('./load');
const apiFn = _load('cloudfunctions/api/index.js');
require('./seedstock').inject();
const CC = require('../cloudfunctions/api/custcredit.js');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
['users', 'orders', 'plans', 'prices', 'requests', 'counters', 'millstock', 'cust_credit_ledger'].forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });
let FAIL = 0;
const ok = (c, m) => { if (!c) FAIL++; console.log((c ? '  ✔ ' : '  ❌ ') + m); };
const CUST = '西安五创万鑫供应链管理有限公司', KEY = CUST.toLowerCase();
const ROWS = [{ cat: '螺纹钢', spec: 'Φ16×12000', grade: 'HRB400E', weight: 10, quotePrice: 3100 }];
const NEED = 3100000;
function login(role, extra) { S.users.length = 0; S.users.push(Object.assign({ _id: 'u' + role, _openid: 'lab', name: role === 'boss' ? '马超' : '张经理', role: role, status: 'active', orgUnit: ['sales', 'keeper', 'purchase'].indexOf(role) >= 0 ? '贸易分公司' : undefined }, extra || {})); sdk.__setOpenid('lab'); }
function ledger(amountFen) { S.cust_credit_ledger.length = 0; if (amountFen) S.cust_credit_ledger.push({ _id: 'cc1', companyKey: KEY, kind: 'deposit', amountFen: amountFen, date: '2026-10-20', refCode: '', reverseOf: '', idemKey: 'k1' }); }
const has = o => !!o && Object.prototype.hasOwnProperty.call(o, 'prepayShort');
const deep = x => JSON.stringify(x || null).indexOf('prepayShort') >= 0;
(async () => {
  CC.FLAGS = Object.freeze(Object.assign({}, CC.FLAGS, { blockPrepay: false }));
  ledger(NEED - 1);
  login('sales');
  const r = await apiFn.main({ action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', rows: ROWS, delivery: 'self', customerName: CUST, schemeCode: 'L416-NL1' });
  ok(r.ok, '业务经理提交（不拦）');
  const pid = r.data.id, P = S.plans.find(p => p._id === pid);
  ok(P && P.prepayShort === true, '库里照记事实 prepayShort=true（事实不丢，只是不下发）');
  console.log('══ ① 业务经理三个读口都拿不到 ══');
  let q = await apiFn.main({ action: 'qPlanDoc', id: pid });
  ok(q.ok && q.data && q.data.plan && !has(q.data.plan), 'qPlanDoc 不带 prepayShort');
  for (const st of ['pending', 'submitted', undefined]) { q = await apiFn.main({ action: 'qPlans', status: st }); ok(!deep(q.data), 'qPlans(' + st + ') 不带 prepayShort'); }
  q = await apiFn.main({ action: 'myPlans' }); ok(!deep(q.data), 'myPlans（内部业务经理）不带 prepayShort');
  console.log('══ ② 其他内部岗位（库管、物采）也拿不到 ══');
  for (const role of ['keeper', 'purchase']) { login(role); q = await apiFn.main({ action: 'qPlanDoc', id: pid }); ok(!deep(q.data), role + ' qPlanDoc 不带'); q = await apiFn.main({ action: 'qPlans', status: 'pending' }); ok(!deep(q.data), role + ' qPlans 不带'); }
  console.log('══ ③ 客户自己提、自己读也拿不到 ══');
  login('guest', { orgUnit: '贸易分公司', company: CUST, companyKey: KEY, companyRole: 'owner' });
  const gr = await apiFn.main({ action: 'submitPlan', projectName: '演练项目', address: '山西省运城市闻喜县', rows: ROWS, delivery: 'self', salesManager: '张经理', schemeCode: 'L416-NL2' });
  ok(gr.ok && S.plans.find(p => p._id === gr.data.id).prepayShort === true, '客户提交：库里有事实');
  q = await apiFn.main({ action: 'myPlans' }); ok(q.ok && Array.isArray(q.data) && q.data.length > 0 && !deep(q.data), '客户 myPlans 不带 prepayShort');
  q = await apiFn.main({ action: 'qPlanDoc', id: gr.data.id }); ok(!deep(q.data), '客户 qPlanDoc 不带 prepayShort');
  console.log('══ ④ 公司领导、运维审批时照看 ══');
  for (const role of ['boss', 'admin']) {
    login(role);
    q = await apiFn.main({ action: 'qPlanDoc', id: pid }); ok(q.ok && q.data.plan && q.data.plan.prepayShort === true, role + ' qPlanDoc 带 prepayShort=true');
    q = await apiFn.main({ action: 'qPlans', status: 'pending' }); const it = (q.data || []).find(p => p._id === pid); ok(it ? it.prepayShort === true : deep(q.data), role + ' 待审列表带 prepayShort');
  }
  console.log('══ ⑤ 静态与撤修反证 ══');
  const idx = R('cloudfunctions/api/index.js'), fr = R('cloudfunctions/api/fieldreg.js');
  const wrap = idx.split('\n').find(l => /PII\.piiScrub = function/.test(l)) || '';
  ok(/fk === 'plan'[^\n]*prepayShort[^\n]*me\.role === 'boss' \|\| me\.role === 'admin'[^\n]*delete send\.prepayShort/.test(wrap), '包装层：plan 出口非 boss／admin 剥掉 prepayShort');
  const myp = idx.slice(idx.indexOf('async function actMyPlans'), idx.indexOf('async function actMyPlans') + 12000);
  ok(myp.length > 100 && !/prepayShort: p\.prepayShort/.test(myp), '客户 myPlans 白名单不含 prepayShort');
  ok(/prepayShort: \{ c: 'D', only: \['admin', 'boss'\] \}/.test(fr), 'fieldreg 登记 only admin／boss');
  // 反证：撤掉包装层剥离，业务经理读回就带 prepayShort
  const bad = wrap.replace(/if \(fk === 'plan'[\s\S]*?delete send\.prepayShort; \}/, '');
  ok(bad !== wrap && !/delete send\.prepayShort/.test(bad), '反证：撤修后包装层不再剥（判据能抓到撤修）');
  console.log(FAIL ? '❌ d3612 有 ' + FAIL + ' 项红' : '✅ d3612 全部通过');
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
