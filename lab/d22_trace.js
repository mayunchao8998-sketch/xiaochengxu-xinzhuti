// d22 · 留痕（2026-08-30 用户定：每一步操作都要留痕，谁提的计划谁对的结算，全部留痕）
//
// 三层分工，各记各的：
//   单据 orders.logs —— 对着某一张单做的事
//   计划 plans.logs  —— 一张计划从提交到开单经了几个人的手，这条时间线要完整
//   oplogs          —— 指导价、厂库存、批量导入这些挂不到单据上的
// 每条都要带 byRole：拆成三个岗以后光记名字不够，人换岗以后回头查账得看得出他当时是什么身份。
const sdk = require('wx-server-sdk');
const S = sdk.__STORE;
const { load } = require('./load');
require('./lossfix').auto();   // 问055～057：亏损闸算不出即送领导，造数补带成本底货，断言不动
const apiFn = load('cloudfunctions/api/index.js');
require('./seedstock').inject();

['users', 'orders', 'plans', 'prices', 'requests', 'counters', 'millstock', 'oplogs']
  .forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });

let FAIL = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) FAIL++; };
const eq = (m, got, want) => ok(String(got) === String(want), m + '　得 ' + JSON.stringify(got) + ' / 期 ' + JSON.stringify(want));
const NAME = { sales: '王业务', keeper: '张库管', purchase: '李物采', boss: '马超' };
function login(role) {
  const oid = 'lab-' + role;
  if (!S.users.some(u => u._openid === oid)) {
    S.users.push({ _id: 'u-' + oid, _openid: oid, name: NAME[role], role: role, status: 'active', orgUnit: ['sales', 'keeper', 'purchase'].indexOf(role) >= 0 ? '贸易分公司' : undefined });
  }
  sdk.__setOpenid(oid);
}
const plan = () => S.plans[0];
const acts = list => (list || []).map(x => x.act);

(async () => {
  console.log('\n【d22】留痕');

  console.log('\n══ ① 一张计划走完全程，时间线要完整 ══');
  login('sales');
  let r = await apiFn.main({ action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode: 'SH-202608-99',
    customerName: '西安五创万鑫供应链管理有限公司', delivery: 'self',
    rows: [{ cat: '螺纹钢', spec: 'Φ32×12000', grade: 'HRB400E', weight: 36, quotePrice: 3400 }] });
  ok(r.ok, '业务经理提交计划：' + (r.msg || ''));
  const pid = r.data.id;
  eq('提交就留了第一条', acts(plan().logs).join(','), '提交需用计划');
  eq('记的是提计划的人', plan().logs[0].by, '王业务');
  eq('也记了他当时的岗位', plan().logs[0].byRole, 'sales');

  login('boss');
  r = await apiFn.main({ action: 'reviewPlan', id: pid, pass: true, note: '按报价走' });
  ok(r.ok, '领导批准：' + (r.msg || r.data.code));
  const oid = r.data.orderId;
  eq('批准也记上了', acts(plan().logs).join(' → '), '提交需用计划 → 批准计划');
  eq('谁批的', plan().logs[1].by, '马超');
  eq('批的人是什么岗', plan().logs[1].byRole, 'boss');

  login('keeper');
  r = await apiFn.main({ action: 'markPlanExported', id: pid,
    rows: [{ truck: '晋M68650', driver: '张仁贵', driverPhone: '13850000005' }] });
  ok(r.ok, '库管导出提货申请单：' + (r.msg || ''));
  ok(acts(plan().logs).indexOf('导出提货申请单发库房') >= 0, '导出留痕：' + acts(plan().logs).join(' → '));

  r = await apiFn.main({ action: 'uploadWarehouseBill', id: oid, files: ['cloud://wb.jpg'],
    billNo: 'SJTH-202608-002', shipDate: '2026-08-27', truck: '晋M68650',
    ocr: [{ spec: 'Φ32×12000', pieces: 15, weight: 37.485 }],
    rows: [{ spec: 'Φ32×12000', pieces: 15, weight: 37.485 }] });
  ok(r.ok, '库管上传盖章出库单：' + (r.msg || ''));

  login('keeper');
  await apiFn.main({ action: 'keeperConfirmBill', id: oid });   // 09-06 库管确认闸
  login('sales');
  r = await apiFn.main({ action: 'issueSaleBill', id: oid,
    rows: [{ spec: 'Φ32×12000', weight: 37.485, price: 3400 }] });
  ok(r.ok, '业务经理开销售结算单：' + (r.msg || r.data.saleNo));

  const line = acts(plan().logs);
  eq('六步一步不落', line.join(' → '),
     '提交需用计划 → 批准计划 → 导出提货申请单发库房 → 上传库房出库单 → 库管确认出库单 → 开销售结算单');
  const who = plan().logs.map(x => x.by + '(' + x.byRole + ')').join(' → ');
  console.log('    经手人：' + who);
  ok(/王业务\(sales\)/.test(who) && /马超\(boss\)/.test(who) && /张库管\(keeper\)/.test(who),
     '三个岗各归各的，谁干的一目了然');

  console.log('\n══ ② 单据那一头也要全 ══');
  const ord = S.orders.find(o => o._id === oid);
  const oa = acts(ord.logs);
  console.log('    单据日志：' + oa.join(' → '));
  ['需用计划批准生成', '补车辆信息', '确认导出提货申请单', '上传库房出库单', '库管确认出库单', '开销售结算单']
    .forEach(a => ok(oa.indexOf(a) >= 0, '有「' + a + '」'));
  ok(ord.logs.every(x => x.byRole !== undefined), '每条都带角色，一条不漏');

  console.log('\n══ ③ 挂不到单据上的进 oplogs ══');
  login('purchase');
  r = await apiFn.main({ action: 'savePrices', date: '2026-08-31', spread: 103, list: [
    { diameter: 12, category: '螺纹钢', mill: 3175, net: 3550 },
    { diameter: 32, category: '螺纹钢', mill: 3175, net: 3550 }
  ] });
  ok(r.ok, '物采录指导价：' + (r.msg || ''));
  const op = (S.oplogs || []);   // 2026-09-24 F12 取消过渡期：不再有 seenRevMissing 日志
  eq('oplogs 落了一条', op.length, 1);
  eq('动作', op[0].act, '录入指导价');
  eq('谁录的', op[0].by, '李物采');
  eq('什么岗', op[0].byRole, 'purchase');
  ok(/2026-08-31/.test(op[0].note) && /2 档/.test(op[0].note), '记了录的是哪期几档：' + op[0].note);
  ok(!!op[0].ymd, '带了日期字段，周报月报按它归集');

  console.log('\n══ ③之二 破坏性操作也要留痕 ══');
  // 2026-08-30 巡检抓到：人员审批、删人、清空测试数据三个动作一条日志都不写。
  // 而紧挨着的「变更人员岗位」是记的——守卫抄了、日志漏了。删人比改岗更不可逆。
  const opBefore = (S.oplogs || []).length;
  login('boss');
  S.users.push({ _id: 'u-new', _openid: 'o-new', name: '新来的', role: 'sales', status: 'pending' });
  r = await apiFn.main({ action: 'reviewUser', id: 'u-new', pass: true });
  ok(r.ok, '领导审批人员注册：' + (r.msg || ''));
  let last = (S.oplogs || [])[(S.oplogs || []).length - 1];
  eq('审批留痕了', last && last.act, '审批通过人员注册');
  ok(/新来的/.test(String(last.note || '')) && /业务经理/.test(String(last.note || '')),
     '记了是谁、什么岗：' + last.note);

  r = await apiFn.main({ action: 'removeUser', id: 'u-new' });
  ok(r.ok, '领导删人：' + (r.msg || ''));
  last = (S.oplogs || [])[(S.oplogs || []).length - 1];
  eq('删人也留痕了', last && last.act, '删除人员');
  ok(/新来的/.test(String(last.note || '')), '记了删的是谁：' + last.note);
  ok((S.oplogs || []).length >= opBefore + 2, '两条都落了盘');

  console.log('\n══ ④ 日志只增不改 ══');
  const before = plan().logs.length;
  login('boss');
  r = await apiFn.main({ action: 'reviewPlan', id: pid, pass: false, note: '想反悔' });
  ok(!r.ok, '已处理的计划不能再批一次：' + r.msg);
  eq('时间线没被抹掉', plan().logs.length, before);

  console.log(FAIL ? '\nd22 不通过：' + FAIL + ' 项' : '\nd22 通过');
  process.exit(FAIL ? 1 : 0);
})();
