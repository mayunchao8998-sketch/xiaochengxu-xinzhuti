// d3752 · 2026-10-25 外部单位寄存 W14 · 外部领导审批本货主计划、业务经理看进度（云端桩）
// 钉住：① qExtPlans 三段（待审批／已审／我的）只回本货主的计划，不带单价；岗位不符、未绑定、他单位全拒且与「不存在」同一句
//       ② extApprovePlan／extRejectPlan 只外部领导（extRole＝boss）能调，只能批 stockOwner＝自己货主的计划；换货主、业务经理调、旧 rev、自批、重复批全拒
//       ③ 批准走原建单流程（出库单带货主与对接单位），驳回原因至少两个字；我方业务经理确认这一步对外部计划取消
//       ④ 业务经理的进度链五节点齐全，闻喜库那一步只读状态
// 反证：对 extconsign.js／index.js 做「去掉关键行」改写再跑，必须变红；锚点找不到算失败
const path = require('path'), fs = require('fs'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const { load, S, as } = require('./load');
const SPEC = 'Φ20×12000', H = '物资贸易总部', T = '集采分公司', X1 = '外部甲货栈', X2 = '外部乙货栈';
const NOPE = '无权限或不存在';
const EXTF = path.join(__dirname, '../cloudfunctions/api/extconsign.js');
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
let seq = 0;
const rid = () => 'rq-d3752-' + String(++seq).padStart(8, '0');

function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('b', 'boss', { name: '总领导', orgUnit: '公司领导' }), U('bh', 'boss', { name: 'H领导', orgUnit: H }), U('bt', 'boss', { name: 'T领导', orgUnit: T }), U('sh', 'sales', { name: 'H业务', orgUnit: H }), U('k', 'keeper', { orgUnit: H }),
    U('s1', 'guest', { name: '甲业务', company: '甲公司', companyKey: 'k1', extConsignor: 'ext1', extRole: 'sales' }),
    U('b1', 'guest', { name: '甲领导', company: '甲公司', companyKey: 'k1', extConsignor: 'ext1', extRole: 'boss' }),
    U('s2', 'guest', { name: '乙业务', company: '乙公司', companyKey: 'k2', extConsignor: 'ext2', extRole: 'sales' }),
    U('b2', 'guest', { name: '乙领导', company: '乙公司', companyKey: 'k2', extConsignor: 'ext2', extRole: 'boss' }),
    U('gb', 'guest', { name: '未绑定领导', company: '丙公司', companyKey: 'k3', extRole: 'boss' }),
    U('gp', 'guest', { name: '普通客户', company: '某客户', companyKey: 'kP' })];
  S.ext_consignors = [
    { _id: 'ext1', name: X1, short: '甲', hostUnit: H, status: 'active', rates: [], rev: 1, logs: [] },
    { _id: 'ext2', name: X2, short: '乙', hostUnit: T, status: 'active', rates: [], rev: 1, logs: [] }];
  const inO = (id, w, owner, host) => ({ _id: id, code: 'RK-' + id, mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: SPEC, weight: w, pieces: 0 }], totalWeight: w, stockOwner: owner, orgUnit: host, stockHost: host });
  S.orders = [inO('in-x1', 30, X1, H), inO('in-x2', 30, X2, T)];
  S.plans = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = []; S.notices = []; S.switches = [];
}
const call = (api, who, ev) => { as(who); return api.main(Object.assign({ reqId: rid() }, ev)); };
const sub = (api, who, w) => call(api, who, { action: 'submitPlan', salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self', consign: true,
  truckNo: '晋A2' + String(Math.floor(Math.random() * 9000) + 1000), rows: [{ cat: '螺纹钢', spec: SPEC, weight: w, quotePrice: 3300 }] });
const plan = id => S.plans.find(p => String(p._id) === String(id));
const js = x => JSON.stringify(x) || '';

async function run(api) {
  const res = [], ok = (c, m) => res.push({ c: !!c, m });
  reset();
  let r = await sub(api, 'o-s1', 5);
  const p1 = r.ok && (r.data.id || r.data.planId);
  ok(r.ok && p1 && plan(p1) && plan(p1).status === 'customer_submitted' && plan(p1).stockOwner === X1, '1 外部业务经理提交本货主计划，状态待外部领导审批（' + (r.msg || js(r.data)) + '）');
  r = await sub(api, 'o-s2', 4);
  const p2 = r.ok && (r.data.id || r.data.planId);
  if (!p2) console.log('SUB2', js(r), js(S.plans.map(p => [p._id, p.status])));
  ok(!!p2, '2 乙货主另有一张计划');
  // ── 读口 ──
  r = await call(api, 'o-b1', { action: 'qExtPlans', seg: 'todo' });
  ok(r.ok && r.data.name === X1 && r.data.list.length === 1 && r.data.list[0].planId === String(p1) && r.data.todoCount === 1 && js(r).indexOf(X2) < 0 && !/quotePrice|price/i.test(js(r.data.list)), '3 外部领导待审批段：只有本货主一张，不带单价，没有乙家（' + (r.ok ? js(r.data.list).slice(0, 160) : r.msg) + '）');
  r = await call(api, 'o-s1', { action: 'qExtPlans', seg: 'todo' });
  ok(!r.ok && r.msg === NOPE, '4 外部业务经理调待审批段：拒');
  r = await call(api, 'o-b1', { action: 'qExtPlans', seg: 'mine' });
  ok(!r.ok && r.msg === NOPE, '5 外部领导调我的段：拒');
  for (const [who, nm] of [['o-gb', '未绑定货主的领导岗'], ['o-gp', '普通客户'], ['o-sh', '内部业务经理'], ['o-k', '库管']]) {
    const x = await call(api, who, { action: 'qExtPlans', seg: 'todo' });
    ok(!x.ok && x.msg === NOPE, '6 ' + nm + ' 调 qExtPlans：拒且同一句');
  }
  r = await call(api, 'o-s1', { action: 'qExtPlans', seg: 'bad' });
  ok(!r.ok, '7 分段不合法拒');
  r = await call(api, 'o-b', { action: 'qExtPlans', seg: 'todo', consignorId: 'ext1' });
  ok(r.ok && r.data.list.length === 1, '8 公司领导带货主编号可只读');
  r = await call(api, 'o-bh', { action: 'qExtPlans', seg: 'todo', consignorId: 'ext1' });
  ok(!r.ok && r.msg === NOPE, '9 分公司领导不开');
  // ── 越权写 ──
  const rev1 = plan(p1).rev;
  const bad = [];
  for (const [who, ev, nm] of [['o-b2', { planId: p1, rev: rev1 }, '乙家领导批甲家计划'], ['o-s1', { planId: p1, rev: rev1 }, '本货主业务经理批'], ['o-gb', { planId: p1, rev: rev1 }, '未绑定领导批'],
    ['o-gp', { planId: p1, rev: rev1 }, '普通客户批'], ['o-sh', { planId: p1, rev: rev1 }, '内部业务经理批'], ['o-bh', { planId: p1, rev: rev1 }, '内部分公司领导走外部口'], ['o-b1', { planId: 'nope', rev: 1 }, '批不存在的计划'], ['o-b1', { planId: p2, rev: plan(p2).rev }, '甲领导批乙家计划']]) {
    const x = await call(api, who, Object.assign({ action: 'extApprovePlan' }, ev));
    const y = await call(api, who, Object.assign({ action: 'extRejectPlan', reason: '不合适的价格' }, ev));
    if (x.ok || y.ok || x.msg !== NOPE || y.msg !== NOPE) bad.push(nm + '(' + (x.msg || 'ok') + '|' + (y.msg || 'ok') + ')');
  }
  ok(bad.length === 0 && plan(p1).status === 'customer_submitted' && plan(p2).status === 'customer_submitted', '10 越权批／驳全拒且同一句，计划原样（' + bad.join('；') + '）');
  r = await call(api, 'o-b1', { action: 'extApprovePlan', planId: p1, rev: rev1 + 5 });
  ok(!r.ok && /刷新/.test(r.msg || '') && plan(p1).status === 'customer_submitted', '11 旧 rev 拒（' + r.msg + '）');
  r = await call(api, 'o-b1', { action: 'extApprovePlan', planId: p1 });
  ok(!r.ok && plan(p1).status === 'customer_submitted', '12 不带 rev 拒');
  r = await call(api, 'o-b1', { action: 'extRejectPlan', planId: p1, rev: rev1, reason: '价' });
  ok(!r.ok && /两个字/.test(r.msg || '') && plan(p1).status === 'customer_submitted', '13 驳回原因一个字拒（' + r.msg + '）');
  r = await call(api, 'o-b1', { action: 'extRejectPlan', planId: p1, rev: rev1 });
  ok(!r.ok && plan(p1).status === 'customer_submitted', '14 驳回不带原因拒');
  // 我方业务经理确认、我方领导审批这两步对外部计划取消
  r = await call(api, 'o-sh', { action: 'confirmPlan', planId: p1, rev: rev1, salesManager: 'H业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self',
    rows: [{ cat: '螺纹钢', spec: SPEC, weight: 5, quotePrice: 3300 }] });
  ok(!r.ok && r.msg === NOPE && plan(p1).status === 'customer_submitted', '15 我方业务经理确认外部计划：拒且同一句（' + (r.msg || '') + '）');
  // 提交人自己就是审批人（构造同一 openid）：拒
  r = await sub(api, 'o-s1', 1);
  const p4 = r.ok && (r.data.id || r.data.planId);
  plan(p4)._openid = 'o-b1';
  r = await call(api, 'o-b1', { action: 'extApprovePlan', planId: p4, rev: plan(p4).rev });
  ok(!r.ok && /自己/.test(r.msg || '') && plan(p4).status === 'customer_submitted', '15b 自己提交的计划自己不能批（' + (r.msg || '') + '）');
  S.plans.splice(S.plans.indexOf(plan(p4)), 1);
  // ── 批准 ──
  r = await call(api, 'o-b1', { action: 'extApprovePlan', planId: p1, rev: rev1 });
  ok(r.ok && plan(p1).status === 'approved' && plan(p1).orderId, '16 外部领导批准：计划转已批并建出库单（' + (r.msg || '') + '）');
  const od = plan(p1) && S.orders.find(o => String(o._id) === String(plan(p1).orderId));
  ok(od && od.stockOwner === X1 && od.stockHost === H && od.mode === 'out', '17 出库单带货主与对接单位');
  r = await call(api, 'o-b1', { action: 'extApprovePlan', planId: p1, rev: rev1 + 1 });
  ok(!r.ok && S.orders.filter(o => o.mode === 'out').length === 1, '18 已批的再批：拒，不建第二张单');
  r = await call(api, 'o-b1', { action: 'extRejectPlan', planId: p1, rev: rev1 + 1, reason: '改主意了吧' });
  ok(!r.ok && plan(p1).status === 'approved', '19 已批的再驳：拒');
  // ── 驳回 ──
  r = await sub(api, 'o-s1', 3);
  const p3 = r.ok && (r.data.id || r.data.planId);
  r = await call(api, 'o-b1', { action: 'extRejectPlan', planId: p3, rev: plan(p3).rev, reason: '数量不对' });
  ok(r.ok && plan(p3).status === 'rejected' && !plan(p3).orderId, '20 外部领导驳回：转已驳回，不建单（' + (r.msg || '') + '）');
  // ── 已审段与进度链 ──
  r = await call(api, 'o-b1', { action: 'qExtPlans', seg: 'done' });
  ok(r.ok && r.data.list.length === 2 && r.data.todoCount === 0, '21 已审段：批准与驳回各一张');
  r = await call(api, 'o-s1', { action: 'qExtPlans', seg: 'mine' });
  const m1 = r.ok && r.data.list.find(x => x.planId === String(p1));
  ok(r.ok && m1 && m1.chain && m1.chain.length === 5 && /已提/.test(js(m1.chain)) && /库管已确认/.test(js(m1.chain)), '22 业务经理进度链五节点（' + (r.ok ? String(js(m1 && m1.chain)).slice(0, 200) : r.msg) + '）');
  ok(r.ok && m1 && m1.stage === '已通过', '23 刚批完阶段为已通过（' + (m1 && m1.stage) + '）');
  const o1 = S.orders.find(o => o.mode === 'out') || {};
  o1.exported = true; o1.exportTime = new Date(); o1.wxStatus = 'kconfirm';
  r = await call(api, 'o-s1', { action: 'qExtPlans', seg: 'mine' });
  ok(r.ok && (r.data.list.find(x => x.planId === String(p1)) || {}).stage === '待库管确认', '24 闻喜库已拍后阶段为待库管确认');
  o1.wxStatus = 'done'; o1.wbConfirmed = true; o1.wbConfirmTime = new Date();
  r = await call(api, 'o-s1', { action: 'qExtPlans', seg: 'mine' });
  ok(r.ok && (r.data.list.find(x => x.planId === String(p1)) || {}).stage === '已完成', '25 库管确认后阶段为已完成');
  r = await call(api, 'o-s2', { action: 'qExtPlans', seg: 'mine' });
  ok(r.ok && r.data.list.length === 1 && js(r).indexOf(String(p1)) < 0, '26 乙家业务经理看不到甲家计划');
  // 入计划口：只认业务经理岗
  r = await sub(api, 'o-b1', 2);
  ok(!r.ok && r.msg === NOPE, '27 外部领导岗不能提计划');
  return res;
}

function loadWith(extMut, idxMut) {
  let src = fs.readFileSync(EXTF, 'utf8');
  (extMut ? (Array.isArray(extMut[0]) ? extMut : [extMut]) : []).forEach(p => { if (src.indexOf(p[0]) < 0) throw new Error('锚点没找到：' + p[0]); src = src.split(p[0]).join(p[1]); });
  const m = new Module(EXTF, null); m.filename = EXTF; m.paths = Module._nodeModulePaths(path.dirname(EXTF)); m._compile(src, EXTF);
  global.__EXTMOD = m.exports;
  const rep = [{ from: "require('./extconsign.js')", to: 'global.__EXTMOD' }];
  if (idxMut) rep.push({ from: idxMut[0], to: idxMut[1] });
  return load('cloudfunctions/api/index.js', { replace: rep });
}
const EM = {
  gate_owner: ["String(p.stockOwner || '') !== st.c.name) return { res: nope() };", 'false) return { res: nope() };'],
  gate_role: ["if (!adm && (!st || st.role !== 'boss')) return { res: nope() };", "if (!adm && !st) return { res: nope() };"],   // 问349（d1cdf1f41）后锚点：运维 adm 放行，非运维仍须外部领导席位
  gate_rev: ['Number(e.rev) !== Number(p.rev || 0)', 'false'],
  gate_self: ["String(p._openid || '') === String(me._openid || '')", 'false'],
  todo_role: ["(seg === 'mine' ? st.role !== 'sales' : st.role !== 'boss')", 'false'],
  todo_owner: ['const all = await plansOfOwner(c.name);', "const all = await plansOfOwner('');"]
};
const IM = {
  reason2: ['Array.from(reason).length < 2', 'false'],
  confirm_block: ['if (plan.stockHost) return fail(NOPE_MSG);   // 2026-10-25 W14', '   // 2026-10-25 W14'],
  sales_only: ["if (cx.extRole !== 'sales') return fail(NOPE_MSG);", '']
};
(async () => {
  console.log('\n【d3752】外部单位寄存 W14：外部领导审批、业务经理看进度');
  let bad = 0;
  const base = await run(loadWith(null));
  base.forEach(x => { console.log((x.c ? '  ✅ ' : '  ❌ ') + x.m); if (!x.c) bad++; });
  const muts = Object.keys(EM).map(k => [k, () => loadWith(EM[k])]).concat(Object.keys(IM).map(k => [k, () => loadWith(null, IM[k])]));
  for (const [k, mk] of muts) {
    let m;
    try { m = await run(mk()); } catch (e) { console.log('  ❌ 反证 ' + k + '：' + e.message); bad++; continue; }
    const red = m.filter(x => !x.c).length;
    console.log('  ' + (red ? '✅' : '❌') + ' 反证 ' + k + '：撤掉后 ' + (red ? red + ' 条变红' : '没变红'));
    if (!red) bad++;
  }
  console.log(bad ? '\n❌ d3752 有 ' + bad + ' 处不对' : '\n✅ d3752 全部通过');
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
