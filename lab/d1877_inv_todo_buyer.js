// d1877 · E04 复审(1) 未开票导出与屏上列表一致：传 buyer 就只导筛出来的单；只缩小，不放大
//   g1 不传 buyer：甲有两张未开票(华锐、晟远)；传 buyer=华锐 全称：只剩华锐那张
//   g2 buyer 筛不到（认不出）：退回全量，同页面；buyer 太短(<4 字)：不筛
//   g3 越界：甲传乙客户的长名——筛不到退回甲自己的全量，没有乙的 TH-G2
//   g4 非字符串 buyer 当没传
// 用法：node lab/d1877_inv_todo_buyer.js     撤修：D1870_REVERT=1
const C = require('./d1870_common'); const { seed, sheet, ok } = C;
const ex = x => Object.assign({ type: 'listx', kind: 'inv_todo' }, x || {});
function seed2() {
  seed();
  const o3 = C.S.orders.find(o => o._id === 'o3'); o3.party = o3.customerName = '太原华锐商贸有限公司';
  C.S.orders.push(Object.assign({}, o3, { _id: 'o4', code: 'TH-G4', party: '大同晟远物流有限公司', customerName: '大同晟远物流有限公司', truck: '晋D44440' }));
  const o2 = C.S.orders.find(o => o._id === 'o2'); o2.party = o2.customerName = '长治宏图建材有限公司';
}
(async () => {
  let r;
  seed2(); r = await sheet('s', ex());
  ok('g1', !r.err && r.txt.indexOf('TH-G3') >= 0 && r.txt.indexOf('TH-G4') >= 0, '不传 buyer：甲两张都在' + (r.err ? '（' + r.err + '）' : ''));
  seed2(); r = await sheet('s', ex({ buyer: '太原华锐商贸有限公司' }));
  ok('g1', !r.err && r.txt.indexOf('TH-G3') >= 0 && r.txt.indexOf('TH-G4') < 0, 'buyer=华锐：只剩 TH-G3');
  seed2(); r = await sheet('s', ex({ buyer: '（太原）华锐商贸' }));
  ok('g1', !r.err && r.txt.indexOf('TH-G3') >= 0 && r.txt.indexOf('TH-G4') < 0, 'buyer 带括号、写短些：照页面规则也筛得到');
  seed2(); r = await sheet('s', ex({ buyer: '完全对不上的公司名' }));
  ok('g2', !r.err && r.txt.indexOf('TH-G3') >= 0 && r.txt.indexOf('TH-G4') >= 0, '筛不到：退回全量，同页面');
  seed2(); r = await sheet('s', ex({ buyer: '华锐' }));
  ok('g2', !r.err && r.txt.indexOf('TH-G3') >= 0 && r.txt.indexOf('TH-G4') >= 0, '不足 4 字：不筛');
  seed2(); r = await sheet('s', ex({ buyer: '长治宏图建材有限公司' }));
  ok('g3', !r.err && r.txt.indexOf('TH-G2') < 0 && r.txt.indexOf('4567') < 0 && r.txt.indexOf('TH-G3') >= 0, '甲传乙客户长名：没有乙的单，不放大');
  for (const bad of [['太原华锐商贸有限公司'], { $ne: '' }, 7, null]) { seed2(); r = await sheet('s', ex({ buyer: bad })); ok('g4', !r.err && r.txt.indexOf('TH-G4') >= 0 && r.txt.indexOf('TH-G2') < 0, '非字符串 buyer=' + JSON.stringify(bad) + '：当没传'); }
  C.done('d1877');
})();
