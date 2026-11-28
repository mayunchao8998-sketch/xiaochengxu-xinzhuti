// d2575/d2576 共用的合成账（问084-A）：固定种子，覆盖作废、未来日期、寄存货、直发、已结与未结、缺价、同日进出、订正、倒签入库、
// 业务经理自己的单与别人的单、超卖。时钟固定在 2026-09-23（clock_fixed），「未来单」＝日期晚于今天。
require('./clock_fixed');
const { S } = require('./load');
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const H = '贸易分公司', TJ = '天津分公司', KS = '销售一科';
const ROLES = { boss: 'o-boss', admin: 'o-admin', purchase: 'o-pur', sales: 'o-s1', sales2: 'o-s2', keeper: 'o-keep', bossTJ: 'o-bTJ', bossKS: 'o-bKS', guest: 'o-guest' };
let seed = 18102026; const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296;
const pick = a => a[Math.floor(rnd() * a.length)];
const SPECS = ['Φ14×9000', 'Φ16×9000', 'Φ18×9000', 'Φ20×12000', 'Φ25×12000', 'Φ32×12000'];
const ymd = (m, d) => '2026-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
function build(nOrders) {
  const orders = [];
  const N = nOrders || 160;
  for (let i = 0; i < N; i++) {
    const m = 8 + (i % 2), d = 1 + Math.floor(rnd() * (m === 9 ? 22 : 28));
    const spec = pick(SPECS), w = Math.round((5 + rnd() * 40) * 1000) / 1000, kind = i % 4;
    const id = 'O' + String(i).padStart(4, '0') + Math.floor(rnd() * 1e6).toString(16);
    const base = { _id: id, code: (kind === 0 ? 'RK' : 'CK') + i, date: ymd(m, d), voided: false, orgUnit: pick([H, H, TJ, KS]), createTime: 1790000000000 + i, items: [], totalWeight: w, party: '往来' + (i % 9) };
    if (kind === 0) {   // 入库：已结、未结、缺价三种
      const st = i % 12;
      base.mode = 'in'; base.settleStatus = st === 0 ? 'unsettled' : 'settled';
      base.items = [Object.assign({ spec: spec, weight: w, pieces: Math.round(w * 4) }, st === 4 ? {} : { settled: st !== 0, costPrice: 3000 + Math.round(rnd() * 600), costAmount: Math.round((3000 + rnd() * 600) * w * 100) / 100 })];
    } else if (kind === 1) {   // 出库
      const sp = Math.round((3300 + rnd() * 500) * 100) / 100;
      Object.assign(base, { mode: 'out', salesOpenid: pick(['o-s1', 'o-s2']), salesManager: pick(['人s1', '人s2']), customerName: '客户' + (i % 7), payStatus: pick(['unpaid', 'paid']), exported: true, ticketNo: i % 3 === 0 ? 'SJTH-202609-' + String(i).padStart(3, '0') : '', totalSale: Math.round(sp * w * 100) / 100 });
      base.items = [{ spec: spec, weight: w, pieces: Math.round(w * 4), salePrice: sp, saleAmount: Math.round(sp * w * 100) / 100 }];
    } else if (kind === 2) {   // 直发
      const sp = Math.round((3350 + rnd() * 400) * 100) / 100, cp = Math.round((3000 + rnd() * 300) * 100) / 100;
      Object.assign(base, { mode: 'direct', salesOpenid: pick(['o-s1', 'o-s2']), salesManager: '人s1', customerName: '客户' + (i % 5), payStatus: 'unpaid', exported: true, totalSale: Math.round(sp * w * 100) / 100 });
      base.items = [{ spec: spec, weight: w, pieces: Math.round(w * 4), salePrice: sp, saleAmount: Math.round(sp * w * 100) / 100, costPrice: cp, costAmount: Math.round(cp * w * 100) / 100 }];
    } else {   // 出库（同日进出的另一条）
      Object.assign(base, { mode: 'out', salesOpenid: 'o-s2', salesManager: '人s2', customerName: '客户X', payStatus: 'unpaid', exported: true });
      base.items = [{ spec: spec, weight: w, pieces: Math.round(w * 4), salePrice: 3500, saleAmount: Math.round(3500 * w * 100) / 100 }];
    }
    orders.push(base);
  }
  // 特殊单：作废、未来日期入库、寄存货、倒签入库（日期很早，id 靠后）、超卖出库
  orders.push({ _id: 'VOID1', code: 'RKV', mode: 'in', date: ymd(9, 5), voided: true, orgUnit: H, createTime: 1790000900000, items: [{ spec: SPECS[1], weight: 99, settled: true, costPrice: 1, costAmount: 99 }], totalWeight: 99 });
  orders.push({ _id: 'FUT1', code: 'RKF', mode: 'in', date: ymd(9, 30), voided: false, orgUnit: H, createTime: 1790000900001, settleStatus: 'unsettled', items: [{ spec: SPECS[1], weight: 77, settled: false, costPrice: 3100, costAmount: 238700 }], totalWeight: 77 });
  orders.push({ _id: 'CONS1', code: 'RKC', mode: 'in', date: ymd(9, 10), voided: false, orgUnit: H, stockOwner: '外部甲货栈', stockHost: H, createTime: 1790000900002, settleStatus: 'settled', items: [{ spec: SPECS[2], weight: 31, settled: true, costPrice: 2900, costAmount: 89900 }], totalWeight: 31 });
  orders.push({ _id: 'zBACK1', code: 'RKB', mode: 'in', date: ymd(8, 1), voided: false, orgUnit: H, createTime: 1790000900003, settleStatus: 'settled', items: [{ spec: SPECS[0], weight: 12.345, settled: true, costPrice: 2950.5, costAmount: 36424.67 }], totalWeight: 12.345 });
  orders.push({ _id: 'OVER1', code: 'CKO', mode: 'out', date: ymd(9, 22), voided: false, orgUnit: H, salesOpenid: 'o-s1', salesManager: '人s1', customerName: '超卖客户', payStatus: 'unpaid', createTime: 1790000900004, items: [{ spec: SPECS[5], weight: 500, salePrice: 4000, saleAmount: 2000000 }], totalWeight: 500, exported: true });
  return orders;
}
const prices = () => {
  const out = []; let k = 0;
  [ymd(8, 1), ymd(8, 10), ymd(8, 20), ymd(9, 1), ymd(9, 10), ymd(9, 20)].forEach(d => {
    out.push({ _id: 'P' + (++k) + 'x', date: d, spread: 103, createTime: d + 'T01:00:00Z', reqId: 'rq' + k, items: [14, 16, 18, 20, 25].map((dm, j) => ({ category: '螺纹钢', diameter: dm, mill: 3200 + k * 7 + j * 11 })) });
  });
  return out;
};
function seedAll(nOrders) {
  seed = 18102026;   // 每次造数从同一个种子起，两次 seedAll 得到同一本账
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('boss', 'boss', { orgUnit: '公司领导' }), U('admin', 'admin'), U('pur', 'purchase', { orgUnit: H }), U('s1', 'sales', { orgUnit: H }), U('s2', 'sales', { orgUnit: TJ }), U('keep', 'keeper', { orgUnit: H }),
    U('bTJ', 'boss', { orgUnit: TJ }), U('bKS', 'boss', { orgUnit: KS }), U('guest', 'guest', { company: '客户公司甲', orgUnit: H })];
  S.orders = build(nOrders); S.prices = prices();
  S.plans = []; S.counters = []; S.oplogs = []; S.requests = []; S.notices = []; S.reqResults = []; S.reqVerify = []; S.switches = []; S.config = []; S.uc_week_snap = [];
  S.millstock = [{ _id: 'CONFIG', fundBatches: [{ id: 'FB1', date: '2026-08-02', amount: 20000000, note: '一批', byName: '人boss', at: new Date(1790000000000), payRef: 'HX-001', intentId: 'IT-1' }, { id: 'FB2', date: '2026-09-02', amount: 10000000, note: '', byName: '人admin', at: new Date(1790000100000), payRef: 'HX-002', intentId: 'IT-2' }] }];
}
module.exports = { seedAll, ROLES, build, prices };
