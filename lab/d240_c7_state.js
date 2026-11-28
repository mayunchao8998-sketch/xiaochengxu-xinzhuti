// d240 · C7 状态快照 + 接手即落人 + 补挂 16 个动作 + 客户存货旧字段（演练断言-C7E4E5批 §一；设计 09-24 草稿，给代码抄进 lab/）
// 草稿：照现在的代码跑会红（C7 还没落）——先红后绿。字段名（stUser / stRole / stNext）按预审表，代码定了别的名字就改这里
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ST12 = require('../cloudfunctions/api/state12.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k1', 'keeper', { orgUnit: '仓储部', name: '李建军' }), U('k2', 'keeper', { orgUnit: '仓储部' }),
    U('sA', 'sales', { orgUnit: '电商分公司' }), U('sB', 'sales', { orgUnit: '电商分公司' }), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  S.orders = [{ _id: 'O1', mode: 'out', code: 'SJTH-T-01', salesOpenid: 'o-sA', voided: false, exported: true, truck: '晋A12345', wxStatus: 'kconfirm',   /* 2026-09-24 代码：草稿原写 wbDone:true（代码不认这个字段），换成真的「已导出 + 一车盖章单带实发行」，库管确认才办得成 */
    warehouseBills: [{ truck: '晋A12345', at: new Date(), rows: [{ spec: 'Φ12×12', pieces: 10, weight: 20 }], files: ['cloud://b'] }], items: [{ spec: 'Φ12×12', pieces: 10, weight: 20, truck: '晋A12345' }], logs: [] }];
  S.plans = []; S.requests = []; S.customer_stock_jobs = [{ _id: 'cs1', code: 'KH-T-01', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'keeper_export', currentRole: 'boss', nextNode: '旧字段', rows: [{ spec: 'Φ12×12', pieces: 10, weight: 20 }], logs: [] }];
  S.counters = []; S.oplogs = []; S.customer_stock_ledger = []; S.reqResults = [];
}
const O = id => S.orders.find(o => o._id === id);
(async () => {
  console.log('\n【d240】C7 状态快照 / 接手即落人');

  console.log('\n1.1 接手即落人');
  seed();
  ok(!O('O1').stUser, '1-1 没人打开：stUser 空');
  as('o-k1'); await api.main({ action: 'qOrderDoc', id: 'O1' });
  ok(O('O1').stUser === 'o-k1', '1-2 库管 k1 打开：stUser = k1（' + O('O1').stUser + '）');
  as('o-k2'); await api.main({ action: 'qOrderDoc', id: 'O1' });
  ok(O('O1').stUser === 'o-k1', '1-3 k2 再打开：仍是 k1（第一个落定）');
  as('o-sB'); await api.main({ action: 'qOrderDoc', id: 'O1' });
  ok(O('O1').stUser === 'o-k1', '越权 1-b 不在处理角色里的人（业务经理 B）打开：不写');
  as('o-k1'); const r1 = await api.main({ action: 'keeperConfirmBill', id: 'O1', rows: O('O1').items });
  ok(r1.ok && !O('O1').stUser, '1-4 k1 办完进下一环：stUser 清空（' + (r1.ok ? '' : r1.msg) + '）');

  console.log('\n1.1b CX-05 处理人姓名');
  seed();
  as('o-k1'); await api.main({ action: 'qOrderDoc', id: 'O1' });
  as('o-k2'); let d5 = ((await api.main({ action: 'qOrderDoc', id: 'O1' })).data) || {};
  ok(d5.order && d5.order.st && /李建军/.test(d5.order.st.user || ''), '1-5 k1 接手后 k2（库管视角）st.user 含接手人姓名（' + JSON.stringify(d5.order && d5.order.st && d5.order.st.user) + '）');
  as('o-k1'); d5 = ((await api.main({ action: 'qOrderDoc', id: 'O1' })).data) || {};
  ok(d5.order && d5.order.st && !d5.order.st.user, '1-6 k1 本人看：不显示自己');
  as('o-g'); d5 = ((await api.main({ action: 'qOrderDoc', id: 'O1' })).data) || {};
  ok(!d5.order || !d5.order.st || !d5.order.st.user, '1-7 客户视角 st.user 为空（不泄内部人名）');
  ok(!/李建军/.test(JSON.stringify(d5)), '1-8 客户视角整包不含接手人姓名，且不下发 stUserName');
  as('o-k2'); d5 = ((await api.main({ action: 'qOrderDoc', id: 'O1' })).data) || {};
  ok(d5.order && d5.order.stUserName === undefined, '1-9 stUserName 不下发');
  // 撤修反证：去掉读 stUserName 的那一行，1-5 必红
  const SRC5 = fs.readFileSync(path.join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
  const MARK5 = "user = lbl(d.stUserName, st.role);";
  ok(SRC5.indexOf(MARK5) > 0, '1-10 源码里有读 stUserName 的那行（反证锚点）');
  const SRCOFF = SRC5.rg(MARK5, "/* 撤修 */");
  ok(SRCOFF !== SRC5 && SRCOFF.indexOf(MARK5) < 0, '1-11 撤修后该行消失（撤修版 st.user 恒空，1-5 会红）');

  console.log('\n1.2 快照和现算一致');
  seed();
  as('o-k1'); await api.main({ action: 'keeperConfirmBill', id: 'O1', rows: O('O1').items });
  const now = ST12.of('order', O('O1'));
  ok(O('O1').stCode === now.code && O('O1').stRole === now.role && O('O1').stNext === now.next, '2-1 写动作后 stCode / stRole / stNext = 同一时刻 state12.of');
  // 2-2 全库扫一遍
  const mism = [].concat(S.orders.map(d => ['order', d]), S.plans.map(d => ['plan', d]), S.customer_stock_jobs.map(d => ['custstock', d]))
    .filter(([k, d]) => d.stCode && ST12.of(k, d).code !== d.stCode).map(([, d]) => d.code || d._id);
  ok(mism.length === 0, '2-2 全库快照和现算一致（对不上：' + (mism.join('、') || '无') + '）');

  console.log('\n1.3 补挂 16 个动作');
  const SRC = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
  const m = SRC.match(/const STATE_HOOK\s*=\s*\{([\s\S]*?)\n\};/);
  const keys = m ? [...m[1].matchAll(/^\s*([a-zA-Z]+)\s*:/gm)].map(x => x[1]) : [];
  const NEED = ['updateMyPlan', 'fillLockTrucks', 'savePlanTrucks', 'uploadWarehouseBill', 'waiveWb', 'unwaiveWb', 'settleSale', 'settleSaleBatch', 'settleItem',
    'unsettleOrder', 'markSaleInvoice', 'resealOrder', 'reviewRetake', 'fixCustZone', 'noteCustMismatch', 'relinkPlan'];
  const miss = NEED.filter(k => keys.indexOf(k) < 0);
  ok(miss.length === 0, '3-4 STATE_HOOK 含要补的 16 个（还缺：' + (miss.join('、') || '无') + '）');
  seed();
  Object.assign(O('O1'), { keeperConfirmed: true, stCode: 'pending_sale_settle' });
  const pay0 = O('O1').payStatus;
  as('o-sA'); const r3 = await api.main({ action: 'settleSale', id: 'O1', price: 3500 });
  ok(r3.ok && O('O1').stCode === ST12.of('order', O('O1')).code && O('O1').stCode !== 'pending_sale_settle', '3-2 settleSale 后 stCode 跟着变（' + O('O1').stCode + '）');
  ok(O('O1').payStatus === pay0, '3-3 payStatus 不变（不写已回款）');

  console.log('\n1.4 客户存货旧字段');
  seed();
  as('o-g'); let r = await api.main({ action: 'qCustStockDoc', id: 'cs1' });
  ok(r.ok && r.data && r.data.job && !('currentRole' in r.data.job) && !('nextNode' in r.data.job), '4-1 客户返回体没有 currentRole / nextNode');
  as('o-k1'); r = await api.main({ action: 'qCustStockDoc', id: 'cs1' });
  ok(r.ok && r.data && r.data.job && !('currentRole' in r.data.job) && !('nextNode' in r.data.job), '4-2 内部岗也没有（统一读 st）');
  ok(ST12.of('custstock', { status: 'keeper_export', currentRole: 'boss' }).role === 'keeper', '4-4 state12 不读旧字段 currentRole');
  const writes = (SRC.match(/currentRole:\s*['"a-z]/g) || []).length;
  ok(writes === 0, '4-3 服务端不再写 currentRole（现在还有 ' + writes + ' 处）');

  console.log(bad ? '\n❌ d240 有 ' + bad + ' 处不对' : '\n✅ d240 全部通过');
  process.exit(bad ? 1 : 0);
})();
