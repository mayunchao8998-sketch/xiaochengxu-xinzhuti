// -*- coding: utf-8 -*-
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// d7386 问1004-36 前端半（对账三动作带 book、账本里不给记差异）＋问1004-70（custbook 窄屏数格）。静态断言，只许加严。
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0;
function ok(c, m) { if (c) console.log('  ✓ ' + m); else { bad++; console.log('  ✗ ' + m); } }
const js = rd('pages/import/components/stmt-check/index.js'), wx = rd('pages/import/components/stmt-check/index.wxml');
ok(/curbook\.js'\)\.get\(\)/.test(js) && /bk !== 'self' \? \{ book: bk \}/.test(js), '问1004-36 callSettle 统一在非自营时带 book');
ok((js.match(/callSettle\(\{ action: '(stmtRecon|stmtLog|stmtExport)'/g) || []).length === 4, '问1004-36 stmtRecon／stmtLog×2／stmtExport 四处调用都走 callSettle');
ok(!/wx\.cloud\.callFunction/.test(js.replace(/function callSettle[\s\S]*?\n\}\n/, '')), '问1004-36 组件内没有绕过 callSettle 的直调');
ok(/logOne\(\) \{\s*if \(this\.data\.inBook/.test(js) && /logDiff\(\) \{\s*if \(this\.data\.inBook/.test(js), '问1004-36 账本里 logOne／logDiff 直接不动');
ok((wx.match(/wx:if="\{\{!inBook\}\}"/g) || []).length === 2, '问1004-36 两个「记入差异」按钮在账本里不显示');
// 问1089-09：定稿预览只隐「记入差异」，「回填」照原样显示（结算页两份：pages/settle 与 add-tool/pg-settle）；反证见 D7386_MUT=apply（把回填也挂上 !inBook，必须变红）
['pages/settle/index.wxml', 'pages/add-tool/pg-settle/index.wxml'].forEach(f => {
  let t = rd(f); if (process.env.D7386_MUT === 'apply') t = t.replace('<button class="apply" loading="{{applying}}"', '<button class="apply" wx:if="{{!inBook}}" loading="{{applying}}"');
  const ap = (t.match(/<button class="apply"[^>]*>/) || [''])[0];
  ok(/回填/.test(t) && ap && !/inBook/.test(ap) && !/noMoney/.test(t), '问1089-09 ' + f + ' 「回填」按钮不随账本隐藏、也不随 noMoney 隐藏（集采带钱）');
  ok(/class="tri3-bar" wx:if="\{\{tri\.rows\.length && !inBook\}\}"/.test(t) && /slot="foot" wx:if="\{\{!inBook\}\}"/.test(t), '问1089-09 ' + f + ' 「记入差异」在账本里仍隐');
});
const w = rd('pages/custbook/index.wxss');
ok(/@media \(max-width:360px\)\{[^}]*\.bkr \.nmc\{[^}]*min-width:max-content/.test(w), '问1004-70 窄屏数格列不窄于自己的标签');
ok(/\{\{b\.k2\}\}/.test(rd('pages/custbook/index.wxml')) && /已占用＋应收/.test(rd('pages/custbook/fmt.js')), '问1004-70 标签文字不变');
console.log(bad ? '✗ 共 ' + bad + ' 条' : '✅ 全部通过');
process.exit(bad ? 1 : 0);
