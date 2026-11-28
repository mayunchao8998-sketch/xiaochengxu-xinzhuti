// d3833 问094-6-19：深灰实心按钮改青瓷染色液态玻璃
//   断言：.rembtn .aia .aigo .amba 四个选择器——半透明青瓷渐变＋backdrop-filter＋青瓷字，不含深灰实色；各有 lite 帧（实色浅青瓷，可读）
//   反证：判据函数对「深灰实心」样例判红、对参照 .fqg 判绿
const fs = require('fs'), path = require('path');
const css = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'report', 'index.wxss'), 'utf8');
let fail = 0, pass = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
const rule = (sel, src) => { const re = new RegExp('(^|\\n)' + sel.replace(/[.]/g, '\\.') + '\\{([^}]*)\\}'); const r = src.match(re); return r ? r[2] : ''; };
const SOLID = /#6A747E|#555F69|#5b6470|#5F6368|var\(--ondark\)/i;
const glass = b => /linear-gradient\(158deg,rgba\(92,170,172,\.\d+\),rgba\(255,255,255,\.\d+\)\)/.test(b) && /backdrop-filter:blur/.test(b) && /color:var\(--cel-ink\)/.test(b) && !SOLID.test(b);
['.rembtn', '.amba', '.aia', '.aigo'].forEach(s => { const b = rule(s, css); ok(b && glass(b), '断言：' + s + ' 青瓷染色玻璃、无深灰实色'); });
ok(/\.lite \.rembtn\{[^}]*#E1F0EF/.test(css) && /\.lite \.amba\{[^}]*#E1F0EF/.test(css) && /\.aiwrap\.lite \.aia,\.lite \.aigo\{[^}]*#E1F0EF/.test(css), '断言：三处 lite 帧改浅青瓷实色');
ok(!/lite \.(rembtn|amba|aia|aigo)\{[^}]*#5F6368/.test(css), '反证：lite 帧不再是深灰 #5F6368');
ok(!glass('background:linear-gradient(#6A747E,#555F69); color:var(--ondark);'), '反证：判据对深灰渐变判红');
ok(!glass('background:#5b6470; color:var(--ondark);'), '反证：判据对深灰实心判红');
ok(glass(rule('.aia', css)), '反证：判据对参照 .aia 判绿（.fqg 已无玻璃，改用现行定稿的 .aia）');
ok(!glass(rule('.aia', css).replace(/-webkit-backdrop-filter:blur\(16px\);backdrop-filter:blur\(16px\);/g, '')), '反证：判据对去掉 blur 的 .aia 判红');
ok(!glass(rule('.aia', css).replace('color:var(--cel-ink)', 'color:var(--cel-11)')), '反证：判据对青底改回青字（--cel-11）判红，问1061-02 青底字统一 --cel-ink');
console.log(fail ? `❌ d3833 有 ${fail} 处失败` : `✅ d3833 全过（${pass} 项）`);
process.exit(fail ? 1 : 0);
