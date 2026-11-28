// -*- coding: utf-8 -*-
// d6530 问875：经营报告半屏「结算没核／暂估入库」逐单、「成本层」逐层改成一块一项（预览 问875-①②③）
// ①多批次一行一个全列；②小数位（吨 3、万元 3、元/吨 2 位千分位、毛利带正负号、无数写 —）；③按客户（745）、按人（758）输出与改前逐字一致（反证），共用 .dtc 样式一字未动
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0, n = 0;
const ok = (name, c) => { n++; if (!c) { console.log('✗ ' + name); bad++; } };
const js = rd('miniprogram/pages/report/index.js'), wx = rd('miniprogram/pages/report/index.wxml'), ss = rd('miniprogram/pages/report/index.wxss');
const loadPage = src => {
  let pg = null, routes = [];
  const req = p => {
    if (p === '../../utils/route.js') return { open: o => routes.push(o), saveCtx() {} };
    if (p === '../../utils/reportjump.js') return { start: () => true, canJump: () => true, openInventory() {}, take: () => null, setOf: () => ({}), GONE: '' };
    if (p === '../../utils/api.js') return { call: async () => ({}), modal() {} };
    if (p === '../../utils/go.js') return { go() {}, goTab() {} };
    try { return require(path.join(root, 'miniprogram/pages/report', p)); } catch (e) { return {}; }
  };
  new Function('Page', 'wx', 'require', 'getApp', src)(o => { pg = o; }, { getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {}, cloud: {}, getSystemInfoSync: () => ({}) }, req, () => ({ globalData: {} }));
  pg.data = Object.assign({}, pg.data);
  pg.setData = o => Object.assign(pg.data, o);
  return { pg, routes };
};
const { pg, routes } = loadPage(js);
const cellsOf = b => b.cells.map(c => c.k + '=' + c.v).join('|');

// ① 结算没核：多批次逐个全列
pg._r = { bottlenecks: [{ code: 'SALE_SETTLEMENT_PENDING', count: 2, ref: { ids: ['s1', 's2'], total: 2 }, rows: [
  { id: 's1', date: '2026-11-10', spec: 'Φ20×12米', quantityMilli: 22671, saleFen: 43180000, batches: ['RK20261031-002', 'RK20261031-007', 'RK20261031-011'] },
  { id: 's2', date: '2026-11-09', spec: 'Φ25×12米', quantityMilli: 5000, batches: [] }] }] };
pg.data.kind = 'week';
pg.stuckTap({ currentTarget: { dataset: { k: 'settle' } } });
let b = pg.data.dt.blocks;
ok('①一单一块', Array.isArray(b) && b.length === 2);
ok('①多批次一行一个、全列出，不用「、」串', b[0].heads.join('|') === 'RK20261031-002|RK20261031-007|RK20261031-011' && !b[0].heads.some(h => /、/.test(h)));
ok('①取不到批次写 —', b[1].heads.join() === '—');
ok('①四格标签：出库日／规格／吨／金额（万元），单位在标签里', b[0].cells.map(c => c.k).join() === '出库日,规格,吨数（吨）,金额（万元）');
ok('①数：吨 3 位、万元 3 位且值里不带「万」', cellsOf(b[0]) === '出库日=11-10|规格=Φ20×12米|吨数（吨）=22.671|金额（万元）=43.180', cellsOf(b[0]));
ok('①没金额写 —，不编', b[1].cells[3].v === '—');
ok('①日期、规格靠左，吨、金额靠右', b[0].cells.map(c => c.l ? 'L' : 'R').join('') === 'LLRR');
ok('①整块可点进单据', b[0].id === 's1');
pg.dtRow({ currentTarget: { dataset: { id: b[0].id } } });
ok('①点块进该单据', routes.length === 1 && routes[0].bizId === 's1');

// ② 暂估入库
pg._r = { bottlenecks: [{ code: 'ESTIMATE_NOT_SETTLED', quantityMilli: 22671, ref: { ids: ['e1', 'e2'], total: 2 }, rows: [
  { id: 'e1', code: 'RK20261030-004', date: '2026-10-30', spec: 'Φ20×12米', quantityMilli: 22671, priceFenPerTon: 398000 },
  { id: 'e2', code: 'RK20261030-005', date: '2026-10-30', spec: 'Φ25×12米', quantityMilli: 1000 }] }] };
pg.stuckTap({ currentTarget: { dataset: { k: 'est' } } });
b = pg.data.dt.blocks;
ok('②首行是单号、一单一块', b.length === 2 && b[0].heads.join() === 'RK20261030-004');
ok('②四格标签：入库日／规格／吨／暂估价（元/吨）', b[0].cells.map(c => c.k).join() === '入库日,规格,吨数（吨）,暂估价（元/吨）');
ok('②数：吨 3 位、暂估价 2 位千分位', cellsOf(b[0]) === '入库日=10-30|规格=Φ20×12米|吨数（吨）=22.671|暂估价（元/吨）=3,980.00', cellsOf(b[0]));
ok('②没价写 —', b[1].cells[3].v === '—');

// ③ 成本层
const L = (o) => Object.assign({ inDate: '2026-10-31', outDate: '2026-11-10', inId: 'IN1', quantityMilli: 22671, cogsFen: 22671 * 368700 / 1000, saleFen: 22671 * 398000 / 1000, grossFen: 22671 * 29300 / 1000 }, o);
pg._r = { specs: [{ specKey: 'Φ20×12米', quantityMilli: 50000, saleFen: 1, cogsFen: 1, grossFen: 1, details: [
  L({}), L({ inDate: '2026-10-22', outDate: '2026-11-03', inId: '', quantityMilli: 18400, cogsFen: 18400 * 370250 / 1000, saleFen: 18400 * 398000 / 1000, grossFen: 18400 * 27750 / 1000, estimated: true }),
  { inDate: '2026-08-15', outDate: '2026-10-30', inId: 'IN3', quantityMilli: 0 }] }] };
pg.dtOpen({ currentTarget: { dataset: { k: 'spec', i: 0 } } });
b = pg.data.dt.blocks;
ok('③一层一块', Array.isArray(b) && b.length === 3);
ok('③首行「入库日 → 出库日」整串在一行（不再逐字折行）', b[0].heads.length === 1 && b[0].heads[0] === '10-31 → 11-10');
ok('③四格齐全：吨／进价（元/吨）／售价（元/吨）／每吨毛利（元）', b.every(x => x.cells.map(c => c.k).join() === '吨,进价（元/吨）,售价（元/吨）,每吨毛利（元）'));
ok('③小数位：吨 3 位，元 2 位千分位，毛利带正号', cellsOf(b[0]) === '吨=22.671|进价（元/吨）=3,687.00|售价（元/吨）=3,980.00|每吨毛利（元）=+293.00', cellsOf(b[0]));
ok('③估价的层加「估」，实价的层不加', b[1].est === true && b[0].est === false);
ok('③估价层 2 位小数', cellsOf(b[1]) === '吨=18.400|进价（元/吨）=3,702.50|售价（元/吨）=3,980.00|每吨毛利（元）=+277.50', cellsOf(b[1]));
ok('③没数写 —', cellsOf(b[2]) === '吨=0.000|进价（元/吨）=—|售价（元/吨）=—|每吨毛利（元）=—', cellsOf(b[2]));
ok('③吨靠左，三个价靠右', b[0].cells.map(c => c.l ? 'L' : 'R').join('') === 'LRRR');
ok('③有入库单号的层可点（右端 › 不是摆设），没有的不画 ›', b[0].id === 'IN1' && b[1].id === '');

// 页面：新结构另起类名，旧表保留
ok('wxml：blocks 走新类名 dbs/dbk，旧 .dtt 表仅在没有 blocks 时用', /wx:if="\{\{dtFold && dt\.blocks\}\}"/.test(wx) && /class="dtt" wx:if="\{\{dtFold && !dt\.blocks\}\}"/.test(wx));
ok('wxml：块的首行批次逐个 wx:for、右端 ›', /wx:for="\{\{item\.heads\}\}"/.test(wx) && /class="dbz"/.test(wx));
ok('wxss：共用 .dtc 规则一字未动（非首列固定 200rpx）', /\.dtc\{\s*flex:1;\s*font-size:var\(--fs-2\);\s*padding-right:8rpx;\s*word-break:break-all;\s*white-space:pre-line;\s*\}/.test(ss) && /\.dtc:not\(:first-child\)\{\s*text-align:right;\s*flex:none;\s*width:200rpx;\s*\}/.test(ss));
ok('wxss：块热区、字号走规矩（首行 fs-3 粗、标签 fs-1、数 fs-3）', /\.dbt\{[^}]*font-size:var\(--fs-3\);\s*font-weight:600/.test(ss) && /\.dbl\{[^}]*var\(--fs-1\)/.test(ss) && /\.dbv\{[^}]*var\(--fs-3\)/.test(ss));
ok('wxss：块内没有说明灰字类、没有「·」', !/·/.test((ss.match(/\.db[a-z]+\{[^}]*\}/g) || []).join('')));

// ④按客户（745）、⑤按人（758）：输出与改前逐字一致（改前值取自 370268a7f 实跑）
pg._r = { managers: [{ managerRef: 'm1', managerName: '甲经理', quantityMilli: 30000, grossFen: 700000, customers: [{ customerName: '甲客户有限公司', quantityMilli: 20000, grossFen: 500000 }, { customerName: '乙客户', quantityMilli: 10000, grossFen: -120000 }] }] };
const mg = pg.dtMgr('m1');
ok('④按客户：表头与行逐字一致，且没有 blocks', JSON.stringify(mg.foldHead) === '["客户","出库（吨）","毛利（元）"]' && JSON.stringify(mg.fold) === '[["甲客户有限公司","20.000","5,000.00"],["乙客户","10.000","−1,200.00"]]' && !('blocks' in mg));
pg.data.who = [{ name: '业务经理', n: 3, wMilli: 12300, hours: 5 }, { name: '财务', n: 2, wMilli: 4000, hours: 30 }];
const wh = pg.dtWho('业务经理');
ok('⑤按人：表头与行逐字一致，且没有 blocks', JSON.stringify(wh.foldHead) === '["谁","单数（单）","吨数（吨）","最久（小时）"]' && JSON.stringify(wh.fold) === '[["业务经理","3","12.300","5"],["财务","2","4.000","30"],["合计","5","16.300",""]]' && !('blocks' in wh));
ok('④⑤仍走旧表（dt.blocks 缺省）', mg.blocks === undefined && wh.blocks === undefined);

// 反证：把块去掉，上面的块检查必须红
const noBlk = js.replace(/blocks: rows\.map/, 'blocksX: rows.map').replace(/blocks: det\.map/, 'blocksX: det.map');
const q = loadPage(noBlk); q.pg._r = { specs: pg._r.specs || [] };
ok('反证：去掉 blocks 实现 → 看不到 blocks（检查应能变红）', (() => { q.pg._r = { bottlenecks: [{ code: 'ESTIMATE_NOT_SETTLED', ref: { ids: ['e1'], total: 1 }, rows: [{ id: 'e1', code: 'X', date: '2026-10-30', spec: 'Φ20×12米', quantityMilli: 1000 }] }] }; q.pg.data.kind = 'week'; q.pg.stuckTap({ currentTarget: { dataset: { k: 'est' } } }); return q.pg.data.dt.blocks === undefined; })());
console.log(bad ? '✗ d6530 共 ' + bad + ' 项不过（' + n + ' 项）' : '✓ d6530 问875 逐单／成本层一块一项：' + n + ' 项全过');
process.exit(bad ? 1 : 0);
