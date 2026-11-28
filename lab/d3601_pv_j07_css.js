// -*- coding: utf-8 -*-
// d3601 · 2026-10-24 问085 J07 落地核图补：aiask 无痕暗灰样式曾被未闭合的注释吞掉（整页不转暗）；
//   断言在「剥掉注释之后」的样式里仍有 .page.incog 暗灰渐变与 .lite 降级帧；带撤修反证。
const fs = require('fs'), path = require('path');
const css = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/aiask/index.wxss'), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
let n = 0, bad = 0;
function t(name, f, src, undo) {
  n++; let good = !!f(src), why = '';
  if (good && undo) { const s2 = src.replace(undo[0], undo[1]); if (s2 === src) { good = false; why = '（反证撤不动）'; } else if (f(s2)) { good = false; why = '（反证未变红）'; } }
  console.log((good ? '  ✅ ' : '  ❌ ') + name + why); if (!good) bad++;
}
// 注释必须成对
t('样式注释成对闭合（无吞规则的悬空注释）', c => { let i = 0; for (;;) { const a = c.indexOf('/*', i); if (a < 0) return true; const b = c.indexOf('*/', a + 2); const m = c.indexOf('/*', a + 2); if (b < 0 || (m >= 0 && m < b)) return false; i = b + 2; } }, css, [/J07 无痕提问（照 J07-无痕提问\.png）([^\n]*?)； \*\//, '$&XX /*']);
t('剥注释后仍有暗灰整页渐变', c => /\.page\.incog\{[^}]*linear-gradient\(180deg,#575C66,#3A3D43/.test(strip(c)), css, [/；\s\*\//, '；']);
t('剥注释后仍有无痕玻璃与 lite 降级帧', c => { const s = strip(c); return /\.page\.incog \.bar\{/.test(s) && /\.page\.v8\.incog\.lite\{[^}]*background:#3A3D43/.test(s); }, css, [/；\s\*\//, '；']);
t('无痕下快捷钮无方框（常规与简版）', c => /\.page\.v8\.incog \.qp, \.page\.v8\.incog\.lite \.qp\{[^}]*background:none;[^}]*border:none/.test(strip(c)), css, [/\.page\.v8\.incog \.qp, /, '.page.v8.incog .zz, ']);
t('J10 待核是琥珀胶囊（常规琥珀渐变与字色、lite 实底）', c => { const s = strip(c); return /\.wkh\{[^}]*color:#7A5A12[^}]*rgba\(250,236,196/.test(s) && /\.page\.v8\.lite \.wkh\{[^}]*background:#F6E7BC/.test(s); }, css, [/\.page\.v8\.lite \.wkh/, '.page.v8.lite .zz']);
console.log('共 ' + n + ' 项，失败 ' + bad); process.exit(bad ? 1 : 0);
