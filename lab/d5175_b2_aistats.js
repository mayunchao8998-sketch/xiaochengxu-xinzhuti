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

// d5175 · 落地B2 组②：aistats 百分号进标签（行200／206）、KPI 卡内小数格四格并排不换行（行65／71）；去卡（259／294／303）按问282 不做
const J = rd('pages/aistats/index.js'), X = rd('pages/aistats/index.wxml'), S = rd('pages/aistats/index.wxss');
anti('pct 返回不带 %', t => /const pct = v => \(v === null \|\| v === undefined \? '—' : String\(Math\.round\(v \* 10\) \/ 10\)\)/.test(t), J, t => t.replace("String(Math.round(v * 10) / 10))", "(Math.round(v * 10) / 10) + '%')"));
anti('识别准确率单位进标签', t => /k: '识别准确率（%）'/.test(t) && /l: '规则（%）'/.test(t), J, t => t.replace('识别准确率（%）', '识别准确率'));
anti('预判命中率单位进标签', t => /k: '预判命中率（%）'/.test(t), J, t => t.replace('预判命中率（%）', '预判命中率'));
anti('按功能成功率数值不带 %', t => /String\(Math\.round\(s\.byAction\[k\]\.ok \/ s\.byAction\[k\]\.calls \* 100\)\)/.test(t), J, t => t.replace("String(Math.round(s.byAction[k].ok / s.byAction[k].calls * 100))", "Math.round(s.byAction[k].ok / s.byAction[k].calls * 100) + '%'"));
anti('按功能表头成功（%）', t => /<text class="lo">成功（%）<\/text>/.test(t), X, t => t.replace('成功（%）', '成功'));
ok(!/\d\s*\+\s*'%'/.test(J.replace(/pctText[^\n]*/, '')), 'index.js 除额度进度外不再给数值拼 %');
anti('KPI 卡内小数格不换行并排', t => /\.kcard \.nq\{ flex-wrap:nowrap;/.test(t) && /\.kcard \.nq \.nc\{ flex:0 0 auto;/.test(t) && /\.kcard \.nq \.nl\{ white-space:nowrap; \}/.test(t), S, t => t.replace('.kcard .nq{ flex-wrap:nowrap;', '.kcard .nq{ flex-wrap:wrap;'));
// B 组 65/71（问282-64a 定稿）：风险提示格左半两行纵排、预判命中率格同一行
anti('风险提示格纵排（车牌不符一行、审批第二行）', t => /\.kcard \.nq\.kcol\{ flex-direction:column;/.test(t) && /\.kcard \.nq\.kcol \.nc, \.kcard \.nq\.kcol \.nc:first-child\{ padding-left:0; border-left:none; \}/.test(t), S, t => t.replace('.kcard .nq.kcol{ flex-direction:column;', '.kcard .nq.kcol{ flex-direction:row;'));
anti('仅风险提示格带 col', t => (t.match(/col: true/g) || []).length === 1 && /k: '风险提示次数', v: sep\(risk\), col: true/.test(t), J, t => t.replace('col: true', 'col: false'));
anti('wxml 挂 kcol', t => /nq ks \{\{item\.col \? 'kcol' : ''\}\}/.test(t), X, t => t.replace("'kcol'", "'x'"));
ok(S.lastIndexOf('.kcard .nq{ flex-wrap:nowrap') > S.indexOf('@media (max-width:360px)'), '并排规则排在窄屏 50% 换行规则之后（窄屏也不换行）');
// 问282：不去卡——深色统计块、按功能等卡仍在（本批不做 259／294／303）
ok(/class="kgrid tint"/.test(X) && /class="card g3 list"/.test(X), '问282：KPI 深色块与按功能卡保持（去卡不做）');
done('d5175');
