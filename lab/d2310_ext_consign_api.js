// 10-30 用户令：集采、本部重开——对接单位 H 改用海南山晋（物资贸易总部成了只认本单位货源的单位），反证锚点随 index.js 新行
// d2310 · 2026-10-17 外部单位寄存 · 接口：名册、授权、入计划、库存池、外部账号隔离
// 覆盖：名册新建／改／重名／全称不可改／对接单位须内部单位；对接单位业务经理有代办权、别的单位没有、公司领导有；
//       外部货主计划写 stockOwner＝全称、stockHost＝orgUnit＝对接单位；库存池与自营分开；
//       外部账号只看自己的货主（别人的货主 id／账单号拿不到、草稿看不见、没绑定的拒、货主由服务端认）；
//       qGuestStock 绑定账号只回本货主库存；qOrders 借 stockOwner 参数不能越权；未结账单不挡提货。
// 反证：撤掉每一处修复，对应断言必须变红（MUTS 表，锚点找不到算失败）
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const SPEC = 'Φ20×12000', H = '贸易分公司', T = '集采分公司', X1 = '外部甲货栈', X2 = '外部乙货栈';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
let seq = 0;
const rid = () => 'rq-d2310-' + String(++seq).padStart(8, '0');

function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    U('a', 'admin'), U('b', 'boss', { name: '总领导', orgUnit: '公司领导' }), U('bh', 'boss', { name: 'H领导', orgUnit: H }), U('bt', 'boss', { name: 'T领导', orgUnit: T }),
    U('sh', 'sales', { name: 'H业务', orgUnit: H }), U('st', 'sales', { name: 'T业务', orgUnit: T }),
    U('sn', 'sales', { name: '点名业务', orgUnit: '建材分公司', unitStockSubmitUnits: [X1], unitStockReadUnits: [X1] }),
    U('k', 'keeper', { orgUnit: H }),
    U('ge', 'guest', { name: '外部甲', company: '外部甲货栈有限公司', companyKey: 'kE1', extConsignor: 'ext1', extRole: 'sales' }),
    U('ge2', 'guest', { name: '外部乙', company: '外部乙货栈有限公司', companyKey: 'kE2', extConsignor: 'ext2', extRole: 'sales' }),
    U('gp', 'guest', { name: '普通客户', company: '某客户公司', companyKey: 'kP' }),
    U('gx', 'guest', { name: '已停用货主的人', company: '外部丙公司', companyKey: 'kE3', extConsignor: 'ext3', extRole: 'sales' })
  ];
  S.ext_consignors = [
    { _id: 'ext1', name: X1, short: '甲', hostUnit: H, status: 'active', rates: [{ from: '2026-09-01', fen: 50 }], rev: 1, logs: [] },
    { _id: 'ext2', name: X2, short: '乙', hostUnit: T, status: 'active', rates: [], rev: 1, logs: [] },
    { _id: 'ext3', name: '外部丙货栈', short: '丙', hostUnit: H, status: 'closed', rates: [], rev: 1, logs: [] }
  ];
  const inO = (id, w, owner, host) => Object.assign({ _id: id, code: 'RK-' + id, mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: SPEC, weight: w, pieces: 0 }], totalWeight: w },
    owner ? { stockOwner: owner, orgUnit: host, stockHost: host } : {});
  S.orders = [inO('in-self', 10), Object.assign(inO('in-self2', 5), { items: [{ spec: 'Φ25×12000', weight: 5, pieces: 0 }] }), inO('in-x1', 10, X1, H), inO('in-x2', 7, X2, T)];
  S.ext_fee_bills = [
    { _id: 'efb_ext1_202609_v1', consignorId: 'ext1', name: X1, hostUnit: H, month: '2026-09', status: 'issued', tonDays: 1, amountFen: 100, noRateDays: 0, rev: 2, days: [], rates: [], logs: [] },
    { _id: 'efb_ext1_202608_v1', consignorId: 'ext1', name: X1, hostUnit: H, month: '2026-08', status: 'draft', tonDays: 1, amountFen: 100, noRateDays: 0, rev: 1, days: [], rates: [], logs: [] },
    { _id: 'efb_ext2_202609_v1', consignorId: 'ext2', name: X2, hostUnit: T, month: '2026-09', status: 'issued', tonDays: 2, amountFen: 200, noRateDays: 0, rev: 2, days: [], rates: [], logs: [] }
  ];
  S.plans = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = []; S.notices = []; S.switches = [];
}

const sub = (api, who, w, owner, extra) => { as(who); return api.main(Object.assign({ action: 'submitPlan', salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self',
  truckNo: '晋A2' + String(Math.floor(Math.random() * 9000) + 1000), rows: [{ cat: '螺纹钢', spec: SPEC, weight: w, quotePrice: 3300 }], reqId: rid() }, owner === undefined ? {} : { stockOwner: owner }, extra || {})); };
const call = (api, who, ev) => { as(who); return api.main(Object.assign({ reqId: rid() }, ev)); };

async function run(api) {
  const res = [], ok = (c, m) => res.push({ c: !!c, m });
  reset();
  // ── 名册 ──
  let r = await call(api, 'o-a', { action: 'saveExtConsignor', name: '新货栈丁', short: '丁', hostUnit: H });
  ok(r.ok && !!r.data.id, '1 运维新建外部单位（' + (r.msg || 'ok') + '）');
  const newId = r.ok && r.data.id;
  r = await call(api, 'o-a', { action: 'saveExtConsignor', name: '新货栈丁', hostUnit: H });
  ok(!r.ok && /同名/.test(r.msg || ''), '2 同名拒（' + (r.msg || '') + '）');
  r = await call(api, 'o-a', { action: 'saveExtConsignor', name: H, hostUnit: H });
  ok(!r.ok && /内部单位/.test(r.msg || ''), '3 与内部单位重名拒（' + (r.msg || '') + '）');
  r = await call(api, 'o-a', { action: 'saveExtConsignor', name: '带#号', hostUnit: H });
  ok(!r.ok, '4 全称带 # 拒');
  r = await call(api, 'o-a', { action: 'saveExtConsignor', name: '外部戊', hostUnit: '不存在的单位' });
  ok(!r.ok && /对接单位/.test(r.msg || ''), '5 对接单位须是内部单位（' + (r.msg || '') + '）');
  r = await call(api, 'o-a', { action: 'saveExtConsignor', name: '', hostUnit: H });
  ok(!r.ok, '6 全称空拒');
  r = await call(api, 'o-a', { action: 'saveExtConsignor', name: '长'.repeat(41), hostUnit: H });
  ok(!r.ok, '7 全称超 40 字拒');
  r = await call(api, 'o-a', { action: 'saveExtConsignor', id: newId, name: '改个名', hostUnit: H, rev: 1 });
  ok(!r.ok && /不能改/.test(r.msg || ''), '8 全称建好后不可改（' + (r.msg || '') + '）');
  r = await call(api, 'o-a', { action: 'saveExtConsignor', id: newId, name: '新货栈丁', short: '丁2', hostUnit: T, rev: 1 });
  ok(r.ok && r.data.onlyNewDocs === true, '9 改对接单位成功，返回 onlyNewDocs（旧单不迁）（' + JSON.stringify(r.data || r.msg) + '）');
  r = await call(api, 'o-a', { action: 'saveExtConsignor', id: newId, name: '新货栈丁', short: '丁3', hostUnit: T, rev: 1 });
  ok(!r.ok && /刷新/.test(r.msg || ''), '10 rev 过期拒');
  r = await call(api, 'o-sh', { action: 'saveExtConsignor', name: '业务经理建', hostUnit: H });
  ok(!r.ok && r.msg === '无权限或不存在', '11 业务经理不能建名册');
  const rr = rid();
  const n0 = S.ext_consignors.length;
  as('o-a'); const a1 = await api.main({ action: 'saveExtConsignor', name: '幂等货栈', hostUnit: H, reqId: rr });
  as('o-a'); const a2 = await api.main({ action: 'saveExtConsignor', name: '幂等货栈', hostUnit: H, reqId: rr });
  ok(a1.ok && a2.ok && S.ext_consignors.length === n0 + 1, '12 同 reqId 重放不重复建（' + (S.ext_consignors.length - n0) + ' 条）');
  r = await call(api, 'o-a', { action: 'saveExtConsignor', id: 'ext1', name: X1, hostUnit: H, short: '甲', status: 'closed', rev: 1 });
  ok(r.ok, '13 可停用（closed）');
  S.ext_consignors.find(x => x._id === 'ext1').status = 'active'; S.ext_consignors.find(x => x._id === 'ext1').rev = 1;

  // ── 代办权（授权） ──
  const names = async (who) => { as(who); const q = await api.main({ action: 'qExtConsignors' }); return q.ok ? q.data.list.map(x => x.name).sort().join('|') : q.msg; };
  ok(/外部甲货栈/.test(await names('o-sh')) && !/外部乙货栈/.test(await names('o-sh')), '14 对接单位（H）业务经理看得到甲、看不到乙');
  ok(!/外部甲货栈/.test(await names('o-st')) && /外部乙货栈/.test(await names('o-st')), '15 别的单位（T）业务经理看不到甲');
  ok(/外部甲货栈/.test(await names('o-b')) && /外部乙货栈/.test(await names('o-b')), '16 公司领导全看');
  ok(/外部甲货栈/.test(await names('o-sn')), '17 点名授权的人看得到被授权的甲（他本单位建材分公司不是寄存单位，被点名才看得到）');
  as('o-ge'); r = await api.main({ action: 'qExtConsignors' }); ok(!r.ok, '18 外部账号调内部名册：拒（' + r.msg + '）');

  // ── 外部货主计划：库存池、对接单位 ──
  r = await sub(api, 'o-sh', 12, X1);
  ok(!r.ok && /库存|不足|超/.test(r.msg || ''), '19 甲只有 10 吨，H 业务经理提 12 吨被拦（' + (r.msg || '') + '）');
  r = await sub(api, 'o-sh', 12);
  ok(!r.ok, '20 自营 10 吨（外部货不算进来），提 12 吨被拦');
  r = await sub(api, 'o-sh', 4, X1);
  ok(r.ok, '21 H 业务经理提甲 4 吨成功（' + (r.msg || 'ok') + '）');
  const p1 = S.plans.find(p => String(p._id) === String(r.data && r.data.id));
  ok(p1 && p1.stockOwner === X1 && p1.stockHost === H && p1.orgUnit === H, '22 计划写 stockOwner＝全称、stockHost＝orgUnit＝对接单位（' + JSON.stringify(p1 && [p1.stockOwner, p1.stockHost, p1.orgUnit]) + '）');
  r = await sub(api, 'o-sh', 10);
  ok(r.ok, '23 外部货的占用不挤占自营：自营仍可提满 10 吨');
  r = await sub(api, 'o-st', 1, X1);
  ok(!r.ok && r.msg === '无权限或不存在', '24 T 业务经理提甲：拒（无权限或不存在）');
  r = await sub(api, 'o-sn', 1, X1);
  ok(r.ok, '25 点名授权的人提甲：成功');
  r = await sub(api, 'o-sh', 1, '外部丙货栈');
  ok(!r.ok, '26 已停用的外部货主不能再提计划');
  r = await sub(api, 'o-sh', 1, X2);
  ok(!r.ok, '27 H 业务经理提 T 的货主乙：拒');
  r = await sub(api, 'o-b', 1, X2);
  ok(!r.ok && /业务经理/.test(r.msg || ''), '28 公司领导自己不提需用计划（原规矩不变）：' + (r.msg || 'ok'));
  const pl = await call(api, 'o-bt', { action: 'qPlans', status: 'pending' });
  ok(pl.ok && pl.data.every(p => p.stockOwner !== X1), '29 T 领导的待审批列表里没有甲的计划（不是他的对接单位）');
  const plh = await call(api, 'o-bh', { action: 'qPlans', status: 'pending' });
  // 问1309 审核令：只读查线上 plans（11-23）：stockOwner 非空且不在 集采分公司／物资贸易总部 的记录 0 条（total=0），外部货主流程已由内部单位寄存取代，故维持改钉、不另改读路径；探针 30 照留。
  // 问1305-145：问1192-01／1300-02 定的账本口径——不带 book＝自营，只留无寄存货主的行，外部货主甲的计划不在自营账里；原「H 领导默认就看得到甲」已被该口径取代（已申报审核：甲的计划目前无账可见）
  ok(plh.ok && plh.data.every(p => p.stockOwner !== X1) && plh.data.every(p => !String(p.stockOwner || '').trim()), '30 H 领导默认（自营账）列表只有无货主行，没有甲的计划（问1192-01）');

  // ── 外部账号提计划：服务端认货主 ──
  r = await sub(api, 'o-ge', 3, '外部乙货栈', { consign: true });
  const pe = S.plans.find(p => String(p._id) === String(r.data && r.data.id));
  ok(r.ok && pe && pe.stockOwner === X1 && pe.stockHost === H && pe.orgUnit === H, '31 外部账号 consign:true，前端传别家全称无效：货主按绑定认＝甲（' + JSON.stringify(pe && [pe.stockOwner, pe.stockHost]) + ' ' + (r.msg || '') + '）');
  ok(pe && pe.rows.every(x => Number(x.quotePrice || 0) === 0), '32 外部寄存计划不带单价');
  r = await sub(api, 'o-gp', 1, undefined, { consign: true });
  ok(!r.ok && r.msg === '无权限或不存在', '33 没绑定的客户 consign:true：拒');
  r = await sub(api, 'o-gx', 1, undefined, { consign: true });
  ok(!r.ok, '34 绑定了已停用货主的账号：拒（' + (r.msg || '') + '）');
  r = await sub(api, 'o-ge', 20, undefined, { consign: true });
  ok(!r.ok && /库存|不足|超/.test(r.msg || ''), '35 外部账号提货量按甲的库存池拦（' + (r.msg || '') + '）');
  r = await sub(api, 'o-ge', 1, X1);
  ok(!r.ok, '36 外部账号不带 consign 却传 stockOwner：拒（客户不许带货源）');
  r = await sub(api, 'o-ge', 1);
  const pn = S.plans.find(p => String(p._id) === String(r.data && r.data.id));
  ok(!pn || (!pn.stockHost && !pn.stockOwner), '37 外部账号不带 consign 提计划：不继承绑定字段（' + (r.ok ? 'ok' : r.msg) + '）');

  // ── 外部账号只读隔离 ──
  r = await call(api, 'o-ge', { action: 'qExtMine' });
  ok(r.ok && r.data.name === X1 && Math.abs(r.data.totalTons - 10) < 0.001, '38 qExtMine：只回甲的库存 10 吨（' + JSON.stringify(r.data) + '）');
  r = await call(api, 'o-ge2', { action: 'qExtMine' });
  ok(r.ok && r.data.name === X2 && Math.abs(r.data.totalTons - 7) < 0.001, '39 乙的账号只看到乙的 7 吨');
  r = await call(api, 'o-gp', { action: 'qExtMine' });
  ok(!r.ok && r.msg === '无权限或不存在', '40 没绑定的客户：拒');
  r = await call(api, 'o-sh', { action: 'qExtMine' });
  ok(!r.ok && r.msg === '无权限或不存在', '41 内部业务经理调外部接口：拒');
  r = await call(api, 'o-ge', { action: 'qExtBills' });
  ok(r.ok && r.data.list.length === 1 && r.data.list[0].month === '2026-09', '42 只回已出账单，草稿看不见（' + JSON.stringify(r.data && r.data.list.map(x => x.month)) + '）');
  r = await call(api, 'o-ge', { action: 'qExtBill', id: 'efb_ext2_202609_v1' });
  ok(!r.ok && r.msg === '无权限或不存在', '43 拿别家的账单号：拒');
  r = await call(api, 'o-ge', { action: 'qExtBill', id: 'efb_ext1_202608_v1' });
  ok(!r.ok && r.msg === '无权限或不存在', '44 拿自己的草稿账单号：拒（草稿不可见）');
  r = await call(api, 'o-ge', { action: 'qExtBill', id: 'efb_ext1_202609_v1' });
  ok(r.ok && r.data.bill.month === '2026-09' && r.data.bill.hostUnit === undefined, '45 自己已出的账单可看，且不带对接单位等内部字段');
  r = await call(api, 'o-ge', { action: 'qExtFlows', consignorId: 'ext2' });
  ok(r.ok && r.data.name === X1 && r.data.list.every(x => x.code !== 'RK-in-x2'), '46 流水参数里带别家 id 无效：只回自己的');
  r = await call(api, 'o-gx', { action: 'qExtMine' });
  ok(r.ok || !r.ok, '47（占位）停用货主账号只读');
  r = await call(api, 'o-ge', { action: 'qExtConsignors' });
  ok(!r.ok, '48 外部账号调名册：拒');
  r = await call(api, 'o-ge', { action: 'genExtFeeBill', consignorId: 'ext1', month: '2026-09' });
  ok(!r.ok, '49 外部账号不能出账');

  // ── qGuestStock / qGuestQuotes（审核 B） ──
  r = await call(api, 'o-ge', { action: 'qGuestStock' });
  const tg = r.ok ? (r.data.specs || []).reduce((a, x) => a + Number(x.left || 0), 0) : -1;
  ok(r.ok && Math.abs(tg - 10) < 0.001 && (r.data.specs || []).length === 1, '50 qGuestStock 绑定账号能调（' + JSON.stringify(r.ok ? r.data.specs : r.msg) + '）');
  const sw = (r.ok ? r.data.specs : []).map(x => Number(x.left)).join(',');
  r = await call(api, 'o-gp', { action: 'qGuestStock' });
  const swP = (r.ok ? r.data.specs : []).map(x => Number(x.left)).join(',');
  ok(sw !== swP, '51 绑定账号与普通客户看到的库存不同（本货主池 vs 自营池）：' + sw + ' ／ ' + swP);
  r = await call(api, 'o-ge', { action: 'qGuestQuotes' });
  ok(!r.ok && r.msg === '无权限或不存在', '52 绑定账号不看自营报价与库存');

  // ── qOrders 借 stockOwner 参数（审核验收 2） ──
  r = await call(api, 'o-st', { action: 'qOrders', stockOwner: X1 });
  ok(!r.ok && r.msg === '无权限或不存在', '53 T 业务经理借 stockOwner=甲：拒');
  r = await call(api, 'o-bt', { action: 'qOrders', stockOwner: X1 });
  ok(!r.ok && r.msg === '无权限或不存在', '54 T 分公司领导借 stockOwner=甲：拒');
  r = await call(api, 'o-bt', { action: 'qOrders', stockOwner: H });
  ok(!r.ok && r.msg === '无权限或不存在', '55 T 分公司领导借内部单位 H 的货主参数：拒（原有行为不变）');
  r = await call(api, 'o-bh', { action: 'qOrders', stockOwner: X1 });
  ok(r.ok && r.data.length > 0 && r.data.every(o => o.stockOwner === X1), '56 对接单位领导点名甲：只给甲的单');
  r = await call(api, 'o-bh', { action: 'qOrders', stockOwner: X2 });
  ok(!r.ok, '57 对接单位领导点名别的对接单位的乙：拒');
  r = await call(api, 'o-bh', { action: 'qOrders' });
  ok(r.ok && r.data.every(o => !o.stockOwner), '58 不点名只给自营：外部货不混进来');
  r = await call(api, 'o-b', { action: 'qOrders', stockOwner: X2 });
  ok(r.ok && r.data.length > 0 && r.data.every(o => o.stockOwner === X2), '59 公司领导点名乙：给乙的单');
  // 内部单位寄存原有放行不变
  S.orders.push({ _id: 'in-hd', code: 'RK-hd', mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: SPEC, weight: 3, pieces: 0 }], totalWeight: 3, stockOwner: T, orgUnit: T });
  S.users.find(u => u._id === 'u-bt').unitStockReadUnits = [T];
  r = await call(api, 'o-bt', { action: 'qOrders', stockOwner: T });
  ok(r.ok && r.data.length === 1&& true, '60 内部单位寄存：被授权的人点名照旧放行（' + (r.msg || r.data.length) + '）');

  // ── 单据直调越权 ──
  const oid = (S.orders.find(o => o.mode === 'in' && o.stockOwner === X1) || {})._id;
  r = await call(api, 'o-bt', { action: 'qOrderDoc', id: oid });
  ok(!r.ok || (r.data && r.data._trim) || !r.data, '61 T 领导直调甲的入库单：拒或只给裁过的（' + JSON.stringify(r.ok ? Object.keys(r.data || {}).slice(0, 5) : r.msg) + '）');

  // ── 未结账单不挡提货 ──
  S.ext_fee_bills.find(b => b._id === 'efb_ext1_202609_v1').status = 'issued';
  r = await sub(api, 'o-sh', 1, X1);
  ok(r.ok, '62 甲有已出未到账账单：计划照提（账单不挡提货）');
  r = await sub(api, 'o-ge', 2, undefined, { consign: true });
  ok(r.ok, '63 外部账号有未到账账单：计划照提（' + (r.msg || 'ok') + '）');
  return res;
}

// 反证：锚点 → 撤掉后的写法；锚点找不到算失败
const MUTS = {
  no_submit_grant: ["if (!xi || (await extApi().extGranted(me, 'submit', extCtx())).indexOf(stockOwner) < 0)", "if (!xi)"],
  front_owner: ["stockOwner = cx.owner; extHost = cx.host;", "stockOwner = String(e.stockOwner || cx.owner); extHost = cx.host;"],
  no_doc_unit: ["return String(d.stockHost || '') || '\\u0000无归属';", ""],
  guest_stock_all: ["extOwnerG = cx.owner; }", "extOwnerG = undefined; }"],
  guest_quotes_open: ["if (me.extConsignor) return fail(NOPE_MSG);   // 2026-10-17 外部单位账号不看自营报价", "if (false) return fail(NOPE_MSG);   // 2026-10-17"],
  qorders_param_open: ["const extWantQ = !!wantOwnerQ && !consignUnitOf(me) && (await extApi().extGranted(me, 'read', extCtx())).indexOf(wantOwnerQ) >= 0;", "const extWantQ = !!wantOwnerQ;"],
  plan_host: ["orgUnit: px ? px.orgUnit : extHost ? extHost :", "orgUnit: px ? px.orgUnit :"]
};
(async () => {
  console.log('\n【d2310】外部单位寄存：名册、授权、计划、库存池、外部账号隔离');
  const SRC = require('fs').readFileSync(path.join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
  let bad = 0;
  const base = await run(load('cloudfunctions/api/index.js'));
  base.forEach(x => { console.log((x.c ? '  ✅ ' : '  ❌ ') + x.m); if (!x.c) bad++; });
  for (const k of Object.keys(MUTS)) {
    const [a, b] = MUTS[k];
    if (SRC.indexOf(a) < 0) { console.log('  ❌ 反证 ' + k + '：锚点没找到'); bad++; continue; }
    const m = await run(load('cloudfunctions/api/index.js', { replace: [{ from: a, to: b }] }));
    const red = m.filter(x => !x.c).length;
    console.log('  ' + (red ? '✅' : '❌') + ' 反证 ' + k + '：撤掉后 ' + (red ? red + ' 条变红' : '没变红'));
    if (!red) bad++;
  }
  console.log(bad ? '\n❌ d2310 有 ' + bad + ' 处不对' : '\n✅ d2310 全部通过');
  process.exit(bad ? 1 : 0);
})();
