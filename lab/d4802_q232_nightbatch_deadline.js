// d4802 · 2026-10-31 问232-⑩：夜批所有模型往返共用一个总截止（≤48 秒），不再每段各 40 秒——慢模型下整批不会被平台 60 秒硬切成 request timeout。
// 原 d2929 夹具：每日批量 dailyJob 端到端——预判卡与理由句落盘；理由含页面外数字的整句丢弃；空行不让卡消失。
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
const DL = [];
llm._setModel(async (p, o) => {
  DL.push(Number(p.deadline) || 0);
  const u = String(p.messages[1].content), sys = String(p.messages[0].content);
  if (sys.indexOf('价格走势依据') >= 0) {
    if (/高线/.test(u)) return { text: GOOD, usage: { total_tokens: 1 } };
    return { text: BADMODE ? '近 20 期涨了 99 元/吨，先补货。' : '近 5 期挂牌价连跌，先观望。', usage: { total_tokens: 1 } };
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
  console.log('\n【d4802】夜批共用总截止');
  const ai = load('cloudfunctions/ai/index.js');
  const t0 = Date.now();
  seed(true); await ai._t.dailyJob(true);
  const real = DL.filter(x => x > 0);
  ok(real.length >= 11, '1 夜批每次模型往返都带了截止时间（' + real.length + '/' + DL.length + '）');
  const mx = Math.max.apply(null, real), mn = Math.min.apply(null, real);
  ok(mx - t0 <= 49000, '2 截止不晚于起跑后 49 秒（' + (mx - t0) + ' ms）');
  ok(mx - t0 <= 15500 && mn >= t0, '3 问1305-57：每路截止＝调用时刻＋单路上限 15 秒（再不晚于全批共用截止），不是每段各起 40 秒（最晚 ' + (mx - t0) + ' ms）');
  {
    const ai2 = load('cloudfunctions/ai/index.js', { replace: [{ from: "ctx.pool === 'night' && ctx.deadline && !p.deadline", to: 'false' }] });
    DL.length = 0; seed(true); await ai2._t.dailyJob(true);
    ok(DL.filter(x => x > 0).length === 0, '4 撤修反证：去掉共用截止后，夜批调用不带截止（每段各 40 秒），第 1 项会红');
  }
  console.log(bad ? '❌ ' + bad + ' 项不过（共 ' + n + '）' : '✅ 全部通过（共 ' + n + ' 项）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
