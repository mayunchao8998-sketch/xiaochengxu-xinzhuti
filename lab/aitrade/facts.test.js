'use strict';
const F = require('./fixtures');
const cases = [];
const T = (id, name, fn) => cases.push({ id, name, fn });
const src = () => require(F.FN_DIR + 'source');
function seed() {
  F.fresh();
  const customer = F.S.users.find(u => u._id === 'U-G1a');
  customer.phone = 'FAKE_PHONE_MARKER';
  F.S.orders = [
    { _id: 'i1', code: 'IN-A', date: '2026-09-01', mode: 'in', items: [{ spec: 'Φ16×9000', weight: 100, pieces: 200, privateLedger: 'FAKE_STOCK_SECRET_MARKER' }] },
    { _id: 'o1', code: 'OUT-A', date: '2026-09-10', mode: 'out', wxStatus: 'kconfirm', salesOpenid: 'oT-S1', companyKey: 'co-g1', phone: 'FAKE_PHONE_MARKER', driver: 'FAKE_DRIVER_MARKER', billFile: 'FAKE_BILL_MARKER', items: [{ spec: 'Ф16х9米', weight: 20, pieces: 40, costPrice: 391177 }] },
    { _id: 'c1', code: 'COR-A', correctsCode: 'OUT-A', date: '2026-09-11', mode: 'out', salesOpenid: 'oT-S1', companyKey: 'co-g1', items: [{ spec: 'Φ16×9000mm', weight: -2, pieces: -4 }] },
    { _id: 'd1', code: 'DIRECT-A', date: '2026-09-12', mode: 'direct', items: [{ spec: 'Φ16×9000', weight: 900, pieces: 1000 }] },
    { _id: 'v1', code: 'VOID-A', date: '2026-09-12', mode: 'in', voided: true, items: [{ spec: 'Φ16×9000', weight: 500, pieces: 999 }] }
  ];
  F.S.plans = [
    { _id: 'p1', status: 'locked', mode: 'stock', _openid: 'oT-G1a', companyKey: 'co-g1', salesOpenid: 'oT-S1', rows: [{ spec: 'Φ16×9000', weight: 10, pieces: 20, privatePlan: 'FAKE_PLAN_SECRET_MARKER' }] },
    { _id: 'p2', status: 'approved', issuing: true, rows: [{ spec: 'Φ16×9000', weight: 5, pieces: 10 }] },
    { _id: 'p3', status: 'approved', issuing: true, orderId: 'o1', rows: [{ spec: 'Φ16×9000', weight: 3, pieces: 6 }] },
    { _id: 'p4', status: 'pending', rows: [{ spec: 'Φ16×9000', weight: 7, pieces: 14 }] }
  ];
  F.S.prices = [{ _id: 'price1', date: '2026-09-01', spread: 100, items: [{ diameter: 16, category: '螺纹钢', mill: 3100 }] }];
}
const query = { scopeKey: 'role:boss', requiredSources: ['orders', 'plans'], optionalSources: ['users', 'prices'] };
T('AF01', '守恒/字形/占用：坏掉归一、符号、回填释放任一项必须变红', async ck => {
  seed(); const before = F.snapBiz(), f = await src().readFacts(query, {}), s = f.stock && f.stock[0];
  ck(!!s && f.stock.length === 1, '四种字形一个桶，不混直发与作废');
  ck(s && s.physicalMilli === 82000 && s.physicalPieces === 164, '100−20+2=82吨，200−40+4=164件');
  ck(s && s.reservedMilli === 15000 && s.reservedPieces === 30, '锁10+出单中5=15吨/30件；回填后释放');
  ck(s && s.availableMilli === 67000 && s.availablePieces === 134, '可用67吨/134件，吨件独立');
  ck(s && s.oldestDays === 32 && s.ageBasis === 'accounting_layer' && s.layerMilli === 82000, '09-01至10-03=32天，仅账面成本层库龄');
  ck(s && s.frozenApplicable === false && s.frozenMilli === null && s.inTransitMilli === null, '无冻结维度明确不适用；采购在途未知不当0');
  ck(f.trades && f.trades.length === 2 && f.trades[0].outMilli === 20000 && f.trades[1].returnMilli === 2000, '成交事件保留业务日，负吨为退回而非正销量');
  ck(f.cash === null && f.quotes === null && f.missing.some(m => m.code === 'NO_CASH_SOURCE'), '现金/实际询价无权威来源均null');
  ck(f.market && f.market[0].series[0].priceFenPerTon === 300000, '指导价3100−100=3000元/吨，不当真实采购询价');
  ck(f.demand && f.demand.some(d => d.planRef === 'p1' && d.coveredMilli === 10000), '锁货已有覆盖，不重复生成缺口');
  ck(F.bizSame(before).length === 0, '业务集合零写入');
  ck(!/costFen|grossFen|costAmount|costPrice|oT-|billFile|driver|phone/.test(JSON.stringify(f)), '事实包无成本、毛利、原身份及媒体');
  ck(!/391177|FAKE_PHONE_MARKER|FAKE_DRIVER_MARKER|FAKE_BILL_MARKER|FAKE_STOCK_SECRET_MARKER|FAKE_PLAN_SECRET_MARKER/.test(JSON.stringify(f)), '成本改名、计划/库存敏感值也不得泄漏');
});
T('AF02', '不完整/异动/数量非法：不能交半截或把未知写0', async ck => {
  seed(); F.S.__throwOn = { orders: 'fake_read_failure' }; let f = await src().readFacts(query, {});
  ck(f.stock === null && f.trades === null && f.complete === false, '订单读失败库存成交未知');
  seed(); F.S.orders[0].items[0].weight = 'bad'; f = await src().readFacts(query, {});
  ck(f.stock === null && f.trades === null && !f.complete && f.missing.some(m => m.code === 'FACT_ROW_INVALID'), '坏数量拒绝整订单派生，不吞行');
  seed(); F.S.__throwOn = { plans: 'fake_read_failure' }; f = await src().readFacts(query, {});
  ck(f.stock === null && f.plans === null && f.demand === null, '占用源缺失不能以0占用出可售');
  seed(); f = await src().readFacts(query, { maxRows: 2 });
  ck(f.stock === null && f.trades === null && !f.complete, '超上限不派生局部事实');
  seed(); F.S.orders.push({ _id: 'future', date: '2026-10-04', mode: 'out', items: [{ spec: 'Φ16×9000', weight: 1, pieces: 1 }] });
  f = await src().readFacts(query, {});
  // 2026-10-15 审核 7（AI 代码 16 项）：期望按用户裁定改——「未来单不算在库」：只跳过这一行并把 _id 记进 missing，整份库存不再变 null（原断言：未来业务日整份库存 null）
  ck(f.stock !== null && !f.stock.some(r => r.displaySpec === 'Φ16×9000' && r.physicalMilli < 0) && f.missing.some(m => m.code === 'ORDER_FUTURE_DATED_SKIPPED' && m.ref === 'future'), '未来业务日的单跳过、不算在库，_id 记进 missing，库存其余行照常');
});
T('AF03', '客户信号公司归属和scope：信任计划自带scope或现公司必须变红', async ck => {
  seed(); F.S.plans = [
    { _id: 'good', status: 'rejected', _openid: 'oT-G1a', companyKey: 'co-g1', scopeKey: 'co-g2', rows: [{ spec: 'Φ16×9000', weight: 1, pieces: 2 }] },
    { _id: 'wrong', status: 'rejected', _openid: 'oT-G1a', companyKey: 'co-g2', rows: [{ spec: 'Φ16×9000', weight: 1, pieces: 2 }] },
    { _id: 'internal', status: 'rejected', _openid: 'oT-S1', companyKey: { internal: true }, rows: [{ spec: 'Φ16×9000', weight: 1, pieces: 2 }] }
  ];
  const f = await src().readFacts(query, {}), g = (f.signals || []).filter(s => s.role === 'guest');
  ck(g.length === 1 && g[0].ref === 'good' && g[0].ownerUserId === 'U-G1a', '错公司和内部账号没有客户信号');
  ck(g[0] && g[0].scopeKey === 'co:co-g1' && g[0].companyKey === 'co-g1', 'scope强制由权威companyKey构造');
  ck(f.users && !Array.isArray(f.users) && Object.getPrototypeOf(f.users) === null && f.users['U-G1a'].companyKey === 'co-g1', '当前在用账号公司映射，无原型链');
  ck(Object.keys(f.users['U-G1a']).join() === 'companyKey', '用户投影只许companyKey，不带电话等字段');
  ck(g[0] && Array.isArray(g[0].checks) && g[0].checks.every(x => ['核对申请状态'].includes(x)), '客户检查项来自固定词表');
  seed(); F.S.plans[0].status = 'rejected'; F.S.users.find(u => u._id === 'U-G1a').status = 'disabled';
  let z = await src().readFacts(query, {});
  ck(!z.users['U-G1a'] && !z.signals.some(s => s.role === 'guest'), '已停用账号不出映射及客户信号');
  seed(); F.S.plans[0].status = 'rejected'; F.S.users.find(u => u._id === 'U-G1a').companyKey = 'co-g2';
  z = await src().readFacts(query, {});
  ck(z.users['U-G1a'].companyKey === 'co-g2' && !z.signals.some(s => s.role === 'guest'), '改公司取当前值，不认旧单归属');
  seed(); F.S.users.push(Object.assign({}, F.S.users.find(u => u._id === 'U-G1a'), { _id: 'duplicate' }));
  const x = await src().readFacts(query, {});
  ck(!(x.signals || []).some(s => s.role === 'guest'), '同一身份多账号不自动认领');
  seed(); F.S.plans[0].companyKey = '#internal';
  const internal = await src().readFacts(query, {});
  ck(internal.demand.find(d => d.planRef === 'p1').customerRef === null, '内部#标记不作为需求客户引用');
});
T('AF04', '订单资料核实和计划更改只取持久化证据，不虚构变更', async ck => {
  seed(); F.S.orders[1].wenxiBills = [{ bill: ['fake-file'], stamp: ['fake-stamp'], head: ['fake-head'], tail: ['fake-tail'] }];
  F.S.orders[1].wbConfirmed = false;
  F.S.plans[0].changePending = { kind: 'request' };
  const f = await src().readFacts(query, {});
  ck((f.signals || []).some(s => s.type === 'MATERIALS_CHECK' && s.ref === 'o1' && s.role === 'keeper'), '资料待核信号给库管，无媒体地址');
  ck(!(f.signals || []).some(s => s.type === 'PLAN_CHANGE') && f.missing.some(m => m.code === 'PLAN_CHANGE_SOURCE_NOT_ALLOWED'), '计划自带changePending不是现有权威改单源，不编信号');
  ck(!(f.signals || []).some(s => s.ref === 'p4' && s.type === 'PLAN_CHANGE'), '普通待审批不冒充刚改单');
  ck(f.missing.some(m => m.code === 'NO_CHANGE_BASELINE'), '没有前后事件基线不能推断每次变更');
  F.S.orders[1].date = '2026-09-03';
  const edge = await src().readFacts(query, {});
  ck(edge.signals.some(s => s.type === 'MATERIALS_CHECK' && s.ref === 'o1'), '第30个日序差仍须出资料核实');
  F.S.orders[1].date = '2026-09-02';
  F.S.orders.push(Object.assign({}, F.S.orders[1], { _id: 'another-old', code: 'ANOTHER-OLD' }));
  const old = await src().readFacts(query, {});
  ck(!old.signals.some(s => s.type === 'MATERIALS_CHECK') && old.missing.some(m => m.code === 'MATERIALS_OUTSIDE_WINDOW'), '31天以前旧资料不集中提醒，保留窗口缺口');
  ck(old.missing.filter(m => m.code === 'MATERIALS_OUTSIDE_WINDOW').length === 1, '多张旧单只出一条窗口缺口');
});
T('AF05', '指纹相同不能掩盖末尾计数与读取条数不一致', async ck => {
  seed(); const store = require(F.FN_DIR + 'store'), original = store.biz.count;
  store.biz.count = async function () { return (await original.apply(this, arguments)) + 1; };
  try {
    const r = await src().readAll('orders', {}, { maxRows: 20000 });
    ck(!r.complete && !r.stable && r.code === 'SOURCE_COUNT_MISMATCH' && r.rows.length === 0, '两遍同指纹但数量缺一条，不能交半截');
  } finally { store.biz.count = original; }
});
T('AF06', '独立审查反例：锁货坏行、同规格需求和账面层差异', async ck => {
  seed(); F.S.plans[0].rows = null; let f = await src().readFacts(query, {});
  ck(!f.complete && f.stock === null && f.missing.some(m => m.source === 'plans' && m.code === 'FACT_ROW_INVALID'), '锁货坏rows不吞成0占用');
  seed(); F.S.plans = [{ _id: 'same', status: 'pending', companyKey: 'co-g1', rows: [{ spec: 'Φ16×9000', weight: 10, pieces: 20 }, { spec: 'Ф16х9米', weight: 20, pieces: 40 }] }];
  f = await src().readFacts(query, {});
  ck(f.demand.length === 1 && f.demand[0].quantityMilli === 30000, '同一计划同规格10+20=30，不能被规则去重漏20');
  seed(); F.S.orders = [{ _id: 'out-first', code: 'OUT-FIRST', date: '2026-09-01', mode: 'out', items: [{ spec: 'Φ16×9000', weight: 20, pieces: 40 }] },
    { _id: 'in-later', code: 'IN-LATER', date: '2026-09-10', mode: 'in', items: [{ spec: 'Φ16×9000', weight: 100, pieces: 200 }] }];
  F.S.plans = []; f = await src().readFacts(query, {});
  ck(f.stock[0].physicalMilli === 80000 && f.stock[0].layerMilli === 100000 && f.stock[0].discrepancy === true && f.missing.some(m => m.code === 'STOCK_LAYER_DISCREPANCY'), '先出后入80实物/100层，列差异不声称一致');
});
T('AF07', '审核合入项：id 不是非空字符串——读取层直接失败关闭（SOURCE_BAD_ID），派生层再兜一道不让数字/空 id 进 plans/signals', async ck => {
  seed(); F.S.plans = [
    { _id: 7, status: 'rejected', _openid: 'oT-G1a', companyKey: 'co-g1', rows: [{ spec: 'Φ16×9000', weight: 1, pieces: 2 }] },
    { _id: 'ok', status: 'rejected', _openid: 'oT-G1a', companyKey: 'co-g1', rows: [{ spec: 'Φ16×9000', weight: 1, pieces: 2 }] }
  ];
  const f = await src().readFacts(query, {});
  ck(f.plans === null && f.missing.some(m => m.source === 'plans' && m.code === 'SOURCE_BAD_ID' && m.required === true) && !(f.signals || []).some(s => s.role === 'guest'), '数字 id 的计划：plans 整源失败关闭，不出客户信号');
  // 派生层兜底：读完后行里的 _id 被改成数字/空串，也不能进 plans / signals
  seed();
  const res = {};
  for (const c of ['orders', 'plans', 'prices', 'users']) res[c] = await src().readAll(c, {}, { maxRows: 100 });
  F.S.plans = [{ _id: 'ok', status: 'rejected', _openid: 'oT-G1a', companyKey: 'co-g1', rows: [{ spec: 'Φ16×9000', weight: 1, pieces: 2 }] }];
  res.plans = await src().readAll('plans', {}, { maxRows: 100 });
  res.plans.rows = res.plans.rows.concat([Object.assign({}, res.plans.rows[0], { _id: 7 }), Object.assign({}, res.plans.rows[0], { _id: '' })]);
  const d = require(F.FN_DIR + 'source-facts').derive(res, '2026-10-03');
  ck(d.missing.some(m => m.source === 'plans' && m.code === 'FACT_ROW_INVALID' && m.required === true), '丢行要记：plans FACT_ROW_INVALID（不许静默）');
  // 丢行后走规则：只出运维故障，不出经营建议
  const cs = require(F.FN_DIR + 'rules').detectCases(Object.assign({ scopeKey: 'role:boss', asOfBJ: '2026-10-03', complete: true, stock: [], trades: [], tradesFromDay: null, tradesWindowDays: null, demand: [], quotes: [], saleQuotes: [], market: [], cash: null, users: [] }, d), { rev: 1, policyVersion: 'x' }, '2026-10-03');
  ck(cs.length > 0 && cs.every(c => c.type === 'SYSTEM_FAILURE'), '丢行后只出运维故障：' + cs.map(c => c.type).join());
  ck(d.plans.map(p => p.id).join() === 'ok' && d.signals.filter(s => s.role === 'guest').map(s => s.ref).join() === 'ok', '派生层：只剩字符串 id（' + d.plans.map(p => JSON.stringify(p.id)).join() + '）');
});

T('AF08', 'D14 fundUsed 不动不当现金：事实包不含额度累计；回款缺失现金仍 null；业务集合零写入', async ck => {
  seed(); F.S.millstock = [{ _id: 'cfg', fundUsed: 987654321, fundLimit: 480000000 }]; F.S.config = [{ _id: 'millstock', fundUsed: 987654321 }];
  F.S.orders.push({ _id: 'o9', code: 'OUT-NOPAY', date: '2026-09-20', mode: 'out', salesOpenid: 'oT-S1', companyKey: 'co-g1', items: [{ spec: 'Φ16×9000', weight: 5, pieces: 10 }] });
  const before = F.snapBiz(), f = await src().readFacts(query, {});
  ck(f.cash === null && f.missing.some(m => m.code === 'NO_CASH_SOURCE'), '没有可核现金来源 → cash 为 null，不用额度/累计采购额顶替：' + JSON.stringify(f.cash));
  ck(!/987654321|480000000|fundUsed|fundLimit/.test(JSON.stringify(f)), '事实包里没有 fundUsed、额度数字');
  ck(F.bizSame(before).length === 0 && F.S.millstock[0].fundUsed === 987654321, '额度累计原样，业务集合零写入');
  // 2026-10-16 用户令「可用现金就是预付额度」：事实层唯一许可的 fundUsed 引用是 cashOf 里的 PRICE.fundUsed(orderRows, …)（与预付额度页同一份算法）；其余读取层与规则层仍一律不许引用
  const rd = n => require('fs').readFileSync(F.FN_DIR + n, 'utf8').replace(/\/\/.*$/gm, '');
  const sf = rd('source-facts.js'), allow = 'PRICE.fundUsed(orderRows,';
  ck(!/fundUsed/.test(rd('source.js') + rd('rules.js')) && (sf.match(/fundUsed/g) || []).length === 1 && sf.indexOf(allow) >= 0, '读取层与规则层代码不引用 fundUsed（注释除外；唯一例外＝事实层 cashOf 的 PRICE.fundUsed(orderRows, …) 一处）');
});
module.exports = { cases };
