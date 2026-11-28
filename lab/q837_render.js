// -*- coding: utf-8 -*-
// 问837 渲染：流水二级页 375 宽顶态／上滚态整页 + 四角放大；量大标题与顶栏标题不同时出现、返回钮与系统胶囊不重叠。
// 用法：UNITSTOCK_LEGACY_NEW=1 perl -e 'alarm 300; exec @ARGV' node lab/q837_render.js [出图目录]
process.env.NODE_PATH = [require('path').join(__dirname, 'node_modules'), require('path').join(__dirname, 'vendor/node_modules')].join(require('path').delimiter);
require('module').Module._initPaths();
const fs = require('fs'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const L = require('./lib_d313x');
const MUTS = {
  sw: ['miniprogram/pages/inventory/index.js', "go('navigateTo', '/pages/list-tool/index' + (o.spec ? '?spec=' + encodeURIComponent(o.spec) : ''), { what: '流水页', hard: true });", "go('switchTab', '/pages/list/index', { what: '流水页', hard: true });"],
  nospec: ['miniprogram/pages/list-tool/logic.js', "if (sp) this.setData({ fSpec: sp });", "if (sp) this.setData({ fSpec: '' });"],
  noparam: ['miniprogram/pages/inventory/n23.js', "a: 'flow', spec: String(ov.spec || '') }", "a: 'flow' }"],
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
const { pageHtml } = require('./e5b_expand'); const { launch } = require('./cdp_lib'); const OUT = process.argv[2] || '';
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

const px = h => h.replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, '$1px') + '"');
(async () => {
  const tw = await open('pages/list-tool/index.js', { spec: encodeURIComponent('盘螺Φ8') });
  const d = Object.assign({}, tw.data, { sbH: 94, navH: 174 });
  const html = px(pageHtml('pages/list-tool/index', d, true, { tpl: true, tplSh: true }));
  const b = await launch(); const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'q837-'));
  const f = path.join(dir, 'p.html'); fs.writeFileSync(f, html);
  // 原生顶栏仿真：状态栏 47 + 导航 44（375 宽，画布×2）；页面从顶栏下沿起，滚动区在其下
  const NAVB = 91 * 2, CAP = { l: (375 - 94) * 2, r: (375 - 7) * 2, t: 51 * 2, b: 83 * 2 };
  const pg = await b.page(750, 1500); await pg.load(f, 700);
  const m0 = await pg.eval(`(() => { const r = e => { if (!e) return null; const x = e.getBoundingClientRect(); return { l: x.left, t: x.top, r: x.right, b: x.bottom }; }; return { tx: r(document.querySelector('.sumtx')), ex: r(document.querySelector('.sumex')) }; })()`);
  ok(m0.tx && m0.tx.b / 2 + 2 <= 56 && m0.tx.b / 2 > 30, '大标题字底（页顶起算）≈ ' + (m0.tx && m0.tx.b / 2) + 'px，加 2 不超过兜底阈值 56');
  const states = { 顶态: { st: 0, title: '' }, 上滚态: { st: 140, title: '流水' } };
  const tt = []; globalThis.wx.setNavigationBarTitle = o => { tt.push(o.title); };
  for (const k of Object.keys(states)) {
    const s = states[k]; tw.onPageScroll({ scrollTop: s.st / 2 }); const want = tt.length ? tt[tt.length - 1] : '';
    ok(want === s.title, k + '：顶栏标题应为「' + s.title + '」（实得「' + want + '」）');
    const shot = await pg.eval(`(() => { document.querySelectorAll('.__nv').forEach(e => e.remove()); window.scrollTo(0, 0);
      const wrap = document.createElement('div'); wrap.className = '__nv'; wrap.style.cssText = 'position:fixed;left:0;top:0;width:750px;height:${NAVB}px;background:#f2f0ec;z-index:9999';
      wrap.innerHTML = '<div style="position:absolute;left:32px;top:${51 * 2}px;font:40px/64px sans-serif;color:#222">&#x2039;</div><div style="position:absolute;left:0;right:0;top:${51 * 2}px;text-align:center;font:600 34px/64px sans-serif;color:#222">${s.title}</div><div style="position:absolute;left:${CAP.l}px;top:${CAP.t}px;width:${CAP.r - CAP.l}px;height:${CAP.b - CAP.t}px;border:2px solid #bbb;border-radius:32px"></div>';
      document.body.appendChild(wrap); document.body.style.paddingTop = '${NAVB}px'; window.scrollTo(0, ${s.st});
      const x = document.querySelector('.sumtx').getBoundingClientRect(); return { txB: x.bottom, txT: x.top }; })()`);
    const visible = shot.txB > NAVB + 2;
    if (k === '顶态') ok(visible && want === '', '顶态：大标题可见且顶栏无标题（同一标题只出一遍）');
    else ok(!visible && want === '流水', '上滚态：大标题已滚到顶栏之下不可见，顶栏才出标题（实得字底 ' + shot.txB + ' ≤ ' + NAVB + '）');
    if (OUT) { fs.mkdirSync(OUT, { recursive: true }); const o = path.join(OUT, '问837-375-' + k + '-整页.png'); await pg.shot(o);
      cp.spawnSync('python3', ['-c', `
from PIL import Image
im=Image.open(${JSON.stringify(o)}); W,H=im.size; cw,ch=int(W*0.4),360
cr=[im.crop((0,0,cw,ch)),im.crop((W-cw,0,W,ch)),im.crop((0,H-ch,cw,H)),im.crop((W-cw,H-ch,W,H))]
out=Image.new('RGB',(cw*2*2+12,ch*2*2+12),'white')
for i,c in enumerate(cr):
    c=c.resize((cw*2,ch*2)); out.paste(c,((i%2)*(cw*2+12),(i//2)*(ch*2+12)))
out.save(${JSON.stringify(path.join(OUT, '问837-375-' + k + '-四角放大.png'))})
`]); }
  }
  await b.close(); fs.rmSync(dir, { recursive: true, force: true });
  console.log(L.summary ? '' : '', '渲染量尺完毕');
  process.exit(0);
})();
