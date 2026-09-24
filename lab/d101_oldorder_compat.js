// 演练一〇一 · 2026-09-19：老数据兼容。线上几百张老单一个新字段都没有
// （无 editCount/edits/actualAlerts/unsealed/sealed/retake/wenxiBills/warehouseBills）。
// 验：新代码读老单不崩、不出 NaN/Infinity/undefined、不显示"改过 undefined 次"。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const api = load('cloudfunctions/api/index.js');
const core = require(path.join(AI, 'core.js'));
const asst = require(path.join(AI, 'assistant.js'));
const data = require(path.join(AI, 'data.js'));
const env = { orders: data.orders, prices: data.prices, plans: data.plans, priceDocs: () => data.all('prices', {}) };
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const d = n => core.ymdAdd(today(), -n);
// 扫一个值里有没有 NaN / Infinity / "undefined" / null 拼进字符串
// 原始聚合器：只查真损坏（NaN/Infinity/undefined 拼进串）；浮点尾巴是内部值、显示层会 toFixed，不在这查
function corrupt(x) {
  const s = JSON.stringify(x);
  return /NaN|Infinity|"undefined"|undefined 次|改过 undefined|null 吨|null 元/.test(s);
}
// 显示字符串：除了损坏，还要没有超长小数（用户会看到 45.0000006 这种）
function dirtyText(t) {
  const s = String(t || '');
  return /NaN|Infinity|undefined/.test(s) || /\d\.\d{4,}/.test(s); // 显示层超过 3 位小数就当没取整
}

// 纯老单：只有解冻批之前就有的字段，一个新字段都没有
function oldOrder(o) { return Object.assign({ mode: 'out', voided: false, party: '老客户', items: [] }, o); }

(async () => {
  console.log('\n【d101】老数据兼容（老单无新字段）');
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 's', _openid: 'o-s', name: '李杰', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true }
  ];
  S.prices = [{ _id: 'P', date: d(30), spread: 103, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 5000000 }];
  // 老单：9 月初的入库/出库，没有 wenxiBills/warehouseBills/editCount/actualAlerts/retake…
  S.orders = [
    oldOrder({ _id: 'in1', code: 'RK-老1', mode: 'in', date: d(25), items: [{ spec: 'Φ16×9000', weight: 100, pieces: 40, costPrice: 3000, costAmount: 300000, settled: true }] }),
    oldOrder({ _id: 'o1', code: 'CK-老1', mode: 'out', date: d(20), salesOpenid: 'o-s', salesManager: '李杰', channel: 'external', payStatus: 'paid', saleSettleStatus: 'settled', saleInvoiceStatus: 'none', totalWeight: 30, totalSale: 99000, items: [{ spec: 'Φ16×9000', weight: 30, pieces: 12, salePrice: 3300, saleAmount: 99000 }] })
  ];
  S.plans = []; S.binder_marks = []; S.aidaily = []; S.ailogs = []; S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];

  // ① core 三件：老单算出来的数都是有限数、取了整
  const st = core.stockBySpec(S.orders, S.prices, today());
  ok(!corrupt(st) && st['Φ16×9000'] && isFinite(st['Φ16×9000'].even), 'stockBySpec：老单算出 even/avg/age 有限、不脏：' + JSON.stringify(st['Φ16×9000']));
  const bw = core.bizWindow(S.orders, S.prices, d(30), today());
  ok(!corrupt(bw) && isFinite(bw.gross) && isFinite(bw.rate), 'bizWindow：老单毛利/成本有限、不脏');
  const exp = core.customerExposure(S.orders, '老客户');
  ok(!corrupt(exp), 'customerExposure：老单不脏');

  // ② 九个 AI 工具读老单：不脏、不崩
  const tools = ['breakeven', 'holding', 'myProfit', 'receivables', 'runout', 'docStatus', 'customer', 'unbilled', 'binderStatus'];
  const argsFor = { breakeven: { spec: 'Φ16×9000', quote: 3200 }, holding: {}, runout: { spec: 'Φ16×9000' }, customer: { party: '老客户' }, binderStatus: { ym: today().slice(0, 7) } };
  for (const t of tools) {
    const me = S.users.find(u => u.role === (t === 'binderStatus' ? 'keeper' : (t === 'holding' || t === 'runout' ? 'boss' : (t === 'receivables' || t === 'myProfit' || t === 'docStatus' || t === 'customer' || t === 'unbilled' ? 'sales' : 'boss'))));
    let r;
    try { r = await asst.answer(me, t, argsFor[t] || {}, today(), env); }
    catch (e) { ok(false, t + ' 读老单崩了：' + e.message); continue; }
    ok(!corrupt(r) && !dirtyText(r.text), t + '：读老单不脏（无 NaN/Infinity/undefined，显示无超长小数）：' + String(r.text || '').slice(0, 36));
  }

  // ③ 装订：老单没有 wenxiBills/warehouseBills → 两本都判缺，不崩
  as('o-k');
  const rb = await api.main({ action: 'qBinder', ym: today().slice(0, 7) });
  ok(rb.ok && rb.data.out && rb.data.pickup && !corrupt(rb.data), 'qBinder：老单(无凭证)两本都算得出、判缺、不脏：out.miss=' + rb.data.out.miss + ' pickup.miss=' + rb.data.pickup.miss);

  console.log(bad ? ('\n❌ d101 有 ' + bad + ' 条不过') : '\n✅ d101 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
