// ============ 演练四十三 · 盖章出库单按车留口子 ============
// 2026-09-02 用户原话：**「我只传了一车的盖章单子，但是上传入口已经关闭了。
// 你要记住几车就留几个口子，才能形成闭环。」**
//
// 老结构是单头一个 warehouseBill，传一次就把口子占满：一单三车，后两张永远传不上来，
// 归档目录里也就永远只有一张，自动核账天天报「缺盖章件」——而根子是系统没给地方传。
//
// 这份演练盯六件事：
//   ① 三车能传三张，互不覆盖，重传同一辆是替换不是追加
//   ② 没说是哪辆车 / 车号不在这单上，直接拒
//   ③ 多车单只存档不改吨数（一张单只拉了一部分货，拿它改整单合计一定错）
//   ④ 单车单行为跟以前一模一样（老单不能被这次改动弄坏）
//   ⑤ 卡口：传齐才能开销售结算单，没齐要点名还差哪几辆
//   ⑥ 凭证打包一车一张，文件名带各自车牌
const fs = require('fs');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const call = async (who, ev) => { as(who); return await api.main(ev); };
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

S.users = [
  { _id: 'u1', _openid: 'o-k', name: '张库管', role: 'keeper', status: 'active' },
  { _id: 'u2', _openid: 'o-s', name: '王业务', role: 'sales',  status: 'active' }
];
const ITEMS3 = [
  { spec: 'Φ18×12000', pieces: 15, weight: 36.000, salePrice: 3140, saleAmount: 113040, settled: false, truck: '晋M00343D' },
  { spec: 'Φ18×9000',  pieces: 14, weight: 35.280, salePrice: 3140, saleAmount: 110779.2, settled: false, truck: '晋L52480' },
  { spec: 'Φ18×9000',  pieces: 14, weight: 35.280, salePrice: 3140, saleAmount: 110779.2, settled: false, truck: '晋LC1554' }
];
function mk3() {
  return { _id: 'o3', _openid: 'o-s', salesOpenid: 'o-s', code: 'SJTH-202609-001', mode: 'out', channel: 'external',
    party: '陕西华欣创', truck: '晋M00343D 等 3 车', date: '2026-09-01', voided: false,
    wbRequired: true, settleStatus: 'none', saleSettleStatus: 'none', logs: [],
    items: JSON.parse(JSON.stringify(ITEMS3)), totalWeight: 106.56, totalPieces: 43, totalSale: 334598.4 };
}
function mk1() {
  return { _id: 'o1', _openid: 'o-s', salesOpenid: 'o-s', code: 'SJTH-202608-006', mode: 'out', channel: 'external',
    party: '山西立昂', truck: '晋LC4355', date: '2026-08-31', voided: false,
    wbRequired: true, settleStatus: 'none', saleSettleStatus: 'none', logs: [],
    items: [{ spec: 'Φ14×12000', pieces: 2, weight: 4.936, salePrice: 3220, saleAmount: 15893.92, settled: false, truck: '晋LC4355' }],
    totalWeight: 4.936, totalPieces: 2, totalSale: 15893.92 };
}
const up = (truck, w) => ({ action: 'uploadWarehouseBill', id: 'o3', files: ['cloud://x/' + truck + '.jpg'],
  billNo: 'SJTH-202609-001', truck: truck,
  rows: [{ spec: 'Φ18×9000', weight: w, pieces: 14 }] });

(async () => {
  console.log('\n【d43】盖章出库单按车留口子');

  console.log('\n① 三车三张，互不覆盖');
  S.orders = [mk3()];
  let r = await call('o-k', { action: 'uploadWarehouseBill', id: 'o3', files: ['cloud://x/a.jpg'],
    billNo: 'SJTH-202609-001', truck: '晋M00343D',
    rows: [{ spec: 'Φ18×12000', weight: 36.0, pieces: 15 }] });
  ok(r.ok, '第一辆传上了　' + (r.ok ? '' : r.msg));
  ok(r.ok && (r.data.missing || []).length === 2, '报出还差 2 辆　' + JSON.stringify(r.ok && r.data.missing));
  r = await call('o-k', up('晋L52480', 35.28));
  ok(r.ok && (r.data.missing || []).join() === '晋LC1554', '第二辆传上了，还差晋LC1554');
  r = await call('o-k', up('晋LC1554', 35.28));
  ok(r.ok && (r.data.missing || []).length === 0, '第三辆传上了 → 齐了');
  const o = S.orders[0];
  ok((o.warehouseBills || []).length === 3, '库里存了 3 条，一车一条　实际 ' + (o.warehouseBills || []).length);
  ok((o.warehouseBills || []).map(b => b.truck).join() === '晋M00343D,晋L52480,晋LC1554', '三个车牌都在，顺序即上传顺序');

  console.log('\n② 重传同一辆 = 替换，不是追加');
  r = await call('o-k', up('晋L52480', 35.28));
  ok(r.ok && (S.orders[0].warehouseBills || []).length === 3, '还是 3 条，没变成 4 条');

  console.log('\n③ 没说哪辆车 / 车号不在这单上 → 拒');
  S.orders = [mk3()];
  r = await call('o-k', { action: 'uploadWarehouseBill', id: 'o3', files: ['cloud://x/a.jpg'],
    rows: [{ spec: 'Φ18×9000', weight: 35.28, pieces: 14 }] });
  ok(r.ok === false && /哪辆车/.test(r.msg), '不说车号就拒　→ ' + r.msg);
  r = await call('o-k', up('晋Z99999', 35.28));
  ok(r.ok === false && /不在这张单上/.test(r.msg), '车号不在这单上就拒　→ ' + r.msg);
  ok((S.orders[0].warehouseBills || []).length === 0, '两次被拒之后一条都没写进去');

  console.log('\n④ 多车单只存档，不拿一张单改整单吨数');
  r = await call('o-k', up('晋L52480', 30.000));   // 故意报个不一样的吨数
  ok(r.ok && r.data.partial === true, '返回标着 partial');
  ok(S.orders[0].totalWeight === 106.56, '单头合计纹丝不动　实际 ' + S.orders[0].totalWeight);
  ok(S.orders[0].items[1].weight === 35.28, '行上的吨数也没被改');

  console.log('\n⑤ 单车单：行为跟以前一模一样（老单不能被弄坏）');
  S.orders = [mk1()];
  r = await call('o-k', { action: 'uploadWarehouseBill', id: 'o1', files: ['cloud://x/b.jpg'],
    billNo: 'SJTH-202608-006', truck: '晋LC4355',
    rows: [{ spec: 'Φ14×12000', weight: 5.000, pieces: 2 }] });
  ok(r.ok && r.data.partial !== true, '单车单不走 partial');
  ok(Math.abs(S.orders[0].totalWeight - 5.0) < 0.001, '按实发订正了吨数　' + S.orders[0].totalWeight);
  ok((r.data.missing || []).length === 0, '一辆车传完就算齐');

  console.log('\n⑥ 卡口：没传齐开不了销售结算单，且点名还差哪几辆');
  S.orders = [mk3()];
  await call('o-k', up('晋L52480', 35.28));
  r = await call('o-s', { action: 'issueSaleBill', id: 'o3',
    rows: [{ spec: 'Φ18×12000', weight: 36, price: 3140 }, { spec: 'Φ18×9000', weight: 70.56, price: 3140 }] });
  ok(r.ok === false && /晋M00343D/.test(r.msg) && /晋LC1554/.test(r.msg),
     '缺哪两辆都点名了　→ ' + r.msg);

  console.log('\n⑦ 凭证打包：一车一张，文件名带各自车牌');
  const ev = fs.readFileSync(require('path').resolve(__dirname, '../..') + '/小程序-新主体/cloudfunctions/dailyExportMail/evidence.js', 'utf8');
  ok(/warehouseBills/.test(ev), 'evidence.js 读的是 warehouseBills 数组，不是单头那一个');
  ok(/wbList\.forEach/.test(ev), '逐条打包');
  ok(/order\.warehouseBill && order\.warehouseBill\.at \? \[order\.warehouseBill\]/.test(ev),
     '老单只有单头那一份时也带得出来，不会漏');

  console.log('\n⑧ 单头写「等 N 车」、行上一个车牌都没有（8-31 晋M05377D 那张就是这形状）');
  // 2026-09-02 自查时抓到的真漏洞：这种单只认得出 1 个车牌，
  // 传一张就判「齐了」，闭环在这类单上根本不成立。
  // 现在按「等 N 车」的 N 补占位口子，宁可让库管看见一个「车号未记」的口子，
  // 也不能把没传的那车当成传过了。
  S.orders = [{ _id: 'o5', _openid: 'o-s', salesOpenid: 'o-s', code: 'SJTH-202608-007', mode: 'out', channel: 'external',
    party: '山西立昂', truck: '晋M05377D 等 2 车', date: '2026-08-31', voided: false,
    wbRequired: true, settleStatus: 'none', saleSettleStatus: 'none', logs: [],
    items: [{ spec: 'Φ16×12000', pieces: 10, weight: 24.650, salePrice: 3220, saleAmount: 79373, settled: false }],
    totalWeight: 24.650, totalPieces: 10, totalSale: 79373 }];
  const up5 = (truck) => ({ action: 'uploadWarehouseBill', id: 'o5', files: ['cloud://x/e.jpg'],
    billNo: 'SJTH-202608-007', truck: truck,
    rows: [{ spec: 'Φ16×12000', weight: 24.650, pieces: 10 }] });
  r = await call('o-k', up5('晋M05377D'));
  ok(r.ok, '第一辆传上了　' + (r.ok ? '' : r.msg));
  ok(r.ok && (r.data.trucks || []).length === 2,
     '「等 2 车」认出 2 个口子，不是 1 个　→ ' + JSON.stringify(r.ok && r.data.trucks));
  ok(r.ok && (r.data.missing || []).length === 1,
     '传一张之后还差 1 辆，不能算齐　→ ' + JSON.stringify(r.ok && r.data.missing));
  r = await call('o-s', { action: 'issueSaleBill', id: 'o5',
    rows: [{ spec: 'Φ16×12000', weight: 24.650, price: 3220 }] });
  ok(r.ok === false && /还没齐/.test(r.msg), '缺一辆就开不了销售结算单　→ ' + r.msg);
  r = await call('o-k', up5('第 2 辆（车号未记）'));
  ok(r.ok && (r.data.missing || []).length === 0, '占位那辆也传得上去，传完就齐　' + (r.ok ? '' : r.msg));

  console.log('\n⑨ 详情页那几个口子，「传没传」跟服务端同一份口径');
  // 老单的那份盖章单，truck 存的是整串「晋M05377D 等 2 车」；
  // 前端要是按字符串硬比，已经传过的那辆会被显示成没传，跟下面「还差 1 辆」自相矛盾。
  {
    const src = fs.readFileSync(require('path').resolve(__dirname, '../..') + '/小程序-新主体/miniprogram/pages/detail/index.js', 'utf8');
    const i = src.indexOf('  buildWbCars(d) {');
    const j = src.indexOf('\n  },', i);
    ok(i > 0 && j > i, '切得出 buildWbCars');
    const body = src.slice(src.indexOf('{', i) + 1, j);
    const buildWbCars = new Function('d', body);
    const r9 = buildWbCars({
      wbTrucks: ['晋M05377D', '第 2 辆（车号未记）'],
      wbBills: [{ truck: '晋M05377D 等 2 车', billNo: 'SJTH-202608-007' }],
      wbMissing: ['第 2 辆（车号未记）']
    });
    ok(r9.cars[0].done === true, '第一辆显示成「已传」，不跟服务端打架');
    ok(r9.cars[1].done === false, '第二辆还留着口子');
    ok(/还差/.test(r9.missText), '底下那行照样点名还差谁　→ ' + r9.missText);
  }

  console.log('\n⑩ 计划单页（planexport）的上传口子也按车留，不是传一张就闭环');
  // 2026-09-02 用户问：「一个计划里多车发往不同的地方，之前是上传一个出库单就把这个计划
  // 完成闭环了，现在改了吗？」——服务端早改了，这页没跟上：车号默认落第一辆、
  // 传完就弹「可以开单了」。同一件事两个入口，改一个漏一个（自检表 3.6）。
  {
    const src = fs.readFileSync(require('path').resolve(__dirname, '../..') + '/小程序-新主体/miniprogram/pages/planexport/index.js', 'utf8');
    const wx = fs.readFileSync(require('path').resolve(__dirname, '../..') + '/小程序-新主体/miniprogram/pages/planexport/index.wxml', 'utf8');
    ok(/wbCars:\s*\(p\.wbTrucks \|\| \[\]\)\.map/.test(src), '每辆车一个口子，从服务端 wbTrucks 来');
    ok(/const truck = \(p\.wbMissing && p\.wbMissing\[0\]\)/.test(src) && /wbTruck: truck/.test(src), '默认落到还没传的第一辆，不是永远第一辆');
    ok(/r\.truck === truck/.test(src), '多车单只列本车拉的规格');
    ok(/r && r\.partial/.test(src) && /传齐才能开销售结算单/.test(src), '没传齐时如实说还差谁，不报「可以开单了」');
    ok(/wx:for="\{\{p\.wbCars\}\}"/.test(wx), 'wxml 逐车列出口子');
    ok(/上传下一辆的盖章单/.test(wx), '多车单按钮写的是「下一辆」');
  }

  console.log('\n⑪ 多车单：盖章单只能填本车的规格；最后一辆传齐时把各车实发折回单据');
  // 2026-09-02 通篇查抓到两条：(a) 服务端不拦别的车的规格，前端又要求每个规格都填数，
  // 传齐后按规格累加吨数翻倍；(b) 多车单永远只存档不改数，结算三条路各用各的吨数。
  S.orders = [mk3()];
  r = await call('o-k', { action: 'uploadWarehouseBill', id: 'o3', files: ['cloud://x/a.jpg'],
    billNo: 'SJTH-202609-001', truck: '晋M00343D',
    rows: [{ spec: 'Φ18×12000', weight: 36.0, pieces: 15 }, { spec: 'Φ18×9000', weight: 35.28, pieces: 14 }] });
  ok(r.ok === false && /没拉/.test(r.msg), '给别的车拉的规格填了数 → 拒　→ ' + r.msg);
  r = await call('o-k', { action: 'uploadWarehouseBill', id: 'o3', files: ['cloud://x/a.jpg'],
    billNo: 'SJTH-202609-001', truck: '晋M00343D',
    rows: [{ spec: 'Φ18×12000', weight: 35.5, pieces: 15 }] });
  ok(r.ok && r.data.partial === true, '第一辆只存档　partial=' + (r.ok && r.data.partial));
  ok(S.orders[0].items[0].weight === 36.0, '没齐之前吨数一个都不动');
  r = await call('o-k', up('晋L52480', 35.0));
  ok(r.ok && r.data.partial === true, '第二辆仍只存档');
  r = await call('o-k', up('晋LC1554', 35.28));
  ok(r.ok && r.data.partial === false && (r.data.missing || []).length === 0, '第三辆传齐 → 不再是 partial');
  const o11 = S.orders[0];
  ok(Math.abs(o11.items[0].weight - 35.5) < 0.001, '晋M00343D 那行按它的盖章单订正成 35.5　实际 ' + o11.items[0].weight);
  ok(Math.abs(o11.items[1].weight - 35.0) < 0.001, '晋L52480 那行订正成 35.0　实际 ' + o11.items[1].weight);
  ok(Math.abs(o11.items[2].weight - 35.28) < 0.001, '晋LC1554 那行没变 35.28　实际 ' + o11.items[2].weight);
  ok(Math.abs(o11.totalWeight - 105.78) < 0.001, '单头合计跟着变 105.78　实际 ' + o11.totalWeight);
  ok(Math.abs(o11.items[1].saleAmount - 35.0 * 3140) < 0.01, '销售额按新吨数重算');
  ok((r.data.wFix || []).length === 2, '订正了两处，回报里写清楚　' + JSON.stringify(r.data.wFix));

  console.log('\n⑫ 三条结算路同一份卡口：详情页回填、定价单批量结算也要等传齐');
  S.orders = [mk3()];
  await call('o-k', { action: 'uploadWarehouseBill', id: 'o3', files: ['cloud://x/a.jpg'],
    billNo: 'SJTH-202609-001', truck: '晋M00343D', rows: [{ spec: 'Φ18×12000', weight: 36.0, pieces: 15 }] });
  r = await call('o-s', { action: 'settleSale', id: 'o3', price: 3140, settleNo: 'XS-1', settleDate: '2026-09-02' });
  ok(r.ok === false && /还没齐/.test(r.msg), '详情页回填被拦　→ ' + r.msg);
  r = await call('o-s', { action: 'settleSaleBatch', items: [{ id: 'o3', price: 3140 }], settleNo: 'XS-2', settleDate: '2026-09-02' });
  const sk = (r.ok && r.data && (r.data.skipped || r.data.fail || [])) || [];
  ok(r.ok === false || (S.orders[0].saleSettleStatus !== 'settled'), '批量结算也定不了案　status=' + S.orders[0].saleSettleStatus);

  console.log(bad ? '\n❌ d43 有 ' + bad + ' 处不对' : '\n✅ d43 全过');
  process.exit(bad ? 1 : 0);
})();
