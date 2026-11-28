// d23 · 周报月报的人员维度（2026-08-30 用户定：写清楚哪个员工干了什么、干了多少、没干多少）
//
// 「干了什么、干了多少」= 把区间内的留痕归到人头上数一遍。
// 「没干多少」不是数谁偷懒，是看**这条链卡在谁那儿**：计划批了没人导提货单、
// 提货单发出去盖章单没回来、货发完结算单没开——每一环挂到该负责的岗，看的人知道该催谁。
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
const NAME = { sales: '王业务', keeper: '张库管', purchase: '李物采', boss: '马超', guest: '客户甲' };
function login(role) {
  const oid = 'lab-' + role;
  if (!S.users.some(u => u._openid === oid)) {
    S.users.push({ _id: 'u-' + oid, _openid: oid, name: NAME[role], role: role,
                   status: 'active', orgUnit: ['sales', 'keeper', 'purchase'].indexOf(role) >= 0 ? '贸易分公司' : undefined });
  }
  sdk.__setOpenid(oid);
}
const TODAY = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
const T = (n) => apiFn.main(Object.assign({ action: 'qTrace' }, n));
const ROWS = [{ cat: '螺纹钢', spec: 'Φ32×12000', grade: 'HRB400E', weight: 36, quotePrice: 3400 }];

// 走一张计划到指定的环节就停，用来造「卡住」的样子
async function chain(code, upto) {
  login('sales');
  let r = await apiFn.main({ action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode: code, delivery: 'self',
    customerName: '西安五创万鑫供应链管理有限公司', rows: ROWS });
  if (!r.ok) throw new Error('提计划失败 ' + r.msg);
  const pid = r.data.id;
  if (upto === 'submit') return { pid: pid };
  login('boss');
  r = await apiFn.main({ action: 'reviewPlan', id: pid, pass: true });
  if (!r.ok) throw new Error('批准失败 ' + r.msg);
  const oid = r.data.orderId;
  if (upto === 'review') return { pid: pid, oid: oid };
  login('keeper');
  r = await apiFn.main({ action: 'markPlanExported', id: pid,
    rows: [{ truck: '晋M6865' + (code.slice(-1)), driver: '张仁贵', driverPhone: '13850000005' }] });
  if (!r.ok) throw new Error('导出失败 ' + r.msg);
  if (upto === 'export') return { pid: pid, oid: oid };
  r = await apiFn.main({ action: 'uploadWarehouseBill', id: oid, files: ['cloud://w.jpg'],
    billNo: 'SJTH-' + code, rows: [{ spec: 'Φ32×12000', pieces: 15, weight: 37.485 }] });
  if (!r.ok) throw new Error('传出库单失败 ' + r.msg);
  if (upto === 'wb') return { pid: pid, oid: oid };
  login('keeper');
  await apiFn.main({ action: 'keeperConfirmBill', id: oid });   // 09-06 库管确认闸
  login('sales');
  r = await apiFn.main({ action: 'issueSaleBill', id: oid,
    rows: [{ spec: 'Φ32×12000', weight: 37.485, price: 3400 }] });
  if (!r.ok) throw new Error('开单失败 ' + r.msg);
  return { pid: pid, oid: oid };
}

(async () => {
  console.log('\n【d23】周报月报 · 人员');

  await chain('SH-A', 'all');       // 走完全程
  await chain('SH-B', 'review');    // 批了没导提货单 → 卡在库管
  await chain('SH-C', 'export');    // 导了没传盖章单 → 卡在闻喜库（09-13 归位）
  await chain('SH-D', 'wb');        // 传了没确认 → 卡在库管待确认（09-06 库管确认闸）

  login('purchase');
  await apiFn.main({ action: 'savePrices', date: '2026-08-31', spread: 103,
    list: [{ diameter: 32, category: '螺纹钢', mill: 3175, net: 3550 }] });

  console.log('\n══ ① 谁干了什么、干了多少 ══');
  login('boss');
  let r = await T({ start: TODAY, end: TODAY });
  ok(r.ok, '领导能看：' + (r.msg || ''));
  const P = {};
  (r.data.people || []).forEach(x => { P[String(x.name).split(' · ').pop()] = x; });   // 2026-09-23 待办 1.10（D13）：name 是「单位 · 姓名」，按姓名那段归
  (r.data.people || []).forEach(x => {
    console.log('    ' + x.name + '（' + x.roleName + '）' + x.total + ' 笔　'
      + x.acts.map(a => a.act + ' ' + a.n).join('、'));
  });
  ok(!!P['王业务'] && !!P['张库管'] && !!P['李物采'] && !!P['马超'], '四个人都统计到了');
  eq('业务经理的岗位名', P['王业务'].roleName, '业务经理');
  eq('库管的岗位名', P['张库管'].roleName, '库管');
  eq('物采的岗位名', P['李物采'].roleName, '物采');
  const a = n => (P[n].acts.find(x => x.act === arguments) || {});
  const cnt = (who, act) => ((P[who].acts.find(x => x.act === act) || {}).n) || 0;
  eq('提了 4 张计划', cnt('王业务', '提交需用计划'), 4);
  eq('开了 1 张销售结算单', cnt('王业务', '开销售结算单'), 1);
  eq('领导批了 4 张', cnt('马超', '批准计划'), 4);
  eq('库管导了 3 张提货单', cnt('张库管', '导出提货申请单发库房'), 3);
  eq('库管传了 2 张出库单', cnt('张库管', '上传库房出库单'), 2);
  eq('物采录了 1 期指导价', cnt('李物采', '录入指导价'), 1);
  eq('业务经理总笔数 = 4 提计划 + 1 开单', P['王业务'].total, 5);

  console.log('\n══ ①之二 同一动作不许两头都算 ══');
  // 上传出库单、开销售结算单在单据和计划的时间线上各留一条（时间线要完整），
  // 但算工作量只能算一次。这条曾经翻倍过，专门盯住。
  eq('批准只算一次（单据上那条「需用计划批准生成」是溯源，不计）',
     cnt('马超', '需用计划批准生成'), 0);
  eq('导提货单只算一次（不跟「确认导出提货申请单」重复）',
     cnt('张库管', '确认导出提货申请单'), 0);
  eq('领导总笔数就是批的张数', P['马超'].total, 4);

  console.log('\n══ ② 区间外的不算 ══');
  r = await T({ start: '2026-01-01', end: '2026-01-31' });
  eq('一月份没人干活', (r.data.people || []).length, 0);

  console.log('\n══ ③ 卡在哪一环，挂到该催的人头上 ══');
  r = await T({ start: TODAY, end: TODAY });
  const pend = {};
  (r.data.pending || []).forEach(x => { pend[x.label] = x; });
  (r.data.pending || []).forEach(x => {
    console.log('    [' + x.whoName + '] ' + x.label + ' —— ' + x.n + ' 张');
  });
  const has = k => Object.keys(pend).filter(x => x.indexOf(k) >= 0)[0];
  const k1 = has('提货申请单还没导出');
  ok(!!k1 && pend[k1].n === 1 && pend[k1].whoName === '库管', '批了没导提货单 → 库管 1 张');
  const k2 = has('出库单还没传');
  // 马超 2026-09-13 归位：传盖章出库单是闻喜库的活（闻喜库只管出库）
  ok(!!k2 && pend[k2].n === 1 && pend[k2].whoName === '闻喜库', '导了没传盖章单 → 闻喜库 1 张');
  const k3 = has('等你确认无误');
  ok(!!k3 && pend[k3].n === 1 && pend[k3].whoName === '库管', '传了没确认 → 库管 1 张（09-06 库管确认闸）');
  const k4 = has('销项发票还没开');
  ok(!!k4 && pend[k4].whoName === '业务经理', '已结算没开票 → 业务经理');
  ok((pend[k3].items || []).length === 1 && /SJTH/.test(pend[k3].items[0].code || ''),
     '列出了具体是哪张单：' + JSON.stringify((pend[k3].items || [])[0]));

  console.log('\n══ ④ 客户看不到 ══');
  login('guest');
  r = await T({ start: TODAY, end: TODAY });
  ok(!r.ok, '客户被拦：' + r.msg);
  // 2026-09-17：人员工作量只给领导/运维
  for (const role of ['keeper', 'sales', 'purchase']) {
    login(role);
    r = await T({ start: TODAY, end: TODAY });
    ok(!r.ok, NAME[role] + ' 被拦：' + r.msg);
  }
  login('boss');
  r = await T({ start: TODAY, end: 'x' });
  ok(!r.ok && /日期/.test(r.msg), '日期不对拦住：' + r.msg);

  console.log(FAIL ? '\nd23 不通过：' + FAIL + ' 项' : '\nd23 通过');
  process.exit(FAIL ? 1 : 0);
})();
