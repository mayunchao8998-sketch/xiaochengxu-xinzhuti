// d2192 N16 服务端明细行：暂估入库一单一行、结算没核一批一行、在库货值按规格；缺字段不编、条数封顶、反证
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0, n = 0;
const ok = (name, c) => { n++; if (!c) { console.log('✗ ' + name); bad++; } };
const wr = rd('cloudfunctions/api/weeklyreport.js');
const m = { exports: {} };
const mod = require('../cloudfunctions/api/weeklyreport.js');
ok('weeklyreport 可加载', !!mod);
ok('暂估瓶颈带 rows', /code: 'ESTIMATE_NOT_SETTLED'[^\n]*rows: estRowsOf\(/.test(wr));
ok('结算没核瓶颈带 rows', /code: 'SALE_SETTLEMENT_PENDING'[^\n]*rows: unsettledRowsOf\(/.test(wr));
ok('明细行封顶 ROWS_MAX', /const ROWS_MAX = \d+/.test(wr) && /out\.length >= ROWS_MAX/.test(wr));
// 求值两个纯函数
const a = wr.indexOf('const ROWS_MAX'), b = wr.indexOf('function unsettledRowsOf');
const e2 = wr.indexOf('\n}\n', b) + 3;
const { estRowsOf, unsettledRowsOf } = new Function('toCents', wr.slice(a, e2) + '\nreturn { estRowsOf, unsettledRowsOf };')(v => { const x = Number(v); return Number.isFinite(x) ? Math.round(x * 100) : null; });
const er = estRowsOf([{ src: { _id: 'o1' }, code: 'RK-1008-2', date: '2026-10-08', spec: '螺纹 25', milli: 12300, costFen: 4698600 }, { src: { _id: 'o2' }, code: 'RK-1005-3', date: '2026-10-05', spec: '盘螺 8', milli: 5600, costFen: null }]);
ok('暂估行：单号、日期、规格、吨原样', er[0].code === 'RK-1008-2' && er[0].date === '2026-10-08' && er[0].spec === '螺纹 25' && er[0].quantityMilli === 12300 && er[0].id === 'o1');
ok('暂估价＝成本÷吨（元/吨按分计）', er[0].priceFenPerTon === Math.round(4698600 * 1000 / 12300));
ok('没价就没 priceFenPerTon，不编', !('priceFenPerTon' in er[1]));
const ur = unsettledRowsOf([{ _id: 'u1', code: '0905', date: '2026-10-12', items: [{ spec: '螺纹 25', weight: 40.2, saleAmount: 154000 }] }, { _id: 'u2', code: '0922', date: '2026-10-13', items: [{ spec: '螺纹 25', weight: 28.7 }] }]);
ok('结算行：吨来自 weight×1000', ur[0].quantityMilli === 40200 && ur[0].code === '0905' && ur[0].date === '2026-10-12');
ok('金额只在每行都有时给', ur[0].saleFen === 15400000 && !('saleFen' in ur[1]));
ok('封顶', estRowsOf(Array.from({ length: 200 }, (_, i) => ({ src: { _id: 'x' + i }, code: 'c' + i, date: '2026-10-01', spec: 's', milli: 1000, costFen: 100000 }))).length === 60);
ok('在库货值按规格 specs＋规格差额', /specs: specsRows/.test(wr) && /invComparison\.specs = inv\.specs\.map/.test(wr) && /Array\.isArray\(prev\.specs\)/.test(wr));
// 反证
ok('反证：去掉 rows → 检查失败', !/rows: estRowsOf\(/.test(wr.rg('rows: estRowsOf(', 'rowz: estRowsOf(')));
ok('反证：封顶去掉 → 200 行不再是 60', (() => { const f = new Function('toCents', wr.slice(a, e2).rg('out.length >= ROWS_MAX || ', '') + '\nreturn estRowsOf;')(v => v); return f(Array.from({ length: 200 }, (_, i) => ({ src: { _id: 'x' + i }, code: 'c', date: 'd', spec: 's', milli: 1000, costFen: 1 }))).length !== 60; })());
ok('反证：没价也给价 → 检查失败', (() => { const f = new Function('toCents', wr.slice(a, e2).rg('Number.isFinite(l.costFen) && l.costFen > 0', 'true') + '\nreturn estRowsOf;')(v => v); return 'priceFenPerTon' in f([{ src: { _id: 'o' }, code: 'c', date: 'd', spec: 's', milli: 1000, costFen: null }])[0]; })());
console.log(bad ? '失败 ' + bad : '全部通过 ' + n);
process.exit(bad ? 1 : 0);
