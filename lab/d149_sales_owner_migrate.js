// d149 · 业务经理老单只按账号认 + 一次性迁移（2026-09-23 待办 0.9，用户定 D3）
// 真调 api / export / ai / 迁移云函数看返回，不搜源码。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ex = load('cloudfunctions/export/index.js');
const mig = load('cloudfunctions/migrateSalesOwner0923/index.js');
const aiData = load('cloudfunctions/ai/data.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const O = id => S.orders.find(o => o._id === id);

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u1', _openid: 'o-yang', name: '杨晓锋', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'u2', _openid: 'o-wang1', name: '王重名', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'u3', _openid: 'o-wang2', name: '王重名', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'u4', _openid: 'o-li', name: '李离职', role: 'sales', status: 'disabled', phoneVerified: true },
    { _id: 'u5', _openid: '', oldOpenid: 'old-zhao', name: '赵搬家', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'u6', _openid: 'o-boss', name: '领导', role: 'boss', status: 'active', phoneVerified: true },
    // 2026-09-23 审核收紧：同名一在职一离职 → 不补（老单可能是离职那个做的）
    { _id: 'u7', _openid: 'o-sun1', name: '孙同名', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'u8', _openid: 'o-sun2', name: '孙同名', role: 'sales', status: 'disabled', phoneVerified: true }
  ];
  const base = { mode: 'out', voided: false, date: '2026-09-01', party: '客户', items: [{ spec: 'Φ12×9000', weight: 1, salePrice: 3000 }], totalWeight: 1 };
  S.orders = [
    Object.assign({ _id: 'a', code: 'SJTH-202609-001', salesManager: '杨晓锋' }, base),
    Object.assign({ _id: 'b', code: 'SJTH-202609-002', salesManager: ' 杨晓锋 ' }, base),
    Object.assign({ _id: 'c', code: 'SJTH-202609-003', salesManager: '王重名' }, base),
    Object.assign({ _id: 'd', code: 'SJTH-202609-004', salesManager: '李离职' }, base),
    Object.assign({ _id: 'e', code: 'SJTH-202609-005', salesManager: '查无此人' }, base),
    Object.assign({ _id: 'f', code: 'SJTH-202609-006', salesManager: '赵搬家' }, base),
    Object.assign({ _id: 'g', code: 'SJTH-202609-007', salesManager: '杨晓锋', salesOpenid: 'o-wang1' }, base),
    Object.assign({ _id: 'h', code: 'SJTH-202609-008', salesManager: '孙同名' }, base)
  ];
  S.plans = [{ _id: 'p1', schemeCode: 'P-1', salesManager: '杨晓锋', status: 'approved', rows: [] }];
  S.counters = []; S.requests = []; S.prices = []; S.oplogs = [];
}

(async function () {
  console.log('\n【d149】业务经理只按账号认单 + 老单迁移');

  console.log('\n① 名字对上、没有账号归属：看不到、改不了、导不出、AI 不算他的');
  seed();
  as('o-yang');
  let r = await call('o-yang', { action: 'qOrderDoc', id: 'a' });
  ok(!r.ok || !(r.data && r.data.order), '只有名字的老单：业务经理读不到详情' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-yang', { action: 'fixOrderRows', id: 'a', rows: [] });
  ok(!r.ok, '只有名字的老单：业务经理改不了：' + (r.msg || ''));
  as('o-yang');
  r = await ex.main({ type: 'salebill', orderId: 'a' });
  ok(!r.ok && r.msg === '无权限或不存在', '只有名字的老单：导不出：' + (r.msg || '')); /* 2026-09-24 C7 批 E4 对齐：无权与不存在一律「无权限或不存在」（NOT_YOURS / NOT_UNIT 已撤） */
  const mine = await aiData.scopedOrders({ _openid: 'o-yang', role: 'sales', name: '杨晓锋' });
  ok(Array.isArray(mine) && !mine.some(o => o._id === 'a'), 'AI 取数不按名字认（杨晓锋拿到 ' + (mine || []).length + ' 条）');
  const mineW = await aiData.scopedOrders({ _openid: 'o-wang1', role: 'sales', name: '王重名' });
  ok(mineW.some(o => o._id === 'g'), 'AI 取数按账号认：名字对不上但账号对上的单算他的');

  console.log('\n② 迁移：小程序里调一律拒');
  as('o-boss');
  r = await mig.main({});
  ok(!r.ok && /控制台/.test(r.msg || ''), '带 OPENID 调用被拒：' + (r.msg || ''));

  console.log('\n③ 迁移 dry-run：只出数，一个字不写');
  as('');
  r = await mig.main({});
  const rp = r.report || {};
  ok(r.ok && rp.mode === 'dry-run', 'dry-run 跑通');
  ok(rp.willFix === 4, '能补 4 条（杨 a、b、计划 p1，赵搬家 f）：' + rp.willFix);
  ok(rp.byManager && rp.byManager['杨晓锋'] === 3 && rp.byManager['赵搬家'] === 1, '按人分数：' + JSON.stringify(rp.byManager));
  ok(rp.skip.dupName.length === 2 && rp.skip.dupName.some(x => /SJTH-202609-003/.test(x)), '两个在职同名不猜：' + rp.skip.dupName.join('；'));
  ok(rp.skip.dupName.some(x => /SJTH-202609-008/.test(x)), '一在职一离职同名也不猜（审核收紧）');
  ok(rp.skip.inactive.length === 1 && /SJTH-202609-004/.test(rp.skip.inactive[0]), '离职不猜：' + rp.skip.inactive.join('；'));
  ok(rp.skip.notFound.length === 1 && /SJTH-202609-005/.test(rp.skip.notFound[0]), '查无此人列清单：' + rp.skip.notFound.join('；'));
  ok(!O('a').salesOpenid && !O('f').salesOpenid, 'dry-run 一个字没写');

  console.log('\n④ 真写');
  r = await mig.main({ key: 'MIG-SALES-GO' });
  ok(r.ok && r.report.fixed === 4, '写了 4 条：' + (r.report && r.report.fixed));
  ok(O('a').salesOpenid === 'o-yang' && O('a').salesMigratedFrom === 'name', 'a 归杨晓锋，带可撤标记');
  ok(O('b').salesOpenid === 'o-yang', '名字前后带空格也认');
  ok(O('f').salesOpenid === 'old-zhao', '搬家账号没认领：写 oldOpenid（和 findMe 认人口径一致）');
  ok(!O('c').salesOpenid && !O('d').salesOpenid && !O('e').salesOpenid && !O('h').salesOpenid, '重名（含一在职一离职）、离职、查无此人一条没动');
  ok(O('g').salesOpenid === 'o-wang1', '已有账号归属的单不覆盖（名字对不上也不改）');
  ok(S.plans[0].salesOpenid === 'o-yang', '计划也补');
  r = await call('o-yang', { action: 'qOrderDoc', id: 'a' });
  ok(r.ok, '迁移后业务经理能读到自己的老单' + (r.ok ? '' : '：' + r.msg));
  as('');
  r = await mig.main({ key: 'MIG-SALES-GO' });
  ok(r.ok && r.report.fixed === 0 && r.report.willFix === 0, '再跑一次不重复写');

  console.log('\n⑤ 撤销');
  r = await mig.main({ key: 'MIG-SALES-UNDO' });
  ok(r.ok && r.report.reverted === 4, '撤回 4 条（3 单 + 1 计划）：' + (r.report && r.report.reverted));
  ok(!O('a').salesOpenid && O('a').salesMigratedFrom === undefined, 'a 恢复原样');
  ok(O('g').salesOpenid === 'o-wang1', '原本就有归属的不受撤销影响');

  console.log(bad ? ('\n❌ d149 有 ' + bad + ' 处不对') : '\n✅ d149 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
