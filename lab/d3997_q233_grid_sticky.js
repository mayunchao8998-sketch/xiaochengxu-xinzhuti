// d3997 · 问233 同类：晨会数格长数压叠、横滚表吸顶首列盖邻列。
// 钉：①数格 4 格有 ≥9 位数、3 格有 ≥12 位数 → 每格带 t（整排两格一行），短数不带；wxml 两处数格都挂 .t；wxss .t 每格 50%、整排可换行、落单格占满、字号 ≥24rpx
//     ②表格吸顶首列：不透明实色底（含无痕），右内距 ≥32rpx 让邻列留白；.lite 与普通同一条规则（无透明覆盖）
// 反证：把每个修点改回去，对应断言必须变红。末行「共 N 项，通过 M，失败 K」
const path = require('path'), fs = require('fs');
const root = path.join(__dirname, '..'), P = 'miniprogram/pages/aiask/';
const aiText = require(path.join(root, P + 'aiText.js'));
const rd = f => fs.readFileSync(path.join(root, P + f), 'utf8');
const SRC = { js: rd('index.js'), wxml: rd('index.wxml'), wxss: rd('index.wxss') };
const cut = (js, from) => { const i = js.indexOf(from); return js.slice(i, js.indexOf('\n}\n', i) + 3); };
const R = (a, b) => ({ 项目: a, '': b });
const rule = (css, sel) => { const i = css.indexOf(sel + '{'); return i < 0 ? '' : css.slice(i, css.indexOf('}', i) + 1); };
function check(S) {
  const out = [];
  const ok = (n, c) => out.push([n, !!c]);
  let shape;
  try { shape = new Function('aiText', cut(S.js, 'function fmtCell') + cut(S.js, 'function shapeSell') + cut(S.js, 'function mkWk') + cut(S.js, 'function shapePc') + cut(S.js, 'function shape(d)') + '; return shape;')(aiText); } catch (e) { shape = null; }
  const g = t => (shape ? shape({ table: t }).grid : []);
  const allT = a => a.length > 0 && a.every(x => x.t === true), noT = a => a.length > 0 && a.every(x => !x.t);
  ok('1 四格含 12 位金额：整排带 t', allT(g([R('销售吨（吨）', '812.300'), R('销售额（元）', '3,123,456.78'), R('成本（元）', '2,987,654.32'), R('毛利（元）', '135,802.46')])));
  ok('2 四格含 9 位数：整排带 t（临界）', allT(g([R('a（元）', '1.000'), R('b（元）', '2.000'), R('c（元）', '3.000'), R('d（元）', '123,456.7')])));
  ok('3 四格都是短数：不带 t（不误伤）', noT(g([R('销售吨（吨）', '812.300'), R('销售额（元）', '1,234.56'), R('成本（元）', '9,876.54'), R('毛利（元）', '1,358.02')])));
  ok('4 三格含 12 位金额：整排带 t', allT(g([R('在库（吨）', '812.300'), R('货值（元）', '3,123,456.78'), R('可用（元）', '2,987,654.32')])));
  ok('5 三格 10 位数：不带 t（三格放得下）', noT(g([R('在库（吨）', '812.300'), R('货值（元）', '123,456.78'), R('可用（元）', '98,654.32')])));
  ok('6 两格长数：不带 t（两格本来就宽）', noT(g([R('销售额（元）', '3,123,456.78'), R('成本（元）', '2,987,654.32')])));
  ok('7 wxml 三处数格都挂 .t', (S.wxml.match(/class="gc \{\{g\.t \? 't' : ''\}\}" wx:for="\{\{(item|panel)\.grid\}\}"/g) || []).length === 3);
  const css = S.wxss;
  ok('8 .gc.t 每格占一半', /\.page\.v8 \.grid \.gc\.t\{[^}]*flex:1 1 50%/.test(css));
  ok('9 数格整排可换行', /\.page\.v8 \.grid\{ flex-wrap:wrap; \}/.test(css));
  ok('10 落单格落第一列：只占半格、不拉宽（flex:0 0 50%）', /\.gc\.t:last-child:nth-child\(odd\)\{[^}]*flex:0 0 50%[^}]*max-width:50%/.test(css) && !/\.gc\.t:last-child:nth-child\(odd\)\{[^}]*flex-basis:100%/.test(css));
  const sz = (rule(css, '.page.v8 .grid .gc.t > .gv.s').match(/font-size:(\d+)rpx/) || [])[1];
  ok('11 两格行里数字字号 ≥24rpx（不缩到看不清）', sz && +sz >= 24);
  const fc = rule(css, '.acard .tbc:first-child'), fb = (fc.match(/background:([^;}]+)/) || [])[1] || '', pr = (fc.match(/padding-right:(\d+)rpx/) || [])[1];
  ok('12 吸顶首列：sticky 且有实色底（非透明、非 rgba）', /position:sticky/.test(fc) && /^\s*#[0-9A-Fa-f]{6}\s*$/.test(fb));
  ok('13 吸顶首列右内距 ≥32rpx（邻列留白）', pr && +pr >= 32);
  ok('14 无痕下吸顶首列同样实色底', /\.page\.incog \.acard \.tbc:first-child\{[^}]*background:#[0-9A-Fa-f]{6}/.test(css));
  ok('15 .lite 没有把吸顶首列底改回透明', !/\.lite[^{]*\.tbc:first-child\{[^}]*background:(transparent|none|rgba)/.test(css));
  ok('16 落单格整体居中（margin 左右 auto），窄屏排法同', (css.match(/nth-child\(odd\)\{[^}]*margin-left:auto; margin-right:auto/g) || []).length >= 2);
  return out;
}
const base = check(SRC);
let pass = 0, fail = 0;
base.forEach(([n, c]) => { console.log((c ? '  ✅ ' : '  ❌ ') + n); c ? pass++ : fail++; });
const MUTS = {
  '反1 阈值改回永不触发': ['js', 'maxLen >= 9)', 'maxLen >= 99)', [1, 2]],
  '反2 三格阈值改松': ['js', 'cells.length === 3 && maxLen >= 12', 'cells.length === 3 && maxLen >= 99', [4]],
  '反3 四格阈值改成永远触发': ['js', 'cells.length >= 4 && maxLen >= 9', 'cells.length >= 4 && maxLen >= 0', [3]],
  '反4 wxml 去掉 .t 挂载': ['wxml', "class=\"gc {{g.t ? 't' : ''}}\" wx:for=\"{{item.grid}}\"", 'class="gc" wx:for="{{item.grid}}"', [7]],
  '反5 .t 每格不占一半': ['wxss', '.page.v8 .grid .gc.t{ flex:1 1 50%; }', '.page.v8 .grid .gc.t{ flex:1 1 0; }', [8]],
  '反6 整排不换行': ['wxss', '.page.v8 .grid{ flex-wrap:wrap; }', '.page.v8 .grid{ flex-wrap:nowrap; }', [9]],
  '反7 落单格拉宽占满整行': ['wxss', 'flex:0 0 50%; max-width:50%; margin-left:auto; margin-right:auto; border-right:none; }\n.page.v8 .grid .gc.t > .gv.s', 'flex-basis:100%; border-right:none; }\n.page.v8 .grid .gc.t > .gv.s', [10]],
  '反7b 落单格不居中': ['wxss', 'margin-left:auto; margin-right:auto; border-right:none; }\n.page.v8 .grid .gc.t > .gv.s', 'border-right:none; }\n.page.v8 .grid .gc.t > .gv.s', [16]],
  '反8 两格行字号缩到 20rpx': ['wxss', '.page.v8 .grid .gc.t > .gv.s{ font-size:40rpx;', '.page.v8 .grid .gc.t > .gv.s{ font-size:20rpx;', [11]],
  '反9 吸顶首列底改半透明': ['wxss', 'padding-right:32rpx; background:#F2F0EC; }', 'padding-right:32rpx; background:rgba(242,240,236,.5); }', [12]],
  '反10 吸顶首列不留右内距': ['wxss', 'padding-left:0; padding-right:32rpx;', 'padding-left:0; padding-right:0;', [13]],
  '反11 无痕首列底去掉': ['wxss', '.page.incog .acard .tbc:first-child{ background:#4A4E55; }', '.page.incog .acard .tbc:first-child{ background:none; }', [14]]
};
for (const k of Object.keys(MUTS)) {
  const [f, a, b, want] = MUTS[k];
  if (SRC[f].indexOf(a) < 0) { console.log('  ❌ ' + k + '：锚点不在（原文变了，反证失效）'); fail++; continue; }
  const S2 = Object.assign({}, SRC, { [f]: SRC[f].replace(a, b) });
  const r = check(S2), red = r.map((x, i) => (x[1] ? 0 : i + 1)).filter(Boolean);
  const hit = want.every(w => red.indexOf(w) >= 0);
  console.log((hit ? '  ✅ ' : '  ❌ ') + k + '：变红 ' + JSON.stringify(red));
  hit ? pass++ : fail++;
}
console.log('共 ' + (pass + fail) + ' 项，通过 ' + pass + '，失败 ' + fail);
process.exit(fail ? 1 : 0);
