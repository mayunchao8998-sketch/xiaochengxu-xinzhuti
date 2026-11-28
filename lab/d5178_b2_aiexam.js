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

// d5178 · 落地B2 组④ aiexam：错题页顶部「错题 N 道／上次错题 N 道」是数格；失分标签小字；详情页口径／数字／格式标签琥珀（行288／289／308／309）；去卡按问282 不做
const W = rd('pages/aiexam/wrong.wxml'), C = rd('pages/aiexam/wrong.wxss'), DW = rd('pages/aiexam/detail.wxml'), DC = rd('pages/aiexam/detail.wxss');
anti('错题数格：标签在上数字在下，单位进标签', t => /class="gk">\{\{split\}\}错题（道）<\/view><view class="gv">\{\{list\.length\}\}/.test(t) && /class="gk">上次错题（道）<\/view><view class="gv">\{\{prevWrong\}\}/.test(t) && !/segt/.test(t), W, t => t.replace('<view class="grid3 hg">', '<view class="seg segt">'));
anti('上次错题缺失时不出该格', t => /class="g1" wx:if="\{\{prevWrong !== null\}\}"/.test(t), W, t => t.replace(' wx:if="{{prevWrong !== null}}"', ''));
anti('列表失分标签小字不带底', t => /\.wtags \.wtag\{[^}]*padding:0;[^}]*background:none/.test(t), C, t => t.replace('.wtags .wtag{ padding:0; border-radius:0; background:none;', '.wtags .wtag{ padding:8rpx 16rpx; border-radius:24rpx; background:rgba(120,120,128,.14);'));
// 问1044 小标签纯字：详情 .wtag 去琥珀底（background:none）、只留 var(--warnfg) 字色；撤修＝换回琥珀底必红
anti('详情标签纯字（问1044，不再琥珀底）', t => { const b = (t.match(/\.wtag\{[^}]*\}/g) || []).join(''); return /background:none/.test(b) && /var\(--warnfg\)/.test(b) && !/rgba\(214,190,150/.test(b); }, DC, t => t.replace('.wtag{background:none;', '.wtag{background:rgba(214,190,150,.42);'));
ok(/<text class="wtag">\{\{item\.n\}\}<\/text>/.test(DW), '详情「没过」行仍是标签＋明细句同一行');
// 问282：不去卡
ok((DW.match(/class="card"/g) || []).length === 3 && /class="card"/.test(W), '问282：详情三张卡、错题列表卡保持（去卡不做）');
done('d5178');
