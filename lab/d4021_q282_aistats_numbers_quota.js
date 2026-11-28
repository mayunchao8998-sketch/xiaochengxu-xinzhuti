// -*- coding: utf-8 -*-
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
// 反证：pred 在原文上必须真、在注入回退后的文本上必须假
const anti = (name, pred, txt, mutate) => { ok(pred(txt), name + '：修后绿'); const t = mutate(txt); ok(t !== txt && !pred(t), name + '：撤修后红（反证）'); };
const done = id => { console.log(bad ? '\n❌ ' + id + ' ' + bad + ' 项不对' : '\n✅ ' + id + ' 全部通过（' + n + ' 项）'); process.exit(bad ? 1 : 0); };
// d4021 · 问282-64a aistats：subs 数字一律过 sep()；岗位额度五格带单位、三列网格按列对齐不落单；「查询审计」标题左缘与节标题对齐
const J = rd('pages/aistats/index.js'), X = rd('pages/aistats/index.wxml'), C = rd('pages/aistats/index.wxss');
const kpi = (J.match(/const kpi = \[[\s\S]*?\n      \];/) || [''])[0];
const subs = kpi.match(/subs: \[[^\n]*\]/g) || [];
const bareV = [];
subs.forEach(s => (s.match(/v: [^}]*\}/g) || []).forEach(v => { if (!/sep\(|pct\(/.test(v)) bareV.push(v); }));
ok(subs.length === 4 && bareV.length === 0, 'KPI 四格 subs 的数值全过 sep／pct（未过：' + bareV.join(' | ') + '）');
['成功（次）', '车牌不符（次）', '审批（次）', '已到期（条）', '共（条）'].forEach(l => ok(new RegExp("l: '" + l.replace(/[（）]/g, '\\$&') + "', v: sep\\(").test(J), l + ' 值过 sep'));
anti('撤 77 行成功次数 sep', t => /\{ l: '成功（次）', v: sep\(/.test(t), J, t => t.replace("l: '成功（次）', v: sep(", "l: '成功（次）', v: ("));
anti('撤 79 行 sep', t => /l: '车牌不符（次）', v: sep\(nz/.test(t) && /l: '审批（次）', v: sep\(nz/.test(t), J, t => t.replace("l: '审批（次）', v: sep(nz(s.l4.flagged))", "l: '审批（次）', v: nz(s.l4.flagged)"));
anti('撤 80 行 sep', t => /l: '已到期（条）', v: sep\(nz/.test(t) && /l: '共（条）', v: sep\(nz/.test(t), J, t => t.replace("l: '共（条）', v: sep(nz(s.b1.predictions))", "l: '共（条）', v: nz(s.b1.predictions)"));
const q = (X.match(/<view class="nq qg3">[\s\S]*?<view class="bar">/) || [''])[0];
const labels = (q.match(/<view class="nl">[^<]*</g) || []).map(s => s.replace(/<[^>]*>?/g, '').replace(/^.*>/, ''));
ok(/已用（次）/.test(q) && /已用（万 token）/.test(q) && !/class="nl">已用</.test(q), '两个「已用」都带单位进标签');
anti('已用补单位', t => !/class="nl">已用</.test(t), X, t => t.replace('已用（万 token）', '已用'));
ok((q.match(/class="nc"/g) || []).length === 5, '额度五格');
// 续合并4-6：钉点由 repeat(3,minmax(0,1fr)) 换成当前真实期望 auto auto auto（列宽按最长标签「已用（万 token）」定，标签不折行，见 d4963），精确匹配、不留二选一；并加 nowrap 钉
anti('五格走三列网格', t => /\.qsub \.nq\.qg3\{[^}]*display:grid[^}]*auto auto auto/.test(t) && /\.qg3 \.nc:nth-child\(3n\+1\)\{[^}]*border-left:none/.test(t), C, t => t.replace('display:grid;', ''));
anti('五格容器挂 qg3', t => /<view class="nq qg3">\s*<view class="nc"><view class="nl">已用（次）/.test(t), X, t => t.replace('nq qg3', 'nq'));
anti('查询审计标题左缘与 .glabel 同为 0 起', t => /\n\.sec\{ padding-left:0; padding-right:0; \}/.test(t), C, t => t.replace('.sec{ padding-left:0; padding-right:0; }', '.sec{ padding-left:32rpx; padding-right:32rpx; }'));
anti('AI 校对行数字过 sep', t => /n: sep\(s\.a2\.shadowed\)[^\n]*v: sep\(s\.a2\.flagged\)/.test(t), J, t => t.replace('n: sep(s.a2.shadowed)', 'n: s.a2.shadowed'));
anti('额度已用／额度次数过 sep', t => /usedCalls: sep\(used\.calls\), limCalls: lim \? sep\(lim\.calls\)/.test(t), J, t => t.replace('usedCalls: sep(used.calls)', 'usedCalls: used.calls'));
done('d4021');
