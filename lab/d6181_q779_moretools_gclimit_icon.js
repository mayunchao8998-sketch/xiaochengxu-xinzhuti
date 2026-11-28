// -*- coding: utf-8 -*-
// d6181（问780）：更多工具「预付额度」图标不空白——moretools.wxss 补 .mic.gclimit，图与 pages/mine 同一张（同一个内联 svg），同三层玻璃写法。
// 反证：删掉该规则，断言必须变红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
// 2026-11-16 问1104-33 重钉：问807（f8476a10b／2372779bc）把全站图标集中到 styles/icons.wxss（app.wxss 统一 @import），各页不再各抄一份 base64；
//   「更多工具预付额度图标不空白」的现行判据：icons.wxss 里 .mic.gclimit 有 --ic 图、且在统一的 background-image:var(--ic) 组里；moretools.wxss 不许自己另写一份 gclimit（防两处图不一致）；app.wxss 引了 icons.wxss。
const IC = fs.readFileSync(path.join(R, 'styles/icons.wxss'), 'utf8'), mt = fs.readFileSync(path.join(R, 'pages/aimem/moretools.wxss'), 'utf8'), wx = fs.readFileSync(path.join(R, 'pages/aimem/moretools.wxml'), 'utf8'), app = fs.readFileSync(path.join(R, 'app.wxss'), 'utf8');
const def = s => /(?:^|\n)\.mic\.gclimit\{--ic:url\("data:image\/svg\+xml,[^")]{20,}"\)/.test(s);
const grp = s => /(?:^|\n)(\.mic\.g[a-z]+,)+[^{\n]*\.mic\.gclimit[^{\n]*\{background-image:var\(--ic\)\}/.test(s);
const good = (ic, m) => def(ic) && grp(ic) && !/\.mic\.gclimit/.test(m);
ok(/class="mic gclimit"/.test(wx), 'moretools.wxml 里预付额度用 mic gclimit');
ok(/@import "\.\/styles\/icons\.wxss"/.test(app), 'app.wxss 统一引入 styles/icons.wxss');
ok(good(IC, mt), 'icons.wxss 有 .mic.gclimit 的 --ic 图并在 background-image:var(--ic) 组内；moretools.wxss 不另抄');
ok(!good(IC.replace(/\n\.mic\.gclimit\{[^\n]*/, ''), mt), '反证：删掉图标定义，断言变红');
ok(!good(IC.replace('.mic.gclimit,.mic.grecap', '.mic.grecap'), mt), '反证：从统一出图组里去掉 gclimit，断言变红');
ok(!good(IC, mt + '\n.mic.gclimit{background-image:url("data:image/svg+xml;base64,AAAA")}'), '反证：moretools 另抄一份，断言变红');
console.log(fail ? '❌ d6181 失败 ' + fail + ' 项（通过 ' + pass + '）' : '✅ d6181 全部通过（共 ' + pass + ' 条）');
process.exit(fail ? 1 : 0);
