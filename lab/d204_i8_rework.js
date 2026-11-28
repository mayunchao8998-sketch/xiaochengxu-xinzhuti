// d204 · 2026-09-24 I8 返修（隔离审查员 iso5–iso8 复测出的 7 条越权 + 3 条存疑，审核定；口径审查员 8 条里并进来的）
// 1 删人再注册绕止血：名下有单的不物理删（改已移除）；物理删过的同一微信再注册也按 openid 数单
// 2 车辆记录：客户存货的车按单据 companyKey；显示的电话客户侧打码（带入用全号只给本公司的趟，口径审查 4）
// 3 业务经理录的计划：写哨兵（对象 { internal:true }）；老单按人认时排除内部岗建的；setUserRole 内部↔客户有单即拒；AI 同口径
// 4 出账余额按单据 companyKey 查台账    5 老单通知按单上公司核    6 分公司领导不能删人    7 在册人员按单位、客户名单只给公司领导 / 运维
// 8 迁移人工清单再加三条 + byRole 内部岗一律不补 + 余额迁移前 = 迁移后    9 maskText    10 AI 客户计划只走 guestPlansFrom
// 另：maskPhone / maskPhoneS 非 11 位也打码（口径审查 8）；哨兵公司名（r95_hash 高危）；qPlanSuggest 本公司全号（口径审查 4）
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const { load, S, as, stub } = require('./load');
if (!S.__newGate) S.__newGate = 'on';   // 2026-09-27 第 54 条（审核 09-26 ⑤）：桩没记录默认按关，本演练钉的是开闸行为，显式开（offrun 那一遍已写 'off' 的照关）
const api = load('cloudfunctions/api/index.js');
const ai = load('cloudfunctions/ai/index.js');
const AID = load('cloudfunctions/ai/data.js');
const MIG = load('cloudfunctions/migrateCompanyKey0923/index.js');
const { maskText, maskPhone } = require('../miniprogram/utils/fmt.js');
// 2026-09-24 E8 §十五：offrun（新门槛开关关着）时撞已有公司回旧话「已被注册」、不建账号——同样是「认成同一家，不是第二个主账号」
const SAME = r => process.env.GATE === 'off' ? (!r.ok && /已被注册/.test(r.msg || '')) : (r.ok && r.data && r.data.companyExists === true);
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const aiCall = async (who, ev) => { as(who); return ai.main(ev); };
const A = '山西甲钢铁有限公司', B = '山西乙建材有限公司';
const INTERNAL = { internal: true };
const PHONE_MAP = {};
stub.openapi = new Proxy({}, { get(_t, ns) {
  if (ns === 'phonenumber') return { getPhoneNumber: async (arg) => { const p = PHONE_MAP[arg.code]; if (!p) throw new Error('invalid'); return { phoneInfo: { purePhoneNumber: p, countryCode: '86' } }; } };
  return new Proxy({}, { get() { return async (arg) => { (S.__sent = S.__sent || []).push({ api: String(ns), arg: arg }); return { errCode: 0 }; }; } });
} });
async function reg(openid, phone, ev) {
  PHONE_MAP['c-' + openid] = phone;
  const bp = await call(openid, { action: 'bindPhone', code: 'c-' + openid });
  return call(openid, Object.assign({ action: 'register', name: '重来的人', phone: phone, phoneSig: bp.data && bp.data.phoneSig }, ev));
}
let seq = 0;
const U = (id, role, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true, phone: '1390000' + String(2000 + (seq++)) }, extra || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__sent = [];
  S.users = [U('a1', 'guest', { company: A, companyKey: A, companyRole: 'owner' }), U('a2', 'guest', { company: A, companyKey: A, companyRole: 'staff' }),
    U('b1', 'guest', { company: B, companyKey: B, companyRole: 'owner' }),
    U('bt', 'boss', { orgUnit: '公司领导' }), U('bb', 'boss', { orgUnit: '集采分公司' }), U('ad', 'admin'), U('k', 'keeper'),
    U('s1', 'sales', { orgUnit: '集采分公司' }), U('s2', 'sales', { orgUnit: '贸易分公司' })];
  S.orders = []; S.requests = []; S.counters = []; S.oplogs = []; S.prices = []; S.plans = [];
  S.customer_stock_jobs = []; S.customer_stock_ledger = [];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }]; S.ailogs = []; S.aidaily = [];
}

(async function () {
  console.log('\n【d204】I8 返修');

  console.log('\n1 / 6 删人');
  seed();
  S.plans.push({ _id: 'PA2', _openid: 'o-a2', byRole: 'guest', companyKey: A, customerName: A, schemeCode: 'SH-A2', status: 'customer_submitted', rows: [], createTime: new Date() });
  let r = await call('o-bb', { action: 'removeUser', id: 'u-a2' });
  ok(!r.ok && S.users.some(u => u._id === 'u-a2'), '★ 6 分公司领导删人：拒（' + r.msg + '）');
  // 2026-09-24 审核插件（§3.0）：计划还待确认——先拒；驳回后（不算在途）再删，名下仍有单 → 改成已移除
  r = await call('o-bt', { action: 'removeUser', id: 'u-a2' });
  ok(!r.ok && /名下还有进行中的单子，先交接再操作/.test(r.msg), '★ 名下有在途计划：删人被拒（' + r.msg + '）');
  S.plans.find(p => p._id === 'PA2').status = 'rejected';
  r = await call('o-bt', { action: 'removeUser', id: 'u-a2' });
  const a2 = S.users.find(u => u._id === 'u-a2');
  ok(r.ok && a2 && a2.status === 'removed' && r.data.softRemoved, '★ 1 名下有单的：不物理删，改成已移除（账号还在）');
  r = await reg('o-a2', '13900009901', { role: 'guest', company: B, join: true });
  ok(!r.ok && /业务记录/.test(r.msg), '　删完同一微信换公司再注册：拒');
  r = await call('o-bt', { action: 'removeUser', id: 'u-s2' });
  ok(r.ok && !S.users.some(u => u._id === 'u-s2'), '名下没单的：照旧物理删');
  S.users = S.users.filter(u => u._id !== 'u-a2');
  r = await reg('o-a2', '13900009902', { role: 'guest', company: B, join: true });
  ok(!r.ok && /业务记录/.test(r.msg), '★ 1 已被物理删的账号（没有 users 记录）换公司再注册：按 openid 数到单，拒（' + (r.ok ? '放行了' : r.msg) + '）');
  r = await reg('o-a2', '13900009903', { role: 'keeper', orgUnit: '集采分公司' });
  ok(!r.ok && /业务记录/.test(r.msg), '　同一微信改注册内部岗：名下有客户单据，拒');
  r = await reg('o-a2', '13900009904', { role: 'guest', company: A, join: true });
  ok(r.ok || !/业务记录/.test(r.msg || ''), '　回原公司再申请：不被这条拦');
  // 口径 2：内部岗之间换岗不管（走 F10）；隔离返修 9：换单位且名下有单的拒
  seed();
  S.plans.push({ _id: 'PS', _openid: 'o-s1', byRole: 'sales', companyKey: INTERNAL, customerName: A, schemeCode: 'SH-S', status: 'pending', rows: [], createTime: new Date() });
  Object.assign(S.users.find(u => u._id === 'u-s1'), { status: 'removed' });
  r = await reg('o-s1', '13900009905', { role: 'keeper', orgUnit: '集采分公司' });
  ok(r.ok || !/业务记录/.test(r.msg || ''), '口径 2：内部岗换内部岗（同单位），止血不管（' + (r.ok ? '放行' : r.msg) + '）');
  seed();
  S.plans.push({ _id: 'PS', _openid: 'o-s1', byRole: 'sales', companyKey: INTERNAL, customerName: A, schemeCode: 'SH-S', status: 'pending', rows: [], createTime: new Date() });
  Object.assign(S.users.find(u => u._id === 'u-s1'), { status: 'removed' });
  r = await reg('o-s1', '13900009906', { role: 'sales', orgUnit: '贸易分公司' });
  ok(!r.ok && /换单位/.test(r.msg), '★ 隔离 9：被移除的内部账号换单位重新申请、名下有单：拒（' + (r.ok ? '放行了' : r.msg) + '）');

  console.log('\n★ 哨兵公司名（r95_hash，高危）');
  seed();
  for (const nm of ['#internal', '#Internal', '＃ＩＮＴＥＲＮＡＬ', ' # internal ']) {
    const oid = 'o-h' + (seq++);
    r = await reg(oid, '1390000' + String(8000 + seq), { role: 'guest', company: nm });
    ok(!r.ok && /不能以 # 开头/.test(r.msg), '　注册公司名「' + nm + '」：拒（' + (r.ok ? '放行了' : r.msg) + '）');
  }
  S.users.push(U('s3', 'sales', { orgUnit: '集采分公司' }));
  S.plans.push({ _id: 'PS3', _openid: 'o-s3', byRole: 'sales', companyKey: INTERNAL, customerName: A, schemeCode: 'SH-S3', status: 'pending', rows: [], createTime: new Date() });
  S.users.push(U('hx', 'guest', { company: '#internal', companyKey: '#internal', companyRole: 'owner' }));   // 老版本已经放进来的
  r = await call('o-hx', { action: 'myPlans' });
  ok(r.ok && !(r.data || []).some(p => /SH-S3/.test(p.schemeCode)), '★ 已经是「#internal」公司的客户：myPlans 一张业务经理的计划都看不到');
  r = await call('o-hx', { action: 'qPlanDoc', id: 'PS3' });
  ok(!r.ok, '　按单号查业务经理的计划：拦');
  r = await call('o-hx', { action: 'applyPlanWithdraw', planId: 'PS3', reason: '试试看撤回' });
  ok(!r.ok, '　对业务经理的计划发撤回：拦');
  r = await aiCall('o-hx', { action: 'approveRisk', planId: 'PS3' });
  ok(!r.ok, '　AI：拦');
  const SRCH = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
  ok(/const CO_INTERNAL = \{ internal: true \};/.test(SRCH) && /companyKey: asCustomer \? coKeyOf\(me\) : CO_INTERNAL/.test(SRCH), '　哨兵是对象 { internal:true }（normCompanyKey 永远产生不出来）');

  // 隔离返修 1：零宽字符——A 的公司名前后加一个就想注册出显示一样的第二个主账号
  // 隔离返修 7：审查员 r97_zw 的 10 个（格式字符 \p{Cf} + 韩文填充 + 盲文空白 + U+034F）
  for (const zw of ['\u200B', '\u200D', '\uFEFF', '\u2060', '\u180E', '\u200E', '\u200F', '\u202A', '\u202E', '\u3164', '\u115F', '\u2800', '\u034F', '\u061C']) {
    const oid = 'o-z' + (seq++);
    r = await reg(oid, '1390000' + String(8500 + seq), { role: 'guest', company: zw + A + zw });
    ok(SAME(r), '　公司名前后加零宽字符 U+' + zw.charCodeAt(0).toString(16).toUpperCase() + '：认成同一家（转加入申请），不是第二个主账号');
  }

  // 审核线上只读统计：SJTH-202608-006 的 customerName 是「山西立昂钢铁\n有限公司」——换行、制表、全角空格都要清
  r = await reg('o-nl' + (seq++), '1390000' + String(8900 + seq), { role: 'guest', company: '山西甲钢铁\n有限\t公司' });
  ok(SAME(r), '　公司名中间夹换行 / 制表：认成同一家（' + (r.ok ? (r.data.companyExists ? '转加入申请' : '新主账号') : r.msg) + '）');
  const outNL = MIG.plan({ customer_stock_jobs: [{ _id: 'NL', code: 'KC-NL', customerOpenid: 'o-a1', company: '山西甲钢铁\n有限公司', createTime: new Date() }], customer_stock_ledger: [], plans: [], orders: [] },
    { 'o-a1': { _openid: 'o-a1', role: 'guest', status: 'active', companyKey: A } });
  ok(outNL.fixes.some(f => f.id === 'NL'), '　迁移交叉核对：单上公司名夹换行也认得出（不误进人工）');
  const outNO = MIG.plan({ customer_stock_jobs: [], customer_stock_ledger: [], plans: [{ _id: 'NU', _openid: 'o-ghost', customerName: A, schemeCode: 'SH-GHOST', createTime: new Date() }], orders: [] }, {});
  ok(!outNO.fixes.length && outNO.rep.notCustomer.plans.includes('SH-GHOST') || outNO.rep.manual.plans.some(x => /SH-GHOST/.test(x)), '　提交人查不到记录的计划（线上 30 张那种）：不自动补 companyKey');

  // 隔离审查（审核线上核实）：那 30 张「提交人查不到」的计划其实是运维的老账号录的——users 那条没有 _openid，uid / oldOpenid 才对得上。
  // 迁移按三个字段都认：认出是运维（内部岗）→ 内部单，不补 companyKey、也不进客户人工清单
  const adminU = { uid: 'oRZ-admin', oldOpenid: 'ocA-admin', role: 'admin', status: 'active', name: '运维' };
  const uo = { 'oRZ-admin': adminU, 'ocA-admin': adminU };
  const outAd = MIG.plan({ customer_stock_jobs: [], customer_stock_ledger: [], orders: [], plans: [
    { _id: 'AD1', _openid: 'ocA-admin', customerName: A, schemeCode: 'SH-AD1', createTime: new Date() }, { _id: 'AD2', _openid: 'oRZ-admin', customerName: B, schemeCode: 'SH-AD2', createTime: new Date() }] }, uo);
  ok(!outAd.fixes.length && outAd.rep.notCustomer.plans.join() === 'SH-AD1,SH-AD2' && !outAd.rep.manual.plans.length, '★ 运维老账号（按 uid / oldOpenid 认）录的计划：认成内部单，不补、不进客户人工清单');
  const MIGS = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/migrateCompanyKey0923/index.js'), 'utf8');
  ok(/\[u\._openid, u\.uid, u\.oldOpenid\]\.filter\(Boolean\)\.forEach\(function \(x\) \{ userOf\[String\(x\)\] = u; \}\)/.test(MIGS), '　迁移建人表时三个字段（_openid / uid / oldOpenid）都认');

  console.log('\n3 业务经理录的计划');
  seed();
  S.users.push(U('s3', 'sales', { orgUnit: '集采分公司' }));
  S.plans.push({ _id: 'PS3', _openid: 'o-s3', byRole: 'sales', companyKey: INTERNAL, customerName: A, schemeCode: 'SH-S3', status: 'pending', rows: [], createTime: new Date(), trucks: [], truckNo: '晋A11111', driver: '老张', driverPhone: '13811112222', driverIdNo: '110101199001011234' },
    { _id: 'PS3old', _openid: 'o-s3', byRole: 'sales', customerName: A, schemeCode: 'SH-S3OLD', status: 'pending', rows: [], createTime: new Date() },
    { _id: 'PA1', _openid: 'o-a1', byRole: 'guest', companyKey: A, customerName: A, schemeCode: 'SH-A1', status: 'customer_submitted', rows: [], createTime: new Date(), truckNo: '晋A22222', driver: '老李', driverPhone: '13833334444', driverIdNo: '110101199001015678' });
  // 2026-09-24 设计 d251：换岗位先查在途——两张计划还待审批，先拒；置成已取消（不算在途、仍是名下的单）再核 I8 那两条，之后还原
  r = await call('o-ad', { action: 'setUserRole', id: 'u-s3', role: 'keeper', orgUnit: '集采分公司' });
  ok(!r.ok && /名下还有进行中的单子/.test(r.msg), '★ 换岗位、名下有在途计划：先按在途拒（' + r.msg + '）');
  S.plans.filter(p => p._openid === 'o-s3').forEach(p => { p.status = 'canceled'; });
  r = await call('o-ad', { action: 'setUserRole', id: 'u-s3', role: 'guest', company: '山西丙新公司有限公司' });
  ok(!r.ok && /业务记录/.test(r.msg), '★ setUserRole 业务经理（名下有单）改客户：拒（' + r.msg + '）');
  r = await call('o-ad', { action: 'setUserRole', id: 'u-s3', role: 'keeper', orgUnit: '集采分公司' });
  ok(r.ok, '　改成内部别的岗：不拦（口径 2，走 F10）');
  S.plans.filter(p => p._openid === 'o-s3').forEach(p => { p.status = 'pending'; });   // 下面几条要它们还在待审批（造数还原）
  Object.assign(S.users.find(u => u._id === 'u-s3'), { role: 'guest', company: A, companyKey: A, companyRole: 'staff' });   // 模拟老版本已经改成 A 的客户
  r = await call('o-a1', { action: 'myPlans' });
  const codes = ((r.data || [])).map(p => p.schemeCode);
  ok(r.ok && codes.includes('SH-A1') && !codes.includes('SH-S3') && !codes.includes('SH-S3OLD'), '★ 客户看不到业务经理录的计划（哨兵 / 老单 byRole 内部岗都排除）（' + codes.join(',') + '）');
  r = await call('o-a1', { action: 'qPlanDoc', id: 'PS3old' });
  ok(!r.ok, '　按单号查业务经理的老计划：拦');
  r = await aiCall('o-a1', { action: 'approveRisk', planId: 'PS3old' });
  ok(!r.ok, '★ 10 AI approveRisk 同口径：拦');
  const me1 = Object.assign({}, S.users.find(u => u._id === 'u-a1'), { _coIds: ['o-a1', 'o-a2', 'o-s3'], _coKey: A });
  const gp = AID.guestPlansFrom(S.plans, me1).map(p => p.code);
  ok(gp.includes('SH-A1') && !gp.includes('SH-S3') && !gp.includes('SH-S3OLD'), '★ 10 AI 客户计划唯一出口 guestPlansFrom 同口径（' + gp.join(',') + '）');
  const AIS = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/assistant.js'), 'utf8');
  ok((AIS.match(/guestPlansFrom\(/g) || []).length >= 1 && !/me\._coIds[^\n]*_openid/.test(AIS), '　AI 助手的客户计划只从 guestPlansFrom 取（没有另一条按 _coIds 直查的路）');
  // 口径审查 4（审核定）：qPlanSuggest 客户只汇总本公司的计划，给全号、页面一点就带齐；业务经理录的（别人的司机）一个都不带出
  r = await call('o-a1', { action: 'qPlanSuggest' });
  const drs = (r.data || {}).drivers || [];
  const dv = drs.find(d => d.driver === '老李') || {};
  // 2026-09-24 §四 选 B（审核定，替代口径审查 4）：客户拿打码号，提交时服务端代填全号（d210 ③ 测代填）
  ok(r.ok && dv.phone === '138****4444' && /\*/.test(dv.idNo) && !drs.some(d => d.driver === '老张'), '★ qPlanSuggest：本公司计划的司机只给打码号，业务经理录的计划的司机不带出（' + drs.map(d => d.driver + ' ' + d.phone).join(',') + '）');
  r = await call('o-b1', { action: 'qPlanSuggest' });
  ok(r.ok && !((r.data || {}).drivers || []).length, '★ 隔离 4：乙公司调 qPlanSuggest 拿不到甲公司的任何司机（' + ((r.data || {}).drivers || []).map(d => d.driver).join(',') + '）');
  const PJ = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/plan/index.js'), 'utf8');
  ok(/driver: x\.driver \|\| '', driverPhone: x\.phone \|\| '', driverIdNo: x\.idNo \|\| ''/.test(PJ) && /maskPhone\(x\.phone\), maskId\(x\.idNo\)/.test(PJ), '　提计划页：一点就带齐全号，列表上照旧打码显示');

  console.log('\n2 车辆记录');
  seed();
  S.users.find(u => u._id === 'u-a2').companyKey = B; S.users.find(u => u._id === 'u-a2').company = B;   // a2 已在乙
  const d0 = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  S.customer_stock_jobs.push({ _id: 'JA', code: 'KC-A', customerOpenid: 'o-a2', company: A, companyKey: A, direction: 'in', status: 'completed', truck: '晋A55555', date: d0, rows: [{ spec: 'Φ16×9000', pieces: 5, weight: 10 }], driver: '王', driverPhone: '13855556666', logs: [] });
  r = await call('o-b1', { action: 'qVehicle', truck: '晋A55555' });
  ok(r.ok && r.data.trips.length === 0, '★ 乙看不到甲的存货车（提交人现在在乙也不行）（' + (r.data && r.data.trips.length) + ' 趟）');
  r = await call('o-a1', { action: 'qVehicle', truck: '晋A55555' });
  ok(r.ok && r.data.trips.length === 1 && /\*/.test(r.data.trips[0].phone || ''), '　甲看得到、电话打码（' + (r.data.trips[0] || {}).phone + '）');
  r = await call('o-b1', { action: 'qTruckHint', truck: '晋A55555' });
  ok(r.ok && !r.data, '★ qTruckHint：乙拿甲的车号什么都带不出（别家数据）');
  r = await call('o-a1', { action: 'qTruckHint', truck: '晋A55555' });
  ok(r.ok && r.data && r.data.phoneFill === '' && /\*/.test(r.data.phone), '　甲带本公司的车：显示打码、不下发全号（§四 B：提交时服务端代填）');
  r = await call('o-k', { action: 'qTruckHint', truck: '晋A55555' });
  ok(r.ok && r.data && r.data.phoneFill === '13855556666', '　库管照旧能带出全号');

  console.log('\n4 出账余额按单据 companyKey');
  seed();
  S.users.find(u => u._id === 'u-a2').companyKey = B; S.users.find(u => u._id === 'u-a2').company = B;
  S.customer_stock_ledger.push({ _id: 'L1', customerOpenid: 'o-a1', companyKey: A, direction: 'in', spec: 'Φ16×9000', pieces: 10, weight: 20 });
  S.customer_stock_jobs.push({ _id: 'JO', code: 'KC-O', customerOpenid: 'o-a2', company: A, companyKey: A, direction: 'out', status: 'keeper_confirm', truck: '晋A66666', exported: true,
    rows: [{ spec: 'Φ16×9000', pieces: 8, weight: 16 }], actualRows: [{ spec: 'Φ16×9000', pieces: 8, weight: 16 }], wenxiBills: [{ truck: '晋A66666', bill: ['b'] }], logs: [] });
  r = await call('o-k', { action: 'confirmCustStock', id: 'JO' });
  const jo = S.customer_stock_jobs.find(j => j._id === 'JO');
  ok(r.ok && !(jo.overdrawW > 0), '★ 甲的出库单（提交人已去乙）：余额按甲公司的台账算，不误报超出（overdrawW=' + (jo.overdrawW || 0) + '）');

  console.log('\n5 老单通知按单上公司核');
  seed();
  S.users.find(u => u._id === 'u-a2').companyKey = B; S.users.find(u => u._id === 'u-a2').company = B;
  S.customer_stock_jobs.push({ _id: 'JL', code: 'KC-L', customerOpenid: 'o-a2', company: A, direction: 'in', status: 'pending_approval', truck: '晋A77777', rows: [{ spec: 'Φ16×9000', pieces: 5, weight: 10 }], logs: [] });
  S.__sent = [];
  await call('o-bt', { action: 'reviewCustStock', id: 'JL', pass: false, note: '车号不对' });
  let to = S.__sent.map(x => x.arg && x.arg.touser).filter(Boolean);
  ok(!to.includes('o-a2') && to.includes('o-a1'), '★ 老单（没 companyKey）：提交人已不在单上那家，改发那家主账号（' + to.join(',') + '）');
  // 隔离返修 2：老计划没有 byRole（线上 32 张都这样）、提交人是业务经理 → 只发本人，不按 customerName 发到客户公司
  S.plans.push({ _id: 'PSOLD', _openid: 'o-s1', customerName: A, schemeCode: 'SH-SOLD', status: 'pending', salesOpenid: 'o-s1', orgUnit: '集采分公司', rows: [{ spec: 'Φ16×9000', weight: 5 }], totalWeight: 5, createTime: new Date() });
  S.__sent = [];
  await call('o-bt', { action: 'reviewPlan', id: 'PSOLD', pass: false, note: '先不批' });
  to = S.__sent.map(x => x.arg && x.arg.touser).filter(Boolean);
  ok(!to.includes('o-a1') && !to.includes('o-a2'), '★ 隔离 2：业务经理录的老计划（没 byRole）驳回通知不发到客户公司（' + (to.join(',') || '无') + '）');

  console.log('\n7 在册人员');
  seed();
  r = await call('o-bb', { action: 'activeUsers' });
  const bbSee = (r.data || []).map(u => u.name);
  ok(r.ok && bbSee.includes('s1') && !bbSee.includes('s2') && !bbSee.includes('a1') && !bbSee.includes('k'), '★ 分公司领导：只本单位内部人员，没有客户（' + bbSee.join(',') + '）');
  r = await call('o-bt', { action: 'activeUsers' });
  ok(r.ok && (r.data || []).some(u => u.name === 'a1'), '　公司领导：照旧全部（含客户）');

  console.log('\n8 迁移人工清单');
  const t0 = new Date('2026-09-01T00:00:00Z'), t1 = new Date('2026-09-10T00:00:00Z');
  const userOf = {
    'o-late': { _openid: 'o-late', role: 'guest', status: 'active', companyKey: A, applyTime: t1 },
    'o-rc': { _openid: 'o-rc', role: 'guest', status: 'active', companyKey: A, roleChangeAt: t1 },
    'o-ret': { _openid: 'o-ret', role: 'guest', status: 'retired', companyKey: A },
    'o-now': { _openid: 'o-now', role: 'guest', status: 'active', companyKey: A, applyTime: t0 }
  };
  const docs = {
    customer_stock_jobs: [{ _id: 'M1', code: 'KC-LATE', customerOpenid: 'o-late', company: A, createTime: t0 }, { _id: 'M2', code: 'KC-RC', customerOpenid: 'o-rc', company: A, createTime: t1 },
      { _id: 'M3', code: 'KC-RET', customerOpenid: 'o-ret', company: A, createTime: t1 }, { _id: 'M4', code: 'KC-OK', customerOpenid: 'o-now', company: A, createTime: t1 },
      { _id: 'M5', code: 'KC-NOTIME', customerOpenid: 'o-now', company: A }],
    customer_stock_ledger: [{ _id: 'ML', jobId: 'M4', customerOpenid: 'o-now', direction: 'in', spec: 'Φ16×9000', weight: 20 }],
    plans: [{ _id: 'MP', _openid: 'o-now', byRole: 'sales', customerName: A, schemeCode: 'SH-SALESNOWGUEST', createTime: t1 },
      { _id: 'MP2', _openid: 'o-now', customerName: A, schemeCode: 'SH-WASSALES', createTime: t1, logs: [{ byOpenid: 'o-now', byRole: 'sales', act: '录入计划' }] }], orders: []
  };
  const out = MIG.plan(docs, userOf);
  const man = out.rep.manual.customer_stock_jobs.join('；');
  ok(/KC-LATE：提交人账号建号晚于单据/.test(man) && /KC-RC：提交人账号改过岗位/.test(man) && /KC-RET：提交人账号状态 retired/.test(man), '★ 8 建号晚于单据 / 改过岗位 / retired → 人工（' + man + '）');
  ok(/KC-NOTIME：单据没有建单时间/.test(man) && out.rep.manual.plans.some(x => /SH-WASSALES：提交人曾以内部岗经手/.test(x)), '★ 隔离 4：没有 createTime → 人工；提交人曾以内部岗经手这张单 → 人工');
  ok(out.fixes.some(f => f.id === 'M4') && !out.fixes.some(f => f.id === 'MP') && out.rep.notCustomer.plans.includes('SH-SALESNOWGUEST'), '★ 8 byRole:sales 的计划一律不补（提交人现在是客户也不补）');
  ok(out.rep.balance && out.rep.balance.same === true && out.rep.balance.after[A]['Φ16×9000'] === 20, '　报表：每家公司逐规格余额 迁移前 = 迁移后（' + JSON.stringify(out.rep.balance.after) + '）');

  console.log('\n9 maskText / maskPhone');
  // 口径审查 3 + 隔离返修 3（审核定）：证件号 / 座机要带字样才打；打码只把数字换 *，格式原样
  const tx = maskText('身份证号：1101011990；证件号 1101 0119 9001 011234；身份证 110101199001011234；电话 13800001234；座机 0351-7654321');
  ok(tx === '身份证号：********90；证件号 1101 01** **** **1234；身份证 110101********1234；电话 138****1234；座机 ****-***4321', '★ 带字样的短号 / 带空格证件号 / 18 位 / 手机 / 座机打码，空格和 - 原样（' + tx + '）');
  // 口径审查 2（审核定）：不带字样的 18 位按身份证结构认（地区 + 合法日期 + 校验码），认得出就打，单号不误伤
  const t2 = maskText('司机身份证号由110101199003074514改为11010519491231002X');
  ok(!/110101199003074514|11010519491231002X/.test(t2), '★ 旧操作记录里不带冒号的身份证号（数字结尾 / X 结尾）都打码（' + t2 + '）');
  ok(maskText('单号 202609240000000001') === '单号 202609240000000001' && maskText('批次 123456789012345678') === '批次 123456789012345678' && maskText('日期串 110101202613401234') === '日期串 110101202613401234',
    '　18 位单号 / 批次 / 日期不合法的串：照原样（校验码、出生日期对不上）');
  ok(maskText('老证 110101900101123') === '老证 110101*****1123' && maskText('单号 202609240000123') === '单号 202609240000123', '★ §98 复核 4：老 15 位按结构认（地区 + 合法 yymmdd），认得出才打；日期不合法的 15 位单号照原样');
  ok(maskText('批号 03517654321') === '批号 03517654321' && maskText('编号 1234567890123456') === '编号 1234567890123456' && maskText('单号 SJTH-202609-001 共 20 吨') === '单号 SJTH-202609-001 共 20 吨',
    '　不带字样的：15～18 位纯数字串、0 开头的批号、普通单号都不动');
  const SRC = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
  const PROJ = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/proj.js'), 'utf8');   // 2026-10-23 问092-18：maskPhoneS 搬进了 proj.js
  const m = PROJ.match(/function maskPhoneS\(p\) \{[\s\S]*?\n\}/);
  const maskPhoneS = m ? new Function(m[0] + '; return maskPhoneS;')() : () => null;
  for (const [v, want] of [['13800001234', '138****1234'], ['0351-1234567', '********4567'], ['12345', '*2345'], ['123', '***'], ['', ''], ['138****1234', '138****1234']]) {
    ok(maskPhone(v) === want && maskPhoneS(v) === want, '　maskPhone / maskPhoneS「' + v + '」→「' + maskPhone(v) + '」/「' + maskPhoneS(v) + '」');
  }
  ok(/return maskPhoneS\(p\);/.test(SRC.slice(SRC.indexOf('function phoneFor'), SRC.indexOf('function phoneFor') + 800)), '　车辆记录的打码走 maskPhoneS（座机也打，口径审查 2）');
  const DJ = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/detail/index.js'), 'utf8'), AJ = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/approve/index.js'), 'utf8');
  // §102（设计 §101 复查 72）：改单对比的格子按字段类型打（piiVal：电话 → maskPhone、证件号 → maskId，座机也打），不再用 maskText（值不带字样认不出）
  ok(/from: piiField\(x\.label\) \? piiVal\(x\.label, x\.from\) : x\.from/.test(AJ) && /note: maskText\(l\.note/.test(DJ) && /from: piiField\(dd\.label\) \? piiVal\(dd\.label, dd\.from\) : dd\.from/.test(DJ), '　改单对比只对电话 / 证件号字段打码（按字段类型 piiVal），操作记录照旧走 maskText');

  console.log('\n隔离 8 bindPhone 查重');
  seed();
  Object.assign(S.users.find(u => u._id === 'u-a2'), { status: 'removed', phone: '13911112222' });
  S.users.push(U('nw', 'guest', { phoneVerified: false, phone: '' }));
  PHONE_MAP['c-o-nw'] = '13911112222';
  r = await call('o-nw', { action: 'bindPhone', code: 'c-o-nw' });
  ok(r.ok, '★ 已移除账号用过的号：新人能绑（同注册查重口径）' + (r.ok ? '' : '：' + r.msg));

  console.log(bad ? ('\n❌ d204 有 ' + bad + ' 处不对') : '\n✅ d204 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
