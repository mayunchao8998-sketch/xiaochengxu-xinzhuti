// -*- coding: utf-8 -*-
// d3765 · 10-25 Fable 裁（第六件）：qReportInsight 进额度表——读缓存不算次数、未命中受每日限额与全局熔断约束
// ① 今日已有 500 条助手留痕的公司领导，缓存未命中 → 「超过每日限额」；② 预置 rinsight 缓存 → cached:true 且本次留痕 refunded:true；
// （问1196 H16：已不调混元，第 ② 项改为：每次都由程序三句直接作答、cached:false、留痕 refunded:true；钉点跟着改）
// ③ 今日全公司 token ≥ dayTokenCap → 非运维返「全局熔断」；反证：把 'qReportInsight' 加回 NO_QUOTA，① ③ 必红
const fs = require('fs'), path = require('path');
const { ai, S, as, seed, fake, d } = require('./d2050_common');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SRC = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/index.js'), 'utf8');
const RI = require('../cloudfunctions/ai/reportinsight.js');
const DATA = require('../cloudfunctions/ai/data.js');
const doc = { ready: true, summary: { grossFen: 120000 }, comparison: { grossFen: 100000 }, factors: { displayFen: { volume: 15000, price: 3000, cost: 2000 } }, sourceHash: 'h1', period: { start: '2026-09-14' }, revision: 'r1' };
DATA.sealedWeekBoss = async () => doc;
const day = () => d(0);
const mkLogs = n => { const a = []; for (let i = 0; i < n; i++) a.push({ _id: 'pre' + i, action: 'assistant', openid: 'o-bT', role: 'boss', day: day(), at: new Date(), ok: true, tokens: 10 }); return a; };
(async () => {
  seed(s => {
    s.users.push({ _id: 'adm', _openid: 'o-adm', name: '运维甲', role: 'admin', status: 'active', phoneVerified: true });
    s.aiconfig = [{ _id: 'CONFIG', enabled: true, roleLimits: { boss: { calls: 500, tokens: 1500000 }, admin: { calls: 500, tokens: 1500000 } } }];
  });
  fake(new Array(20).fill(0).map(() => ({ say: '好的。' })), {});
  const run = async () => {
    // ① 每日限额
    S.ailogs.push(...mkLogs(500));
    as('o-bT'); const r1 = await ai.main({ action: 'qReportInsight' });
    ok(r1.ok === false && /每日|限额|次数/.test(String(r1.msg || r1.err || r1.message || '')), '1 今日已满 500 次、缓存未命中 → 超过每日限额（' + JSON.stringify(r1).slice(0, 120) + '）');
    S.ailogs.splice(0, S.ailogs.length);
    // ② 程序直答不算次数
    const pr = RI.program(RI.facts(doc));
    as('o-bT'); const r2 = await ai.main({ action: 'qReportInsight' });
    const lg = S.ailogs.filter(l => l.action === 'qReportInsight' && l.openid === 'o-bT');
    ok(r2.ok && r2.data && r2.data.cached === false && r2.data.source === 'ai' && r2.data.ai && r2.data.ai.main === pr.main && r2.data.ai.second === pr.second && r2.data.ai.anomaly === pr.anomaly, '2 不调混元：ai 三句 = 程序三句，source:ai、cached:false（字段形状照旧）');
    ok(lg.length === 1 && lg[0].refunded === true, '2 程序直答的留痕带 refunded:true（不算次数）');
    // ③ 全局熔断
    S.ailogs.splice(0, S.ailogs.length);
    S.ailogs.push({ _id: 'big', action: 'assistant', openid: 'o-other', role: 'sales', day: day(), at: new Date(), ok: true, tokens: 99999999 });
    S.aiconfig.forEach(c => { delete c.n; }); S.aiconfig = S.aiconfig.filter(c => !/^TOK_/.test(c._id));
    as('o-bT'); const r3 = await ai.main({ action: 'qReportInsight' });
    ok(r3.ok === false && /全公司|熔断|上限/.test(JSON.stringify(r3)), '3 今日 token 总量超 dayTokenCap → 非运维返全局熔断（' + JSON.stringify(r3).slice(0, 120) + '）');
  };
  await run();
  // 源码钉点与反证
  const pinNoQuota = s => !/NO_QUOTA = \[[^\]]*'qReportInsight'/.test(s) && /ctx\.noModel = true;\s*return done\(Object\.assign\(base, \{ source: 'ai', cached: false/.test(s) && !/ask\(ctx, \{ system: '你是经营报告的文字润色助手/.test(s);
  ok(pinNoQuota(SRC), '钉点：NO_QUOTA 不含 qReportInsight，程序直答处 ctx.noModel = true，且无混元润色调用');
  ok(!pinNoQuota(SRC.replace("const NO_QUOTA = ['sumReport'", "const NO_QUOTA = ['qReportInsight', 'sumReport'")), '反证：加回 NO_QUOTA 钉点变红');
  ok(!pinNoQuota(SRC.replace('ctx.noModel = true;\n    return done(Object.assign(base, { source', 'return done(Object.assign(base, { source')), '反证：去掉 ctx.noModel 钉点变红');
  ok(!pinNoQuota(SRC.replace('ctx.noModel = true;\n    return done(Object.assign(base, { source', "const rr = await ask(ctx, { system: '你是经营报告的文字润色助手。' });\n    ctx.noModel = true;\n    return done(Object.assign(base, { source")), '反证：加回混元润色调用钉点变红');
  console.log(bad ? 'd3765 失败 ' + bad : 'd3765 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
