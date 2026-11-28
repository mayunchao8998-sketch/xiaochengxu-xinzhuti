// -*- coding: utf-8 -*-
// d5917 · 问543-7／8 日报：贸易分公司领导那份的自营待办（计划张数、待开票、待核入库）同用 planscope.selfBook 一条定义（含内部公司货主）；
//   情景测算 scenario 和情景点评 scenarioNote 按自营账另算一份给他，不拿全公司那份；老批次没有就给空。
// 样本：自营在库 10 吨、内部公司货主在库 5 吨、集采在库 100 吨；三家各一张已结算未开票出库 1 吨、各一张待审批计划。
//   贸易分公司领导：待审批 2、待开票 2、在库 13；公司领导（全公司那份）：在库 9。
// 反证：D5917_MUT=7 自营单改回只认没货主（待开票只剩 1）；8 qDaily 不换情景（拿全公司那份）；8b 内部公司货主不去货主就进在库（13 变 9）；
//   8c 综述事实句撤回全公司那份；8d 月研判本期撤回全公司那份（问543-8 补切）。
//   不带 MUT 时自己起子进程跑反证，各自必须红。末行「结果：…」。
'use strict';
const path = require('path'), cp = require('child_process');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const ROOT = path.join(__dirname, '..');
const MUT = String(process.env.D5917_MUT || '');
require('./clock_fixed');
const { load, S, as } = require('./load');
const MUTS = {
  '7': { from: 'const selfOs = osAll.filter(PSC.selfBook);', to: 'const selfOs = os;' },
  '8': { from: '  if (unit && fundSee) { if (base.scenarioNote !== undefined) base.scenarioNote =', to: '  if (false) { if (base.scenarioNote !== undefined) base.scenarioNote =' },
  '8b': { from: "const selfOsU = selfOs.map(o => (o && o.stockOwner === require('./orgunits.js').INTERNAL_COMPANY) ? Object.assign({}, o, { stockOwner: '' }) : o);", to: 'const selfOsU = selfOs;' },   // 问1298-07：dailyJob 那句（问1203 改成只认内部公司后锚点没跟上，原锚点只命中 briefInputsOf 那句，所以 0 格红）
  // 问543-8 补切（审核裁 11-04）：事实句撤回全公司那份；月研判本期撤回全公司那份
  '8c': { from: "const factsUnit = Object.assign({}, facts, { 本周: weekU, 上周: weekPrevU, 本月: monthU, 在库吨数: scenarioU.tons, 在库货值: stockValueU, 资金占用: stockValueU, 账面盈亏: scenarioU.markPnl, 待办: todoUnitCN });", to: 'const factsUnit = Object.assign({}, facts, { 待办: todoUnitCN });' },
  // 旧 M8d（保留备查）：from "{ 周期: '月', 本期: monthU, 上月同期: monthPrevU,"（问1196-03 后该句搬进 dailybrief.js inputs，改切喂给它的参数）
  '8d': { from: 'weekU, weekPrevU, monthU, monthPrevU, fund,', to: 'weekU, weekPrevU, monthU: month, monthPrevU: monthPrev, fund,' }
};
const ai = load('cloudfunctions/ai/index.js', MUT ? { replace: [MUTS[MUT]] } : undefined);
const llm = require(path.join(ROOT, 'cloudfunctions/ai/llm.js'));
const IC = require(path.join(ROOT, 'cloudfunctions/ai/orgunits.js')).INTERNAL_COMPANY;
const LLM_IN = [];
const enc = n => String(n).replace(/\d/g, d => '甲乙丙丁戊己庚辛壬癸'[d]), dec = t => Number(t.replace(/[甲乙丙丁戊己庚辛壬癸]/g, c => '甲乙丙丁戊己庚辛壬癸'.indexOf(c)));
llm._setModel(async p => { LLM_IN.push(String(p.messages[1].content)); return { text: '模拟稿' + enc(LLM_IN.length - 1), usage: { total_tokens: 1 } }; });
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const JC = '集采分公司', SPEC = 'Φ16×12000';
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const U = [
  { _id: 'u-top', _openid: 'o-top', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'u-trade', _openid: 'o-trade', name: '贸易分公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' }];
const IN = (id, w, x) => Object.assign({ _id: id, code: id, mode: 'in', date: '2026-09-01', voided: false, verified: true, totalWeight: w, orgUnit: '贸易分公司', items: [{ spec: SPEC, weight: w, pieces: 5, settled: true, costPrice: 4000 }], createTime: new Date('2026-09-01T02:00:00Z') }, x || {});
const OUT = (id, x) => Object.assign({ _id: id, code: 'CK-' + id, mode: 'out', wxStatus: 'done', date: '2026-09-10', voided: false, party: 'FAKE_客户', orgUnit: '贸易分公司', totalWeight: 1, totalSale: 4200, items: [{ spec: SPEC, weight: 1, pieces: 1, salePrice: 4200, saleAmount: 4200 }], saleSettleStatus: 'settled', saleInvoiceStatus: 'none', createTime: new Date('2026-09-10T02:00:00Z') }, x || {});
const PLN = (id, o) => Object.assign({ _id: id, schemeCode: 'JH-' + id, status: 'pending', customerName: 'FAKE_客户', createTime: new Date(), rows: [{ spec: 'Φ16', grade: 'HRB400E', pieces: 1, weight: 1, quotePrice: 4200 }], totalWeight: 1, rev: 1, byRole: 'sales', _openid: 'FAKE_sales' }, o);
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = JSON.parse(JSON.stringify(U));
  ['requests', 'counters', 'oplogs', 'exports', 'uc_week_snap', 'ailogs', 'aichecks', 'aipredicts', 'aidocs', 'intents', 'fundlogs'].forEach(c => { S[c] = []; });
  S.orders = [IN('IS', 10), IN('II', 5, { stockOwner: IC }), IN('IJ', 100, { stockOwner: JC, orgUnit: JC }), OUT('XS'), OUT('XI', { stockOwner: IC }), OUT('XJ', { stockOwner: JC, orgUnit: JC })];
  S.plans = [PLN('PS'), PLN('PI', { stockOwner: IC }), PLN('PJ', { stockOwner: JC })];
  S.prices = [{ _id: 'p1', date: '2026-09-01', spread: 0, items: [{ diameter: 16, category: '螺纹钢', mill: 4100, price: 4100 }], createTime: new Date() }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000, fundBatches: [] }];
  S.config = [{ _id: 'subscribe' }];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  S.aidaily = [];
}
const inOf = t => { const m = /^模拟稿([甲乙丙丁戊己庚辛壬癸]+)$/.exec(String(t || '')); return m ? LLM_IN[dec(m[1])] : null; };
const num = (s, k) => { const m = new RegExp('"' + k + '":(-?[\\d.]+)').exec(s || ''); return m ? Number(m[1]) : null; };
(async () => {
  console.log('\n【d5917】问543-7／8 日报自营口径' + (MUT ? '（反证 M' + MUT + '）' : ''));
  seed(); LLM_IN.length = 0;
  await ai._t.dailyJob(true);
  const snap = JSON.parse(JSON.stringify(S.aidaily));
  as('o-trade'); const dt = await ai.main({ action: 'qDaily' });
  as('o-top'); const dp = await ai.main({ action: 'qDaily' });
  const T = (dt && dt.data) || {}, P = (dp && dp.data) || {};
  // ⑦ 综述／周／月研判三段的模型输入：待办按 selfBook
  // 问1196-03：周／月研判不再由混元写（改 Claude 离线写、程序句兜底），原来读「模型输入」的 weekInsight／monthInsight 两格改读日报记录里的 briefIn（同一份输入，现在是写作备料）。
  //   旧 pin（保留备查）：for k of [digest, weekInsight, monthInsight] 读 inOf(T[k]) 的待审批 2、待开票 2。现 digest 照旧读模型输入；周月改读 briefIn.unit，并多核一条：程序句里也是这两个数，不是全公司那份的。
  {
    const x = inOf(T.digest);
    ok(x && num(x, '待审批') === 2 && num(x, '待开票') === 2, '⑦ 贸易分公司领导 digest 的输入：待审批 2、待开票 2（自营＋内部公司货主，集采不算；实 ' + (x ? num(x, '待审批') + '、' + num(x, '待开票') : '没拿到') + '）');
  }
  const BIu = (snap[0] && snap[0].briefIn && snap[0].briefIn.unit) || {}, BIb = (snap[0] && snap[0].briefIn && snap[0].briefIn.boss) || {};
  for (const k of ['week', 'month']) {
    const td = (BIu[k] || {}).待办 || {};
    const nm = Object.keys(td);
    ok(Object.keys(td).length > 0 && nm.every(n => !/待审批|待开票/.test(n) || Number(td[n]) === 2) && nm.some(n => /待审批/.test(n)) && nm.some(n => /待开票/.test(n)), '⑦ 贸易分公司领导 ' + k + ' 的写作备料（briefIn.unit）：待审批 2、待开票 2（实 ' + JSON.stringify(td) + '）');
    ok(T[k + 'Insight'] && T[k + 'Insight'].indexOf('模拟稿') !== 0 && /待办：/.test(T[k + 'Insight']) && /待审批 2 张/.test(T[k + 'Insight']) && /待开票 2 张/.test(T[k + 'Insight']), '⑦ 贸易分公司领导 ' + k + 'Insight 是程序句、待办按他的账（不是模型写的；实 ' + String(T[k + 'Insight']).slice(0, 80) + '）');
  }
  // ⑧ 情景
  const xs = inOf(T.scenarioNote), xp = inOf(P.scenarioNote);
  ok(!!xs && xs !== xp, '⑧ 贸易分公司领导的情景点评是另一份输入生成的，不是全公司那份');
  ok(num(xs, '在库吨') === 13, '⑧ 他那份情景点评的输入在库 13 吨（自营 9＋内部公司货主 4；实 ' + num(xs, '在库吨') + '）');
  ok(T.scenario && Number(T.scenario.tons) === 13 && P.scenario && Number(P.scenario.tons) === 9, '⑧ 情景测算：他看到 13 吨，公司领导那份 9 吨（实 ' + (T.scenario && T.scenario.tons) + '／' + (P.scenario && P.scenario.tons) + '）');
  // 旧 pin（保留备查）：他那份 weekInsight／monthInsight 的模型输入里情景与全公司那份不同。问1196-03 起改读 briefIn.unit／briefIn.boss 的情景。
  for (const k of ['week', 'month']) {
    ok(BIu[k] && BIb[k] && JSON.stringify(BIu[k].情景) !== JSON.stringify(BIb[k].情景), '⑧ 他那份 ' + k + ' 写作备料里的情景是自营账的，与全公司那份不同');
  }
  // ⑧ 补切：综述（事实句）和月研判的进出、在库按他自己的账（自营 10＋内部公司货主 5 入，各出 1；集采不算）
  const jx = t => { try { return JSON.parse(inOf(t)); } catch (e) { return null; } };
  const fd = jx(T.digest), fp = jx(P.digest);
  ok(fd && fp && Number(fd.在库吨数) === 13 && Number(fp.在库吨数) === 9, '⑧补 综述事实：他在库吨数 13，公司领导那份 9（实 ' + (fd && fd.在库吨数) + '／' + (fp && fp.在库吨数) + '）');
  ok(fd && fp && Number(fd.在库货值) > Number(fp.在库货值) && fd.资金占用 === fd.在库货值, '⑧补 综述事实：他的在库货值、资金占用按自营账算，与全公司那份不同（实 ' + (fd && fd.在库货值) + '／' + (fp && fp.在库货值) + '）');
  ok(fd && fp && fd.账面盈亏 !== undefined && JSON.stringify(fd.账面盈亏) !== JSON.stringify(fp.账面盈亏), '⑧补 综述事实：账面盈亏按自营账另算（实 ' + JSON.stringify([fd && fd.账面盈亏, fp && fp.账面盈亏]) + '）');
  ok(fd && fp && fd.本月 && fp.本月 && Number(fd.本月.出库吨) === 2 && Number(fp.本月.出库吨) === 1, '⑧补 综述事实：本月出库他 2 吨（含内部公司货主），公司领导那份 1 吨（实 ' + (fd && fd.本月 && fd.本月.出库吨) + '／' + (fp && fp.本月 && fp.本月.出库吨) + '）');
  // 旧 pin（保留备查）：读 inOf(T.monthInsight) 的本期出库 2／1 吨。问1196-03 起改读 briefIn.unit.month／briefIn.boss.month。
  ok(BIu.month && BIb.month && Number(BIu.month.本期.出库吨) === 2 && Number(BIb.month.本期.出库吨) === 1, '⑧补 月研判写作备料：本期出库他 2 吨，公司领导那份 1 吨（实 ' + (BIu.month && BIu.month.本期.出库吨) + '／' + (BIb.month && BIb.month.本期.出库吨) + '）');
  // 老批次：没有 unitTxt.scenarioNote／scenario，给空，不拿全公司那份顶
  seed(); S.aidaily = snap.map(d => { const y = JSON.parse(JSON.stringify(d)); if (y.unitTxt) { delete y.unitTxt.scenarioNote; delete y.unitTxt.scenario; } return y; });
  as('o-trade'); const dto = await ai.main({ action: 'qDaily' });
  const O = (dto && dto.data) || {};
  ok(dto && dto.ok && O.scenarioNote === '' && O.scenario === null, '⑧ 老批次没有自营那份：情景点评给空、情景测算给空（实 ' + JSON.stringify([O.scenarioNote, O.scenario && O.scenario.tons]) + '）');
  as('o-top'); const dpo = await ai.main({ action: 'qDaily' });
  ok(dpo && dpo.ok && dpo.data && dpo.data.scenarioNote === P.scenarioNote && dpo.data.scenario && Number(dpo.data.scenario.tons) === 9, '⑧ 公司领导照旧拿全公司那份');
  if (!MUT) {
    console.log('══ 反证 ══');
    for (const m of Object.keys(MUTS)) {
      const x = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D5917_MUT: m }), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
      const out = (x.stdout || '') + (x.stderr || '');
      const reds = (x.stdout || '').split('\n').filter(l => /❌/.test(l));
      const want = m === '7' ? '⑦' : '⑧';
      ok(!/找不到原文/.test(out) && reds.some(l => l.indexOf(want) >= 0), '反证 M' + m + '：' + reds.length + ' 格红');
    }
  }
  console.log('结果：' + (bad ? '❌ ' + bad + ' / ' + n + ' 项不对' : '✅ 全部通过（共 ' + n + ' 项）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 演练崩了：' + (e && e.stack || e)); process.exit(1); });
