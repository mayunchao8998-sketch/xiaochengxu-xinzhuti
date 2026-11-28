// -*- coding: utf-8 -*-
// ============ 问143 · 拍照指导价：品类按合并格竖向范围判定，不靠「上一行沿用」 ============
// 10-09／10-14／10-19／10-22 线上指导价缺「螺纹钢 Φ12」，10-14 还多出假的「盘螺 Φ14」。
// 根因：settle parsePriceImage 的 curCat 粘性，品类字只在合并格竖向中间一行，盘螺 12 后紧跟的螺纹 12 行没有「螺纹」字，
// 继承盘螺、key 盘螺|12 已在 seen，整行被静默丢。本演练造与官方表同构的 OCR 文字块验：
//   ① 10-19 同构（盘螺品类字在 3 行块中间、螺纹字在 9 行块中间）：螺纹 Φ12 在、价对、无盘螺 Φ14
//   ② 10-14 同构（偶数行块、品类字落在两行之间）：无假盘螺 Φ14，螺纹 Φ14 价对
//   ③ 顶对齐旧写法（品类字在每组第一行）与行内自带品类字：回归不变
//   ④ 品类字被 OCR 漏掉时：同 key 价不同的行不许静默丢，改归螺纹钢并带 warn；无处可归也带 warn；同价重复才丢
const { load } = require('./load.js');
const settle = load('cloudfunctions/settle/index.js');
const parse = settle.parsePriceImage;

let bad = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log((ok ? '  ✔ ' : '  ✗ ') + name + '  得到 ' + JSON.stringify(got) + (ok ? '' : '  应为 ' + JSON.stringify(want)));
}
const P = 40, H = 20;
// 规格行：{spec, net, mill, cat?}；catCells：[{text, at}]，at 为数据行序号（可 x.5）
function sheet(specRows, catCells, extra) {
  const cells = [];
  cells.push({ text: '2026年10月19日 建投物贸太原建筑钢材工程采购指导价', cx: 300, cy: 20, h: H });
  cells.push({ text: '规格材质', cx: 150, cy: 100, h: H });
  cells.push({ text: '网价', cx: 300, cy: 100, h: H });
  cells.push({ text: '建龙、美锦、晋钢、建邦', cx: 400, cy: 100, h: H });
  cells.push({ text: '长钢', cx: 500, cy: 100, h: H });
  specRows.forEach((r, i) => {
    const cy = 140 + i * P;
    cells.push({ text: String(i + 1), cx: 20, cy: cy, h: H });
    cells.push({ text: r.spec, cx: 150, cy: cy, h: H });
    cells.push({ text: String(r.net), cx: 300, cy: cy, h: H });
    cells.push({ text: String(r.mill), cx: 400, cy: cy, h: H });
    cells.push({ text: String(r.mill + 90), cx: 500, cy: cy, h: H });
    cells.push({ text: '+10', cx: 600, cy: cy, h: H });
    if (r.cat) cells.push({ text: r.cat, cx: 60, cy: cy, h: H });
  });
  (catCells || []).forEach(c => cells.push({ text: c.text, cx: 60, cy: 140 + c.at * P, h: H }));
  (extra || []).forEach(c => cells.push(c));
  return cells;
}
const luo = [[12, 3620, 3245], [14, 3630, 3255], [16, 3600, 3225], [18, 3600, 3225], [20, 3590, 3215], [22, 3590, 3215], [25, 3590, 3215], [28, 3600, 3225], [32, 3620, 3245]];
function rowsA() {   // 10-19 同构：高线 3 行、盘螺 3 行、螺纹 9 行
  const r = [
    { spec: 'Φ6.5', net: 3680, mill: 3310 }, { spec: 'Φ8', net: 3680, mill: 3310 }, { spec: 'Φ10', net: 3690, mill: 3320 },
    { spec: '6-8', net: 3780, mill: 3400 }, { spec: '10', net: 3790, mill: 3410 }, { spec: '12', net: 3800, mill: 3420 }];
  luo.forEach(x => r.push({ spec: x[0] + 'mmHRB400E', net: x[1], mill: x[2] }));
  return r;
}
const get = (res, cat, dia) => res.rows.filter(x => x.category === cat && x.diameter === dia);

console.log('① 10-19 同构表：品类字只在合并格中间一行');
let A = parse(sheet(rowsA(), [{ text: '高线', at: 1 }, { text: '盘螺', at: 4 }, { text: '热轧带肋钢筋（螺纹钢）', at: 10 }]));
eq('螺纹钢 Φ12 在且只有一条', get(A, '螺纹钢', 12).length, 1);
eq('螺纹钢 Φ12 建龙价 3245 网价 3620', [get(A, '螺纹钢', 12)[0].mill, get(A, '螺纹钢', 12)[0].net], [3245, 3620]);
eq('盘螺 Φ12 仍是盘螺价 3420', get(A, '盘螺', 12).map(x => x.mill), [3420]);
eq('螺纹钢 9 个直径齐', A.rows.filter(x => x.category === '螺纹钢').map(x => x.diameter), [12, 14, 16, 18, 20, 22, 25, 28, 32]);
eq('没有盘螺 Φ14', get(A, '盘螺', 14).length, 0);
eq('高线 3 条、盘螺 4 条（6-8 展开成 6、8）', [A.rows.filter(x => x.category === '高线').length, A.rows.filter(x => x.category === '盘螺').length], [3, 4]);
eq('无 warn 行', A.rows.filter(x => x.warn).length, 0);

console.log('② 10-14 同构表：偶数行块、品类字落在两行之间；盘螺没有 14');
const rb = [
  { spec: 'Φ6.5', net: 3600, mill: 3230 }, { spec: 'Φ8', net: 3600, mill: 3230 }, { spec: 'Φ10', net: 3610, mill: 3240 },
  { spec: '6', net: 3700, mill: 3330 }, { spec: '8', net: 3700, mill: 3330 }, { spec: '10', net: 3710, mill: 3340 }, { spec: '12', net: 3720, mill: 3350 }];
luo.slice(0, 8).forEach(x => rb.push({ spec: x[0] + 'mmHRB400E', net: x[1], mill: x[2] }));   // 螺纹 8 行，字在两行之间
let B = parse(sheet(rb, [{ text: '高线', at: 1 }, { text: '盘螺', at: 4.5 }, { text: '螺纹钢', at: 10.5 }]));
eq('没有盘螺 Φ14', get(B, '盘螺', 14).length, 0);
eq('螺纹钢 Φ12 价 3245', get(B, '螺纹钢', 12).map(x => x.mill), [3245]);
eq('螺纹钢 Φ14 价 3255', get(B, '螺纹钢', 14).map(x => x.mill), [3255]);
eq('盘螺 4 条 6/8/10/12', B.rows.filter(x => x.category === '盘螺').map(x => x.diameter), [6, 8, 10, 12]);
eq('螺纹钢 8 条', B.rows.filter(x => x.category === '螺纹钢').length, 8);

console.log('③ 回归：顶对齐旧写法／行内自带品类字');
const rc = [
  { spec: 'Φ8', net: 3680, mill: 3310 }, { spec: 'Φ10', net: 3690, mill: 3320 },
  { spec: '8', net: 3780, mill: 3400 }, { spec: '10', net: 3790, mill: 3410 }, { spec: '12', net: 3800, mill: 3420 },
  { spec: '12mmHRB400E', net: 3620, mill: 3245 }, { spec: '14mmHRB400E', net: 3630, mill: 3255 }, { spec: '16mmHRB400E', net: 3600, mill: 3225 }];
let C = parse(sheet(rc, [{ text: '高线', at: 0 }, { text: '盘螺', at: 2 }, { text: '螺纹钢', at: 5 }]));
eq('顶对齐：分档', C.rows.map(x => x.category + x.diameter), ['高线8', '高线10', '盘螺8', '盘螺10', '盘螺12', '螺纹钢12', '螺纹钢14', '螺纹钢16']);
rc[0].cat = '高线'; rc[2].cat = '盘螺'; rc[5].cat = '螺纹钢';
C = parse(sheet(rc, []));
eq('行内自带：分档', C.rows.map(x => x.category + x.diameter), ['高线8', '高线10', '盘螺8', '盘螺10', '盘螺12', '螺纹钢12', '螺纹钢14', '螺纹钢16']);
C = parse(sheet(rc.map(x => ({ spec: x.spec, net: x.net, mill: x.mill })), []));
eq('完全没有品类字：沿用旧默认螺纹钢', C.rows.every(x => x.category === '螺纹钢'), true);
const noteRow = [{ text: '注：1、以上为太原现金基准价，高线、盘螺过磅，螺纹检尺。', cx: 300, cy: 140 + 12 * P, h: H }];
A = parse(sheet(rowsA(), [{ text: '高线', at: 1 }, { text: '盘螺', at: 4 }, { text: '螺纹钢', at: 10 }], noteRow));
eq('表尾说明里的品类字不当锚点', [get(A, '螺纹钢', 12).length, A.rows.length], [1, 16]);

console.log('④ 品类字被 OCR 漏掉：同 key 价不同不许静默丢');
A = parse(sheet(rowsA(), [{ text: '盘螺', at: 4 }]));   // 螺纹字没识别出来：螺纹块被几何判成盘螺
const w12 = A.rows.filter(x => x.diameter === 12);
eq('Φ12 两条都在（盘螺 + 螺纹钢）', w12.map(x => x.category), ['盘螺', '螺纹钢']);
eq('改归的一条带 warn', !!w12[1].warn, true);
eq('螺纹钢 Φ12 价仍是 3245', w12[1].mill, 3245);
const dup = [{ spec: '8', net: 3700, mill: 3300 }, { spec: '8', net: 3700, mill: 3300 }, { spec: '8', net: 3710, mill: 3310 }];
A = parse(sheet(dup, [{ text: '高线', at: 0 }]));
eq('同价重复丢一条、异价带 warn 留下', A.rows.map(x => x.mill + (x.warn ? 'w' : '')), ['3300', '3310w']);

console.log(bad ? '\n❌ d3796 有 ' + bad + ' 处不对' : '\n✅ d3796 全过');
process.exit(bad ? 1 : 0);
