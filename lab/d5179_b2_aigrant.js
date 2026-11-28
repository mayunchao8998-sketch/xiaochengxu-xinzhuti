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

// d5179 · 落地B2 组④ aigrant（行304／305）：去卡按问282 不做；分段青瓷与裁定 T1（问329 共享类、少青色）矛盾不做；汇总句与左小图标图上写不全不做——本演练只守这三条“不动”的边界
const W = rd('pages/aigrant/index.wxml'), C = rd('pages/aigrant/index.wxss');
anti('分段仍走共享轨道，页内不另写青瓷选中态', t => /class="seg segt"/.test(t) && (t.match(/class="segi/g) || []).length === 2, W, t => t.replace('class="seg segt"', 'class="seg"'));
anti('页内无青瓷分段选中规则', t => !/\.segi\.on[^\n]*(--k[bsc]|--cel-)/.test(t) && !/\.seg[^\n]*\.on[^\n]*(--kbp|--kbs)/.test(t), C, t => t + '\n.segi.on{ background:var(--kbs); }');
anti('问282：类别列表仍是整块玻璃（去卡不做）', t => /(^|\n)\.gl\{[^}]*backdrop-filter:blur\(48rpx\)/.test(t), C, t => t.replace('backdrop-filter:blur(48rpx); -webkit-backdrop-filter:blur(48rpx);', ''));
done('d5179');
