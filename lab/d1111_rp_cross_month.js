// d1111 · 周报 E 下钻进流水页跨月（2026-10-09）
// 原来流水页收到 rpFilter 只在当前月已加载的单里筛，上月的暂估单点进来看不到。
// 改为：收到一次性钥匙 → qFlow { ids } 按编号直接取（不限月份），服务端按现有可见规则重算（越权编号不回）；
//      退出这批单（点筛选 / 换月）时恢复进来前的月份、筛选和滚动位置。
//   s1 页面真本＋api 真本：今天 10 月，上月（9 月）的暂估单能显示
//   s2 服务端：业务经理拼别人的出库单 / 入库单编号 → 不回；物采拼出库单 → 不回；分公司领导拼入库单 → 不回；坏参数 → 拒
//   s3 页面：业务经理钥匙里塞越权编号 → 列表只有自己的
//   s4 钥匙过期 / 复用 → 不进这批单视图
//   s5 退出：月份、筛选、滚动位置原样恢复
//   s6 变异（子进程）：服务端按编号取改回按月取 / 退出不滚回 → 必须转红
const path = require('path'), fs = require('fs');
const MUTS = {
  api: ['cloudfunctions/api/index.js', '{ _id: _.in(ids), todoSealed: _.neq(true) }', '{ date: _.gte(start).and(_.lte(end)), todoSealed: _.neq(true) }'],
  scroll: ['miniprogram/pages/list/index.js', 'wx.pageScrollTo(', 'void 0 && wx.pageScrollTo(']
};
if (process.env.MUT) {
  const m = MUTS[process.env.MUT], F = path.join(__dirname, '..', m[0]), orig = fs.readFileSync;
  fs.readFileSync = function (f) {
    const s = orig.apply(fs, arguments);
    if (path.resolve(String(f)) !== F) return s;
    if (String(s).indexOf(m[1]) < 0) throw new Error('变异锚点没找到 ' + process.env.MUT);
    return String(s).split(m[1]).join(m[2]);
  };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 80));
const E = '集采分公司';
const U = {
  bT: { _id: 'bT', _openid: 'o-bT', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导', company: '演练公司' },
  bE: { _id: 'bE', _openid: 'o-bE', name: '集采领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E, company: '演练公司' },
  sA: { _id: 'sA', _openid: 'o-sA', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: E, company: '演练公司' },
  sB: { _id: 'sB', _openid: 'o-sB', name: '业务乙', role: 'sales', status: 'active', phoneVerified: true, orgUnit: E, company: '演练公司' },
  pu: { _id: 'pu', _openid: 'o-pu', name: '物采', role: 'purchase', status: 'active', phoneVerified: true, orgUnit: '公司领导', company: '演练公司' }
};
const ord = (id, mode, date, extra) => Object.assign({ _id: id, code: id.toUpperCase(), mode, voided: false, date, party: '演练厂', orgUnit: E, createTime: new Date(date + 'T08:00:00+08:00'),
  items: [{ spec: 'Φ14×9000', weight: 10, pieces: 4 }], totalWeight: 10 }, extra || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__throwNth = null; S.__sent = [];
  S.users = Object.values(U).map(u => Object.assign({}, u));
  S.orders = [
    ord('est9', 'in', '2026-09-15', { orgUnit: '公司领导', settleStatus: 'none' }),   // 上月暂估入库
    ord('est10', 'in', '2026-10-03', { orgUnit: '公司领导', settleStatus: 'none' }),  // 本月暂估入库
    ord('outA', 'out', '2026-09-20', { salesOpenid: 'o-sA', salesManager: '业务甲', stockOwner: E }),
    ord('outB', 'out', '2026-09-21', { salesOpenid: 'o-sB', salesManager: '业务乙', stockOwner: E })
  ];
  S.prices = []; S.requests = []; S.oplogs = []; S.counters = []; S.plans = [];
}
const qflow = async (who, d) => { as(U[who]._openid); return api.main(Object.assign({ action: 'qFlow' }, d)); };
const ids = r => ((r && r.data) || []).map(x => x._id).sort().join(',');

function page(who) {
  const call = async (a, d) => {
    as(U[who]._openid);
    const x = await api.main(Object.assign({ action: a }, d || {}));
    if (!x || !x.ok) throw new Error((x && x.msg) || '失败');
    return x.data;
  };
  globalThis.wx._store = { user_role: U[who].role };
  const scrolls = [];
  globalThis.wx.pageScrollTo = o => scrolls.push(o.scrollTop);
  const pg = mkPage('pages/list/index.js', { call, me: Object.assign({}, U[who]), fetchMe: async () => Object.assign({}, U[who]) });
  pg._scrolls = scrolls;
  pg.onLoad && pg.onLoad({});
  return pg;
}
const key = (ids0, at) => ({ to: '/pages/list/index', kind: 'est', ids: ids0, total: ids0.length, capped: false, hours: 0, at: at === undefined ? Date.now() : at });
const shown = pg => [].concat.apply([], (pg.data.days || []).map(d => d.items.map(r => r._id))).sort().join(',');

(async function () {
  console.log('\n【d1111】周报 E 下钻 → 流水页跨月（页面真本＋api 真本）');
  const RealDate = Date;
  // 固定「今天」= 2026-10-09（北京时间），上月单才算「不在本月」
  const NOW = new RealDate('2026-10-09T10:00:00+08:00').getTime();
  global.Date = class extends RealDate { constructor(...a) { if (!a.length) super(NOW); else super(...a); } static now() { return NOW; } };

  console.log('\ns1 上月暂估单能显示');
  seed();
  let pg = page('bT');
  pg.onShow(); await flush();
  ok(pg.data.ym === '2026-10', '进页默认本月（' + pg.data.ym + '）');
  ok(shown(pg).indexOf('est9') < 0, '本月流水里没有 9 月的 est9（对照：旧做法只在这里筛，必然看不到）');
  pg.onPageScroll({ scrollTop: 480 });
  pg.onHide();
  globalThis.wx._store.rpFilter = key(['est9', 'est10']);
  pg.onShow(); await flush();
  ok(pg.data.flt === 'rp' && shown(pg) === 'est10,est9', '这批单两张都在，含上月 est9（' + shown(pg) + '）');
  ok(!globalThis.wx._store.rpFilter, '钥匙取一次就删');
  ok(pg.data.rpTag === '暂估 2 张', '筛选签「' + pg.data.rpTag + '」');

  console.log('\ns5 退出这批单：月份、筛选、滚动位置恢复');
  pg.setData({ ym: '2026-10' });
  pg.pickFlt({ currentTarget: { dataset: { f: 'all' } } }); await flush(); await flush();
  ok(pg.data.flt === 'all' && pg.data.ym === '2026-10' && pg.data.ymLabel === '2026 年 10 月', '回到本月全部（' + pg.data.flt + ' ' + pg.data.ym + '）');
  ok(shown(pg) === 'est10', '回到本月流水（9 月的单不混进来）（' + shown(pg) + '）');
  ok(pg._scrolls.indexOf(480) >= 0, '滚回进来前的位置 480（' + pg._scrolls.join(',') + '）');
  // 进来前停在手选的 8 月：退出后回 8 月
  pg.onHide();
  pg.pickMonth({ detail: { value: '2026-08' } }); await flush();
  pg.onHide();
  globalThis.wx._store.rpFilter = key(['est9']);
  pg.onShow(); await flush();
  ok(pg.data.flt === 'rp' && shown(pg) === 'est9', '手选 8 月时跳来：显示 est9（' + shown(pg) + '）');
  pg.pickFlt({ currentTarget: { dataset: { f: 'all' } } }); await flush();
  ok(pg.data.ym === '2026-08' && pg.data.ymTouched === true, '退出后回到 8 月（' + pg.data.ym + '）');
  pg.onHide();

  console.log('\ns2 服务端按现有规则重算（越权编号不回）');
  seed();
  let r = await qflow('sA', { ids: ['outA', 'outB', 'est9'] });
  ok(r.ok && ids(r) === 'outA', '业务甲拼 outB（别人的）、est9（入库）→ 只回 outA（' + ids(r) + '）');
  r = await qflow('pu', { ids: ['outA', 'est9'] });
  ok(r.ok && ids(r) === 'est9', '物采拼出库单 → 只回入库 est9（' + ids(r) + '）');
  r = await qflow('bE', { ids: ['est9', 'outA'] });
  ok(r.ok && ids(r) === 'outA', '分公司领导拼入库单 → 不回 est9（' + ids(r) + '）');
  r = await qflow('bT', { ids: ['est9', 'outB'] });
  ok(r.ok && ids(r) === 'est9,outB', '公司领导照旧全看（' + ids(r) + '）');
  r = await qflow('bT', { ids: 'est9' });
  ok(!r.ok, '编号不是数组 → 拒（' + (r && r.msg) + '）');
  r = await qflow('bT', { ids: Array.from({ length: 301 }, (_, i) => 'x' + i) });
  ok(!r.ok, '超 300 个 → 拒（' + (r && r.msg) + '）');
  r = await qflow('bT', { ids: [] });
  ok(!r.ok, '空数组 → 拒（' + (r && r.msg) + '）');
  r = await qflow('bT', { ids: [{ $ne: null }] });
  ok(!r.ok, '编号里塞查询对象 → 拒（' + (r && r.msg) + '）');
  r = await qflow('bT', { start: '2026-10-01', end: '2026-10-31' });
  ok(r.ok && ids(r) === 'est10', '不带 ids 照旧按月（' + ids(r) + '）');

  console.log('\ns3 页面：业务经理钥匙里塞越权编号');
  seed();
  pg = page('sA');
  globalThis.wx._store.rpFilter = key(['outA', 'outB', 'est9']);
  pg.onShow(); await flush();
  ok(pg.data.flt === 'rp' && shown(pg) === 'outA', '只显示自己的 outA（' + shown(pg) + '）');
  pg.onHide();

  console.log('\ns4 钥匙过期 / 复用');
  seed();
  pg = page('bT');
  globalThis.wx._store.rpFilter = key(['est9'], NOW - 11 * 60000);
  pg.onShow(); await flush();
  ok(pg.data.flt !== 'rp' && shown(pg).indexOf('est9') < 0 && !globalThis.wx._store.rpFilter, '过期钥匙：不进这批单视图、钥匙删掉（flt=' + pg.data.flt + '）');
  pg.onHide();
  const k = key(['est9']);
  pg = page('bT');
  globalThis.wx._store.rpFilter = k;
  pg.onShow(); await flush();
  ok(pg.data.flt === 'rp' && shown(pg) === 'est9', '首次用钥匙：显示 est9');
  pg.onHide();
  const pg2 = page('bT'); globalThis.wx._store.rpFilter = null; pg2.onShow(); await flush();
  ok(pg2.data.flt !== 'rp' && shown(pg2).indexOf('est9') < 0, '复用（钥匙已删，新开一次）→ 不再进这批单视图');
  pg2.onHide();
  const RJ = require(path.join(__dirname, '..', 'miniprogram/utils/reportjump.js'));
  globalThis.wx._store.rpFilter = Object.assign({}, k, { to: '/pages/settle/index' });
  ok(RJ.take('/pages/list/index') === null && !!globalThis.wx._store.rpFilter, '给别页的钥匙流水页不取');

  global.Date = RealDate;
  if (!process.env.MUT) {
    console.log('\ns6 变异：必须转红');
    const cp = require('child_process');
    Object.keys(MUTS).forEach(k => {
      const x = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { MUT: k }), encoding: 'utf8' });
      const red = (x.stdout.match(/❌ /g) || []).length;
      ok(x.status !== 0 && red > 0 && !/锚点没找到/.test(x.stderr + x.stdout), '变异 ' + k + '（' + MUTS[k][1] + ' → ' + MUTS[k][2] + '）转红 ' + red + ' 条');
    });
  }
  console.log('\n' + (bad ? '❌ d1111 ' + bad + ' 条不过' : '✅ d1111 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
