// -*- coding: utf-8 -*-
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
// 反证：pred 在原文上必须真、在注入回退后的文本上必须假
const anti = (name, pred, txt, mutate) => { ok(pred(txt), name + '：修后绿'); const t = mutate(txt); ok(t !== txt && !pred(t), name + '：撤修后红（反证）'); };
const done = id => { console.log(bad ? '\n❌ ' + id + ' ' + bad + ' 项不对' : '\n✅ ' + id + ' 全部通过（' + n + ' 项）'); process.exit(bad ? 1 : 0); };
// d4022 · 问282-64d／64e 错题页：分段走共享灰轨道（.segt／.segi，同问329）、标签灰底小标签；详情同
const DC = rd('pages/aiexam/detail.wxss');
const W = rd('pages/aiexam/wrong.wxml'), C = rd('pages/aiexam/wrong.wxss'), D = rd('pages/aiexam/detail.wxml'), A = rd('app.wxss');
// 落地B2 行288／308（晚于问282）：错题页顶部由分段改为数格，d5178 另有反证；此处只保共享分段类仍在 app.wxss
ok(/class="grid3 hg"/.test(W) && !/segt/.test(W), '错题页顶部为数格、不再挂分段轨道');
anti('不再自带独立白胶囊规则', t => !/^\.sg\{/m.test(t) && !/^\.sg\.on/m.test(t) && !/\.lite \.sg/.test(t), C, t => t + '\n.sg{ background:rgba(255,255,255,.42); }');
anti('错题标签琥珀', t => /\.wtag\{[^}]*rgba\(214,190,150/.test(t) && /\.wtag\{[^}]*var\(--warnfg\)/.test(t), C, t => t.replace('rgba(214,190,150,.42); color:var(--warnfg); }', 'rgba(120,120,128,.14); }'));
// 问1044 小标签纯字：详情 .wtag 去琥珀底（background:none）、只留 var(--warnfg) 字色；撤修＝换回琥珀底必红
anti('详情标签纯字（问1044，不再琥珀底）', t => { const b = (t.match(/\.wtag\{[^}]*\}/g) || []).join(''); return /background:none/.test(b) && /var\(--warnfg\)/.test(b) && !/rgba\(214,190,150/.test(b); }, DC, t => t.replace('.wtag{background:none;', '.wtag{background:rgba(214,190,150,.42);'));
ok(/<text class="wtag">\{\{item\.n\}\}<\/text><text class="fw">/.test(D), '详情「没过」行：灰底小标签＋明细句同一行');
ok(/\.segt\{[^}]*rgba\(120,120,128/.test(A) && /\.segi\.on/.test(A), 'app.wxss 共享分段三类在');
done('d4022');
