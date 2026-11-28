// d3751 · 2026-10-25 外部单位寄存 W13 · 手工入库「货主」行与货主下拉三组（云端桩）
// 钉住：① 货主下拉每项带 kind（自营／内部单位寄存／外部单位寄存），外部项带 ext:true；外部账号、非内部岗位只有自营
//       ② 手工入库（addOrder in）带 stockOwner：自营不写货主；外部货主写 stockOwner＋orgUnit＝stockHost＝对接单位（服务端按名册认，前端传不进来）
//       ③ 出库、直发带货主一律拒；无授权的货主、别家的外部货主、已停用货主、编造的名字与「不存在」同一句
// 反证：对 index.js 做「去掉关键行」改写再跑，必须变红；锚点找不到算失败
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const H = '贸易分公司', T = '天津分公司', X1 = '外部甲货栈', X2 = '外部乙货栈', X3 = '外部丙货栈';
const SPEC = 'Φ20×12000';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
let seq = 0;
const rid = () => 'rq-d3751-' + String(++seq).padStart(8, '0');
const js = x => JSON.stringify(x) || '';

function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('b', 'boss', { name: '总领导', orgUnit: '公司领导' }), U('bh', 'boss', { name: 'H领导', orgUnit: H }), U('bt', 'boss', { name: 'T领导', orgUnit: T }),
    U('sh', 'sales', { name: 'H业务', orgUnit: H }), U('st', 'sales', { name: 'T业务', orgUnit: T }), U('k', 'keeper', { orgUnit: H }), U('kt', 'keeper', { orgUnit: T }),
    U('s1', 'guest', { name: '甲业务', company: '甲公司', companyKey: 'k1', extConsignor: 'ext1', extRole: 'sales' }),
    U('gp', 'guest', { name: '普通客户', company: '某客户', companyKey: 'kP' })];
  S.ext_consignors = [
    { _id: 'ext1', name: X1, short: '甲', hostUnit: H, status: 'active', rates: [], rev: 1, logs: [] },
    { _id: 'ext2', name: X2, short: '乙', hostUnit: T, status: 'active', rates: [], rev: 1, logs: [] },
    { _id: 'ext3', name: X3, short: '丙', hostUnit: H, status: 'closed', rates: [], rev: 1, logs: [] }];
  S.orders = []; S.plans = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = []; S.notices = []; S.switches = [];
}
const call = (api, who, ev) => { as(who); return api.main(Object.assign({ reqId: rid() }, ev)); };
let tn = 0;
const inOrder = (api, who, owner, extra) => call(api, who, { action: 'addOrder', order: Object.assign({ mode: 'in', truck: '晋A3' + String(1000 + (++tn)), date: '2026-10-25', party: '某供货单位', items: [{ spec: SPEC, weight: 3, pieces: 1, purchasePrice: 3000 }] },
  owner === undefined ? {} : { stockOwner: owner }, extra || {}) });
const last = () => S.orders[S.orders.length - 1];

async function run(api) {
  const res = [], ok = (c, m) => res.push({ c: !!c, m });
  reset();
  let r = await call(api, 'o-k', { action: 'qPlanSuggest', ownersOnly: true });
  const L = r.ok ? r.data.stockOwners : [];
  ok(r.ok && L[0] && L[0].kind === 'self' && L[0].name === '', '1 下拉第一项自营 kind＝self（' + js(L).slice(0, 200) + '）');
  const xi = L.find(x => x.name === X1);
  ok(xi && xi.kind === 'ext' && xi.ext === true && /寄存/.test(xi.label), '2 对接单位库管的下拉里有外部甲货栈，kind＝ext、ext:true');
  ok(!L.find(x => x.name === X2) && !L.find(x => x.name === X3), '3 别的单位对接的外部货主、已停用货主不在下拉里');
  r = await call(api, 'o-b', { action: 'qPlanSuggest', ownersOnly: true });
  ok(r.ok && r.data.stockOwners.some(x => x.name === X1 && x.kind === 'ext') && r.data.stockOwners.some(x => x.name === X2 && x.kind === 'ext') && !r.data.stockOwners.some(x => x.name === X3), '4 公司领导看见两家在用的外部货主、看不见已停用的');
  ok(r.ok && r.data.stockOwners.filter(x => x.kind === 'internal').every(x => !x.ext), '5 内部单位寄存项 kind＝internal 且不带 ext 标');
  r = await call(api, 'o-s1', { action: 'qPlanSuggest', ownersOnly: true });
  ok(r.ok && r.data.stockOwners.length === 1 && r.data.stockOwners[0].kind === 'self', '6 外部账号下拉只有自营一项');
  r = await call(api, 'o-gp', { action: 'qPlanSuggest', ownersOnly: true });
  ok(r.ok && r.data.stockOwners.length === 1 && r.data.stockOwners[0].kind === 'self', '7 普通客户下拉只有自营一项');
  // ── 手工入库 ──
  const n8 = S.orders.length;
  r = await inOrder(api, 'o-k', undefined);
  ok(!r.ok && S.orders.length === n8 && /请先选货主账本|请更新小程序/.test(r.msg || ''), '8 不带货主字段：拒、不建单（问1014：新建入库必须显式带账本，不从默认补）（' + (r.msg || '') + '）');
  r = await inOrder(api, 'o-k', '');
  ok(r.ok && last() && !last().stockOwner, '9 货主传空串＝自营');
  r = await inOrder(api, 'o-k', X1);
  ok(r.ok && last() && last().stockOwner === X1 && last().stockHost === H && last().orgUnit === H, '10 对接单位库管选外部甲货栈入库：写货主、对接单位、orgUnit（' + (r.msg || js(last())).slice(0, 200) + '）');
  const n1 = S.orders.length;
  for (const [who, owner, nm] of [['o-kt', X1, '别单位库管选甲货栈'], ['o-k', X2, '对接单位库管选乙货栈'], ['o-k', X3, '选已停用的丙货栈'], ['o-k', '编造单位', '编造的货主名'], ['o-k', 'x'.repeat(5), '随便五个字']]) {
    const x = await inOrder(api, who, owner);
    if (x.ok) ok(false, '11 ' + nm + ' 竟然成功'); else ok(/无权限或不存在|没有这个单位寄存货的入库权限/.test(x.msg || ''), '11 ' + nm + ' 拒（' + x.msg + '）');
  }
  ok(S.orders.length === n1, '12 被拒的不落单');
  r = await call(api, 'o-sh', { action: 'addOrder', order: { mode: 'out', truck: '晋A39999', date: '2026-10-25', party: '某客户', stockOwner: X1, items: [{ spec: SPEC, weight: 1, pieces: 1, salePrice: 3300 }] } });
  ok(!r.ok && S.orders.length === n1, '13 业务经理出库带货主拒（' + (r.msg || '') + '）');
  r = await call(api, 'o-sh', { action: 'addOrder', order: { mode: 'direct', truck: '晋A39998', date: '2026-10-25', party: '某客户', address: '运城', projectName: '某项目', stockOwner: X1, items: [{ spec: SPEC, weight: 1, pieces: 1, salePrice: 3300 }] } });
  ok(!r.ok && S.orders.length === n1, '13b 业务经理直发带货主拒（问1089-14：出库单可选本人线单位，直发仍只有入库有货主；' + (r.msg || '') + '）');
  r = await inOrder(api, 'o-s1', X1);
  ok(!r.ok && S.orders.length === n1, '15 外部账号自己录入库：拒（' + (r.msg || '') + '）');
  r = await inOrder(api, 'o-kt', X2);
  ok(r.ok && last().stockOwner === X2 && last().stockHost === T, '16 天津库管选乙货栈入库，对接单位由服务端认成天津（' + (r.msg || '') + '）');
  r = await inOrder(api, 'o-k', X1, { stockHost: T, orgUnit: T });
  ok(r.ok && last().stockHost === H && last().orgUnit === H, '17 前端硬塞 stockHost／orgUnit 不认，仍按名册＝对接单位');
  return res;
}

const IM = {
  perm_gate: ["if (!xi || (await extApi().extGranted(me, 'submit', extCtx())).indexOf(wantOwner) < 0) return fail(nopeFor(me, '没有这个单位寄存货的入库权限'));", ''],
  in_only: ["if (mode !== 'in' || hold) return fail('只有入库单可以选货主');", ''],
  host_write: ["if (inHost) data.stockHost = inHost;", ''],
  kind_ext: ["kind: isExt ? ", "kind: false ? "]
};
(async () => {
  console.log('\n【d3751】外部单位寄存 W13：手工入库货主行、货主下拉三组');
  let bad = 0;
  const base = await run(load('cloudfunctions/api/index.js'));
  base.forEach(x => { console.log((x.c ? '  ✅ ' : '  ❌ ') + x.m); if (!x.c) bad++; });
  for (const k of Object.keys(IM)) {
    let m;
    try { m = await run(load('cloudfunctions/api/index.js', { replace: [{ from: IM[k][0], to: IM[k][1] }] })); } catch (e) { console.log('  ❌ 反证 ' + k + '：' + e.message); bad++; continue; }
    const red = m.filter(x => !x.c).length;
    console.log('  ' + (red ? '✅' : '❌') + ' 反证 ' + k + '：撤掉后 ' + (red ? red + ' 条变红' : '没变红'));
    if (!red) bad++;
  }
  console.log(bad ? '\n❌ d3751 有 ' + bad + ' 处不对' : '\n✅ d3751 全部通过');
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
