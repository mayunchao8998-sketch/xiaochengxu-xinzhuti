// d2195 N16 帧 3「在库货值」：按规格数格（在库／货值／较比较期），合计在上；缺差额的格不显示
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0, n = 0;
const ok = (name, c) => { n++; if (!c) { console.log('✗ ' + name); bad++; } };
const js = rd('miniprogram/pages/report/index.js');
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
pg._r = { period: { current: ['2026-10-10', '2026-10-16'] }, inventoryComparable: true,
  inventory: { quantityMilli: 212200, bookValueFen: 81700000, specs: [{ specKey: '三级螺纹 25', quantityMilli: 140000, valueFen: 53900000 }, { specKey: '12×9', quantityMilli: 38500, valueFen: 14900000 }, { specKey: '盘螺 8', quantityMilli: 33700, valueFen: 12900000 }] },
  inventoryComparison: { bookValueFen: -4450000, specs: [{ specKey: '三级螺纹 25', valueFen: -2840000 }, { specKey: '12×9', valueFen: -1020000 }] } };
pg.invTap({ currentTarget: { dataset: { k: 'value' } } });
const ns = pg.data.dt;
ok('点开不进库存页', calls.rj.length === 0 && pg.data.dtShow === true && ns.kind === 'val');
// 2026-10-17 审核：万元统一三位（9612951e 周报 W 组）
ok('合计：在库 212.200 吨、货值 81.700 万、比较期差额为负', ns.seg1[0].v === '212.200' && ns.seg1[1].v === '81.700' && /^−/.test(ns.seg1[2].v));
ok('三个规格，各有在库／货值', ns.fold.length === 3 && ns.fold[1][1] === '38.500' && ns.fold[1][2] === '14.900');
ok('规格行只有吨与货值两格，不把合计差额塞进规格', ns.fold.every(r => r.length === 3));
pg._r.inventoryComparable = false;
pg.invTap({ currentTarget: { dataset: { k: 'value' } } });
ok('版本不同：合计也不出较比较期', pg.data.dt.seg1.length === 2);
const q = loadPage(js); q.pg._r = { period: { current: ['2026-10-10', '2026-10-16'] }, inventory: { quantityMilli: 1, bookValueFen: 1 } };
q.pg.invTap({ currentTarget: { dataset: { k: 'value' } } });
ok('旧封存没有规格明细：照旧进库存页', q.calls.rj.length === 1 && q.calls.rj[0][0] === 'inv');
ok('反证：去掉半屏分支 → 会跳库存页', (() => { const z = loadPage(js.rg("if (this.dtOpen({ currentTarget: { dataset: { k: 'val' } } })) return;", "")); z.pg._r = pg._r; z.pg.invTap({ currentTarget: { dataset: { k: 'value' } } }); return z.calls.rj.length === 1; })());
ok('反证：货值半屏的比较期格去掉 → 检查失败', (() => { const src = require('fs').readFileSync(__dirname + '/../miniprogram/pages/report/detail.js', 'utf8'); const re = /\|\| '较比较期'\), v: signed\(ic\.bookValueFen/; return re.test(src) && !/较比较期'\) \+ '（万元）'/.test(src) && !re.test(src.rg("|| '较比较期'), v: signed(ic.bookValueFen", "")); })());
console.log(bad ? '失败 ' + bad : '全部通过 ' + n);
process.exit(bad ? 1 : 0);
