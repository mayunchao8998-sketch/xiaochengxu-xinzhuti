// d2194 N16 帧 2「结算没核」：列批次，底部「去结算页处理」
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
const rows = [{ id: 'u1', code: '0905', date: '2026-10-12', spec: '螺纹 25', quantityMilli: 40200, saleFen: 15400000 }, { id: 'u2', code: '0922', date: '2026-10-13', spec: '螺纹 25', quantityMilli: 28700 }];
pg._r = { bottlenecks: [{ code: 'SALE_SETTLEMENT_PENDING', count: 4, ref: { ids: ['u1', 'u2'], total: 2 }, rows }] };
pg.data.kind = 'week'; pg.data.cStart = '2026-10-10'; pg.data.cEnd = '2026-10-16';
pg.stuckTap({ currentTarget: { dataset: { k: 'settle' } } });
const ns = pg.data.dt;   // 问094-8-08：并入统一半屏（dt）
ok('点开不跳页', calls.rj.length === 0 && pg.data.dtShow === true && ns && ns.kind === 'settle');
ok('标题 结算没核 4 批；列头 批次/出库日/规格/吨/金额', /结算没核 4 批/.test(ns.title) && ns.foldHead.join() === '批次,出库日,规格,吨,金额');
// 2026-10-17 审核：万元统一三位（9612951e 周报 W 组）
ok('行：吨三位、金额万（三位）', ns.fold[0][3] === '40.200' && ns.fold[0][4] === '15.400 万');
ok('没金额的行不显示金额，不编', ns.fold[1][4] === '');
ok('链接「去结算页处理」，无合计行', ns.links.length === 1 && ns.links[0].t === '去结算页处理' && ns.links[0].act === 'settle');
pg.dtLink({ currentTarget: { dataset: { act: 'settle' } } });
ok('点链接才进结算页（走 reportjump 的 settle）', calls.rj.length === 1 && calls.rj[0][0] === 'settle' && pg.data.dtShow === false);
ok('wxml：链接 bindtap=dtLink', /class="dtk"[^>]*bindtap="dtLink"/.test(wx));
pg.dtRow({ currentTarget: { dataset: { id: 'u1' } } });
ok('点行进该单据', calls.route.length === 1 && calls.route[0].bizId === 'u1');
// 反证
ok('反证：链接不调结算跳转 → 检查失败', (() => { const q = loadPage(js.rg("if (b) RJ.start('settle',", "if (false) RJ.start('settle',")); q.pg._r = pg._r; q.pg.stuckTap({ currentTarget: { dataset: { k: 'settle' } } }); q.pg.dtLink({ currentTarget: { dataset: { act: 'settle' } } }); return q.calls.rj.length === 0; })());
ok('反证：链接文案改掉 → 文案检查失败', (() => { const q = loadPage(js.rg("links: est ? [] : [{ t: '去结算页处理', act: 'settle' }]", "links: est ? [] : [{ t: '去处理', act: 'settle' }]")); q.pg._r = pg._r; q.pg.stuckTap({ currentTarget: { dataset: { k: 'settle' } } }); return q.pg.data.dt.links[0].t !== '去结算页处理'; })());
console.log(bad ? '失败 ' + bad : '全部通过 ' + n);
process.exit(bad ? 1 : 0);
