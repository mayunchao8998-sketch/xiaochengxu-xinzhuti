// d1170-1174 共用：假数据 FAKE_ 的收发存场景（装订状态列）
const { S } = require('./load');
function seed(opt) {
  opt = opt || {};
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'k', _openid: 'o-k', name: 'FAKE_库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'b', _openid: 'o-b', name: 'FAKE_领导', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 's', _openid: 'o-s', name: 'FAKE_业务', role: 'sales', status: 'active', phoneVerified: true }
  ];
  S.prices = [{ _id: 'P', date: '2026-09-01', spread: 103, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] }];
  const lot = (i, date, spec, w, p) => ({ _id: 'in' + i, code: 'FAKE_RK-' + i, mode: 'in', voided: false, date, verified: true, party: 'FAKE_钢厂',
    items: [{ spec, weight: w, grade: 'HRB400E', costPrice: p, costAmount: w * p, settled: true }] });
  const out = (i, date, spec, w) => ({ _id: 'out' + i, code: 'FAKE_CK-' + i, mode: 'out', wxStatus: 'done', voided: false, date, party: 'FAKE_客户', items: [{ spec, weight: w }] });
  S.orders = [
    lot(1, '2026-08-05', 'Φ16×9000', 30, 3000), lot(2, '2026-09-02', 'Φ12×9000', 20, 3100), lot(3, '2026-09-03', 'Φ20×9000', 10, 3200),
    out(1, '2026-09-10', 'Φ16×9000', 10), out(2, '2026-09-20', 'Φ12×9000', 5),
    out(3, '2026-09-28', 'Φ16×9000', 8), out(4, '2026-10-02', 'Φ16×9000', 4), out(5, '2026-09-29', 'Φ16×9000', 2)
  ];
  S.plans = []; S.exports = []; S.oplogs = [];
  S.binder_marks = opt.marks === undefined ? [
    { _id: '2026-09_out', ym: '2026-09', type: 'out', marked: true, count: 4 },
    { _id: '2026-09_pickup', ym: '2026-09', type: 'pickup', marked: false, count: 0 }
  ] : opt.marks;
}
module.exports = { seed };
