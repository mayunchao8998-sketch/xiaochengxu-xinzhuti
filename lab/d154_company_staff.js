// d154 · 客户公司账号与员工（2026-09-23 待办 1.4 细则 8，D7）
// 真调 api / ai：同名第二人注册变申请；批 / 拒 / 移除；员工看得到本公司看不到别家；
// 员工调批员工接口被拒；移除后立即读不到、他之前提的计划公司照样看得到；领导待审名单里没有员工加入。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
if (!S.__newGate) S.__newGate = 'on';   // 2026-09-27 第 54 条（审核 09-26 ⑤）：桩没记录默认按关，本演练钉的是开闸行为，显式开（offrun 那一遍已写 'off' 的照关）
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const U = oid => S.users.find(u => u._openid === oid);
const CO = '山西立昂钢铁有限公司';
const PHONE_MAP = {};
stub.openapi = new Proxy({}, { get(_t, ns) {
  if (ns === 'phonenumber') return { getPhoneNumber: async (arg) => { const p = PHONE_MAP[arg.code]; if (!p) throw new Error('invalid'); return { phoneInfo: { purePhoneNumber: p, countryCode: '86' } }; } };
  return new Proxy({}, { get() { return async (arg) => { (S.__sent = S.__sent || []).push({ api: String(ns), arg: arg }); return { errCode: 0 }; }; } });
} });
// 2026-10-03 乙：新开公司注册必须带所属单位（主账号自选）；本演练测员工加入流程，新开公司的两处补 orgUnit 即可，闸不动
async function reg(openid, phone, company, extra) {
  PHONE_MAP['c-' + openid] = phone;
  const bp = await call(openid, { action: 'bindPhone', code: 'c-' + openid });
  return call(openid, Object.assign({ action: 'register', name: '人' + openid.slice(-2), role: 'guest', company: company, phone: phone, phoneSig: bp.data && bp.data.phoneSig }, extra || {}));
}

(async function () {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__sent = [];
  S.users = [
    { _id: 'own', _openid: 'o-own', name: '张主', role: 'guest', status: 'active', phoneVerified: true, phone: '13900000001', company: CO, companyKey: CO },   // 老客户：没有 companyRole = 主账号
    { _id: 'oth', _openid: 'o-oth', name: '别家', role: 'guest', status: 'active', phoneVerified: true, phone: '13900000002', company: '山西别家有限公司', companyKey: '山西别家有限公司' },
    { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true, phone: '13900000003' },
    { _id: 's', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true, phone: '13900000004' },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, phone: '13900000005' }
  ];
  S.plans = [
    { _id: 'p-own', _openid: 'o-own', schemeCode: 'SH-OWN', status: 'pending', customerName: CO, rows: [], totalWeight: 1, createTime: new Date() },
    { _id: 'p-oth', _openid: 'o-oth', schemeCode: 'SH-OTH', status: 'pending', customerName: '山西别家有限公司', rows: [], totalWeight: 1, createTime: new Date() }
  ];
  S.orders = []; S.requests = []; S.counters = []; S.oplogs = []; S.prices = [];
  S.customer_stock_jobs = []; S.customer_stock_ledger = [{ customerOpenid: 'o-own', direction: 'in', spec: 'Φ16×9000', pieces: 10, weight: 20 }];

  console.log('\n【d154】客户公司账号与员工');
  console.log('\n① 同名第二人注册 → 先确认，再变加入申请');
  let r = await reg('o-st1', '18600000011', ' 山西立昂钢铁有限公司 ');
  const OFF = process.env.GATE === 'off';   // 2026-09-24 E8 §十五：offrun（开关关着）时撞名回旧话、不建账号，加入申请那条路要新前端 + 开关开着
  ok(OFF ? (!r.ok && /已被注册/.test(r.msg) && !U('o-st1')) : (r.ok && r.data.companyExists === true && !U('o-st1')), OFF ? '[开关关着] 公司已开通：回旧话「已被注册」，不建账号' : '公司已开通：回 companyExists，不建账号，也不报「已被注册」');
  if (!OFF) ok(r.ok && r.data.company === CO && r.data.companyPending === false && JSON.stringify(r.data).indexOf('张主') < 0 && JSON.stringify(r.data).indexOf('13900000001') < 0, '只回公司名，不露主账号姓名手机号');
  r = await reg('o-st1', '18600000011', ' 山西立昂钢铁有限公司 ', { join: true });
  const st1 = U('o-st1');
  ok(r.ok && r.data.joined === true && st1 && st1.status === 'pending' && st1.companyRole === 'staff' && st1.company === CO, '带 join 再提交 → 员工、待确认，公司名按主账号那条的写法');
  ok((S.__sent || []).some(x => JSON.stringify(x.arg).indexOf('pages/myplan/index?staff=1') >= 0), '给主账号发通知，点开直达员工管理');
  r = await call('o-b', { action: 'pendingUsers' });
  ok(r.ok && !r.data.some(u => u._id === st1._id), '领导的待审注册名单里没有员工加入');
  r = await call('o-b', { action: 'reviewUser', id: st1._id, pass: true });
  ok(!r.ok && /主账号/.test(r.msg), '领导批不了员工加入：' + r.msg);
  r = await reg('o-new', '18600000012', '山西全新贸易有限公司', { orgUnit: '物资贸易总部' });
  ok(r.ok && !r.data.companyExists && U('o-new').companyRole === 'owner' && U('o-new').status === 'pending', '新开一家公司：主账号，照旧等领导批');
  r = await reg('o-st9', '18600000019', '山西全新贸易有限公司');
  if (!OFF) ok(r.ok && r.data.companyExists && r.data.companyPending === true, '这家公司主账号还在等领导批：companyPending=true，照样能申请');

  console.log('\n② 主账号批 / 拒；员工调这些接口被拒');
  r = await call('o-own', { action: 'qCompanyStaff' });
  ok(r.ok && r.data.isOwner && r.data.pendingCount === 1 && r.data.applicants[0].phone === '186****0011', '主账号看得到申请人，手机号打码');
  r = await call('o-own', { action: 'reviewCompanyJoin', id: st1._id, pass: true });
  ok(r.ok && U('o-st1').status === 'active', '主账号同意 → 员工启用');
  r = await call('o-own', { action: 'reviewCompanyJoin', id: st1._id, pass: true });
  ok(!r.ok, '同一条不能批两次');
  await reg('o-st2', '18600000013', CO, { join: true });
  r = await call('o-st1', { action: 'reviewCompanyJoin', id: U('o-st2')._id, pass: true });
  ok(!r.ok && /主账号/.test(r.msg) && U('o-st2').status === 'pending', '员工调「批员工」被拒：' + r.msg);
  r = await call('o-st1', { action: 'removeCompanyStaff', id: 'own' });
  ok(!r.ok && U('o-own').status === 'active', '员工调「移除」被拒（移不了主账号）');
  r = await call('o-st1', { action: 'qCompanyStaff' });
  ok(r.ok && !r.data.isOwner && r.data.count === 2 && !r.data.members.length && !r.data.applicants.length, '员工只拿到人数，拿不到名单');
  r = await call('o-oth', { action: 'reviewCompanyJoin', id: U('o-st2')._id, pass: true });
  ok(!r.ok && /不在本公司/.test(r.msg), '别家主账号批不了这家的申请');
  r = await call('o-own', { action: 'reviewCompanyJoin', id: U('o-st2')._id, pass: false, note: '不认识' });
  ok(r.ok && U('o-st2').status === 'rejected' && U('o-st2').rejectNote === '不认识', '主账号拒绝，原因留给申请人看');
  await reg('o-st3', '18600000014', CO, { join: true });
  r = await call('o-st3', { action: 'cancelJoin' });
  ok(r.ok && U('o-st3').status === 'canceled', '申请人自己撤回加入申请');
  r = await reg('o-st3', '18600000014', '山西另一家有限公司', { orgUnit: '物资贸易总部' });
  ok(r.ok && U('o-st3').status === 'pending' && U('o-st3').companyRole === 'owner', '撤回后能改公司名重填');

  console.log('\n③ 员工看得到本公司、看不到别家');
  r = await call('o-st1', { action: 'myPlans' });
  const codes = (r.data || []).map(p => p.schemeCode);
  ok(r.ok && codes.indexOf('SH-OWN') >= 0 && codes.indexOf('SH-OTH') < 0, '员工的「我的计划」：有主账号提的，没有别家的（' + codes.join('、') + '）');
  r = await call('o-st1', { action: 'custStockList' });
  ok(r.ok && r.data.balance['Φ16×9000'] && r.data.balance['Φ16×9000'].weight === 20, '员工看得到公司的存货（主账号那边入的 20 吨）');
  r = await call('o-oth', { action: 'custStockList' });
  ok(r.ok && !Object.keys(r.data.balance || {}).length, '别家看不到');
  r = await call('o-st1', { action: 'submitCustStock', direction: 'out', truck: '晋A12345', rows: [{ spec: 'Φ16×9000', pieces: 2, weight: 4 }] });
  ok(r.ok, '员工能按公司余额申请出库（权限同主账号）' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-own', { action: 'submitCustStock', direction: 'out', truck: '晋A67890', rows: [{ spec: 'Φ16×9000', pieces: 9, weight: 18 }] });
  ok(!r.ok && /不足/.test(r.msg), '员工那张在办的 4 吨算进公司占用：主账号再出 18 吨不够');
  S.plans.push({ _id: 'p-st1', _openid: 'o-st1', schemeCode: 'SH-ST1', status: 'customer_submitted', customerName: CO, rows: [], totalWeight: 1, createTime: new Date() });
  r = await call('o-own', { action: 'myPlans' });
  ok(r.ok && r.data.some(p => p.schemeCode === 'SH-ST1'), '主账号看得到员工提的计划');

  console.log('\n④ 移除：当场读不到；他之前提的计划公司照样在');
  r = await call('o-st1', { action: 'removeCompanyStaff', id: U('o-st1')._id });
  ok(!r.ok, '员工移不了自己也移不了别人');
  r = await call('o-own', { action: 'removeCompanyStaff', id: 'own' });
  ok(!r.ok && /不能移除自己/.test(r.msg), '主账号不能移除自己');
  // 2026-09-24 审核插件（§3.0 0-5）：员工名下还有在办的出库申请、待确认的计划——先拒；办完（这里直接置成已完成 / 已取消）再移除
  r = await call('o-own', { action: 'removeCompanyStaff', id: U('o-st1')._id });
  ok(!r.ok && /名下还有进行中的单子，先交接再操作/.test(r.msg) && U('o-st1').status === 'active', '★ 员工名下有在途单：移除被拒（' + r.msg + '）');
  S.customer_stock_jobs.filter(j => j.customerOpenid === 'o-st1').forEach(j => { j.status = 'completed'; });
  S.plans.filter(p => p._openid === 'o-st1').forEach(p => { p.status = 'canceled'; });
  r = await call('o-own', { action: 'removeCompanyStaff', id: U('o-st1')._id });
  ok(r.ok && U('o-st1').status === 'removed', '主账号移除员工');
  r = await call('o-st1', { action: 'myPlans' });
  ok(!r.ok, '被移除的人当场读不到计划：' + r.msg);
  r = await call('o-st1', { action: 'custStockList' });
  ok(!r.ok, '被移除的人当场读不到存货');
  r = await call('o-own', { action: 'myPlans' });
  ok(r.ok && r.data.some(p => p.schemeCode === 'SH-ST1'), '他之前提的计划：公司照样看得到、不受影响');
  r = await call('o-own', { action: 'custStockList' });
  // 2026-09-23 待办 3.3：custStockList 客户分支白名单，不再下发 openid——按单号认（库里查出 o-st1 提的那张）
  const st1Code = (S.customer_stock_jobs.find(j => j.customerOpenid === 'o-st1') || {}).code;
  ok(r.ok && !!st1Code && r.data.jobs.some(j => j.code === st1Code), '他之前提的存货申请：公司照样看得到');
  r = await reg('o-st1', '18600000011', CO, { join: true });
  ok(r.ok && U('o-st1').status === 'pending' && U('o-st1').companyRole === 'staff', '被移除的人能重新申请加入');

  console.log('\n⑤ 界面：「我的计划」公司卡（真本页面 + 真服务端）');
  await reg('o-st4', '18600000015', CO, { join: true });
  await call('o-own', { action: 'reviewCompanyJoin', id: U('o-st4')._id, pass: true });
  const { mkPage } = require('./mpload');
  const flush = () => new Promise(res => setTimeout(res, 30));
  const openAs = (who, q) => {
    const modals = [];
    const pg = mkPage('pages/myplan/index.js', { modal: o => modals.push(o), alert() {},
      call: async (action, data) => { as(who); const x = await api.main(Object.assign({ action }, data || {})); if (!x.ok) throw new Error(x.msg); return x.data; } });
    pg._modals = modals; pg.load = function () {}; pg.onLoad(q || {}); return pg;
  };
  let pg = openAs('o-own', { staff: '1' });
  pg.loadCo(); await flush();
  ok(pg.data.co && pg.data.co.isOwner && pg.data.co.company === CO && pg.data.co.pendingCount === 1, '主账号：公司卡带「主账号」、1 人申请加入');
  ok(pg.data.staffOpen === true, '订阅消息带 ?staff=1 进来：自动打开员工管理');
  ok(pg.data.staff.members.some(m => m.owner && m.me) && pg.data.staff.members.some(m => m.name === U('o-st4').name), '员工管理：已加入里有主账号（你）和新同意的员工');
  pg.removeStaff({ currentTarget: { dataset: { id: U('o-st4')._id, n: U('o-st4').name } } });
  const rm = pg._modals[pg._modals.length - 1] || {};
  ok(rm.danger === true && /之前提的计划不受影响/.test(rm.content || ''), '移除确认层：红按钮，写明之前的计划不受影响');
  rm.success({ confirm: true }); await flush();
  ok(U('o-st4').status === 'removed', '确认后真的移除了');
  await reg('o-st5', '18600000016', CO, { join: true });
  await call('o-own', { action: 'reviewCompanyJoin', id: U('o-st5')._id, pass: true });
  pg = openAs('o-st5', { staff: '1' });
  pg.loadCo(); await flush();
  ok(pg.data.co && !pg.data.co.isOwner && pg.data.staffOpen === false, '员工：公司卡是「员工」，带 ?staff=1 也不开员工管理');
  pg.openStaff();
  ok(pg.data.staffOpen === false, '员工点公司卡：打不开');

  console.log(bad ? ('\n❌ d154 有 ' + bad + ' 处不对') : '\n✅ d154 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
