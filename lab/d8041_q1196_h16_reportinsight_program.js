// d8041 · 问1196-01 H16：经营报告三句（qReportInsight）不再调混元润色，程序主因／次因／异常三句直接作答。
// 反证：D8041_MUT=model 把混元润色调用加回必红；D8041_MUT=prog 把 ai 三句改成别的文字必红。末行「共 N 项，通过 M，失败 K」。
const { ai: _ai, llm, S, as, seed } = require('./d2050_common');
const MUT = process.env.D8041_MUT || '';
let ai = _ai;
if (MUT) {
  const { load } = require('./load');
  const rep = MUT === 'model'
    ? { from: "    ctx.noModel = true;\n    return done(Object.assign(base, { source: 'ai', cached: false", to: "    await ask(ctx, { system: '你是经营报告的文字润色助手。', user: 'x' });\n    return done(Object.assign(base, { source: 'ai', cached: false" }
    : { from: "ai: { main: p.main, second: p.second, anomaly: p.anomaly } }));\n  },\n  qMoneyHint", to: "ai: { main: '改过', second: p.second, anomaly: p.anomaly } }));\n  },\n  qMoneyHint" };
  ai = load('cloudfunctions/ai/index.js', { replace: [rep] });
}
const RI = require('../cloudfunctions/ai/reportinsight.js');
const DATA = require('../cloudfunctions/ai/data.js');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const doc = { ready: true, summary: { grossFen: 120000 }, comparison: { grossFen: 100000 }, factors: { displayFen: { volume: 15000, price: 3000, cost: 2000 } }, sourceHash: 'h1', period: { start: '2026-09-14' }, revision: 'r1' };
DATA.sealedWeekBoss = async () => doc;
(async () => {
  seed(s => { s.aiconfig = [{ _id: 'CONFIG', enabled: true, roleLimits: { boss: { calls: 500, tokens: 1500000 } } }]; });
  let calls = 0;
  llm._setModel(async () => { calls++; return { text: '混元写的一句', usage: { total_tokens: 1 } }; });
  const pr = RI.program(RI.facts(doc));
  as('o-bT');
  const r = await ai.main({ action: 'qReportInsight' });
  const d = r && r.data || {};
  ok(r && r.ok === true && d.ready === true, '1 公司领导正常返回（' + JSON.stringify(r).slice(0, 80) + '）');
  ok(calls === 0, '2 没有调用模型（调用 ' + calls + ' 次）');
  ok(d.source === 'ai' && d.cached === false && d.ai && d.ai.main === pr.main && d.ai.second === pr.second && d.ai.anomaly === pr.anomaly, '3 ai 三句就是程序三句，source:ai、cached:false（前端字段形状不变）');
  ok(!JSON.stringify(d).includes('混元写的一句'), '4 返回里没有模型句');
  ok(d.program && d.program.main === pr.main && Array.isArray(d.risks) && Array.isArray(d.actions), '5 program／risks／actions 字段照旧');
  const lg = S.ailogs.filter(l => l.action === 'qReportInsight');
  ok(lg.length === 1 && lg[0].refunded === true, '6 留痕退还，不算次数');
  ok(!(S.aichecks || []).some(c => c.type === 'rinsight'), '7 不再写 rinsight 缓存');
  as('o-sA'); const rs = await ai.main({ action: 'qReportInsight' });
  ok(rs.ok === false, '8 业务岗直调仍被拒');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
