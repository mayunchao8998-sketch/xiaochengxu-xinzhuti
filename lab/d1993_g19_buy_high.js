// d1993 · G19 进价偏高（提醒物采和领导，业务经理不看）
const { ok, run } = require('./remind_h');
const S = 'Φ20×12000';
const inb = () => [{ code: 'FAKE_0911', spec: S, milli: 60000, priceFen: 101000, listFen: 96000 }, { code: 'B2', spec: S, milli: 40000, priceFen: 90000, listFen: 91000 }, { code: 'B3', spec: S, milli: 40000, priceFen: 95000, listFen: 95000 }];
const suite = async R => {
  const b = R.build({ inbound: inb() }, 'boss'), g = b.items.filter(x => x.id === 'G19');
  ok(g.length === 1 && g[0].grid.map(c => c.v).join() === '1,010.00,960.00,900.00,3,000.00' && g[0].grid.map(c => c.label).join() === '本批进价（元/吨）,同期挂牌（元/吨）,其他批次最低（元/吨）,多付（元）' && g[0].grid[3].tag === '估算', '1 进价 1,010 对同期挂牌 960、其他批次最低 900，多付 3,000（估算）（实得 ' + g.length + '条 ' + (g[0] && g[0].grid.map(c => c.v)) + '）');
  ok(g[0] && g[0].source === '入库 FAKE_0911 采购价 1,010 对同期挂牌 960 × 60 吨' && g[0].title === '这批进价比同期挂牌和其他批次都高', '2 出处与标题（实得 ' + (g[0] && g[0].source) + '）');
  ok(R.build({ inbound: inb() }, 'purchase').items.length === 1 && R.build({ inbound: inb() }, 'sales').items.length === 0, '3 采购岗看得到、业务经理看不到');
  ok(R.build({ inbound: [inb()[0]] }, 'boss').items.length === 0, '4 没有同规格其他批次可比就不出（不编对比）');
  const lo = inb(); lo[0].priceFen = 95000;
  ok(R.build({ inbound: lo }, 'boss').items.filter(x => x.id === 'G19').length === 0, '5 进价不高于同期挂牌不提醒');
  const dear = inb(); dear[1].priceFen = 102000; dear[2].priceFen = 103000;
  ok(R.build({ inbound: dear }, 'boss').items.filter(x => x.id === 'G19' && x.source.indexOf('FAKE_0911') > 0).length === 0, '5b 进价高于挂牌、但有别的批次比它还贵（其他批次最低 1,020）不提醒');
  ok(R.listFenOn([{ diameter: 20, category: '螺纹钢', date: '2026-09-10', mill: 1063, spread: 103 }, { diameter: 20, category: '螺纹钢', date: '2026-09-12', mill: 1000, spread: 100 }], S, '2026-09-11') === 96000 && R.listFenOn([], S, '2026-09-11') === null, '6 同期挂牌取不晚于入库日的最近一期，读不到返回空');
  ok(!/欠款|未回款|欠/.test(JSON.stringify(b)), '7 先款后货：提醒里没有欠款类字样');
};
run('d1993 G19', suite, [
  ['不比其他批次', 'b.priceFen <= minO) return;', 'false) return;'],
  ['业务经理也给', "else if (r === 'purchase') res.items", "else if (r === 'purchase' || r === 'sales') res.items"],
  ['多付不乘吨数', '(b.priceFen - b.listFen) * b.milli / 1000', '(b.priceFen - b.listFen)']
]);
