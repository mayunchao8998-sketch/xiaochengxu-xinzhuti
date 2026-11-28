// -*- coding: utf-8 -*-
// d4005 · 问349（用户令）：运维全部功能可用。提单人自批、领导席位受理批准（extconsign.planGate）这类「防自审」闸对 admin 放开，其他岗位仍拦；
// 代办只记不拦（日志「运维代办」）。反证：把 admin 闸改回关闭，本演练必须变红。
const sdk = require('wx-server-sdk');
const S = sdk.__STORE;
const { load } = require('./load');
require('./seedstock').inject();
['users', 'orders', 'plans', 'prices', 'requests', 'counters', 'millstock'].forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });
const API = 'cloudfunctions/api/index.js';
const ROWS = [{ cat: '螺纹钢', spec: 'Φ16×12000', grade: 'HRB400E', weight: 10, quotePrice: 3100 }];
let FAIL = 0;
const ok = (c, m) => { if (!c) FAIL++; console.log((c ? '  ✔ ' : '  ❌ ') + m); };

async function run(apiFn, tag) {
  const res = {};
  for (const role of ['admin', 'boss', 'sales']) {
    S.users.length = 0; S.plans.length = 0;
    S.users.push({ _id: 'u1', _openid: 'same', name: '同一人', role: 'sales', status: 'active' });
    sdk.__setOpenid('same');
    const sub = await apiFn.main({ action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', rows: ROWS, delivery: 'self', customerName: '西安五创万鑫供应链管理有限公司', schemeCode: 'Q349-' + role });
    if (!sub.ok) { res[role] = { sub: sub.msg }; continue; }
    S.users.length = 0;
    S.users.push({ _id: 'u1', _openid: 'same', name: '同一人', role, status: 'active' });
    sdk.__setOpenid('same');
    res[role] = await apiFn.main({ action: 'reviewPlan', id: sub.data.id, pass: true });
  }
  return res;
}

(async () => {
  console.log('══ ① 提单人自批：admin 放行，boss／sales 仍拦 ══');
  const r = await run(load(API), 'main');
  ok(r.admin && r.admin.ok, '运维自己提的计划自己批：放行');
  ok(r.boss && !r.boss.ok && /不能审批自己/.test(r.boss.msg || ''), '领导同一人自批：仍拦（' + (r.boss && r.boss.msg) + '）');
  ok(r.sales && !r.sales.ok, '业务经理自批：仍拦');

  console.log('══ ② 反证：把 admin 闸改回关闭，必须变红 ══');
  const bad = await run(load(API, { replace: [{ from: "const adminSelf = !internal && !viaExt && selfSubmitted(me, plan) && (me.role === 'admin' || !!me.__proxyAdmin);", to: 'const adminSelf = false;' }] }), 'bad');
  ok(!(bad.admin && bad.admin.ok), '反证：闸改回后运维自批被拦（演练能红）');

  console.log('══ ③ 代办只记不拦（源码）══');
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'cloudfunctions/api/extconsign.js'), 'utf8');
  ok(/const adm = me\.role === 'admin'/.test(src) && /proxy: adm/.test(src), 'planGate：admin 放行并回传 proxy 标记');
  const idx = require('fs').readFileSync(require('path').join(__dirname, '..', API), 'utf8');
  ok(/运维代办（外部领导受理批准）[\s\S]*运维代办（外部领导受理驳回）/.test(idx), '受理批准写「运维代办」日志');

  console.log(FAIL ? '\n❌ 失败 ' + FAIL : '\n✓ 全过');
  process.exit(FAIL ? 1 : 0);
})();
