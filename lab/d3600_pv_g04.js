// -*- coding: utf-8 -*-
// d3600 · 2026-10-24 问085 乙3 G04 落地核图补：aiprio 数字照 CLAUDE.md（元 2 位加千分位、吨 3 位）、库龄档药丸；带撤修反证。
const fs = require('fs'), path = require('path');
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const D = 'miniprogram/pages/aiprio/index.';
let n = 0, bad = 0;
function t(name, f, src, undo) {
  n++; let good = !!f(src), why = '';
  if (good && undo) { const s2 = src.replace(undo[0], undo[1]); if (s2 === src) { good = false; why = '（反证撤不动）'; } else if (f(s2)) { good = false; why = '（反证未变红）'; } }
  console.log((good ? '  ✅ ' : '  ❌ ') + name + why); if (!good) bad++;
}
const js = R(D + 'js'), wx = R(D + 'wxml'), ws = R(D + 'wxss');
const vm = require('vm');
const shape = code => { const c = { Page: () => {}, console, wx: {}, require: () => ({ askFull: () => Promise.resolve(null) }), getApp: () => ({}), setTimeout, clearTimeout, Date, Math }; vm.createContext(c); vm.runInContext(code, c); return c.shapePrio; };
const pr = { status: 'ok', unit: false, layerLabel: 'x', rows: [{ spec: '12x9', tons: 12345.6789, band: '31–60 天', daily: 1056.3, layers: [{ no: 1, price: 1000, tons: 40 }] }] };
t('吨 3 位加千分位', c => { const f = shape(c); return f && f(pr).rows[0].tons === '12,345.679' && f(pr).rows[0].layers[0].tons === '40.000'; }, js, [/ft\(x\.tons\)/, 'f(x.tons)']);
t('元 2 位加千分位（每日利息、进价）', c => { const f = shape(c); return f && f(pr).rows[0].daily === '1,056.30' && f(pr).rows[0].layers[0].price === '1,000.00'; }, js, [/daily: f\(x\.daily\)/, 'daily: String(x.daily)']);
t('库龄档药丸：模板挂 .bdp', c => /class="nmv bdp"/.test(c), wx, [/nmv bdp/g, 'nmv']);
t('库龄档药丸：样式圆角药丸且 lite 实底', c => /\.nmv\.bdp\{[^}]*border-radius:999rpx/.test(c) && /\.lite \.nmv\.bdp\{[^}]*background:#/.test(c), ws, [/\.lite \.nmv\.bdp/, '.lite .zz']);
t('层名写「层 n」', c => { const f = shape(c); return f && f(pr).rows[0].layers[0].k === '层 1'; }, js, [/'层 ' \+ l\.no/, "'第 ' + l.no + ' 层'"]);
t('不带「AI 建议」标签', c => !/ai-tag/.test(c), wx, [/<view class="shs"/, '<ai-tag text="AI 建议" /><view class="shs"']);
t('不显示「账面成本层，不是实物批次」说明字', c => !/layerLabel|class="lyp"/.test(c), wx, [/<\/view>\n  <block wx:if/, '<view class="lyp">{{layerLabel}}</view></view>\n  <block wx:if']);
t('出处是胶囊（含 lite 实底）', c => /\.shs\{[^}]*border-radius:999rpx/.test(c) && /\.lite \.shs\{[^}]*background:#/.test(c), ws, [/\.lite \.shs/, '.lite .zz']);
t('展开是单独一张卡（gl gx，主卡之外）', c => /<view class="gl gx" wx:if="\{\{open === item\.i\}\}">/.test(c) && c.indexOf('class="gl gx"') > c.indexOf('class="gl"') && !/<view class="ly" wx:if="\{\{open/.test(c), wx, [/class="gl gx"/, 'class="ly"']);
console.log('共 ' + n + ' 项，失败 ' + bad); process.exit(bad ? 1 : 0);
