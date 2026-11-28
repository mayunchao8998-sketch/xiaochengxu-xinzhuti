// d15 · 看板「本月进出」的车数
//
// 2026-08-28：周报改对了，看板照旧印「出库 2 车」——因为车数在云函数里另算了一遍
// （`cars: $.sum(1)`，一单一车）。同一个指标两套算法，改一处必漏一处。
// 现在口径收进 utils/cars.js，这里验的是**真本模块**加**云函数真实返回的数据形状**。
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const { carsOfTruck } = require(path.join(MP, 'utils', 'cars.js'));

// 云函数 group({_id:{mode,truck}}) 回来的形状：一行 = 某车牌在这个方向上跑了几趟
const rows = [
  { _id: { mode: 'in',  truck: '晋M07761D' }, cars: 1,  w: 36.442 },
  { _id: { mode: 'in',  truck: '晋M05027D' }, cars: 3,  w: 107.2  },  // 同一辆车跑了三趟
  { _id: { mode: 'in',  truck: '晋M05370D' }, cars: 2,  w: 71.0   },
  { _id: { mode: 'out', truck: '晋M05377D' }, cars: 1,  w: 36.965 },  // SJTH-001，一车
  { _id: { mode: 'out', truck: '晋M05377D 晋 M06865D' }, cars: 1, w: 73.269 }, // 002，一单两车
];
const pick = k => {
  const rs = rows.filter(x => x._id && x._id.mode === k);
  if (!rs.length) return { cars: 0, w: '0.0' };
  let cars = 0, w = 0;
  rs.forEach(r => { cars += carsOfTruck(r._id.truck) * Number(r.cars || 0); w += Number(r.w || 0); });
  return { cars, w: w.toFixed(1) };
};

let bad = 0;
const chk = (name, got, exp) => {
  const ok = got === exp;
  if (!ok) bad++;
  console.log((ok ? '  ✓ ' : '  ✗ ') + name + '　得 ' + got + ' / 期 ' + exp);
};
chk('出库车次（一单两车要算两车）', pick('out').cars, 3);
chk('入库车次（同一辆车跑三趟算三车）', pick('in').cars, 6);
chk('直发无数据时为 0', pick('direct').cars, 0);
chk('吨数照常汇总', pick('out').w, '110.2');

// 真本里不许再留「一单一车」的老写法
const api = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), 'utf8');
// 关键不在计数函数，在分组键：只按 mode 分组就是一单一车，必须带上车牌。
const grouped = /_id:\s*\{\s*mode:\s*'\$mode',\s*truck:\s*'\$truck'\s*\}/.test(api);
const oldshape = /_id:\s*'\$mode',\s*cars:/.test(api);
if (!grouped) bad++;
if (oldshape) bad++;
console.log((grouped ? '  ✓ ' : '  ✗ ') + '云函数月进出按 mode + 车牌 分组');
console.log((!oldshape ? '  ✓ ' : '  ✗ ') + '没有残留「只按 mode 分组」的老形状');

const stock = fs.readFileSync(path.join(MP, 'pages', 'stock', 'index.js'), 'utf8');
const rep = fs.readFileSync(path.join(MP, 'pages', 'report', 'index.js'), 'utf8');
[['看板用的是公共车数模块', /utils\/cars\.js/.test(stock)],
 ['18号五块周报只取服务端，不恢复旧前端车数计算', /call\('qWeeklyReport'/.test(rep) && !/outCars\+\+|inCars\+\+/.test(rep)],
 ['周报里没有第二份内联算法', !/const carsOf\s*=/.test(rep)]
].forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ✓ ' : '  ✗ ') + n); });


// ★ 2026-09-20 用户看着截图直接定：**删掉「建龙厂库存」**。
// 页面文件**留着不删**（本项目没有 git，删了不可恢复），只从 app.json 去掉注册；
// 它在 utils/motion.js、utils/api.js 里的那两行配置也一并留着 ——
// **留文件就是为了能恢复，把配置抽了等于只留了一半。**
// 这一段钉的是「入口真的没了」，不是「文件没了」。
const wxml = fs.readFileSync(path.join(MP, 'pages', 'stock', 'index.wxml'), 'utf8');
const wxss = fs.readFileSync(path.join(MP, 'pages', 'stock', 'index.wxss'), 'utf8');
const appj = fs.readFileSync(path.join(MP, 'app.json'), 'utf8');
[['看板上没有「建龙厂库存」入口', !/建龙厂库存/.test(wxml)],
 ['goMill 方法也撤了（留着就是一个点不到的死方法）', !/goMill/.test(stock)],
 ['app.json 不再注册 pages/millstock/index', !/pages\/millstock\/index/.test(appj)],
 ['孤儿图标样式 .gicon.gmill 一并清掉（入口没了，这张图没人用）', !/gicon\.gmill/.test(wxss)],
 ['页面文件仍在（没有 git，不许删；随时能改回 app.json 恢复）',
  fs.existsSync(path.join(MP, 'pages', 'millstock', 'index.js'))],
 ['注册页物采描述里不再写「厂库存」', !/厂库存/.test(fs.readFileSync(path.join(MP, 'pages', 'register', 'index.js'), 'utf8'))]
].forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ✓ ' : '  ✗ ') + n); });

console.log(bad ? `d15 不通过：${bad} 项` : 'd15 通过');
process.exit(bad ? 1 : 0);
