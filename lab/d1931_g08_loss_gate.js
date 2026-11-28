// d1931 · 2026-10-16 G08 亏损单须领导确认（服务端强制）：销售结算三条路＋计划审批
// 样本：A 40吨@1000 → 卖 10 吨：1100 元/吨赚、1000 元/吨正好 0、999.99 亏 0.10 元、900 亏 1000 元。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SPEC = 'Φ20×12000', E = '电商分公司';
const REVERT = process.env.D1931_REVERT || '';   // 撤修：D1931_REVERT=a1 把运维放回「带数显式确认」旧口径，8／8b／8c 的新断言必须红
// 问774a 反证：b1 撤掉 bothLoss 触发 → 13g2 必须红；b2 把「净额<0 才算亏」改成「净额不大于 0 就算亏」（保本容差收成 >0 才不亏）→ 13g 必须红
const PL = "pk.specs.some(function (s) { return s.verdict === 'bothLoss'; })";
const REPL = [];
if (REVERT === 'a1') REPL.push({ from: "function selfLeader(me) { return me && me.role === 'boss' && isTopLeader(me) ? me : null; }", to: "function selfLeader(me) { return isTopLeader(me) ? me : null; }" });
if (REVERT === 'b1') REPL.push({ from: PL, to: 'false' });
if (REVERT === 'b2') REPL.push({ from: PL, to: "pk.specs.some(function (s) { return s.verdict === 'bothLoss' || (s.profit && s.breakeven && s.profit.netFen <= 0 && s.breakeven.netFen <= 0); })" });
const api = load('cloudfunctions/api/index.js', REPL.length ? { replace: REPL } : undefined);
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const TODAY = bj(Date.now()), ago = d => bj(Date.now() - d * 86400e3);
let rq = 0;
const call = async (who, a) => { as(who); return api.main(Object.assign({ reqId: 'g08lab-req-' + String(++rq).padStart(6, '0') }, a)); };
const IN = (id, code, date, w, pr, x) => Object.assign({ _id: id, code, mode: 'in', date, voided: false, totalWeight: w, orgUnit: '公司领导', items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr }] }, x || {});
const OUT = (id, x) => Object.assign({ _id: id, code: 'CK-' + id, mode: 'out', wbConfirmed: true, date: ago(1), voided: false, salesOpenid: 'o-s', salesManager: '业务甲', party: '客户甲', orgUnit: '物资贸易总部', channel: 'external', payStatus: 'unpaid',
  totalWeight: 10, totalPieces: 4, totalSale: 11000, items: [{ spec: SPEC, weight: 10, pieces: 4, salePrice: 1100, saleAmount: 11000 }], saleSettleStatus: 'none', saleInvoiceStatus: 'none', settleStatus: 'none', logs: [], createTime: new Date() }, x || {});
const U = [
  { _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'be', _openid: 'o-be', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
  { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 's2', _openid: 'o-s2', name: '业务乙', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户', companyKey: '演练客户' }];
const seed = (orders, plans) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = JSON.parse(JSON.stringify(U)); S.orders = JSON.parse(JSON.stringify(orders)); S.plans = plans || []; S.prices = []; S.requests = []; S.counters = []; S.oplogs = [];
};
const BASE = () => [IN('A', 'A', ago(30), 40, 1000)];
const od = id => S.orders.find(o => o._id === id);
const settle = (who, id, price, x) => call(who, Object.assign({ action: 'settleSale', id, price }, x || {}));
(async () => {
  console.log('\n【d1931】G08 亏损单须领导确认');
  // 1 业务经理结算亏的：送领导，不落结算
  seed(BASE().concat([OUT('L')]));
  let r = await settle('o-s', 'L', 900);
  ok(r.ok && r.data.lossPending === true && r.data.loss.bookFen === -100000 && r.data.loss.wholeFen === null && /账面亏 1,000.00 元/.test(r.data.loss.text) && r.data.loss.minPrice === 1000, '1 亏 1000 元：已送领导确认，wholeFen 不再算加权口径（问770），保本价（本单先进先出）1000（' + JSON.stringify(r.data && r.data.loss) + '）');
  ok(od('L').saleSettleStatus !== 'settled' && od('L').lossPending && od('L').lossPending.byOpenid === 'o-s' && !od('L').lossConfirm, '1b 单子没落结算，lossPending 记了提交人，没有确认记');
  ok(od('L').logs.some(l => l.act === '亏损单送领导确认'), '1c 单据日志有「亏损单送领导确认」');
  // 1 反证：不亏的直接过
  seed(BASE().concat([OUT('N')]));
  r = await settle('o-s', 'N', 1100);
  ok(r.ok && !r.data.lossPending && od('N').saleSettleStatus === 'settled' && !od('N').lossPending, '1 反证：赚钱的单直接结算，不拦');
  // 2 亏 0 元边界
  seed(BASE().concat([OUT('Z'), OUT('Y')]));
  r = await settle('o-s', 'Z', 1000);
  ok(r.ok && !r.data.lossPending && od('Z').saleSettleStatus === 'settled', '2 正好打平（亏 0 元）不算亏，直接结算');
  r = await settle('o-s', 'Y', 999.99);
  ok(r.ok && r.data.lossPending === true && r.data.loss.bookFen === -10, '2 反证：差 0.01 元/吨（亏 0.10 元）就拦（' + JSON.stringify(r.data && r.data.loss) + '）');
  // 3 越权：确认只给公司领导和运维
  seed(BASE().concat([OUT('L')]));
  await settle('o-s', 'L', 900);
  for (const [w, nm] of [['o-s', '提交的业务经理'], ['o-s2', '别的业务经理'], ['o-k', '库管'], ['o-g', '客户'], ['o-be', '分公司领导']]) {
    r = await call(w, { action: 'confirmLossSettle', id: 'L', confirmLossFen: -100000 });
    ok(r.ok === false && od('L').saleSettleStatus !== 'settled' && od('L').lossPending, '3 越权：' + nm + ' 点不了，单子仍待确认（' + r.msg + '）');
  }
  r = await call('o-s', { action: 'qLossPending' });
  ok(r.ok === false, '3b 越权：业务经理看不了「待我确认」');
  r = await call('o-be', { action: 'qLossPending' });
  ok(r.ok === false, '3c 越权：分公司领导看不了「待我确认」');
  // 4 绕过前端直调云函数
  r = await settle('o-s', 'L', 900, { confirmLossFen: -100000 });
  ok(r.ok && r.data.lossPending === true && od('L').saleSettleStatus !== 'settled', '4 业务经理直调 settleSale 自带 confirmLossFen：照样送领导，过不了');
  r = await settle('o-s', 'L', 900, { ctx: { leader: { role: 'boss' }, fen: -100000 }, leader: { role: 'boss' }, fen: -100000, _loss: true });
  ok(r.ok && r.data.lossPending === true && od('L').saleSettleStatus !== 'settled', '4b 业务经理在事件里伪造 ctx／leader：不认');
  r = await call('o-s', { action: 'issueSaleBill', id: 'L', rows: [{ spec: SPEC, weight: 10, price: 900 }] });
  ok(r.ok && r.data.lossPending === true && od('L').saleSettleStatus !== 'settled', '4c 业务经理改走 issueSaleBill 开单：同样送领导，不开单');
  r = await call('o-s', { action: 'settleSaleBatch', orders: [{ id: 'L', prices: [{ spec: SPEC, price: 900 }] }], settleNo: 'X1', confirmLossFen: -100000 });
  ok(r.ok && r.data.n === 0 && r.data.lossPending.length === 1 && od('L').saleSettleStatus !== 'settled', '4d 业务经理改走批量回填：同样送领导（' + JSON.stringify(r.data.lossPending) + '）');
  // 4 反证：领导确认后同一单能过
  r = await call('o-b', { action: 'confirmLossSettle', id: 'L', confirmLossFen: -100000 });
  ok(r.ok && od('L').saleSettleStatus === 'settled', '4 反证：公司领导点「知道亏，照出」后放行（' + (r.msg || 'ok') + '）');
  // 5 留痕
  const lc = od('L').lossConfirm;
  ok(lc && lc.by === '公司领导' && lc.byRole === 'boss' && lc.code === 'CK-L' && lc.bookFen === -100000 && lc.at && lc.via === 'queue', '5 留痕：谁／何时／哪单／亏多少都在 lossConfirm（' + JSON.stringify(lc) + '）');
  ok(od('L').logs.some(l => l.act === '知道亏，照出' && l.by === '公司领导' && /1,000.00/.test(l.note)), '5b 单据日志有「知道亏，照出」，记了确认人和金额');
  ok(od('L').totalSale === 9000 && od('L').saleSettleBy === 'import' && !od('L').lossPending, '5c 放行按业务经理最后一次提交的价落（9000、批量路径），待确认已清');
  // 6 已确认后不重复拦
  r = await call('o-b', { action: 'confirmLossSettle', id: 'L', confirmLossFen: -100000 });
  ok(r.ok === false, '6 已放行的单再点：没有待确认的了，不重复处理（' + r.msg + '）');
  ok(od('L').logs.filter(l => l.act === '知道亏，照出').length === 1, '6b 确认记只一条');
  // 6 反证：金额变了不能凭旧数放行
  seed(BASE().concat([OUT('L')]));
  await settle('o-s', 'L', 900);
  r = await call('o-b', { action: 'confirmLossSettle', id: 'L', confirmLossFen: -99999 });
  ok(r.ok === false && od('L').saleSettleStatus !== 'settled', '6 反证：领导看到的数和现在不一致（-99999 vs -100000）→ 不放行（' + r.msg + '）');
  r = await call('o-b', { action: 'confirmLossSettle', id: 'L' });
  ok(r.ok === false && od('L').saleSettleStatus !== 'settled', '6c 不带数直调也不放行');
  // 7 退回
  r = await call('o-b', { action: 'confirmLossSettle', id: 'L', back: true, reason: '价太低' });
  ok(r.ok && r.data.back && !od('L').lossPending && od('L').saleSettleStatus !== 'settled' && od('L').logs.some(l => l.act === '领导退回亏损结算'), '7 领导退回：待确认清掉、未落结算、留日志');
  r = await settle('o-s', 'L', 1050);
  ok(r.ok && !r.data.lossPending && od('L').saleSettleStatus === 'settled' && !od('L').lossConfirm, '7b 业务经理改价重填后正常结算（不亏，不留确认记）');
  // 8 运维（admin）不是领导（问058-9 审核裁定）：亏单不再「带数显式确认」放行，一律挂待确认，等领导在待我确认里放行
  seed(BASE().concat([OUT('L')]));
  r = await settle('o-a', 'L', 900);
  ok(r.ok && r.data.lossPending === true && !r.needLossConfirm && !!od('L').lossPending && od('L').saleSettleStatus !== 'settled' && !od('L').lossConfirm, '8 运维结算亏单：挂待确认、不回「要确认」、未落结算、没有确认记');
  r = await settle('o-a', 'L', 900, { confirmLossFen: -100000 });
  ok(r.ok && r.data.lossPending === true && od('L').saleSettleStatus !== 'settled' && !od('L').lossConfirm, '8b 运维即使带对账面亏的数显式确认：仍挂待确认，未落结算，没有 lossConfirm(via=self)');
  r = await call('o-b', { action: 'confirmLossSettle', id: 'L', confirmLossFen: -100000 });
  ok(r.ok && od('L').saleSettleStatus === 'settled' && od('L').lossConfirm && od('L').lossConfirm.by === '公司领导' && od('L').lossConfirm.via === 'queue', '8c 领导在待我确认里带对数放行：落已结算，确认记写领导本人（via=queue）');
  // 8 反证：不亏时运维不弹
  seed(BASE().concat([OUT('N')]));
  r = await settle('o-a', 'N', 1100);
  ok(r.ok && od('N').saleSettleStatus === 'settled' && !od('N').lossConfirm, '8 反证：不亏的单运维直接结算，不弹');
  // 9 寄存单不触发
  seed(BASE().concat([OUT('C', { stockOwner: '华东分公司' })]));
  r = await settle('o-s', 'C', 900);
  ok(r.ok && !r.data.lossPending && od('C').saleSettleStatus === 'settled', '9 寄存货（stockOwner）亏也不触发，不进自营口径');
  seed(BASE().concat([OUT('C')]));
  r = await settle('o-s', 'C', 900);
  ok(r.ok && r.data.lossPending === true, '9 反证：同一单去掉寄存标记就拦');
  // 10 开单（issueSaleBill）与批量路径的领导放行
  seed(BASE().concat([OUT('L')]));
  await call('o-s', { action: 'issueSaleBill', id: 'L', rows: [{ spec: SPEC, weight: 10, price: 900 }] });
  r = await call('o-b', { action: 'confirmLossSettle', id: 'L', confirmLossFen: -100000 });
  ok(r.ok && od('L').saleSettleStatus === 'settled' && od('L').saleSettleBy === 'bill' && od('L').lossConfirm && /^XS|^CK/.test(od('L').saleSettleNo || 'XS'), '10 开单路径：领导放行后按开单落（saleSettleBy=bill）');
  seed(BASE().concat([OUT('L')]));
  await call('o-s', { action: 'settleSaleBatch', orders: [{ id: 'L', prices: [{ spec: SPEC, price: 900 }] }], settleNo: 'D1' });
  r = await call('o-b', { action: 'confirmLossSettle', id: 'L', confirmLossFen: -100000 });
  ok(r.ok && od('L').saleSettleStatus === 'settled' && od('L').saleSettleBy === 'import' && od('L').lossConfirm, '10b 批量路径：领导放行后按导入落（saleSettleBy=import）');
  // 11 待我确认列表
  seed(BASE().concat([OUT('L'), OUT('N')]));
  await settle('o-s', 'L', 900);
  r = await call('o-b', { action: 'qLossPending' });
  ok(r.ok && r.data.length === 1 && r.data[0].code === 'CK-L' && r.data[0].bookFen === -100000 && r.data[0].by === '业务甲', '11 公司领导的「待我确认」只列待确认的亏损单');
  r = await call('o-a', { action: 'qLossPending' });
  ok(r.ok && r.data.length === 1, '11b 运维也能看');
  // 12 确认记不下发给库管、客户
  as('o-k'); r = await api.main({ action: 'qOrderDoc', id: 'L' });
  const dump = JSON.stringify(r);
  ok(!/lossPending|lossConfirm|bookFen/.test(dump), '12 库管读单据：没有待确认／确认记／账面亏（' + (r.ok ? 'ok' : r.msg) + '）');
  // 13 计划审批
  const rows = pr => [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: 10, quotePrice: pr }];
  const plan = (id, pr, x) => Object.assign({ _id: id, schemeCode: 'FA-' + id, status: 'pending', _openid: 'o-g', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '物资贸易总部', customerName: '演练客户', projectName: '项目', address: '山西省运城市', planDate: TODAY,
    delivery: 'self', payMode: 'credit', rows: rows(pr), totalWeight: 10, logs: [], createTime: new Date(Date.parse('2026-10-15T01:00:00Z')) }, x || {});
  seed(BASE(), [plan('P', 900)]);
  r = await call('o-b', { action: 'reviewPlan', id: 'P', pass: true });
  ok(r.ok === false && r.needLossConfirm === true && r.loss.bookFen === -100000 && S.plans[0].status === 'pending', '13 计划账面亏：领导直接批被拦，要先确认（' + r.msg + '）');
  r = await call('o-b', { action: 'reviewPlan', id: 'P', pass: true, confirmLossFen: -1 });
  ok(r.ok === false && r.lossChanged === true && S.plans[0].status === 'pending', '13b 确认的数不对：不放行');
  r = await call('o-b', { action: 'reviewPlan', id: 'P', pass: true, confirmLossFen: -100000 });
  ok(r.ok && S.plans[0].status !== 'pending' && S.plans[0].lossConfirm && S.plans[0].lossConfirm.by === '公司领导' && S.plans[0].lossConfirm.bookFen === -100000, '13c 带对数确认后批准，计划上留 lossConfirm（' + (r.msg || 'ok') + '）');
  ok((S.plans[0].logs || []).some(l => l.act === '知道亏，照出'), '13d 计划日志有「知道亏，照出」');
  seed(BASE(), [plan('P', 900)]);
  r = await call('o-s', { action: 'reviewPlan', id: 'P', pass: true, confirmLossFen: -100000 });
  ok(r.ok === false && S.plans[0].status === 'pending', '13e 越权：业务经理批不了（自带确认数也不行）');
  r = await call('o-b', { action: 'reviewPlan', id: 'P', pass: false, note: '价太低' });
  ok(r.ok && S.plans[0].status === 'rejected', '13f 驳回不受影响');
  seed(BASE(), [plan('P', 1100)]);
  r = await call('o-b', { action: 'reviewPlan', id: 'P', pass: true });
  ok(r.ok && S.plans[0].status !== 'pending' && !S.plans[0].lossConfirm, '13 反证：赚钱的计划直接批，不拦');
  // 13g：净额恰为 0（入库日＝出库日 → 0 天利息，运费 0，售价＝进价）——不拦，返回里也没有 bothLoss（问774a 后净额＝毛利−运费−压库利息，30 天压库的旧场景已属两案都亏，挪到 13g2）
  seed([IN('A', 'A', TODAY, 40, 1000)], [plan('P', 1000)]);
  r = await call('o-b', { action: 'reviewPlan', id: 'P', pass: true });
  ok(r.ok && S.plans[0].status !== 'pending' && !S.plans[0].lossConfirm, '13g 计划净额正好 0 元（0 天利息、运费 0、售价＝进价）不拦');
  ok(!/bothLoss/.test(JSON.stringify(r)) && !(S.plans[0].lossConfirm && S.plans[0].lossConfirm.basis), '13g 返回里没有 bothLoss');
  // 13g2：原数据（售价 1000、进价 1000、批次压库 30 天）——利息把两案都压到 0 以下，G08 必须拦（接口约定 §2.3「两案都亏走 G08」）
  seed(BASE(), [plan('P', 1000)]);
  r = await call('o-b', { action: 'reviewPlan', id: 'P', pass: true });
  ok(r.ok === false && r.needLossConfirm === true && S.plans[0].status === 'pending' && r.loss && r.loss.basis === 'bothLoss', '13g2 两案都亏：领导直接批被拦，计划仍 pending（' + (r.msg || '') + '）');
  r = await call('o-b', { action: 'reviewPlan', id: 'P', pass: true, confirmLossFen: r.loss && r.loss.bookFen });
  ok(r.ok && S.plans[0].status !== 'pending' && S.plans[0].lossConfirm && S.plans[0].lossConfirm.basis === 'bothLoss', '13g2 带对数确认后批准，留痕 basis===bothLoss（' + (r.msg || 'ok') + '）');
  seed(BASE(), [plan('P', 900, { stockOwner: '华东分公司' })]);
  r = await call('o-b', { action: 'reviewPlan', id: 'P', pass: true });
  ok(!(r && r.needLossConfirm), '13h 寄存货计划不触发');
  seed(BASE(), [plan('P', 900, { mode: 'direct' })]);
  r = await call('o-b', { action: 'reviewPlan', id: 'P', pass: true });
  ok(!(r && r.needLossConfirm), '13i 直发计划不触发');
  // 14 分公司领导审批：只确认「亏」，不下发金额
  seed(BASE(), [plan('P', 900, { orgUnit: E })]);
  S.plans[0].orgUnit = E;
  r = await call('o-be', { action: 'reviewPlan', id: 'P', pass: true });
  ok(r.ok === false && r.needLossConfirm === true && r.loss.unit === true && !/-100000|1,000.00|bookFen/.test(JSON.stringify(r)) && S.plans[0].status === 'pending', '14 分公司领导批亏损计划：要确认，但不下发亏多少（' + r.msg + '）');
  r = await call('o-be', { action: 'reviewPlan', id: 'P', pass: true, confirmLoss: true });
  ok(r.ok && S.plans[0].lossConfirm && S.plans[0].lossConfirm.unit === true && S.plans[0].lossConfirm.bookFen === null, '14b 确认后批准，确认记不带金额');
  console.log(bad ? '\n❌ ' + bad + ' 项失败' : '\n✅ d1931 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
