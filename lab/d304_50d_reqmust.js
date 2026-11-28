// d304 · 2026-09-25 本机代码：审核 5ad / 5as 第 50d 条（Codex 第九轮第 1 项）——新前端钱、库存类写动作不带 reqId 一律拒
// REQ_MUST 每个动作一条显式 reqId: undefined 的裸发（新前端 _fv:2），断言被拒、库不动；旧前端（没有 _fv）不挂这道；前端拿不到编号不裸发
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SRC = fs.readFileSync(path.join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
const MUST = ((/\nconst REQ_MUST = \[([^\]]*)\]/.exec(SRC) || [])[1] || '').match(/'(\w+)'/g).map(x => x.slice(1, -1));
// 2026-10-05 终版合并期望值改：源码紧跟数组用 REQ_MUST.splice(REQ_MUST.indexOf('x'), 1) 摘掉已删动作（wa16 ee67d117 C21 删 reviewDiff），这里照源码一并摘掉
SRC.replace(/\nREQ_MUST\.splice\(REQ_MUST\.indexOf\('(\w+)'\), 1\)/g, (m, a) => { const i = MUST.indexOf(a); if (i >= 0) MUST.splice(i, 1); return m; });
const MSG = '这次提交缺编号，请重新提交';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const A = '山西测试甲钢铁有限公司';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('k', 'keeper'), U('bt', 'boss', { orgUnit: '公司领导' }), U('s', 'sales', { orgUnit: '电商分公司' }), U('p', 'purchase'), U('w', 'wenxi'),
    U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  ['orders', 'plans', 'requests', 'customer_stock_jobs', 'customer_stock_ledger', 'diff_cases', 'counters', 'oplogs', 'reqResults'].forEach(c => { S[c] = []; });
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1000000, fundBatches: [] }];
}
const snap = () => JSON.stringify(['orders', 'customer_stock_jobs', 'customer_stock_ledger', 'diff_cases', 'millstock', 'reqResults'].map(c => S[c]));

(async () => {
  console.log('\n【d304】50d 钱、库存类写动作裸发一律拒');
  ok(MUST.length >= 60 && MUST.indexOf('addFundBatch') >= 0 && MUST.indexOf('confirmCustStock') >= 0 && MUST.indexOf('keeperConfirmBill') >= 0 && MUST.indexOf('qDiffCase') < 0, 'REQ_MUST 读得到（' + MUST.length + ' 个），读类不在里面');
  const miss = [];
  for (const act of MUST) {
    let hit = false, changed = false;
    for (const who of ['o-a', 'o-k', 'o-bt', 'o-g', 'o-s', 'o-w', 'o-p']) {
      seed(); const s0 = snap();
      as(who); const r = await api.main({ action: act, reqId: undefined, id: 'x', planId: 'x', orderId: 'x' });
      if (!r.ok && r.msg === MSG) { hit = true; changed = snap() !== s0; break; }
    }
    if (!hit || changed) miss.push(act + (changed ? '（库动了）' : ''));
  }
  ok(!miss.length, '★ 50d-1 REQ_MUST ' + MUST.length + ' 个动作逐个裸发（reqId: undefined、新前端）：都回「' + MSG + '」、库不动' + (miss.length ? '（没拒：' + miss.join('、') + '）' : ''));
  seed();
  as('o-bt'); let r = await api.main({ action: 'addFundBatch', reqId: undefined, date: '2026-09-25', amount: 100 });
  ok(!r.ok && r.msg === MSG && S.millstock[0].fundBatches.length === 0, '50d-2 预付裸发：拒，不入账');
  as('o-bt'); r = await api.main({ action: 'addFundBatch', reqId: undefined, _fv: undefined, date: '2026-09-25', amount: 100 });
  // 2026-09-25 审核 5bf 58c ③ 照实改：新门槛开关关着——旧前端照旧往下办；开着——回「请更新小程序后再试」
  seed(); S.switches = [{ _id: 'newGate', open: true }];
  as('o-bt'); const r3 = await api.main({ action: 'addFundBatch', reqId: undefined, _fv: undefined, date: '2026-09-25', amount: 100 });
  S.switches = [];
  ok(r.msg !== MSG && r3.msg === '请更新小程序后再试' && S.millstock[0].fundBatches.length === 0, '50d-3 旧前端（没有 _fv）：开关关着不挂这道；开关开着回「请更新小程序后再试」、不入账（' + (r.msg || 'ok') + ' / ' + r3.msg + '）');
  seed(); as('o-bt'); r = await api.main({ action: 'addFundBatch', date: '2026-09-25', amount: 100 });
  ok(r.ok && S.millstock[0].fundBatches.some(b => b.amount === 100), '50d-4 带编号的照常办（记上这笔 100）');
  const FE = fs.readFileSync(path.join(__dirname, '../miniprogram/utils/api.js'), 'utf8');
  ok(/id \? call_\(action, Object\.assign\(\{\}, data \|\| \{\}, \{ reqId: id \}\), id\) : Promise\.reject/.test(FE) && !/if \(!nid\) return call_\(/.test(FE), '50d-5 前端：拿不到编号不裸发');

  console.log(bad ? '\n❌ d304 有 ' + bad + ' 处不对' : '\n✅ d304 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
