// -*- coding: utf-8 -*-
// d3841 · 问108-P 3/5 混元句：服务端 qMoneyHint（预付额度页顶 fund、本月利润半屏 profit）
// 数程序算、混元只改写；核数不过／模型挂了／超时 → ai 空；有缓存复用；失败半小时内不重调；读缓存与无事实按 noModel 退还；额度与角色同 qReportInsight
// 问1196 H17 起：处理器不再调混元，直接用程序句；纯函数 check 保留（探针不删）。反证见末段。末行「共 N 项，通过 M，失败 K」
'use strict';
const fs = require('fs'), path = require('path');
const { ai, llm, S, as, seed, d } = require('./d2050_common');
const MH = require('../cloudfunctions/ai/moneyhint.js');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const SRC = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/index.js'), 'utf8');
let calls = 0, reply = '';
const setModel = r => { reply = r; };
llm._setModel(async p => { calls++; if (reply instanceof Error) throw reply; return { text: reply, usage: { total_tokens: 10 } }; });
(async () => {
  // ---- 纯函数 ----
  const ff = MH.facts('fund', { fund: { pct: 82.4, daysLeft: 8 } });
  ok(ff && ff.pct === 82 && ff.days === 8 && MH.program(ff) === '预付额度已用 82%，照近两周的提货速度，约 8 天后用完。', 'fund 程序句：已用 82%、约 8 天');
  ok(MH.facts('fund', { fund: { pct: 40, daysLeft: null } }) === null && MH.facts('fund', { fund: { pct: 40, daysLeft: 90 } }) === null && MH.facts('fund', { fund: { down: true } }) === null, 'fund：撑不了天数／超 30 天／额度读不出 → 没有可说的');
  const fp = MH.facts('profit', { month: { '毛利万元': 2.542 }, monthPrev: { '毛利万元': 1.2 } });
  ok(fp && MH.program(fp) === '本月毛利 2.542 万元，比上月同期增加 1.342 万元。', 'profit 程序句：三位小数、方向词');
  ok(MH.facts('profit', { month: { '毛利万元': null }, monthPrev: { '毛利万元': 1 } }) === null, 'profit：毛利算不出（null）→ 不说');
  ok(MH.check('预付额度已用 82%，约 8 天后用完。', ff) !== '' && MH.check('预付额度已用 90%，约 8 天后用完。', ff) === '' && MH.check('已用 82%，约 8 天后用完，建议追加 50 万。', ff) === '', '核数：数字不在程序句里 → 空');
  ok(MH.check('本月毛利 2.542 万元，比上月同期减少 1.342 万元。', fp) === '' && MH.check('本月毛利 2.542 万元，比上月同期增加 1.342 万元。', fp) !== '', '核数：方向反了 → 空');
  ok(MH.check('第一句\n第二句', ff) === '' && MH.check('', ff) === '', '核数：多行、空 → 空');
  // 10-29 口径审存疑 2 收严：负毛利说成正、正毛利说成亏、缺方向词、口语反向、资金句漏百分比 → 空
  {
    const fn = MH.facts('profit', { month: { '毛利万元': -1.234 }, monthPrev: { '毛利万元': 0.5 } });
    ok(fn && fn.gneg && MH.check(MH.program(fn), fn) !== '', '负毛利：程序句原样能过');
    ok(MH.check('本月毛利 1.234 万元，比上月同期减少 1.734 万元。', fn) === '' && MH.check('本月亏 1.234 万元，比上月同期减少 1.734 万元。', fn) !== '', '负毛利：丢了负号 → 空；写「亏」能过');
    ok(MH.check('本月亏 2.542 万元，比上月同期增加 1.342 万元。', fp) === '' && MH.check('本月毛利 −2.542 万元，比上月同期增加 1.342 万元。', fp) === '', '正毛利：写成亏或带负号 → 空');
    ok(MH.check('本月毛利 2.542 万元，和上月同期差 1.342 万元。', fp) === '' && MH.check('本月毛利 2.542 万元，比上月同期回落 1.342 万元。', fp) === '', '没写方向词、口语反向 → 空');
    ok(MH.check('预付额度约 8 天后用完。', ff) === '', '资金句漏了已用百分比 → 空');
  }
  // ---- 处理器 ----
  const day = d(0);
  const fundSeed = () => seed(s => {
    s.users.push({ _id: 'adm', _openid: 'o-adm', name: '运维甲', role: 'admin', status: 'active', phoneVerified: true });
    s.aiconfig = [{ _id: 'CONFIG', enabled: true, fundLimit: 100000, roleLimits: { boss: { calls: 500, tokens: 1500000 }, admin: { calls: 500, tokens: 1500000 }, sales: { calls: 20, tokens: 50000 } } }];
    s.aichecks = [];
  });
  fundSeed(); as('o-bT');
  // profit：当月有出库 → 有事实
  const first = await ai.main({ action: 'qMoneyHint', kind: 'profit' });
  const hadFacts = first && first.ok && first.data && typeof first.data.ai === 'string';
  ok(hadFacts, '调用返回 ai 字符串字段（' + JSON.stringify(first).slice(0, 90) + '）');
  // 用预置缓存测命中：先算 key（直接用处理器同法）
  // 参数不对
  as('o-bT'); const bad = await ai.main({ action: 'qMoneyHint', kind: 'x' });
  ok(bad.ok === false, 'kind 不对 → 拒');
  // 角色
  as('o-sA'); const rs = await ai.main({ action: 'qMoneyHint', kind: 'fund' });
  ok(rs.ok === false, '业务岗直调 → 拒');
  as('o-k'); const rk = await ai.main({ action: 'qMoneyHint', kind: 'fund' });
  ok(rk.ok === false, '库管直调 → 拒');
  // ---- 问1196 H17：不再调混元，程序句直接作答（旧的模型／缓存／失败不重调分支已删，改为下面的程序直答断言）----
  const origFacts = MH.facts; MH.facts = () => ff;
  const run = async () => { calls = 0; setModel('混元写的一句 82%'); S.aichecks = []; S.ailogs = []; as('o-bT'); return ai.main({ action: 'qMoneyHint', kind: 'fund' }); };
  let r = await run();
  ok(r.ok && r.data.ai === MH.program(ff) && r.data.cached === false && calls === 0, '程序句直答：ai = 程序句、cached:false、模型 0 次');
  ok(S.ailogs.filter(l => l.action === 'qMoneyHint').every(l => l.refunded === true) && !S.aichecks.some(c => c.type === 'mhint'), '留痕退还（不算次数）、不再写 mhint 缓存');
  MH.facts = () => null;
  r = await run();
  ok(r.ok && r.data.ai === '' && calls === 0 && S.ailogs.filter(l => l.action === 'qMoneyHint').every(l => l.refunded === true), '没有可说的事实 → 不调模型、留痕退还');
  MH.facts = origFacts;
  // ---- 源码钉点与反证 ----
  const pin = s => !/NO_QUOTA = \[[^\]]*'qMoneyHint'/.test(s) && /qMoneyHint:   \['boss', 'admin'\]/.test(s) && /ctx\.noModel = true;\s*return done\(\{ ai: MH\.program\(f\), cached: false \}\)/.test(s) && !/你是经营数字的文字润色助手/.test(s);
  ok(pin(SRC), '钉点：不进 NO_QUOTA；仅 boss／admin；程序句直答退还；无混元改写调用');
  ok(!pin(SRC.replace("const NO_QUOTA = ['sumReport'", "const NO_QUOTA = ['qMoneyHint', 'sumReport'")), '反证：加进 NO_QUOTA 判红');
  ok(!pin(SRC.replace("ctx.noModel = true;\n    return done({ ai: MH.program(f)", "return done({ ai: MH.program(f)")), '反证：去掉 noModel 退还判红');
  ok(!pin(SRC.replace("ctx.noModel = true;\n    return done({ ai: MH.program(f)", "await ask(ctx, { system: '你是经营数字的文字润色助手。' });\n    ctx.noModel = true;\n    return done({ ai: MH.program(f)")), '反证：加回混元改写调用判红');
  // 门登记
  for (const f of ['shared/writegate.js', 'cloudfunctions/ai/writegate.js', 'cloudfunctions/api/writegate.js', 'cloudfunctions/aitrade/runtime/writegate.js', 'cloudfunctions/export/writegate.js', 'cloudfunctions/settle/writegate.js'])
    ok(/qMoneyHint: 'safe'/.test(fs.readFileSync(path.join(__dirname, '..', f), 'utf8')), f + '：登记 qMoneyHint 为 safe（只写 aichecks 缓存）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
