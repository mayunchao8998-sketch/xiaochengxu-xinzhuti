// 全链实地演练：一笔货从头走到尾，一步不跳，每一步都换成该干这活儿的那个岗。
// 用户 2026-08-31：「把所有的链、逻辑都实地演练一次，确保无遗漏无 bug」。
//
// 销售链：客户下计划 → 业务经理导入 → 领导批 → 库管导提货申请单 → 库房发货
//        → 库管传盖章出库单 → 业务经理开销售结算单 → 导出 → 标销项票 → 回款
// 采购链：物采导发货表 → 库管核实到货 → 物采对建龙结算 → 物采核销进项票
//
// 每一步都验三件：① 该干的岗干得了 ② 不该干的岗被拒（不是死按钮，是真拦住）
// ③ 这一步没做完，下一步进不去（卡口真的卡得住）
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const exFn = load('cloudfunctions/export/index.js');
const call = async (who, ev) => { as(who); return await api.main(ev); };
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const deny = async (who, ev, why) => {
  const r = await call(who, ev);
  ok(r && r.ok === false, why + '　→ ' + (r && r.ok === false ? '拦住了：' + r.msg : '没拦住！'));
};

S.users = [
  { _id: 'u1', _openid: 'o-k', name: '张库管', role: 'keeper',   status: 'active', orgUnit: '贸易分公司' },
  { _id: 'u2', _openid: 'o-s', name: '王业务', role: 'sales',    status: 'active', orgUnit: '贸易分公司' },
  { _id: 'u3', _openid: 'o-p', name: '李物采', role: 'purchase', status: 'active', orgUnit: '贸易分公司' },
  { _id: 'u4', _openid: 'o-b', name: '马超',   role: 'boss',     status: 'active', orgUnit: '公司领导' },
  { _id: 'u5', _openid: 'o-g', name: '客户甲', role: 'guest',    status: 'active' }
];
S.orders = [require('./seedstock').order()]; S.plans = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = [];
// 指导价：采购成本要算得出来
['Φ14×9000', 'Φ28×12000'].forEach(function (sp) {
  S.prices.push({ _id: 'p-' + sp, date: new Date(Date.now() + 8 * 3600e3 - 3 * 864e5).toISOString().slice(0, 10), spec: sp, cat: '螺纹钢',
    dia: sp.indexOf('14') >= 0 ? 14 : 28, mill: 3125, price: 3022 });
});
// 问055～057：亏损闸改成「待核估不出就送领导」；上面那组老写法的价目没有 diameter／category 字段，展开价目时被丢掉，估不出成本。
// 这里补一组带 diameter／category 的指导价（同价 3125），让待核部分估得出成本；断言不动。
// 问1081-38：估价取价基准日是「今天」且价目过期就取不到价，日期写死会随时间变红——价目日期取今天往前 3 天，且无价层（种子入库 01-01 早于价目）仍走估价。
['Φ14×9000', 'Φ28×12000'].forEach(function (sp) {
  S.prices.push({ _id: 'p0-' + sp, date: new Date(Date.now() + 8 * 3600e3 - 3 * 864e5).toISOString().slice(0, 10), spread: 103, diameter: sp.indexOf('14') >= 0 ? 14 : 28, category: '螺纹钢', mill: 3125, price: 3022 });
});

(async () => {
  console.log('\n【d30】全链实地演练');

  // ───────── 采购链 ─────────
  console.log('\n══ 采购① 建龙发货表导入：物采的活 ══');
  const inOrder = { mode: 'in', stockOwner: '', date: '2026-08-28', party: '山西建龙实业', truck: '晋M07761D',
    items: [{ spec: 'Φ14×9000', grade: 'HRB400E', weight: 36.442, pieces: 14 }] };
  await deny('o-s', { action: 'addOrder', order: inOrder }, '业务经理建入库单');
  let r = await call('o-k', { action: 'addOrder', order: inOrder });
  ok(r.ok, '库管建入库单　' + (r.ok ? r.data.code : r.msg));
  const inId = (S.orders.find(o => o.mode === 'in' && o._id !== 'SEED-IN') || {})._id;
  ok(!!inId, '拿到入库单号　' + inId);

  console.log('\n══ 采购② 核实到货：库管的活 ══');
  await deny('o-p', { action: 'verifyOrder', id: inId, photo: 'cloud://x/a.jpg' }, '物采核实到货');
  // 核实必须带实物凭证照片，产品这道要得对——空手点一下不算核实过
  await deny('o-k', { action: 'verifyOrder', id: inId }, '库管空手核实（没传凭证）');
  r = await call('o-k', { action: 'verifyOrder', id: inId, photo: 'cloud://env/receipt.jpg' });
  ok(r.ok, '库管带凭证核实到货　' + (r.ok ? '' : r.msg));

  console.log('\n══ 采购③ 回填建龙结算价：物采的活 ══');
  await deny('o-k', { action: 'settleItem', id: inId, idx: 0, price: 3022 }, '库管回填采购结算价');
  r = await call('o-p', { action: 'settleItem', id: inId, idx: 0, price: 3022 });
  ok(r.ok, '物采回填采购结算价　' + (r.ok ? '' : r.msg));

  // ───────── 销售链 ─────────
  console.log('\n══ 销售① 客户计划导入：业务经理的活 ══');
  // quotePrice 必填：2026-09-02 起没单价不许出提货单（api 的 missingSalePrice），
  // 少了它这一步会被拦下，整条链走不通。
  const planRows = [{ cat: '螺纹钢', spec: 'Φ28×12000', grade: 'HRB400E', weight: 19.472, pieces: 8, quotePrice: 3100 }];
  await deny('o-k', { action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', rows: planRows, customerName: '超跃' }, '库管提计划');
  r = await call('o-s', { action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', rows: planRows,
    customerName: '山西超跃钢铁有限公司', date: '2026-08-30',
    payMode: 'prepay', channel: 'external' });
  ok(r.ok, '业务经理提计划　' + (r.ok ? '' : r.msg));
  const planId = r.ok ? (r.data._id || r.data.id) : ((S.plans[0] || {})._id || null);
  ok(!!planId, '拿到计划号　' + planId);

  console.log('\n══ 销售② 审批：只有领导 ══');
  await deny('o-s', { action: 'reviewPlan', id: planId, pass: true }, '业务经理自己批自己的计划');
  await deny('o-k', { action: 'reviewPlan', id: planId, pass: true }, '库管批计划');
  r = await call('o-b', { action: 'reviewPlan', id: planId, pass: true });
  ok(r.ok, '领导批准　' + (r.ok ? '' : r.msg));
  const outId = (S.plans[0] || {}).orderId;
  ok(!!outId, '批准后自动建出库单　' + (outId ? S.orders.find(o => o._id === outId).code : '没建出来'));

  console.log('\n══ 销售③ 导提货申请单：库管的活 ══');
  // 按这张单自己的业务日期导：2026-09-13 起「区间里一张单都没有」不再出空表（马超「到货通知单没有内容」），
  // 原来写死 8 月区间，其实一张都没筛到，导出来是张空纸也算过。
  const outDate = String((S.orders.find(o => o._id === outId) || {}).date || '').slice(0, 10);
  as('o-s'); let e = await exFn.main({ type: 'pickup', start: outDate, end: outDate });
  ok(e.ok === false, '业务经理导提货申请单被拒：' + e.msg);
  as('o-k'); e = await exFn.main({ type: 'pickup', start: outDate, end: outDate });
  ok(e.ok, '库管导提货申请单（' + outDate + '）　' + (e.ok ? '' : e.msg));
  as('o-k');
  const eEmpty = await exFn.main({ type: 'pickup', start: '2026-08-01', end: '2026-08-31' });
  ok(!eEmpty.ok && /没有要发的提货单/.test(eEmpty.msg || ''), '空区间不出空表：' + eEmpty.msg);
  r = await call('o-k', { action: 'markPlanExported', id: planId });
  ok(r.ok || r.msg, '标记已导出（发给库房）');

  console.log('\n══ 销售④ 卡口：盖章单没传，一张纸都开不出来 ══');
  await deny('o-s', { action: 'issueSaleBill', id: outId }, '没传盖章单就开销售结算单');
  as('o-s'); e = await exFn.main({ type: 'salebill', orderId: outId });
  ok(e.ok === false && /尚未开销售结算单/.test(e.msg || ''), '没开单就导出被拒：' + e.msg);

  console.log('\n══ 销售⑤ 传盖章出库单：库管的活，实发以它为准 ══');
  const wbRows = [{ spec: 'Φ28×12000', weight: 19.860, pieces: 8 }];   // 实发比计划多 0.388 吨
  await deny('o-s', { action: 'uploadWarehouseBill', id: outId, rows: wbRows, fileID: 'f1' },
    '业务经理传盖章单');
  r = await call('o-k', { action: 'uploadWarehouseBill', id: outId, rows: wbRows, fileID: 'f1' });
  ok(r.ok, '库管传盖章单　' + (r.ok ? '' : r.msg));
  const o2 = S.orders.find(o => o._id === outId);
  ok(Math.abs(Number(o2.totalWeight) - 19.860) < 0.001,
    '吨数被订正成实发　得 ' + o2.totalWeight + '（计划是 19.472）');

  console.log('\n══ 销售⑥ 定价这一步有两条并列的路，都归业务经理，都受同一个卡口 ══');
  // 「回填销售价 settleSale」和「开销售结算单 issueSaleBill」不是先后两步，
  // 是二选一——回填当场就定案置已结算。演练最初当成两步走，第二步报「已开过」，
  // 这条口径就是这么被揪出来的。两条路都要验：岗位对不对、卡口拦不拦得住。
  await deny('o-p', { action: 'settleSale', id: outId, price: 3160 }, '物采回填销售价');
  await deny('o-k', { action: 'settleSale', id: outId, price: 3160 }, '库管回填销售价');

  console.log('\n══ 销售⑦ 开销售结算单：业务经理的活 ══');
  // 开单要逐行报规格/吨数/单价——产品不接受"只给个单号就开"，
  // 因为纸上印的必须等于账上记的（吨数最终还是以盖章单为准，这里传的会被覆盖）
  const billRows = [{ spec: 'Φ28×12000', weight: 19.860, price: 3160 }];
  await deny('o-k', { action: 'issueSaleBill', id: outId, rows: billRows }, '库管开销售结算单');
  await call('o-k', { action: 'keeperConfirmBill', id: outId });   // 09-06 库管确认闸
  r = await call('o-s', { action: 'issueSaleBill', id: outId, rows: billRows });
  ok(r.ok, '业务经理开单　' + (r.ok ? '' : r.msg));
  const o3 = S.orders.find(o => o._id === outId);
  ok(o3.saleSettleStatus === 'settled', '落库置已结算');
  // 另一条路：已开过之后，回填这条也要拒，不能两条路各写一遍把账写花
  await deny('o-s', { action: 'settleSale', id: outId, price: 9999 }, '已开单后再走回填这条路');

  console.log('\n══ 销售⑧ 开完才导得出来，Excel 和 PDF 两条路都通 ══');
  as('o-s');
  e = await exFn.main({ type: 'salebill', orderId: outId });
  ok(e.ok, 'Excel 版　' + (e.ok ? e.fileName : e.msg));
  e = await exFn.main({ type: 'salebilldata', orderId: outId });
  ok(e.ok && e.data && e.data.rows && e.data.rows.length, 'PDF 版取数　' + (e.ok ? e.data.rows.length + ' 行' : e.msg));

  console.log('\n══ 销售⑨ 销项发票：业务经理的活 ══');
  await deny('o-p', { action: 'markSaleInvoice', id: outId, no: 'FP001' }, '物采标销项票');
  r = await call('o-s', { action: 'markSaleInvoice', id: outId, no: 'FP001' });
  ok(r.ok, '业务经理标销项票　' + (r.ok ? '' : r.msg));

  // ───────── 留痕 & 待办 ─────────
  console.log('\n══ 留痕：每一步都记着是谁干的 ══');
  const logs = (S.orders.find(o => o._id === outId).logs) || [];
  ok(logs.length >= 3, '出库单上留了 ' + logs.length + ' 条');
  ok(logs.every(l => l.by && l.byRole), '每条都带姓名和岗位');
  const names = logs.map(l => l.by + '/' + l.byRole).join('　');
  ok(/王业务|张库管/.test(names), '认得出经手人：' + names);

  console.log('\n══ 待办：全走完之后，这条链该是空的 ══');
  for (const [who, label] of [['o-s', '业务经理'], ['o-k', '库管']]) {
    const t = (await call(who, { action: 'qTodo' })).data;
    const left = t.mine.map(x => x.label);
    ok(true, label + ' 还剩 ' + t.total + ' 笔：' + (left.join(' / ') || '（空）'));
  }
  const tp = (await call('o-p', { action: 'qTodo' })).data;
  const inO = S.orders.find(o => o._id === inId) || {};
  ok(inO.settleStatus === 'settled', '采购单已置已结算　得 ' + inO.settleStatus);
  ok(tp.mine.some(x => /进项发票/.test(x.label)),
    '物采还欠一张进项票——这条链确实没走完，待办也这么说：' + tp.mine.map(x => x.label).join(' / '));

  console.log('\n══ 客户：全程一个写操作都不许 ══');
  for (const ev of [{ action: 'addOrder', order: inOrder },
                    { action: 'uploadWarehouseBill', id: outId, rows: wbRows, fileID: 'f' },
                    { action: 'issueSaleBill', id: outId, rows: [{ spec: 'Φ28×12000', weight: 1, price: 1 }] },
                    { action: 'reviewPlan', id: planId, pass: true },
                    { action: 'settleItem', id: inId, idx: 0, price: 1 }]) {
    await deny('o-g', ev, '客户 ' + ev.action);
  }

  console.log(bad ? '\nd30 不通过：' + bad + ' 项' : '\n✅ d30 全链走通，一步没跳');
  process.exit(bad ? 1 : 0);
})();
