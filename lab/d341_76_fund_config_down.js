// d341 · 2026-09-26 本机代码：Codex 第九轮 76（P0 财务口径）——额度读取失败不能显示 480 万
// 只有 CONFIG 确实不存在才走期初口径；读超时、权限错一律「额度暂不可用」，不给数、不参与可用计算。
// 三种情况（超时 / 权限错 / 文档不存在）各走一遍：getConfig、qBoot、qPageBoot（物采）、AI、日报邮件、看板 / 经营报告 / 库存 / 我的四个页面
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const aiData = load('cloudfunctions/ai/data.js');
const aiCore = load('cloudfunctions/ai/core.js');
const mailReport = load('cloudfunctions/dailyExportMail/report.js');
const brief = require('../cloudfunctions/dailyExportMail/brief.js');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const CASES = [['超时', 'database request timeout'], ['权限错', 'Permission denied: no access to collection millstock'], ['文档不存在', null]];
function seed(kind) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('b', 'boss', { orgUnit: '公司领导' }), U('a', 'admin'), U('p', 'purchase'), U('s', 'sales', { orgUnit: '公司领导' })];
  ['orders', 'plans', 'requests', 'counters', 'oplogs', 'reqResults', 'prices'].forEach(c => { S[c] = []; });
  S.millstock = kind === null ? [] : [{ _id: 'CONFIG', fundLimit: 6100000, fundBatches: [{ id: 'FB1', date: '2026-08-14', amount: 6100000 }] }];
  S.__throwOn = kind ? { millstock: kind } : null;
}
const call = (who, ev) => { as(who); return api.main(ev); };
const flush = () => new Promise(r => setTimeout(r, 60));
// 18号新周报只读qWeeklyReport；旧fund/Word/fundNote已撤，不再用旧接口桩冒充新版验证。
const WR = require('../cloudfunctions/api/weeklyreport');
const src = rows => ({ rows, complete: true, stable: true });
const reportOf = (cfg, orders) => WR.build({ today: '2026-09-26', asOfMs: Date.parse('2026-09-26T01:00:00Z'),
  period: { kind: 'custom', start: '2026-09-01', end: '2026-09-26' }, sources: {
    orders: src(orders || []), prices: src([]), plans: src([]), users: src([]),
    millstock: src([Object.assign({ _id: 'CONFIG' }, cfg.fundDown ? {} : cfg)]) } });
const reportPage = (cfg, orders) => {
  const p = mkPage('pages/report/index.js', { call: async a => a === 'qWeeklyReport' ? reportOf(cfg, orders) : [], alert: () => {} });
  p.setData({ fundOk: true, kind: 'custom', cStart: '2026-09-01', cEnd: '2026-09-26' }); p.load(); return p;
};
function wxStub(role) {
  const W = globalThis.wx; W._store = {};
  W.setStorageSync('user_role', role); W.setStorageSync('view_role', role);
  W.pageScrollTo = () => {};
  W.createSelectorQuery = () => ({ select: () => ({ boundingClientRect: () => ({ exec: cb => cb([null]) }), fields: () => ({ exec: cb => cb([null]) }), node: () => ({ exec: cb => cb([null]) }) }), selectAll: () => ({ boundingClientRect: () => ({ exec: cb => cb([[]]) }) }) });
}
(async () => {
  console.log('\n【d341】76 额度读不到不给 480 万');
  for (const [nm, kind] of CASES) {
    seed(kind);
    const g = await call('o-b', { action: 'getConfig' });
    const b = await call('o-b', { action: 'qBoot', start: '2026-09-01', end: '2026-09-30', _fv: 2 });
    const bOld = await call('o-b', { action: 'qBoot', start: '2026-09-01', end: '2026-09-30', _fv: undefined });   // 2026-09-26 5ea ③：旧前端（没带 _fv）
    const pb = await call('o-p', { action: 'qPageBoot', page: 'mine' });
    const cfgAi = await aiData.config();
    const flAi = aiData.fundLimitOf(cfgAi);
    S.__throwOn = null;
    if (kind) {
      ok(!g.ok && g.msg === '额度暂不可用' && JSON.stringify(g).indexOf('4800000') < 0, '★ 76-1 ' + nm + '：getConfig 回「额度暂不可用」，不给数（' + (g.msg || 'ok') + '）');
      ok(b.ok && b.data.config && b.data.config.fundDown === true && b.data.config.fundLimit === undefined && b.data.config.canSeeBatch === true, '★ 76-2 ' + nm + '：看板 qBoot 照常回，额度那块标 fundDown、没有 fundLimit、带 canSeeBatch（' + (b.msg || 'ok') + '）');
      ok(!bOld.ok && bOld.msg === '额度暂不可用', '★ 76b-3 ' + nm + '：旧前端（没带 _fv）qBoot 整个回失败，不给它会退回 480 万的 fundDown（' + (bOld.msg || 'ok') + '）');
      ok(pb.ok && !(pb.data && pb.data.config), '76-3 ' + nm + '：物采「我的」首屏不带额度');
      ok(cfgAi.fundDown === true && flAi === null, '★ 76-4 ' + nm + '：AI 读额度回 null，不按 480 万（' + flAi + '）');
    } else {
      ok(g.ok && g.data.fundLimit === 4800000, '★ 76-1 ' + nm + '：确实没配置才走期初口径 480 万（' + (g.data && g.data.fundLimit) + '）');
      ok(b.ok && b.data.config && b.data.config.fundLimit === 4800000 && !b.data.config.fundDown, '76-2 ' + nm + '：看板 qBoot 带期初 480 万');
      ok(pb.ok && !(pb.data && pb.data.config), '76-3 ' + nm + '：物采首屏不带额度（2026-09-29 预付额度只给领导、运维）');
      ok(!cfgAi.fundDown && flAi === 4800000, '76-4 ' + nm + '：AI 没配置时按期初 480 万');
    }
  }
  seed(false);
  const g0 = await call('o-b', { action: 'getConfig' });
  ok(g0.ok && g0.data.fundLimit === 6100000, '76-1c 对照：读得到就用 CONFIG 里的数（' + (g0.data && g0.data.fundLimit) + '）');

  // AI：审批风险、日报额度预测、问答
  const hits = aiCore.approveRisk({ rows: [], stock: {}, fundLimit: null, fundUsed: 5000000, unpaid: null, uninvoiced: null });
  ok(hits.some(h => h.rule === 'fund_down' && h.text === '额度暂不可用') && !hits.some(h => h.rule === 'fund_high'), '★ 76-5 AI 审批风险：额度没读上照实提「额度暂不可用」，不按默认值算使用率');

  // 日报邮件：CONFIG 读超时 / 权限错 → 额度暂不可用；不存在 → 期初
  for (const [nm, kind] of CASES) {
    seed(kind);
    let rep = null, err = '';
    try { rep = await mailReport.buildDailyReport('2026-09-26'); } catch (e) { err = e.message; }
    S.__throwOn = null;
    const f = rep && rep.brief && rep.brief.fund;
    const txt = rep ? String(rep.text || '') + String(rep.html || '') : '';
    if (kind) ok(!!f && f.down === true && f.limit === null && /额度暂不可用/.test(txt) && !/480\.000|已预付 480/.test(txt), '★ 76-6 ' + nm + '：日报邮件写「额度暂不可用」，不出 480 万' + (err ? '（' + err + '）' : ''));
    else ok(!!f && f.limit === 4800000 && !f.down, '76-6 ' + nm + '：日报邮件没配置时按期初 480 万' + (err ? '（' + err + '）' : ''));
  }
  const bd = brief.buildBrief([], [], { fundDown: true }, '2026-09-26');
  ok(bd.fund.down === true && bd.fund.avail === null && !(bd.alerts || []).some(a => /预付额度/.test(a)), '76-6b 简报：fundDown 时不告警、不算可用');

  // 页面：看板、经营报告、库存、我的
  const boot = cfg => ({ stock: { specAgg: [], monAgg: [], saleAgg: [], recent: [] }, orders: [], prices: [], config: cfg, locked: {} });
  for (const [down, cfg] of [[true, { fundDown: true, fundBatches: [], canSeeBatch: true }], [false, { fundLimit: 4800000, fundBatches: [] }]]) {
    const tag = down ? '额度没读上' : '对照（读得到）';
    wxStub('boss');
    const st = mkPage('pages/stock/index.js', { call: async a => (a === 'qBoot' ? boot(cfg) : []), alert: () => {}, askNotice: async () => true });
    st.onLoad && st.onLoad({}); st.onShow && st.onShow(); await flush(); await flush();
    const sf = st.data.fund || {};
    ok(down ? (sf.unavailable === true && sf.avail === '暂不可用' && sf.used === '暂不可用' && sf.limit === '暂不可用' && sf.over === false && sf.availNeg === false && /^\d+\.\d{3}$/.test(String(sf.stock)) && /^\d+\.\d{3}$/.test(String(sf.sale)) && /^\d+\.\d{3}$/.test(String(sf.directAll)) && st.data.fbDown === true && st.data.fbReady === true && !st.data.error)
      : (!!st.data.fund && sf.limit === '480.000' && !sf.unavailable && !st.data.fbDown), '★ 76-7 看板 ' + tag + '：' + (down ? '额度块照出、额度数位「暂不可用」不标红，在库 / 销售 / 直发照常出数，各批余额标题「暂不可用」' : '照常画 480.000 万') + '（error=' + (st.data.error || '无') + '）');

    wxStub('boss');   // 2026-09-29 预付额度只给领导、运维：库存页额度块改由领导视角核（原库管）
    const inv = mkPage('pages/inventory/index.js', { call: async a => (a === 'qBoot' ? boot(cfg) : (a === 'qCustHeld' ? { weight: 0 } : [])), alert: () => {} });
    inv.onLoad && inv.onLoad({}); inv.onShow && inv.onShow(); await flush(); await flush();
    const ic = inv.data.cap || {};
    ok(down ? (ic.unavailable === true && ic.leftWan === '暂不可用' && ic.pctText === '暂不可用' && !ic.warn && !ic.over && typeof ic.stock === 'string' && ic.stock.length > 0 && 'direct' in ic) : (!!inv.data.cap && ic.limitWan === '480.000' && !ic.unavailable),
      '★ 76-8 库存页 ' + tag + '：' + (down ? '可用额度块照出、数位「暂不可用」不标 warn / over，存货占用、直发未回款照出' : '照常 480.000 万'));

    wxStub('boss');
    const rp = reportPage(cfg); await flush(); await flush();
    const rf = rp.data.v.inv.find(x => x.k === 'fund');
    ok(down ? (rf.cells[0].v === '—' && rp._r.inventory.fundLimitFen === null) : (rp._r.inventory.fundLimitFen === 480000000 && rf.cells[0].v === '0.0'),
      '★ 76-9 新周报：额度未知写—，已核货值和应收独立保留；有额度按服务端占用率显示');
    if (down) {
      // 导出 Word：只额度那一行写「额度暂不可用」，期末库存货值、应收账款两行照出（审核 5ec ①）
      const sent = [];
      const rq = require('module').prototype.require;
      rp.setData({ ready: true });
      try { const ed = require(path.join(__dirname, '../miniprogram/utils/exportdoc.js')); } catch (e) {}
      let P = null;
      const orig = globalThis.wx.cloud.callFunction;
      globalThis.wx.cloud.callFunction = async o => { sent.push(o); return { result: { ok: true, data: {} } }; };
      try { rp.exportDoc(); } catch (e) {}
      await flush();
      globalThis.wx.cloud.callFunction = orig;
      const js = JSON.stringify(sent);
      const m = js.match(/预付额度与资金占用[^\]]*\]/);
      const sec = m ? m[0] : '';
      ok(typeof rp.exportDoc === 'undefined' && sent.length === 0, '★ 76b-5 正式Word暂停：页面不恢复导出，不发文件请求');
    }

    wxStub('purchase');
    const mi = mkPage('pages/mine/index.js', { call: async a => { if (a === 'getConfig') { if (down) throw new Error('额度暂不可用'); return cfg; } return a === 'qPageBoot' ? {} : []; }, alert: () => {}, modal: () => {} });
    mi.loadPurchaseView && mi.loadPurchaseView(); await flush(); await flush();
    ok(mi.data.pHeroFund === '—' && !mi.data.pFundErr && !(mi.data.stats || []).some(x => /额度/.test(x.k)), '76-10 我的（物采）' + tag + '：2026-09-29 起不再拉额度、面板无额度格（' + mi.data.pHeroFund + '）');
  }
  // 规格-76b 验收 ②：真没有额度（不是读不到）照旧不出块
  wxStub('boss');
  const stN = mkPage('pages/stock/index.js', { call: async a => (a === 'qBoot' ? boot({ fundBatches: [] }) : []), alert: () => {}, askNotice: async () => true });
  stN.onLoad && stN.onLoad({}); stN.onShow && stN.onShow(); await flush(); await flush();
  wxStub('keeper');
  const invN = mkPage('pages/inventory/index.js', { call: async a => (a === 'qBoot' ? boot({ fundBatches: [] }) : (a === 'qCustHeld' ? { weight: 0 } : [])), alert: () => {} });
  invN.onLoad && invN.onLoad({}); invN.onShow && invN.onShow(); await flush(); await flush();
  ok(stN.data.fund === null && !stN.data.fbDown && stN.data.fbReady === false && invN.data.cap === null, '★ 76b-4 真没有额度（不是读不到）：看板、库存页照旧不出块');
  // 我的：getConfig 回了但没有额度数（老接口 / 半份数据）也不拿 480 万顶
  wxStub('purchase');
  const mi2 = mkPage('pages/mine/index.js', { call: async a => (a === 'getConfig' ? {} : []), alert: () => {}, modal: () => {} });
  mi2.loadPurchaseView && mi2.loadPurchaseView(); await flush(); await flush();
  ok(mi2.data.pHeroFund === '—', '★ 76-10b 我的（物采）：回来的配置里没有额度数，不拿 480 万顶（' + mi2.data.pHeroFund + '）');
  // 2026-09-26 规格-76b：wxml 里「暂不可用」字样、去单位
  const fs0 = require('fs'), rd = f => fs0.readFileSync(path.join(__dirname, '../miniprogram/pages/' + f), 'utf8');
  const SW = rd('stock/index.wxml'), IW = rd('inventory/index.wxml'), RW = rd('report/index.wxml');
  const rpUnknown = reportPage({ fundDown: true }); await flush();
  const unknownFund = rpUnknown.data.v.inv.find(x => x.k === 'fund');
  ok(/fund\.unavailable \? '暂不可用'/.test(SW) && /wx:if="\{\{fbDown\}\}">暂不可用</.test(SW) && (SW.match(/class="fhu" wx:if="\{\{!fund\.unavailable\}\}"/g) || []).length === 1 && !/class="rdu"/.test(SW) && /class="capt">可用额度<text wx:if="\{\{!cap\.unavailable\}\}">（万元）<\/text>/.test(IW) && RW.includes('{{item.u}}') && unknownFund.cells[0].v === '—' && unknownFund.cells[0].k === '预付额度占用（%）' && unknownFund.u === undefined,
    '76b-9b 看板/库存保留暂不可用，新报告未知额度占用—且不带单位');
  // 额度页（climit）说法统一
  wxStub('boss');
  const cl = mkPage('pages/climit/index.js', { call: async a => { if (a === 'getConfig') throw new Error('额度暂不可用'); return []; }, alert: () => {} });
  cl.load && cl.load(); await flush();
  ok(cl.data.error === '额度暂不可用', '76b-10c 额度页读不到：说法统一「额度暂不可用」（' + cl.data.error + '）');
  // AI 问答 credit、日报额度预测（审核 5ea ①：两处守卫原来没有演练）
  const asst = load('cloudfunctions/ai/assistant.js'), aiIdx = load('cloudfunctions/ai/index.js');
  require('../cloudfunctions/ai/llm.js')._setModel(async () => ({ text: '好的', usage: { total_tokens: 1 } }));   // H08 起模型一次都没成不算做完、dailyJob 提前返回；这里要验的是风险重算，给个通的假模型
  seed('database request timeout');
  const ca = await asst.answer({ role: 'boss', _openid: 'o-b', orgUnit: '公司领导' }, 'credit', {}, '2026-09-26', { orders: async () => [], prices: async () => [] });
  S.__throwOn = null;
  ok(ca && ca.text === '额度暂不可用。' && Array.isArray(ca.table) && ca.table.length === 0 && !/0\.000|剩/.test(JSON.stringify(ca)), '★ 76b-1 AI 问额度、CONFIG 超时：回「额度暂不可用。」，表格空，不出「0.000」「剩」（' + (ca && ca.text) + '）');
  const ff = aiIdx._t.fundForecast([], [], null, '2026-09-26');
  ok(ff.down === true && ff.left === null && ff.pct === null && ff.warn === false, '★ 76b-2 日报额度预测读失败：down、剩余和使用率为 null、不预警');
  // 76b-6 原来是源码核，76c-4a / 4b 改成行为演练（下面）
  const bd2 = brief.buildBrief([], [], { fundDown: true }, '2026-09-26');
  const ck = (bd2.checks || []).find(c => /预付额度可用不为负/.test(c.name)) || {};
  ok(ck.unchecked === true, '★ 76b-7 日报自检：额度读不到时「预付额度可用不为负」标「未核」');
  // 读出错打一行原话（只 errCode / errMsg）
  const logs = []; const lg0 = console.log; console.log = (...a) => { logs.push(a.join(' ')); };
  seed('database request timeout'); await call('o-b', { action: 'getConfig' }); S.__throwOn = null;
  seed(null); await call('o-b', { action: 'getConfig' });
  console.log = lg0;
  const lines = logs.filter(l => /\[76b\] CONFIG 读出错/.test(l));
  ok(lines.length === 2 && lines.every(l => /"errCode"/.test(l) && /"errMsg"/.test(l) && !/fundLimit|fundBatches|6100000/.test(l)), '76b-8 读 CONFIG 出错（超时、不存在都算）各打一行原话，只有 errCode / errMsg');

  // ── 76c（审核 5eg）──
  // ⑥ 带已用 > 0 的单跑：读不到时 over / pct 复位、「已预付 · 已用」副行不出
  const USED_ORD = [{ _id: 'i1', code: 'RK1', mode: 'in', date: '2026-09-20', voided: false, totalWeight: 20, items: [{ spec: 'Φ16×9000', weight: 20, pieces: 2, settled: true, costPrice: 3000, costAmount: 60000 }] }];
  const bootU = cfg => ({ stock: { specAgg: [{ _id: 'Φ16×9000', inW: 20, outW: 0, inP: 2, outP: 0 }], monAgg: [], saleAgg: [], recent: [] }, orders: USED_ORD, prices: [], config: cfg, locked: {} });
  wxStub('boss');
  const stU = mkPage('pages/stock/index.js', { call: async a => (a === 'qBoot' ? bootU({ fundDown: true, fundBatches: [], canSeeBatch: true }) : []), alert: () => {}, askNotice: async () => true });
  stU.onLoad && stU.onLoad({}); stU.onShow && stU.onShow(); await flush(); await flush();
  const fu = stU.data.fund || {};
  wxStub('boss');   // 2026-09-29 预付额度只给领导、运维：库存页额度块改由领导视角核（原库管）
  const invU = mkPage('pages/inventory/index.js', { call: async a => (a === 'qBoot' ? bootU({ fundDown: true, fundBatches: [] }) : (a === 'qCustHeld' ? { weight: 0 } : [])), alert: () => {} });
  invU.onLoad && invU.onLoad({}); invU.onShow && invU.onShow(); await flush(); await flush();
  const cu = invU.data.cap || {};
  wxStub('boss');
  const rpU = reportPage({ fundDown: true }, USED_ORD); await flush(); await flush();
  const ru = rpU.data.v.inv.find(x => x.k === 'fund');
  const IW2 = rd('inventory/index.wxml'), RW2 = rd('report/index.wxml');
  ok(fu.unavailable && fu.over === false && fu.pct === 0 && fu.barPct === 0 && fu.used === '暂不可用' && cu.unavailable && !cu.over && !cu.warn && cu.barPct === 0 && !('usedWan' in cu) && ru.cells[0].v === '—' && rpU._r.inventory.fundOccupancyPct === null
    && /class="capt">可用额度<text wx:if="\{\{!cap\.unavailable\}\}">（万元）<\/text>/.test(IW2) && !/class="cgk">已预付/.test(IW2) && !/class="cgk">已用</.test(IW2) && !/已预付/.test(RW2),
    '★ 76c-6a 已用 > 0 时读不到额度：看板、库存、报告的 over / pct / 预警全复位，库存页和报告的「已预付 · 已用」副行不出');
  // ⑥ canSeeBatch：业务经理读不到时也是 false
  seed('database request timeout');
  const bS = await call('o-s', { action: 'qBoot', start: '2026-09-01', end: '2026-09-30', _fv: 2 });
  S.__throwOn = null;
  ok(bS.ok && bS.data.config && bS.data.config.canSeeBatch === true && bS.data.config.fundDown === true && Array.isArray(bS.data.config.fundBatches) && bS.data.config.fundBatches.length === 0 && bS.data.config.fundLimit === undefined && bS.data.config.fundUsed === undefined, '76c-6b 业务经理（问736 起金额对业务经理只看开放，取代 2026-09-29 令）：读不到额度时同领导看到「暂不可用」（canSeeBatch＝true、fundDown），但仍不带额度数、已用数、批次明细');
  // ⑥ ai/data.js 读出错也打一行原话
  const logs2 = []; const lg1 = console.log; console.log = (...a) => { logs2.push(a.join(' ')); };
  seed('database request timeout'); await aiData.config(); S.__throwOn = null;
  console.log = lg1;
  ok(logs2.some(l => /\[76b\] CONFIG 读出错/.test(l) && /"errCode"/.test(l) && !/fundLimit/.test(l)), '76c-6c AI 读 CONFIG 出错：打一行原话（只有 errCode / errMsg）');
  // ① 额度页：用量没算出来时写「额度暂不可用」
  wxStub('boss');
  const cl2 = mkPage('pages/climit/index.js', { call: async a => { if (a === 'getConfig') return { fundLimit: 4800000, fundBatches: [], canSeeBatch: true }; throw new Error('timeout'); }, alert: () => {} });
  cl2.load && cl2.load(); await flush(); await flush();
  ok(cl2.data.usageErr === '额度暂不可用', '★ 76c-1 额度页用量读失败（loadPriced 失败）：usageErr「额度暂不可用」（' + cl2.data.usageErr + '）');
  // ② 额度真为 0：照显示 0，不当「暂不可用」
  wxStub('boss');
  const rp0 = reportPage({ fundLimit: 0, fundBatches: [] }); await flush(); await flush();
  wxStub('purchase');
  const mi0 = mkPage('pages/mine/index.js', { call: async a => (a === 'getConfig' ? { fundLimit: 0 } : (a === 'qPageBoot' ? {} : [])), alert: () => {}, modal: () => {} });
  mi0.loadPurchaseView && mi0.loadPurchaseView(); await flush(); await flush();
  ok(rp0._r.inventory.fundLimitFen === 0 && rp0.data.v.inv.find(x => x.k === 'fund').cells[0].v === '0.0' && mi0.data.pHeroFund === '—',
    '★ 76c-2 权威额度零值不变未知，物采不出额度格');
  // ③ 「我的」读不到额度：本月入库吨、车数照出，额度那格写「暂不可用」
  wxStub('purchase');
  const mi3 = mkPage('pages/mine/index.js', { call: async a => { if (a === 'getConfig') throw new Error('额度暂不可用'); if (a === 'qFlow') return { list: USED_ORD, hasMore: false, next: null };   /* 2026-10-10 F 路：qFlow 游标协议 */ return a === 'qPageBoot' ? {} : []; }, alert: () => {}, modal: () => {} });
  mi3.setData({ isPurchaseView: true });
  mi3.loadPurchaseView && mi3.loadPurchaseView(); await flush(); await flush();
  const st3 = mi3.data.stats || [];
  ok(st3.length === 2 && st3[0].v === '20.000' && st3[1].v === '1', '★ 76c-3 「我的」物采：本月入库吨、车数照出，没有额度格（2026-09-29 用户令：预付额度只给领导、运维）（' + JSON.stringify(st3.map(x => x.v)) + '）');
  // ④ AI 每日批量：上回 fund_down 的记录——这回读到额度就重算，读不到就不占名额；新计划照进
  for (const [nm, kind] of [['读到额度', null], ['读不到额度', 'database request timeout']]) {
    seed(false); ['aichecks', 'aidaily', 'aipredicts', 'ailogs', 'aiconfig', 'aidocs'].forEach(c => { S[c] = []; });
    S.plans = [{ _id: 'p1', status: 'pending', rows: [{ spec: 'Φ16×9000', weight: 1 }], createTime: new Date() }, { _id: 'p2', status: 'pending', rows: [{ spec: 'Φ16×9000', weight: 1 }], createTime: new Date() }];
    S.aichecks = [{ _id: 'risk_p1', type: 'risk', planId: 'p1', hits: [{ rule: 'fund_down', text: '额度暂不可用' }] }];
    S.__throwOn = kind ? { millstock: kind } : null;
    let dj = null; try { dj = await aiIdx._t.dailyJob(true); } catch (e) { dj = { err: e.message }; }
    S.__throwOn = null;
    const h1 = ((S.aichecks.find(c => c._id === 'risk_p1') || {}).hits || []).map(h => h.rule), h2 = S.aichecks.some(c => c._id === 'risk_p2');
    if (kind) ok(dj && dj.risks === 1 && h1.indexOf('fund_down') >= 0 && h2, '★ 76c-4b AI 每日批量 ' + nm + '：上回 fund_down 那条不重算、不占名额，新计划照进（算了 ' + (dj && dj.risks) + ' 条）');
    else ok(dj && dj.risks === 2 && h1.indexOf('fund_down') < 0 && h2, '★ 76c-4a AI 每日批量 ' + nm + '：上回 fund_down 那条重算，新计划照进（算了 ' + (dj && dj.risks) + ' 条）');
  }
  // ⑤ 日报自检抬头：有未核项写「全部通过（N 项未核）」
  seed('database request timeout');
  let rep5 = null; try { rep5 = await mailReport.buildDailyReport('2026-09-26'); } catch (e) {}
  S.__throwOn = null;
  const t5 = rep5 ? String(rep5.selfText || rep5.text || '') : '';
  ok(/【数字自检】全部通过（1 项未核）/.test(t5) && /未核 预付额度可用不为负/.test(t5), '★ 76c-5 日报自检抬头：「全部通过（1 项未核）」，不拦信');

  // ── 76d（审核 5ej ③④）：额度真为 0 一条口径贯到底 ──
  // 服务端：两笔冲平（合计 0）照回 0，不退回 480 万
  seed(false);
  S.millstock[0].fundBatches = [{ id: 'FB1', date: '2026-08-14', amount: 100 }, { id: 'FB2', date: '2026-08-15', amount: -100, kind: 'reverse', of: 'FB1', reason: '原笔录错' }]; S.millstock[0].fundLimit = 0;
  const g00 = await call('o-b', { action: 'getConfig' });
  const cf0 = await aiData.config();
  ok(g00.ok && g00.data.fundLimit === 0 && aiData.fundLimitOf(cf0) === 0, '★ 76d-3a 额度两笔冲平（合计 0）：getConfig、AI 都照回 0，不退回 480 万（' + (g00.data && g00.data.fundLimit) + ' / ' + aiData.fundLimitOf(cf0) + '）');
  seed(false); delete S.millstock[0].fundBatches; S.millstock[0].fundLimit = 0;
  const g01 = await call('o-b', { action: 'getConfig' });
  ok(g01.ok && g01.data.fundLimit === 0, '★ 76d-3a2 没有批次、CONFIG 存的额度就是 0：getConfig 照回 0（' + (g01.data && g01.data.fundLimit) + '）');
  // 看板、库存页：额度 0 也出块、照这个数
  wxStub('boss');
  const st0 = mkPage('pages/stock/index.js', { call: async a => (a === 'qBoot' ? bootU({ fundLimit: 0, fundBatches: [] }) : []), alert: () => {}, askNotice: async () => true });
  st0.onLoad && st0.onLoad({}); st0.onShow && st0.onShow(); await flush(); await flush();
  wxStub('boss');   // 2026-09-29 预付额度只给领导、运维
  const iv0 = mkPage('pages/inventory/index.js', { call: async a => (a === 'qBoot' ? bootU({ fundLimit: 0, fundBatches: [] }) : (a === 'qCustHeld' ? { weight: 0 } : [])), alert: () => {} });
  iv0.onLoad && iv0.onLoad({}); iv0.onShow && iv0.onShow(); await flush(); await flush();
  const f0 = st0.data.fund || {}, c0 = iv0.data.cap || {};
  ok(f0.limit === '0.000' && !f0.unavailable && f0.over === true && isFinite(f0.pct) && c0.limitWan === '0.000' && !c0.unavailable && c0.over === true && isFinite(Number(c0.barPct)),
    '★ 76d-3b 额度真为 0、已用 > 0：看板、库存页照出块，已预付 0.000、标超额，百分比不除 0（' + f0.pct + '% / ' + c0.pctText + '）');
  // 日报邮件：0、负数照实写
  const b0 = brief.buildBrief(USED_ORD, [], { fundLimit: 0 }, '2026-09-26'), bn = brief.buildBrief(USED_ORD, [], { fundLimit: -5000 }, '2026-09-26'), bx = brief.buildBrief(USED_ORD, [], {}, '2026-09-26');
  ok(b0.fund.limit === 0 && bn.fund.limit === -5000 && bx.fund.limit === 4800000, '★ 76d-3c 日报简报：额度 0、负数照实写（' + b0.fund.limit + ' / ' + bn.fund.limit + '），只有没配这个字段才走期初 480 万');
  // AI：问额度真为 0 照说 0；审批风险：额度 0 已用 > 0 要提醒；日报预测额度 0 不当读不到
  seed(false); S.millstock[0].fundLimit = 0; delete S.millstock[0].fundBatches;
  const ca0 = await asst.answer({ role: 'boss', _openid: 'o-b', orgUnit: '公司领导' }, 'credit', {}, '2026-09-26', { orders: async () => USED_ORD, prices: async () => [] });
  const hz = aiCore.approveRisk({ rows: [], stock: {}, fundLimit: 0, fundUsed: 60000, unpaid: null, uninvoiced: null });
  const ff0 = aiIdx._t.fundForecast(USED_ORD, [], 0, '2026-09-26');
  ok(ca0 && /公司预付额度 0\.000 万元/.test(ca0.text) && hz.some(h => h.rule === 'fund_high') && !hz.some(h => h.rule === 'fund_down') && ff0.down !== true && ff0.limit === 0 && ff0.warn === true,
    '★ 76d-4 AI：额度真为 0 问答照说 0；审批风险出额度提醒；日报预测不当读不到、预警（' + (ca0 && ca0.text) + '）');

  // ── 76e（审核 5en）──
  // ① AI 日报预测额度 ≤0 已用 >0：pct 记 100；报告页 fundNote 不出 null
  const ffe = aiIdx._t.fundForecast(USED_ORD, [], 0, '2026-09-26');
  wxStub('boss');
  const rpN = reportPage({ fundLimit: 0 }, USED_ORD); await flush(); await flush();
  rpN._aiD = { fund: ffe, weekInsight: '', monthInsight: '', genText: '' }; rpN.aiLoad(rpN.data.v);
  ok(ffe.pct === 100 && ffe.warn === true && !(rpN.data.ai && rpN.data.ai.fundNote) && !/fundNote/.test(rd('report/index.wxml')), '★ 76e-1 AI预测零额度超用记100%，周报不恢复已撤额度提示条');
  // ③ 报告页、日报简报：额度 ≤0 已用 >0 记 100%、出告警
  wxStub('boss');
  const rpZ = reportPage({ fundLimit: 0 }, USED_ORD); await flush(); await flush();
  const rz = rpZ.data.v.inv.find(x => x.k === 'fund'), bz = brief.buildBrief(USED_ORD, [], { fundLimit: 0 }, '2026-09-26');
  ok(rz.cells[0].v === '100.0' && rpZ._r.inventory.fundOccupancyPct === 100 && bz.fund.pct === 100 && (bz.alerts || []).some(a => /预付额度已用 100%/.test(a)), '★ 76e-3 零额度有采购：新版周报占用100%，日报100%并告警');
  // ⑤ 额度存成字符串 "6100000"：getConfig、AI、日报简报三处都回 6100000
  seed(false); delete S.millstock[0].fundBatches; S.millstock[0].fundLimit = '6100000';
  const gS = await call('o-b', { action: 'getConfig' }); const cS = await aiData.config();
  const bS2 = brief.buildBrief([], [], { fundLimit: '6100000' }, '2026-09-26');
  seed(false); delete S.millstock[0].fundBatches; S.millstock[0].fundLimit = '0';
  const gS0 = await call('o-b', { action: 'getConfig' });
  ok(gS0.ok && gS0.data.fundLimit === 0, '★ 76e-5b 额度存成字符串 "0"（不走期初拆批那条）：getConfig 照回 0，不退回 480 万（' + (gS0.data && gS0.data.fundLimit) + '）');
  ok(gS.ok && gS.data.fundLimit === 6100000 && aiData.fundLimitOf(cS) === 6100000 && bS2.fund.limit === 6100000, '★ 76e-5 额度存成字符串 "6100000"：getConfig、AI、日报简报三处都回 6100000（' + [gS.data && gS.data.fundLimit, aiData.fundLimitOf(cS), bS2.fund.limit].join(' / ') + '）');

  console.log(bad ? '\n❌ d341 有 ' + bad + ' 处不对' : '\n✅ d341 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
