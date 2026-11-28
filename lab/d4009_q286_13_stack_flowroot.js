// -*- coding: utf-8 -*-
// d4009 · 问286-批6-13：钱包叠卡 .s-stack 必须自成格式化上下文（flow-root），最前卡内联 margin-top 不外漏，后卡不透出残字
// 钉住：add、add-tool 两处 .s-stack 都含 display:flow-root；最前卡内联 margin-top 仍在（结构不变）
// 反证：撤 flow-root → 变红
const fs = require('fs'), path = require('path');
const R = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages', p), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const stack = css => { const m = css.match(/\.s-stack\{([^}]*)\}/); return m ? m[1] : ''; };
const chk = (css, wx, tag) => {
  ok(/display:\s*flow-root/.test(stack(css)), tag + ' .s-stack 含 display:flow-root');
  ok(/index === salesTodo\.length - 1 \? 'margin-top:'/.test(wx), tag + ' 最前卡内联 margin-top 结构未改（由 flow-root 圈住）');
};
for (const d of ['add', 'add-tool']) chk(R(d + '/index.wxss'), R(d + '/index.wxml'), d);
const stripped = R('add/index.wxss').replace(/display:flow-root;/, '');
ok(!/display:\s*flow-root/.test(stack(stripped)), '反证：撤 flow-root → 判红（红即有效）');
if (bad) { console.log('❌ d4009 有失败 ' + bad); process.exit(1); }
console.log('✅ d4009 全部通过');
