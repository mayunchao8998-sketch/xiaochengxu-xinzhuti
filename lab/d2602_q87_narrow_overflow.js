// 演练 d2602 · 问087 320pt 窄屏数字不折行、不出框（aiask：提醒卡日期与两格数、我的卡数格、回答数格、周计数）。
// 一、静态：被修的规则必须在；反证＝把规则改回旧样子，同一断言必须变红（只在内存里改）。
// 二、渲染：320pt(640px)／430pt(860px) 渲染真 wxml，逐个含数字的叶子节点查不折行、不出父框；提示句与标签（wnx／sck）本来就允许折行，除外。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const { rd, rule, ok, done } = require('./d2590_lib');
const t = (name, f, txt, undo) => { ok(!!f(txt), name); ok(!f(undo(txt)), name + ' · 反证：撤修后变红'); };
const c = rd('pages/aiask/index.wxss');
t('日期 .wnt 不折行且不被挤', s => { const r = rule(s, '.wnt'); return /white-space:\s*nowrap/.test(r) && /flex-shrink:\s*0/.test(r); }, c, s => s.replace(/\.wnt\s*\{[^}]*\}/, '.wnt{ }'));
t('.wnl 可收缩 min-width:0', s => /min-width:\s*0/.test(rule(s, '.wnl')), c, s => s.replace(/(\.wnl\s*\{[^}]*)min-width:\s*0;?/, '$1'));
t('提醒卡数格 .wnc 可收缩', s => /min-width:\s*0/.test(rule(s, '.wnc')), c, s => s.replace(/(\.wnc\s*\{[^}]*)min-width:\s*0;?/, '$1'));
t('提醒卡数字 .wnv 不折行', s => /white-space:\s*nowrap/.test(rule(s, '.wnv')), c, s => s.replace(/(\.wnv\s*\{[^}]*)white-space:\s*nowrap;?/, '$1'));
// 问1000 尾：依据 问439／440 去「我的数」，样式随功能删除；旧判据原文留作注释，新判据＝这些类在 aiask wxss 里不得存在（只许更严），各附反证（把死规则加回即红）
// 旧判据原文：t('我的卡数格 .scc 可收缩', s => /min-width:\s*0/.test(rule(s, '.scc')), c, s => s.replace(/(\.scc\s*\{[^}]*)min-width:\s*0/, '$1min-width:auto'));
// 旧判据原文：t('我的卡数字 .scv 不折行', s => /white-space:\s*nowrap/.test(rule(s, '.scv')), c, s => s.replace(/(\.scv\s*\{[^}]*)white-space:\s*nowrap;?/, '$1'));
// 旧判据原文：t('我的卡数字 .scv 基础字号已 ≤ 32rpx（不高于原 320pt 降档值）', s => { const m = rule(s, '.scv').match(/font-size:\s*(\d+)rpx/); return !!m && +m[1] <= 32; }, c, s => s.replace(/(\.scv\s*\{[^}]*)font-size:\s*\d+rpx/, '$1font-size:36rpx'));
// 旧判据原文：t('我的卡右数 .scm 不折行', s => /white-space:\s*nowrap/.test(rule(s, '.scm')) && /flex-shrink:\s*0/.test(rule(s, '.scm')), c, s => s.replace(/(\.scm\s*\{[^}]*)white-space:\s*nowrap;?/, '$1'));
const noCls = (name, re, undoAdd) => { const f = s => !(new RegExp(re + '(?![\\w-])[^{}]*\\{')).test(s.rg(/\/\*[\s\S]*?\*\//g, '')); ok(f(s0), name); ok(!f(s0 + undoAdd), name + ' · 反证：把死规则加回即红'); };
const s0 = c;
noCls('我的卡死类 .scc／.scv／.scm 在 aiask wxss 里不得存在', '\\.(scc|scv|scm)', '\n.scc{ min-width:0; }');
noCls('我的卡死类 .stk／.sc／.scg 在 aiask wxss 里不得存在', '\\.(stk|sc|scg)', '\n.page.v8 .mnv .stk{ display:flex; }');
t('列表值 .lv 不折行不收缩', s => { const r = rule(s, '.lv'); return /white-space:\s*nowrap/.test(r) && /flex-shrink:\s*0/.test(r); }, c, s => s.replace(/(\.lv\s*\{[^}]*)white-space:\s*nowrap;?/, '$1'));
t('周计数 .qnum 不折行', s => /white-space:\s*nowrap/.test(rule(s, '.q .qnum')), c, s => s.replace(/(\.q \.qnum\s*\{[^}]*)white-space:\s*nowrap;?/, '$1'));
t('320pt 以下提醒卡数字降档', s => /问087[^\n]*\n@media \(max-width:340px\)\s*\{[\s\S]*?\.page \.wnv\{ font-size:40rpx/.test(s), c, s => s.replace(/\.page \.wnv\{ font-size:40rpx; \}/, ''));
// 问164（二、我的数：叠卡改分组列表，右数 32/600、展开数格 .scv 28/600）：.scv 基础字号已不高于原先 320pt 降档值（32rpx），不再需要单独的窄屏降档规则；字号上限用基础规则判，反证＝改回 36rpx 必红；真宽渲染（下方 320／430）照旧逐叶子查不折行不出框
t('数据截至时间 .uvn 不折行', s => /white-space:\s*nowrap/.test(rule(s, '.uvn')), c, s => s.replace(/\.uvn\{[^}]*\}/, ''));
t('数据截至整行 .uvw 占满（三格宽放不下时间）', s => /width:\s*100%/.test(rule(s, '.usedx.uvw')), c, s => s.replace(/\.usedx\.uvw\{[^}]*\}/, ''));
ok(!/text-overflow:\s*ellipsis/.test(rule(c, '.wnt') + rule(c, '.wnv') + rule(c, '.scv')), '不用省略号');

(async () => {
  const { run } = require('./render_f087');
  const r = await run({ widths: [640, 860], only: ['wnote', 'wnote-lite', 'mine', 'mine-hide', 'stress-mine', 'ask-answer', 'ask-answer-lite', 'ask-drawer', 'ask-longnum', 'stress-today', 'today'] });
  const keys = Object.keys(r);
  ok(keys.length >= 20, '渲染帧数 ' + keys.length + ' ≥ 20（含 320 与 430 两个宽）');
  ok(keys.some(k => /@640$/.test(k)) && keys.some(k => /@860$/.test(k)), '两个宽都渲了');
  const bad = [];
  keys.forEach(k => r[k].forEach(x => { if (!/^(wnx|sck)$/.test(x.cls)) bad.push(k + ' ' + x.cls + ' ' + x.t); }));
  ok(bad.length === 0, '数字不折行、不出父框' + (bad.length ? '：' + bad.join('；') : ''));
  done('d2602');
})().catch(e => { console.error(e); process.exit(1); });
