// d6202 · 问797：看板「用价对账」四列格里「保本货值」后的「待核」小角标不能压在标签上。
// 根因：页面不渲染单位副标签行（un），预览里角标浮在「标签／单位」两行之间的空隙；少了这行，角标 top:-32rpx 就落到标签行上。
// 改法：角标回到数字那一行（flex-wrap），跟在数字后面，放不下整个换到数字下一行；字号颜色不动。
// 反证：D6202_MUT=abs（角标回到绝对定位 top:-32rpx）／nowrap（数字行不 flex）都必须红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram');
const MUT = process.env.D6202_MUT || '';
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('FAIL ' + m); } else console.log('ok   ' + m); };
let css = fs.readFileSync(path.join(R, 'pages/stock/index.wxss'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
if (MUT === 'abs') css = css.replace(/\.rc \.ga \.bd\{[^}]*\}/, '.rc .ga .bd{top:-32rpx;right:8rpx;}');
if (MUT === 'nowrap') css = css.replace(/\.rc \.ga \.nm\{[^}]*\}/, '');
const prop = (sel, p) => { const out = []; css.replace(/([^{}]+)\{([^}]*)\}/g, (m, s, b) => { if (s.split(',').map(x => x.trim()).indexOf(sel) >= 0) { const mm = b.match(new RegExp('(?:^|[;\\s])' + p + ':\\s*([^;]+)')); if (mm) out.push(mm[1].trim()); } return m; }); return out.length ? out[out.length - 1] : ''; };
const num = v => parseFloat(v);
// 布局账（rpx）：label 行 28，nm 在其下 margin 8，行高 44；角标宽＝字数×18＋左右各 8
const LB = 28, NM_TOP = LB + num(prop('.rc .nm', 'margin-top')), NM_H = num(prop('.rc .nm', 'line-height')), BD_H = 24;
function layout(vw, numChars) {
  const rpx = vw / 750, gridW = (vw - 2 * 32 * rpx - 2 * 32 * rpx) / rpx, cell = gridW / 4, content = cell - 24 - 8;
  const numW = numChars * 30 * 0.56, bdW = 2 * 18 + 16, gap = num(prop('.rc .ga .nm', 'column-gap')) || 0;
  const abs = /absolute/.test(prop('.rc .bd', 'position')) && !/static/.test(prop('.rc .ga .bd', 'position'));
  const flex = /flex/.test(prop('.rc .ga .nm', 'display')) && /wrap/.test(prop('.rc .ga .nm', 'flex-wrap'));
  let y;   // 角标上沿（相对格顶）
  if (abs) y = NM_TOP + num(prop('.rc .ga .bd', 'top'));
  else if (!flex) y = numW + gap + bdW <= content ? NM_TOP : -1;   // 行内 nowrap：放不下就顶出格子压邻格（-1＝溢出）
  else y = numW + gap + bdW <= content ? NM_TOP + (NM_H - BD_H) / 2 : NM_TOP + NM_H;
  return { content, numW, bdW, y, sameLine: flex && numW + gap + bdW <= content };
}
for (const vw of [375, 320]) for (const chars of [6, 8, 10]) {
  const L = layout(vw, chars);
  ok(L.y >= LB, vw + 'px 数字 ' + chars + ' 位：角标上沿 ' + L.y.toFixed(0) + 'rpx ≥ 标签行底 ' + LB + 'rpx（不压标签）' + (L.sameLine ? '，跟在数字后' : '，换到数字下一行'));
}
ok(/static/.test(prop('.rc .ga .bd', 'position')), '数格里的角标不再绝对定位');
ok(num(prop('.rc .bd', 'font-size')) === 18 && /warnfg/.test(prop('.rc .bd', 'color')) && prop('.rc .bd', 'font-weight') === '600', '角标字号 18rpx、颜色、字重 600 不变');
ok(num(prop('.rc .nm', 'font-size')) === 30 && prop('.rc .nm', 'font-weight') === '600', '数字字号字重不变');
// 同类：全站「数格＋小角标」——别处的角标都在文档流里，不浮在标签行上
const hits = [['pages/stock/index.wxss', /\.ust \.bd\{[^}]*margin:8rpx 0 0/]];
hits.forEach(([f, re]) => ok(re.test(fs.readFileSync(path.join(R, f), 'utf8')), f + '：未结算数格的角标在数字下方流内排布'));
// 价目行：期数／最近一期 下面的「期」「日期」是定稿预览 gen093 里 cell(lb,un,…) 的单位副标签，页面照预览，不改
const wxml = fs.readFileSync(path.join(R, 'pages/stock/index.wxml'), 'utf8');
ok(/class="lb">期数<\/view><view class="un">期<\/view>/.test(wxml) && /class="lb">最近一期<\/view><view class="un">日期<\/view>/.test(wxml), '价目行与定稿预览一致（单位副标签另起一行），本项不改');
console.log(fail ? 'd6202 红 ' + fail : 'd6202 全绿'); process.exit(fail ? 1 : 0);
