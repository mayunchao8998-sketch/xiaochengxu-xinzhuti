'use strict';
const assert = require('assert'), F = require('../shared/fifo');
const spec = 'Φ16×9000';
const row = (code, mode, date, weight, amount, extra) => Object.assign({ code, mode, date, items: [Object.assign({ spec, weight }, mode === 'in' ? { costAmount: amount } : { saleAmount: amount })] }, mode === 'out' ? { wxStatus: 'done' } : {}, extra || {});
const cost = i => ({ amount: i.costAmount, priced: i.costAmount !== undefined, settled: i.settled !== false });
const build = (orders, extra) => F.fifoBuild(orders, cost, Object.assign({ attribution: 'booking', rateFen: 45 }, extra));
function test() {
  const os = [row('FAKE_I','in','2026-09-01',10,30000), row('FAKE_O','out','2026-09-20',4,16000), row('FAKE_R','out','2026-09-28',-1,-4000,{correctsCode:'FAKE_O'}), row('FAKE_O2','out','2026-09-29',7,28000)];
  const snap = JSON.stringify(build(os,{asOf:'2026-09-27'}));
  const r = build(os), ret = r.outs.find(x=>x.code==='FAKE_R');
  assert(ret, 'booking必须保留本期负事件，不能并回原出库');
  assert.deepStrictEqual([ret.date,ret.okMilli,ret.okSaleFen,ret.okCogsFen,ret.okFundFen],['2026-09-28',-1000,-400000,-300000,-855]);
  assert.deepStrictEqual([r.outs[0].okMilli,r.outs[0].okCogsFen],[4000,1200000]);
  assert.strictEqual(r.outs.find(x=>x.code==='FAKE_O2').okMilli,7000);
  assert.deepStrictEqual(F.fifoLeft(r),{});
  assert.strictEqual(JSON.stringify(build(os,{asOf:'2026-09-27'})),snap,'旧期asOf结果不变');
  const s=F.fifoSum(r,x=>x.date>='2026-09-28');
  assert.deepStrictEqual([s.quantityMilli,s.saleFen,s.cogsFen,s.fundingFen],[6000,2400000,1800000,7965]);
  // 反例（问1081-05）：出库未经闻喜库填数（无 wxStatus）不计入
  const noWx = build([row('FAKE_I','in','2026-09-01',10,30000), row('FAKE_O','out','2026-09-20',4,16000,{wxStatus:undefined})]);
  assert.strictEqual(noWx.outs.length,0,'出库不带 wxStatus 不得计入');
  console.log('d606：通过 8、失败 0');
}
if(require.main===module)test();
module.exports={F,row,cost,build,test};
