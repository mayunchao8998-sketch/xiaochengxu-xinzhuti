// d20 · 开销售结算单 = 正式结算（2026-08-30 用户定：导出即结算，不再等客户签回来回填）
require('./clock_after_launch');   // 2026-09-17 封账线挪到 9-18：本演练的「当天结算后撤销」按上线后时间跑
//
// 这一步是**改账**：单价定案、吨数按实发订正、出库单和库存结存一并跟着变。
// 所以逐项跑真本云函数，看落库的值，不读代码猜。
const fs = require('fs'), path = require('path');
const sdk = require('wx-server-sdk');
const S = sdk.__STORE;
const { load } = require('./load');
const apiFn = load('cloudfunctions/api/index.js');

['users', 'orders', 'plans', 'prices', 'requests', 'counters'].forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });

let FAIL = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) FAIL++; };
const eq = (m, got, want) => ok(String(got) === String(want), m + '　得 ' + JSON.stringify(got) + ' / 期 ' + JSON.stringify(want));
function login(role) {
  const oid = 'lab-' + role;
  if (!S.users.some(u => u._openid === oid)) {
    S.users.push({ _id: 'u-' + oid, _openid: oid, name: role === 'boss' ? '马超' : '张库管',
                   role: role, status: 'active' });
  }
  sdk.__setOpenid(oid);
}
let seq = 0;
function mkOrder(over) {
  seq++;
  const o = Object.assign({
    _id: 'o' + seq, code: 'SJTH-202608-00' + seq, saleCode: 'XS-202608-00' + seq,
    mode: 'out', wxStatus: 'done', channel: 'external', payStatus: 'paid', voided: false,
    salesOpenid: 'lab-sales',   // 2026-09-23 待办 0.3：只按账号认单（0.9），样单默认归演练业务经理
    date: '2026-08-30', party: '山西超跃钢铁有限公司', projectName: '兴业项目',
    truck: '晋M95868', grade: 'HRB400E',
    items: [
      { spec: 'Φ12×9000', grade: 'HRB400E', weight: 6,  pieces: 2,  salePrice: 3160, saleAmount: 18960 },
      { spec: 'Φ14×9000', grade: 'HRB400E', weight: 27, pieces: 10, salePrice: 3160, saleAmount: 85320 }
    ],
    totalWeight: 33, totalPieces: 12, totalSale: 104280, totalCost: 0,
    settleStatus: 'none', saleSettleStatus: 'none', logs: []
  }, over || {});
  // 2026-08-30 起开单有前置卡口：库房盖章出库单没传就开不了（吨数以那张纸为准）。
  // 这里默认按明细造一份「已传」的凭证，让本演练专心测开单本身；
  // 要测「实发跟计划不一样」的用例，自己传 warehouseBill 覆盖。卡口本身在 d21 单独测。
  if (!o.warehouseBill) {
    o.warehouseBill = {
      at: new Date(), by: '张库管', byRole: 'keeper', billNo: o.code, files: ['cloud://wb.jpg'],
      rows: (o.items || []).map(function (it) {
        return { spec: it.spec, weight: it.weight, pieces: it.pieces || 0 };
      })
    };
  }
  S.orders.push(o);
  return o;
}
const find = id => S.orders.find(x => x._id === id);
const R = (id, rows, extra) => apiFn.main(Object.assign({ action: 'issueSaleBill', id: id, rows: rows }, extra || {}));

(async () => {
  require('./lossfix').inject();   // 问055～057：亏损闸算不出即送领导，造数补一张带成本的底货，断言不动
  console.log('\n【d20】开销售结算单 = 正式结算');

  console.log('\n══ ① 原样开单（不改数）══');
  login('sales');   // 开销售结算单归业务经理
  const a = mkOrder();
  let r = await R(a._id, [
    { spec: 'Φ12×9000', weight: 6,  price: 3160 },
    { spec: 'Φ14×9000', weight: 27, price: 3160 }
  ]);
  ok(r.ok, '开单成功' + (r.ok ? '' : '：' + r.msg));
  let a1 = find(a._id);
  eq('状态变已结算', a1.saleSettleStatus, 'settled');
  eq('结算单号沿用提货单同期同序，不另起一套', a1.saleSettleNo, 'XS-202608-001');
  eq('落库标记为「开单落地」', a1.saleSettleBy, 'bill');
  eq('销售额定案', a1.totalSale, 104280);
  eq('出库报价留档', a1.items[0].quotePrice, 3160);
  eq('没改吨数就不产生订正记录', (r.data.wFix || []).length, 0);
  ok(/开销售结算单/.test(String((a1.logs[a1.logs.length - 1] || {}).act)), '写了单据日志');

  console.log('\n══ ② 开过一次不许再开 ══');
  r = await R(a._id, [{ spec: 'Φ12×9000', weight: 6, price: 3200 }, { spec: 'Φ14×9000', weight: 27, price: 3200 }]);
  ok(!r.ok && /已开过/.test(r.msg), '被拦：' + r.msg);
  // 马超 2026-09-11：9-11 之前结算的锁死，之后结算的负责人可撤
  login('boss');
  const old = mkOrder({ saleSettleStatus: 'settled', saleSettleNo: 'XS-202609-OLD',
    logs: [{ t: new Date('2026-09-05T02:00:00Z'), act: '开销售结算单', by: '张业务' }] });
  const unOld = await apiFn.main({ action: 'unsettleSale', id: old._id });
  ok(!unOld.ok && /闭环/.test(unOld.msg || ''), '9-05 结算的单锁死，撤销被拒：' + (unOld.msg || ''));
  eq('锁死单状态不动', find(old._id).saleSettleStatus, 'settled');
  const un = await apiFn.main({ action: 'unsettleSale', id: a._id });
  ok(un.ok, '当天（9-11 之后）开的结算单负责人可撤' + (un.ok ? '' : '：' + un.msg));
  eq('撤后状态复位', find(a._id).saleSettleStatus, 'none');

  console.log('\n══ ③ 按实发订正吨数：出库单和结存一并变 ══');
  // 订正的依据是库房盖章出库单（库管上传时核定），不是业务经理开单时自己填的数。
  // 所以这里把盖章单造成 26.03，下面开单故意传 26.03 也好、传别的也好，都以盖章单为准。
  login('sales');   // 开销售结算单归业务经理
  const b = mkOrder({ warehouseBill: {
    at: new Date(), by: '张库管', byRole: 'keeper', billNo: 'SJTH-202608-0b', files: ['cloud://b.jpg'],
    rows: [{ spec: 'Φ12×9000', weight: 6, pieces: 2 }, { spec: 'Φ14×9000', weight: 26.03, pieces: 10 }]
  } });
  r = await R(b._id, [
    { spec: 'Φ12×9000', weight: 6,     price: 3160 },
    { spec: 'Φ14×9000', weight: 26.03, price: 3180 }   // 10 捆实发数 + 调价
  ]);
  ok(r.ok, '开单成功');
  const b1 = find(b._id);
  eq('**出库单的吨数被订正了**', b1.items[1].weight, 26.03);
  eq('单价也定案', b1.items[1].salePrice, 3180);
  eq('行金额 26.03×3180', b1.items[1].saleAmount, 82775.4);
  eq('**单头总吨数跟着变**（库存结存就是按它算的）', b1.totalWeight, 32.03);
  eq('销售额 = 18960 + 82775.4', b1.totalSale, 101735.4);
  eq('报价原值仍留着', b1.items[1].quotePrice, 3160);
  eq('差额 = 结算 − 报价', b1.saleDiffAmount, Number((101735.4 - (6 * 3160 + 26.03 * 3160)).toFixed(2)));
  eq('件数不动（整捆发，件数是准的）', b1.items[1].pieces, 10);
  eq('订正记录返回给前端', (r.data.wFix || []).length, 1);
  ok(/27\.000→26\.030/.test(String(r.data.wFix[0])), '订正明细：' + r.data.wFix[0]);
  const lg = String((b1.logs[b1.logs.length - 1] || {}).note || '');
  ok(/按实发数订正吨数/.test(lg) && /27\.000→26\.030/.test(lg), '日志里写清楚改了什么：' + lg.slice(-60));

  console.log('\n══ ③之二 业务经理改不动吨数：一律听盖章单的 ══');
  const b2 = mkOrder({ warehouseBill: {
    at: new Date(), by: '张库管', byRole: 'keeper', billNo: 'SJTH-202608-0c', files: ['cloud://c.jpg'],
    rows: [{ spec: 'Φ12×9000', weight: 6, pieces: 2 }, { spec: 'Φ14×9000', weight: 26.03, pieces: 10 }]
  } });
  r = await R(b2._id, [
    { spec: 'Φ12×9000', weight: 6,  price: 3160 },
    { spec: 'Φ14×9000', weight: 30, price: 3160 }    // 故意多填 4 吨
  ]);
  ok(r.ok, '开单成功');
  eq('多填的 30 吨不作数，按盖章单 26.03', find(b2._id).items[1].weight, 26.03);
  eq('总吨数也是 32.03，不是 36', find(b2._id).totalWeight, 32.03);

  console.log('\n══ ④ 结算价涨了、单子却记着已回款 → 提示 ══');
  const c = mkOrder();
  r = await R(c._id, [
    { spec: 'Φ12×9000', weight: 6,  price: 3200 },
    { spec: 'Φ14×9000', weight: 27, price: 3200 }
  ]);
  eq('recvHint = 33×40', r.data.recvHint, 1320);
  const d = mkOrder({ payStatus: 'unpaid' });
  r = await R(d._id, [{ spec: 'Φ12×9000', weight: 6, price: 3200 }, { spec: 'Φ14×9000', weight: 27, price: 3200 }]);
  eq('本来就未回款的不提示', r.data.recvHint, 0);

  console.log('\n══ ⑤ 该拦的都拦住 ══');
  const e1 = mkOrder();
  r = await R(e1._id, [{ spec: 'Φ12×9000', weight: 6, price: 3160 }]);
  ok(!r.ok && /没填吨数或单价/.test(r.msg), '漏一个规格不许开：' + r.msg);
  r = await R(e1._id, []);
  ok(!r.ok, '一行都没有不许开：' + r.msg);
  r = await R(e1._id, [{ spec: 'Φ12×9000', weight: 6, price: 0 }, { spec: 'Φ14×9000', weight: 27, price: 3160 }]);
  ok(!r.ok, '单价 0 不许开：' + r.msg);
  r = await R(e1._id, [{ spec: 'Φ12×9000', weight: 6, price: 999999 }, { spec: 'Φ14×9000', weight: 27, price: 3160 }]);
  ok(!r.ok, '单价离谱不许开：' + r.msg);
  const v = mkOrder({ voided: true });
  r = await R(v._id, [{ spec: 'Φ12×9000', weight: 6, price: 3160 }, { spec: 'Φ14×9000', weight: 27, price: 3160 }]);
  ok(!r.ok && /作废/.test(r.msg), '作废单不许开：' + r.msg);
  const inb = mkOrder({ mode: 'in' });
  r = await R(inb._id, [{ spec: 'Φ12×9000', weight: 6, price: 3160 }, { spec: 'Φ14×9000', weight: 27, price: 3160 }]);
  ok(!r.ok && /销售提货单/.test(r.msg), '入库单不许开：' + r.msg);
  login('boss');
  r = await R(mkOrder()._id, [{ spec: 'Φ12×9000', weight: 6, price: 3160 }, { spec: 'Φ14×9000', weight: 27, price: 3160 }]);
  ok(!r.ok && /业务经理/.test(r.msg), '领导不开单（他是审批方）：' + r.msg);

  console.log('\n══ ⑥ 口径没被带歪 ══');
  const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), 'utf8');
  ok(/case 'issueSaleBill'/.test(src), 'action 已注册');
  const ex = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'export', 'index.js'), 'utf8');
  ok(!/function sheetSaleBill\(order, over\)/.test(ex), '导出不再接受覆盖参数（纸只能等于账）');
  ok(/function saleBillRows/.test(ex) && /function saleBillHead/.test(ex), 'Excel 与 PDF 共用一份行数据');

  console.log(FAIL ? `\nd20 不通过：${FAIL} 项` : '\nd20 通过');
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
