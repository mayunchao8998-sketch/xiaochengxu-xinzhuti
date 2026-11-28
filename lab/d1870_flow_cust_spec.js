// d1870 · 2026-10-15 E03：流水导出的「客户」「规格」筛选——只在本人可见范围内再收窄，不会越出
//   c1 业务经理甲导流水：不带筛选有客户甲、客户丙，没有乙的 4567／客户乙
//   c2 cust=客户甲：只剩客户甲的行；cust=客户丙 + spec=Φ25：只剩一行，且没有 Φ16 的行
//   c3 越界：甲传 cust=客户乙（乙是业务乙的客户）——导出里没有乙的任何数；传数组／对象的 cust 当没传，不放宽也不报错
//   c4 公司领导传 cust=客户乙：有 4567（范围本来就够）；筛选后 客户甲 不在
//   c5 库管带筛选：照旧不出钱（无 3122／3456）
//   c6 规格筛选对不上：只有表头
// 用法：node lab/d1870_flow_cust_spec.js     撤修：D1870_REVERT=1
const C = require('./d1870_common'); const { seed, sheet, ok } = C;
const ev = x => Object.assign({ type: 'flow', start: C.sh(-30), end: C.today }, x || {});
const body = r => (r.rows || []).filter(x => typeof x[0] === 'number');
(async () => {
  seed(); let r = await sheet('s', ev());
  ok('c1', !r.err && r.txt.indexOf('客户甲') >= 0 && r.txt.indexOf('客户丙') >= 0 && r.txt.indexOf('客户乙') < 0 && r.txt.indexOf('4567') < 0, '甲无筛选：有客户甲、丙，无乙' + (r.err ? '（' + r.err + '）' : ''));
  const n0 = body(r).length;
  seed(); r = await sheet('s', ev({ cust: '客户甲' }));
  ok('c2', !r.err && r.txt.indexOf('客户甲') >= 0 && r.txt.indexOf('客户丙') < 0 && body(r).length < n0, 'cust=客户甲：只剩客户甲（' + body(r).length + ' 行 < ' + n0 + '）');
  seed(); r = await sheet('s', ev({ cust: '客户丙', spec: 'Φ25×9000' }));
  ok('c2', !r.err && body(r).length === 1 && r.txt.indexOf('Φ25×9000') >= 0 && r.txt.indexOf('Φ16×9000') < 0, '客户丙＋Φ25：只剩一行（' + body(r).length + ' 行）');
  seed(); r = await sheet('s', ev({ spec: 'Φ16×9000' }));
  ok('c2', !r.err && r.txt.indexOf('Φ25×9000') < 0 && r.txt.indexOf('Φ16×9000') >= 0, '只选规格 Φ16：没有 Φ25 的行');
  seed(); r = await sheet('s', ev({ cust: '客户乙' }));
  ok('c3', r.err === '这段时间没有数据' && r.txt.indexOf('客户乙') < 0 && r.txt.indexOf('4567') < 0 && body(r).length === 0, '甲传 cust=客户乙：越界，一行都没有、不出文件（问869-12：回「这段时间没有数据」）');
  for (const bad of [['客户乙'], { $ne: '' }, 7, null]) {
    seed(); r = await sheet('s', ev({ cust: bad }));
    ok('c3', !r.err && r.txt.indexOf('客户乙') < 0 && r.txt.indexOf('4567') < 0 && body(r).length === n0, '非字符串 cust=' + JSON.stringify(bad) + '：当没传，不放宽（仍 ' + n0 + ' 行、无乙）');
  }
  seed(); r = await sheet('b', ev({ cust: '客户乙' }));
  ok('c4', !r.err && r.txt.indexOf('4567') >= 0 && r.txt.indexOf('客户甲') < 0, '公司领导 cust=客户乙：有 4567、无客户甲');
  seed(); r = await sheet('k', ev({ cust: '客户甲' }));
  ok('c5', !r.err && r.txt.indexOf('客户甲') >= 0 && r.txt.indexOf('3456') < 0 && r.txt.indexOf('3122') < 0, '库管带筛选：有行、仍不出钱');
  seed(); r = await sheet('s', ev({ spec: 'Φ99×9000' }));
  ok('c6', r.err === '这段时间没有数据' && body(r).length === 0, '规格对不上：不出文件（问869-12：原先只有表头）');
  C.done('d1870');
})();
