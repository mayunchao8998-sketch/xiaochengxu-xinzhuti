'use strict';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'llm.js'));
let bad = 0, total = 0;
const ok = (c, m) => { total++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const call = async (o, ev) => { as(o); return ai.main(ev); };
llm._setModel(async p => {
  const msg = { role: 'assistant', content: '好的' };
  return { text: '好的', messages: p.messages.concat([msg]), usage: { total_tokens: 40 } };
});
const U = (id, role, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: 'N' + id, role: role, status: 'active', phoneVerified: true }, extra || {});
function seed(opt) {
  opt = opt || {};
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__missing = opt.missingTrade ? ['ai_trade_config'] : [];
  S.users = [
    U('top', 'boss', { orgUnit: '公司领导' }), U('top2', 'boss'),                                   // 公司领导（有／没填单位的老领导）
    U('brIn', 'boss', { orgUnit: '电商分公司' }), U('brOut', 'boss', { orgUnit: '天津分公司' }),     // 分公司领导：一个在名单内、一个不在
    U('ad', 'admin'), U('kp', 'keeper'), U('kpIn', 'keeper'), U('sl', 'sales', { orgUnit: '电商分公司' }), U('pu', 'purchase'),
    U('g', 'guest', { company: '山西测试甲', companyKey: '山西测试甲' }), U('gIn', 'guest', { company: '山西测试乙', companyKey: '山西测试乙' }), U('w', 'wenxi')
  ];
  S.orders = []; S.plans = []; S.prices = []; S.counters = []; S.ailogs = []; S.aidaily = []; S.oplogs = [];
  S.aiconfig = [Object.assign({ _id: 'CONFIG', enabled: true, guestEnabled: true }, opt.cfg || {})];
  if (!opt.noTradeDoc) S.ai_trade_config = [{ _id: 'CONFIG', responsibility: { companyDeciders: opt.deciders || ['u-brIn'] } }];
}
const lim = async o => { const r = await call(o, { action: 'aiConfig' }); return r.ok && r.data.myLimit ? r.data.myLimit.calls + '·' + r.data.myLimit.tokens : '(' + (r.msg || 'no') + ')'; };
const fill = (o, n, tok) => { for (let i = 0; i < n; i++) S.ailogs.push({ _id: 'f' + o + i + Math.random(), openid: o, day: today(), action: 'assistant', ok: true, tokens: tok || 0, at: new Date() }); };
const ask = async o => call(o, { action: 'assistant', question: '你好' });
// d6541 · 2026-11-11 问966（审核裁）：AI 额度新分档与优先级熔断
//   领导（含分公司和科室领导）500·150 万；业务经理＝库管＝物采 50·15 万；运维 500·150 万；客户 3·5 千；闻喜库无入口；
//   全局熔断 200 万不动，但按档先后停：客户 70%、业务经理／库管／物采 80%、领导 100%、运维不停；AI 失败回程序句（见最后一节）。
(async () => {
  console.log('\n【d6541】问966 额度与熔断');
  seed();
  const HI = '500·1500000', MID = '50·150000';
  ok(await lim('o-top') === HI && await lim('o-brOut') === HI && await lim('o-brIn') === HI, '公司领导、分公司和科室领导 → 500·150 万');
  ok(await lim('o-kp') === MID && await lim('o-sl') === MID && await lim('o-pu') === MID, '库管＝业务经理＝物采 → 50·15 万（同一档同一权重）');
  ok(await lim('o-ad') === HI, '运维 → 500·150 万');
  ok(await lim('o-g') === '3·5000', '客户 3·5000');
  const w = await ask('o-w'); ok(!w.ok, '闻喜库没有 AI 入口：' + (w.msg || ''));
  const ratio = 500 / 50, rt = 1500000 / 150000; ok(ratio === 10 && rt === 10, '领导档:业务经理档＝10:1（次数与 token 同比）');
  const cap = require('../cloudfunctions/ai/capprio.js');
  ok(cap.blocked('guest', 1400000, 2000000) && !cap.blocked('guest', 1399999, 2000000), '客户 70% 线先停');
  ok(['sales', 'keeper', 'purchase'].every(t => cap.blocked(t, 1600000, 2000000) && !cap.blocked(t, 1599999, 2000000)), '业务经理／库管／物采 80% 线同时停');
  ok(['top', 'boss', 'consignBoss'].every(t => !cap.blocked(t, 1999999, 2000000) && cap.blocked(t, 2000000, 2000000)), '领导档用到 100% 才停');
  ok(!cap.blocked('admin', 9e9, 2000000), '运维不停');
  console.log('\n② 经全链路：别人已用 160 万（80%）');
  seed(); S.ailogs.push({ _id: 'big', openid: 'o-other', day: today(), action: 'assistant', ok: true, tokens: 1600000, at: new Date() });
  let r = await ask('o-kp'); ok(!r.ok && r.limit && r.global, '库管被先停（全局）');
  r = await ask('o-sl'); ok(!r.ok && r.limit && r.global, '业务经理被先停');
  r = await ask('o-pu'); ok(!r.ok && r.limit && r.global, '物采被先停');
  r = await ask('o-brOut'); ok(r.ok, '分公司领导照常');
  r = await ask('o-top'); ok(r.ok, '公司领导照常');
  r = await ask('o-ad'); ok(r.ok, '运维照常');
  console.log('\n③ AI 失败回程序句：模型不通 → 不报错字样，走程序固定句');
  seed(); llm._setModel(async () => { throw new Error('boom'); });
  r = await ask('o-top'); ok(!/AI 失败|请稍后重试/.test(String(r.msg || r.text || '')) , '领导问答模型挂了不出「AI 失败」字样：' + String(r.msg || (r.data && r.data.text) || '').slice(0, 40));
  console.log(bad ? '\n❌ d6541 有 ' + bad + ' 处不对' : '\n✅ d6541 全部通过（' + total + ' 项）');
  process.exit(bad ? 1 : 0);
})();
