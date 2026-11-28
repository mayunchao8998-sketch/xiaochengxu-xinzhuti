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

// d5176 · 落地B2 组③ list：执行结果去外卡、列表去外卡、「11-03 前」不再灰胶囊、右上范围纯字（行261／296／310）
const L = rd('pages/aitrade/list.wxss'), W = rd('pages/aitrade/list.wxml');
anti('列表无外卡玻璃', t => !/(^|\n)\.list\{[^}]*(backdrop-filter|box-shadow)/.test(t) && /\.list\{ overflow:hidden; \}/.test(t), L, t => t.replace('.list{ overflow:hidden; }', '.list{ border-radius:32rpx; overflow:hidden; box-shadow:var(--sh-glass); }'));
anti('执行结果无外卡玻璃', t => /\.exc\{ overflow:hidden; padding:8rpx 0; \}/.test(t), L, t => t.replace('.exc{ overflow:hidden; padding:8rpx 0; }', '.exc{ border-radius:32rpx; padding:8rpx 32rpx; box-shadow:var(--sh-glass); }'));
anti('「11-03 前」纯字不带底', t => { const r = rule(t, '.chip'); return r && !/background/.test(r) && !/border-radius/.test(r); }, L, t => t.replace('.chip{ display:inline-block; white-space:nowrap; font-size:var(--fs-1); color:var(--gray); padding:8rpx 0;', '.chip{ display:inline-block; white-space:nowrap; font-size:var(--fs-1); color:var(--gray); background:rgba(118,112,104,.14); padding:8rpx 0;'));
anti('右上范围纯字', t => { const r = rule(t, '.scope'); return r && !/background/.test(r) && !/border-radius/.test(r); }, L, t => t.replace('.scope{ font-size:var(--fs-1); color:var(--gray); padding:8rpx 0;', '.scope{ font-size:var(--fs-1); color:var(--gray); padding:8rpx 24rpx; background:rgba(118,112,104,.12);'));
anti('行距走细线不靠卡内边距', t => /\.row\{[^}]*padding:32rpx 0;/.test(t) && /border-bottom:1rpx solid/.test(rule(t, '.row')), L, t => t.replace('padding:32rpx 0;', 'padding:32rpx 32rpx;'));
ok(/goOutcome/.test(W) && /建议结果账/.test(W), '「建议结果账」入口在（领导／运维、公司范围）');
ok(/class="seg segt"/.test(W) && /class="sg segi/.test(W), '分段仍走共享轨道（问329）');
done('d5176');
