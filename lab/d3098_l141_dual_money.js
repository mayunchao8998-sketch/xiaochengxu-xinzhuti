// d3098 · 2026-10-19 问088 L141：金额类线上跑两次比对（只对公司领导、贸易分公司领导、杨晓锋；开关 aiconfig/CONFIG.dualMoney，默认关）
//   两次金额一致＝原答不动；对不上＝答后补一句别用；额度不足＝跳过并留痕；业务经理等其他岗位不加调用
const K = require('./d3090_common');
const { ok } = K;
const { S, as, seed, fake, d } = require('./d2050_common');
async function suite(rep) {
  const SC = K.load('cloudfunctions/ai/selfcheck.js', rep && rep.filter(x => x.f === 'sc').length ? { replace: rep.filter(x => x.f === 'sc') } : undefined);
  const ai = K.load('cloudfunctions/ai/index.js', rep && rep.filter(x => x.f !== 'sc').length ? { replace: rep.filter(x => x.f !== 'sc') } : undefined);
  // 纯函数
  ok('1', SC.moneyKeys('最新挂牌 3,320.00 元/吨，毛利 12.500 万元').join() === '3320,125000', 'L141-1 金额抽取：元、万元折成元');
  ok('2', SC.dualCompare('毛利 12.500 万元', '毛利 125,000.00 元').same && !SC.dualCompare('毛利 12.500 万元', '毛利 13.000 万元').same && !SC.dualCompare('挂牌 3320 元', '挂牌 3300 元').same, 'L141-2 万元与元写法不同但数一致算一致；差 10 元以上算对不上');
  ok('3', !SC.dualBudgetOk({ dual: true, tokLeft: 100, allLeft: 1e9 }, 5000).ok && !SC.dualBudgetOk({ dual: true, tokLeft: 1e6, allLeft: 100 }, 5000).ok && SC.dualBudgetOk({ dual: true, tokLeft: 1e6, allLeft: 1e7 }, 5000).ok && !SC.dualBudgetOk({ dual: false, tokLeft: 1e6, allLeft: 1e7 }, 5000).ok, 'L141-3 本人余量、全公司余量不够或不是适用的人：不跑');
  // 端到端
  const Q = '螺纹钢 16 最新价格多少', C = { call: 'getPriceHistory', args: { spec: 'Φ16×9000', from: '2026-09-16', to: '2026-09-20' } };
  const run = async (oid, script, cfgx, setup) => {
    seed(s => { Object.assign(s.aiconfig[0], cfgx || {}); if (setup) setup(s); }); const rec = {}; fake(script, rec); as(oid);
    const r = await ai.main({ action: 'assistant', question: Q, history: [] });
    const lg = (S.ailogs || []).slice(-1)[0] || {};
    return { n: rec.n, d: r.data || {}, calls: lg.calls || [] };
  };
  // 问1196 H05：第二次改由程序对账（SC.moneyReconcile）——不再多调一次混元，也不看额度余量
  let y = await run('o-bT', [C, { say: '最新挂牌 3320 元。' }, { say: '好的。' }], { dualMoney: true });
  ok('4', y.n === 2 && !/对不上/.test(y.d.text) && y.d.verified === true && !y.calls.some(c => c.dual), 'L141-4 公司领导、金额都有出处：只调模型 2 次（不再多调一次），原答不动（模型 ' + y.n + ' 次）');
  // 造一个工具结果里没有出处的金额（99999 元）喂给对账，看答后有没有补「别用」
  const aiM = K.load('cloudfunctions/ai/index.js', { replace: (rep || []).filter(x => x.f !== 'sc').concat([{ from: 'const cmp = SC.moneyReconcile(text, outs', to: "const cmp = SC.moneyReconcile(text + ' 99999 元', outs" }]) });
  const inj = async (oid, cfgx) => { seed(s => { Object.assign(s.aiconfig[0], cfgx || {}); }); const rec = {}; fake([C, { say: '最新挂牌 3320 元。' }, { say: '好的。' }], rec); as(oid); const r = await aiM.main({ action: 'assistant', question: Q, history: [] }); return { n: rec.n, d: r.data || {} }; };
  let z = await inj('o-bT', { dualMoney: true });
  ok('5', /对不上/.test(z.d.text) && z.d.verified === false && z.n === 2, 'L141-5 金额在工具结果里找不到出处（造一个 99999 元）：答后补「别用」，不算核准，仍只调 2 次');
  z = await inj('o-bT', {});
  ok('6', z.n === 2 && !/对不上/.test(z.d.text) && z.d.verified === true, 'L141-6 开关没开：不对账（模型 ' + z.n + ' 次）');
  z = await inj('o-sA', { dualMoney: true });
  ok('7', !/对不上/.test(z.d.text || ''), 'L141-7 业务经理：不对账');
  y = await run('o-bT', [C, { say: '最新挂牌 3320 元。' }, { say: '好的。' }], { dualMoney: true, roleLimits: { top: { calls: 500, tokens: 1500 } } });
  ok('8', y.n === 2 && y.d.verified === true && !/不足/.test(JSON.stringify(y.calls)), 'L141-8 本人额度余量再少也照常对账（程序算，不要额度）');
  ok('9', SC.moneyReconcile('毛利 12.500 万元', ['{"profit":125000.4}']).same && SC.moneyReconcile('毛利 12.500 万元', ['{"profitW":12.5}']).same && SC.moneyReconcile('挂牌 3320 元', ['{"p":332000}']).same && !SC.moneyReconcile('毛利 13.000 万元', ['{"profit":125000}']).same && SC.moneyReconcile('毛利 13.000 万元', ['{"profit":125000}']).onlyA.join() === '130000', 'L141-9 对账：同数、万元、分都认；对不上的金额列进 onlyA');
}
(async () => {
  console.log('\n【d3098】L141 金额双跑');
  await suite();
  console.log('\n── 撤修反证 ──');
  await K.rev('比较恒一致', suite, [{ f: 'sc', from: 'return { same: !onlyA.length && !onlyB.length,', to: 'return { same: true,' }]);
  await K.rev('不对账', suite, [{ from: "if (!cmp.same) { text = text.replace(/\\s+$/, '') + '\\n' + SC.DUAL_NOTE;", to: "if (false) { text = text.replace(/\\s+$/, '') + '\\n' + SC.DUAL_NOTE;" }]);
  await K.rev('对账恒一致', suite, [{ f: 'sc', from: 'return { same: !onlyA.length, onlyA, onlyB: [], n: A.length };', to: 'return { same: true, onlyA, onlyB: [], n: A.length };' }]);
  await K.rev('第二次模型加回', suite, [{ from: 'const cmp = SC.moneyReconcile(text, outs.map(o => o.result)', to: "await llm.chatTools({ system: agentSys(me, ctx, q0), ctx: asst.agentContext(me, memBlock), guide: guideOf(me, q, ctx.m23, history), skill: require('./policy.js').text(me, q), history: histModel, m23: ctx.m23, user: userQ + longTalk(history, ctx.m23), tools, runTool, runBatch, think: ctx.think, normArgs, toolView: tv, maxSteps: 4, temperature: 0.2, deadline: ctx.deadline, fileDoc: fileTool }); const cmp = SC.moneyReconcile(text, outs.map(o => o.result)" }]);
  await K.rev('不看开关', suite, [{ from: 'cfg.dualMoney === true && (tierOf', to: 'true && (tierOf' }]);
  await K.rev('不看额度', suite, [{ f: 'sc', from: "if (!(q.tokLeft >= need)) return { ok: false, why: '本人今日 token 余量不足', need };", to: '' }]);
  await K.rev('不限岗位', suite, [{ from: "(tierOf(me, cfg) === 'top' || (me.role === 'boss' && require('./orgunits.js').isFullUnit(me.orgUnit)))", to: 'true' }]);
  K.done('d3098');
})();
