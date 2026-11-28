// d3750 · 2026-10-25 外部单位寄存 W08v2 · 绑定外部账号时单选岗位（业务经理｜领导）（云端桩）
// 钉住：① 绑定必须带合法岗位，缺了、乱写、只写一半一律拒；一个货主可绑多个账号，一个账号一个岗位
//       ② 同货主同岗位重复绑＝不变；同货主改岗、换绑别家、解绑都留账号日志和操作日志，解绑清掉岗位
//       ③ 只运维和公司领导能绑；业务经理、分公司领导、外部账号自己都不行
//       ④ 已绑列表带岗位，待绑候选不带；没选岗位的外部账号提不了计划、看不了待审批
// 反证：对 extconsign.js 做「去掉关键行」改写再跑，必须变红；锚点找不到算失败
const path = require('path'), fs = require('fs'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const { load, S, as } = require('./load');
const H = '物资贸易总部', T = '天津分公司', X1 = '外部甲货栈', X2 = '外部乙货栈';
const NOPE = '无权限或不存在';
const EXTF = path.join(__dirname, '../cloudfunctions/api/extconsign.js');
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
let seq = 0;
const rid = () => 'rq-d3750-' + String(++seq).padStart(8, '0');
const js = x => JSON.stringify(x) || '';
const usr = id => S.users.find(u => u._id === 'u-' + id);

function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('b', 'boss', { name: '总领导', orgUnit: '公司领导' }), U('bh', 'boss', { name: 'H领导', orgUnit: H }), U('sh', 'sales', { name: 'H业务', orgUnit: H }),
    U('g1', 'guest', { name: '甲一', company: '甲公司', companyKey: 'k1', phone: '13900001001' }), U('g2', 'guest', { name: '甲二', company: '甲公司', companyKey: 'k1', phone: '13900001002' }),
    U('g3', 'guest', { name: '乙一', company: '乙公司', companyKey: 'k2', phone: '13900001003' }), U('gn', 'guest', { name: '未启用', company: '丙公司', companyKey: 'k3', phone: '13900001004', status: 'pending' }),
    U('gi', 'guest', { name: '没选岗位', company: '丁公司', companyKey: 'k4', phone: '13900001005', extConsignor: 'ext1' })];
  S.ext_consignors = [
    { _id: 'ext1', name: X1, short: '甲', hostUnit: H, status: 'active', rates: [], rev: 1, logs: [] },
    { _id: 'ext2', name: X2, short: '乙', hostUnit: T, status: 'active', rates: [], rev: 1, logs: [] }];
  S.orders = [{ _id: 'in-x1', code: 'RK-1', mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: 'Φ20×12000', weight: 30, pieces: 0 }], totalWeight: 30, stockOwner: X1, orgUnit: H, stockHost: H }];
  S.plans = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = []; S.notices = []; S.switches = [];
}
const call = (api, who, ev) => { as(who); return api.main(Object.assign({ reqId: rid() }, ev)); };
const bind = (api, who, uid, cid, role) => call(api, who, Object.assign({ action: 'bindExtUser', userId: 'u-' + uid, consignorId: cid }, role === undefined ? {} : { extRole: role }));

async function run(api) {
  const res = [], ok = (c, m) => res.push({ c: !!c, m });
  reset();
  let r = await bind(api, 'o-a', 'g1', 'ext1');
  ok(!r.ok && /岗位/.test(r.msg || '') && !usr('g1').extConsignor, '1 绑定不带岗位：拒，账号原样（' + r.msg + '）');
  for (const bad of ['', 'admin', 'boss ', 'BOSS', 'manager', '领导']) {
    r = await bind(api, 'o-a', 'g1', 'ext1', bad);
    if (r.ok || usr('g1').extConsignor) ok(false, '2 乱写岗位「' + bad + '」竟然通过');
  }
  ok(!usr('g1').extConsignor && !usr('g1').extRole, '2 乱写岗位全拒');
  r = await bind(api, 'o-a', 'g1', 'ext1', 'sales');
  ok(r.ok && usr('g1').extConsignor === 'ext1' && usr('g1').extRole === 'sales', '3 绑业务经理岗成功');
  r = await bind(api, 'o-b', 'g2', 'ext1', 'boss');
  ok(r.ok && usr('g2').extConsignor === 'ext1' && usr('g2').extRole === 'boss', '4 公司领导也能绑；同一货主再绑第二个账号（领导岗）');
  r = await bind(api, 'o-a', 'g1', 'ext1', 'sales');
  ok(r.ok && r.data.unchanged === true && usr('g1').logs.length === 1, '5 同货主同岗位重复绑：不变，不多记日志');
  r = await bind(api, 'o-a', 'g1', 'ext1', 'boss');
  ok(r.ok && usr('g1').extRole === 'boss' && usr('g1').logs.length === 2 && S.oplogs.some(o => /改外部岗位/.test(js(o))), '6 同货主改岗：岗位更新，账号日志与操作日志都有（' + (r.msg || '') + '）');
  r = await bind(api, 'o-a', 'g1', 'ext2', 'sales');
  ok(r.ok && usr('g1').extConsignor === 'ext2' && usr('g1').extRole === 'sales' && S.oplogs.some(o => /换绑/.test(js(o))), '7 换绑别家：货主、岗位一起换');
  r = await bind(api, 'o-a', 'g1', '');
  ok(r.ok && !usr('g1').extConsignor && usr('g1').extRole === '' && S.oplogs.some(o => /解绑/.test(js(o))), '8 解绑：货主、岗位都清，留痕');
  r = await bind(api, 'o-a', 'g1', '', 'boss');
  ok(r.ok && !usr('g1').extConsignor && usr('g1').extRole === '', '9 解绑时带的岗位不收');
  // 权限
  for (const [who, nm] of [['o-sh', '业务经理'], ['o-bh', '分公司领导'], ['o-g2', '外部领导岗自己']]) {
    const x = await bind(api, who, 'g3', 'ext2', 'boss');
    ok(!x.ok && (x.msg === NOPE || (who === 'o-g2' && x.msg === '客户账号无权进行此操作')) && !usr('g3').extConsignor, '10 ' + nm + ' 绑账号：拒（外部账号被客户网关先拦，其余同一句）（' + (x.msg || '') + '）');
  }
  r = await bind(api, 'o-a', 'sh', 'ext1', 'sales');
  ok(!r.ok && /客户账号/.test(r.msg || ''), '11 内部账号不能绑');
  r = await bind(api, 'o-a', 'gn', 'ext1', 'sales');
  ok(!r.ok && /未启用/.test(r.msg || ''), '12 未启用账号不能绑');
  r = await bind(api, 'o-a', 'g3', 'nope', 'sales');
  ok(!r.ok, '13 不存在的货主拒');
  // 列表
  r = await call(api, 'o-a', { action: 'qExtBound', id: 'ext1' });
  const bl = r.ok ? r.data.list : [];
  ok(r.ok && bl.some(x => x.id === 'u-g2' && x.extRole === 'boss') && bl.some(x => x.id === 'u-gi' && x.extRole === ''), '14 已绑列表带岗位，没选岗位的账号岗位为空串（' + js(bl).slice(0, 200) + '）');
  r = await call(api, 'o-a', { action: 'qExtBindable' });
  ok(r.ok && r.data.list.length > 0 && r.data.list.every(x => !('extRole' in x)) && !js(r).includes('13900001001'), '15 待绑候选不带岗位、不带整号');
  // 岗位生效
  r = await call(api, 'o-gi', { action: 'submitPlan', salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self', consign: true, truckNo: '晋A21111',
    rows: [{ cat: '螺纹钢', spec: 'Φ20×12000', weight: 2, quotePrice: 0 }] });
  ok(!r.ok && r.msg === NOPE && S.plans.length === 0, '16 没选岗位的外部账号提不了计划（' + (r.msg || '') + '）');
  r = await call(api, 'o-gi', { action: 'qExtPlans', seg: 'todo' });
  ok(!r.ok && r.msg === NOPE, '17 没选岗位的外部账号看不了待审批');
  r = await call(api, 'o-g2', { action: 'qExtPlans', seg: 'todo' });
  ok(r.ok && r.data.name === X1, '18 领导岗账号读待审批段成功');
  await bind(api, 'o-a', 'g2', 'ext1', 'sales');
  r = await call(api, 'o-g2', { action: 'qExtPlans', seg: 'todo' });
  ok(!r.ok && r.msg === NOPE, '19 改成业务经理岗后，立刻看不了待审批段');
  return res;
}

function loadWith(extMut) {
  let src = fs.readFileSync(EXTF, 'utf8');
  extMut.forEach(p => { if (src.indexOf(p[0]) < 0) throw new Error('锚点没找到：' + p[0]); src = src.split(p[0]).join(p[1]); });
  const m = new Module(EXTF, null); m.filename = EXTF; m.paths = Module._nodeModulePaths(path.dirname(EXTF)); m._compile(src, EXTF);
  global.__EXTMOD = m.exports;
  return load('cloudfunctions/api/index.js', { replace: [{ from: "require('./extconsign.js')", to: 'global.__EXTMOD' }] });
}
const EM = {
  role_required: [["if (cid && EXT_ROLES.indexOf(role) < 0) return fail('请选岗位：业务经理或领导');", '']],
  role_clear: [["extRole: cid ? role : '', extBoundBy", 'extBoundBy']],
  same_unchanged: [["if (old === cid && (!cid || oldRole === role)) return", 'if (false) return']],
  bind_gate: [["if (!(isAdmin(me) || topBoss(me))) return nope();\n    const uid", 'const uid']],
  bound_role: [["extRole: String(u.extRole || '') });", '});']],
  bindable_role: [["company: String(u.company || ''), phoneTail: String(u.phone || '').slice(-4) }; };", "company: String(u.company || ''), extRole: String(u.extRole || ''), phoneTail: String(u.phone || '').slice(-4) }; };"]]
};
(async () => {
  console.log('\n【d3750】外部单位寄存 W08v2：绑定账号单选岗位');
  let bad = 0;
  const base = await run(load('cloudfunctions/api/index.js'));
  base.forEach(x => { console.log((x.c ? '  ✅ ' : '  ❌ ') + x.m); if (!x.c) bad++; });
  for (const k of Object.keys(EM)) {
    let m;
    try { m = await run(loadWith(EM[k])); } catch (e) { console.log('  ❌ 反证 ' + k + '：' + e.message.split('\n')[0]); bad++; continue; }
    const red = m.filter(x => !x.c).length;
    console.log('  ' + (red ? '✅' : '❌') + ' 反证 ' + k + '：撤掉后 ' + (red ? red + ' 条变红' : '没变红'));
    if (!red) bad++;
  }
  console.log(bad ? '\n❌ d3750 有 ' + bad + ' 处不对' : '\n✅ d3750 全部通过');
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
