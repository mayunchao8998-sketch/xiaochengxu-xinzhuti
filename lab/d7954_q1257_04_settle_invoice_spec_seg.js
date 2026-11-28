// -*- coding: utf-8 -*-
// d7954 · 问1257-04 结算页／结算半屏／结算 pg／开票页／开票半屏 规格名拆段（只改显示，底层 sshort 不动，看板首屏 recon 缺口行不动）。
// 反证：D7954_MUT=1 去掉 sseg 下发、模板退回整串、拿掉等宽槽，演练必须红。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), MUT = !!process.env.D7954_MUT;
let n = 0, bad = 0; const t = (m, c) => { n++; if (!c) { bad++; console.log('  ❌ ' + m); } else console.log('  ✓ ' + m); };
const rd = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const P = 'miniprogram/pages/';
const JS = [P + 'settle/index.js', P + 'add-tool/logic-settle.js', P + 'add-tool/sheets/settle-sheet/index.js', P + 'add-tool/sheets/invoice-sheet/index.js', P + 'invoice/index.js'];
const RS = [P + 'settle/index.wxml', P + 'add-tool/pg-settle/index.wxml', P + 'add-tool/sheets/settle-sheet/index.wxml'];
const GS = [P + 'invoice/index.wxml', P + 'add-tool/sheets/invoice-sheet/index.wxml'];
const CSS = [P + 'settle/index.wxss', P + 'add-tool/pg-settle/index.wxss', P + 'add-tool/sheets/settle-sheet/index.wxss', P + 'invoice/index.wxss', P + 'add-tool/sheets/invoice-sheet/index.wxss'];
console.log('\n【d7954】问1257-04 结算／开票 规格名拆段');
for (const f of JS) {
  let s = rd(f); if (MUT) s = s.replace(/sseg: specSeg\(/g, 'sseX: (');
  const a = (s.match(/sshort: specShort\(/g) || []).length, b = (s.match(/sseg: specSeg\(specShort\(/g) || []).length;
  t(f + '：引 specseg 且每处 sshort 都带 sseg（' + a + '/' + b + '）', /require\('[./]+\/utils\/specseg\.js'\)/.test(s) && a > 0 && a === b);
}
for (const f of RS) {
  let s = rd(f); if (MUT) s = s.replace(/wx:if="\{\{(r|item)\.sseg\}\}"/g, 'wx:if="{{false}}"');
  const w = (s.match(/class="rs sgn" wx:if="\{\{(?:r|item)\.sseg\}\}"/g) || []).length, e = (s.match(/class="rs" wx:else>\{\{(?:r|item)\.sshort\}\}/g) || []).length;
  t(f + '：每处 .rs 有拆段分支并退回整串（' + w + '/' + e + '）', w > 0 && w === e && !/class="rs">\{\{(r|item)\.sshort\}\}/.test(s) && /sg-dia/.test(s) && /sg-len/.test(s));
}
for (const f of GS) {
  let s = rd(f); if (MUT) s = s.replace('wx:if="{{item.sseg}}"', 'wx:if="{{false}}"');
  t(f + '：.gspec 有拆段分支并退回整串', /class="gspec"><block wx:if="\{\{item\.sseg\}\}">/.test(s) && /<block wx:else>\{\{item\.sshort\}\}<\/block>/.test(s) && /sg-len/.test(s));
}
for (const f of CSS) {
  let s = rd(f); if (MUT) s = s.replace('width:.54em', 'width:auto');
  t(f + '：等宽槽 .54em、不裁切', /\.sg-d\{display:inline-block;width:\.54em/.test(s) && /sgn\{display:flex;align-items:baseline;white-space:nowrap;overflow:visible/.test(s));
}
t('看板首屏 recon 缺口行不动', !/sseg/.test(rd(P + 'stock/index.wxml').split('\n').slice(334, 346).join('\n')));
t('客户现货 pg-spot 不动', !/sgn|sseg/.test(rd('miniprogram/components/pg-spot/index.wxml')));
console.log(bad ? 'd7954 失败 ' + bad + ' 项' : 'd7954 全过 ' + n + ' 项');
process.exit(bad ? 1 : 0);
