// d174 · 待办 4.7（L1）AI 每日批量按用户范围取（2026-09-23）：全公司一份的综述 / 周月研判 / 情景 / 待办汇总不给分公司 / 科室领导
// （D9：本单位的钱只看本单位）；行情、出库建议、资金额度、最老库存照给；问 AI「今天要点」走同一份裁剪。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');   // 2026-10-03：固定月中，不随真实日期漂（月初另见 d505）
const { load, S, as } = require('./load');
const ai = load('cloudfunctions/ai/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (o, ev) => { as(o); return ai.main(ev); };
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);

(async () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-bE', _openid: 'o-bE', name: '集采领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '集采分公司' },
    { _id: 'u-bM', _openid: 'o-bM', name: '贸易领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
    { _id: 'u-old', _openid: 'o-old', name: '老领导', role: 'boss', status: 'active', phoneVerified: true }
  ];
  ['ailogs', 'aichecks', 'aipredicts', 'aidocs', 'aiconfig', 'orders', 'plans', 'prices', 'oplogs', 'requests', 'counters'].forEach(c => { S[c] = []; });
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: false }];
  S.aidaily = [{ _id: today(), day: today(), status: 'done', aiOk: true, digest: '全公司本周销售额 120 万、毛利 8 万', weekInsight: '天津分公司毛利下滑', monthInsight: '月度全公司',
    scenario: [{ x: 1 }], scenarioNote: '情景', bands: [{ spec: 'Φ14', last: 3200, chg5: 10, trend: 'up' }], bandNote: '行情', advices: [{ spec: 'Φ14', text: '建议出' }],
    fund: { limit: 100, used: 50 }, alerts: [{ text: '天津 王某 夜里作废' }], todo: { total: 30 }, oldest: [{ spec: 'Φ28' }], batchNote: '批次', market: '行情解读' }];
  console.log('\n【d174】AI 每日批量按范围取');
  const top = await call('o-b', { action: 'qDaily' });
  ok(top.ok && top.data.digest && top.data.weekInsight && top.data.alerts && !top.data.unitNote, '公司领导：全给（综述、研判、巡检、待办汇总）');
  const old = await call('o-old', { action: 'qDaily' });
  ok(old.ok && old.data.digest && !old.data.unitNote, '没填单位的老领导：按公司领导算，全给');
  // 2026-11-21 问1085／问1201：电商等分公司已撤；集采分公司领导（寄存账单位）每日批量只给本单位寄存卡 consign，全公司口径的任何一块（含行情、出库建议、额度环、本单位那一句）一概不给
  const br = await call('o-bE', { action: 'qDaily' });
  const raw = JSON.stringify(br.data || {});
  ok(br.ok && ['digest', 'weekInsight', 'monthInsight', 'scenario', 'scenarioNote', 'alerts', 'todo', 'fund', 'bands', 'advices', 'oldest', 'market', 'unitNote', 'batchNote'].every(k => br.data[k] === undefined), '集采分公司领导：全公司口径（综述 / 研判 / 情景 / 巡检 / 待办汇总 / 额度环 / 行情 / 出库建议 / 最老库存）一概不给');
  ok(br.data.consign && br.data.consign.unit === '集采分公司' && !/120 万|天津/.test(raw), '集采分公司领导：只给本单位寄存卡，返回里查不到全公司销售额、别单位的名字');
  // 问499／问1004：贸易分公司领导按额度判据放行 fund 与综述类（不看 unitScope），本单位那一句仍给
  const bm = await call('o-bM', { action: 'qDaily' });
  const rawM = JSON.stringify(bm.data || {});
  ok(bm.ok && !/120 万|天津/.test(rawM) && !bm.data.alerts && !bm.data.todo, '贸易分公司领导：返回里查不到全公司销售额、别单位的名字，巡检／待办汇总不给');
  ok(bm.data.bands && bm.data.advices && bm.data.fund && bm.data.oldest && bm.data.market, '贸易分公司领导：行情、出库建议、最老库存照给；额度环照给（额度只给两类领导和运维）');
  ok(/^贸易分公司本周销售/.test(bm.data.unitNote || '') && !/看板|经营报告里看|无单位|\u0000/.test(bm.data.unitNote || ''), '按本单位另算一句（本周销售、待审批计划），不指页（2026-09-24 AI 开放 §六-6）');
  console.log(bad ? ('\n❌ d174 有 ' + bad + ' 处不对') : '\n✅ d174 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
