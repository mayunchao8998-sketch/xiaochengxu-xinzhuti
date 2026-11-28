// d3680 · 问107：「我的」页所属单位半屏被悬浮页签条糊掉（页签条 z-index 900 > 半屏壳 801）
// 修法：components/sheet 壳自己管页签条（vis 真→藏，收起完成/组件卸→还原，计数防叠开互相放出），mine 的 openOrgSheet/orgClose 补 _tabHide 双保险。
// 覆盖：
//   ① 真 components/sheet：真页签页（getTabBar）、假页签页（#tabbar）、二级页（都没有，不报错）；开→藏、关→还原；
//      叠开两个半屏，先收一个不放出，收完最后一个才放出；组件开着被卸也还原；lite 直接摘。
//   ② 真 pages/mine/index.js：openOrgSheet → hide 真；orgClose → hide 假；客户岗返回 false 且不藏。
//   ③ 问107-03 清单：tab 页（及槽内模块、嵌 #tabbar 的假页签页）里的每个半屏 / 自建弹层逐个核「不被盖」：
//      壳半屏 → 靠壳兜底（逐页核该页 wxml 的 <sheet> 全部用的是 components/sheet）；
//      自建弹层 stock .kmask(50)/list .dmask(120)/ai-confirm(60，只在壳内) → 页里 open 处必有 _tabHide(true)；
//      z-index ≥ 900 的（oksign 999、loss-confirm 9000+）本就压得住页签条，核数值。
//      并反向扫：这些 tab 页 wxss 里凡 position:fixed 且 z-index<900 且类名带 mask 的，必须在清单里（新增弹层漏登记会红）。
//   ④ 悬浮「问AI」圆钮 .aib(40) 与 fade-blur(10)：层级低于壳(800/801)，且 .aib 与页签条同吃 hide 类（kbhide）。
// 反证：D3680_MUT=Mx 内存改坏，对应断言必须红（主进程起子进程逐个验）。
const fs = require('fs'), path = require('path'), vm = require('vm'), Module = require('module'), cp = require('child_process');
const MP = path.join(__dirname, '..', 'miniprogram');
const MUT = process.env.D3680_MUT || '';
const MUTS = {
  M1: ['components/sheet/index.js', "vis(v) { if (v) { this._tbHold(); this._gHold(); } else { this._tbRelease(); this._gRelease(); } },", "vis(v) { if (!v) { this._tbRelease(); this._gRelease(); } },", '撤壳的「vis 真 → 藏」'],
  M2: ['components/sheet/index.js', "if (tb.__sheetN === 0) {", "if (true) {", '撤计数（叠开时先收的那个就放出页签条）'],
  M3: ['components/sheet/index.js', "detached() { clearTimeout(this._fxT); this._tbRelease(); this._gRelease(); }", "detached() { clearTimeout(this._fxT); this._gRelease(); }", '撤组件卸载时的还原'],
  M4: ['components/sheet/index.js', "|| (typeof pg.selectComponent === 'function' && pg.selectComponent('#tabbar'))", "", '撤假页签页（#tabbar）的找法'],
  M5: ['pages/mine/index.js', "this.setData({ orgShow: true }); this._tabHide(true);", "this.setData({ orgShow: true });", '撤 mine openOrgSheet 的 _tabHide'],
  M6: ['pages/mine/index.js', "this.setData({ orgShow: false }); this._tabHide(false);", "this.setData({ orgShow: false });", '撤 mine orgClose 的还原'],
  // 2026-10-28 问150：问108-P（f73ae50d）把 openKpi 的 if 块拆成多行，M7 原文跟着换，撤的仍是「开处藏页签条」这一句。
  M7: ['pages/stock/index.js', "      this.setData({ kpiSheet: d }); this._tabHide(true);\n", "      this.setData({ kpiSheet: d });\n", '撤看板 openKpi 的藏（自建弹层 kmask z50）'],
  M8: ['pages/list/index.js', "openDocRange() { this.setData({ docOpen: true, docErr: '' }); this._tabHide(true); },", "openDocRange() { this.setData({ docOpen: true, docErr: '' }); },", '撤流水页 openDocRange 的藏（自建弹层 dmask z120）'],
  M9: ['pages/list/index.js', "this.setData({ ex: ex, exOpen: true }); this._tabHide(true);\n  },\n  openSpec", "this.setData({ ex: ex, exOpen: true });\n  },\n  openSpec", '撤流水页 openX 的藏（讲解层 xmask z140，问106-7）'],
  // M10 旧原文（问381-2 057ed9475 起 onShow 恢复里多了 expOpen 导出半屏，旧锚点落空）：
  // M10: ['pages/list/index.js', "if (this.data.sheetOpen || this.data.docOpen || this.data.exOpen || this.data.uOpen) this._tabHide(true);", "if (this.data.sheetOpen || this.data.docOpen || this.data.uOpen) this._tabHide(true);", '撤 onShow 恢复里的 exOpen（讲解层开着返回页签条被放出）']
  M11: ['pages/list/index.js', "!this.data.fOpen && !this.data.uOpen) this._tabHide(false); },", "!this.data.fOpen) this._tabHide(false); },", '撤 closeX 守卫里的 uOpen（单位选择半屏开着讲解层关闭后页签条被放出）'],
  M10: ['pages/list/index.js', "if (this.data.sheetOpen || this.data.docOpen || this.data.exOpen || this.data.expOpen || this.data.uOpen) this._tabHide(true);", "if (this.data.sheetOpen || this.data.docOpen || this.data.expOpen || this.data.uOpen) this._tabHide(true);", '撤 onShow 恢复里的 exOpen（讲解层开着返回页签条被放出）']
};

if (!process.env.D3680_CHILD) {
  let FAIL = 0;
  const run = mut => { const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D3680_CHILD: '1', D3680_MUT: mut || '' }), encoding: 'utf8', timeout: 90000 }); return { out: (r.stdout || '') + (r.stderr || ''), code: r.status }; };
  const g = run(''); process.stdout.write(g.out); if (g.code !== 0) FAIL++;
  console.log('\n══ 反证 ══');
  Object.keys(MUTS).forEach(k => {
    const m = run(k); const red = (m.out.match(/❌/g) || []).length; const miss = /MUT_HIT=0/.test(m.out);
    console.log(m.out.split('\n').filter(l => /❌|MUT_HIT/.test(l)).slice(0, 4).map(l => '    | ' + l).join('\n'));
    const good = red > 0 && !miss && m.code !== 0;
    console.log((good ? '  ✅ ' : '  ❌ ') + k + ' ' + MUTS[k][3] + ' → 必须红：' + (miss ? '没找到要撤的那处' : red + ' 条红，退出码 ' + m.code));
    if (!good) FAIL++;
  });
  console.log(FAIL ? '\n❌ d3680 有 ' + FAIL + ' 处不对' : '\n✅ d3680 全过');
  process.exit(FAIL ? 1 : 0);
}

// ———————————— 子进程 ————————————
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const later = ms => new Promise(r => setTimeout(r, ms));
setTimeout(() => { console.log('  ❌ 超时'); process.exit(1); }, 60000).unref();
const store = { user_role: 'keeper' };
const base = {
  getStorageSync: k => (k in store ? store[k] : ''), setStorageSync: (k, v) => { store[k] = v; }, removeStorageSync: k => { delete store[k]; },
  getStorageInfoSync: () => ({ keys: Object.keys(store) }), nextTick: cb => Promise.resolve().then(cb),
  getSystemInfoSync: () => ({ windowWidth: 375, statusBarHeight: 20, pixelRatio: 2, platform: 'devtools' }),
  getWindowInfo: () => ({ windowWidth: 375, statusBarHeight: 20 }),
  getAccountInfoSync: () => ({ miniProgram: { appId: 'FAKE_app', envVersion: 'develop' } }),
  cloud: { callFunction: () => Promise.resolve({ result: { ok: true, data: [] } }) }
};
globalThis.wx = new Proxy(base, { get(t, k) { if (k in t) return t[k]; if (typeof k === 'string') return function () { return {}; }; } });
const APP = { globalData: {} }; globalThis.getApp = () => APP;
let pages = []; globalThis.getCurrentPages = () => pages;
let captured = null; globalThis.Page = c => { captured = c; }; globalThis.Component = c => { captured = c; };

let mutHit = 0; const M = MUTS[MUT];
function patched(rel, src) {
  if (!M || M[0] !== rel) return src;
  if (src.indexOf(M[1]) < 0) return src;   // 没命中：靠 mutHit 报
  mutHit++; return src.replace(M[1], M[2]);
}
const rd = rel => patched(rel, fs.readFileSync(path.join(MP, rel), 'utf8'));
const cache = {};
function load(f) {
  f = fs.existsSync(f) && fs.statSync(f).isFile() ? f : f + '.js';
  if (cache[f]) return cache[f].exports;
  const m = { exports: {} }; cache[f] = m;
  const src = patched(path.relative(MP, f).split(path.sep).join('/'), fs.readFileSync(f, 'utf8'));
  const fn = vm.runInThisContext(Module.wrap(src), { filename: f });
  fn.call(m.exports, m.exports, i => load(path.resolve(path.dirname(f), i)), m, f, path.dirname(f));
  return m.exports;
}
function mkSetData(inst) { return function (o, cb) { Object.keys(o || {}).forEach(k => { inst.data[k] = o[k]; }); if (typeof cb === 'function') setTimeout(() => cb.call(inst), 0); }; }
const mkTb = () => ({ data: { hide: false }, setData(o) { Object.assign(this.data, o); }, refresh() {}, loadTodo() {} });

// 真壳：Component 配置 + 手动跑 observers（show / vis），模拟引擎的 setData 触发
let SHEET = null;
function sheetDef() { if (!SHEET) { captured = null; load(path.join(MP, 'components/sheet/index.js')); SHEET = captured; } return SHEET; }
function mkSheet(props) {
  const def = sheetDef(); const inst = { data: Object.assign({ vis: false, out: false, tall: false }, props || {}), events: [] };
  Object.keys(def.properties).forEach(k => { if (!(k in inst.data)) inst.data[k] = def.properties[k].value; });
  Object.keys(def.methods).forEach(k => { inst[k] = def.methods[k].bind(inst); });
  inst.triggerEvent = (n, d) => inst.events.push([n, d]);
  inst.setData = function (o) {
    const before = Object.assign({}, inst.data); Object.assign(inst.data, o);
    if (before.show !== inst.data.show) def.observers.show.call(inst, inst.data.show);
    if (before.vis !== inst.data.vis) def.observers.vis.call(inst, inst.data.vis);
  };
  inst.life = n => def.lifetimes[n].call(inst);
  return inst;
}

(async () => {
  console.log('\n【d3680】问107 半屏与悬浮页签条');

  console.log('\n① sheet 壳自己管页签条');
  {
    const tb = mkTb(); pages = [{ route: 'pages/mine/index', getTabBar: () => tb }];
    const s = mkSheet({ lite: false });
    s.setData({ show: true });
    ok(tb.data.hide === true, '真页签页：show 变真 → 页签条 hide=' + tb.data.hide);
    s.setData({ show: false }); ok(tb.data.hide === true, '收起动画中（320ms 内）仍藏着：hide=' + tb.data.hide);
    await later(380);
    ok(tb.data.hide === false && s.data.vis === false, '收起完成 → 还原：hide=' + tb.data.hide);

    const a = mkSheet({ lite: false }), b = mkSheet({ lite: false });
    a.setData({ show: true }); b.setData({ show: true });
    ok(tb.data.hide === true && tb.__sheetN === 2, '叠开两个半屏：计数=' + tb.__sheetN);
    a.setData({ show: false }); await later(380);
    ok(tb.data.hide === true && tb.__sheetN === 1, '先收 A：页签条仍藏（B 还开着），计数=' + tb.__sheetN + '，hide=' + tb.data.hide);
    b.setData({ show: false }); await later(380);
    ok(tb.data.hide === false && tb.__sheetN === 0, '再收 B：才还原，计数=' + tb.__sheetN + '，hide=' + tb.data.hide);

    const l = mkSheet({ lite: true }); l.setData({ show: true }); const h1 = tb.data.hide; l.setData({ show: false });
    ok(h1 === true && tb.data.hide === false, 'lite 半屏：开→藏、关→立即还原');

    const d = mkSheet({ lite: false }); d.setData({ show: true }); const h2 = tb.data.hide; d.life('detached');
    ok(h2 === true && tb.data.hide === false, '开着时组件被卸（页面销毁）→ 还原');
    d.life('detached'); ok(tb.__sheetN === 0, '重复卸载不会把计数减成负数：' + tb.__sheetN);

    const e = mkSheet({ lite: false, show: true }); e.life('attached');
    ok(tb.data.hide === true, '带着 show=true 挂上（页面一进来就开）：attached → hide=' + tb.data.hide);
    e.life('detached');

    // 页面自己也调过 _tabHide：壳收起后页签条不残留藏着
    tb.setData({ hide: true }); const f = mkSheet({ lite: true }); f.setData({ show: true }); f.setData({ show: false });
    ok(tb.data.hide === false, '页面先 _tabHide(true)、壳开关一遍后：页签条以壳收尾放出（页面同时调 _tabHide(false)，不会残留藏着）');
    tb.setData({ hide: false });

    // 假页签页：只有 #tabbar
    const tb2 = mkTb(); pages = [{ route: 'pages/settle/index', selectComponent: s2 => (s2 === '#tabbar' ? tb2 : null) }];
    const g = mkSheet({ lite: true }); g.setData({ show: true }); const h3 = tb2.data.hide; g.setData({ show: false });
    ok(h3 === true && tb2.data.hide === false, '假页签页（#tabbar）：开→藏、关→还原');

    // 二级页：既无 getTabBar 也无 #tabbar；以及完全没有页面栈
    let thrown = null;
    try {
      pages = [{ route: 'pages/detail/index', selectComponent: () => null }];
      const h = mkSheet({ lite: true }); h.setData({ show: true }); h.setData({ show: false });
      pages = [];
      const h4 = mkSheet({ lite: true }); h4.setData({ show: true }); h4.setData({ show: false });
      pages = [{ route: 'pages/x/index', getTabBar: () => null }];
      const h5 = mkSheet({ lite: true }); h5.setData({ show: true }); h5.life('detached');
    } catch (err) { thrown = err; }
    ok(!thrown, '二级页 / 无页面栈 / getTabBar 返回空：不报错' + (thrown ? '（' + thrown.message + '）' : ''));
  }

  console.log('\n② 真 pages/mine：所属单位半屏');
  {
    captured = null; load(path.join(MP, 'pages/mine/index.js'));
    const inst = Object.assign({}, captured); inst.data = JSON.parse(JSON.stringify(captured.data || {})); inst.setData = mkSetData(inst);
    const tb = mkTb(); inst.getTabBar = () => tb; pages = [inst];
    inst.data.me = { role: 'keeper' };
    const r = inst.openOrgSheet(); const a = tb.data.hide;
    ok(r === true && inst.data.orgShow === true && a === true, 'openOrgSheet（库管）：返回 true，orgShow 真，页签条 hide=' + a);
    inst.orgClose(); ok(inst.data.orgShow === false && tb.data.hide === false, 'orgClose：orgShow 假，页签条还原 hide=' + tb.data.hide);
    inst.data.me = { role: 'guest' };
    const r2 = inst.openOrgSheet(); ok(r2 === false && tb.data.hide === false && !inst.data.orgShow, '客户岗：返回 false（照旧整页跳），不藏页签条');
    const wxml = rd('pages/mine/index.wxml'), wj = JSON.parse(fs.readFileSync(path.join(MP, 'pages/mine/index.json'), 'utf8'));
    ok(/<orgsheet[^>]*show="\{\{orgShow\}\}"[^>]*bind:close="orgClose"/.test(wxml) && /components\/sheet/.test(fs.readFileSync(path.join(MP, 'pages/register/orgsheet/index.json'), 'utf8')), 'mine 的 orgsheet 内部用 components/sheet 壳，close 回 orgClose');
  }

  console.log('\n③ 问107-03 清单：tab 页里每个半屏 / 自建弹层');
  const TABPAGES = ['stock', 'add', 'list', 'planexport', 'mine', 'plan', 'settle', 'customer', 'planapprove', 'myplan', 'salesplan'];
  const MODS = ['pg-approve', 'pg-myplan', 'pg-plan', 'pg-salesplan', 'pg-settle', 'pg-spot'];
  const files = [].concat(TABPAGES.map(p => 'pages/' + p), MODS.map(p => (p === 'pg-settle' ? 'pages/add-tool/' : p === 'pg-salesplan' ? 'pages/pickup-tool/' : p === 'pg-myplan' ? 'pages/list-tool/' : 'components/') + p)   // 问109：pg-settle 挪进 add-tool 分包
    , ['pages/add-tool/sheets/arrival-sheet', 'pages/add-tool/sheets/inbound-hold-sheet', 'pages/add-tool/sheets/invoice-sheet', 'pages/add-tool/sheets/lookup-sheet', 'pages/add-tool/sheets/saleinvoice-sheet', 'pages/add-tool/sheets/settle-sheet', 'pages/register/orgsheet', 'pages/pickup-tool', 'pages/inventory']);
  const rdf = rel => { try { return rd(rel); } catch (e) { return ''; } };
  // (a) 壳半屏：该页 wxml 里出现的每个 <sheet 标签，json 里的 sheet 都指向 components/sheet；
  //     宿主组件（xxx-sheet）里的半屏同样走壳。
  let shells = 0, tagBad = [];
  files.forEach(f => {
    const w = rdf(f + '/index.wxml'); const n = (w.match(/<sheet[\s>]/g) || []).length;
    if (!n) return; shells += n;
    let j = {}; try { j = JSON.parse(fs.readFileSync(path.join(MP, f, 'index.json'), 'utf8')); } catch (e) {}
    if (!j.usingComponents || j.usingComponents.sheet !== '/components/sheet/index') tagBad.push(f);
  });
  ok(shells >= 20 && tagBad.length === 0, '壳半屏共 ' + shells + ' 个，全部引用 /components/sheet/index（由壳统一藏页签条）' + (tagBad.length ? '；未指向壳：' + tagBad.join(',') : ''));
  // 壳的 wxss 层级：低于页签条 900，所以必须靠藏
  const sw = rd('components/sheet/index.wxss'), tw = rd('custom-tab-bar/index.wxss');
  ok(/\.sheet-mask\{[^}]*z-index:800/.test(sw) && /\.sheet\{[^}]*z-index:801/.test(sw) && /z-index:\s*900/.test(tw), '层级事实：页签条 900 > 壳 801/800（所以壳必须藏页签条）');
  ok(/kbhide/.test(rd('custom-tab-bar/index.wxml')) && (rd('custom-tab-bar/index.wxml').match(/kb \|\| hide \? 'kbhide'/g) || []).length === 2, '页签条与「问AI」圆钮 .aib 同吃 hide → kbhide（一并藏）');
  ok(/\.kbhide\{[^}]*opacity:0[^}]*pointer-events:none/.test(tw), '.kbhide ＝ 透明 + 不接触摸');
  const aibZ = +((tw.match(/\.aib \{[^}]*?z-index:\s*(\d+)/) || [])[1] || 999), fbZ = +((rd('components/fade-blur/index.wxss').match(/z-index:(\d+)/) || [])[1] || 999);
  ok(aibZ < 800 && fbZ < 800, '问AI 圆钮 z-index=' + aibZ + '、fade-blur z-index=' + fbZ + '，都低于壳 800，盖不到半屏');

  // (b) 自建弹层
  const hasHideNear = (js, openRe) => { const m = js.match(openRe); return !!m && /_tabHide\(true\)/.test(m[0]); };
  const sj = rd('pages/stock/index.js'), lj = rd('pages/list/index.js');
  ok(hasHideNear(sj, /openKpi\(e\) \{[\s\S]*?\n  \},/), '看板 .kmask(z50)：openKpi 藏页签条');
  ok(/closeKpi\(\) \{[^\n]*_tabHide\(false\)/.test(sj), '看板 closeKpi 还原');
  const dm = [['openDocRange', /openDocRange\(\) \{[^\n]*_tabHide\(true\)/], ['closeDocRange', /closeDocRange\(\) \{[^\n]*_tabHide\(false\)/], ['筛选半屏 openF', /fOpen: k, fOpts: opts, fSel: cur \|\| ''\ \}\); this\._tabHide\(true\)/], ['closeF', /closeF\(\) \{[^\n]*_tabHide\(false\)/], ['单据半屏 openSheet', /sheetOpen: true, sheet: [^\n]*this\._tabHide\(true\)/], ['closeSheet', /closeSheet\(\) \{[^\n]*_tabHide\(false\)/]];
  dm.forEach(([n, re]) => ok(re.test(lj), '流水 .dmask(z120)：' + n + ' 藏/还原页签条'));
  ok(/openX\(e\) \{(?:(?!\n  \},)[\s\S])*?exOpen: true \}\); this\._tabHide\(true\);/.test(lj) && /openSpec\(e\) \{(?:(?!\n  \},)[\s\S])*?exOpen: true \}\); this\._tabHide\(true\);/.test(lj) && /openLed\(e\) \{(?:(?!\n  \},)[\s\S])*?exOpen: true \}\); this\._tabHide\(true\)/.test(lj), '流水 .xmask(z140)：openX / openSpec / openLed 开处藏页签条');
  // 旧判据原文（问106-7 5a563cdb4 closeX 加「别的半屏开着不放出」守卫、问381-2 057ed9475 onShow 加 expOpen，旧正则落空）：
  // ok(/closeX\(\) \{[^\n]*exOpen: false[^\n]*_tabHide\(false\)/.test(lj) && /sheetOpen \|\| this\.data\.docOpen \|\| this\.data\.exOpen \|\| this\.data\.uOpen\) this\._tabHide\(true\)/.test(lj) && /openUnitPick\(\) \{(?:(?!\n  \},)[\s\S])*?docOpen: false, uOpen: true/.test(lj) && /closeUnitPick\(\) \{[^\n]*uOpen: false[^\n]*_tabHide\(false\)/.test(lj) && /closeSheet\(\) \{[^\n]*exOpen: false[^\n]*_tabHide\(false\)/.test(lj), '流水 .xmask(z140)：closeX 还原、closeSheet 连带关、onShow 恢复把 exOpen 算进去');
  ok(/closeX\(\) \{[^\n]*exOpen: false[^\n]*_tabHide\(false\)/.test(lj) && /closeX\(\) \{[^\n]*if \(!this\.data\.sheetOpen && !this\.data\.docOpen && !this\.data\.fOpen && !this\.data\.uOpen\) this\._tabHide\(false\)/.test(lj) && /sheetOpen \|\| this\.data\.docOpen \|\| this\.data\.exOpen \|\| this\.data\.expOpen \|\| this\.data\.uOpen\) this\._tabHide\(true\)/.test(lj) && /openUnitPick\(\) \{(?:(?!\n  \},)[\s\S])*?docOpen: false, uOpen: true/.test(lj) && /closeUnitPick\(\) \{[^\n]*uOpen: false[^\n]*_tabHide\(false\)/.test(lj) && /closeSheet\(\) \{[^\n]*exOpen: false[^\n]*_tabHide\(false\)/.test(lj), '流水 .xmask(z140)：closeX 还原、closeSheet 连带关、onShow 恢复把 exOpen 算进去');
  ok((rd('pages/list/index.wxml').match(/class="dmask"/g) || []).length === 4 && /class="dmask" wx:if="\{\{uOpen\}\}"/.test(rd('pages/list/index.wxml')), '流水页 .dmask 共 4 个（docOpen / fOpen / sheetOpen / 问163 uOpen），与上面逐个对上');
  ok(/acf-mask\{[^}]*z-index:60/.test(rd('components/ai-confirm/index.wxss')) && ['saleinvoice-sheet'].every(n => /ai-confirm/.test(rdf('pages/add-tool/sheets/' + n + '/index.json'))) && !/<ai-confirm/.test(rdf('pages/add/index.wxml') + rdf('pages/mine/index.wxml') + rdf('pages/stock/index.wxml')), 'ai-confirm(z60)：tab 页里只经「销项发票导入」壳半屏出现（壳开着页签条已藏），tab 页自身不直接挂');
  ok(/okmask\{[^}]*z-index:999/.test(rd('components/oksign/index.wxss')) && /lc-mask\{[^}]*z-index:9000/.test(rd('components/loss-confirm/index.wxss')), 'oksign(999)、loss-confirm(9000+) 层级高于页签条 900，压得住');
  // 页面自建弹层的 _tabHide(true) 调用点都在
  const pj = { add: rd('pages/add/index.js'), plan: rd('pages/plan/index.js'), settle: rd('pages/settle/index.js'), mine: rd('pages/mine/index.js') };
  ok((pj.add.match(/_tabHide\(true\)/g) || []).length >= 6, '出入库页工具弹层（到货/待核/销项/进项/结算/查询）开处均藏页签条：' + (pj.add.match(/_tabHide\(true\)/g) || []).length + ' 处');
  ok((pj.plan.match(/_tabHide\(true\)/g) || []).length >= 3 && (pj.settle.match(/_tabHide\(true\)/g) || []).length >= 3, '提计划 / 结算页弹层开处均藏页签条');
  ok(/openSettings\(\) \{[^\n]*_tabHide\(true\)/.test(pj.mine) && /openSeal\(\) \{[\s\S]{0,260}_tabHide\(true\)/.test(pj.mine), '我的页 设置 / 封账 半屏页面侧也藏（壳再兜底）');

  // (c) 反向扫：tab 页 wxss 里 fixed + z-index<900 + 类名带 mask/pop 的，必须是清单内已知项
  const KNOWN = { 'pages/stock/index.wxss': ['kmask'], 'pages/list/index.wxss': ['dmask', 'xmask'], 'components/ai-confirm/index.wxss': ['acf-mask'], 'pages/inventory/index.wxss': ['mask'] };   // inventory 是二级页（app.json 子包，wxml 无 #tabbar），没有页签条可盖
  let unknown = [];
  files.concat(['components/ai-confirm', 'components/sales-pick', 'components/todobar', 'components/usercard']).forEach(f => {
    const w = rdf(f + '/index.wxss');
    (w.match(/\.[\w-]+\s*\{[^}]*\}/g) || []).forEach(rule => {
      if (!/position:\s*fixed/.test(rule)) return; const z = +((rule.match(/z-index:\s*(\d+)/) || [])[1] || 0); const cls = rule.match(/^\.([\w-]+)/)[1];
      if (!/mask|pop|modal|dlg|overlay|layer/i.test(cls) || z >= 900 || z === 0) return;
      if (!(KNOWN[f + '/index.wxss'] || KNOWN[f + '.wxss'] || []).includes(cls) && !(KNOWN[f + '/index.wxss'] || []).includes(cls)) unknown.push(f + ' .' + cls + ' z' + z);
    });
  });
  const salesPick = rd('components/sales-pick/index.js');
  ok(unknown.length === 0, '没有清单外的 fixed 低层弹层' + (unknown.length ? '：' + unknown.join('；') : '') + '（新增须登记并藏页签条）');
  ok(/show\(\) \{[^\n]*_tabHide\(true\)/.test(salesPick) && /detached\(\) \{ if \(this\.data\.open\) this\._tabHide\(false\)/.test(salesPick), 'sales-pick 自建选人弹层：开藏、卸还原（d1783 同）');

  if (M && !mutHit) console.log('  ❌ MUT_HIT=0');
  console.log(bad ? '\n❌ d3680 有 ' + bad + ' 条不对' : '\n✅ d3680 全过');
  process.exit(bad || (M && !mutHit) ? 1 : 0);
})();
