// d2929 · 2026-10-19 问090：每日批量 dailyJob 端到端——预判卡与理由句落盘；理由含页面外数字的整句丢弃；空行不让卡消失。
// 纸笔：夹具高线 Φ8 入库 1125 吨、两周外旧出 999 吨、近两周出 70 吨 → 在库 56 吨、近两周出 70 吨→周出 35 吨→够卖 1.6 周（补货）；理由 gx＝页面数句子（留），l12＝含 99（丢）。
process.env.FIXED_NOW = '2026-10-16T02:00:00Z';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S } = require('./load');
const F = require('./g090_fix');
const llm = require(path.join(F.A, 'llm.js'));
const BC = require(path.join(F.A, 'bandcard.js'));
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const GOOD = '近 5 期、近 20 期挂牌价都涨 25.00 元/吨；在库 56.000 吨只够卖 1.6 周，先补货。';
let BADMODE = false;
llm._setModel(async p => {
  const u = String(p.messages[1].content), sys = String(p.messages[0].content);
  if (sys.indexOf('价格走势依据') >= 0) {
    if (/高线/.test(u)) return { text: GOOD, usage: { total_tokens: 1 } };
    return { text: typeof BADMODE === 'string' ? BADMODE : BADMODE ? '近 20 期涨了 99 元/吨，先补货。' : '近 5 期挂牌价连跌，先观望。', usage: { total_tokens: 1 } };
  }
  return { text: '模型输出', usage: { total_tokens: 1 } };
});
const IN = (id, spec, w, price) => ({ _id: id, code: id, mode: 'in', date: '2026-08-15', voided: false, totalWeight: w, items: [{ spec, weight: w, settled: true, costPrice: price, costAmount: w * price }] });
const seed = (withStock) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  S.prices = F.prices(); S.plans = []; S.aidaily = [];
  const st = F.stock();
  S.orders = (withStock ? [IN('I8', F.S8, 1125, 3176), IN('I12', F.S12, 105, 3100), IN('I16', F.S16, 30, 3000)] : []).concat(F.orders());
  void st;
};
(async () => {
  console.log('\n【d2929】dailyJob 预判卡端到端');
  const ai = load('cloudfunctions/ai/index.js');
  seed(true); await ai._t.dailyJob(true);
  const rec = (S.aidaily || [])[0] || {}, card = rec.bandCard || {};
  const gx = (card.groups || []).filter(g => g.grp === 'gx')[0] || {}, l12 = (card.groups || []).filter(g => g.grp === 'l12')[0] || {}, l16 = (card.groups || []).filter(g => g.grp === 'l16')[0] || {};
  ok(card.groups && card.groups.length === 3 && typeof card.head === 'string' && card.head, '1 落盘 bandCard：三组 + 一句结论（实得 ' + (card.groups || []).length + ' 组）');
  ok(gx.tons === 56 && gx.weeks === 1.6 && gx.act === 'restock', '2 高线：在库 56.000 吨、够卖 1.6 周、补货（实得 ' + gx.tons + '／' + gx.weeks + '／' + gx.act + '）');
  ok(l16.items && l16.items[0] && l16.items[0].enough === false && l16.items[0].n === 2, '3 螺纹钢 Φ16 只有 2 期：不足 3 期的行仍在卡里（enough:false、n=2）');
  ok(rec.bandReason && rec.bandReason.gx === GOOD, '4 页面数理由句落盘留下');
  ok(rec.bandReason && rec.bandReason.l12 === '近 5 期挂牌价连跌，先观望。', '5 无数字外数的句子留下（实得 ' + JSON.stringify(rec.bandReason && rec.bandReason.l12) + '）');
  BADMODE = true; seed(true); await ai._t.dailyJob(true);
  const r2 = ((S.aidaily || [])[0] || {}).bandReason || {};
  ok(r2.gx === GOOD && r2.l12 === '', '6 含 99（页面外的数）的整句丢弃为空（实得 ' + JSON.stringify(r2.l12) + '）');
  seed(false); await ai._t.dailyJob(true);
  const c0 = ((S.aidaily || [])[0] || {}).bandCard || {};
  ok(c0.groups && c0.groups.length === 3 && c0.groups.every(g => g.tons === 0), '7 没有任何在库：三组仍在，在库 0.000 吨，卡不消失');
  // 反证
  const bc = BC.checkReason('近 20 期涨了 99 元/吨', { last: 3200, low: 3190, high: 3210, chg5: 25, chg20: 120, max20: 3320, min20: 3200, tons: 56, weeks: 1.6, spec: F.S8, horizon: 5 });
  ok(bc === '', '8 反证：页面外数字 99 过不了校验（若放宽，此项与第 6 项一起红）');
  {
    const ai2 = load('cloudfunctions/ai/index.js', { replace: [{ from: 'zhOnly(BC.checkReason(t, it))', to: 't' }] });
    BADMODE = true; seed(true); await ai2._t.dailyJob(true);
    const r3 = ((S.aidaily || [])[0] || {}).bandReason || {};
    ok(r3.l12 === '近 20 期涨了 99 元/吨，先补货。', '9 撤修反证：去掉落盘前的数字校验（checkReason 与其后的判稿 zhOnly 一并撤，两道都是拦 99 的防线），含 99 的句子就漏进库（此项为真证明第 6 项能红）');
  }
  {   // 问1305-58 补：两道防线各自单独撤，也要有一句「只有这一道拦得住」的句子（判分只许更严）
    const DJ = require(path.join(F.A, 'draftjudge.js')), ZH = t => DJ.judge({ text: String(t || '') }, {}, DJ.IDS.filter(x => x !== 'eng' && x !== 'fmt')).ok;
    const itx = l12.items[0];   // 螺纹钢 Φ12 这一行的真实页面数（chg5 -25、tons 100、weeks 40）
    const ONLY_CK = '近 20 期涨了 99.00 元/吨，先补货。', ONLY_ZH = '近 5 期、近 20 期挂牌价都跌 25 元/吨；在库 100.000 吨够卖 40 周，先观望。';
    ok(ZH(ONLY_CK) && BC.checkReason(ONLY_CK, itx) === '', '10 句 A（页面外数 99.00、格式对）：判稿放得过、只有 checkReason 拦得住');
    ok(!ZH(ONLY_ZH) && BC.checkReason(ONLY_ZH, itx) === ONLY_ZH, '11 句 B（数都在页面上、元没写 2 位）：checkReason 放得过、只有判稿拦得住');
    const run = async (rep, txt) => { const a = load('cloudfunctions/ai/index.js', { replace: rep }); BADMODE = txt; seed(true); await a._t.dailyJob(true); return ((S.aidaily || [])[0] || {}).bandReason || {}; };
    const both = [{ from: 'zhOnly(BC.checkReason(t, it))', to: 't' }], ckOnly = [{ from: 'BC.checkReason(t, it)', to: 't' }], zhOff = [{ from: 'zhOnly(BC.checkReason(t, it))', to: 'BC.checkReason(t, it)' }];
    ok((await run([], ONLY_CK)).l12 === '' && (await run([], ONLY_ZH)).l12 === '', '12 原样：句 A、句 B 都被拦下（两条线上路径都为空）');
    ok((await run(ckOnly, ONLY_CK)).l12 === ONLY_CK, '13 撤修反证②：只撤 checkReason，句 A 漏进库');
    ok((await run(zhOff, ONLY_ZH)).l12 === ONLY_ZH, '14 撤修反证③：只撤 zhOnly，句 B 漏进库');
    ok((await run(ckOnly, ONLY_ZH)).l12 === '' && (await run(zhOff, ONLY_CK)).l12 === '', '15 另一道仍在时单撤一道拦得住对方的句子（两道各守各的）');
  }
  console.log(bad ? '❌ ' + bad + ' 项不过（共 ' + n + '）' : '✅ 全部通过（共 ' + n + ' 项）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
