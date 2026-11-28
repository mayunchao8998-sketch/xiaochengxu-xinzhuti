// d6210 · 问809：库存页额度提示块「看压得最久的规格 ›」点了没反应。
//   根因：它不是跳页，是本页 setSort('age')；setSort 在「已经是库龄排序」时直接 return，什么都不发生；
//   第一次点虽然会重排，但列表在提示块下面很远处，没有滚动，用户看不到变化＝没反应。
//   修法：点它＝落到库龄↓并滚到规格列表（排序条 .sortrow）；别的页带 ?sort=age 进库存页＝先按库龄排、数据到了滚到同一处。
//   同类清单：见提交说明（n23 四种胶囊、remind-strip 各 onAip/onLdr/onLeadAct、aiTradeNav、askgo 逐个核过）。
//   反证：D6210_MUT 内存替换，逐条撤掉后本演练必须变红。
// 用法：UNITSTOCK_LEGACY_NEW=1 node lab/d6210_q809_inventory_age_hint.js
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D6210_MUT ? JSON.parse(process.env.D6210_MUT) : null;
if (MUT) {
  const orig = fs.readFileSync, doit = (f, t) => { MUT.list.forEach(u => { if (f.endsWith(u.file)) { if (t.indexOf(u.from) < 0) { console.log('反证锚点没找到：' + u.file); process.exit(3); } t = t.split(u.from).join(u.to); } }); return t; };
  fs.readFileSync = function (f) { const s = orig.apply(fs, arguments); const fp = typeof f === 'string' ? f.replace(/\\/g, '/') : ''; if (!fp || !MUT.list.some(u => fp.endsWith(u.file))) return s; const t = doit(fp, String(s)); return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t); };
  const M = require('module'), js = M._extensions['.js'];
  M._extensions['.js'] = function (mod, filename) { const fp = filename.replace(/\\/g, '/'); if (!MUT.list.some(u => fp.endsWith(u.file))) return js(mod, filename); mod._compile(doit(fp, orig.call(fs, filename, 'utf8')), filename); };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const { mkPage } = require('./mpload');
const ROOTP = path.join(__dirname, '..');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const sh = n => new Date(Date.parse(today + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const U = {
  a: { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  s: { _id: 's', _openid: 'o-s', name: '贸易经理', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  p: { _id: 'p', _openid: 'o-p', name: '物采', role: 'purchase', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  k: { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '公司领导' }
};
function seed() {
  const T0 = new Date();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  const base = { voided: false, party: '建龙供应商甲', truck: '晋M12345', createTime: T0, warehouse: '一号库', orgUnit: '公司领导' };
  const inn = (id, d, spec, w, p, c) => Object.assign({ _id: id, code: 'RK-' + id, mode: 'in', date: d, totalWeight: w, totalPieces: p,
    items: [{ spec: spec, weight: w, pieces: p, settled: true, costPrice: c, costAmount: c * w }] }, base);
  const out = (id, d, spec, w, p, who, unit) => ({ _id: id, code: 'CK-' + id, mode: 'out', voided: false, date: d, party: 'FAKE_客户甲', customerName: 'FAKE_客户甲', truck: '晋A00001',
    salesOpenid: who, orgUnit: unit, totalWeight: w, exported: true, payStatus: 'paid', warehouse: '一号库',
    items: [{ spec: spec, weight: w, pieces: p, salePrice: 4000, saleAmount: w * 4000 }], wenxiBills: [], logs: [], createTime: T0 });
  S.orders = [
    inn('i1', sh(-100), 'Φ12×9000', 8, 80, 3000), inn('i2', sh(-70), 'Φ12×9000', 6, 60, 3000), inn('i3', sh(-30), 'Φ12×9000', 6, 60, 3000),
    inn('i4', sh(-90), 'Φ8盘螺', 10, 2, 3000), inn('i5', sh(-45), 'Φ16×9000', 4, 40, 3000),
    out('o1', sh(3), 'Φ12×9000', 5, 50, 'o-s', '贸易分公司'), out('o2', sh(5), 'Φ12×9000', 2, 20, 'o-a', '公司领导'),
    out('o3', sh(2), 'Φ16×9000', 6, 60, 'o-a', '公司领导'), out('o4', today, 'Φ8盘螺', 1, 0, 'o-a', '公司领导'),
    inn('i6', sh(-60), 'Φ20×9000', 3, 30, 3000), inn('i7', sh(-60), 'Φ25×9000', 1, 10, 3000),
    out('o5', sh(-10), 'Φ20×9000', 6.2, 62, 'o-a', '公司领导'), out('o6', sh(-9), 'Φ25×9000', 2, 20, 'o-a', '公司领导')];
  S.prices = [];
  S.millstock = [{ _id: 'CONFIG', fundLimit: LIMIT }];
  ['requests', 'counters', 'oplogs', 'exports', 'plans', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock', 'uc_week_snap', 'weekly_reports', 'customer_stock_ledger'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}
let LIMIT = 1500000;
const api = load('cloudfunctions/api/index.js');
const W = globalThis.wx;
W.createSelectorQuery = () => ({ select: () => ({ boundingClientRect: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }), fields: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }) }), in: function () { return this; } });
const scrolls = [];
W.pageScrollTo = o => { scrolls.push(o && o.selector); };
W.getDeviceInfo = () => ({ platform: 'ios', benchmarkLevel: 50 });
async function page(key, role, opt, q) {
  seed();
  const openid = U[key]._openid;
  W._store = { user_role: role };
  const me = Object.assign({}, U[key]);
  let pending = 0;
  const call = async (a, d) => { pending++; try { as(openid); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x || !x.ok) throw new Error((x && x.msg) || '失败'); if (opt && opt.noFut && x.data && x.data.stock) delete x.data.stock.futOut; return x.data; } finally { pending--; } };
  const pg = mkPage('pages/inventory/index.js', { call: call, alert: () => {}, askNotice: async () => true, me: me, fetchMe: async () => me });
  pg.onLoad && pg.onLoad(q || {}); pg.onShow && pg.onShow();
  const end = Date.now() + 8000; let idle = 0;
  while (idle < 4) { await new Promise(r => setTimeout(r, 5)); idle = pending === 0 ? idle + 1 : 0; if (Date.now() > end) throw Error('页面云调用没排空'); }
  return pg;
}
const rows = pg => { const a = []; (pg.data.houses || []).forEach(h => (h.specs || []).forEach(sp => a.push(sp))); return a; };
const rowOf = (pg, re) => rows(pg).filter(sp => re.test(sp.spec))[0];
const order = pg => rows(pg).map(sp => String(sp.spec).match(/\d+/)[0]).join(',');
const rd = f => fs.readFileSync(path.join(ROOTP, f), 'utf8');
const N23 = require('../miniprogram/pages/inventory/n23.js');
const ids = pg => (pg.data.n23Cards || []).map(c => c.id).join(',');

const ageOk = pg => (pg.data.houses || []).every(h => { const a = (h.specs || []).map(sp => Number(sp.ageNum) || 0); return a.every((x, i) => i === 0 || a[i - 1] >= x); });
const tapCap = pg => pg.n23Act({ currentTarget: { dataset: { i: String((pg.data.n23Cards || []).map(c => c.id).indexOf('cap')), j: '0' } } });
async function main() {
  LIMIT = 130000;
  const nav = [];
  globalThis.wx.navigateTo = o => { nav.push(['nav', o.url]); }; globalThis.wx.switchTab = o => { nav.push(['tab', o.url]); }; globalThis.wx.reLaunch = o => { nav.push(['re', o.url]); };
  // 1 页内第一次点：落到库龄排序并滚到规格列表，不跳页
  let pg = await page('a', 'admin');
  ok('A1.前提', (pg.data.n23Cards || []).some(c => c.id === 'cap') && pg.data.sortAge === false, '有额度卡、起始是默认排序');
  scrolls.length = 0; nav.length = 0; tapCap(pg);
  ok('A1.排序', pg.data.sortAge === true && ageOk(pg), '点「看压得最久的规格」＝库龄↓（各库房内最老库龄从大到小）');
  ok('A1.滚动', scrolls.length === 1 && scrolls[0] === '.sortrow', '滚到规格列表的排序条（实得 ' + JSON.stringify(scrolls) + '）');
  ok('A1.不跳页', nav.length === 0, '页内点它不再 navigateTo／switchTab 任何页（实得 ' + JSON.stringify(nav) + '）');
  // 2 已经是库龄排序再点：原来什么都不发生；现在仍要滚到列表
  scrolls.length = 0; nav.length = 0; tapCap(pg);
  ok('A2.已排序再点', pg.data.sortAge === true && scrolls.length === 1 && scrolls[0] === '.sortrow', '已是库龄↓时再点仍滚到列表（实得 ' + JSON.stringify(scrolls) + '）');
  ok('A2.不跳页', nav.length === 0, '不跳页');
  // 3 别的页带 ?sort=age 进来
  scrolls.length = 0;
  pg = await page('a', 'admin', null, { sort: 'age' });
  ok('B1.带参进页', pg.data.sortAge === true && ageOk(pg), '?sort=age 进库存页＝库龄排序（实得 sortAge=' + pg.data.sortAge + '）');
  ok('B1.带参滚动', scrolls.filter(s => s === '.sortrow').length === 1, '数据到了滚到规格列表且只滚一次（实得 ' + JSON.stringify(scrolls) + '）');
  scrolls.length = 0;
  pg = await page('a', 'admin', null, {});
  ok('B2.不带参', pg.data.sortAge === false && scrolls.indexOf('.sortrow') < 0, '不带参照旧：默认排序、不滚');
  // 4 同类：库存页内不得 navigateTo 自己；n23 每种胶囊动作都有处理分支
  const js = rd('miniprogram/pages/inventory/index.js'), n23 = rd('miniprogram/pages/inventory/n23.js');
  ok('C1.不跳自己', !/(navigateTo|redirectTo|reLaunch|switchTab|go)\([^)]*\/pages\/inventory\//.test(js.replace(/\/\/.*$/gm, '')), '库存页代码里没有跳回库存页的调用');
  const acts = [...new Set((n23.match(/\ba: '([a-z]+)'/g) || []).map(x => x.slice(4, -1)))];
  const handled = acts.filter(a => new RegExp("o\\.a === '" + a + "'").test(js));
  ok('C2.动作全有处理', acts.length >= 4 && handled.length === acts.length, '提示块胶囊动作 ' + acts.join('、') + ' 全有处理分支（有处理 ' + handled.join('、') + '）');
}
const I_ = 'miniprogram/pages/inventory/';
const MUTS = [
  ['胶囊回老写法（只 setSort）', I_ + 'index.js', "if (o.a === 'age') this.goAge();", "if (o.a === 'age') this.setSort({ currentTarget: { dataset: { m: 'age' } } });"],
  ['已排序不滚', I_ + 'index.js', "if (!this.data.sortAge) this.setSort({ currentTarget: { dataset: { m: 'age' } } });\n    this.scrollToSpecs();", "if (!this.data.sortAge) { this.setSort({ currentTarget: { dataset: { m: 'age' } } }); this.scrollToSpecs(); }"],
  ['滚错位置', I_ + 'index.js', "selector: '.sortrow'", "selector: '.nothing'"],
  ['页内又跳库存页', I_ + 'index.js', "if (o.a === 'age') this.goAge();", "if (o.a === 'age') go('navigateTo', '/pages/inventory/index?sort=age', { what: '库存页', hard: true });"],
  ['进页不认 sort=age', I_ + 'index.js', "=== 'age') { this._wantAge = true;", "=== 'agex') { this._wantAge = true;"],
  ['进页只排不滚', I_ + 'index.js', "if (this._wantAge) { this._wantAge = false; this.scrollToSpecs(); }", "this._wantAge = false;"],
  ['进页每次都滚', I_ + 'index.js', "if (this._wantAge) { this._wantAge = false; this.scrollToSpecs(); }", "this.scrollToSpecs();"],
  ['胶囊动作没处理', I_ + 'n23.js', "opts.push({ t: '看待审采购', a: 'approve' });", "opts.push({ t: '看待审采购', a: 'approvx' });"]
];
main().then(async () => {
  if (MUT) process.exit(bad ? 1 : 0);
  if (bad) { console.log('❌ d6210 有 ' + bad + ' 条红'); process.exit(1); }
  let red = 0;
  for (const [name, file, from, to] of MUTS) {
    const r = cp.spawnSync(process.execPath, [__filename], { timeout: 150000, env: Object.assign({}, process.env, { D6210_MUT: JSON.stringify({ list: [{ file, from, to }] }) }), encoding: 'utf8' });
    const isRed = r.status !== 0 && r.status !== 3;
    if (isRed) red++;
    console.log('  ' + (isRed ? '✅' : '❌') + ' 反证 ' + name + '：撤掉修复后' + (isRed ? '变红' : (r.status === 3 ? '锚点没找到' : '仍然通过')));
  }
  console.log(red === MUTS.length ? '✅ d6210 反证 ' + red + '/' + MUTS.length + ' 全红' : '❌ d6210 反证只红了 ' + red + '/' + MUTS.length);
  process.exit(red === MUTS.length ? 0 : 1);
}).catch(e => { console.log('❌ 崩：' + (e && e.stack || e)); process.exit(1); });
