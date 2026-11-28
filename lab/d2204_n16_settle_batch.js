// d2204 N16 结算没核「批次」列：显示这张出库单按先进先出吃掉的入库层单号；吃不到（直发等）显示「—」，不编。反证：撤掉取层，检查变红
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0, n = 0;
const ok = (name, c) => { n++; if (!c) { console.log('✗ ' + name); bad++; } };
const wr = rd('cloudfunctions/api/weeklyreport.js'), js = rd('miniprogram/pages/report/index.js');
const a = wr.indexOf('const ROWS_MAX'), b = wr.indexOf('function unsettledRowsOf'), e2 = wr.indexOf('\n}\n', b) + 3;
const mk = src => new Function('toCents', src + '\nreturn unsettledRowsOf;')(v => { const x = Number(v); return Number.isFinite(x) ? Math.round(x * 100) : null; });
const R = { layers: [{ id: 'L1', code: 'RK-0905' }, { id: 'L2', code: 'RK-0912' }, { id: 'L3', code: 'RK-0920' }, { id: 'L4', code: 'RK-0921' }],
  outs: [{ src: { _id: 'u1' }, allocs: [{ lot: 'L1' }, { lot: 'L2' }, { lot: 'L1' }] }, { src: { _id: 'u3' }, allocs: [{ lot: null, kind: 'UNMATCHED' }] }, { src: { _id: 'u4' }, allocs: [{ lot: 'L1' }, { lot: 'L2' }, { lot: 'L3' }, { lot: 'L4' }] }] };
const ords = [{ _id: 'u1', code: '0905', date: '2026-10-12', items: [{ spec: '螺纹 25', weight: 40.2 }] }, { _id: 'u2', code: '0922', date: '2026-10-13', items: [{ spec: '螺纹 25', weight: 28.7 }] }, { _id: 'u3', code: '0923', date: '2026-10-13', items: [{ spec: '螺纹 25', weight: 1 }] }, { _id: 'u4', code: '0924', date: '2026-10-13', items: [{ spec: '螺纹 25', weight: 9 }] }];
const run = src => mk(src)(ords, R);
const r = run(wr.slice(a, e2));
ok('吃到两层：去重后按先后给层单号', JSON.stringify(r[0].batches) === '["RK-0905","RK-0912"]');
ok('没吃到层（不在 FIFO 事件里）：不带 batches', !('batches' in r[1]));
ok('只有 UNMATCHED：不带 batches', !('batches' in r[2]));
ok('超过 3 层封顶 3 个', r[3].batches.length === 3);
ok('不带 R 也不崩、不编', !('batches' in mk(wr.slice(a, e2))(ords, null)[0]));
// 客户端
const loadPage = src => { let pg = null; new Function('Page', 'wx', 'require', 'getApp', src)(o => { pg = o; }, { getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {}, cloud: {}, getSystemInfoSync: () => ({}) }, p => { try { return require(path.join(root, 'miniprogram/pages/report', p)); } catch (e) { return {}; } }, () => ({ globalData: {} })); pg.data = Object.assign({}, pg.data); pg.setData = o => Object.assign(pg.data, o); return pg; };
const pg = loadPage(js);
pg._r = { bottlenecks: [{ code: 'SALE_SETTLEMENT_PENDING', count: 2, ref: { ids: ['u1', 'u2'], total: 2 }, rows: [{ id: 'u1', code: '0905', date: '2026-10-12', spec: '螺纹 25', quantityMilli: 40200, batches: ['RK-0905', 'RK-0912'] }, { id: 'u2', code: '0922', date: '2026-10-13', spec: '螺纹 25', quantityMilli: 28700 }] }] };
pg.data.kind = 'week'; pg.data.cStart = '2026-10-10'; pg.data.cEnd = '2026-10-16';
pg.stuckTap({ currentTarget: { dataset: { k: 'settle' } } });
const ns = pg.data.dt;   // 问094-8-08：并入统一半屏
ok('批次列显示层单号（、隔开），不是出库单号', ns.fold[0][0] === 'RK-0905、RK-0912');
ok('取不到显示「—」', ns.fold[1][0] === '—');
ok('暂估表第一列仍是入库单号', (() => { const p2 = loadPage(js); p2._r = { bottlenecks: [{ code: 'ESTIMATE_NOT_SETTLED', quantityMilli: 12300, ref: { ids: ['o1'], total: 1 }, rows: [{ id: 'o1', code: 'RK-1008-2', date: '2026-10-08', spec: '螺纹 25', quantityMilli: 12300 }] }] }; p2.data.kind = 'week'; p2.data.cStart = '2026-10-10'; p2.data.cEnd = '2026-10-16'; p2.stuckTap({ currentTarget: { dataset: { k: 'est' } } }); return p2.data.dt.fold[0][0] === 'RK-1008-2'; })());
console.log('--- 反证 ---');
ok('反证：撤掉取层 → 批次丢失，检查变红', 'batches' in run(wr.slice(a, e2))[0] && !('batches' in run(wr.slice(a, e2).rg('if (bs.length) r.batches = bs;', ''))[0]));
ok('反证：客户端退回显示单号 → 检查变红', (() => { const p3 = loadPage(js.rg("[Array.isArray(x.batches) && x.batches.length ? x.batches.join('、') : '—', String(x.date", "[x.code || '', String(x.date")); p3._r = pg._r; p3.data.kind = 'week'; p3.data.cStart = '2026-10-10'; p3.data.cEnd = '2026-10-16'; p3.stuckTap({ currentTarget: { dataset: { k: 'settle' } } }); return p3.data.dt.fold[0][0] === '0905'; })());
console.log(bad ? '失败 ' + bad : '全部通过 ' + n);
process.exit(bad ? 1 : 0);
