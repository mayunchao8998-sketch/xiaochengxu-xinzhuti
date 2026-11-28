// d8042 · 问1196-01 H17：经营数字一句话（qMoneyHint，预付额度页顶／本月利润半屏）不再调混元改写，程序句直接用。
// 反证：D8042_MUT=model 把混元改写调用加回必红；D8042_MUT=prog 把程序句换成别的文字必红。末行「共 N 项，通过 M，失败 K」。
const { ai: _ai, llm, S, as, seed } = require('./d2050_common');
const MUT = process.env.D8042_MUT || '';
let ai = _ai;
const MH = require('../cloudfunctions/ai/moneyhint.js');
if (MUT) {
  const { load } = require('./load');
  const rep = MUT === 'model'
    ? { from: "    ctx.noModel = true;\n    return done({ ai: MH.program(f)", to: "    await ask(ctx, { system: '你是经营数字的文字润色助手。', user: 'x' });\n    return done({ ai: MH.program(f)" }
    : { from: "return done({ ai: MH.program(f), cached: false });", to: "return done({ ai: '改过的话', cached: false });" };
  ai = load('cloudfunctions/ai/index.js', { replace: [rep] });
}
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
(async () => {
  seed(s => { s.aiconfig = [{ _id: 'CONFIG', enabled: true, fundLimit: 100000, roleLimits: { boss: { calls: 500, tokens: 1500000 } } }]; s.aichecks = []; });
  let calls = 0;
  llm._setModel(async () => { calls++; return { text: '混元写的一句', usage: { total_tokens: 1 } }; });
  const ff = MH.facts('fund', { fund: { pct: 82.4, daysLeft: 8 } });
  const fp = MH.facts('profit', { month: { '毛利万元': 2.542 }, monthPrev: { '毛利万元': 1.2 } });
  const orig = MH.facts;
  const askKind = async (kind, facts) => { MH.facts = () => facts; calls = 0; S.ailogs = []; S.aichecks = []; as('o-bT'); const r = await ai.main({ action: 'qMoneyHint', kind }); MH.facts = orig; return r; };
  let r = await askKind('fund', ff);
  ok(r.ok && r.data.ai === '预付额度已用 82%，照近两周的提货速度，约 8 天后用完。' && r.data.cached === false, '1 额度句 = 程序句原文，{ ai, cached:false } 字段照旧');
  ok(calls === 0, '2 没有调用模型（' + calls + ' 次）');
  ok(S.ailogs.filter(l => l.action === 'qMoneyHint').every(l => l.refunded === true) && !S.aichecks.some(c => c.type === 'mhint'), '3 留痕退还，不再写缓存');
  r = await askKind('profit', fp);
  ok(r.ok && r.data.ai === '本月毛利 2.542 万元，比上月同期增加 1.342 万元。' && calls === 0, '4 利润句 = 程序句（万元 3 位、方向词由程序定），模型 0 次');
  r = await askKind('fund', null);
  ok(r.ok && r.data.ai === '' && calls === 0, '5 没有可说的事实 → ai 空、不调模型');
  as('o-sA'); const rs = await ai.main({ action: 'qMoneyHint', kind: 'fund' });
  ok(rs.ok === false, '6 业务岗直调仍被拒');
  as('o-bT'); const rb = await ai.main({ action: 'qMoneyHint', kind: 'x' });
  ok(rb.ok === false, '7 kind 不对仍被拒');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
