// d1454 · 2026-10-10 F2 A6：销售侧一行金额统一走 CENTS.lineCents（先把单价取整到分、再乘吨）。
// 查证：结算回填（settleSale）只校验价>0、≤100000，没有小数位限制——单价可带 3 位以上小数，PRICE.r2(吨×价) 与 lineCents 会差分钱，故统一。
// 样本：单规格出库单走 settleSale，37.724 吨×2911.962、0.5 吨×3000.005、12.345 吨×3100.004；期望＝CENTS.lineCents（价先取整到分），旧 PRICE.r2(吨×价) 与之相差分钱（109850.85 对 109850.78 等）。
// 用法：node lab/d1454_f2_a6_sale_line_cents.js
const fs = require('fs'), path = require('path');
const sdk = require('wx-server-sdk');
const S = sdk.__STORE;
const { load } = require('./load');
const apiFn = load('cloudfunctions/api/index.js');
const CENTS = require('../shared/cents.js'), P = require('../miniprogram/utils/price.js');
['users', 'orders', 'plans', 'prices', 'requests', 'counters', 'millstock'].forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
S.users.push({ _id: 'u-s', _openid: 'lab-sales', name: '业务', role: 'sales', status: 'active' });
sdk.__setOpenid('lab-sales');
const mk = (id, w, sp) => { const o = { _id: id, _openid: 'lab-keeper', code: 'CK' + id, salesOpenid: 'lab-sales', mode: 'out', wxStatus: 'done', channel: 'external', payStatus: 'paid', voided: false, date: '2026-10-08', party: '演练客户', truck: '晋M0001', grade: 'HRB400E',
  items: [{ spec: sp, weight: w, pieces: 4, salePrice: 3000, saleAmount: w * 3000 }], totalWeight: w, totalPieces: 4, totalSale: w * 3000, totalCost: 0, settleStatus: 'none', saleSettleStatus: 'none', saleInvoiceStatus: 'none', logs: [], createTime: new Date() }; S.orders.push(o); return o; };
(async () => {
  require('./lossfix').inject();   // 问055～057：亏损闸算不出即送领导，造数补一张带成本的底货，断言不动
  const cases = [[37.724, 2911.962], [0.5, 3000.005], [12.345, 3100.004]];
  for (let i = 0; i < cases.length; i++) {
    const [w, p] = cases[i], o = mk('o' + i, w, 'Φ12×9000');
    const r = await apiFn.main({ action: 'settleSale', id: o._id, settleNo: 'XS-' + i, prices: [{ spec: 'Φ12×9000', price: p }] });
    const got = (S.orders.find(x => x._id === o._id).items[0] || {}).saleAmount;
    const want = CENTS.lineCents(w, p) / 100, old = P.r2(w * p);
    ok(r.ok && got === want, w + ' 吨 × ' + p + '：saleAmount ' + got + ' ＝ lineCents ' + want + '（旧 r2 算法 ' + old + (old === want ? '，此例两法同数' : '，已不同') + '）' + (r.ok ? '' : ' ' + r.msg));
  }
  const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
  const left = src.split('\n').filter(l => /saleAmount\s*[:=]\s*PRICE\.r2\(/.test(l) || /PRICE\.r2\([^)]*\*\s*[^)]*(quotePrice|salePrice|sp\b|pv\b|pr\b)/.test(l));
  ok(left.length === 0, 'api 里销售金额不再有 PRICE.r2(吨×价) 的写法（剩 ' + left.length + ' 处）' + left.map(l => '\n      ' + l.trim().slice(0, 90)).join(''));
  console.log(bad ? '❌ d1454 ' + bad + ' 项不过' : '✅ d1454 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
