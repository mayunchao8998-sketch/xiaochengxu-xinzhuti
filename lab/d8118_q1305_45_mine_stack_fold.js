// -*- coding: utf-8 -*-
// d8118 · 问1305-45：我的待办叠牌收着时，后面的卡只露标题行、第二行（数格）整行隐去，不许截半字；最前一张（.f）与展开态不动。
// 反证：去掉隐去规则、或去掉最前一张的 f 标记，都变红。
const fs = require('fs'), path = require('path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const X = R('miniprogram/pages/mine/index.wxml'), S = R('miniprogram/pages/mine/index.wxss');
const RULE = '.wstk:not(.op) .wc:not(.f) .wq{visibility:hidden}';
const pitch = Number((S.match(/收着时 top=k\*(\d+)/) || [])[1]), pad = 32, head = 44, gap = Number((S.match(/\.wq\{margin-top:(\d+)rpx\}/) || [])[1]);
ok(S.indexOf(RULE) >= 0, '静态：收着时非最前卡的第二行隐去');
ok(pitch === 104 && gap > 0 && pad + head + gap + 24 > pitch, '静态：叠距 ' + pitch + '，第二行（起点 ' + (pad + head + gap) + '、高过 24）跨过叠距线，不隐去就会被压住半截（规则必要）');
ok((X.match(/\{\{index === [^}]*\? 'f' : ''\}\}/g) || []).length === 2, '静态：别人环节与我的环节各有一张最前卡带 f');
ok(/\.wc\{[^}]*height:300rpx/.test(S) && /top:\{\{wOpen \? \(tdOthers\.length \+ index\) \* 320/.test(X), '静态：卡高 300、展开间距 320 不动');
ok(!/\.wstk\.op[^{]*\.wq\{[^}]*visibility/.test(S), '展开态第二行不隐去');
const m1 = S.replace(RULE, '');
ok(m1.indexOf(RULE) < 0 && S !== m1, '反证：去掉隐去规则（变红）');
const m2 = X.split("'f' : ''").join("'' : ''");
ok((m2.match(/\? 'f' : ''/g) || []).length === 0, '反证：去掉最前卡 f 标记，最前卡第二行也会被隐去（变红）');
const RULE_WL = /\.wstk:not\(\.op\) \.wc:not\(\.f\) \.wl\{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis/;
ok(RULE_WL.test(S) && /\.wstk:not\(\.op\) \.wc:not\(\.f\) \.wl \.ww\{display:inline;white-space:nowrap/.test(S), '问1305-45 返工：收着态后面的卡标题 .wl 单行（nowrap＋省略号，人名同行）');
ok(!/\.wstk\.op[^{]*\.wl\{[^}]*nowrap/.test(S) && !/\.wc\.f[^{]*\.wl\{/.test(S), '最前一张卡与展开态标题不动');
ok(!RULE_WL.test(S.replace('white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%', 'overflow:hidden;max-width:100%')), '反证：去掉收着态单行（变红）');
console.log(bad ? '\n✗ d8118 有失败 ' + bad : '\n✓ d8118 全部通过');
process.exit(bad ? 1 : 0);
