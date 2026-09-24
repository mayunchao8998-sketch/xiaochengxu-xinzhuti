// ============ 演练三十三 · 粘司机信息 + 按吨自动分车 ============
// 2026-08-31 用户报两件事：
//   ① 「填了两个司机信息但是显示一个」——粘贴那一步是整个替换 cars，先粘的被后粘的冲掉
//   ② 「要自动分配车辆，按照一车 35 吨左右分配」
// 这条演练用他真实那单（SJTH-202608-007，5 行 70.371 吨）钉死两件事。
const fs = require('fs'), vm = require('vm');
const MP = require('path').resolve(__dirname, '../..') + '/小程序-新主体/miniprogram';
const src = fs.readFileSync(MP + '/pages/planexport/index.js', 'utf8');

// 从真本里抠纯函数出来跑，不另写一份逻辑
function grab(name) {
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) throw new Error('真本里没有 ' + name);
  let d = 0;
  for (let k = src.indexOf('{', i); k < src.length; k++) {
    if (src[k] === '{') d++;
    else if (src[k] === '}') { d--; if (!d) return src.slice(i, k + 1); }
  }
}
function grabConst(name) {
  const m = src.match(new RegExp('^const ' + name + ' = .*?;$', 'm'));
  if (!m) throw new Error('真本里没有 const ' + name);
  return m[0];
}
// 2026-09-18：单车上限改成从 utils/specs.js 取（计划页、提货页统一 40 吨），
// 抽出来的那行里有 require，得给沙箱一个能用的 require
const path2 = require('path');
const ctx = { require: function (id) { return require(path2.resolve(__dirname, '../miniprogram/pages/planexport', id)); } };
vm.createContext(ctx);
vm.runInContext([
  grabConst('PLATE_RE'), grabConst('PHONE_RE'), grabConst('IDNO_RE'), grabConst('IDNO_LOOSE_RE'),
  grabConst('NAME_RE'), grabConst('CHAT_RE'), grabConst('LABEL_RE'), grabConst('CN'), grabConst('TRUCK_CAP'),
  grab('parseDriverList'), grab('blankCar'), grab('renumberCars'), grab('packCars'), grab('carStat'), grab('reflow')
].join('\n'), ctx);

let bad = 0;
function ok(c, m) { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; }
function eq(m, got, want) { ok(JSON.stringify(got) === JSON.stringify(want), m + '  ' + JSON.stringify(got)); }

console.log('\n══ ① 一辆一辆粘：后粘的不许冲掉先粘的 ══');
// 库管的真实操作：先问到车一，粘一次；过一会问到车二，再粘一次
const p1 = ctx.parseDriverList('晋L73684\n裴学武\n13850000008\n142622199001010513');
const p2 = ctx.parseDriverList('晋MW1878\n13850000001\n王大为\n14.5\n36吨\n14273119810119241');
eq('第一次粘出 1 辆', p1.length, 1);
eq('第二次粘出 1 辆', p2.length, 1);
// 真本 onPaste 里的合并规则：同车牌补齐，新车牌追加
const merged = p1.slice();
p2.forEach(function (g) {
  const hit = merged.filter(function (c) { return c.truck && c.truck === g.truck; })[0];
  if (hit) ['driver','driverPhone','driverIdNo'].forEach(function (f) { if (g[f]) hit[f] = g[f]; });
  else merged.push(Object.assign(ctx.blankCar(), g));
});
eq('合并后是 2 辆，不是 1 辆', merged.length, 2);
eq('车一还在', merged[0].truck, '晋L73684');
eq('车二也在', merged[1].truck, '晋MW1878');
ok(merged[1].driver === '王大为' && merged[1].driverPhone === '13850000001', '车二的姓名电话都认上了');
eq('17 位证件号照样收下（不再静默丢）', merged[1].driverIdNo, '14273119810119241');
eq('「14.5」「36吨」这类不是司机信息的，不许混进来', merged.length, 2);

console.log('\n══ ② 同一辆车分两次粘，只算一辆 ══');
const again = ctx.parseDriverList('晋L73684\n13850000008');
eq('同车牌不新增一辆', again[0].truck, '晋L73684');

console.log('\n══ ③ 按 36 吨装车：SJTH-202608-007 真实那单 ══');
const rows = [
  { spec: 'Φ12×12000', planW: 9.376 },
  { spec: 'Φ14×12000', planW: 7.404 },
  { spec: 'Φ16×12000', planW: 24.65 },
  { spec: 'Φ18×12000', planW: 26.4  },
  { spec: 'Φ25×12000', planW: 2.541 }
];
const r = ctx.reflow(merged, rows);
const loads = r.cars.map(function (c) { return Number(c.loadW); });
console.log('   分车结果：' + r.cars.map(function (c, i) {
  return c.chip + ' ' + c.loadW + ' 吨(' + c.loadN + ' 行)';
}).join('　'));
eq('分成 2 辆', r.cars.length, 2);
ok(Math.abs(loads[0] + loads[1] - 70.371) < 0.0005, '两车合计还是 70.371 吨，一吨没丢');
ok(Math.max.apply(null, loads) <= 36.0005, '最重那辆没超 36 吨上限：' + Math.max.apply(null, loads));
ok(Math.max.apply(null, loads) <= 35.777, '拿到的是最优解 35.776，不是贪心的 36.345');
ok(Math.abs(loads[0] - loads[1]) < 1.2, '两车差距 ' + Math.abs(loads[0]-loads[1]).toFixed(3) + ' 吨，够匀');
eq('每一行都归了车', r.rows.filter(function (x) { return x.car === 0 || x.car === 1; }).length, 5);

console.log('\n══ ④ 贪心在这单上确实不够用（所以才穷举）══');
function lpt(w, k) {
  const idx = w.map(function (x, i) { return i; }).sort(function (a, b) { return w[b] - w[a]; });
  const load = new Array(k).fill(0);
  idx.forEach(function (i) { let m = 0; for (let j = 1; j < k; j++) if (load[j] < load[m]) m = j; load[m] += w[i]; });
  return Math.max.apply(null, load);
}
const W = rows.map(function (x) { return x.planW; });
const g = lpt(W, 2);
ok(g > 36, '贪心最重一辆 ' + g.toFixed(3) + ' 吨，超上限；穷举 ' + Math.max.apply(null, loads).toFixed(3) + ' 吨，不超');

console.log('\n══ ⑤ 车不够就自动补车位，绝不硬塞 ══');
const big = [{ spec: 'A', planW: 30 }, { spec: 'B', planW: 30 }, { spec: 'C', planW: 30 }];
const r2 = ctx.reflow([Object.assign(ctx.blankCar(), { truck: '晋A11111' })], big);
eq('90 吨只给了一辆车 → 自动补到 3 辆', r2.cars.length, 3);
ok(r2.cars.every(function (c) { return Number(c.loadW) <= 36.0005; }), '补完每辆都不超上限');
ok(!r2.cars[1].truck && !r2.cars[2].truck, '补出来的是空车位，等库管填司机');

console.log('\n══ ⑥-0 单车上限 40 吨的四个边界（马超 2026-09-18 定：计划页、提货页都按 40）══');
[[36, false], [39.9, false], [40, false], [40.1, true]].forEach(function (pair) {
  const w = pair[0], shouldWarn = pair[1];
  const r0 = ctx.reflow([], [{ spec: 'Φ16×9000', planW: w }]);
  const warned = r0.cars.some(function (c) { return c.over || c.lone; });
  ok(warned === shouldWarn, w + ' 吨 → ' + (shouldWarn ? '报超载' : '不报超载') + '（实际' + (warned ? '报了' : '没报') + '）');
});

console.log('\n══ ⑥ 单行自己就超上限：标出来，不静默 ══');
// 2026-09-18 单车上限从 36 改成 40，这条要用比 40 还重的一行才算「挪不动」
const huge = [{ spec: 'X', planW: 44 }, { spec: 'Y', planW: 5 }];
const r3 = ctx.reflow([], huge);
// 单行超上限跟「分车没分好」不是一回事：挪不动，只能确认车辆载重够或按件拆。
// 8-27 那单 Φ32 一行 37.485 吨是真发生过的，不能一律喊「超载」把合法装载报成错。
ok(r3.cars.some(function (c) { return c.lone; }), '单行超上限被标成 lone（挪不动那一类）');
ok(!r3.cars.some(function (c) { return c.over; }), '没误报成「分车没分好」那一类');

console.log('\n══ ⑦ 证件号位数不对要标出来 ══');
const st = ctx.carStat([{ truck: '晋A1', driverIdNo: '14273119810119241' },
                        { truck: '晋A2', driverIdNo: '142622199001010513' }], []);
ok(st[0].idBad === true, '17 位的被标记');
ok(st[1].idBad === false, '18 位的不误报');

console.log('\n══ ⑧ 分完车，四样信息要逐行跟着车走 ══');
// 提货申请单上车号/司机/电话/证件号是**每一行**都要印的。
// 三行归车二，这三行就都得印车二那一套——这是真本 confirmExport 里的映射规则。
const CARS = ctx.carStat(ctx.renumberCars([
  Object.assign(ctx.blankCar(), { truck: '晋L73684', driver: '裴学武', driverPhone: '13850000008', driverIdNo: '142622199001010513' }),
  Object.assign(ctx.blankCar(), { truck: '晋MW1878', driver: '王大为', driverPhone: '13850000001', driverIdNo: '142731199001012414' })
]), r.rows);
const outRows = r.rows.map(function (x) {
  const c = CARS[Math.min(Number(x.car || 0), CARS.length - 1)] || {};
  return { truck: c.truck, driver: c.driver, driverPhone: c.driverPhone, driverIdNo: c.driverIdNo };
});
outRows.forEach(function (o, i) {
  console.log('   行' + (i + 1) + ' ' + rows[i].spec + '  ' +
              [o.truck, o.driver, o.driverPhone, o.driverIdNo].join(' / '));
});
ok(outRows.every(function (o) { return o.truck && o.driver && o.driverPhone && o.driverIdNo; }),
   '五行的四样信息一个都不空');
const byCar = {};
r.rows.forEach(function (x, i) { (byCar[x.car] = byCar[x.car] || []).push(outRows[i]); });
ok(Object.keys(byCar).every(function (k) {
  const g = byCar[k];
  return g.every(function (o) { return JSON.stringify(o) === JSON.stringify(g[0]); });
}), '同一辆车的几行，四样信息完全一致');
eq('车二那三行印的是王大为',
   byCar[1].map(function (o) { return o.driver; }), ['王大为','王大为','王大为']);

console.log('\n══ ⑨ 证件号进了必填，位数不对要拦一道 ══');
const src2 = require('fs').readFileSync(MP + '/pages/planexport/index.js', 'utf8');
ok(/if \(!c\.driverIdNo\) m\.push\('证件号'\)/.test(src2), '导出前校验里有「证件号」这一项');
ok(/badId/.test(src2) && /仍要导出/.test(src2), '位数不对时弹确认，不是硬拦也不是放行');


// 2026-09-18：**文案里的上限也不许写字面量**。逻辑按 40 吨放行、wxml 里还写着「超过 36 吨」，
// 库管装 37 吨时系统允许、页面却说他超了——他会回去改数字。grep「走常量」搜不到这一类，
// 只有把 wxml 也搜一遍才抓得到。
(function () {
  const fs = require('fs'), path = require('path');
  const dir = path.join(__dirname, '..', 'miniprogram', 'pages');
  const bad = [];
  fs.readdirSync(dir).forEach(function (d) {
    const p = path.join(dir, d, 'index.wxml');
    if (!fs.existsSync(p)) return;
    fs.readFileSync(p, 'utf8').split('\n').forEach(function (line, i) {
      if (/<!--/.test(line)) return;                       // 注释里解释历史，不算
      if (/(超过?|每车|上限)[^<>\n]{0,6}\d{2}\s*吨/.test(line)) bad.push(d + '/index.wxml:' + (i + 1) + '　' + line.trim().slice(0, 60));
    });
  });
  ok(bad.length === 0, '界面文案里的单车上限都取常量，没有写死的吨数' + (bad.length ? '：\n     ' + bad.join('\n     ') : ''));

  // 2026-09-18 审核：把守卫扩到别的"逻辑走常量、文案却写死"的坑——
  // 写死的月份/日期、写死的额度数字，过了那个点或改了那个数，文案就变成错话，grep「走常量」搜不到。
  // 只查界面 wxml（服务端 FROZEN_MSG 那种固定历史分界是有意写死的，不在此列）。
  const bad2 = [];
  fs.readdirSync(dir).forEach(function (d) {
    const p = path.join(dir, d, 'index.wxml');
    if (!fs.existsSync(p)) return;
    fs.readFileSync(p, 'utf8').split('\n').forEach(function (line, i) {
      if (/<!--/.test(line) || /placeholder|如\s|例如|示例|SFN|SJTH|RK|JH-/.test(line)) return;  // 注释、占位示例不算
      // 写死的具体月/日（「9 月 18 日」这种出现在正文里的），排除 {{}} 动态和 rpx 尺寸
      const t = line.replace(/\{\{[^}]*\}\}/g, '');
      if (/\d{1,2}\s*月\s*\d{1,2}\s*日/.test(t)) bad2.push(d + '/index.wxml:' + (i + 1) + '　写死日期　' + line.trim().slice(0, 50));
    });
  });
  ok(bad2.length === 0, '界面文案里没有写死的月/日（会随时间变成错话）' + (bad2.length ? '：\n     ' + bad2.join('\n     ') : ''));
})();

console.log(bad ? ('\n❌ d33 不通过：' + bad + ' 项') : '\n✅ d33 全过');
process.exit(bad ? 1 : 0);
