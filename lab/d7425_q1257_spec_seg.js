// -*- coding: utf-8 -*-
// d7425 · 问1257 看板「规格结存」和流水台账视图规格名拆段对齐（Φ 后 2rpx、直径数字等宽槽、× 两侧各 2rpx、米按档对齐）。
// 只改显示：底层规格串不动；客户现货（pg-spot）、合计行、结算等其他页不动。
// 反证：D7425_MUT=1 去掉 sseg 下发、模板退回整串、拿掉等宽槽，演练必须红。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), MUT = !!process.env.D7425_MUT;
let n = 0, bad = 0; const t = (m, c) => { n++; if (!c) { bad++; console.log('  ❌ ' + m); } else console.log('  ✓ ' + m); };
const rd = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
let sSeg = rd('miniprogram/utils/specseg.js');
let sJs = rd('miniprogram/pages/stock/index.js'), sXml = rd('miniprogram/pages/stock/index.wxml'), sCss = rd('miniprogram/pages/stock/index.wxss');
let lJs = rd('miniprogram/pages/list/index.js'), lXml = rd('miniprogram/pages/list/index.wxml'), lCss = rd('miniprogram/pages/list/index.wxss');
const tXml = rd('miniprogram/pages/list-tool/index.wxml'), tJs = rd('miniprogram/pages/list-tool/logic.js');
const spot = rd('miniprogram/components/pg-spot/index.wxml');
if (MUT) {
  sSeg = sSeg.replace('(\\d+)米', '(\\d+)M');
  sJs = sJs.replace('sseg: specSeg(specShort(r._id)),', ''); lJs = lJs.replace('sseg: specSeg(specShort(r.spec)),', '');
  sXml = sXml.replace('wx:if="{{item.sseg}}"', 'wx:if="{{false}}"'); lXml = lXml.replace('wx:if="{{item.sseg}}"', 'wx:if="{{false}}"');
  sCss = sCss.replace('width:.54em', 'width:auto'); lCss = lCss.replace('margin-right:2rpx', 'margin-right:0');
}
console.log('\n【d7425】问1257 规格名对齐');
const m = { exports: {} }; new Function('module', sSeg)(m); const { specSeg } = m.exports;
const j = x => JSON.stringify(x);
t('Φ12×9米 → 直径 1,2、长度 9', j(specSeg('Φ12×9米')) === j({ kind: '', dia: [{ c: '1', i: 0 }, { c: '2', i: 1 }], len: [{ c: '9', i: 0 }] }));
t('Φ28×12米 → 长度两位', ((specSeg('Φ28×12米') || {}).len || []).map(x => x.c).join('') === '12');
t('盘螺Φ10 → 带前缀、无长度段', (specSeg('盘螺Φ10') || {}).kind === '盘螺' && (specSeg('盘螺Φ10') || {}).len === null && ((specSeg('盘螺Φ10') || { dia: [] }).dia).map(x => x.c).join('') === '10');
t('高线Φ6 同理', (specSeg('高线Φ6') || {}).kind === '高线');
t('认不出的整串返回 null（页面退回原显示）', specSeg('螺纹钢') === null && specSeg('') === null && specSeg(null) === null);
// 问1276-03 重钉：台账页 Φ／× 间距由 2rpx 改 0 是问1081-44（cca44820f）有意为之；看板仍 2rpx。按页钉确切值，不是放宽
for (const [nm, js, xml, css, mg] of [['看板', sJs, sXml, sCss, '2rpx'], ['台账', lJs, lXml, lCss, '0']]) {
  t(nm + '：页面引 specseg 并给行带 sseg', /require\('\.\.\/\.\.\/utils\/specseg\.js'\)/.test(js) && /sseg: specSeg\(specShort\(/.test(js));
  t(nm + '：模板有拆段结构（直径段、长度段、逐位槽），认不出退回整串', /class="[a-z0-9 ]*sgn" wx:if="\{\{item\.sseg\}\}"/.test(xml) && /sg-dia/.test(xml) && /sg-len/.test(xml) && /sg-d"/.test(xml) && /wx:else>\{\{item\.sshort\}\}/.test(xml));
  t(nm + '：样式——数字等宽槽 .54em、Φ 与 × 间距为 ' + mg + '、不裁切', /\.sg-d\{display:inline-block;width:\.54em/.test(css) && new RegExp('\\.sgn \\.sg-p\\{margin-right:' + mg + ';').test(css) && new RegExp('\\.sgn \\.sg-x\\{margin-right:' + mg + ';').test(css) && /sgn\{display:flex;align-items:baseline;white-space:nowrap;overflow:visible/.test(css));
}
t('台账孪生页（list-tool）同步', /sg-len/.test(tXml) && /sseg: specSeg/.test(tJs));
t('客户现货 pg-spot 不动', !/sgn|sseg/.test(spot));
t('台账合计行不动', /<view class="lspec2 lsl">合计<\/view>/.test(lXml));
t('底层规格串不动：spec 字段仍是原串', /spec: r\._id,\s*\n\s*sshort/.test(sJs) && /spec: r\.spec,\s*\n\s*sshort/.test(lJs));
console.log(bad ? 'd7425 失败 ' + bad + ' 项' : 'd7425 全过 ' + n + ' 项');
process.exit(bad ? 1 : 0);
