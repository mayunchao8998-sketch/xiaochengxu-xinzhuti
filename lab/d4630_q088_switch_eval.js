// -*- coding: utf-8 -*-
// 问088 默认关开关评测（任务乙-18）。判什么：
//   ① 每个开关在本地桩上「开」时，专属探针题全过；「关」时探针至少有一道不过（先红后绿：开关确有作用，不是空转）；
//   ② 通用样本（dev＋heldout 共 321 题）开关由关到开，得分、轮数、字数、入字数逐项列出，回归题（关过开不过）点名；
//   ③ 反证：把探针改成恒真/恒假判据，本脚本的 ① 必须判红。
//   输出对比表 docs/问088-默认关开关评测-20261031.md。开关本身不动，建议只是供审核裁。线上不连，模型是确定性桩。
// 用法：UNITSTOCK_LEGACY_NEW=1 perl -e 'alarm 300; exec @ARGV' node lab/d4630_q088_switch_eval.js
const fs = require('fs'), path = require('path');
const S = require('./aieval/sw088.js'), P = require('./aieval/sw088_probes.js');
let ok = 0, bad = 0;
const t = (c, m) => { if (c) { ok++; console.log('  ✅ ' + m); } else { bad++; console.log('  ❌ ' + m); } };
const M23 = k => ({ m23: { [k]: true } });
const LIST = [
  { id: 'L017', name: 'ansfmt.ambRead（规格含糊注明按 X 查的）', probes: P.ambRead, flags: { ambRead: true } },
  { id: 'L043', name: 'ansfmt.sumDim（往来摘要多维数格）', probes: P.sumDim, flags: { sumDim: true } },
  { id: 'L143', name: 'ansfmt.pickIntent（含糊申请先问再提）', probes: P.pickIntent, flags: { pickIntent: true } },
  { id: 'L164', name: 'ansfmt.revLevel（改单核减分级拦下）', probes: P.revLevel, flags: { revLevel: true } },
  { id: 'L166', name: 'weekPart（周报四段分段研判）', probes: P.weekPart, flags: { weekPart: true } }
].concat(['remind', 'rules', 'qtpl', 'prefix', 'wide', 'draft2', 'draft3', 'proof', 'checklist'].map(k => ({ id: 'm23.' + k, name: 'm23.' + k, probes: P.m23[k], flags: M23(k) })))
 .concat([{ id: 'm23.keepTurns', name: 'm23.keepTurns=8', probes: P.m23.keepTurns, flags: { m23: { keepTurns: 8 } } }])
 .concat([{ id: 'AI_RAG_ROWS', name: '环境变量 AI_RAG_ROWS=1（长资料先摘原行）', probes: [], flags: null, env: { AI_RAG_ROWS: '1' } },
          { id: 'AI_RAG_MAP', name: '环境变量 AI_RAG_MAP=1（分块摘要）', probes: [], flags: null, env: { AI_RAG_MAP: '1' } },
          { id: 'AI_KB_LEX', name: '环境变量 AI_KB_LEX=1（知识库字面检索兜底）', probes: [], flags: null, env: { AI_KB_LEX: '1' } }]);
const CT = require('../cloudfunctions/ai/ctxedit.js');
const mk = n => Array.from({ length: n }, (_, i) => ({ role: 'tool', content: 'x'.repeat(1500) + i }));
const SUGG = r => {
  const gO = r.off.g, gN = r.on.g, d = gN.score - gO.score;
  if (r.flips.length) return '不开：通用样本有 ' + r.flips.length + ' 题回归（' + r.flips.slice(0, 3).join('、') + '）';
  if (r.probeN === 0) return d >= 0 && gN.rounds === gO.rounds ? '桩上无差异（需真模型/真文件才能体现），交审核按线上抽样裁' : '桩上有差异，交审核裁';
  if (gN.rounds > gO.rounds * 1.2) return '轮数多 ' + (gN.rounds - gO.rounds) + '，成本升，按需开';
  return d >= 0 ? '可开：探针达成，通用样本不降' : '不开：通用样本降';
};
(async () => {
  const rows = [], base = { g: await S.pass(S.GENERAL, null, null) };
  for (const it of LIST) {
    const off = { g: base.g, p: await S.pass(it.probes, null, null) };
    const r = await S.compare(it.id, it.probes, it.flags, it.env || null, off);
    r.probeN = it.probes.length; r.title = it.name; rows.push(r);
    if (it.probes.length) {
      t(r.on.p.score === it.probes.length, it.id + ' 开：探针 ' + r.on.p.score + '/' + it.probes.length + ' 全过');
      t(r.off.p.score < it.probes.length, it.id + ' 关：探针不全过（' + r.off.p.score + '/' + it.probes.length + '）——开关确有作用');
    } else t(r.on.g.n === r.off.g.n && r.on.g.n >= 300, it.id + ' 通用样本两侧同题数 ' + r.on.g.n);
    console.log('     关→开 通用 得分 ' + r.off.g.score + '→' + r.on.g.score + ' 轮数 ' + r.off.g.rounds + '→' + r.on.g.rounds + ' 字数 ' + r.off.g.chars + '→' + r.on.g.chars + ' 回归 ' + r.flips.length);
  }
  // m23.clearTools：桩工具结果不足 3000 字阈值，端到端题触发不了，改用单元探针（直接调 ctxedit.clear）
  { const a = mk(6), b = mk(6).map(m => Object.assign({}, m, { content: 'y' })), n1 = CT.clear(a), n2 = CT.clear(b);
    t(n1 === 3 && a.filter(m => m.content === CT.STUB).length === 3, 'm23.clearTools 单元：6 条大结果清掉最旧 3 条、留最近 3 条');
    t(n2 === 0, 'm23.clearTools 单元：结果很短（省不到 3000 字）不清');
    const pr = await S.compare('m23.clearTools', [], M23('clearTools'), null, { g: base.g, p: [] }); pr.probeN = 0; pr.title = 'm23.clearTools（端到端桩结果太短触发不了，见单元探针）'; rows.push(pr);
    console.log('     clearTools 通用 得分 ' + pr.off.g.score + '→' + pr.on.g.score + ' 轮数 ' + pr.off.g.rounds + '→' + pr.on.g.rounds + ' 回归 ' + pr.flips.length); }
  // 反证：判据换成恒真，「关时探针不全过」必须变红
  const fake = P.ambRead.map(c => Object.assign({}, c, { check: () => true }));
  const rf = await S.pass(fake, null, null);
  t(!(rf.filter(x => x.pass).length < fake.length), '反证 恒真探针 → 「关时探针不全过」判红');
  const f = n => String(n);
  const lines = ['# 问088 默认关开关评测（2026-10-31，任务乙-18）', '',
    '做法：同一批评测用例（dev＋heldout 共 ' + base.g.length + ' 题）在本地确定性桩模型上，各开关「关／开」各跑一遍；开关本身未动。生成脚本 lab/d4630_q088_switch_eval.js。',
    '得分＝通用样本判分通过题数；轮数＝模型往返总次数；字数＝回答字数；探针＝专为触发该开关设计的题（只证明开关在桩上起作用，不是独立证据）。',
    '**桩模型不会编数也不会写长，字数与得分差异只反映程序侧的改动；真模型上的效果只能线上小流量测，建议栏交审核裁。**', '',
    '| 开关 | 样本 | 关 得分 | 开 得分 | 关 轮数 | 开 轮数 | 关 字数 | 开 字数 | 关 入字数 | 开 入字数 | 探针（关→开） | 回归题 | 建议（供审核裁） |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|'];
  rows.forEach(r => lines.push('| ' + r.title + ' | ' + r.off.g.n + ' | ' + [r.off.g.score, r.on.g.score, r.off.g.rounds, r.on.g.rounds, r.off.g.chars, r.on.g.chars, r.off.g.inChars, r.on.g.inChars].join(' | ') + ' | ' + (r.probeN ? r.off.p.score + '/' + r.probeN + ' → ' + r.on.p.score + '/' + r.probeN : '无专用探针') + ' | ' + (r.flips.length ? r.flips.join('、') : '无') + ' | ' + SUGG(r) + ' |'));
  lines.push('', '注：回归题＝关时判过、开时判不过。pickIntent、qtpl、KB_LEX 的回归多为开关按设计改了路径（先问再提、少调一轮模型、字面兜底多挂一条知识），评测用例按关的口径判，不等于开后变差，也不等于无害，需线上小流量抽样裁。clearTools 的端到端桩结果不足 3000 字阈值，只能单元验证。');
  fs.writeFileSync(path.join(__dirname, '..', 'docs', '问088-默认关开关评测-20261031.md'), lines.join('\n') + '\n');
  console.log(bad ? '❌ d4630 失败 ' + bad : 'd4630 全过 ' + ok);
  process.exit(bad ? 1 : 0);
})();
