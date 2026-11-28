// -*- coding: utf-8 -*-
// d7999m · 问1296-01 本部、集采金额挂钩：线上本部 7 单入库（250.646 吨）＋11-12～11-21 出厂价当夹具，价差 103，
//   看板货值同源引擎（PRICE.stockLayers→stockShape）算出 755,138.40 元；集采同样的单也同数；价差去掉一单必红；
//   不传账本且混账时只算自营（隔离）。逐处调用面的静态扫表见信 代码-问1296-1122.md。
const PRICE = require('../cloudfunctions/api/price.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const mk = (d, pr, spread) => ({ _id: 'D' + d.replace(/-/g, ''), date: d, spread: spread, items: pr });
const tab = { '2026-11-12': { 16: 3105, 22: 3115, c10: 3255 }, '2026-11-19': { 16: 3065, 22: 3075, c10: 3205 }, '2026-11-20': { 16: 3065, 22: 3075, c10: 3205 }, '2026-11-21': { 16: 3065, 22: 3075, c10: 3205 } };
const prices = (spreadOf) => Object.keys(tab).map(d => { const t = tab[d]; return mk(d, [{ category: '螺纹钢', coil: false, diameter: 16, label: 'Φ16', mill: t[16] }, { category: '螺纹钢', coil: false, diameter: 22, label: 'Φ22', mill: t[22] }, { category: '盘螺', coil: false, diameter: 10, label: 'Φ10（盘螺）', mill: t.c10 }], spreadOf(d)); });
const it = (s, w) => ({ spec: s, weight: w, settled: false, costPrice: 0, costAmount: 0 });
const rows = [['RK20261112-001', '2026-11-12', 'Φ16×12000', 34.51], ['RK20261119-001', '2026-11-19', 'Φ22×12000', 36.482], ['RK20261120-001', '2026-11-20', 'Φ22×9000', 36.05], ['RK20261120-002', '2026-11-20', 'Φ22×12000', 36.482], ['RK20261120-003', '2026-11-20', '盘螺Φ10', 35.24], ['RK20261120-004', '2026-11-20', '盘螺Φ10', 35.4], ['RK20261121-001', '2026-11-21', 'Φ22×12000', 36.482]];
const orders = owner => rows.map(a => ({ code: a[0], date: a[1], mode: 'in', stockOwner: owner, voided: false, items: [it(a[2], a[3])] }));
const total = (owner, ps, os) => {
  const sh = PRICE.stockShape(PRICE.stockLayers(os || orders(owner), PRICE.expandPrices(ps), '2026-11-22', owner));
  let t = 0, w = 0, un = 0; Object.keys(sh).forEach(k => { t += sh[k].cost || 0; un += sh[k].unpricedW || 0; });
  return { t: Math.round(t * 100) / 100, un: un };
};
const base = total('物资贸易总部', prices(() => 103));
ok(base.t === 755138.40, '01 本部 7 单按入库日出厂价−103 算，在库货值 755,138.40 元（实得 ' + base.t + '）');
ok(base.un < 0.0005, '02 7 单全部取到价，无未计价吨');
const wsum = rows.reduce((n, a) => n + a[3], 0);
ok(Math.abs(wsum - 250.646) < 0.0005, '03 夹具吨数合计 250.646（与线上一致）');
ok(total('集采分公司', prices(() => 103)).t === base.t, '04 同样 7 单记在集采分公司账：货值同为 755,138.40（集采不因账本不同而取不到价）');
ok(total('物资贸易总部', prices(d => d === '2026-11-12' ? 0 : 103)).t !== base.t, '05 反证：把 11-12 那一单的价差去掉，货值必须变（价差真在起作用）');
ok(total('物资贸易总部', prices(d => d === '2026-11-20' ? 93 : 103)).t !== base.t, '06 反证：11-20 三单价差改 93，货值必须变');
ok(total('物资贸易总部', prices(() => 103), []).t === 0, '07 反证：没有入库单货值为 0（不是凭空有数）');
const mixed = orders('物资贸易总部').concat([{ code: 'RK-SELF', date: '2026-11-21', mode: 'in', voided: false, items: [it('Φ16×12000', 10)] }]);
const sh0 = PRICE.stockShape(PRICE.stockLayers(mixed, PRICE.expandPrices(prices(() => 103)), '2026-11-22'));
let selfCost = 0; Object.keys(sh0).forEach(k => { selfCost += sh0[k].cost || 0; });
ok(Math.round(selfCost * 100) / 100 === 29620 && selfCost < base.t, '08 不传账本、混账时只算自营一本：自营 10 吨×(3065−103)=29,620，本部 7 单不混进来（实得 ' + selfCost + '）');
console.log(bad ? '\n❌ ' + bad + ' 条未过' : '\n✓ d7999m 全部通过');
process.exit(bad ? 1 : 0);
