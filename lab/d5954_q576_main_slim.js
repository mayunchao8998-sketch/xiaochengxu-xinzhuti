// 问576 再补：主包瘦身三处搬家的结构钉。
// ① ai-card 拷进 prices／profit／report 三个分包、ubcells 拷进 ledgerdraft／report 两个分包：副本逐字节一致、主包旧址无、页引用新址；
// ② proxysheet 从主包 components/ 挪进 pages/add-tool/sheets/，pages/mine 做跨分包异步组件（componentPlaceholder），lazyCodeLoading 开着、mine 预加载含 add-tool；
// ③ 挪走的组件仍可用（require 路径都解析得到、wxml 引用的子组件在 json 里登记）。反证：改一份副本一字节／拿掉占位／拿掉预加载，必红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
const ex = f => fs.existsSync(path.join(MP, f));
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
function run(R, tag) {
  const out = [];
  const same = (fs_, what) => { const b = fs_.map(f => R(f)); out.push([what + ' 副本逐字节一致', b.every(x => x === b[0])]); };
  for (const e of ['index.js', 'index.json', 'index.wxml', 'index.wxss']) same(['prices', 'profit', 'report'].map(p => `pages/${p}/components/ai-card/${e}`), 'ai-card ' + e);
  same(['ledgerdraft', 'report'].map(p => `pages/${p}/ubcells.js`), 'ubcells');
  out.push(['主包 components/ai-card、utils/ubcells.js 旧址已无', !ex('components/ai-card') && !ex('utils/ubcells.js')]);
  for (const p of ['prices', 'profit', 'report']) out.push([`pages/${p}/index.json 引用自己分包里的 ai-card`, R(`pages/${p}/index.json`).includes(`"/pages/${p}/components/ai-card/index"`)]);
  for (const p of ['ledgerdraft', 'report']) out.push([`pages/${p}/ledgerdraft.js 用同目录 ubcells`, R(`pages/${p}/ledgerdraft.js`).includes("require('./ubcells.js')")]);
  const mj = JSON.parse(R('pages/mine/index.json'));
  out.push(['mine 引用分包里的 proxysheet', mj.usingComponents.proxysheet === '/pages/add-tool/sheets/proxysheet/index']);
  out.push(['mine 给 proxysheet 设了占位（跨分包异步组件）', !!(mj.componentPlaceholder && mj.componentPlaceholder.proxysheet === 'view')]);
  const app = JSON.parse(R('app.json'));
  out.push(['app.json lazyCodeLoading＝requiredComponents', app.lazyCodeLoading === 'requiredComponents']);
  out.push(['mine 预加载含 add-tool 分包', ((app.preloadRule['pages/mine/index'] || {}).packages || []).includes('pages/add-tool')]);
  out.push(['主包 components/proxysheet 旧址已无', !ex('components/proxysheet')]);
  const pj = R('pages/add-tool/sheets/proxysheet/index.js');
  const reqs = [...pj.matchAll(/require\('([^']+)'\)/g)].map(m => m[1]);
  out.push(['proxysheet 的 require 都解析得到', reqs.length > 0 && reqs.every(r => ex(path.posix.normalize(path.posix.join('pages/add-tool/sheets/proxysheet', r))))]);
  out.push(['proxysheet 的子组件 sheet 登记在 json', R('pages/add-tool/sheets/proxysheet/index.json').includes('"/components/sheet/index"')]);
  return out;
}
for (const [m, c] of run(rd)) ok(c, m);
// 反证
const mut = (file, fn) => f => f === file ? fn(rd(f)) : rd(f);
for (const [name, R, key] of [
  ['改一份 ai-card 副本一字节', mut('pages/profit/components/ai-card/index.wxss', s => s + ' '), 'ai-card index.wxss 副本'],
  ['改一份 ubcells 副本一字节', mut('pages/report/ubcells.js', s => s + ' '), 'ubcells 副本'],
  ['拿掉 mine 的占位', mut('pages/mine/index.json', s => s.replace('"proxysheet": "view"', '"x": "view"')), '占位'],
  ['拿掉 app 的 lazyCodeLoading', mut('app.json', s => s.replace('"lazyCodeLoading"', '"lazyX"')), 'lazyCodeLoading'],
  ['拿掉 mine 预加载 add-tool', mut('app.json', s => s.replace(/("pages\/mine\/index":\s*\{[^}]*?)"pages\/add-tool",?\s*/, '$1')), '预加载'],
]) { const bad = run(R).filter(([, c]) => !c).map(([m]) => m); ok(bad.some(m => m.includes(key.split(' ')[0]) || m.includes(key)), '反证：' + name + ' 必红（红在：' + (bad[0] || '无') + '）'); }
console.log('d5954：通过 ' + pass + '、失败 ' + fail); process.exit(fail ? 1 : 0);
