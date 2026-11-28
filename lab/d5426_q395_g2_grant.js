// 问395 G2：F392 行 255/256/291 aigrant 已放行与历史并卡、撤销色中性；385-21 提醒页新增入口行保留（审核改裁）。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram', 'pages');
const css = fs.readFileSync(path.join(MP, 'aigrant/index.wxss'), 'utf8');
const rm = fs.readFileSync(path.join(MP, 'aitrade/remind.wxml'), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) bad++; };
const rule = (s, sel) => { const m = s.match(new RegExp('^' + sel.replace(/[.]/g, '\\.') + '\\{([^}]*)\\}', 'm')); return m ? m[1] : ''; };
const flat = s => { const g = rule(s, '.gl'); return /background:\s*transparent/.test(g) && /box-shadow:\s*none/.test(g) && /border:\s*0/.test(g) && !/backdrop-filter/.test(g); };
const green = s => /color:\s*var\(--in\)/.test(rule(s, '.pc'));
ok(flat(css), '1 已放行／历史列表去卡：.gl 透明无边无影无模糊');
ok(!flat(css.replace(/^\.gl\{[^}]*\}/m, '.gl{ background:#fff; box-shadow:var(--sh-glass); }')), '1b 反证：套回玻璃卡变红');
ok(!green(css), '2 撤销胶囊不再绿字');
ok(green(css.replace(/(\.pc\{[^}]*?)color:var\(--sand-12\)/, '$1color:var(--in)')), '2b 反证：改回绿字变红');
ok(/\.pc::after\{[^}]*height:88rpx/.test(css), '3 撤销热区 88rpx 保留');
const rows = x => (x.match(/<view class="row"/g) || []).length;
ok(/wx:if="\{\{!rules\.length\}\}" bindtap="openSheet"/.test(rm) && rows(rm) === 4, '4 提醒页无规则时保留新增入口行（审核改裁：不去功能，照 J05 定稿占位行）');
ok(!/wx:if="\{\{!rules\.length\}\}" bindtap="openSheet"/.test(rm.replace('wx:if="{{!rules.length}}" bindtap="openSheet"', '')), '4b 反证：去掉入口行变红');
console.log(bad ? '\n❌ d5426 有失败 ' + bad : '\n✅ d5426 全过');
process.exit(bad ? 1 : 0);
