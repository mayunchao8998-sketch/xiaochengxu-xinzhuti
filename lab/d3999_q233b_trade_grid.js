// d3999 · 问233 同类扫：aitrade/list 数格（条目 .grid、执行结果 .exg）长数不许压叠或被截——可换行、格不撑出、数字不折行。反证：撤掉换行／格 flex:1 定宽／数字可折行
const path = require('path'), fs = require('fs');
const P = path.join(__dirname, '..', 'miniprogram/pages/aitrade/');
const SRC = { wxss: fs.readFileSync(P + 'list.wxss', 'utf8'), wxml: fs.readFileSync(P + 'list.wxml', 'utf8'), stats: fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/aistats/index.wxss'), 'utf8') };
const rule = (s, sel) => (s.match(new RegExp('(?:^|\\n)' + sel.replace(/\./g, '\\.') + '\\{([^}]*)\\}')) || ['', ''])[1];
function check(S) {
  const o = [], ok = (n, c) => o.push([n, !!c]);
  const g = rule(S.wxss, '.grid'), gc = rule(S.wxss, '.gc'), gv = rule(S.wxss, '.gv');
  const eg = rule(S.wxss, '.exg'), egc = rule(S.wxss, '.exgc'), xv = rule(S.wxss, '.xv');
  ok('1 条目 .grid 可换行', /flex-wrap:\s*wrap/.test(g));
  ok('2 条目 .gc 可收缩（min-width:0）', /min-width:\s*0/.test(gc));
  ok('3 条目 .gv 数字不折行', /white-space:\s*nowrap/.test(gv));
  ok('4 执行结果 .exg 同行不换行（问267-5：同行各格等分一行，由数据按行切开）', /flex-wrap:\s*nowrap/.test(eg));
  ok('5 执行结果 .exgc 同行各格等分（flex:1 1 0、max-width:none、min-width:0），列对齐', /flex:\s*1 1 0/.test(egc) && /max-width:\s*none/.test(egc) && /min-width:\s*0/.test(egc));
  ok('6 执行结果 .exgc 列间留 16rpx 内距', /padding-right:\s*16rpx/.test(egc));
  ok('7 执行结果 .xv 数字不折行', /white-space:\s*nowrap/.test(xv));
  ok('8 条目 .gc 两格一行（flex:0 0 50%＋max-width:50%），列对齐、落单格落第一列不拉宽', /flex:\s*0 0 50%/.test(gc) && /max-width:\s*50%/.test(gc));
  ok('9 条目 .grid 整行（flex:0 0 100%）：数格不再挤在标题与大数之间的窄列里', /flex:\s*0 0 100%/.test(g));
  const w = S.wxml, nAt = w.indexOf('class="num"'), gAt = w.search(/class="grid[ "]/), mAt = w.indexOf('class="mid"');
  ok('10 条目 .grid 与 .mid 同级（在 .num 之后），不在 .mid 里', nAt > 0 && gAt > nAt && mAt > 0 && w.slice(mAt, nAt).search(/class="grid[ "]/) < 0);
  const nm = rule(S.wxss, '.num'), nu = rule(S.wxss, '.nu');
  ok('11 右上大数与单位同一行不断（.num 横排 nowrap，.nu nowrap）', /flex-direction:\s*row/.test(nm) && /white-space:\s*nowrap/.test(nm) && /white-space:\s*nowrap/.test(nu));
  ok('12 .row 可换行（数格独占一行）', /flex-wrap:\s*wrap/.test(rule(S.wxss, '.row')));
  ok('13 aistats 窄屏数格落单格落第一列、不拉宽', /\.nq:not\(\.rcells\) \.nc:last-child:nth-child\(odd\)\{[^}]*flex:\s*0 0 50%[^}]*max-width:\s*50%/.test(S.stats));
  const tt = rule(S.wxss, '.tt'), ttls = [...S.wxss.matchAll(/(?:^|\n)\.ttl\{([^}]*)\}/g)].map(m => m[1]).join(' '), hd = rule(S.wxss, '.head');
  ok('14 条目标题 .tt 中文不拆字（word-break:keep-all，放不下才 anywhere）', /word-break:\s*keep-all/.test(tt) && /overflow-wrap:\s*anywhere/.test(tt));
  ok('15 页标题 .ttl 不折行、.head 可换行（范围胶囊落下一行，不把「议」挤单行）', /white-space:\s*nowrap/.test(ttls) && /flex-wrap:\s*wrap/.test(hd));
  const pl = rule(S.wxss, '.pills'), hw = S.wxml.slice(S.wxml.indexOf('class="head"'), S.wxml.indexOf('class="off"'));
  ok('16 页标题右侧两枚胶囊同组（.pills 同一行不拆，flex-shrink:0），放不下整组换行', /class="pills"/.test(hw) && (hw.match(/class="scope/g) || []).length === 2 && hw.indexOf('class="pills"') < hw.indexOf('class="scope"') && /display:\s*flex/.test(pl) && /flex-shrink:\s*0/.test(pl));
  return o;
}
let pass = 0, fail = 0;
check(SRC).forEach(([n, c]) => { console.log((c ? '  ✅ ' : '  ❌ ') + n); c ? pass++ : fail++; });
const MUTS = {
  '反1 条目 .grid 不换行': ['.grid{display:flex;flex-wrap:wrap;', '.grid{display:flex;', [1]],
  '反2 .exg 改回可换行': ['.exg{display:flex;flex-wrap:nowrap;', '.exg{display:flex;flex-wrap:wrap;', [4]],
  '反3 .exgc 改回随内容定宽': ['.exgc{flex:1 1 0;max-width:none;', '.exgc{flex:1 1 auto;', [5]],
  '反4 .xv 数字可折行': ['tabular-nums;white-space:nowrap;}\n.xv.warm', 'tabular-nums;}\n.xv.warm', [7]],
  '反5 .gv 数字可折行': ['color:var(--numink);white-space:nowrap;}', 'color:var(--numink);}', [3]],
  '反6 条目 .gc 改回不定宽': ['flex:0 0 50%;max-width:50%;min-width:0;box-sizing:border-box;padding-right:16rpx;', 'min-width:0;margin-right:40rpx;', [8]],
  '反7 数格塞回 .mid 窄列': ['flex:0 0 100%;box-sizing:border-box;padding-left:32rpx;', 'box-sizing:border-box;', [9]],
  '反8 大数改回竖排（单位掉到下一行）': ['flex-direction:row;align-items:baseline;white-space:nowrap;', 'flex-direction:column;align-items:flex-end;', [11]],
  '反10 条目标题改回可拆字': ['.tt{word-break:keep-all;overflow-wrap:anywhere;', '.tt{', [14]],
  '反11 页标题可折行': ['.ttl{min-width:0;white-space:nowrap;', '.ttl{min-width:0;', [15]],
  '反12 胶囊拆出组外': ['.pills{display:flex;flex-shrink:0;', '.pills{display:block;', [16]],
  '反9 aistats 落单格拉宽': ['.nq:not(.rcells) .nc:last-child:nth-child(odd){ flex:0 0 50%; max-width:50%; }', '.nq:not(.rcells) .nc:last-child:nth-child(odd){ flex:1 1 100%; }', [13], 'stats']
};
for (const k of Object.keys(MUTS)) {
  const [a, b, want, f] = MUTS[k];
  if ((SRC[f || 'wxss']).indexOf(a) < 0) { console.log('  ❌ ' + k + '：锚点不在'); fail++; continue; }
  const red = check(Object.assign({}, SRC, { [f || 'wxss']: SRC[f || 'wxss'].replace(a, b) })).map((x, j) => x[1] ? 0 : j + 1).filter(Boolean), hit = want.every(x => red.indexOf(x) >= 0);
  console.log((hit ? '  ✅ ' : '  ❌ ') + k + '：变红 ' + JSON.stringify(red)); hit ? pass++ : fail++;
}
console.log('共 ' + (pass + fail) + ' 项，通过 ' + pass + '，失败 ' + fail);
process.exit(fail ? 1 : 0);
