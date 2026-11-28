// d2051 · 2026-10-16 AI 检查 H08：日报、审批风险的模型文字存盘前过核数；模型全失败不标做完
//   m1 模型每次都抛错：dailyJob 不标 done（留 partial、aiFailAll），同日再触发会重来（模型再被调用）
//   m2 模型回的文字里有喂给它的输入里没有的数：整段不存（digest 空），aiOk=false、aiRejected>0
//   m3 模型回的文字只用输入里的数：照存，aiOk=true
//   m4 审批风险：模型那句带编造数 → 不存模型句，text 用程序命中原句，aiText=false
//   m5 反证：D2051_REVERT=1 在内存里把 askChecked 换回 askSoft、去掉全失败判断，必须红
// 用法：node lab/d2051_daily_check.js
const fs = require('fs'), path = require('path'), Module = require('module');
const REVERT = process.env.D2051_REVERT === '1';
if (REVERT) {
  const ANCHORS = [["if (badN.length) {", "if (false) {"], ["const allFail = ctx.calls.length > 0 && ctx.calls.every(c => c.error);", "const allFail = false;"]];
  const rd = fs.readFileSync;   // lab/load.js 自己读源码再 vm 跑，所以在读文件这一层换
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !/cloudfunctions\/ai\/index\.js$/.test(String(f))) return t;
    let u = t;
    for (const [from, to] of ANCHORS) { if (u.indexOf(from) < 0) { console.log('撤修锚点没找到：' + from); process.exit(3); } u = u.split(from).join(to); }
    return u;
  };
}
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
require('./clock_fixed');
const { load, S, as } = require('./load');
const F = require('./g56_fixture');
const llm = require('../cloudfunctions/ai/llm.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  S.weekly_report_snap = [F.sealed()]; S.orders = F.orders(); S.plans = F.plans(); S.prices = F.prices(); S.aidaily = []; S.aichecks = []; S.ailogs = [];
}
(async () => {
  const ai = load('cloudfunctions/ai/index.js');
  console.log('m1 模型全失败');
  seed(); let calls = 0; llm._setModel(async () => { calls++; throw new Error('429 模型限流'); });
  const r1 = await ai._t.dailyJob(false);
  let rec = (S.aidaily || [])[0] || {};
  console.log('  ' + JSON.stringify(r1) + ' | status=' + rec.status + ' aiOk=' + rec.aiOk);
  ok(rec.status !== 'done' && rec.aiOk === false, '全失败：status 不是 done（' + rec.status + '）、aiOk=false');
  const c1 = calls; await ai._t.dailyJob(false);
  ok(calls > c1, '同日再触发会重来（模型再被调用 ' + (calls - c1) + ' 次）');
  console.log('m2 编造数不存');
  seed(); llm._setModel(async p => ({ text: '今日在库货值约 98765 万元，须先清库。', usage: { total_tokens: 1 } }));
  await ai._t.dailyJob(false);
  rec = (S.aidaily || [])[0] || {};
  // 问1196-03：周分析不再由混元写（旧钉：weekInsight 为空）。现钉更严：digest 仍为空；weekInsight 必须恰是程序模板句（只含备料里的数），不是混元那句、不空
  const DBF = require('../cloudfunctions/ai/dailybrief.js');
  ok(rec.status === 'done' && rec.digest === '' && rec.weekInsight === DBF.programText('week', rec.briefIn.boss.week) && rec.weekInsight.length > 10 && rec.aiOk === false && rec.aiRejected > 0, 'digest 为空、weekInsight 是程序句、aiOk=false、aiRejected=' + rec.aiRejected);
  ok(!/98765/.test(JSON.stringify(rec)), '编造的 98765 一处都没存');
  console.log('m3 只用输入里的数照存');
  seed();
  llm._setModel(async p => {
    const u = String(p.messages ? p.messages[p.messages.length - 1].content : p.user || '');
    const f = (u.match(/"在库吨数":([\d.]+)/) || [])[1];
    return { text: f ? '在库 ' + f + ' 吨，关注库龄。' : '暂无异常。', usage: { total_tokens: 1 } };
  });
  await ai._t.dailyJob(false);
  rec = (S.aidaily || [])[0] || {};
  console.log('  digest=' + JSON.stringify(rec.digest) + ' aiOk=' + rec.aiOk);
  ok(/^在库 [\d.]+ 吨/.test(rec.digest || '') && rec.aiRejected === 0, 'digest 里的在库吨数来自输入，照存、aiRejected=0');
  console.log('m4 审批风险');
  seed();
  const plan = (S.plans || []).find(p => p.status === 'pending') || S.plans[0];
  const rk = (txt) => { llm._setModel(async () => ({ text: txt, usage: { total_tokens: 1 } })); return ai._t.riskFor ? ai._t.riskFor(plan, { os: S.orders, stock: {}, fundLimit: 1000, fundUsed: 5000000 }, { calls: [] }) : null; };
  const r4 = await rk('这单会占用额度 77777 万元，请注意。');
  console.log('  hits=' + (r4.hits || []).length + ' text=' + r4.text + ' aiText=' + r4.aiText);
  ok((r4.hits || []).length > 0, '造出了命中的风险（否则本例没有意义）');
  ok(r4.aiText === false && !/77777/.test(r4.text), '编造数不存、改用程序命中原句');
  const r6 = await rk('Φ20×12000 计划 30 吨，在库只有 0 吨；预付额度已用 500000%，先看库存。');
  console.log('  text=' + r6.text + ' aiText=' + r6.aiText);
  ok(r6.aiText === false && !/先看库存/.test(r6.text), '问1196 H14：模型句不再采用，恒为程序命中原句（aiText=false）');
  const r7 = await rk('这单要 30 吨，在库只有 0 吨，先看库存。');
  ok(r7.aiText === false && r7.text === r6.hits.map(h => h.text).join('；'), '模型句漏了额度命中：不存模型句，退回程序原句（aiText=false）');
  console.log(bad ? ('d2051 ❌ ' + bad + ' 项不过' + (REVERT ? '（撤修模式）' : '')) : ('d2051 ✅ 全过' + (REVERT ? '（撤修模式，不该全过）' : '')));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
