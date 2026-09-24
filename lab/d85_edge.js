// 演练八十五 · 2026-09-18：异常路径（无死角检查第 3 项）
// 参数缺失 / 类型不对 / 并发重复提交 / 今天新改的三道闸门，各走一遍。
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = [
  { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true },
  { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
  { _id: 's', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true },
  { _id: 'p', _openid: 'o-p', name: '物采', role: 'purchase', status: 'active', phoneVerified: true }
];

function seedStock(w) {
  S.orders = [{ _id: 'in1', mode: 'in', voided: false, date: '2026-09-01', code: 'RK-1',
    items: [{ spec: 'Φ16×9000', weight: w, pieces: 0, costPrice: 3000, costAmount: 3000 * w, settled: true }],
    totalWeight: w }];
}

(async () => {
  console.log('\n【d85】异常路径');
  S.users = U.slice(); S.plans = []; S.prices = []; S.requests = []; S.counters = [];

  // ① 参数缺失 / 类型不对：不许抛错，要给中文话术
  as('o-k');
  const junk = [{}, { order: null }, { order: { mode: 'x' } }, { order: { mode: 'in', items: 'abc' } },
                { order: { mode: 'in', items: [{ spec: 123, weight: 'abc' }] } }];
  let thrown = 0, english = 0;
  for (const e of junk) {
    let r; try { r = await api.main(Object.assign({ action: 'addOrder' }, e)); } catch (err) { thrown++; continue; }
    if (r.ok) continue;
    if (/[A-Za-z]{6,}/.test(String(r.msg || '')) && !/Φ/.test(String(r.msg || ''))) english++;
  }
  ok(thrown === 0, '乱传参数不抛错（抛了 ' + thrown + ' 次）');
  ok(english === 0, '报错都是中文话术（英文 ' + english + ' 条）');

  // ② 空票号绕过封账（今天修的）
  S.orders = [{ _id: 'o1', mode: 'out', voided: false, date: '2026-08-01', code: 'SJTH-202608-001',
    party: '甲', salesOpenid: 'o-s', items: [{ spec: 'Φ16×9000', weight: 10, salePrice: 3300, settled: true }],
    saleSettleStatus: 'settled', saleSettleDate: '2026-08-20', saleInvoiceStatus: 'invoiced', saleInvoiceNo: '24680001',
    logs: [{ act: '开销售结算单', t: new Date('2026-08-20') }] }];
  as('o-s');
  let r = await api.main({ action: 'markSaleInvoice', id: 'o1', on: true, no: '' });
  ok(!r.ok, '封账单传空票号 → 拒：' + r.msg);
  ok(S.orders[0].saleInvoiceNo === '24680001', '票号没被抹掉');
  r = await api.main({ action: 'markSaleInvoiceBatch', ids: ['o1'], no: '99999999', date: '2026-10-09', amount: 1 });
  ok(r.ok && (r.data.conflict || []).length === 1 && S.orders[0].saleInvoiceNo === '24680001',
     '封账单批量改票号 → 列进冲突、不落地');

  // ③ 计划改单的库存闸按实发回加（今天修的）
  seedStock(100);
  S.orders.push({ _id: 'out1', mode: 'out', voided: false, date: '2026-09-05', code: 'SJTH-202609-001',
    party: '甲', salesOpenid: 'o-s', planId: 'pl1',
    items: [{ spec: 'Φ16×9000', weight: 41.648, pieces: 16, salePrice: 3300 }], totalWeight: 41.648 });
  S.plans = [{ _id: 'pl1', status: 'approved', mode: 'out', salesOpenid: 'o-s', salesManager: '业务',
    customerName: '甲', schemeCode: 'JH-1', planDate: '2026-09-05', orderId: 'out1',
    rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 52.06, pieces: 20, quotePrice: 3300 }], totalWeight: 52.06 }];
  as('o-s');
  r = await api.main({ action: 'applyPlanChange', planId: 'pl1', reason: '客户加量',
    changes: { rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 105, pieces: 40, quotePrice: 3300 }] } });
  ok(!r.ok && /库存/.test(String(r.msg || '')), '改单加到 105 吨 → 被库存闸拦住（实发 41.648，库里只剩 58.352）：' + r.msg);
  r = await api.main({ action: 'applyPlanChange', planId: 'pl1', reason: '客户减量',
    changes: { rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 30, pieces: 12, quotePrice: 3300 }] } });
  ok(r.ok, '改单减到 30 吨 → 放行');

  // ④ 并发提计划不超卖（今天修的）
  seedStock(72.884);
  S.plans = [];
  as('o-s');
  const one = () => api.main({ action: 'submitPlan', customerName: '甲', salesManager: '业务',
    projectName: '工地', address: '某地', planDate: '2026-09-18',
    rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 50, pieces: 20, quotePrice: 3300 }] });
  const both = await Promise.all([one(), one()]);
  const okN = both.filter(x => x.ok).length;
  const live = S.plans.filter(p => ['pending', 'customer_submitted', 'locked'].indexOf(p.status) >= 0);
  const liveW = live.reduce((a, p) => a + Number(p.totalWeight || 0), 0);
  ok(liveW <= 72.884 + 0.005, '同时提两张 50 吨：留下的计划合计 ' + liveW + ' 吨 ≤ 现货 72.884 吨（放行 ' + okN + ' 张）');

  // ⑤ 重复提交同一张单：只落一张
  seedStock(100);
  S.plans = [];
  const dup = await Promise.all([one(), one(), one()]);
  ok(dup.filter(x => x.ok).length <= 1 || S.plans.length <= 1, '手抖连点三次 → 最多落一张计划（落了 ' + S.plans.length + ' 张）');

  // ⑥ 越权调用：业务经理动别人的单
  S.orders = [{ _id: 'o9', mode: 'out', voided: false, date: '2026-09-10', code: 'SJTH-202609-009',
    party: '乙', salesOpenid: 'o-other', salesManager: '别人',
    items: [{ spec: 'Φ16×9000', weight: 10, salePrice: 3300 }], totalWeight: 10 }];
  as('o-s');
  for (const a of ['settleSale', 'issueSaleBill', 'markSaleInvoice', 'applyRequest']) {
    const rr = await api.main({ action: a, id: 'o9', orderId: 'o9', type: 'void', reason: '试试', price: 3400 });
    ok(!rr.ok, '业务经理动不了别人名下的单：' + a + ' → ' + rr.msg);
  }

  console.log(bad === 0 ? '\n✅ d85 全部通过' : ('\n❌ d85 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
