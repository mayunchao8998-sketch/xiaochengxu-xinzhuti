// d18 · 销售结算回填的五个洞（2026-08-30 修）
require('./clock_after_launch');   // 2026-09-17 封账线挪到 9-18：本演练的「当天结算后撤销」按上线后时间跑
//
// 这五条都是**已经在错账**的，跟"正经的销售结算单"做不做无关。
// 全部跑真本云函数，不读代码猜行为。
const fs = require('fs'), path = require('path');
const sdk = require('wx-server-sdk');
const S = sdk.__STORE;
const { load: _load } = require('./load');
const apiFn = _load('cloudfunctions/api/index.js');

['users', 'orders', 'plans', 'prices', 'requests', 'counters', 'millstock']
  .forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });

let FAIL = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) FAIL++; };
const eq = (m, got, want) => ok(String(got) === String(want), m + '　得 ' + JSON.stringify(got) + ' / 期 ' + JSON.stringify(want));

function login(role, openid) {
  const oid = openid || ('lab-' + role);
  if (!S.users.some(u => u._openid === oid)) {
    S.users.push({ _id: 'u-' + oid, _openid: oid,
      name: role === 'boss' ? '马超' : (role === 'admin' ? '运维' : '张库管'),
      role: role, status: 'active' });
  }
  sdk.__setOpenid(oid);
}
// 直接造一张出库单，省去建单那一路的防重闸
let seq = 0;
function mkOrder(over) {
  seq++;
  const o = Object.assign({
    _id: 'o' + seq, _openid: 'lab-keeper', code: 'CK2026083000' + seq,
    salesOpenid: 'lab-sales',   // 2026-09-23 待办 0.3：只按账号认单（0.9），样单归演练业务经理
    mode: 'out', wbConfirmed: true, channel: 'external', payStatus: 'paid', voided: false,
    date: '2026-08-30', party: '西安五创万鑫供应链管理有限公司', truck: '晋M0530' + seq + 'D',
    grade: 'HRB400E', warehouse: '', ticketNo: '', remark: '',
    items: [
      { spec: 'Φ12×9000', weight: 10, pieces: 4, salePrice: 3100, saleAmount: 31000 },
      { spec: 'Φ14×9000', weight: 20, pieces: 8, salePrice: 3100, saleAmount: 62000 }
    ],
    totalWeight: 30, totalPieces: 12, totalSale: 93000, totalCost: 0,
    settleStatus: 'none', saleSettleStatus: 'none', saleInvoiceStatus: 'none',
    logs: [], createTime: new Date()
  }, over || {});
  S.orders.push(o);
  return o;
}
const find = id => S.orders.find(x => x._id === id);

(async () => {
  require('./lossfix').inject();   // 问055～057：亏损闸算不出即送领导，造数补一张带成本的底货，断言不动
  console.log('\n【d18】销售结算回填 · 五个洞');

  console.log('\n══ 洞 3：单张回填不许整单一个价 ══');
  login('sales');   // 销售结算归业务经理
  const a = mkOrder();
  let r = await apiFn.main({ action: 'settleSale', id: a._id, price: 3200 });
  ok(!r.ok, '多规格单只传一个价被拦：' + r.msg);
  r = await apiFn.main({ action: 'settleSale', id: a._id,
    prices: [{ spec: 'Φ12×9000', price: 3200 }] });
  ok(!r.ok, '漏填一个规格也被拦：' + r.msg);
  r = await apiFn.main({ action: 'settleSale', id: a._id, settleNo: 'XS-001',
    prices: [{ spec: 'Φ12×9000', price: 3200 }, { spec: 'Φ14×9000', price: 3150 }] });
  ok(r.ok, '逐规格填才放行');
  const a2 = find(a._id);
  eq('Φ12 落 3200', a2.items[0].salePrice, 3200);
  eq('Φ14 落 3150　（两个规格没有被抹平）', a2.items[1].salePrice, 3150);
  eq('销售额 10×3200 + 20×3150', a2.totalSale, 95000);
  eq('报价原值留档 Φ12', a2.items[0].quotePrice, 3100);
  eq('差额 = 95000 − 93000', a2.saleDiffAmount, 2000);
  eq('单头价存加权均价（只作展示）', a2.saleSettlePrice, Number((95000 / 30).toFixed(2)));

  console.log('\n══ 洞 5：结算价涨了、单子却记着已回款 → 要提示 ══');
  ok(r.data.recvHint === 2000, '返回 recvHint = 2000（这 2000 元还没收）　得 ' + r.data.recvHint);
  const b = mkOrder({ payStatus: 'unpaid' });
  const rb = await apiFn.main({ action: 'settleSale', id: b._id,
    prices: [{ spec: 'Φ12×9000', price: 3200 }, { spec: 'Φ14×9000', price: 3200 }] });
  eq('本来就挂着未回款的单不提示（钱本来就在应收里）', rb.data.recvHint, 0);
  const c = mkOrder();
  const rc = await apiFn.main({ action: 'settleSale', id: c._id,
    prices: [{ spec: 'Φ12×9000', price: 3000 }, { spec: 'Φ14×9000', price: 3000 }] });
  eq('结算价比报价低时不提示（钱是多收了，另算）', rc.data.recvHint, 0);

  // 马超 2026-09-11：「结算可以申请修改，是从今天之前的不可以修改锁死」
  console.log('\n══ 洞 4：9-11 之前结算的锁死，之后结算的负责人可撤 ══');
  login('boss');
  const v = mkOrder({ voided: true, saleSettleStatus: 'settled' });
  let rv = await apiFn.main({ action: 'unsettleSale', id: v._id });
  ok(!rv.ok, '作废单被拦：' + rv.msg);
  const inb = mkOrder({ mode: 'in', saleSettleStatus: 'settled' });
  rv = await apiFn.main({ action: 'unsettleSale', id: inb._id });
  ok(!rv.ok, '入库单被拦：' + rv.msg);
  const noLog = mkOrder({ saleSettleStatus: 'settled' });
  rv = await apiFn.main({ action: 'unsettleSale', id: noLog._id });
  ok(!rv.ok && /闭环/.test(rv.msg || ''), '找不到结算日志的老单按锁死：' + rv.msg);
  const old = mkOrder({ saleSettleStatus: 'settled',
    logs: [{ t: new Date('2026-09-10T15:59:00Z'), act: '回填销售结算价' }] });   // 北京 9-10 23:59
  rv = await apiFn.main({ action: 'unsettleSale', id: old._id });
  ok(!rv.ok && /闭环/.test(rv.msg || ''), '北京 9-10 23:59 结算的锁死：' + rv.msg);
  rv = await apiFn.main({ action: 'unsettleSale', id: a._id });
  ok(rv.ok, '当天回填的结算负责人可撤' + (rv.ok ? '' : '：' + rv.msg));
  eq('撤后状态复位', find(a._id).saleSettleStatus, 'none');

  console.log('\n══ 洞 1：改单不许把已结算的报价冲掉 ══');
  // 重新回填一次，做成「已结算」的单
  login('sales');   // 销售结算归业务经理
  await apiFn.main({ action: 'settleSale', id: a._id, settleNo: 'XS-002',
    prices: [{ spec: 'Φ12×9000', price: 3200 }, { spec: 'Φ14×9000', price: 3150 }] });
  eq('回填后是已结算', find(a._id).saleSettleStatus, 'settled');
  // 库管发起改单：把 Φ12 的销售价改成 3300
  const ap = await apiFn.main({ action: 'applyRequest', orderId: a._id, type: 'edit',
    reason: '客户要求调价',
    changes: { items: [
      { spec: 'Φ12×9000', weight: 10, pieces: 4, salePrice: 3300 },
      { spec: 'Φ14×9000', weight: 20, pieces: 8, salePrice: 3150 }
    ] } });
  ok(ap.ok, '改单申请提交' + (ap.ok ? '' : '失败：' + ap.msg));
  if (ap.ok) {
    login('boss');
    const rr = await apiFn.main({ action: 'reviewRequest', id: ap.data.id, pass: true });
    ok(rr.ok, '领导批准' + (rr.ok ? '' : '失败：' + rr.msg));
    const a4 = find(a._id);
    eq('销售价改成了 3300', a4.items[0].salePrice, 3300);
    eq('**出库当时的报价还在**（原来这里会被抹成 undefined）', a4.items[0].quotePrice, 3100);
    eq('销售结算状态被复位，要重新对一次', a4.saleSettleStatus, 'none');
    eq('旧的结算价清掉', a4.saleSettlePrice, 0);
    eq('旧的差额清掉', a4.saleDiffAmount, 0);
  }

  console.log('\n══ 洞 2：销售单上的暂估声明 ══');
  // 2026-08-30 当天这条又往前走了一步：销售单改成《销售结算单》正式版式，
  // 而且**开单即结算**——这张纸出去账就定死了，纸上根本不该再有「暂估」两个字。
  // 所以现在验的是「一个字都没有」，不再是「判对了字段」。
  const ex = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'export', 'index.js'), 'utf8');
  ok(!/暂估/.test(ex.slice(ex.indexOf('function sheetSaleBill'), ex.indexOf('function sheetSaleBill') + 6000)),
     '销售结算单上没有「暂估」字样（开单即结算，不存在暂估）');
  ok(!/order\.settleStatus !== 'settled'/.test(ex), '没有残留「判采购状态」的老写法');
  ok(!/单价为发货当日指导价暂估/.test(ex), '没有残留「指导价暂估」的错文案');

  console.log('\n══ 附：口径没被带歪 ══');
  const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), 'utf8');
  ok(/quotePrice !== undefined\) it\.quotePrice = o\.quotePrice/.test(src), '改单保留 quotePrice 的那行还在');
  ok(/order\.voided === true\) throw \{ _fail: '该单据已作废' \}/.test(src), 'unsettleSale 的作废守卫还在');

  console.log('\n══ 撤销/复位销售结算，销项发票必须跟着撤 ══');
  // 销项发票是开在结算金额上的。采购侧撤结算早就一并撤了进项核销（「发票核销建立在结算之上」），
  // 销售侧一直漏着：金额改了、票号还挂在单上，「未开票」的查询和待办从此都找不到它，
  // 全系统没有一处会报警（2026-09-03 补跑客户与账号页那片抓到）。
  const usSeg = src.slice(src.indexOf('async function actUnsettleSale'),
                          src.indexOf('async function actUnsettleSale') + 2200);
  ok(/saleInvoiceStatus: 'none'/.test(usSeg) && /saleInvoiceNo: ''/.test(usSeg),
     '撤销销售结算时把销项发票核销一并撤了');
  const rrIdx = src.indexOf("upd.saleSettleStatus = 'none';");
  const rrSeg = src.slice(rrIdx, rrIdx + 900);
  ok(/upd\.saleInvoiceStatus = 'none'/.test(rrSeg) && /upd\.saleInvoiceNo = ''/.test(rrSeg),
     '改单批准把结算复位时也一并撤了销项发票');

  console.log(FAIL ? `\nd18 不通过：${FAIL} 项` : '\nd18 通过');
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
