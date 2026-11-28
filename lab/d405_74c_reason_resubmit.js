// d405 · 2026-09-27 代码：第 74c 条（审查员查出、审核自核）
// 74c-1 C4 漏的客户出口：客户存货单退回原因（custGuestJob.reviewNote）、本人补资料驳回原因（myProfileReq）、本人账号上的驳回原因（me 的 rejectNote / lastRejectNote）都过 maskText
// 74c-2 改后重提：页面让改提货方式 / 交货地区，服务端同 updateMyPlan 口径接收（地区、运费只在我方送货时存）；不带 delivery 的不动
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
// 反证：D405_UNDO=1 把改后重提那行换回问894 之前的 Math.max(0, …)，「运费带符号」必须变红
const FR_NOW = "freight: e.delivery === 'ship' ? Number(e.freight || 0) : 0 }),";
const api = process.env.D405_UNDO === '1'
  ? load('cloudfunctions/api/index.js', { replace: [{ from: FR_NOW, to: "freight: e.delivery === 'ship' ? Math.max(0, Number(e.freight || 0)) : 0 }),", }] })
  : load('cloudfunctions/api/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司', SP = 'Φ12×9000';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const NOTE = '找库管 电话13812345678 再核一下';
const leak = x => /13812345678/.test(JSON.stringify(x || {}));
const say = r => (r && (r.ok ? 'ok' : r.msg)) || '无回话';
function base() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('k', 'keeper'), U('s', 'sales'), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  ['orders', 'plans', 'requests', 'counters', 'oplogs', 'reqResults', 'diff_cases', 'customer_stock_jobs', 'customer_stock_ledger'].forEach(c => { S[c] = []; });
}
const P = id => S.plans.find(p => p._id === id) || {};
(async () => {
  console.log('\n【d405】74c 客户出口打码 · 改后重提收提货方式');

  console.log('\n74c-1 客户看得到的退回 / 驳回原因');
  base();
  S.customer_stock_jobs.push({ _id: 'J1', code: 'KC-CK0927-01-1', direction: 'out', status: 'rejected', reviewNote: NOTE, customerOpenid: 'o-g', customerName: A, company: A, companyKey: A,
    truck: '晋测·A0001', rows: [{ spec: SP, pieces: 26, weight: 10 }], actualRows: [], wenxiBills: [], logs: [], rev: 1 });
  as('o-g'); let r = await api.main({ action: 'qCustStockDoc', id: 'J1' });
  ok(r.ok && !leak(r.data) && /138\*{4}5678/.test(JSON.stringify(r.data)), '★ 74c-1a 客户存货单被退回：客户详情里的退回原因打码（' + say(r) + '）');
  base();
  S.users[3] = U('g', 'guest', { company: '' });
  S.requests.push({ _id: 'RQ1', kind: 'profile', type: 'org', _openid: 'o-g', status: 'rejected', reviewNote: NOTE, reviewTime: new Date(), diffs: [] });
  as('o-g'); r = await api.main({ action: 'myProfileReq' });
  ok(r.ok && r.data.rejected && !leak(r.data) && /再核一下/.test(r.data.rejected.reviewNote), '★ 74c-1b 补资料被驳回：驳回原因打码、原因还在（' + say(r) + '）');
  base();
  Object.assign(S.users[3], { rejectNote: NOTE, lastRejectNote: NOTE });
  as('o-g'); r = await api.main({ action: 'me' });
  const me = r.ok && r.data && (r.data.user || r.data);
  ok(!!me && !leak(me) && /再核一下/.test(String(me.rejectNote || '')) && /再核一下/.test(String(me.lastRejectNote || '')), '★ 74c-1c 本人账号上的驳回原因（加入公司 / 注册被拒）打码');

  console.log('\n74c-2 改后重提收提货方式 / 交货地区');
  const seedP = x => {
    base();
    S.plans.push(Object.assign({ _id: 'PR', schemeCode: 'JH-R', status: 'rejected', mode: 'direct', _openid: 'o-g', companyKey: A, customerName: A, salesOpenid: 'o-s',
      rows: [{ cat: '螺纹钢', spec: SP, pieces: 2, weight: 0.8, quotePrice: 3300 }], totalWeight: 0.8, delivery: 'self', region: '', freight: 0, reviewNote: '量改一下', rev: 2, logs: [] }, x || {}));
  };
  const rows = [{ cat: '螺纹钢', spec: SP, pieces: 3, weight: 1.2, quotePrice: 3300 }];
  seedP();
  as('o-g'); r = await api.main({ action: 'resubmitPlan', planId: 'PR', rows: rows, delivery: 'ship', region: '运城', freight: 30 });
  ok(r.ok && P('PR').delivery === 'ship' && P('PR').region === '运城' && P('PR').freight === 30 && P('PR').status === 'customer_submitted', '★ 74c-2a 自提改成我方送货 + 运城：重提后照存（' + say(r) + '，' + P('PR').delivery + ' / ' + P('PR').region + ' / ' + P('PR').freight + '）');
  seedP({ delivery: 'ship', region: '运城', freight: 30 });
  as('o-g'); r = await api.main({ action: 'resubmitPlan', planId: 'PR', rows: rows, delivery: 'self', region: '运城', freight: 30 });
  ok(r.ok && P('PR').delivery === 'self' && P('PR').region === '' && P('PR').freight === 0, '★ 74c-2b 我方送货改回自提：地区、运费清掉（同 updateMyPlan，只在送货时存）');
  seedP({ delivery: 'ship', region: '运城', freight: 30 });
  as('o-g'); r = await api.main({ action: 'resubmitPlan', planId: 'PR', rows: rows, delivery: 'ship', region: '运城', freight: -50 });
  ok(r.ok && P('PR').freight === -50, '74c-2c 运费负数带符号照存（问894 有意去掉 Math.max(0)，运费可为负）');
  seedP({ delivery: 'ship', region: '运城', freight: 30 });
  as('o-g'); r = await api.main({ action: 'resubmitPlan', planId: 'PR', rows: rows, delivery: 'ship', region: '运城', freight: 'abc' });
  ok(r.ok && !(Number.isFinite(P('PR').freight) && P('PR').freight !== 0) , '74c-2c2 运费非数字：存不成有效数（源码现状 Number("abc") 为 NaN 入库，不是 0；转 0 待另号）');
  seedP({ delivery: 'ship', region: '运城', freight: 30 });
  as('o-g'); r = await api.main({ action: 'resubmitPlan', planId: 'PR', rows: rows });
  ok(r.ok && P('PR').delivery === 'ship' && P('PR').region === '运城' && P('PR').freight === 30, '74c-2d 不带提货方式的（老版本页面）：三项照旧不动');
  seedP({ delivery: 'ship', region: '运城', freight: 30, payMode: 'prepay', channel: 'external', projectName: '原项目' });
  as('o-g'); r = await api.main({ action: 'resubmitPlan', planId: 'PR', rows: rows, delivery: 'ship', region: '临汾', freight: 20, payMode: 'credit', channel: 'internal', projectName: '改掉' });
  ok(r.ok && P('PR').region === '临汾' && P('PR').payMode === 'prepay' && P('PR').channel === 'external' && P('PR').projectName === '原项目', '74c-2e 只收这三项，别的字段不扩（回款方式、去向、项目不动）');
  as('o-g'); r = await api.main({ action: 'myPlans' });
  const g = r.ok && (r.data || []).find(p => p._id === 'PR');
  ok(!!g && g.freight === undefined && g.region === '临汾', '74c-2f 客户白名单不变：重提后（待业务经理确认）给地区、不给运费');

  if (process.env.D405_UNDO !== '1') {
    const cp = require('child_process').spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D405_UNDO: '1' }), encoding: 'utf8', timeout: 120000 });
    ok(cp.status === 1 && /74c-2c 运费负数带符号/.test((cp.stdout || '').split('\n').filter(l => /❌/.test(l)).join('\n')), '反证：撤掉带符号（换回 Math.max(0)）→ 74c-2c 必须变红（子进程退出码 ' + cp.status + '）');
  }
  console.log(bad ? '❌ d405 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d405 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
