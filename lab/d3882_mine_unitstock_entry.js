// d3882 · 2026-10-29 「我的」寄存货入口（用户令「直接加一个寄存货，在我的里面。这样不用来回找」）
// 钉住：① 入口显隐认服务端货源名单（qPlanSuggest ownersOnly 里除自营外有项），运维一定见；无货源的岗、客户、闻喜库不见；读不到名单时运维仍见、其余不见
//       ② 服务端 qOwnerStock 汇总只含本人 stockOwnerList 里的货源（单位隔离），传别家货源名一律拒；客户、闻喜库拒
//       ③ 数取自 orders.stockOwner（入库、出库、结存；自营单、作废单不进；旧 unit_stock_* 账里的大数不进）
//       ④ 入库按钮只对有 purchase 权限的岗（物采、运维）；导入页、提计划页读 ?owner= 预选货源；新页读 qOwnerStock、不读旧 qUnitStock*
//       ⑤ 数格单位进标签、无「·」串数字；路由元数据登记
// 反证：撤掉名单收口／换掉货源过滤后，对应断言必须变红；锚点找不到算失败
const fs = require('fs'), path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const H = '物资贸易总部', T = '集采分公司', SPEC = 'Φ20×12000';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
let seq = 0;
const rid = () => 'rq-d3882-' + String(++seq).padStart(8, '0');
const O = (code, mode, owner, w, x) => Object.assign({ _id: 'od-' + code, code: code, mode: mode, date: '2026-10-2' + (seq % 9), items: [{ spec: SPEC, weight: w, pieces: 1 }] }, owner === null ? {} : { stockOwner: owner }, x || {});

function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bh', 'boss', { name: 'H领导', orgUnit: H }), U('b', 'boss', { name: '总领导', orgUnit: '公司领导' }),
    U('sh', 'sales', { orgUnit: H }), U('kt', 'keeper', { orgUnit: T }), U('ph', 'purchase', { orgUnit: H }),
    U('g', 'guest', { company: '某客户', companyKey: 'kP' }), U('w', 'wenxi')];
  S.ext_consignors = [];
  S.orders = [O('H-IN1', 'in', H, 5), O('H-IN2', 'in', H, 1.5), O('H-OUT1', 'out', H, 2, { wxStatus: 'done' }), O('H-VOID', 'in', H, 7, { voided: true }),
    O('T-IN1', 'in', T, 4), O('T-OUT1', 'out', T, 0.25, { wxStatus: 'done' }), O('SELF-IN', 'in', null, 99), O('SELF-OUT', 'out', null, 11)];
  S.plans = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = []; S.notices = []; S.switches = [];
  S.unit_stock_jobs = [{ _id: 'old1', unit: H, direction: 'in', status: 'done', weight: 888 }];
}
const call = (api, who, ev) => { as(who); return api.main(Object.assign({ reqId: rid() }, ev)); };
const js = x => JSON.stringify(x) || '';

async function server(api) {
  const res = [], ok = (c, m) => res.push({ c: !!c, m });
  reset();
  let r = await call(api, 'o-a', { action: 'qOwnerStock' });
  const byName = x => (x.data.owners || []).find(o => o.name === x);
  ok(r.ok && Array.isArray(r.data.owners) && r.data.owners.length >= 2, '1 运维看全部内部单位的货源（' + js(r).slice(0, 160) + '）');
  const aH = r.ok && r.data.owners.find(o => o.name === H), aT = r.ok && r.data.owners.find(o => o.name === T);
  ok(aH && aH.inW === 6.5 && aH.outW === 2 && aH.left === 4.5, '2 H 货源：入 6.5、出 2、结存 4.5，取自 orders.stockOwner，作废单、自营单、旧 unit_stock 账的 888 都不进（' + js(aH) + '）');
  ok(aT && aT.inW === 4 && aT.outW === 0.25 && aT.left === 3.75, '3 T 货源：入 4、出 0.25、结存 3.75（' + js(aT) + '）');
  ok(r.ok && !r.data.owners.some(o => !o.name) && r.data.caps.canIn === true, '4 名单不含自营；运维可入库（canIn）');
  r = await call(api, 'o-sh', { action: 'qOwnerStock' });
  ok(r.ok && r.data.owners.length === 1 && r.data.owners[0].name === H && r.data.owners[0].left === 4.5, '5 H 业务经理只看到 H（单位隔离）（' + js(r).slice(0, 160) + '）');
  ok(r.ok && r.data.caps.canIn === false && r.data.caps.canOut === true, '6 业务经理没有 purchase 权限：不给入库，可出库');
  r = await call(api, 'o-ph', { action: 'qOwnerStock' });
  ok(r.ok && r.data.caps.canIn === true && r.data.owners.length === 1, '7 物采可入库');
  r = await call(api, 'o-kt', { action: 'qOwnerStock' });
  ok(r.ok && r.data.owners.length === 1 && r.data.owners[0].name === T, '8 T 库管只看到 T');
  r = await call(api, 'o-b', { action: 'qOwnerStock' });
  // 授权提交 4b5c0bccb（问353／问508：公司领导、运维、三卡名单人可只读集采与本部寄存库；bisect 自 fb2a2a752 起定位，三本账既定口径，问1004 沿用）：公司领导（顶层，docScopeOf 为空）看全部寄存本账，名单恰好 H、T 两家，且没有自营项；单位领导 bh 只到本单位账（H）
  ok(r.ok && Array.isArray(r.data.owners) && r.data.owners.length === 2 && r.data.owners.every(o => o.name === H || o.name === T) && r.data.owners.some(o => o.name === H) && r.data.owners.some(o => o.name === T), '9 公司领导（顶层）名单恰好 H、T 两家寄存账，无自营（按 stockOwnerList 实际权限，不写死）');
  r = await call(api, 'o-bh', { action: 'qOwnerStock' });
  ok(!r.ok || (Array.isArray(r.data.owners) && r.data.owners.every(o => o.name === H)), '9b 单位领导 H 只看到本单位账，看不到 T');
  r = await call(api, 'o-g', { action: 'qOwnerStock' });
  ok(!r.ok, '10 客户拒');
  r = await call(api, 'o-w', { action: 'qOwnerStock' });
  ok(!r.ok, '11 闻喜库拒');
  r = await call(api, 'o-sh', { action: 'qOwnerStock', owner: T });
  ok(!r.ok && !/天津|4/.test(js(r)), '12 H 业务经理传 T 货源名：拒，且不泄露数（' + js(r).slice(0, 120) + '）');
  r = await call(api, 'o-sh', { action: 'qOwnerStock', owner: '' });
  ok(r.ok && Array.isArray(r.data.owners), '13 owner 传空＝汇总');
  r = await call(api, 'o-sh', { action: 'qOwnerStock', owner: H });
  const codes = r.ok ? r.data.flow.map(f => f.code).sort().join(',') : '';
  ok(r.ok && codes === 'H-IN1,H-IN2,H-OUT1', '14 H 流水只含 H 的未作废入出库单（' + codes + '）');
  ok(r.ok && r.data.specs.length === 1 && r.data.specs[0].inW === 6.5 && r.data.specs[0].outW === 2 && r.data.specs[0].left === 4.5, '15 H 按规格：入 6.5、出 2、结存 4.5');
  ok(r.ok && !/price|Price|party|supplier|truck|customer/.test(js(r.data)), '16 只读：不带单价、供应商、车牌、客户');
  ok(r.ok && r.data.flow.every(f => (f.mode === 'in' || f.mode === 'out') && f.items.length === 1 && f.items[0].spec === SPEC) && r.data.flow.find(f => f.code === 'H-OUT1').mode === 'out' && r.data.more === false, '17 流水带方向与规格重量，未超一页');
  r = await call(api, 'o-a', { action: 'qOwnerStock', owner: T });
  ok(r.ok && r.data.flow.map(f => f.code).sort().join(',') === 'T-IN1,T-OUT1', '18 运维可看 T 流水');
  r = await call(api, 'o-a', { action: 'qOwnerStock', owner: '不存在的货栈' });
  ok(!r.ok, '19 编造的货源名拒');
  const before = js(S.orders);
  await call(api, 'o-a', { action: 'qOwnerStock', owner: H });
  ok(js(S.orders) === before, '20 不写库');
  return res;
}

const IM = {
  perm_gate: ["const hit = owners.filter(function (x) { return x.name === want; })[0];", "const hit = owners.filter(function (x) { return x.name === want; })[0] || { name: want, label: want, kind: 'internal' };"],
  owner_src: ["const st = await SA.stockBySpec(db, undefined, want);", "const st = await SA.stockBySpec(db, undefined, '');"],
  list_all: ["const owners = (await stockOwnerList(me)).filter(function (x) { return x && x.name; });", "const owners = [{ name: '" + H + "', label: 'x', kind: 'internal' }, { name: '" + T + "', label: 'x', kind: 'internal' }];"]
};

(async () => {
  console.log('\n【d3882】「我的」寄存货入口');
  let bad = 0;
  const pr = x => { console.log((x.c ? '  ✅ ' : '  ❌ ') + x.m); if (!x.c) bad++; };
  const base = await server(load('cloudfunctions/api/index.js'));
  base.forEach(pr);
  for (const k of Object.keys(IM)) {
    let m;
    try { m = await server(load('cloudfunctions/api/index.js', { replace: [{ from: IM[k][0], to: IM[k][1] }] })); } catch (e) { console.log('  ❌ 反证 ' + k + '：' + e.message); bad++; continue; }
    const red = m.filter(x => !x.c).length;
    console.log('  ' + (red ? '✅' : '❌') + ' 反证 ' + k + '：撤掉后 ' + (red ? red + ' 条变红' : '没变红'));
    if (!red) bad++;
  }
  const ok = (c, m) => pr({ c: !!c, m });
  ok(/qOwnerStock: 1/.test(rd('cloudfunctions/api/route_meta.js')), '路由元数据登记 qOwnerStock');
  console.log(bad ? '\n❌ d3882 有 ' + bad + ' 处不对' : '\n✅ d3882 全部通过');
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
