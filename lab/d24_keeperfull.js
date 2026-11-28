// d24 · 三个岗各干各的，互不兼任（2026-08-30 用户定：「库管还是干库管的活儿」）
//
// 库管管实物、物采对建龙、业务经理对客户，一人一段，谁也不越到别人那一段去。
// 中间做成过「库管全权」，用户否掉了：那样等于没拆干净，责任还是糊在一个人身上，
// 出了事说不清是谁的。**临时顶班走运维账号**（权限全开），不靠让某个岗兼别人的活。
//
// 这个演练就是盯住这条边界的：三个岗两两之间的越界一律要被拦住，
// 运维一路畅通。以后谁手一滑把某个 isXxx 放宽了，这里当场变红。
const sdk = require('wx-server-sdk');
const S = sdk.__STORE;
const { load } = require('./load');
const apiFn = load('cloudfunctions/api/index.js');

['users', 'orders', 'plans', 'prices', 'requests', 'counters', 'millstock', 'oplogs']
  .forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });

let FAIL = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) FAIL++; };
const NAME = { keeper: '张库管', purchase: '李物采', sales: '王业务', boss: '马超' };
function login(role) {
  const oid = 'lab-' + role;
  if (!S.users.some(u => u._openid === oid)) {
    S.users.push(Object.assign({ _id: 'u-' + oid, _openid: oid, name: NAME[role], role: role, status: 'active' }, ['sales','keeper','purchase'].indexOf(role) >= 0 ? { orgUnit: '贸易分公司' } : (['boss','admin'].indexOf(role) >= 0 ? { orgUnit: '公司领导' } : {})));
  }
  sdk.__setOpenid(oid);
}
let n = 0;
// 只看权限判定过不过，不关心业务参数齐不齐——所以「被权限拦住」和「因为别的原因失败」要分开看。
// 判据：报错文案里带岗位字样的才算被权限拦。
const blocked = r => !r.ok && /物采|业务经理|库管|领导|负责人|岗位|业务岗/.test(String(r.msg || ''));
const pass = async (role, ev, label) => {
  login(role);
  const r = await apiFn.main(ev);
  ok(!blocked(r), label + '　' + (r.ok ? '通过' : '（非权限原因：' + r.msg + '）'));
  return r;
};
const deny = async (role, ev, label) => {
  login(role);
  const r = await apiFn.main(ev);
  ok(blocked(r), label + '　' + (r.msg || '（居然放行了）'));
  return r;
};

const PRICE = (d) => ({ action: 'savePrices', date: d, spread: 103,
  list: [{ diameter: 32, category: '螺纹钢', mill: 3175, net: 3550 }] });
const PLAN = (code) => ({ action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode: code, delivery: 'self',
  customerName: '西安五创万鑫供应链管理有限公司',
  rows: [{ cat: '螺纹钢', spec: 'Φ32×12000', grade: 'HRB400E', weight: 36, quotePrice: 3400 }] });
const ORDER = (mode, truck) => ({ action: 'addOrder', order: {
  mode: mode, date: '2026-08-27', truck: truck, party: '西安五创万鑫供应链管理有限公司',
  channel: 'external', grade: 'HRB400E',
  items: [{ cat: '螺纹钢', spec: 'Φ32×12000', grade: 'HRB400E', weight: 36, salePrice: 3400 }]
} });

(async () => {
  console.log('\n【d24】三个岗各干各的');

  console.log('\n══ ① 库管干不了物采的活 ══');
  await deny('keeper', PRICE('2026-08-31'), '库管录不了指导价：');
  await deny('keeper', { action: 'saveMillStock', date: '2026-08-31', rows: [{ spec: 'Φ32×12000', weight: 10 }] }, '库管录不了建龙厂库存：');
  await deny('keeper', { action: 'qSettled' }, '库管看不到采购已结算：');

  console.log('\n══ ② 库管干不了业务经理的活 ══');
  await deny('keeper', PLAN('SH-K1'), '库管提不了需用计划：');
  await deny('keeper', ORDER('out', '晋M10001'), '库管建不了出库单：');
  await deny('keeper', ORDER('direct', '晋M10002'), '库管建不了直发单：');
  await deny('keeper', { action: 'qSaleUnsettled' }, '库管看不到销售待结算：');

  console.log('\n══ ③ 库管自己那一段，别人代不了 ══');
  login('sales');
  const mk = await apiFn.main(ORDER('out', '晋M10001'));
  ok(mk.ok, '（垫场）业务经理先建一张出库单：' + (mk.msg || mk.data.code));
  await pass('keeper', ORDER('in', '晋M10003'), '库管建入库单');
  await deny('sales', ORDER('in', '晋M10004'), '业务经理建不了入库单：');
  await deny('purchase', ORDER('in', '晋M10005'), '物采也建不了入库单：');
  const oid = (mk.data && mk.data.id) || '';
  const WB = { action: 'uploadWarehouseBill', id: oid, files: ['cloud://w.jpg'],
    rows: [{ spec: 'Φ32×12000', pieces: 15, weight: 37.485 }] };
  await deny('sales', WB, '业务经理传不了库房出库单（卖货的人不能自己核吨数）：');
  await deny('purchase', WB, '物采也传不了：');
  await pass('keeper', WB, '库管传库房出库单');

  console.log('\n══ ④ 物采碰不了销售那一头 ══');
  await deny('purchase', PLAN('SH-P1'), '物采提不了计划：');
  await deny('purchase', ORDER('out', '晋M20001'), '物采建不了出库单：');
  await deny('purchase', { action: 'issueSaleBill', id: oid,
    rows: [{ spec: 'Φ32×12000', weight: 37.485, price: 3400 }] }, '物采开不了销售结算单：');
  await deny('purchase', { action: 'qSaleUnsettled' }, '物采看不到销售待结算：');

  console.log('\n══ ⑤ 业务经理碰不了采购那一头 ══');
  await deny('sales', PRICE('2026-09-01'), '业务经理录不了指导价：');
  await deny('sales', { action: 'saveMillStock', date: '2026-09-01', rows: [] }, '业务经理录不了厂库存：');
  await deny('sales', { action: 'settleItem', id: oid, idx: 0, price: 3100 }, '业务经理做不了采购结算：');
  await deny('sales', { action: 'qSettled' }, '业务经理看不到采购已结算：');

  console.log('\n══ ⑥ 库管开不了销售结算单，业务经理才能开 ══');
  await deny('keeper', { action: 'issueSaleBill', id: oid,
    rows: [{ spec: 'Φ32×12000', weight: 37.485, price: 3400 }] }, '库管开不了：');
  await pass('keeper', { action: 'keeperConfirmBill', id: oid }, '库管确认出库单');   // 09-06 库管确认闸
  await pass('sales', { action: 'issueSaleBill', id: oid,
    rows: [{ spec: 'Φ32×12000', weight: 37.485, price: 3400 }] }, '业务经理开销售结算单');

  console.log('\n══ ⑥之二 顶班走运维，不靠让谁兼别人的活 ══');
  await pass('admin', PRICE('2026-09-05'), '运维能录指导价（顶物采）');
  await pass('admin', PLAN('SH-ADM'), '运维能提计划（顶业务经理）');
  await pass('admin', ORDER('in', '晋M40001'), '运维能建入库单（顶库管）');

  console.log('\n══ ⑦ 领导还是审批方，不下场干活 ══');
  await deny('boss', PLAN('SH-B1'), '领导提不了计划：');
  await deny('boss', PRICE('2026-09-02'), '领导录不了指导价：');
  await deny('boss', ORDER('out', '晋M30001'), '领导建不了单：');

  console.log(FAIL ? '\nd24 不通过：' + FAIL + ' 项' : '\nd24 通过');
  process.exit(FAIL ? 1 : 0);
})();
