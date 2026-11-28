// 18号10-03定稿取代09-29旧进度条：成本层半屏、同入库明细×出库明细、独立汇总。
// 不恢复已撤bpView/逐批库存进度/Word；原反证改守新版实际成本层和印记。
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const root = path.join(__dirname, '../miniprogram/pages/report');
const js = fs.readFileSync(path.join(root, 'index.js'), 'utf8');
const w = fs.readFileSync(path.join(root, 'index.wxml'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
function check(source, markup) {
  let def;
  vm.runInNewContext(source, { Page: d => { def = d; }, require: m => /weeklysay/.test(m) ? require('../miniprogram/pages/report/weeklysay.js') : (/reportjump/.test(m) ? { canJump: () => false } : { specShort: s => s }) });
  const pg = Object.assign({}, def, { data: {}, setData(p) { Object.assign(this.data, p); } });
  const a = { inDate: '2026-09-01', outDate: '2026-10-03', inRef: 'IN-test', outRef: 'OUT-test', inLine: 0, outLine: 0,
    quantityMilli: 15000, saleFen: 5100000, cogsFen: 4500000, grossFen: 600000 };
  const b = Object.assign({}, a, { inLine: 1, quantityMilli: 5000, saleFen: 1700000, cogsFen: 1600000, grossFen: 100000, estimated: true });
  const s = { specKey: 'Φ16×9000', quantityMilli: 20000, saleFen: 6800000, cogsFen: 6100000, grossFen: 700000, details: [a, b] };
  pg._r = { specs: [s] }; pg.dtOpen({ currentTarget: { dataset: { k: 'spec', i: 0 } } });
  assert(pg.data.dtShow && pg.data.dt.hasFold);
  assert.strictEqual(pg.data.dt.fold.length, 2, '同单同规格不同成本行不能合并');
  assert.strictEqual(pg.data.dt.fold[0][2], '3,000.00');
  assert.strictEqual(pg.data.dt.fold[1][2], '3,200.00');
  assert.strictEqual(/ 估$/.test(pg.data.dt.fold[1][0]), true);
  assert(pg.data.dt.line.includes('FIFO 成本 3,050.00'), '合计按20吨加权，不累加均价');
  assert.strictEqual(pg.data.dt.seg1[2].v, '+7,000.00');
  assert(pg.data.dt.foldN === 2);
  assert.strictEqual((markup.match(/账面成本层，不等于实物批次/g) || []).length, 0, '10-09 用户令删成本层说明灰字');
  assert(markup.includes('wx:for="{{dt.fold}}"') && markup.includes('{{dt.title}}'));
  delete s.details; pg.dtOpen({ currentTarget: { dataset: { k: 'spec', i: 0 } } });
  assert.strictEqual(pg.data.dt.hasFold, false, '服务端裁掉批次后只显示规格汇总');
  assert.strictEqual(pg.data.dt.foldN, 0);
  pg.dtClose(); assert.strictEqual(pg.data.dtShow, false);
}
check(js, w);
for (const [name, source, markup] of [
  ['R1抹掉批次进价', js.replace("w ? perTon(a.cogsFen * 1000 / q) : '—', w ? perTon(a.saleFen", "w ? perTon(0) : '—', w ? perTon(a.saleFen"), w],
  ['R2灰字回来', js, w.replace('<view class="card list">', '<view class="bsl">账面成本层，不等于实物批次</view><view class="card list">')]
]) {
  assert(source !== js || markup !== w, '反证锚点存在');
  assert.throws(() => check(source, markup)); console.log(name + '：反证报红');
}
console.log('d485 新版成本层明细、汇总、裁剪与两条反证：通过');
