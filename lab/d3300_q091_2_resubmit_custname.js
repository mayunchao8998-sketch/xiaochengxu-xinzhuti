// d3300 · 问091-2：计划被退回到业务经理，改了客户名称重提，必须落库成新名（原来 actResubmitPlan 只写货物行，新名被丢）
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  \u2705 ' : '  \u274c ') + m); if (!c) bad++; };
const OLD = '山西旧名钢铁有限公司', NEW = '山西新名建设有限公司', SP = '\u03a612\u00d79000';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const say = r => (r && (r.ok ? 'ok' : r.msg)) || '无回话';
const rows = [{ cat: '螺纹钢', spec: SP, pieces: 3, weight: 1.2, quotePrice: 3300 }];
function seed(x) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('s', 'sales'), U('g', 'guest', { company: OLD, companyKey: OLD, companyRole: 'owner' })];
  ['orders', 'plans', 'requests', 'counters', 'oplogs', 'reqResults', 'diff_cases'].forEach(c => { S[c] = []; });
  S.plans.push(Object.assign({ _id: 'PR', schemeCode: 'JH-R', status: 'rejected', mode: 'direct', _openid: 'o-s', companyKey: '#internal', customerName: OLD, salesOpenid: 'o-s',
    salesManager: '人s', rows: [{ cat: '螺纹钢', spec: SP, pieces: 2, weight: 0.8, quotePrice: 3300 }], totalWeight: 0.8, delivery: 'self', region: '', freight: 0, reviewNote: '改客户', rev: 2, logs: [] }, x || {}));
}
const P = () => S.plans.find(p => p._id === 'PR') || {};
(async () => {
  console.log('\n【d3300】问091-2 退回后改客户名称重提');
  seed(); as('o-s');
  let r = await api.main({ action: 'resubmitPlan', planId: 'PR', rows: rows, customerName: '  ' + NEW + ' ' });
  ok(r.ok && P().customerName === NEW && P().status === 'pending', '\u2605 业务经理改客户名称重提：库里是新名、状态回待审批（' + say(r) + '，' + P().customerName + '）');
  ok(/客户名称/.test(JSON.stringify(P().logs || [])) && JSON.stringify(P().logs).indexOf(NEW) >= 0, '日志记了旧名改为新名');
  seed(); as('o-s');
  r = await api.main({ action: 'resubmitPlan', planId: 'PR', rows: rows, customerName: OLD });
  ok(r.ok && P().customerName === OLD && !/客户名称/.test(JSON.stringify(P().logs || [])), '名字没改：照旧，不记改名');
  seed(); as('o-s');
  r = await api.main({ action: 'resubmitPlan', planId: 'PR', rows: rows });
  ok(r.ok && P().customerName === OLD, '老页面不带客户名称：不动');
  seed(); as('o-s');
  r = await api.main({ action: 'resubmitPlan', planId: 'PR', rows: rows, customerName: '   ' });
  ok(r.ok && P().customerName === OLD, '带的是空白：不清空');
  seed({ companyKey: OLD, _openid: 'o-g', salesOpenid: 'o-s' }); as('o-g');
  r = await api.main({ action: 'resubmitPlan', planId: 'PR', rows: rows, customerName: NEW });
  ok(r.ok && P().customerName === OLD && P().status === 'customer_submitted', '客户自己重提不许改公司全称（归属钥匙）：仍是旧名（' + say(r) + '）');
  seed({ _openid: 'o-x' }); S.users.push(U('a2', 'admin', { _openid: 'o-a2' })); as('o-a2');
  r = await api.main({ action: 'resubmitPlan', planId: 'PR', rows: rows, customerName: NEW });
  ok(r.ok && P().customerName === NEW, '运维代改重提同样落新名（' + say(r) + '）');
  console.log(bad ? '\u274c d3300 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '\u2705 d3300 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
