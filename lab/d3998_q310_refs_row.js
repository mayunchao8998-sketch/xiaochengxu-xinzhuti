// d3998 · 问310：@ 引用胶囊不许住在输入条里挤输入框，要在输入条上方一行（可换行）。反证：胶囊塞回输入条／去掉换行／行放到输入条下面，对应断言必变红。末行「共 N 项，通过 M，失败 K」
const path = require('path'), fs = require('fs');
const P = path.join(__dirname, '..', 'miniprogram/pages/aiask/');
const SRC = { wxml: fs.readFileSync(P + 'index.wxml', 'utf8'), wxss: fs.readFileSync(P + 'index.wxss', 'utf8') };
function check(S) {
  const o = [], ok = (n, c) => o.push([n, !!c]);
  const t = S.wxml.slice(S.wxml.indexOf('<template name="inbar">'));
  const barAt = t.indexOf('<view class="bar {{down'), barEnd = t.indexOf('</block>', barAt);
  const bar = t.slice(barAt, barEnd), rowAt = t.indexOf('class="cdrow"'), chAt = t.indexOf('class="cdch"');
  ok('1 输入条（.bar）里没有引用胶囊 .cdch', barAt > 0 && bar.indexOf('cdch') < 0);
  ok('2 引用胶囊在 .cdrow 行里', rowAt > 0 && chAt > rowAt && chAt < barAt);
  ok('3 .cdrow 在输入条上方（先于 .bar）', rowAt > 0 && rowAt < barAt);
  ok('4 .cdrow 无胶囊时不占位（wx:if cdRefs.length）', /class="cdrow" wx:if="\{\{cdRefs\.length\}\}"/.test(t));
  ok('5 .cdrow 可换行且页边 32rpx', /\.cdrow\{[^}]*flex-wrap:\s*wrap[^}]*margin:\s*0 32rpx/.test(S.wxss));
  const ch = (S.wxss.match(/\.cdch\{[^}]*\}/) || [''])[0];
  ok('6 .cdch 不再带上下 16rpx 外距撑高输入条行（margin 上为 0）', /margin:\s*0 16rpx 16rpx 0/.test(ch));
  ok('7 .cdch 热区外扩仍在（.cdch::after）', /\.cdch::after\{/.test(S.wxss));
  return o;
}
let pass = 0, fail = 0;
check(SRC).forEach(([n, c]) => { console.log((c ? '  ✅ ' : '  ❌ ') + n); c ? pass++ : fail++; });
const chip = '        <view class="cdch" wx:for="{{cdRefs}}" wx:key="*this" data-l="{{item}}" bindtap="cdDropRef" aria-role="button">{{item}}</view>\n';
const MUTS = {
  '反1 胶囊塞回输入条': ['wxml', chip + '      </view>\n      <view class="bar {{down', null, [1, 2]],
  '反2 行放到输入条下面': ['wxml', '      <view class="cdrow" wx:if="{{cdRefs.length}}">', '      <view class="cdrowx" wx:if="{{cdRefs.length}}">', [2, 3, 4]],
  '反3 去掉换行': ['wxss', '.cdrow{ display:flex; flex-wrap:wrap;', '.cdrow{ display:flex; flex-wrap:nowrap;', [5]],
  '反4 胶囊外距改回上下 16': ['wxss', 'height:56rpx; margin:0 16rpx 16rpx 0;', 'height:56rpx; margin:16rpx 16rpx 16rpx 0;', [6]]
};
for (const k of Object.keys(MUTS)) {
  const [f, a, b, want] = MUTS[k];
  if (b === null) {   // 反1：把胶囊从 .cdrow 里搬回 .bar 里
    const w = SRC.wxml, i = w.indexOf(chip); if (i < 0) { console.log('  ❌ ' + k + '：锚点不在'); fail++; continue; }
    const w2 = w.replace(chip, '').replace('<textarea class="inp"', chip + '<textarea class="inp"');
    const red = check({ wxml: w2, wxss: SRC.wxss }).map((x, j) => x[1] ? 0 : j + 1).filter(Boolean);
    const hit = want.every(x => red.indexOf(x) >= 0); console.log((hit ? '  ✅ ' : '  ❌ ') + k + '：变红 ' + JSON.stringify(red)); hit ? pass++ : fail++; continue;
  }
  if (SRC[f].indexOf(a) < 0) { console.log('  ❌ ' + k + '：锚点不在'); fail++; continue; }
  const S2 = Object.assign({}, SRC, { [f]: SRC[f].replace(a, b) });
  const red = check(S2).map((x, j) => x[1] ? 0 : j + 1).filter(Boolean), hit = want.every(x => red.indexOf(x) >= 0);
  console.log((hit ? '  ✅ ' : '  ❌ ') + k + '：变红 ' + JSON.stringify(red)); hit ? pass++ : fail++;
}
console.log('共 ' + (pass + fail) + ' 项，通过 ' + pass + '，失败 ' + fail);
process.exit(fail ? 1 : 0);
