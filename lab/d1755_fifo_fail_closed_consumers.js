// d1755 · 2026-10-11 终审复核 P1-X2（甲）：四个消费面不把先进先出失败写成 0 或正常。
//   样本：9 月入 10 吨@3000、出 5 吨@3500，加一张孤儿更正（找不到原单）→ 先进先出来源有误；对照组去掉孤儿更正。
//   ① 看板页（真加载 pages/stock/index.js 调 _renderKpi）：利润、销售额、毛利、毛利率、周转都写「待核」，旧利润明细被清掉，不留上一次的数；无新增说明性灰字；结存吨照给
//   ② 单位窗口（api qUnitCost／qUnitWeek，分公司领导）：该周来源有误 → 周快照不封（ucWeekSeal 抛 FIFO_NOT_READY）、「待周结」，不下发成本毛利，不下发 0；对照组正常出数
//   ③ AI（core.bizWindow、assistant bizSummary／myProfit、ai/index flowSum）：不给盈利结论，钱为 null、文字写待核，吨数照给
//   ④ 日报（miniprogram/utils/brief.js 与邮件镜像、report.js 渲染）：该组利润数不出（null／待核），不写 0；两份 brief 逐字一致
// 撤修反证：把 kpi.js 四份换回基线 155b4ed3，本演练必须红；换回修复版再绿。
const assert = require('assert'), fs = require('fs'), path = require('path');
require('./clock_after_launch');
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const ROOT = path.join(__dirname, '..');
const K = require('../miniprogram/utils/kpi.js');
const core = require('../cloudfunctions/ai/core.js'), asst = require('../cloudfunctions/ai/assistant.js'), AI = require('../cloudfunctions/ai/index.js');
const B = require('../miniprogram/utils/brief.js'), BM = require('../cloudfunctions/dailyExportMail/brief.js'), RP = require('../cloudfunctions/dailyExportMail/report.js');
const api = load('cloudfunctions/api/index.js');
let bad = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SP = 'Φ16×9000', E = '贸易分公司';
const mk = (id, d, mode, w, amt, tgt, extra) => Object.assign({ _id: id, code: id, mode, wxStatus: (mode === 'out' ? 'done' : undefined),  voided: false, date: d, party: '甲', correctsCode: tgt, totalWeight: w, totalSale: amt, items: [Object.assign({ spec: SP, weight: w }, mode === 'in' ? { costPrice: 3000, costAmount: 3000 * w, settled: true } : { salePrice: 3500, saleAmount: amt })], logs: [] }, extra || {});
const GOOD = [mk('I', '2026-09-01', 'in', 10), mk('O', '2026-09-02', 'out', 5, 17500)];
const BAD = GOOD.concat([mk('X', '2026-09-03', 'out', -1, -3500, 'NOPE')]);
const wanS = v => (Number(v) / 10000).toFixed(3);

(async () => {
  console.log('\n【d1755】先进先出失败关闭：四个消费面');

  console.log('\n── ① 看板页 ──');
  const page = () => { const p = mkPage('pages/stock/index.js', { call: async () => [], alert: () => {}, askNotice: async () => true }); p.data = JSON.parse(JSON.stringify(p.data || {})); p.setData = x => Object.assign(p.data, x); return p; };
  const pg = page();
  pg._uc = { kpi: K.periodKpi(GOOD, [], '2026-09-01', '2026-09-30') }; pg._renderKpi([], []);
  ok(pg.data.kpi.gross === wanS(2500) && pg.data.kpiDetail.profit.eq.some(r => r.lab === '销售额（万元）' && r.v === wanS(17500) && !/万元/.test(String(r.v))), '对照：正常数据看板毛利 ' + pg.data.kpi.gross + ' 万、销售额 ' + pg.data.kpi.sale + ' 万');
  pg._uc = { kpi: K.periodKpi(BAD, [], '2026-09-01', '2026-09-30') }; pg._renderKpi([], []);   // 同一页接着刷新成来源有误：旧利润缓存要清
  const kd = pg.data.kpiDetail, txt = JSON.stringify(kd) + JSON.stringify(pg.data.kpi);
  ok(pg.data.kpi.gross === '—' && pg.data.kpi.sale === '—' && pg.data.kpi.rate === '—' && pg.data.kpi.hasRate === false, '来源有误：看板毛利／销售额写「待核」、毛利率「—」（实得 ' + [pg.data.kpi.gross, pg.data.kpi.sale, pg.data.kpi.rate].join('/') + '）');
  // 问1166 旧：ok(kd.profit.rows.every(r => r.v === '待核') && kd.profit.main === '待核', '来源有误：利润明细每一行都是「待核」，没有 0.000 万元');
  // 问1166：算不出的钱统一写「—」，全站不再出「待核」；利润明细与周转明细都不得含 待核／磅差／‰
  ok(kd.profit.rows.every(r => r.v === '—') && kd.profit.main === '—' && !/待核|磅差|‰/.test(JSON.stringify(kd)), '来源有误：利润明细每一行都是「—」，没有 0.000 万元，不含 待核／磅差／‰');
  ok(!/0\.250|1\.750|1\.500/.test(txt), '来源有误：上一次的毛利 0.250、销售额 1.750、成本 1.500 万元一个都没留（旧利润缓存已清）');
  ok(!/0\.000 万元/.test(txt), '来源有误：没有把失败写成 0.000 万元');
  ok(kd.profit.note === '' && kd.turns.note === '' && pg.data.kpi.noAvg === '', '来源有误：没有新增解释性灰字（备注为空）');
  ok(kd.turns.rows.some(r => /期末结存/.test(r.k) && r.v === '6.000 吨') && pg.data.kpi.avgStock === '3.000', '来源有误：物理结存吨照给（期末 6.000 吨、平均库存 3.000）');
  ok(pg.data.kpiReady === true, '来源有误：页面仍可渲染（kpiReady）');

  console.log('\n── ② 单位窗口（分公司领导）──');
  const seed = rows => { Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.users = [{ _id: 'bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E }]; S.requests = []; S.counters = []; S.oplogs = []; S.prices = []; S.orders = rows; as('o-bE'); };
  const wk = [mk('WI', '2026-09-07', 'in', 10), mk('WO', '2026-09-08', 'out', 5, 17500, undefined, { orgUnit: E })];
  const wkBad = wk.concat([mk('WX', '2026-09-09', 'out', -1, -3500, 'NOPE', { orgUnit: E })]);
  seed(wk);
  let u = await api.main({ action: 'qUnitCost', wins: [['2026-09-07', '2026-09-13']], dates: ['2026-09-13'] });
  const fk = u.data && u.data.fifo && u.data.fifo['2026-09-07|2026-09-13'];
  ok(u.ok && u.data.week && u.data.week.ready === true && fk && fk.cogs === 15000 && fk.okSale === 18000, '对照：正常周出数（成本 ' + (fk && fk.cogs) + '、计毛利收入 ' + (fk && fk.okSale) + '）');
  seed(wkBad);
  u = await api.main({ action: 'qUnitCost', wins: [['2026-09-07', '2026-09-13']], dates: ['2026-09-13'] });
  const ut = JSON.stringify(u);
  ok(u.ok && u.data.week.ready === false && u.data.week.state === '待周结', '来源有误：qUnitCost 该周「待周结」，不封存（week.ready=false）');
  ok(!u.data.fifo || Object.keys(u.data.fifo).length === 0, '来源有误：不下发任何窗口的先进先出成本毛利（fifo 为空，不是 cogs:0）');
  ok((S.ucweeks || []).length === 0, '（记录）封存集合未写入失败周');
  const w = await api.main({ action: 'qUnitWeek' });
  ok(w.ok && w.data.ready === false && w.data.state === '待周结' && !/"cogs"|"okSale"|"gross"/.test(JSON.stringify(w.data)), '来源有误：qUnitWeek 待周结，没有 cogs／okSale／gross 字段');
  const sealed = Object.keys(S).filter(k => /ucweek|unitweek|snap/i.test(k)).map(k => (S[k] || []).length).reduce((a, b) => a + b, 0);
  ok(sealed === 0, '来源有误：没有封出任何周快照（' + sealed + ' 条）');

  console.log('\n── ③ AI ──');
  // 2026-11-03 问499 全量新红：原夹具领导没填单位，新口径下空单位领导空范围；本段测公司领导的 AI 取数，夹具改填公司领导单位
  const me = { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', orgUnit: '公司领导' };
  const env = rows => ({ orders: async () => rows, prices: async () => [] });
  const bwG = core.bizWindow(GOOD, [], '2026-09-01', '2026-09-30', null, GOOD), bwB = core.bizWindow(BAD, [], '2026-09-01', '2026-09-30', null, BAD);
  ok(bwG.sale === 17500 && bwG.gross === 2500, '对照：bizWindow 正常 销售 17500、毛利 2500');
  ok(bwB.ready === false && bwB.code === 'FIFO_NOT_READY' && ['sale', 'cost', 'gross', 'gSale', 'pendSale', 'outSale', 'outCost'].every(f => bwB[f] === null), '来源有误：bizWindow ready:false，销售／成本／毛利等 null（不是 0）');
  ok(typeof bwB.inW === 'number' && bwB.inW === 10, '来源有误：入库吨照给（' + bwB.inW + '）');
  const args = { period: 'custom', start: '2026-09-01', end: '2026-09-30' };
  const sG = await asst.answer(me, 'bizSummary', args, '2026-09-30', env(GOOD)), sB = await asst.answer(me, 'bizSummary', args, '2026-09-30', env(BAD));
  ok(/毛利 0\.250 万元/.test(sG.text), '对照：bizSummary 正常给毛利 0.250 万元');
  ok(/缺成本核算结果/.test(sB.text) && !/待核|磅差|‰/.test(sB.text) && !/毛利 [-\d]/.test(sB.text) && !/毛利率/.test(sB.text) && sB.data.sale === null && sB.data.gross === null && sB.data.profitReady === false, '来源有误：bizSummary 写「缺成本核算结果…不报」（问1166 口径，不出待核），不给毛利数与毛利率；data.sale／gross 为 null（文字：' + sB.text.slice(0, 80) + '…）');
  ok(!/比上期.*(销售额|毛利)多/.test(sB.text) && sB.data.diff.sale === null && sB.data.diff.gross === null, '来源有误：不出销售额／毛利的上期差额');
  ok(sB.table.filter(r => r.项目 === '毛利').every(r => r.万元 === '—') && !/待核|磅差|‰/.test(JSON.stringify(sB.table)), '来源有误：表里毛利万元「—」，全表无待核／磅差／‰');
  const pB = await asst.answer(me, 'myProfit', args, '2026-09-30', env(BAD));
  ok(pB.profitReady === false && pB.table.filter(r => /销售额|成本|毛利/.test(r.项目)).every(r => r.值 === '—') && /缺成本核算结果/.test(pB.text) && !/待核|磅差|‰/.test(JSON.stringify(pB)), '来源有误：myProfit 销售额／成本／毛利都「—」，文字写缺成本核算结果，无待核／磅差／‰');
  const fG = AI._t.flowSum(GOOD, '2026-09-01', '2026-09-30', []), fB = AI._t.flowSum(BAD, '2026-09-01', '2026-09-30', []);
  ok(fG['毛利万元'] === 0.25, '对照：日批 flowSum 正常毛利 0.25 万');
  ok(fB['毛利万元'] === null && fB['销售额万元'] === null && fB['毛利率'] === null && fB.profitReady === false && /缺成本核算结果/.test(fB['毛利说明']) && !/待核|磅差|‰/.test(JSON.stringify(fB)), '来源有误：flowSum 销售额／毛利／毛利率 null、说明写缺成本核算结果（不是 0、不出待核）');

  console.log('\n── ④ 日报 ──');
  ok(fs.readFileSync(path.join(ROOT, 'miniprogram/utils/brief.js'), 'utf8') === fs.readFileSync(path.join(ROOT, 'cloudfunctions/dailyExportMail/brief.js'), 'utf8'), '两份 brief.js 逐字一致');
  const bG = BM.buildBrief(GOOD, [], {}, '2026-09-02'), bB = BM.buildBrief(BAD, [], {}, '2026-09-03'), bB2 = B.buildBrief(BAD, [], {}, '2026-09-03');
  ok(bG.out.gross === 2500 && bG.cum.gross === 2500 && bG.profitReady === undefined, '对照：日报正常 当日毛利 2500、累计 2500，无 profitReady 键');
  ok(bB.profitReady === false && ['sale', 'cost', 'gross', 'gSale', 'pendW'].every(f => bB.out[f] === null) && ['sale', 'cost', 'gross', 'pendW'].every(f => bB.cum[f] === null), '来源有误：日报当日与累计的销售额／成本／毛利都是 null');
  ok(JSON.stringify(bB) === JSON.stringify(bB2), '来源有误：小程序与邮件两份 brief 输出逐字相同');
  ok(bB.alerts.some(a => /成本核算未就绪/.test(a)), '来源有误：日报提醒里写「成本核算未就绪」');
  const tx = RP.renderText(Object.assign({ checks: [] }, bB), true), ht = RP.renderHtml(Object.assign({ checks: [] }, bB), true);
  // 问1166 旧：ok(/销售额 待核/.test(tx) && /出库成本 待核，毛利 待核/.test(tx) && /累计成本 待核，累计毛利 待核/.test(tx), '来源有误：邮件文本三处都写「待核」');
  ok(/销售额 —/.test(tx) && /出库成本 —，毛利 —/.test(tx) && /累计成本 —，累计毛利 —/.test(tx) && !/待核|磅差|‰/.test(tx), '来源有误：邮件文本三处都写「—」，不含 待核／磅差／‰');
  // 问1166 旧：ok(/待核/.test(ht) && !/NaN|undefined|null/.test(ht + tx), '来源有误：邮件 HTML 写「待核」，没有 NaN／null／undefined');
  ok(/—/.test(ht) && !/待核|磅差|‰/.test(ht) && !/NaN|undefined|null/.test(ht + tx), '来源有误：邮件 HTML 写「—」，没有 待核／磅差／‰，没有 NaN／null／undefined');
  ok(!/销售额 0\.00 元|毛利 0\.00 元|出库成本 0\.00 元|毛利率/.test(tx), '来源有误：邮件没有把失败写成 0.00 元，也没有毛利率');
  const tG = RP.renderText(Object.assign({ checks: [] }, bG), true);
  ok(/销售额 17,500\.00 元/.test(tG) && /出库成本 15,000\.00 元，毛利 2,500\.00 元，毛利率 14\.3%/.test(tG), '对照：正常日报文本照旧（销售额 17,500.00 元；成本 15,000.00 元，毛利 2,500.00 元，毛利率 14.3%）');

  console.log(bad ? '\n❌ d1755 有 ' + bad + ' 项不过（共 ' + n + ' 项）' : '\n✅ d1755 全部通过（' + n + ' 项）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('❌ d1755 异常', e); process.exit(1); });
