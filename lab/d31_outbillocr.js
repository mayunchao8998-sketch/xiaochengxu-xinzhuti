// ============ 演练三十一 · 库房出库单：识别行 + 填写行 ============
// 2026-08-31 用户传了张实物出库单，两件事同时坏：
//   ① 服务端一行都没认出来 —— 单上定尺印的是 Φ12*90000（五个零，模板多打一位）
//   ② 就算认出来也没处填 —— 详情页那张卡的规格行永远是空的
//      （buildWbRows 取的是 o.items，而 o 是页面自拼的展示对象，压根没这个字段）
// 这条演练把两头都钉死：解析器认得出各种读法，前端确实有行可填。
const fs = require('fs');
const MP = require('path').resolve(__dirname, '../..') + '/小程序-新主体/miniprogram';
const CF = require('path').resolve(__dirname, '../..') + '/小程序-新主体/cloudfunctions';

let bad = 0;
function ok(c, m) { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; }

// 只认设备真本：从 settle/index.js 里把纯函数抠出来跑，不另写一份逻辑
const src = fs.readFileSync(CF + '/settle/index.js', 'utf8');
function grab(name) {
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) throw new Error('真本里没找到 ' + name);
  let d = 0;
  for (let k = src.indexOf('{', i); k < src.length; k++) {
    if (src[k] === '{') d++;
    else if (src[k] === '}') { d--; if (!d) return src.slice(i, k + 1); }
  }
}
eval(grab('normOutSpec') + '\n' + grab('halfWidth') + '\n' + grab('outBillRows'));

console.log('\n══ ① 那张实物单的几种读法，都得认出来 ══');
[
  ['单上原样（五个零 + 星号）', ['螺纹钢 Φ12*90000 2 5.194', '螺纹钢 Φ14*90000 11 28.633', '合计 13 33.827'],
   [['Φ12×9000', 2, 5.194], ['Φ14×9000', 11, 28.633]]],
  ['Φ 认成西里尔 Ф', ['螺纹钢 Ф12*90000 2 5.194'], [['Φ12×9000', 2, 5.194]]],
  ['Φ 整个认丢', ['螺纹钢 12*90000 2 5.194'], [['Φ12×9000', 2, 5.194]]],
  ['Φ 认成别的字', ['螺纹钢 中12*90000 2 5.194'], [['Φ12×9000', 2, 5.194]]],
  // SJTH-202608-002 那张实物单打的是 Φ32*120000，六个零。
  // 只认 5 位数字时正则只吃掉「12000」，剩一个 0 混进数字列，
  // 「15 件 37.485 吨」被读成「0 件 15 吨」——不报错、数字看着合理，货凭空少 22 吨。
  ['六个零 Φ32*120000', ['螺纹钢 Φ32*120000 15 37.485'], [['Φ32×12000', 15, 37.485]]],
  ['六个零 + Φ 认丢', ['螺纹钢 32*120000 15 37.485'], [['Φ32×12000', 15, 37.485]]]
].forEach(function (c) {
  const rows = outBillRows(c[1].map(normOutSpec).map(halfWidth));
  const got = JSON.stringify(rows.map(function (r) { return [r.spec, r.pieces, r.weight]; }));
  ok(got === JSON.stringify(c[2]), c[0] + '：' + got);
});

console.log('\n══ ② 本来就对的写法，一个都不许被「纠」坏 ══');
[
  ['正常 12 米', ['螺纹钢 Φ32*12000 15 37.485'], [['Φ32×12000', 15, 37.485]]],
  ['正常 9 米', ['螺纹钢 Φ20*9000 8 19.472'], [['Φ20×9000', 8, 19.472]]],
  ['米制旧写法', ['HRB400E/Φ28/12 14 35.784'], [['Φ28×12000', 14, 35.784]]],
  ['盘螺没有定尺', ['盘螺 Φ8 6 12.340'], [['盘螺Φ8', 6, 12.34]]]
].forEach(function (c) {
  const rows = outBillRows(c[1].map(normOutSpec).map(halfWidth));
  const got = JSON.stringify(rows.map(function (r) { return [r.spec, r.pieces, r.weight]; }));
  ok(got === JSON.stringify(c[2]), c[0] + '：' + got);
});

console.log('\n══ ③ 合计行不许被当成一条明细 ══');
ok(outBillRows(['合计 13 33.827'].map(normOutSpec)).length === 0, '合计行跳过了');

console.log('\n══ ④ 详情页那张卡确实有行可填（扫真本）══');
const dj = fs.readFileSync(MP + '/pages/detail/index.js', 'utf8');
ok(/this\._items\s*=/.test(dj), '_items 有赋值，不是永远 undefined');
ok(!/buildWbRows\(\s*\(this\.data\.o\s*&&\s*this\.data\.o\.items\)/.test(dj),
   '不再从 o.items 取明细（o 是展示对象，没有这个字段）');
ok(/let items = this\._items \|\| \[\]/.test(dj) && /buildWbRows\(items\)/.test(dj), 'buildWbRows 喂的是 _items（多车单按本车筛过之后）');

console.log('\n══ ⑤ 卡片入口不跟着 wbRequired 戳走（老单也要能补传）══');
const dw = fs.readFileSync(MP + '/pages/detail/index.wxml', 'utf8');
ok(!/o\.isSale\s*&&\s*o\.wbRequired/.test(dw), '卡片条件里没有 wbRequired');
ok(!/canUploadWb\s*&&\s*!o\.saleSettled/.test(dw), '已结算不再直接藏掉按钮');

console.log(bad ? ('\n❌ d31 不通过：' + bad + ' 项') : '\n✅ d31 全过');
process.exit(bad ? 1 : 0);
