// d1311（Pb 路，Codex 0003 §二第 7 项 P084）：降级判定只有一处来源，app.js 注入为准；安卓 / 低端真的不模糊。
// 跑法：node lab/d1311_lite_one_source.js
//  L1 utils/lite.js 存在，判定：安卓一律 lite、benchmarkLevel 0～19 lite、iOS 高端不 lite、取不到不 lite
//  L2 app.js 的 Page / Component 注入以注入为准（页面 data 自带的 lite 盖不掉），LITE 取自 utils/lite.js
//  L3 非冻结 js 里不再各算各的（benchmarkLevel / board4 的 lite / platform==='android' 判 lite 只允许在 utils/lite.js；冻结页与 utils/board4.js 除外）
//  L4 运行时：页面 data 写 lite:false，经 app.js 包装后在安卓桩下是 true
//  L5 非冻结组件里有 blur 的都有 .lite 去模糊；sheet 默认款、底栏（看板除外）有降级
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const FROZEN = ['pages/stock/', 'pages/customer/', 'pages/wxtask/', 'pages/millstock/', 'components/pg-spot/'];
const isFrozen = f => FROZEN.some(p => f.startsWith(p));
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');
let bad = 0; const ng = (k, m) => { bad++; console.log('  ✗ ' + k + ' ' + m); }, ok = (k, m) => console.log('  ✓ ' + k + ' ' + m);

// L1
(function () {
  const f = path.join(ROOT, 'utils/lite.js');
  if (!fs.existsSync(f)) return ng('L1', 'utils/lite.js 不存在');
  const run = dev => { const ctx = { wx: { getDeviceInfo: () => { if (dev === null) throw new Error('x'); return dev; } }, module: { exports: {} } }; vm.runInNewContext(fs.readFileSync(f, 'utf8'), ctx); return ctx.module.exports.lite(); };
  const cases = [[{ platform: 'android', benchmarkLevel: 40 }, true], [{ platform: 'ios', benchmarkLevel: 10 }, true], [{ platform: 'ios', benchmarkLevel: 30 }, false], [{ platform: 'ios', benchmarkLevel: -1 }, false], [null, false]];
  const wrong = cases.filter(c => run(c[0]) !== c[1]);
  wrong.length ? ng('L1', '判定不对：' + JSON.stringify(wrong)) : ok('L1', 'utils/lite.js 判定 5/5（安卓、低端、iOS 高端、取不到、-1）');
})();

// L2
(function () {
  const s = strip(rd('app.js'));
  // 2026-10-17 审核：R14（60f4c53a）内存告警全站降级，LITE 改 let、包装前多了 GUARD；正则与运行时拼接跟着改，判定照旧
  const a = /(?:const|let) LITE = require\('\.\/utils\/lite\.js'\)\.lite\(\)/.test(s);
  const inj = (s.match(/Object\.assign\(\{\}, opts\.data \|\| \{\}, \{ lite: LITE(?:, mo: LITE \? MOTION_CLS : '')? \}\)/g) || []).length;   // 问1024-02：Page 那处多注入动效档类名 mo，Component 仍只注入 lite
  const old = /Object\.assign\(\{ lite: LITE \}, opts\.data/.test(s);
  (a && inj === 2 && !old) ? ok('L2', 'app.js LITE 取自 utils/lite.js，Page / Component 两处以注入为准') : ng('L2', `LITE 来源=${a} 强制注入=${inj}/2 旧写法残留=${old}`);
})();

// L3
(function () {
  const hits = [];
  (function walk(d) {
    for (const n of fs.readdirSync(path.join(ROOT, d))) {
      const r = d ? d + '/' + n : n, st = fs.statSync(path.join(ROOT, r));
      if (st.isDirectory()) { if (n !== 'node_modules' && n !== 'miniprogram_npm') walk(r); continue; }
      if (!/\.js$/.test(n) || isFrozen(r) || r === 'utils/lite.js' || r === 'utils/board4.js') continue;
      const s = strip(fs.readFileSync(path.join(ROOT, r), 'utf8'));
      s.split('\n').forEach((l, i) => {
        if (/benchmarkLevel/.test(l) || /board4(\.js)?'\)\.lite|B4\.lite|board4\.lite/.test(l) || (/platform\s*===?\s*'android'/.test(l) && /lite/.test(l))) hits.push(r + ':' + (i + 1));
      });
    }
  })('');
  hits.length ? ng('L3', '非冻结 js 还在各算各的 ' + hits.length + ' 处：' + hits.slice(0, 12).join(' ') + (hits.length > 12 ? ' …' : '')) : ok('L3', '非冻结 js 的降级判定都走 utils/lite.js');
})();

// L4
(function () {
  const src = rd('app.js');
  const st = src.indexOf('const nativePage = Page;'), wrapEnd = src.indexOf('return nativeComponent(opts);');
  if (st < 0 || wrapEnd < 0) return ng('L4', 'app.js 找不到 Page / Component 包装');
  let got = null, gotC = null;
  const ctx = {
    wx: { getDeviceInfo: () => ({ platform: 'android', benchmarkLevel: 40 }) },
    Page: o => { got = o; }, Component: o => { gotC = o; }, getApp: () => ({ globalData: {} }), getCurrentPages: () => [], console,
    require: id => { if (/utils\/lite/.test(id)) { const m = { exports: {} }; vm.runInNewContext(rd('utils/lite.js'), { wx: ctx.wx, module: m }); return m.exports; } return new Proxy(function () {}, { get: () => function () { return {}; } }); },
  };
  const body = 'var GUARD = { _at: 0 };\n' + src.slice(src.indexOf('const MOTION_CLS = require'), wrapEnd) + 'return nativeComponent(opts);\n};\nPage({ data: { lite: false, x: 1 } }); Component({ data: { lite: false } });';
  try { vm.runInNewContext('(function(){' + body + '})()', ctx); } catch (e) { return ng('L4', '包装跑不起来：' + e.message); }
  (got && got.data.lite === true && got.data.x === 1 && got.data.mo === ctx.require('./utils/lite.js').motionCls() && gotC && gotC.data.lite === true) ? ok('L4', '安卓桩下页面自带 lite:false 被注入改成 true（组件同）') : ng('L4', '注入后 页面 lite=' + (got && got.data.lite) + ' 组件 lite=' + (gotC && gotC.data.lite));
})();

// L5
(function () {
  const miss = [];
  const SHARED_FROZEN = ['components/ai-confirm/', 'components/oksign/'];   // 也挂在冻结页（millstock / wxtask）上，单列不改
  const dirs = fs.readdirSync(path.join(ROOT, 'components')).map(n => 'components/' + n + '/');
  for (const d of dirs) {
    const f = d + 'index.wxss';
    if (!fs.existsSync(path.join(ROOT, f)) || isFrozen(d) || SHARED_FROZEN.includes(d)) continue;
    const s = strip(rd(f));
    if (!/backdrop-filter:\s*blur/.test(s)) continue;
    if (!/\.(lite|lt)\b[^{]*\{[^}]*backdrop-filter:\s*none/.test(s) && !/@import/.test(s)) miss.push(f);
  }
  const sh = strip(rd('components/sheet/index.wxss'));
  if (!/\.sheet\.lite\{[^}]*backdrop-filter:none/.test(sh) || /\.sheet-band\{[^}]*backdrop-filter:\s*blur/.test(sh)) miss.push('sheet 默认款 .lite 面板去模糊（问110-03：顶带不再有模糊）');
  const tb = strip(rd('custom-tab-bar/index.wxss')), tw = rd('custom-tab-bar/index.wxml'), tj = strip(rd('custom-tab-bar/index.js'));
  if (!/\.bar\.lt, \.aib\.lt \{[^}]*backdrop-filter: none/.test(tb)) miss.push('底栏 .bar/.aib 降级');
  if ((tw.match(/lite && !old \? 'lt'/g) || []).length !== 2) miss.push('底栏 wxml 两处 lt 类');
  if ((tj.match(/old: cur === '\/pages\/stock\/index'|old = cur === '\/pages\/stock\/index'/g) || []).length !== 2) miss.push('底栏按路由认看板（old）');
  miss.length ? ng('L5', '没降级：' + miss.join('、')) : ok('L5', '非冻结组件 blur 都有 .lite 去模糊；sheet 默认款、底栏（看板除外）有降级');
})();

console.log(bad ? `❌ d1311 ${bad} 项不通过` : '✅ d1311 全部通过');
process.exit(bad ? 1 : 0);
