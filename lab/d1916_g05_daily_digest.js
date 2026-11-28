// d1916 · 2026-10-16 G05 AI 主动日报里的亏损风险摘要：只引封存周报快照、带「数据截至」、程序算不调模型
//   1 每日批量落盘 aidaily.lossRisk：status ok，asOfText 以「数据截至」开头，rows 取最重 3 个（这里 2 个：Φ20 −7850、Φ16 −100），lines 含五类条目标题＋说明
//   2 公司领导、运维拿得到（qDaily 返回 lossRisk）；分公司领导、业务经理、库管、物采、客户拿不到
//   3 事后业务数据变了（再来 200 吨入库）日报摘要不变：不引实时
//   4 没有封存快照：摘要 status unavailable，不带任何规格与数字
//   5 摘要这条不进模型输入（模型提示词里没有 7,850／Φ20 的亏损风险字样）
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S, as } = require('./load');
const F = require('./g56_fixture');
const llm = require(path.join(__dirname, '..', 'cloudfunctions/ai/llm.js'));
const LLM_IN = [];
llm._setModel(async p => { LLM_IN.push(String(p.messages[1].content)); return { text: 'OUT#' + (LLM_IN.length - 1), usage: { total_tokens: 1 } }; });
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const seed = (snaps, os) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'u-bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
    { _id: 'u-s', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'u-k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'u-p', _openid: 'o-p', name: '物采', role: 'purchase', status: 'active', phoneVerified: true },
    { _id: 'u-g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '甲公司' }
  ];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  S.weekly_report_snap = snaps; S.orders = os || F.orders(); S.plans = F.plans(); S.prices = F.prices(); S.aidaily = [];
};
async function suite(ai, tag) {
  seed([F.sealed()]); LLM_IN.length = 0;
  await ai._t.dailyJob(true);
  const rec = (S.aidaily || [])[0] || {}, lr = rec.lossRisk || {};
  ok(lr.status === 'ok' && /^数据截至 /.test(lr.asOfText) && lr.rows.map(x => x.spec + ':' + x.floatYuan).join() === 'Φ20×12000:-7850,Φ16×9000:-100', tag + '1 日报摘要：ok、数据截至、Φ20 −7850／Φ16 −100（实得 ' + JSON.stringify(lr).slice(0, 120) + '）');
  ok(Array.isArray(lr.lines) && lr.lines.length === 5 && /有两账打架的单：打架（单） 1，账面（元） \+1,500\.00/.test(lr.lines.join('|')), tag + '1b 五条要点含「有两账打架的单」与打架 1 单、账面数格');
  const got = {};
  for (const o of ['o-b', 'o-a', 'o-bE', 'o-s', 'o-k', 'o-p', 'o-g']) { as(o); const d = await ai.main({ action: 'qDaily' }); got[o] = !!(d && d.ok && d.data && d.data.lossRisk); }
  ok(got['o-b'] && got['o-a'], tag + '2 公司领导、运维拿得到');
  ok(!got['o-bE'] && !got['o-s'] && !got['o-k'] && !got['o-p'] && !got['o-g'], tag + '2b 分公司领导、业务经理、库管、物采、客户拿不到（实得 ' + JSON.stringify(got) + '）');
  ok(!LLM_IN.some(x => /7,?850|亏损风险/.test(x)), tag + '5 摘要没进模型输入');
  const first = JSON.stringify(lr);
  seed([F.sealed()], F.orders().concat([F.IN('Z', '2026-10-13', F.P20, 200, 700)])); await ai._t.dailyJob(true);
  ok(JSON.stringify((S.aidaily[0] || {}).lossRisk) === first, tag + '3 事后多入 200 吨：摘要逐字不变，不引实时');
  seed([]); await ai._t.dailyJob(true);
  const l0 = (S.aidaily[0] || {}).lossRisk || {};
  ok(l0.status === 'unavailable' && !l0.rows && !l0.lines, tag + '4 没有封存快照：暂不可算，不带规格数字');
}
(async () => {
  console.log('\n【d1916】G05 日报亏损风险摘要');
  const ai = load('cloudfunctions/ai/index.js');
  await suite(ai, '');
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = async (tag, from, to) => {
    let i2; try { i2 = load('cloudfunctions/ai/index.js', { replace: [{ from, to }] }); } catch (e) { ok(false, '反证 ' + tag + ' 加载失败：' + e.message); return; }
    const b0 = bad, n0 = n, log = console.log, lines = []; console.log = x => lines.push(x);
    try { await suite(i2, ''); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log; const red = lines.filter(l => /❌/.test(l)); bad = b0; n = n0;
    ok(red.length > 0, '反证 ' + tag + '：去掉修复后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 56) + '…）');
  };
  await rev('日报不带摘要', "rec.lossRisk = require('./weekrisk.js').digest(await data.sealedWeekBoss());", "rec.lossRisk = { status: 'unavailable' };");
  await rev('分公司领导也给', "const UNIT_OK = ['bands', 'bandCard', 'bandNote', 'advices', 'oldest', 'market'];", "const UNIT_OK = ['bands', 'bandCard', 'bandNote', 'advices', 'oldest', 'market', 'lossRisk'];");
  console.log(bad ? ('\n❌ d1916 有 ' + bad + ' 处不对（共 ' + n + ' 条）') : ('\n✅ d1916 全部通过（共 ' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
