// -*- coding: utf-8 -*-
// d7205 · 问1004 reviewCustRetake 跨账：客户存货重传申请只有自营库管（和运维）处理得了，集采、本部库管同「不存在」（正向对照＋撤修反证见 d7205_mut.js）
const path = require('path');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司', SP = 'Φ20×12', TR = '晋测·A0001';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('k', 'keeper', { name: '李建军' }), U('kj', 'keeper', { orgUnit: '集采分公司' }), U('kh', 'keeper', { orgUnit: '物资贸易总部' }), U('w', 'wenxi', { name: '闻喜甲' }),
    U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  S.customer_stock_jobs = [{ _id: 'cs1', code: 'KH-T-01', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'keeper_confirm', exported: true, exportTime: new Date(), truck: TR,
    rows: [{ spec: SP, pieces: 64, weight: 25.6 }], actualRows: [{ spec: SP, pieces: 62, weight: 24.8 }], wenxiBills: [{ ver: 1, current: true, truck: TR, bill: ['b1'], stamp: ['s1'], head: ['h1'], tail: ['t1'], rows: [{ spec: SP, pieces: 62, weight: 24.8 }], by: '闻喜库', byOpenid: 'o-w', at: new Date() }],
    retakes: [{ truck: TR, status: 'pending', reason: '车尾糊了', groups: ['tail'], by: '闻喜甲', at: new Date() }], logs: [], rev: 3 }];
  S.customer_stock_ledger = [];
  ['orders', 'plans', 'requests', 'counters', 'oplogs', 'reqResults', 'diff_cases'].forEach(c => { S[c] = []; });
}
const quiet = async (who, ev) => { const lg = console.log; console.log = () => {}; try { as(who); return await api.main(ev); } finally { console.log = lg; } };
(async () => {
  console.log('\n【d7205】问1004 reviewCustRetake 跨账');
  seed(); const fake = await quiet('o-kj', { action: 'reviewRetake', id: 'cs_csQQQ', truck: TR, agree: true, groups: ['tail'] });
  for (const w of ['o-kj', 'o-kh']) {
    seed(); const r = await quiet(w, { action: 'reviewRetake', id: 'cs_cs1', truck: TR, agree: true, groups: ['tail'] });
    ok(!r.ok && JSON.stringify(r) === JSON.stringify(fake), w + ' 处理自营客户存货重传：回包与不存在的单逐字节相同（实 ' + JSON.stringify(r).slice(0, 60) + '）');
    ok(S.customer_stock_jobs[0].retakes[0].status === 'pending' && S.customer_stock_jobs[0].status === 'keeper_confirm', w + ' 被拒后申请与状态原样');
  }
  seed(); const r = await quiet('o-k', { action: 'reviewRetake', id: 'cs_cs1', truck: TR, agree: true, groups: ['tail'] });
  ok(r.ok && S.customer_stock_jobs[0].retakes[0].status === 'agreed', '正向：自营库管同意重拍照常办得成（' + (r.msg || 'ok') + '）');
  seed(); const r2 = await quiet('o-a', { action: 'reviewRetake', id: 'cs_cs1', truck: TR, agree: true, groups: ['tail'] });
  ok(r2.ok, '正向：运维照常办得成（' + (r2.msg || 'ok') + '）');
  console.log(bad ? 'd7205 未通过：' + bad + ' 项失败，' + (n - bad) + ' 项通过' : 'd7205 全部通过：' + n + ' 项');
  process.exit(bad ? 1 : 0);
})();
