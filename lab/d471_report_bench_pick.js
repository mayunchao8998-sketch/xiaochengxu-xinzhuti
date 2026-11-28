// 10-03定稿18号五块报告撤基准品种/变价块（docs/待用户定…§八18）。
// 保留旧规则核心：点某规格只能展开明细，不能把总体收入/成本改成该规格。
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const file = path.join(__dirname, '../miniprogram/pages/report/index.js');
const js = fs.readFileSync(file, 'utf8');
const metric = (q, sale, cost) => ({ quantityMilli: q, saleFen: sale, cogsFen: cost, grossFen: sale - cost, pendingMilli: 0 });
const a = Object.assign({ specKey: 'Φ16×9000' }, metric(20000, 7200000, 6000000));
const b = Object.assign({ specKey: 'Φ20×9000' }, metric(5000, 1900000, 1600000));
const report = { ready: true, complete: true, summary: Object.assign(metric(25000, 9100000, 7600000), { afterFundingFen: 1500000 }), specs: [a, b] };
function check(source) {
  let def;
  const ctx = { Page: d => { def = d; }, require: m => /weeklysay/.test(m) ? require('../miniprogram/pages/report/weeklysay.js') : (/reportjump/.test(m) ? { canJump: () => false } : { specShort: s => s }), wx:   /* 2026-10-09 周报 A/E：页面多引的两份纯函数补进桩 */ { getStorageSync: () => 'Φ20×9000' } };
  vm.runInNewContext(source + '\nthis.render = view;', ctx);
  const before = ctx.render(report, { fundOk: false });
  const pg = Object.assign({}, def, { _r: report, data: { v: before }, setData(p) { Object.assign(this.data, p); } });
  assert.strictEqual(before.cards.find(x => x.key === 'sale').val, '9.100');   // 2026-10-17 审核：吨统一 3 位小数
  assert.strictEqual(before.cards.find(x => x.key === 'gross').val, '15,000.00');
  assert.strictEqual(before.specs.tot.cost, '3,040.00', '全品种采购成本76000/25吨，不是所点规格3200');
  assert.strictEqual(before.specs.tot.price, '3,640.00', '全品种收入91000/25吨，不是所点规格3800');
  const serialized = JSON.stringify(before);
  pg.dtOpen({ currentTarget: { dataset: { k: 'spec', i: 1 } } });
  assert(!pg.data.dt.line.includes('均售价') && pg.data.dt.line.includes('FIFO 成本 3,200.00'))   // 问567：公式行不再出均售价，只留 FIFO 成本;
  assert.strictEqual(JSON.stringify(pg.data.v), serialized, '规格弹层不改总体口径');
  assert.strictEqual(pg.benchPick, undefined, '已撤旧选择器不恢复');
}
check(js);
const bad = js.replace('metricRow(S)', 'metricRow(r.specs[1])');
assert.notStrictEqual(bad, js, '反证锚点存在');
assert.throws(() => check(bad), '改成单规格总体成本必须报红');
console.log('d471 新周报全品种加权/规格展开隔离，单规格污染总体反证：通过');
