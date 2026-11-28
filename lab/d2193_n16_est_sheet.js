// d2193 N16 帧 1「暂估没转实际价」点开半屏：一单一行、合计与页上一致、点行进单据、没明细照旧跳页
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0, n = 0;
const ok = (name, c) => { n++; if (!c) { console.log('✗ ' + name); bad++; } };
const js = rd('miniprogram/pages/report/index.js'), wx = rd('miniprogram/pages/report/index.wxml');
const loadPage = (src, stubs) => {   // 在沙盒里求值页面源码，抓 Page(...) 的对象
  let pg = null; const calls = { nav: [], route: [], rj: [] };
  const req = p => {
    if (p === '../../utils/route.js') return { open: o => calls.route.push(o), saveCtx() {} };
    if (p === '../../utils/reportjump.js') return { start: (k, b) => { calls.rj.push([k, b]); return true; }, canJump: () => true, openInventory() { calls.rj.push(['inv']); }, take: () => null, setOf: () => ({}), GONE: '' };
    if (p === '../../utils/api.js') return { call: async () => ({}), modal() {} };
    if (p === '../../utils/go.js') return { go: (...a) => calls.nav.push(a), goTab() {} };
    try { return require(path.join(root, 'miniprogram/pages/report', p)); } catch (e) { return {}; }
  };
  const fn = new Function('Page', 'wx', 'require', 'getApp', src);
  fn(o => { pg = o; }, { getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {}, cloud: {}, getSystemInfoSync: () => ({}) }, req, () => ({ globalData: {} }));
  const data = {};
  pg.data = Object.assign({}, pg.data);
  pg.setData = o => Object.assign(pg.data, o);
  return { pg, calls };
};
const { pg, calls } = loadPage(js);
const rows = [{ id: 'o1', code: 'RK-1008-2', date: '2026-10-08', spec: '螺纹 25', quantityMilli: 12300, priceFenPerTon: 382000 }, { id: 'o2', code: 'RK-1008-1', date: '2026-10-08', spec: '螺纹 20', quantityMilli: 9884, priceFenPerTon: 386000 }, { id: 'o3', code: 'RK-1005-3', date: '2026-10-05', spec: '盘螺 8', quantityMilli: 5600 }];
pg._r = { bottlenecks: [{ code: 'ESTIMATE_NOT_SETTLED', quantityMilli: 27784, ref: { ids: ['o1', 'o2', 'o3'], total: 3, capped: false }, rows }] };
pg.data.kind = 'week';
pg.stuckTap({ currentTarget: { dataset: { k: 'est' } } });
const ns = pg.data.dt;
ok('点开不跳页', calls.rj.length === 0 && pg.data.dtShow === true);
ok('一单一行', ns && ns.fold.length === 3 && ns.foldHead.join() === '单号,入库日,规格,吨,暂估价');
ok('行内容：10-08、吨三位、暂估价整元', ns.fold[0][0] === 'RK-1008-2' && ns.fold[0][1] === '10-08' && ns.fold[0][3] === '12.300' && ns.fold[0][4] === '3,820');
ok('没价的行暂估价格为空，不编', ns.fold[2][4] === '');
ok('合计与页上一致（用瓶颈吨）', ns.seg1.length === 2 && ns.seg1[1].v === '27.784');
ok('标题含张数', /暂估入库 3 张/.test(ns.title));
pg.dtRow({ currentTarget: { dataset: { id: ns.foldIds[1] } } });
ok('点行进该单据', calls.route.length === 1 && calls.route[0].bizId === 'o2' && calls.route[0].bizType === 'order');
// 条数被封顶：合计不出（不拿部分行冒充合计）
pg._r.bottlenecks[0].ref = { ids: ['o1'], total: 300, capped: true };
pg.stuckTap({ currentTarget: { dataset: { k: 'est' } } });
ok('被截断时不出合计', pg.data.dt.seg1.length === 1);
// 没明细（旧封存）照旧跳页
const p2 = loadPage(js); p2.pg._r = { bottlenecks: [{ code: 'ESTIMATE_NOT_SETTLED', quantityMilli: 1000, ref: { ids: ['o1'], total: 1 } }] };
p2.pg.stuckTap({ currentTarget: { dataset: { k: 'est' } } });
ok('没明细行走老跳转', p2.calls.rj.length === 1 && p2.calls.rj[0][0] === 'est' && p2.pg.data.dtShow !== true);
ok('wxml：行可点进单据（统一半屏）', /bindtap="\{\{dt\.foldIds\[index\] \? 'dtRow' : ''\}\}"/.test(wx) && !/nsShow/.test(wx));
// 反证
ok('反证：去掉半屏分支 → 仍会跳页（本检查应能失败）', (() => { const q = loadPage(js.rg("if ((k === 'est' || k === 'settle') && this.dtNs(k, b)) return;", "")); q.pg._r = pg._r; q.pg.stuckTap({ currentTarget: { dataset: { k: 'est' } } }); return q.calls.rj.length === 1; })());
ok('反证：合计换成行数 → 合计检查失败', (() => { const q = loadPage(js.rg("!capped && num(b.quantityMilli) ? [{ k: '吨', v: tonsOf(b.quantityMilli) }] : []", "[{ k: '吨', v: String(rows.length) }]")); q.pg._r = { bottlenecks: [{ code: 'ESTIMATE_NOT_SETTLED', quantityMilli: 27784, ref: { ids: ['o1', 'o2', 'o3'], total: 3 }, rows }] }; q.pg.stuckTap({ currentTarget: { dataset: { k: 'est' } } }); return q.pg.data.dt.seg1[1].v !== '27.784'; })());
console.log(bad ? '失败 ' + bad : '全部通过 ' + n);
process.exit(bad ? 1 : 0);
