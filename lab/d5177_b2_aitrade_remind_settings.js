// -*- coding: utf-8 -*-
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
// 反证：pred 在原文上必须真、在注入回退后的文本上必须假
const anti = (name, pred, txt, mutate) => { ok(pred(txt), name + '：修后绿'); const t = mutate(txt); ok(t !== txt && !pred(t), name + '：撤修后红（反证）'); };
const done = id => { console.log(bad ? '\n❌ ' + id + ' ' + bad + ' 项不对' : '\n✅ ' + id + ' 全部通过（' + n + ' 项）'); process.exit(bad ? 1 : 0); };
const rule = (css, sel) => { const m = css.match(new RegExp('(^|\\n)' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{[^}]*\\}')); return m ? m[0] : ''; };

// d5177 · 落地B2 组③ remind／settings：去外卡、图标去白圆底去金色、数格去小盒、「已结束」不灰胶囊、微信通知免打扰写「至」、手动扫描青瓷（行263／264／298／299／312／313）
const R = rd('pages/aitrade/remind.wxss'), S = rd('pages/aitrade/settings.wxss'), SJ = rd('pages/aitrade/settings.js'), RW = rd('pages/aitrade/remind.wxml'), SW = rd('pages/aitrade/settings.wxml');
['remind', 'settings'].forEach((pg, i) => {
  const C = i ? S : R;
  anti(pg + ' 分组去外卡', t => /\.grp\{ overflow:hidden; \}/.test(t) && !/(^|\n)\.grp\{[^}]*(backdrop-filter|box-shadow|background)/.test(t), C, t => t.replace('.grp{ overflow:hidden; }', '.grp{ border-radius:32rpx; overflow:hidden; box-shadow:var(--sh-glass); }'));
  anti(pg + ' 图标无白圆底无金色', t => { const r = rule(t, '.wic'); return r && !/background|box-shadow/.test(r) && !/amber/.test(r); }, C, t => t.replace('color:var(--sand-11); }   /* 行', 'color:var(--amber-7); background:#fff; }   /* 行'));
  anti(pg + ' 行无卡内左右边距', t => /\.row\{[^}]*padding:0;/.test(t), C, t => t.replace(/(\.row\{[^}]*)padding:0;/, '$1padding:0 32rpx;'));
});
anti('提醒数格去小盒', t => { const r = rule(t, '.qc-wg'); return r && !/background|box-shadow|border-radius/.test(r) && /\.qc-wg > view:first-child\{ padding-left:0; \}/.test(t); }, R, t => t.replace('.qc-wg{ display:flex; margin-top:16rpx; }', '.qc-wg{ display:flex; margin-top:16rpx; border-radius:24rpx; background:rgba(255,255,255,.6); }'));
anti('「已结束」纯字不灰胶囊', t => { const r = rule(t, '.qc-tag'); return r && !/background|border-radius/.test(r); }, R, t => t.replace('.qc-tag{ height:48rpx;', '.qc-tag{ padding:0 16rpx; border-radius:24rpx; background:rgba(120,126,134,.16); height:48rpx;'));
ok(/低于（吨）/.test(RW) && /剩余（小时）/.test(RW), '数格标签带单位（低于（吨）、剩余（小时））');
ok((RW.match(/<switch /g) || []).length >= 3, '提醒各行右侧开关在（switch 原生，真机渲染）');
anti('免打扰区间写「至」', t => /replace\(\/\\s\*\[～~\\-–—\]\\s\*\/, ' 至 '\)/.test(t), SJ, t => t.replace("' 至 '", "'～'"));
{ const f = SJ.match(/const quietText = [^\n]*/)[0]; const q = new Function('return ' + f.replace('const quietText = ', '').replace(/;\s*$/, ''))(); ok(q('22:00-07:00') === '22:00 至 07:00' && q('22:00～07:00') === '22:00 至 07:00' && q('') === '—', '免打扰各种分隔写法都变「22:00 至 07:00」，空为—'); }
anti('手动扫描青瓷主档', t => /\n\.bigbtn\{[^}]*background:var\(--kbp\)/.test(t) && /\n\.bigbtn::before\{[^}]*var\(--kep\)/.test(t), S, t => t.replace('background:var(--kbp); box-shadow:var(--kshp); -webkit-backdrop-filter', 'background:#eee; box-shadow:var(--kshp); -webkit-backdrop-filter'));
ok(/catchtap="onExt"/.test(SW) && /<switch checked="\{\{ext\}\}"/.test(SW), '微信通知行开关在');
done('d5177');
