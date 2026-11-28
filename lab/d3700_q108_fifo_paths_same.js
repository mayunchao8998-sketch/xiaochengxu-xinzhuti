// -*- coding: utf-8 -*-
// d3700 · 2026-10-25 问108-37／01／02：同一份样本，六条 FIFO 路径算出的毛利／成本必须一致，误差到分
//   样本（今天往前推）：Φ20×12000 入 A 20 吨@3000（30 天前）、入 B 10 吨@3100（20 天前）、出 O1 15 吨（10 天前，售 4000）；另有一条同单号 Φ16 入库让引擎走逐单口径。
//   剩 A 5 吨@3000＋B 10 吨@3100。计划 P 8 吨：取 A 5＋B 3＝15,000＋9,300＝24,300 元成本。
//     样本一：报价 3800，售额 30,400，毛利 +6,100.00（610000 分）
//     样本二：报价 2900，售额 23,200，毛利 −1,100.00（−110000 分）
//   六路：①qPlanDoc review.pl4 ②qPlans 待审卡 pl4 ③planLossGate（样本二批准被拦的 loss.bookFen；样本一不拦）
//         ④kpi.periodKpi（把 P 当出库单 O2 记入当天）⑤weeklyreport.build summary ⑥reconBoard 在库货值减少量＝成本
//   另核：卡上 g01.beText 与详情同数、卡上 short 与详情同串；业务／库管的卡不带 pl4／g01／short
//   反证：每条路径各一个变异体（子进程内存替换），必须只让该路径的断言变红
// 用法：node lab/d3700_q108_fifo_paths_same.js
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D3700_MUT ? JSON.parse(process.env.D3700_MUT) : null;
{
  const orig = fs.readFileSync;
  fs.readFileSync = function (f) {
    const s = orig.apply(fs, arguments);
    const fp = typeof f === 'string' ? f.replace(/\\/g, '/') : '';
    const hit = fp && MUT ? MUT.list.filter(m => fp.endsWith(m.file)) : [];
    if (!hit.length) return s;
    let t = String(s);
    for (const m of hit) { if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file + ' ' + m.from.slice(0, 60)); process.exit(3); } t = t.split(m.from).join(m.to); }
    return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t);
  };
  if (MUT) {
    const M = require('module'), js = M._extensions['.js'];
    M._extensions['.js'] = function (mod, filename) {
      const fp = filename.replace(/\\/g, '/'), hit = MUT.list.filter(m => fp.endsWith(m.file));
      if (!hit.length) return js(mod, filename);
      let t = orig.call(fs, filename, 'utf8');
      for (const m of hit) { if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file); process.exit(3); } t = t.split(m.from).join(m.to); }
      mod._compile(t, filename);
    };
  }
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const ROOTP = path.join(__dirname, '..');
const R = {}; let bad = 0;
const ok = (id, c, m) => { if (R[id] === undefined) R[id] = true; R[id] = R[id] && !!c; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const SPEC = 'Φ20×12000';
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const TODAY = bj(Date.now()), ago = d => bj(Date.now() - d * 86400e3);
const api = load('cloudfunctions/api/index.js');
const KPI = require(path.join(ROOTP, 'cloudfunctions/api/kpi.js'));
const WR = require(path.join(ROOTP, 'cloudfunctions/api/weeklyreport.js'));
const U = [
  { _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户', companyKey: '演练客户' }];
const IN = (id, date, w, pr, spec) => ({ _id: id, code: 'RK-' + id, mode: 'in', date, voided: false, totalWeight: w, orgUnit: '公司领导', items: [{ spec: spec || SPEC, weight: w, settled: true, costPrice: pr, costAmount: pr * w }] });
const OUTO = (id, date, w, price) => ({ _id: id, code: 'CK-' + id, mode: 'out', wxStatus: 'done', date, voided: false, party: '客户甲', customerName: '客户甲', salesOpenid: 'o-s', orgUnit: '公司领导', payStatus: 'paid',
  totalWeight: w, exported: true, items: [{ spec: SPEC, weight: w, pieces: 1, salePrice: price, saleAmount: w * price }], wenxiBills: [], logs: [], createTime: new Date() });
const BASE = () => [IN('A', ago(30), 20, 3000), IN('B', ago(20), 10, 3100), IN('D', ago(9), 1, 500, 'Φ16×9000'), OUTO('O1', ago(10), 15, 4000)];
const plan = (id, w, pr, t) => {
  const rows = [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: w, quotePrice: pr }];
  return { _id: id, schemeCode: 'FA-' + id, status: 'pending', _openid: 'o-g', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '物资贸易总部', customerName: '演练客户', projectName: '项目',
    address: '山西省运城市', planDate: TODAY, delivery: 'self', payMode: 'credit', rows, trucks: [{ truckNo: '晋A12345', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows }],
    totalWeight: w, logs: [], createTime: new Date(Date.parse('2026-10-15T01:00:00Z') + t * 60000) };
};
const seed = (price, extra) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = JSON.parse(JSON.stringify(U)); S.orders = JSON.parse(JSON.stringify(BASE())); S.prices = [];
  S.plans = [plan('P', 8, price, 10)].concat(extra ? [plan('PS', 30, 4000, 20)] : []);
  ['requests', 'counters', 'oplogs', 'exports', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock', 'uc_week_snap', 'weekly_reports'].forEach(k => { S[k] = []; });
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }]; S.config = [{ _id: 'subscribe' }];
};
const call = async (who, a) => { as(who); return api.main(a); };
const COST = 2430000;   // 24,300 元
const CASES = [{ tag: '样本一(赚)', price: 3800, gross: 610000, sale: 3040000 }, { tag: '样本二(亏)', price: 2900, gross: -110000, sale: 2320000 }];
const TAB = [];
async function main() {
  for (const c of CASES) {
    const t = c.tag, P = 'P-' + (c.price === 3800 ? '1' : '2');
    seed(c.price, c.price === 3800);
    // ① 详情
    let r = await call('o-b', { action: 'qPlanDoc', id: 'P' });
    const doc = r.data.plan, d4 = doc.review.pl4;
    ok('①详情' + P, d4.status === 'ok' && d4.fifoGrossFen === c.gross && d4.cogsFen === COST && d4.saleFen === c.sale, t + ' 详情 pl4 毛利 ' + d4.fifoGrossFen + ' 成本 ' + d4.cogsFen + ' 手算 ' + c.gross + '／' + COST);
    // ② 待审卡
    r = await call('o-b', { action: 'qPlans', status: 'pending' });
    const card = r.data.find(x => x._id === 'P'), k4 = card && card.pl4;
    ok('②卡' + P, k4 && k4.status === 'ok' && k4.fifoGrossFen === c.gross && k4.cogsFen === COST, t + ' 审批卡 pl4 毛利 ' + (k4 && k4.fifoGrossFen) + ' 成本 ' + (k4 && k4.cogsFen));
    ok('②卡g01' + P, card && card.g01 && card.g01.beText === doc.review.g01.beText && card.g01.minText === doc.review.g01.minText && card.g01.beOk === true, t + ' 卡保本价 ' + (card && card.g01 && card.g01.beText) + ' 与详情 ' + doc.review.g01.beText + ' 同数');
    if (c.price === 3800) {
      const dS = (await call('o-b', { action: 'qPlanDoc', id: 'PS' })).data.plan, cS = r.data.find(x => x._id === 'PS');
      ok('②卡short', !!dS.short && cS && cS.short === dS.short, '库存不够：卡 [' + (cS && cS.short) + '] 与详情 [' + dS.short + '] 同串且非空');
      ok('②卡short无', !card.short, '够卖的单不带 short');
      for (const [who, nm] of [['o-s', '业务经理'], ['o-k', '库管']]) {
        const rr = await call(who, { action: 'qPlans', status: 'pending' }), cc = rr.ok ? (rr.data || []).find(x => x._id === 'P') : null;
        ok('②不外泄' + nm, !cc || (cc.pl4 === undefined && cc.g01 === undefined && cc.short === undefined), nm + ' 的待审卡不带 pl4／g01／short（' + (rr.ok ? '返回 ' + (rr.data || []).length + ' 张' : rr.msg) + '）');
      }
    }
    // ③ 亏损闸
    r = await call('o-b', { action: 'reviewPlan', id: 'P', pass: true });
    if (c.gross < 0) ok('③闸' + P, r.ok === false && r.needLossConfirm === true && r.loss && r.loss.bookFen === c.gross, t + ' 亏损闸 bookFen ' + (r.loss && r.loss.bookFen) + ' 手算 ' + c.gross);
    else ok('③闸' + P, !r.needLossConfirm, t + ' 赚钱的单不拦（' + (r.ok ? '批准' : r.msg) + '）');
    // 把 P 当真出库单 O2 记入今天，重新种账：④⑤⑥ 都按账本算
    const O2 = OUTO('O2', TODAY, 8, c.price);
    const withO2 = BASE().concat([O2]).map(o => JSON.parse(JSON.stringify(o)));
    seed(c.price, false); const before = JSON.parse(JSON.stringify(S.orders));
    const bootVal = async () => { const x = await call('o-b', { action: 'qBoot', recon: 1 }); return x.ok ? (x.data.recon.rows.find(q => q.spec === SPEC) || {}).val : undefined; };
    const v0 = await bootVal();
    S.orders = withO2.map(o => JSON.parse(JSON.stringify(o)));
    const v1 = await bootVal();
    const k = KPI.periodKpi(withO2, [], TODAY, TODAY);
    ok('④kpi' + P, k.ready !== false && Math.round(k.gross * 100) === c.gross && Math.round(k.cost * 100) === COST, t + ' kpi.periodKpi 毛利 ' + k.gross + ' 成本 ' + k.cost + ' 手算 ' + c.gross / 100 + '／' + COST / 100);
    const inp = { sources: { orders: { complete: true, stable: true, rows: withO2 }, prices: { complete: true, stable: true, rows: [] }, plans: { complete: true, stable: true, rows: [] }, users: { complete: true, stable: true, rows: U }, millstock: { complete: true, stable: true, rows: [{ _id: 'CONFIG', fundBatches: [] }] } },
      today: TODAY, asOfMs: Date.now(), approvalHours: 24, period: { kind: 'custom', start: TODAY, end: TODAY } };
    const w = WR.build(inp), ws = w.summary || (w.current && w.current.summary) || (w.windows && w.windows.current && w.windows.current.summary);
    ok('⑤周报' + P, ws && ws.grossFen === c.gross && ws.cogsFen === COST, t + ' weeklyreport 毛利 ' + (ws && ws.grossFen) + ' 成本 ' + (ws && ws.cogsFen) + (ws ? '' : '（取不到 summary：' + Object.keys(w).join(',') + '）'));
    const dv = Math.round((v0 - v1) * 100);
    ok('⑥库存' + P, v0 !== undefined && dv === COST, t + ' reconBoard 在库货值 ' + v0 + ' → ' + v1 + '，减少 ' + dv / 100 + ' 元，应等于成本 ' + COST / 100);
    TAB.push([t, d4.fifoGrossFen, k4 && k4.fifoGrossFen, r.loss ? r.loss.bookFen : '不拦', Math.round(k.gross * 100), ws && ws.grossFen, dv]);
  }
  // 前端：审批页主数读服务端下发的 FIFO 毛利（pl4），不再用指导价暂估；库存不够随卡显示
  {
    const W = globalThis.wx; W.pageScrollTo = () => {}; W.getStorageSync = k => (k === 'user_role' ? 'boss' : undefined);
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    for (const [price, gross, neg, rate] of [[3800, '6,100.00', false, '20.07%'], [2900, '−1,100.00', true, '-4.74%']]) {
      seed(price, price === 3800);
      const pg = mkPage('pages/planapprove/logic.js', { me: Object.assign({}, S.users[0]), alert: () => {}, askNotice: async () => true,
        call: async (action, data) => { as('o-b'); const r = await api.main(Object.assign({ action: action }, data || {})); if (!r.ok) throw new Error(r.msg); return r.data; } });
      pg.getTabBar = () => ({ setData() {}, refresh() {} });
      pg.onLoad && pg.onLoad({}); pg.onShow && pg.onShow(); await sleep(300);
      const c = (pg.data.list || []).find(x => x._id === 'P') || {};
      ok('F前端卡' + price, c.pl && c.pl.fifo === true && c.pl.has === true && c.pl.grossText === gross && c.pl.neg === neg && c.pl.rateText === rate, '价 ' + price + ' 审批卡毛利 ' + (c.pl && c.pl.grossText) + ' 率 ' + (c.pl && c.pl.rateText) + ' 来自 FIFO（fifo=' + (c.pl && c.pl.fifo) + '）');
      if (price === 3800) { const ps = (pg.data.list || []).find(x => x._id === 'PS') || {}; ok('F前端short', /差 15\.000 吨/.test(ps.short || '') && c.short === '', '库存不够随卡：「' + ps.short + '」，够卖的单为空'); }
    }
    const wxml = fs.readFileSync(path.join(ROOTP, 'miniprogram/components/pg-approve/index.wxml'), 'utf8');
    ok('F前端暂估', /wx:if="\{\{!p\.pl\.fifo\}\}" class="c1g-est">暂估<\/text>/.test(wxml) && /库存不够 \{\{p\.short\}\}/.test(wxml), 'FIFO 数不带「暂估」角标；库存不够一行接线');
  }
  console.log('RESULT ' + JSON.stringify(R));
  console.log('TABLE 样本｜①详情｜②卡｜③闸｜④kpi｜⑤周报｜⑥库存成本(分)\n' + TAB.map(x => x.join('｜')).join('\n'));
  if (MUT) process.exit(0);
  const A = 'cloudfunctions/api/index.js';
  const MUTS = [
    { id: 'X1 详情路径毛利偏 1 元', list: [{ file: A, from: "pl4 = await planPl4(me, p, prices, allOrd, hold);   // 2026-10-15 G00", to: "pl4 = await planPl4(me, p, prices, allOrd, hold); if (pl4 && pl4.status === 'ok') pl4.fifoGrossFen += 100;   // 2026-10-15 G00" }], want: ['①详情P-1', '①详情P-2'] },
    { id: 'X2 审批卡路径毛利偏 1 元', list: [{ file: A, from: 'const pl4 = await planPl4(me, p, prices, allOrd, hold);\n  return { pl4: pl4,', to: "const pl4 = await planPl4(me, p, prices, allOrd, hold); if (pl4 && pl4.status === 'ok') pl4.fifoGrossFen += 100;\n  return { pl4: pl4," }], want: ['②卡P-1', '②卡P-2'] },
    { id: 'X3 亏损闸毛利偏 1 元', list: [{ file: A, from: "const fifoLoss = !!pl4 && pl4.status === 'ok' && Number.isSafeInteger(pl4.fifoGrossFen) && pl4.fifoGrossFen < 0;", to: "if (pl4 && pl4.status === 'ok') pl4.fifoGrossFen += 100;\n  const fifoLoss = !!pl4 && pl4.status === 'ok' && Number.isSafeInteger(pl4.fifoGrossFen) && pl4.fifoGrossFen < 0;" }], want: ['③闸P-2'] },   // 2026-11-11 问954：亏损闸判亏改成 fifoLoss 常量（问774a），反证锚点跟着改，仍是毛利偏 1 元
    { id: 'X4 kpi 毛利偏 1 元', list: [{ file: 'cloudfunctions/api/kpi.js', from: 'grossR = r2(gSaleR - costR)', to: 'grossR = r2(gSaleR - costR + 1)' }], want: ['④kpiP-1', '④kpiP-2'] },
    { id: 'X5 周报毛利偏 1 元', list: [{ file: 'cloudfunctions/api/weeklyreport.js', from: 'm.grossFen = sum(m.saleFen, -m.cogsFen);', to: 'm.grossFen = sum(m.saleFen, -m.cogsFen) + 100;' }], want: ['⑤周报P-1', '⑤周报P-2'] },
    { id: 'X6 在库货值少吨时多算 1%', list: [{ file: A, from: 'const v = Math.max(0, rm.cost);', to: 'const v = Math.max(0, rm.cost) * (wt > 10 ? 1 : 1.01);' }], want: ['⑥库存P-1', '⑥库存P-2'] },
    { id: 'X8 前端不吃 FIFO', list: [{ file: 'miniprogram/pages/planapprove/logic.js', from: "if (!q || q.status !== 'ok' ||", to: "if (true || !q || q.status !== 'ok' ||" }], want: ['F前端卡3800', 'F前端卡2900'] },
    { id: 'X7 卡不带 short', list: [{ file: A, from: 'const sh = await planShortOf(p); if (sh) p.short = sh;', to: '' }], want: ['②卡short', 'F前端short'] }
  ];
  for (const m of MUTS) {
    const env = Object.assign({}, process.env, { D3700_MUT: JSON.stringify({ list: m.list }) });
    const o = cp.spawnSync(process.execPath, [__filename], { env, encoding: 'utf8', maxBuffer: 64 << 20, timeout: 280000 });
    const mm = /RESULT (\{.*\})/.exec(o.stdout || ''), got = mm ? JSON.parse(mm[1]) : null, red = got ? Object.keys(got).filter(x => !got[x]) : [];
    ok(m.id, got && m.want.every(x => red.indexOf(x) >= 0) && red.every(x => m.want.indexOf(x) >= 0), '反证应只红 ' + m.want.join('、') + '，实红 ' + (red.join('、') || (got ? '无' : '子进程没跑完：' + String(o.stdout || o.stderr).slice(-300))));
  }
  console.log(bad ? '❌ d3700 ' + bad + ' 项不过' : '✅ d3700 全过（六路互核×两样本＋卡外泄＋反证 ' + MUTS.length + ' 条）');
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); console.log('RESULT ' + JSON.stringify(R)); process.exit(1); });
