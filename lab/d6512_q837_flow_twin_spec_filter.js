// -*- coding: utf-8 -*-
// d6512 · 问837：库存页超卖卡「看这个规格的出入库 ›」原来 switchTab 去流水页签——没有返回、没带规格。
//   改：去孪生二级页 pages/list-tool（lab/pgmod.py 从流水页生成，分包），navigateTo 进、左上返回回来源页，进来就按规格筛。
//   不动（冻结区 chk113 哈希含 pages/stock、pages/aiask，改了要重钉，另报）：看板 goList、问AI 快捷「去流水」仍 switchTab/旧路。
//   同类（问221）：凡 in-page 按钮目标是流水的，一律走孪生页；页签页本身行为不变（不带参数＝不筛）。
//   断言：①孪生页已生成并注册为分包、pgmod --check 一致 ②全站再没有 switchTab 去 /pages/list/index
//         ③真页面：孪生页带 ?spec= 进来只剩该规格的单，流水页签不带参数不筛 ④各入口源码指向孪生页，库存/经营报告带规格
// 反证（MUT=名，内存撤修）：sw 撤回 switchTab；nospec 孪生页不读规格；noparam 库存胶囊不带规格；todo 待办落流水退回 switchTab。
process.env.NODE_PATH = [require('path').join(__dirname, 'node_modules'), require('path').join(__dirname, 'vendor/node_modules')].join(require('path').delimiter);
require('module').Module._initPaths();
const fs = require('fs'), path = require('path'), cp = require('child_process');
const L = require('./lib_d313x');
const MUTS = {
  sw: ['miniprogram/pages/inventory/index.js', "go('navigateTo', '/pages/list-tool/index' + (o.spec ? '?spec=' + encodeURIComponent(o.spec) : ''), { what: '流水页', hard: true });", "go('switchTab', '/pages/list/index', { what: '流水页', hard: true });"],
  nospec: ['miniprogram/pages/list-tool/logic.js', "if (sp) this.setData({ fSpec: sp });", "if (sp) this.setData({ fSpec: '' });"],
  noparam: ['miniprogram/pages/inventory/n23.js', "a: 'flow', spec: String(ov.spec || '') }", "a: 'flow' }"],
  early: ['miniprogram/pages/list-tool/logic.js', "this._scrollTop > (this._navEdge || 56)", "this._scrollTop > 40"],
  title: ['miniprogram/pages/list-tool/logic.js', "wx.setNavigationBarTitle({ title: '' }); this._navTtl = false;", "wx.setNavigationBarTitle({ title: '流水' }); this._navTtl = false;"],
  stk: ['miniprogram/pages/stock/index.js', "go('navigateTo', '/pages/list-tool/index', { what: '流水页', hard: true });", "go('switchTab', '/pages/list/index', { what: '流水页', hard: true });"],
  aig: ['miniprogram/pages/aiask/index.js', "o.go === '/pages/list/index' ? '/pages/list-tool/index' : o.go", "o.go"],
  todo: ['miniprogram/utils/todonav.js', "_nav('navigateTo', LIST_TWIN, '流水页');   // 问837：流水二级页，左上返回回来源页", "_nav('switchTab', '/pages/list/index', '流水页');"]
};
L.mutate(MUTS);
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const ok = L.ok, ROOT = L.ROOT, MP = path.join(ROOT, 'miniprogram');
const rd = f => L.src('miniprogram/' + f);

// ① 孪生页
const app = JSON.parse(fs.readFileSync(path.join(MP, 'app.json'), 'utf8'));
ok((app.subpackages || []).some(s => s.root === 'pages/list-tool' && s.pages.indexOf('index') >= 0), '①孪生页 pages/list-tool 注册为分包（主包不涨）');
ok(!(app.pages || []).some(p => /list-tool/.test(p)), '①孪生页不在主包 pages 里');
{
  const r = cp.spawnSync('python3', [path.join(ROOT, 'lab/pgmod.py'), '--check'], { encoding: 'utf8' });
  ok(r.status === 0, '①pgmod --check：孪生页和流水页同一份（实得退出码 ' + r.status + '）');
  const lg = fs.readFileSync(path.join(MP, 'pages/list-tool/logic.js'), 'utf8');
  ok(/require\('\.\.\/list\/flowview\.js'\)/.test(lg) && !/require\('\.\/flowview\.js'\)/.test(lg), '①孪生逻辑的 flowview 指回流水页目录');
  const js = JSON.parse(fs.readFileSync(path.join(MP, 'pages/list-tool/index.json'), 'utf8'));
  ok(js.enablePullDownRefresh === true && !/tab-bar/.test(JSON.stringify(js)), '①孪生页保留下拉刷新、没有 custom-tab-bar');
}
// ② 全站再没有 switchTab 去流水页签
{
  const hits = [];
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => {
    const f = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') walk(f); return; }
    if (!/\.js$/.test(e.name)) return;
    const t = fs.readFileSync(f, 'utf8');
    t.split('\n').forEach((ln, i) => { if (/switchTab['"]?\s*,\s*['"]\/pages\/list\/index/.test(ln) || /switchTab\(\{[^}]*\/pages\/list\/index/.test(ln)) hits.push(path.relative(MP, f) + ':' + (i + 1)); });
  });
  walk(MP);
  ok(hits.length === 0, '②全站没有 switchTab 去 /pages/list/index 的下钻（看板 goList、问AI 去流水也改了；实得 ' + hits.join(',') + '）');
}
// ④ 入口源码
const ENT = [['pages/inventory/index.js', '库存页超卖卡'], ['pages/report/index.js', '经营报告卡'], ['pages/mine/index.js', '我的·查看全部入库'], ['pages/add/index.js', '入库页·全部'], ['pages/add-tool/logic.js', '入库工具页·全部'], ['pages/outimport/index.js', '出库导入']];
ENT.forEach(([f, n]) => ok(/navigateTo', '\/pages\/list-tool\/index/.test(rd(f)), '④' + n + ' → 流水二级页（navigateTo）'));
ok(/\?spec='\s*\+\s*encodeURIComponent\(o\.spec\)/.test(rd('pages/inventory/index.js')) && /spec: String\(ov\.spec/.test(rd('pages/inventory/n23.js')), '④库存页胶囊带规格');
ok(/\?spec='\s*\+\s*encodeURIComponent\(String\(c\.spec\)\)/.test(rd('pages/report/index.js')), '④经营报告胶囊带规格');
{
  const T = rd('utils/todonav.js');
  ok(!/switchTab', '\/pages\/list\/index'/.test(T) && (T.match(/navigateTo', LIST_TWIN/g) || []).length >= 3, '④待办落流水（多张／到货兜底／verify 兜底）走二级页');
}
// ③ 真页面
const api = load('cloudfunctions/api/index.js');
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const A = { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [Object.assign({}, A)];
  const T0 = new Date();
  const od = (id, mode, spec, w) => ({ _id: id, code: 'D-' + id, mode, voided: false, date: today, party: 'FAKE_甲', customerName: 'FAKE_甲', truck: '晋A00001', warehouse: '一号库', orgUnit: '公司领导', salesOpenid: 'o-a',
    totalWeight: w, exported: true, payStatus: 'paid', items: [{ spec, weight: w, pieces: 1, salePrice: 4000, saleAmount: w * 4000, costPrice: 3000, costAmount: w * 3000, settled: true }], wenxiBills: [], logs: [], createTime: T0 });
  S.orders = [od('1', 'out', '盘螺Φ8', 1), od('2', 'out', '盘螺Φ8', 2), od('3', 'in', '盘螺Φ8', 9), od('4', 'out', 'Φ12×9000', 3), od('5', 'out', 'Φ16×9000', 4)];
  ['plans', 'requests', 'counters', 'oplogs', 'prices', 'diffCases', 'millstock'].forEach(k => { S[k] = []; });
}
const tick = () => new Promise(r => setTimeout(r, 5));
globalThis.wx.createSelectorQuery = () => ({ select: () => ({ boundingClientRect: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }), fields: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }) }), in: function () { return this; } });
globalThis.wx.pageScrollTo = () => {};
async function open(file, q) {
  seed(); globalThis.wx._store = { user_role: 'admin' };
  const me = Object.assign({}, A);
  const pg = mkPage(file, { call: async (a, d) => { as('o-a'); const r = await api.main(Object.assign({ action: a }, d || {})); if (!r || !r.ok) throw new Error((r && r.msg) || a + ' 失败'); return r.data; }, alert: () => {}, askNotice: async () => true, me, fetchMe: async () => me });
  pg.onLoad(q); pg.onShow && pg.onShow();
  pg.setData({ view: 'flow' });
  if (pg.reload) pg.reload();
  for (let i = 0; i < 300; i++) { await tick(); if (!pg.data.loading && pg.data.list && pg.data.list.length) { await tick(); if (!pg.data.loading) break; } }
  return pg;
}
const shown = pg => (pg.data.days || []).reduce((s, d) => s + d.items.length, 0);
const hasSpec = (pg, sp) => (pg.data.days || []).every(d => d.items.every(it => (it.specKeys || []).indexOf(sp) >= 0));
(async () => {
  const tw = await open('pages/list-tool/index.js', { spec: encodeURIComponent('盘螺Φ8') });
  ok(tw.data.fSpec === '盘螺Φ8', '③孪生页带 ?spec= 进来：规格筛选＝盘螺Φ8（实得 ' + tw.data.fSpec + '）');
  ok(shown(tw) === 3 && hasSpec(tw, '盘螺Φ8'), '③孪生页只剩盘螺Φ8的 3 单（实得 ' + shown(tw) + '）');
  const tab = await open('pages/list/index.js', {});
  ok(tab.data.fSpec === '' && shown(tab) === 5, '③流水页签不带参数：不筛、5 单全在（实得 ' + shown(tab) + '）');
  const t2 = await open('pages/list-tool/index.js', {});
  ok(t2.data.fSpec === '' && shown(t2) === 5, '③孪生页不带参数同页签，不筛（实得 ' + shown(t2) + '）');
  // 问837 补 a：iOS 大标题——在顶顶栏无标题，大标题滚出后才出，滚回又空
  const tt = []; globalThis.wx.setNavigationBarTitle = o => { tt.push(o.title); };
  tw.onPageScroll({ scrollTop: 0 }); tw.onPageScroll({ scrollTop: 50 }); tw.onPageScroll({ scrollTop: 56 }); ok(tt.length === 0, '④滚到 50、56（大标题字底约 54 还在视口里）顶栏仍不出标题（实得 ' + JSON.stringify(tt) + '）'); tw.onPageScroll({ scrollTop: 300 }); tw.onPageScroll({ scrollTop: 10 });   // 50、56 仍有一截大标题在视口里（字底约 54），顶栏不能提前出标题
  ok(JSON.stringify(tt) === JSON.stringify(['流水', '']), '④孪生页顶栏标题：在顶空、滚出大标题后「流水」、滚回又空（实得 ' + JSON.stringify(tt) + '）');
  tt.length = 0; await open('pages/list-tool/index.js', {});
  ok(tt.length && tt.every(x => x === ''), '④孪生页进来时顶栏标题为空（实得 ' + JSON.stringify(tt) + '）');
  ok(JSON.parse(fs.readFileSync(path.join(MP, 'pages/list-tool/index.json'), 'utf8')).navigationBarTitleText === '', '④孪生页 json 标题为空，不闪一下');
  // 问837 补 c：看板 goList、问AI 去流水
  const stk = mkPage('pages/stock/index.js', { call: async () => ({}), alert: () => {}, me: A, fetchMe: async () => A });
  const n2 = []; globalThis.wx.navigateTo = o => { n2.push(['nav', o.url]); }; globalThis.wx.switchTab = o => { n2.push(['tab', o.url]); };
  stk.goList({ currentTarget: { dataset: {} } });
  ok(JSON.stringify(n2) === JSON.stringify([['nav', '/pages/list-tool/index']]), '⑤看板 goList：navigateTo 流水二级页（实得 ' + JSON.stringify(n2) + '）');
  const ais = fs.readFileSync(path.join(MP, 'pages/aiask/index.js'), 'utf8');
  ok(/o\.act === 'go'[^\n]*o\.go === '\/pages\/list\/index' \? '\/pages\/list-tool\/index' : o\.go/.test(ais), '⑤问AI 去流水（act=go）改走二级页');
  // 库存页胶囊 → 跳转（调用层）
  const navs = [];
  const iv = mkPage('pages/inventory/index.js', { call: async () => ({}), alert: () => {}, askNotice: async () => true, me: A, fetchMe: async () => A });
  globalThis.wx.navigateTo = o => { navs.push(['nav', o.url]); }; globalThis.wx.switchTab = o => { navs.push(['tab', o.url]); };
  iv.setData({ n23Cards: [{ id: 'over', opts: [{ t: '看这个规格的出入库', a: 'flow', spec: '盘螺Φ8' }] }] });
  iv.n23Act({ currentTarget: { dataset: { i: '0', j: '0' } } });
  ok(JSON.stringify(navs) === JSON.stringify([['nav', '/pages/list-tool/index?spec=' + encodeURIComponent('盘螺Φ8')]]), '③库存页胶囊：navigateTo 孪生页并带规格（实得 ' + JSON.stringify(navs) + '）');
  L.done(__filename, MUTS);
})().catch(e => { console.log('失败 崩 ' + e.stack); process.exit(1); });
