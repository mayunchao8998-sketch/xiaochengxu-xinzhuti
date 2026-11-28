// d1516 · 总清单三「原预付记录与额度回归」：匿名脱敏合成样本（不是生产 CONFIG，不写库），资金页、审批、看板、导出四处同数。
//   样本（全部手算）：历史预付三批 4,800,000（08-14）＋1,300,000（09-10，kind pay）＋1,850,000（10-01）＝7,950,000；
//     待核冲销一条 −200,000（无类型、无原批、无原因）：不进总数、不参与分摊、不吞本金，总数仍 7,950,000；
//     提货：入库 5,769,832.24＋直发 1,000,000.00 → fundUsed 6,769,832.24；可用 7,950,000−6,769,832.24＝1,180,167.76；使用率 85.16%→85%
//   四处：资金页 climit（totalWan/usedWan/availWan/pct）、审批 ai/core.approveRisk（fund_high 85%，限额与已用取自 ai 同一读法）、
//     看板 stock _renderFundBatches（fbTotal/fbRemain）、导出 dailyExportMail brief.fund（limit/used/avail/pct）；另核 api getConfig 同为 7,950,000
//   批次读失败（CONFIG 批次行格式坏，或读出错）：四处都不显示 0——资金页「额度暂不可用」、审批 fund_down、看板 fbDown、导出 fund.down、getConfig 失败；
//     历史批次不被改写
//   反证（临时副本）：待核冲销改成进总数、读失败改按 0、fundUsed 少算直发，各自必须红
// 用法：node lab/d1516_prepay_regression_four.js
require('./clock_after_launch');
// 反证钩子：D1516_MUT=[{file,from,to}] 把被测源码在内存里改一刀（不落盘）
const MUT = process.env.D1516_MUT ? JSON.parse(process.env.D1516_MUT) : [];
if (MUT.length) {
  const fs0 = require('fs'), M = require('module'), js = M._extensions['.js'], rd = fs0.readFileSync;
  const patch = (fp, t) => { for (const m of MUT) if (fp.replace(/\\/g, '/').endsWith(m.file)) { if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file); process.exit(3); } t = t.split(m.from).join(m.to); } return t; };
  M._extensions['.js'] = function (mod, fn) { const t = patch(fn, rd.call(fs0, fn, 'utf8')); if (t === rd.call(fs0, fn, 'utf8')) return js(mod, fn); mod._compile(t, fn); };
  fs0.readFileSync = function (f, o) { const s = rd.apply(fs0, arguments); if (typeof f === 'string' && typeof o === 'string' && /\.js$/.test(f)) return patch(f, s); return s; };
}
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const { createRequire } = require('module');
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const ROOT = path.join(__dirname, '..');
const api = load('cloudfunctions/api/index.js');
const pageFile = path.join(ROOT, 'miniprogram/pages/climit/index.js');
const lreq = createRequire(pageFile);
const price = lreq('../../utils/price.js');
const core = require(path.join(ROOT, 'cloudfunctions/ai/core.js'));
const aidata = require(path.join(ROOT, 'cloudfunctions/ai/data.js'));
const BRIEF = require(path.join(ROOT, 'cloudfunctions/dailyExportMail/brief.js'));
const me = { _id: 'b', _openid: 'o-b', name: '测试领导', role: 'boss', status: 'active', phoneVerified: true };
const BATCHES = [
  { id: 'a', date: '2026-08-14', amount: 4800000 },
  { id: 'b', date: '2026-09-10', amount: 1300000, kind: 'pay' },
  { id: 'c', date: '2026-10-01', amount: 1850000 },
  { id: 'n1', date: '2026-10-05', amount: -200000 }
];
const ORDERS = [
  { _id: 'in1', code: 'RK-in1', mode: 'in', date: '2026-10-07', items: [{ spec: 'Φ12×9000', weight: 30, settled: true, costAmount: 5769832.24, costPrice: 5769832.24 / 30 }] },
  { _id: 'dr1', code: 'ZF-dr1', mode: 'direct', date: '2026-10-08', items: [{ spec: 'Φ14×9000', weight: 10, settled: true, costAmount: 1000000, costPrice: 100000 }] }
];
const USED = 6769832.24, LIMIT = 7950000, AVAIL = 1180167.76;
const wan3 = v => (Number(v) / 10000).toFixed(3);
const drain = async () => { for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)); };
let bad = 0;
const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) bad++; };

function mkClimit() {
  let page, configOverride;
  vm.runInNewContext(fs.readFileSync(pageFile, 'utf8'), {
    Page(p) { page = p; }, wx: {},
    require(name) {
      if (name === '../../utils/api.js') return { call: async e => { as('o-b'); const r = await api.main({ action: e }); if (!r.ok) throw new Error(r.msg); return r.data; } };
      if (name === '../../utils/user.js') return { fetchMe: async () => me, peekMe: () => me };
      if (name === '../../utils/price.js') return Object.assign({}, price, { loadPriced: async () => ({ orders: ORDERS, prices: [] }) });
      if (name === '../../utils/intentbar.js') return { load() {} };
      return lreq(name);
    }
  }, { filename: pageFile });
  page.setData = p => Object.assign(page.data, p);
  return page;
}
const stockPage = () => mkPage('pages/stock/index.js', { call: async () => [], alert: () => {}, askNotice: async () => true });

async function surfaces(tag, cfgRow) {
  S.users = [me]; S.orders = ORDERS; S.prices = []; S.plans = []; S.oplogs = []; S.millstock = [cfgRow];
  as('o-b');
  const g = await api.main({ action: 'getConfig' });
  const res = { get: g };
  const pg = mkClimit(); pg.load(); await drain(); res.fund = pg.data;
  if (g.ok) {
    const cfg = g.data;
    const sp = stockPage(); sp._renderFundBatches(cfg, ORDERS, []); res.board = sp.data;
    res.risk = core.approveRisk({ rows: [], stock: {}, fundLimit: aidata.fundLimitOf(cfg), fundUsed: core.fundUsed(ORDERS, []), unpaid: null, uninvoiced: null });
    res.brief = BRIEF.buildBrief(ORDERS, [], { fundLimit: cfg.fundLimit }, '2026-10-08').fund;
  } else {
    const down = { fundDown: true };
    const sp = stockPage(); sp._renderFundBatches(down, ORDERS, []); res.board = sp.data;
    res.risk = core.approveRisk({ rows: [], stock: {}, fundLimit: aidata.fundLimitOf(down), fundUsed: core.fundUsed(ORDERS, []), unpaid: null, uninvoiced: null });
    res.brief = BRIEF.buildBrief(ORDERS, [], down, '2026-10-08').fund;
  }
  return res;
}

(async () => {
  ok(price.fundUsed(ORDERS, []) === USED, 'fundUsed 入库＋直发＝6,769,832.24');
  // ---- 正常：待核冲销在，四处同数
  const before = JSON.stringify(BATCHES);
  const N = await surfaces('normal', { _id: 'CONFIG', fundLimit: 0, fundBatches: JSON.parse(before) });
  ok(N.get.ok && N.get.data.fundLimit === LIMIT, 'getConfig 总额度 7,950,000（待核冲销 −200,000 不吞本金）');
  ok(N.fund.error === '' && N.fund.usageErr === '' && N.fund.totalWan === wan3(LIMIT) && N.fund.usedWan === wan3(USED) && N.fund.availWan === wan3(AVAIL) && N.fund.pct === 85,
    '资金页 已预付 ' + N.fund.totalWan + '／已用 ' + N.fund.usedWan + '／可用 ' + N.fund.availWan + '／' + N.fund.pct + '%（应 795.000／676.983／118.017／85）');
  ok(N.board.fbReady === true && N.board.fbDown === false && N.board.fbTotal === wan3(LIMIT) && N.board.fbRemain === wan3(AVAIL) && N.board.fbList.length === 3,
    '看板 总 ' + N.board.fbTotal + '／余 ' + N.board.fbRemain + '／三批（应 795.000／118.017／3）');
  ok(N.risk.length === 1 && N.risk[0].rule === 'fund_high' && N.risk[0].text === '预付额度已用 85%', '审批 ' + JSON.stringify(N.risk.map(h => h.text)) + '（应「预付额度已用 85%」）');
  ok(N.brief.limit === LIMIT && N.brief.used === USED && N.brief.avail === AVAIL && N.brief.pct === 85, '导出 limit/used/avail/pct ＝ ' + [N.brief.limit, N.brief.used, N.brief.avail, N.brief.pct].join('／'));
  ok(N.fund.batches.length === 3 && N.fund.batches.every(b => b), '资金页历史三批都在');
  const left = S.millstock[0].fundBatches;
  ok(JSON.stringify(left) === before, '只读链路不改历史批次（含待核冲销原样）');
  // ---- 批次读失败：行格式坏
  const bad1 = [{ id: 'old', date: '', amount: 7950000 }];
  const F = await surfaces('down', { _id: 'CONFIG', fundLimit: 0, fundBatches: bad1 });
  ok(!F.get.ok && F.get.msg === '额度暂不可用', 'getConfig 失败关闭「额度暂不可用」');
  ok(F.fund.usageErr === '额度暂不可用' || F.fund.error === '额度暂不可用', '资金页「额度暂不可用」（不显示 0：total=' + F.fund.totalWan + '／used=' + F.fund.usedWan + '）');
  ok(F.fund.usedWan !== '0.000' && F.fund.totalWan !== '0.000', '资金页不拿 0 顶');
  ok(F.board.fbDown === true && F.board.fbList.length === 0 && F.board.fbTotal === '', '看板 fbDown、不列批次、不写总数');
  ok(F.risk.length === 1 && F.risk[0].rule === 'fund_down', '审批 fund_down「额度暂不可用」');
  ok(F.brief.down === true && F.brief.limit === null && F.brief.avail === null, '导出 fund.down、limit/avail 为 null');
  ok(JSON.stringify(S.millstock[0].fundBatches) === JSON.stringify(bad1), '读失败不改写原记录');
  console.log(bad ? 'd1516 失败 ' + bad : 'd1516 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

