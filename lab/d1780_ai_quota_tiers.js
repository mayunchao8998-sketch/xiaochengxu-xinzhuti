'use strict';
// d1780 · 2026-10-12 用户定死的领导 AI 额度表（每人每天 调模型次数 · token）：
//   公司领导（boss 且无 unitScope）、指定人员、运维 → 500 次 · 150 万；
//   分公司和科室领导、库管、业务经理、物采 → 20 次 · 5 万；客户 → 3 次 · 5 千；全员熔断 200 万不变；闻喜库无入口。
// 指定人员不写死：aiconfig/CONFIG.highUsers 与 ai_trade_config/CONFIG.responsibility.companyDeciders（账号 _id）的并集；智能体配置读失败／不存在 → 空名单、不报错。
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
(async () => {
  console.log('\n【d1780】AI 额度档位');
  console.log('\n① 各人今天的额度（myLimit）');
  seed();
  const HI = '500·1500000', MID = '50·150000';
  ok(await lim('o-top') === HI, '公司领导（单位＝公司领导）→ 500 次 · 150 万');
  ok(await lim('o-top2') === HI, '公司领导（没填单位的老领导）→ 500 次 · 150 万');
  ok(await lim('o-brIn') === HI, '名单内（智能体配置 companyDeciders）的分公司领导 → 500 · 150 万');
  ok(await lim('o-ad') === HI, '运维 → 500 · 150 万');
  ok(await lim('o-brOut') === HI, '名单外的分公司领导（问966 起归领导档）→ 500 · 150 万');
  ok(await lim('o-kp') === MID && await lim('o-sl') === MID && await lim('o-pu') === MID, '库管、业务经理、物采 → 50 · 15 万（问966）');
  ok(await lim('o-g') === '3·5000', '客户 → 3 次 · 5 千');
  const w = await call('o-w', { action: 'aiConfig' });
  ok(!w.ok, '闻喜库照旧没有入口：' + w.msg);
  seed({ cfg: { highUsers: ['u-kpIn', 'u-gIn', 'u-brOut'] }, deciders: ['u-brIn'] });
  ok(await lim('o-kpIn') === HI && await lim('o-brOut') === HI && await lim('o-brIn') === HI, '名单是两处并集：aiconfig.highUsers 与 companyDeciders 的人都升档');
  ok(await lim('o-kp') === MID, '名单外的库管仍 20 · 5 万');
  ok(await lim('o-gIn') === '3·5000', '名单里混进客户账号：客户不升档，仍 3 · 5 千');
  const adm = await call('o-ad', { action: 'aiConfig' });
  ok(adm.ok && adm.data.limits && adm.data.limits.top && adm.data.limits.top.calls === 500 && adm.data.limits.boss.calls === 500 && adm.data.limits.guest.calls === 3, '运维看到的 limits 含 top／boss／guest 新额度');

  console.log('\n② 真实调用：次数与 token 被拦');
  seed({ deciders: [] });
  let r, passed = 0;
  for (let i = 0; i < 51; i++) { r = await ask('o-kp'); if (r.ok) passed++; }
  ok(passed === 50 && !r.ok && r.limit && !r.global, '库管：前 50 次放行，第 51 次被拦（次数）：放行 ' + passed);
  seed({ deciders: [] }); fill('o-kp', 1, 150000);
  r = await ask('o-kp'); ok(!r.ok && r.limit, '库管 token 已到 5 万 → 被拦');
  seed({ deciders: [] }); fill('o-kp', 1, 49000);
  r = await ask('o-kp'); ok(r.ok, '库管 token 4.9 万 → 还能问（反证）');
  seed({ deciders: [] }); fill('o-sl', 50, 0);
  r = await ask('o-sl'); ok(!r.ok && r.limit, '业务经理已用 50 次（含本次占位）→ 第 51 次被拦');
  seed({ deciders: [] }); fill('o-pu', 19, 0);
  r = await ask('o-pu'); ok(r.ok, '物采已用 19 次 → 第 20 次放行（反证）');
  seed({ deciders: [] }); passed = 0;
  for (let i = 0; i < 4; i++) { r = await ask('o-g'); if (r.ok) passed++; }
  ok(passed === 3 && !r.ok && r.limit, '客户：前 3 次放行，第 4 次被拦：放行 ' + passed);
  seed({ deciders: [] }); fill('o-g', 1, 5000);
  r = await ask('o-g'); ok(!r.ok && r.limit, '客户 token 到 5 千 → 被拦');
  seed({ deciders: [] }); fill('o-top', 100, 0); fill('o-top', 1, 60000);
  r = await ask('o-top'); ok(r.ok, '公司领导已用 101 次、6 万 token → 照样放行');
  seed({ deciders: [] }); fill('o-top', 499, 0);
  r = await ask('o-top'); ok(r.ok, '公司领导第 500 次放行');
  r = await ask('o-top'); ok(!r.ok && r.limit && !r.global, '公司领导第 501 次被拦');
  seed({ deciders: ['u-brIn'] }); fill('o-brIn', 100, 0);
  r = await ask('o-brIn'); ok(r.ok, '名单内的分公司领导已用 101 次 → 放行（走高档）');

  console.log('\n③ 智能体配置读失败／不存在：名单内的人落回本岗位档，不报错');
  seed({ missingTrade: true, deciders: ['u-brIn'] });
  ok(await lim('o-brIn') === HI, '读失败（集合报不存在）→ 名单当空，分公司领导仍是领导档 500 · 150 万');
  ok(await lim('o-top') === HI && await lim('o-ad') === HI, '读失败时公司领导、运维不受影响');
  r = await ask('o-brIn'); ok(r.ok, '读失败时照常能问，不报错不拦人');
  seed({ noTradeDoc: true });
  ok(await lim('o-brIn') === HI, '配置文档不存在 → 同样空名单');
  seed({ cfg: { highUsers: ['u-brIn'] }, missingTrade: true });
  ok(await lim('o-brIn') === HI, '智能体配置读失败但 aiconfig.highUsers 在 → 仍按 highUsers 升档');
  seed(); S.ai_trade_config = [{ _id: 'CONFIG', responsibility: { companyDeciders: 'not-array' } }];
  ok(await lim('o-brIn') === HI, '名单字段形状不对 → 当空');

  console.log('\n④ 库里 roleLimits 覆盖对新档同样生效');
  seed({ cfg: { roleLimits: { top: { calls: 7, tokens: 70000 }, boss: { calls: 9 }, guest: { calls: 2, tokens: 2000 } } }, deciders: ['u-brIn'] });
  ok(await lim('o-top') === '7·70000' && await lim('o-brIn') === '7·70000', 'top 档覆盖：公司领导与名单内的人 7 · 7 万');
  ok(await lim('o-brOut') === '9·1500000', 'boss 档覆盖只改次数：名单外分公司领导 9 · 150 万（token 落默认）');
  ok(await lim('o-g') === '2·2000' && await lim('o-ad') === HI, '客户覆盖 2·2000；运维不受影响');
  seed({ deciders: [] });
  const sv = await call('o-ad', { action: 'setAiConfig', roleLimits: { top: { calls: 800, tokens: 2000000 } } });
  ok(sv.ok && sv.data.limits.top.calls === 800 && sv.data.limits.top.tokens === 2000000, '运维改 top 档额度成功');
  ok(await lim('o-top') === '800·2000000' && await lim('o-brOut') === HI, '改完公司领导生效，其他档不变');

  console.log('\n⑤ AI 使用统计：多一行「公司领导和指定人员」，原「领导」改名');
  seed({ deciders: ['u-brIn'] }); fill('o-top', 3, 100); fill('o-brIn', 2, 100); fill('o-brOut', 4, 100);
  const st = await call('o-ad', { action: 'aiStats' });
  const rows = (st.ok && st.data.roles) || [];
  const row = k => rows.find(x => x.role === k) || {};
  ok(rows.map(x => x.role).join() === 'top,admin,consignBoss,boss,keeper,sales,purchase,guest', '行顺序（问200-9 加集采和本部领导一档，其余原序不动）：top、admin、consignBoss、boss、keeper、sales、purchase、guest：' + rows.map(x => x.role).join());
  ok(row('top').name === '公司领导和指定人员' && row('boss').name === '分公司和科室领导', '名称：公司领导和指定人员／分公司和科室领导');
  ok(row('top').limit.calls === 500 && row('boss').limit.calls === 500 && row('guest').limit.calls === 3, '各行额度来自新表');
  ok(row('top').used.calls === 5 && row('boss').used.calls === 4, '今日已用按档归并：公司领导＋名单内共 5 次，名单外分公司领导 4 次');

  console.log('\n⑥ 全员熔断 200 万不变');
  const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'index.js'), 'utf8');
  ok(/const DAY_TOKEN_CAP = 2000000;/.test(src), 'DAY_TOKEN_CAP 仍是 2000000');
  seed({ deciders: [] }); fill('o-g', 1, 2000000);
  r = await ask('o-top'); ok(!r.ok && r.limit && r.global, '全员合计到 200 万：公司领导也被熔断');
  r = await ask('o-ad'); ok(r.ok, '运维不受熔断（要能进来排查）');
  seed({ deciders: [] }); fill('o-g', 1, 1900000);
  r = await ask('o-top'); ok(r.ok, '合计 190 万：公司领导照常（反证）');

  console.log(bad ? '\n❌ d1780 有 ' + bad + ' 处不对（共 ' + total + ' 项）' : '\n✅ d1780 全部通过（' + total + ' 项）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('  ❌ 异常 ' + (e && e.stack || e)); process.exit(1); });
