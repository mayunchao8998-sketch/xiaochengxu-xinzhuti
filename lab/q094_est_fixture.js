// 问094-6 暂估口径夹具（d3652、d3654、d2199 共用）：电商 6＋暂估 10＋已结算 9，华东暂估 10；本期（09-27～10-03）出库 15 吨
const src = (o, extra) => Object.assign({ date: '2026-09-01', items: [{ spec: 'Φ16×9000', weight: 10, settled: true, costPrice: 3000, costAmount: 30000 }] }, o, extra || {});
const rows = () => [
  src({ _id: 'iA', code: 'IN-A', mode: 'in', orgUnit: '建投物贸用户' }, { items: [{ spec: 'Φ16×9000', weight: 6, settled: true, costPrice: 3000, costAmount: 18000 }] }),   // 老层 6 吨，已结算
  src({ _id: 'iB', code: 'IN-B', mode: 'in', date: '2026-09-10', orgUnit: '建投物贸用户' }, { items: [{ spec: 'Φ16×9000', weight: 10, settled: false }] }),   // 暂估层 10 吨（电商）
  src({ _id: 'iH', code: 'IN-H', mode: 'in', date: '2026-09-12', orgUnit: '贸易分公司' }, { items: [{ spec: 'Φ16×9000', weight: 10, settled: false }] }),   // 暂估层 10 吨（华东）
  src({ _id: 'iC', code: 'IN-C', mode: 'in', date: '2026-09-11', orgUnit: '建投物贸用户' }, { items: [{ spec: 'Φ16×9000', weight: 9, settled: true, costPrice: 3100, costAmount: 27900 }] }),   // 已结算层 9 吨（夹在两个暂估层之间）
  src({ _id: 'o1', code: 'OUT-A', mode: 'out', date: '2026-09-15', orgUnit: '建投物贸用户', payStatus: 'unpaid', wxStatus: 'done' }, { items: [{ spec: 'Φ16×9000', weight: 2, saleAmount: 7000 }] }),    // 本期之前
  src({ _id: 'oz', code: 'OUT-Z', mode: 'out', date: '2026-09-25', orgUnit: '建投物贸用户', payStatus: 'unpaid', wxStatus: 'done' }, { items: [{ spec: 'Φ16×9000', weight: 6, saleAmount: 21000 }] }),    // 本期之前，也吃到暂估层 2 吨
  // 问1081-37 后续（审核裁 d3652）：第二本账——集采分公司（寄存账，货主＝本单位，进 consignRows，不进公司级自营账）。规格同 Φ16×9000：寄存账与自营账本来就分开，
  //   公司级若混进这两张单，自营的 8000／10000 会变，d3652 的等号就红；集采暂估层 5 吨，本期 09-30 出 3 吨（全出自暂估层），剩 2 吨
  src({ _id: 'iJ', code: 'IN-J', mode: 'in', date: '2026-09-12', orgUnit: '集采分公司', stockOwner: '集采分公司' }, { items: [{ spec: 'Φ16×9000', weight: 5, settled: false }] }),
  src({ _id: 'oJ', code: 'OUT-J', mode: 'out', date: '2026-09-30', orgUnit: '集采分公司', stockOwner: '集采分公司', payStatus: 'unpaid', wxStatus: 'done' }, { items: [{ spec: 'Φ16×9000', weight: 3, saleAmount: 10500 }] }),
  src({ _id: 'o2', code: 'OUT-B', mode: 'out', date: '2026-09-29', orgUnit: '建投物贸用户', payStatus: 'unpaid', wxStatus: 'done' }, { items: [{ spec: 'Φ16×9000', weight: 15, saleAmount: 52000 }] })];  // 本期：先进先出按入库日，IN-B 余 8（暂估）＋IN-C 7（已结算）；余 IN-H 10 吨暂估、IN-C 2 吨已结算
const input = () => ({ sources: { orders: { complete: true, stable: true, rows: rows(), consignRows: rows().filter(o => !!o.stockOwner) }, prices: { complete: true, stable: true, rows: [{ date: '2026-09-01', diameter: 16, category: '螺纹钢', mill: 3503, spread: 103 }] }, plans: { complete: true, stable: true, rows: [] }, users: { complete: true, stable: true, rows: [] },
  millstock: { complete: true, stable: true, rows: [{ _id: 'CONFIG', fundBatches: [{ id: 'f', date: '2026-09-01', amount: 200000 }] }] } }, today: '2026-10-03', asOfMs: Date.parse('2026-10-03T08:00:00Z'), approvalHours: 24 });
// 夹具原始行手工求和（演练期望值用它，不从被测程序输出抄）：某单位（不传＝全部自营行）某方向某日期区间的吨数，单位毫吨；自营口径不含寄存货
const sumMilli = (unit, mode, from, to) => rows().filter(r => (unit ? r.orgUnit === unit : !r.stockOwner) && r.mode === mode && (!from || r.date >= from) && (!to || r.date <= to)).reduce((t, r) => t + r.items.reduce((u, i) => u + Math.round(i.weight * 1000), 0), 0);
const J = { role: 'boss', status: 'active', orgUnit: '集采分公司' };
const ADM = { role: 'admin', status: 'active', orgUnit: '公司领导' }, E = { role: 'boss', status: 'active', orgUnit: '建投物贸用户' }, H = { role: 'boss', status: 'active', orgUnit: '贸易分公司' };
const deps = () => ({ today: '2026-10-03', asOfMs: Date.parse('2026-10-03T08:00:00Z'), readSnapshot: async () => null, loadSources: async () => input().sources });
const estOf = r => (r.bottlenecks || []).filter(b => b.code === 'ESTIMATE_NOT_SETTLED')[0];

module.exports = { rows, input, ADM, E, H, J, deps, estOf, sumMilli };
