// d5166 · 落地清单 23/24/173/179（问205-01～12）：经营报告 起止日期整串不截；问810 改令：跌一律静态绿 var(--down)，无紫流光、无动画、无 lite 分支。
// 反证：改回去必须变红。末行「共 N 项，通过 M，失败 K」
const fs = require('fs'), path = require('path');
const W = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/report/index.wxss'), 'utf8');
const rule = (css, sel) => { const i = css.indexOf('\n' + sel + '{'); return i < 0 ? '' : css.slice(i, css.indexOf('}', i) + 1); };
function check(css) {
  const o = [], ok = (n, c) => o.push([n, !!c]);
  ok('1 起止日期 .dv 不折行不截', /white-space:nowrap/.test(rule(css, '.dv')));
  ok('2 在库行比较 .lcmp.dn 跌绿 var(--down)（问810：不再用灰）', /var\(--down\)/.test(rule(css, '.lcmp.dn')) && !/--gray|--red|--in\b/.test(rule(css, '.lcmp.dn')));
  ok('3 .aic .cv.dn／.cmpr .cv.dn 静态绿 var(--down)、无渐变无动画（问810）', /color:var\(--down\)/.test(rule(css, '.aic .cv.dn,.cmpr .cv.dn')) && !/lgflow|gradient|animation|--red|--in\b/.test(rule(css, '.aic .cv.dn,.cmpr .cv.dn')));
  ok('4 lite 与减弱动效分支整段不再有（统一静态）', !/\.lite \.aic \.cv\.dn/.test(css) && !/prefers-reduced-motion: reduce\)\{ \.aic \.cv\.dn/.test(css) && !/prefers-reduced-motion:\s*reduce\)\s*\{\s*\.aic \.cv\.dn/.test(css) && !/lgflow/.test(css));
  ok('5 经营报告页 .dn 相关规则不再有 --red（涨红只在 .up）', !/\.(lcmp|aic \.cv|cmpr \.cv)\.dn\{[^}]*--(red|in)\b/.test(css) && /\n\.dn\{color:var\(--down\);\}/.test(css) && /\n\.up\{color:var\(--up\);\}/.test(css));
  return o;
}
const M = { '反1 .dv 允许折行': ['white-space:nowrap;overflow:visible;font-variant-numeric', 'white-space:normal;overflow:visible;font-variant-numeric', [1]],
  '反2 在库行跌改回灰': ['.lcmp.dn{color:var(--down);}', '.lcmp.dn{color:var(--gray);}', [2]],
  '反3 差值改回红': ['.aic .cv.dn,.cmpr .cv.dn{color:var(--down);}', '.aic .cv.dn,.cmpr .cv.dn{color:var(--red);}', [3, 5]],
  '反3b 差值加回流光': ['.aic .cv.dn,.cmpr .cv.dn{color:var(--down);}', '.aic .cv.dn,.cmpr .cv.dn{color:var(--down);animation:lgflow 6s linear infinite;}', [3, 4]],
  '反4 加回 lite 分支': ['.aic .cu{', '.lite .aic .cv.dn,.lite .cmpr .cv.dn{ color:var(--sand-12); }\n.aic .cu{', [4]] };
let p = 0, f = 0;
check(W).forEach(x => { console.log((x[1] ? '  ✅ ' : '  ❌ ') + x[0]); x[1] ? p++ : f++; });
for (const k of Object.keys(M)) { const [a, b, want] = M[k]; if (W.indexOf(a) < 0) { console.log('  ❌ ' + k + '：锚点不在'); f++; continue; }
  const red = check(W.replace(a, b)).map((x, i) => (x[1] ? 0 : i + 1)).filter(Boolean); const hit = want.every(w => red.indexOf(w) >= 0);
  console.log((hit ? '  ✅ ' : '  ❌ ') + k + '：变红 ' + JSON.stringify(red)); hit ? p++ : f++; }
console.log('共 ' + (p + f) + ' 项，通过 ' + p + '，失败 ' + f); process.exit(f ? 1 : 0);
