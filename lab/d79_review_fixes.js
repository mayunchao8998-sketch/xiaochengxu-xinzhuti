// 问1081-45：注册用的所属单位由已撤的仓储物流分公司（问1085）改贸易分公司，断言不动
// 演练七十九 · 2026-09-17：三路审查（计划审批锁价 / 出库结算封账 / 账号导出）修复的回归
require('./clock_after_launch');
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
const exp = load('cloudfunctions/export/index.js');
const st = load('cloudfunctions/settle/index.js');
const seedstock = require('./seedstock');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (o, ev) => { as(o); return api.main(ev); };
const PHONE = {};
const origOpen = stub.openapi;
stub.openapi = new Proxy({}, { get(_t, ns) {
  if (ns === 'phonenumber') return { getPhoneNumber: async a => { if (!PHONE[a.code]) throw new Error('invalid code'); return { phoneInfo: { purePhoneNumber: PHONE[a.code] } }; } };
  return origOpen[ns];
} });
const PRE = new Date('2026-09-10T02:00:00Z'), POST = new Date('2026-09-19T02:00:00Z');
function users() {
  return [
    { _id: 's', _openid: 'o-s', name: '李杰', role: 'sales', status: 'active', orgUnit: '贸易分公司', phoneVerified: true },
    { _id: 's2', _openid: 'o-s2', name: '姚旭升', role: 'sales', status: 'active', orgUnit: '贸易分公司', phoneVerified: true },
    { _id: 's3', _openid: 'o-s3new', oldOpenid: 'o-s3old', name: '搬家业务', role: 'sales', status: 'active', orgUnit: '贸易分公司', phoneVerified: true },
    { _id: 'g', _openid: 'o-g', name: '高超', role: 'guest', status: 'active', company: '山西立昂钢铁有限公司', phoneVerified: true, orgUnit: '贸易分公司' },   // 问1081-45：没写所属单位的客户现按本部账算（问1004-74），库存闸读本部账、没货；本演练是自营账，客户归贸易分公司
    { _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'b2', _openid: 'o-b2', name: '二领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'a', uid: 'o-a', name: '马芸超', role: 'admin', status: 'active', orgUnit: '公司领导' },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', orgUnit: '贸易分公司', phoneVerified: true },
    { _id: 'w', _openid: 'o-w', name: '郭凯利', role: 'wenxi', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
    { _id: 'p', _openid: 'o-p', name: '李尚明', role: 'purchase', status: 'active', orgUnit: '贸易分公司', phoneVerified: true },
    { _id: 'r', _openid: 'o-r', name: '退役客户', role: 'guest', status: 'retired', phoneVerified: true },
    // 老库搬来、没 _openid 的领导（找人时 _openid=undefined 会命中它）
    { _id: 'z', oldOpenid: 'old-z', name: '张浩宇', role: 'boss', status: 'active', phoneVerified: true, phone: '18600000009', orgUnit: '公司领导' },
    // 老库搬来、已退役的手填手机号记录
    { _id: 'q', oldOpenid: 'old-q', name: '老物采', role: 'purchase', status: 'retired', phone: '18600000008', orgUnit: '贸易分公司' }
  ];
}
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  stub.__clearSent && stub.__clearSent();
  S.users = users();
  S.orders = [seedstock.order()];
  S.plans = []; S.requests = []; S.prices = []; S.oplogs = []; S.counters = []; S.exports = [];
}
const P = id => S.plans.find(p => p._id === id);
const O = id => S.orders.find(o => o._id === id);
const truck = (w, pc) => ({ truckNo: '晋A12345', driver: '王', driverPhone: '13800000000', driverIdNo: '140101199001011234',
  rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: w, pieces: pc || 2, quotePrice: 3300 }] });
const planEv = (x) => Object.assign({ action: 'submitPlan', projectName: 'P', address: 'A', salesManager: '李杰', customerName: '甲公司',
  rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 5, pieces: 2, quotePrice: 3300 }] }, x || {});

(async () => {
  console.log('\n【d79】三路审查修复回归');
  seed();

  console.log('\n══ 计划 / 审批 / 锁价 ══');
  let r = await call('o-s', planEv());
  const pl = r.data && (r.data.id || r.data._id);
  ok(r.ok && P(pl), '李杰提计划：' + (r.msg || ''));
  r = await call('o-s2', { action: 'applyPlanChange', planId: pl, type: 'void', reason: '我来作废' });
  ok(!r.ok && r.msg === '无权限或不存在', 'B1 姚旭升不能替李杰的计划发起作废：' + r.msg); /* 2026-09-24 C7 批 E4 对齐：无权与不存在一律「无权限或不存在」（NOT_YOURS / NOT_UNIT 已撤） */
  r = await call('o-s', { action: 'applyPlanChange', planId: pl, type: 'edit', reason: '改号改名', changes: { head: { schemeCode: 'HACK-1', projectName: 'P2' } } });
  const rq = S.requests.find(x => x.planId === pl);
  ok(r.ok && rq && !JSON.stringify(rq).includes('HACK-1'), 'B8 系统计划号不许经修改申请改');
  // 并发提计划：号不重
  S.counters = [{ _id: 'JH-202609', seq: 0 }];
  const rs = await Promise.all([1, 2, 3].map(() => call('o-s', planEv({ rows: [{ cat: '螺纹钢', spec: 'Φ18×9000', weight: 1, pieces: 1, quotePrice: 3300 }] }))));
  const codes = rs.filter(x => x.ok).map(x => P(x.data.id).schemeCode);
  ok(codes.length >= 1 && new Set(codes).size === codes.length, 'B4 并发提交计划号不重：' + codes.join('、'));
  // B9：0.0004 吨
  r = await call('o-s', planEv({ rows: [{ cat: '螺纹钢', spec: 'Φ20×9000', weight: 0.0004, pieces: 0, quotePrice: 3300 }] }));
  ok(!r.ok && /吨数/.test(r.msg), 'B9 0.0004 吨四舍五入后为 0 → 拒：' + r.msg);
  // B3：客户改单与业务经理确认抢
  r = await call('o-g', Object.assign(planEv({ salesManager: '李杰' }), { trucks: [truck(5)] }));
  const gp = r.data && r.data.id;
  ok(r.ok && P(gp).status === 'customer_submitted', '客户提计划：' + (r.msg || ''));
  P(gp).status = 'pending';   // 模拟：客户读完之后业务经理已确认
  r = await call('o-g', { action: 'updateMyPlan', planId: gp, projectName: 'P', address: 'A', trucks: [truck(5)] });
  ok(!r.ok, 'B3 状态已变 → 客户改单不许盖上去：' + r.msg);
  // B5：直发计划不占现货
  S.orders = [{ _id: 'in9', code: 'RK9', mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: 'Φ22×9000', weight: 50, pieces: 20 }], totalWeight: 50, logs: [] }];
  r = await call('o-s', planEv({ mode: 'direct', rows: [{ cat: '螺纹钢', spec: 'Φ22×9000', weight: 40, pieces: 16, quotePrice: 3300 }] }));
  ok(r.ok, '直发 40 吨（不走库存闸）');
  r = await call('o-s', planEv({ rows: [{ cat: '螺纹钢', spec: 'Φ22×9000', weight: 45, pieces: 18, quotePrice: 3300 }] }));
  ok(r.ok, 'B5 待审批的直发不占现货：普通计划 45 吨照样能提：' + (r.msg || ''));
  S.orders.push(seedstock.order());
  r = await call('o-g', Object.assign(planEv({ salesManager: '李杰', mode: 'direct' }), { trucks: [truck(5)] }));
  ok(!r.ok && /直发/.test(r.msg || ''), 'B6 客户不能提直发计划（直发由业务经理在出入库页直录）：' + r.msg);
  // B10：带 OPENID 冒充定时器
  r = await call('o-g', { Type: 'Timer' });
  ok(!(r.ok && r.data && r.data.expired !== undefined), 'B10 带 OPENID 的 Timer 不走锁价扫描');
  // B2：savePlanTrucks 归属
  S.orders.push({ _id: 'out1', code: 'SJTH-202609-091', mode: 'out', date: '2026-09-19', voided: false, salesOpenid: 'o-s', salesManager: '李杰', party: '甲',
    items: [{ spec: 'Φ16×9000', weight: 5, pieces: 2, truck: '晋A1' }], logs: [] });
  r = await call('o-s2', { action: 'savePlanTrucks', id: 'out1', truck: '晋Z9999' });
  ok(!r.ok && O('out1').items[0].truck === '晋A1', 'B2 姚旭升不能改李杰单子的车牌：' + r.msg);
  r = await call('o-s2', { action: 'savePlanTrucks', id: 'SEED-IN', truck: '晋Z9999' });
  ok(!r.ok, 'B2 入库单不走补司机');
  // A2：搬家业务经理的老单
  S.orders.push({ _id: 'out2', code: 'SJTH-202609-092', mode: 'out', date: '2026-09-19', voided: false, salesOpenid: 'o-s3old', salesManager: '搬家业务', party: '乙',
    items: [{ spec: 'Φ16×9000', weight: 5, pieces: 2, truck: '晋A2' }], logs: [] });
  r = await call('o-s3new', { action: 'savePlanTrucks', id: 'out2', truck: '晋A2', driver: '赵' });
  ok(r.ok, 'A2 换过微信的业务经理，老单（salesOpenid=旧号）仍算自己的：' + (r.msg || ''));

  console.log('\n══ 账号 / 手机号 / 导出 ══');
  // A1：伪造凭据
  const crypto = require('crypto');
  const t = Date.now();
  const forged = t + '.' + crypto.createHmac('sha256', 'shanjin-phone-env').update('o-new1|18611112222|' + t).digest('hex');
  // 2026-09-23 待办 0.3：注册现在必须选所属部门（Codex 09-22），各次注册都带上，好让被拦的理由仍是手机号那一关
  r = await call('o-new1', { action: 'register', name: '冒名', role: 'sales', orgUnit: '贸易分公司', phone: '18611112222', phoneSig: forged });
  ok(!r.ok && !S.users.some(u => u._openid === 'o-new1'), 'A1 旧默认密钥算出来的凭据注册不了：' + r.msg);
  PHONE.c1 = '18611113333';
  r = await call('o-new2', { action: 'bindPhone', code: 'c1' });
  const sig = r.data && r.data.phoneSig;
  ok(r.ok && sig && !/\./.test(sig), '真实验证拿到一次性凭据');
  r = await call('o-new3', { action: 'register', name: '别人', role: 'sales', orgUnit: '贸易分公司', phone: '18611113333', phoneSig: sig });
  ok(!r.ok, 'A1 别的微信拿这张凭据注册不了');
  const rec = S.counters.find(c => c.kind === 'phoneVerify' && c.openid === 'o-new2');
  rec._openid = 'o-new2';   // 模拟小程序端自己写进来的记录
  r = await call('o-new2', { action: 'register', name: '新人', role: 'sales', orgUnit: '贸易分公司', phone: '18611113333', phoneSig: sig });
  ok(!r.ok, 'A1 客户端自己写的核验记录（带 _openid）不认');
  delete rec._openid;
  r = await call('o-new2', { action: 'register', name: '新人', role: 'sales', orgUnit: '贸易分公司', phone: '18611113333', phoneSig: sig });
  ok(r.ok, '服务端核验记录 + 本人凭据 → 注册成功：' + (r.msg || ''));
  ok(!S.counters.some(c => c.kind === 'phoneVerify' && c.openid === 'o-new2'), '注册成功后凭据作废');
  // B7：并发注册
  PHONE.c2 = '18611114444';
  r = await call('o-new4', { action: 'bindPhone', code: 'c2' });
  const sig4 = r.data.phoneSig;
  const two = await Promise.all([1, 2].map(() => call('o-new4', { action: 'register', name: '双击', role: 'sales', orgUnit: '贸易分公司', phone: '18611114444', phoneSig: sig4 })));
  ok(S.users.filter(u => u._openid === 'o-new4').length === 1, 'B7 并发注册只留一条（' + two.map(x => x.ok).join('/') + '）');
  // A3：没有 OPENID
  as(undefined); r = await api.main({ action: 'me' });
  ok(!(r.ok && r.data && r.data.user && r.data.user.name === '张浩宇'), 'A3 api 没有 OPENID 不认人：' + (r.msg || JSON.stringify(r.data).slice(0, 40)));
  as(undefined); r = await exp.main({ type: 'ledger' });
  ok(!r.ok, 'A3 export 没有 OPENID 不导：' + r.msg);
  as(undefined); r = await st.main({ action: 'sniff', fileID: 'x' });
  ok(!r.ok, 'A3 settle 没有 OPENID 不放行：' + r.msg);
  // A4：手机号接回
  PHONE.c3 = '18600000008';
  r = await call('o-new5', { action: 'bindPhone', code: 'c3' });
  ok(!(r.data && r.data.claimed) && !S.users.find(u => u._id === 'q').uid, 'A4 退役的老记录不许被接回');
  S.users.push({ _id: 'z2', name: '重号', role: 'keeper', status: 'active', phone: '18600000009', orgUnit: '贸易分公司' });
  PHONE.c4 = '18600000009';
  r = await call('o-new6', { action: 'bindPhone', code: 'c4' });
  ok(!(r.data && r.data.claimed), 'A4 同号命中两条老记录 → 不猜，不接回');
  // A5：领导删领导/闻喜库
  r = await call('o-b', { action: 'removeUser', id: 'b2' });
  ok(!r.ok && S.users.some(u => u._id === 'b2'), 'A5 领导不能删另一位领导：' + r.msg);
  r = await call('o-b', { action: 'removeUser', id: 'w' });
  ok(!r.ok, 'A5 领导不能删闻喜库');
  // A11：退役客户绑公司
  r = await call('o-r', { action: 'setCompany', company: '某某有限公司' });
  ok(!r.ok, 'A11 退役账号不能绑公司');
  // A13 / 原型键：闻喜库调 settle 只读动作、constructor
  r = await (async () => { as('o-w'); return st.main({ action: 'lookupStock', fileID: 'x' }); })();
  ok(!r.ok && /业务岗/.test(r.msg || ''), 'A13 闻喜库不能调查库存：' + r.msg);
  r = await (async () => { as('o-a'); return st.main({ action: 'constructor' }); })();
  ok(!r.ok && /不认识/.test(r.msg || ''), 'settle 的 action=constructor 不会落到默认解析分支：' + r.msg);
  // A9：物采导出物流轨迹
  as('o-p'); r = await exp.main({ type: 'tracks', orderId: 'out1' });
  ok(!r.ok && /物采|无权限或不存在/.test(r.msg || ''), 'A9 物采不能导出库单的物流轨迹（09-26 58j 起和不存在同一句）：' + r.msg);
  // A17：非领导导经营报告
  as('o-k'); r = await exp.main({ type: 'report', report: { title: 'x' } });
  ok(!r.ok, 'A17 库管不能导经营报告 Word：' + r.msg);

  console.log('\n══ 出库 / 结算封账 ══');
  // S1：封账前结了 A 行，封账后补结 B 行 → 仍封账
  const o3 = { _id: 'in3', code: 'RK3', mode: 'in', date: '2026-09-05', voided: false, party: '建龙',
    items: [{ spec: 'Φ12×9000', weight: 10, pieces: 4, settled: true, costPrice: 3000, costAmount: 30000 }, { spec: 'Φ14×9000', weight: 10, pieces: 4 }],
    logs: [{ t: PRE, act: '采购人工结算', by: '李尚明' }, { t: POST, act: '采购人工结算', by: '李尚明' }] };
  S.orders.push(o3);
  r = await call('o-p', { action: 'unsettleOrder', id: 'in3', reason: '想撤' });
  const r3 = await call('o-p', { action: 'applyRequest', orderId: 'in3', type: 'unsettle', reason: '想撤' });
  ok(!r.ok && !r3.ok, 'S1 封账前结过的单，封账后又补结一行 → 仍然封账：' + (r.msg || '') + ' / ' + (r3.msg || ''));
  // 撤销后重结：按重结时间
  const o4 = { _id: 'in4', code: 'RK4', mode: 'in', date: '2026-09-05', voided: false,
    items: [{ spec: 'Φ12×9000', weight: 10, settled: true, costPrice: 3000, costAmount: 30000 }],
    logs: [{ t: PRE, act: '采购人工结算' }, { t: new Date('2026-09-11T02:00:00Z'), act: '批准撤销结算' }, { t: POST, act: '采购人工结算' }] };
  const lock = require('../miniprogram/utils/settlelock.js');
  ok(lock.settleFrozen(o4) === false && lock.settleFrozen(o3) === true, '前端同口径：撤销后在封账后重结的不锁；o3 锁');
  ok(lock.settleFrozen(Object.assign({}, o3, { logs: o3.logs.map(l => Object.assign({}, l, { t: { $date: l.t.getTime() } })) })) === true
    && lock.settleFrozen(Object.assign({}, o4, { logs: o4.logs.map(l => Object.assign({}, l, { t: { $date: l.t.getTime() } })) })) === false, '日志时间是 {$date} 也认（不再解析成 NaN 误锁）');
  // S2：9-18 后重导 9 月初那张结算单：已结行被拒时不写单、不追加日志；红冲修正行不许覆盖封账行
  const logs0 = O('in3').logs.length;
  const row = { qty: 10, priceTax: 3500, amountTax: 35000, spec: 'Φ12×9000', product: '螺纹钢' };
  const sr = await st.applyRows([{ orderId: 'in3', itemIndex: 0, row: row }], '李尚明', []);
  ok(sr.rejected === 1 && O('in3').logs.length === logs0, 'S2 重导被拒 → 不追加「结算回填」日志（不会因此解封）');
  const sr2 = await st.applyRows([{ orderId: 'in3', itemIndex: 0, row: row, restate: true }], '李尚明', []);
  ok(sr2.rejected === 1 && sr2.why['9 月 18 日之前结算的行已封账，不能红冲覆盖'] === 1 && O('in3').items[0].costAmount === 30000, 'S2 红冲修正行不能覆盖封账行的成本（仍 30000）：' + JSON.stringify(sr2.why));
  // S12：已盖了别的票号的行不覆盖
  const its = [{ settled: true, invoiced: true, invoiceNo: 'A1', spec: 'Φ12×9000', costAmount: 1 }];
  const km = {}; km[st.itemSpecKey(its[0])] = { no: 'B2', date: '2026-09-19' };
  const ps = st.planStampItems(its, km, {});
  ok(!ps.changed && its[0].invoiceNo === 'A1', 'S12 已盖其他票号的行不被新一批票覆盖');
  // S3：已开销售结算单，库管确认带 rows 改吨数
  S.orders.push({ _id: 'out5', code: 'SJTH-202609-095', mode: 'out', date: '2026-09-19', voided: false, exported: true, wbRequired: true, wxStatus: 'done',
    salesOpenid: 'o-s', saleSettleStatus: 'settled', truck: '晋M5', items: [{ spec: 'Φ12×9000', weight: 20, pieces: 10, truck: '晋M5', salePrice: 3200, saleAmount: 64000 }],
    warehouseBills: [{ truck: '晋M5', at: POST, rows: [{ spec: 'Φ12×9000', weight: 20, pieces: 10 }] }], logs: [{ t: POST, act: '开销售结算单' }] });
  r = await call('o-k', { action: 'keeperConfirmBill', id: 'out5', rows: [{ spec: 'Φ12×9000', weight: 25, pieces: 10 }] });
  ok(!r.ok && O('out5').items[0].weight === 20, 'S3 已开销售结算单的，库管确认不能改吨数：' + r.msg);
  // S4 / S5：同规格两行 + 盘螺按吨
  const wx = () => ({ _id: 'out6', code: 'SJTH-202609-096', mode: 'out', date: '2026-09-19', voided: false, exported: true, wbRequired: true, wxStatus: 'pending',
    salesOpenid: 'o-s', truck: '晋M6',
    items: [{ spec: 'Φ12×9000', weight: 10, pieces: 5, truck: '晋M6', salePrice: 3200 }, { spec: 'Φ12×9000', weight: 10, pieces: 5, truck: '晋M6', salePrice: 3100 },
            { spec: '盘螺Φ8', weight: 6, pieces: 0, truck: '晋M6', salePrice: 3300 }], logs: [] });
  S.orders.push(wx());
  as('o-w'); let tk = await api.main({ action: 'qWenxiTasks' });
  const task = ((tk.data && (tk.data.tasks || tk.data)) || []).find(x => x._id === 'out6');
  const rows6 = task && task.trucks[0].rows;
  ok(rows6 && rows6.length === 2 && rows6[0].pieces === 10 && Math.abs(rows6[0].weight - 20) < 1e-6, 'S4 闻喜库看到的同规格两行合成一行：10 件 / 20 吨');
  // 2026-09-24 用户原话「盘螺是过磅」：盘螺那行新前端报过磅吨数（这里照计划 6 吨报，不影响下面几条件数断言）
  const up = pcs => call('o-w', { action: 'uploadWenxiBill', id: 'out6', truck: '晋M6', bill: ['a'], stamp: ['b'], head: ['c'], tail: ['d'], pieces: pcs, weights: [{ spec: '盘螺Φ8', weight: 6 }] });
  r = await up([{ spec: 'Φ12×9000', pieces: 10 }, { spec: '盘螺Φ8', pieces: 0 }]);
  let o6 = O('out6');
  const w6 = o6.items.map(i => i.weight);
  ok(r.ok && Math.abs(w6[0] + w6[1] - 20) < 0.002 && !r.data.mismatch, 'S4 同规格填 10 件 → 两行合计 20 吨（不是 40）：' + w6.join('/'));
  ok(Math.abs(w6[2] - 6) < 0.001, 'S5 盘螺计划没有件数 → 实发按计划 6 吨，不折成 0：' + w6[2]);
  r = await up([{ spec: 'Φ12×9000', pieces: 8 }, { spec: '盘螺Φ8', pieces: 0 }]);
  o6 = O('out6');
  ok(r.ok && Math.abs(o6.items[0].weight + o6.items[1].weight - 16) < 0.002 && r.data.mismatch === true, 'S5 同车重传 8 件：按原计划件重算 16 吨，并标与计划不符：' + (o6.items[0].weight + o6.items[1].weight));
  r = await up([{ spec: 'Φ12×9000', pieces: 5 }, { spec: 'Φ12×9000', pieces: 3 }, { spec: '盘螺Φ8', pieces: 0 }]);
  o6 = O('out6');
  ok(r.ok && Math.abs(o6.items[0].weight + o6.items[1].weight - 16) < 0.002, 'S4 老前端按行报 5 件 + 3 件 → 累加成 8 件，不是后一行盖前一行');
  // S6：库管改定 19.5 后开结算不被改回
  // 2026-10-11 改判据（用户令：「盘螺出库一定按照闻喜库提交的实际吨数为准，因为盘螺都是过磅」）：
  //   原断言「库管能把过磅的盘螺 6 吨改成 6.2 并通过」是旧口径；现改成断言被拒、吨数保持 6。
  //   库管改非盘螺行照旧可以，所以后一条的「库管改定」只改螺纹行（15.5 吨）、盘螺行照过磅 6 吨，合计 15.5+6=21.5（原 21.7 = 15.5+6.2）；其余判据不动。
  r = await call('o-k', { action: 'keeperConfirmBill', id: 'out6', rows: [{ spec: 'Φ12×9000', weight: 15.5, pieces: 8 }, { spec: '盘螺Φ8', weight: 6.2 }] });
  ok(!r.ok && /盘螺按过磅吨数/.test(r.msg || '') && Math.abs(O('out6').items[2].weight - 6) < 0.0005, 'S6 库管改过磅的盘螺 6→6.2：被拒，吨数保持 6：' + (r.msg || ''));
  r = await call('o-k', { action: 'keeperConfirmBill', id: 'out6', rows: [{ spec: 'Φ12×9000', weight: 15.5, pieces: 8 }, { spec: '盘螺Φ8', weight: 6 }] });
  ok(r.ok, '库管改定实发（盘螺行照过磅吨）：' + (r.msg || ''));
  r = await call('o-s', { action: 'issueSaleBill', id: 'out6', rows: [{ spec: 'Φ12×9000', weight: 99, price: 3200 }, { spec: '盘螺Φ8', weight: 99, price: 3300 }] });
  o6 = O('out6');
  ok(r.ok && Math.abs(o6.totalWeight - 21.5) < 0.002, 'S6 开结算按库管改定的 21.5 吨，不按盖章单重分摊、不听开单填的 99：' + (r.msg || o6.totalWeight));
  r = await call('o-k', { action: 'keeperConfirmBill', id: 'out5', rows: [{ spec: 'Φ99×9000', weight: 1 }] });
  ok(!r.ok, 'S3 确认带本单没有的规格 → 拒');
  // S7：盖章单漏规格
  S.orders.push({ _id: 'out7', code: 'SJTH-202609-097', mode: 'out', date: '2026-09-19', voided: false, exported: true, wbRequired: true, wbConfirmed: true, wxStatus: 'done',
    salesOpenid: 'o-s', truck: '晋M7', items: [{ spec: 'Φ12×9000', weight: 10, pieces: 5 }, { spec: 'Φ14×9000', weight: 10, pieces: 4 }],
    warehouseBills: [{ truck: '晋M7', at: POST, rows: [{ spec: 'Φ12×9000', weight: 10, pieces: 5 }] }], logs: [] });
  r = await call('o-s', { action: 'issueSaleBill', id: 'out7', rows: [{ spec: 'Φ12×9000', weight: 10, price: 3200 }, { spec: 'Φ14×9000', weight: 99, price: 3200 }] });
  ok(!r.ok && /Φ14/.test(r.msg || '') && O('out7').saleSettleStatus !== 'settled', 'S7 盖章单上没有的规格，不拿开单填的 99 吨顶上：' + r.msg);

  console.log('\n══ 用户定的口径（2026-09-17） ══');
  const mailSrc = require('fs').readFileSync(require('path').join(__dirname, '../cloudfunctions/dailyExportMail/index.js'), 'utf8');
  ok(!/aixueying|AUTO_INBOX/.test(mailSrc), '每日邮件不再固定抄送自动核账邮箱');
  ok(/buildDailyReport\(prevDayCN\(end\)\)/.test(mailSrc), '经营日报统计前一天');

  console.log(bad === 0 ? '\n✅ d79 全部通过' : ('\n❌ d79 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
