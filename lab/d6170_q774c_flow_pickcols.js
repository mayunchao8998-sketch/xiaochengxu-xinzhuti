// d6170 · 问774c：出入库流水表（sheetFlow）加「盈利方案」「保本方案」两列（照定稿预览 问774-Excel-出库表加两列-r2）
//   每格＝逐批「编号×吨」换行＋末行「净盈亏 元」；金额元 2 位千分位、吨 3 位；不出均价；合计行有两列净盈亏合计。
//   整列有无只看岗位：admin、boss（含贸易分公司领导）、业务经理有；库管（noMoney）、物采、其余分公司领导、客户不出整列；财务对账单不含这两列。
//   演练桩 provider 按接口约定 §3 形状供数（真 provider 已接：读计划 decision.offered，见 d6170 末段）；原：服务端 pickPlans（q774a）未并入前，用演练桩 provider 按接口约定 §3 的返回形状供数；并入后需把真 provider 接到 setFlowPickProvider。
//   反证：--bug=名 撤修，对应断言必须变红（perm／nomoney／cols／wrap／fmt／pos／total／book）。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6170_q774c_flow_pickcols.js [--bug=名]
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./load'); const { load, S, as } = L;
const XLSX = require('xlsx-js-style');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const files = {};
L.stub.uploadFile = async o => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const BUGARG = (process.argv.find(a => /^--bug/.test(a)) || '').replace(/^--bug=?/, ''), BUG = BUGARG || (process.argv.indexOf('--bug') >= 0 ? 'all' : '');
const bugOn = k => BUG === k || BUG === 'all';
const Y = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 4), D = Y + '-03-05';
const J = '集采分公司', H = '物资贸易总部';
const U = (id, role, unit) => ({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true, orgUnit: unit });
const mkOut = (id, o, spec, w, sp, x) => Object.assign({ _id: id, code: id, mode: 'out', date: D, voided: false, party: '客甲', createTime: new Date(), photos: [], wxStatus: 'done', salesOpenid: 'o-s', _openid: 'o-s', channel: 'external', totalWeight: w, orgUnit: '贸易分公司', items: [{ spec, weight: w, pieces: 0, price: sp, salePrice: sp, saleAmount: w * sp, unitPrice: sp }] }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin', ''), U('b', 'boss', '公司领导'), U('bm', 'boss', '贸易分公司'), U('s', 'sales', '贸易分公司'),
    U('k', 'keeper', '贸易分公司'), U('p', 'purchase', '贸易分公司'), U('bx', 'boss', '华东分公司'),
    { _id: 'u-g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '客甲公司' }];
  S.orders = [mkOut('CK1', 0, 'Φ18×9000', 60, 3450), mkOut('CK2', 0, 'Φ22×9000', 30, 3440),
    mkOut('CKJ', 0, 'Φ18×9000', 5, 3450, { stockOwner: J, orgUnit: J, salesOpenid: 'o-sj', _openid: 'o-sj' }),
    mkOut('CKH', 0, 'Φ18×9000', 6, 3450, { stockOwner: H, orgUnit: H, salesOpenid: 'o-sh', _openid: 'o-sh' })];
  S.prices = []; S.plans = []; S.exports = []; S.oplogs = []; S.counters = []; S.switches = []; S.millstock = [];
}
const PICK = {   // 接口约定 §3 pickPlans 返回形状（桩）；大小写标记账本，核三家不混
  CK1: { profit: { allocs: [{ code: 'RK-A001', milli: 25000 }, { code: 'RK-A004', milli: 20000 }, { code: 'RK-A002', milli: 15000 }], netFen: 391600 },
    breakeven: { allocs: [{ code: 'RK-A002', milli: 30000 }, { code: 'RK-A004', milli: 20000 }, { code: 'RK-A001', milli: 10000 }], netFen: 289900 }, same: false, verdict: 'ok' },
  CK2: { profit: { allocs: [{ code: 'RK-A002b', milli: 30000 }], netFen: 169350 }, breakeven: { allocs: [{ code: 'RK-A002b', milli: 30000 }], netFen: 169350 }, same: true, verdict: 'ok' },
  CKJ: { profit: { allocs: [{ code: 'JC-J1', milli: 5000 }], netFen: -123456789 }, breakeven: { allocs: [{ code: 'JC-J1', milli: 5000 }], netFen: -123456789 }, same: true, verdict: 'ok' },
  CKH: { profit: { allocs: [{ code: 'BB-H1', milli: 6000 }], netFen: 100 }, breakeven: { allocs: [{ code: 'BB-H1', milli: 6000 }], netFen: 100 }, same: true, verdict: 'ok' }
};
const calls = [];
const provider = async (o, it, book) => { calls.push([o._id, book]); return PICK[o._id] || null; };
let lastR = null;
const gridsOf = r => { lastR = r; return gridsOf0(r); };
const gridsOf0 = r => { const wb = XLSX.read(files[String(r.fileID).replace('cloud://lab/', '')], { type: 'buffer' }); return wb.SheetNames.map(nm => XLSX.utils.sheet_to_json(wb.Sheets[nm], { header: 1, defval: '' })); };
const hdrOf = g => g.find(r => r.indexOf('单据编号') >= 0) || [];
const R = [];
if (bugOn('perm')) R.push({ from: "if (noMoney || csnm) return false;", to: "" }, { from: "if (role === 'admin' || role === 'sales') return true;", to: "if (role) return true;" });
if (bugOn('nomoney')) R.push({ from: "typeof pickCols.provider === 'function' && !noMoney && !noBuy)", to: "typeof pickCols.provider === 'function')" });
if (bugOn('cols')) R.push({ from: "head.push('盈利方案', '保本方案');", to: "" });
if (bugOn('wrap')) R.push({ from: "return ln.join('\\n');", to: "return ln.join(' ');" });
if (bugOn('fmt')) R.push({ from: ".replace(/\\B(?=(\\d{3})+(?!\\d))/g, ',')", to: "" });
if (bugOn('pos')) R.push({ from: "if (PK) { head.push('盈利方案', '保本方案'); wid.push(26, 26); }\n  head.push('凭证'", to: "head.push('凭证'" }, { from: "wid.push(7, 10, 10, 17, 18, 22, 18);", to: "wid.push(7, 10, 10, 17, 18, 22, 18); if (PK) { head.push('盈利方案', '保本方案'); wid.push(26, 26); }" });
if (bugOn('total')) R.push({ from: "pkAny ? n2(pkP / 100) : ''", to: "''" });
if (bugOn('realbook')) R.push({ from: "if (String(plan.stockOwner || '') !== String((o && o.stockOwner) || '') || String(plan.stockOwner || '') !== String(book || '')) return null;", to: "" });
if (bugOn('book')) R.push({ from: "await PK(o, its[k], csOwner || '')", to: "await PK(o, its[k], '')" });
(async () => {
  console.log('\n【d6170】问774c：出库表加盈利方案、保本方案两列' + (BUG ? '（--bug=' + BUG + ' 撤修）' : ''));
  const mod = load('cloudfunctions/export/index.js', Object.assign({ drop: [L.FORMAL_OFF].filter(Boolean) }, R.length ? { replace: R } : {}));
  mod._t.setFlowPickProvider(provider);
  const run = async (open, extra) => { seed(); as(open); calls.length = 0; const r = await mod.main(Object.assign({ type: 'flow', start: Y + '-03-01', end: Y + '-03-31' }, extra || {})); return r && r.ok ? gridsOf(r) : null; };

  // 1 运维：列存在、位置（销售金额之后、凭证之前）、多批换行、金额格式、合计
  { const gs = await run('o-a'); ok(!!gs && gs.length === 3, '运维出三页（三家各一本账）');
    const g = gs[0], h = hdrOf(g), ip = h.indexOf('盈利方案'), ib = h.indexOf('保本方案'), isa = h.indexOf('销售金额(元)');
    ok(ip > 0 && ib === ip + 1, '运维有「盈利方案」「保本方案」两列且相邻');
    ok(ip === isa + 1 && h[ib + 1] === '凭证', '两列紧跟销售金额、在凭证之前（照预览）');
    const r1 = g.find(r => String(r[1]).indexOf('CK1') >= 0) || [], r2 = g.find(r => String(r[1]).indexOf('CK2') >= 0) || [];
    ok(r1[ip] === 'RK-A001×25.000\nRK-A004×20.000\nRK-A002×15.000\n净盈亏 3,916.00', '盈利方案：一单多批在格内换行、吨 3 位、末行净盈亏元 2 位千分位（实得：' + JSON.stringify(r1[ip]) + '）');
    ok(r1[ib] === 'RK-A002×30.000\nRK-A004×20.000\nRK-A001×10.000\n净盈亏 2,899.00', '保本方案：逐批换行与净盈亏同上口径（实得：' + JSON.stringify(r1[ib]) + '）');
    ok(r2[ip] === 'RK-A002b×30.000\n净盈亏 1,693.50' && r2[ib] === r2[ip], '单批规格：两案相同时两列都印（照预览）');
    ok(!/均价|平均|加权/.test(JSON.stringify(g)), '整表不出任何均价字样');
    const tots = g.filter(r => /^合计（/.test(String(r[0])));   // 问869-13：合计按类型分行，各类净盈亏相加
    const tot = [];   tot[ip] = tots.reduce((a, r) => a + (Number(r[ip]) || 0), 0); tot[ib] = tots.reduce((a, r) => a + (Number(r[ib]) || 0), 0);
    ok(Math.abs(Number(tot[ip]) - 5609.5) < 1e-9 && Math.abs(Number(tot[ib]) - 4592.5) < 1e-9, '合计行：两列净盈亏合计 5609.50／4592.50（实得：' + tot[ip] + '／' + tot[ib] + '）');
    const wbA = XLSX.read(files[String(lastR.fileID).replace('cloud://lab/', '')], { type: 'buffer', cellNF: true });
    const ws0 = wbA.Sheets[wbA.SheetNames[0]]; const th = XLSX.utils.sheet_to_json(ws0, { header: 1, defval: '' }); const tr = th.findIndex(r => /^合计（/.test(String(r[0])) && Number(r[ip]) !== 0 && r[ip] !== '');
    const hc = XLSX.utils.encode_cell({ r: tr, c: ip }); ok(ws0[hc] && ws0[hc].z === '#,##0.00', '合计格带千分位格式 #,##0.00');
    // 三家一本账：provider 收到的 book 与订单所属单位一致
    const bk = {}; calls.forEach(c => { bk[c[0]] = c[1]; });
    ok(bk.CK1 === '' && bk.CKJ === J && bk.CKH === H, '三家各一本账：自营单取「」、集采单取集采、本部单取本部，不跨（实得：' + JSON.stringify(bk) + '）');
    const pg = gs.map(x => JSON.stringify(x));
    const who = pg.map(t => ['RK-A001', 'JC-J1', 'BB-H1'].filter(c => t.indexOf(c) >= 0).join('+'));
    ok(who.slice().sort().join('|') === ['BB-H1', 'JC-J1', 'RK-A001'].sort().join('|'), '三页各只含本家批号，不混（实得：' + who.join('｜') + '）');
    const gj = gs.find(x => JSON.stringify(x).indexOf('JC-J1') >= 0), hj = hdrOf(gj), rj = gj.find(r => String(r[1]).indexOf('CKJ') >= 0) || [];
    ok(rj[hj.indexOf('盈利方案')] === 'JC-J1×5.000\n净盈亏 -1,234,567.89', '亏损与大数：负号在前、千分位（实得：' + JSON.stringify(rj[hj.indexOf('盈利方案')]) + '）');
  }
  // 2 各岗位
  const has = gs => !!gs && gs.some(g => hdrOf(g).indexOf('盈利方案') >= 0 || hdrOf(g).indexOf('保本方案') >= 0);
  const txt = gs => JSON.stringify(gs || []);
  { const g = await run('o-b'); ok(has(g), '公司领导有两列'); }
  { const g = await run('o-bm'); ok(has(g), '贸易分公司领导有两列'); }
  { const g = await run('o-s'); ok(has(g), '业务经理有两列（问736 金额全开，导出同领导）');
    if (g) { const h = hdrOf(g[0]); ok(g[0].some(r => String(r[1]).indexOf('CK1') >= 0) && !g[0].some(r => String(r[1]).indexOf('CKJ') >= 0), '业务经理只见本人名下单的方案、不见别家'); } }
  { const g = await run('o-k'); ok(!!g, '库管能出流水'); ok(!has(g) && !/RK-A001|盈利方案|保本方案|净盈亏/.test(txt(g)), '库管（noMoney）整列不出，不是置空列'); if (g) ok(hdrOf(g[0]).length > 0 && !hdrOf(g[0]).some(x => /方案/.test(x)), '库管表头里无「方案」字样'); ok(calls.length === 0, '库管路径不取方案（provider 零调用）'); }
  { const g = await run('o-p'); ok(!has(g) && !/RK-A001|净盈亏/.test(txt(g)), '物采无两列'); }
  { const g = await run('o-bx'); ok(!has(g) && !/RK-A001|净盈亏/.test(txt(g)), '其余分公司领导无两列'); }
  { seed(); as('o-g'); const r = await mod.main({ type: 'flow', start: Y + '-03-01', end: Y + '-03-31' }); ok(!r || !r.ok, '客户拿不到流水表（更无两列）'); }
  // 3 noMoney 直调：即便传了 provider 也整列不出；不传也不出
  { seed(); as('o-a');
    const a = await mod._t.sheetFlow(Y + '-03-01', Y + '-03-31', '测', null, null, null, true, {}, false, '', { provider });
    const b = await mod._t.sheetFlow(Y + '-03-01', Y + '-03-31', '测', null, null, null, false, {}, true, '', { provider });
    const c = await mod._t.sheetFlow(Y + '-03-01', Y + '-03-31', '测', null, null, null, false, {}, false, '', null);
    const d = await mod._t.sheetFlow(Y + '-03-01', Y + '-03-31', '测', null, null, null, false, {}, false, '', { provider });
    const hs = w => JSON.stringify(XLSX.utils.sheet_to_json(w, { header: 1, defval: '' }));
    ok(!/方案/.test(hs(a)) && !/方案/.test(hs(b)) && !/方案/.test(hs(c)), 'sheetFlow：noMoney、noBuy、未传 pickCols 都整列不出');
    ok(/盈利方案/.test(hs(d)), 'sheetFlow：能看钱且传了 provider 才出（正例，防整列恒不出）');
    // provider 抛错：该格留空，整表不崩
    const e = await mod._t.sheetFlow(Y + '-03-01', Y + '-03-31', '测', null, null, null, false, {}, false, '', { provider: async () => { throw new Error('x'); } });
    ok(/盈利方案/.test(hs(e)) && !/净盈亏/.test(hs(e)), 'provider 报错：列在、格空、整表不崩');
  }
  // 4 财务对账单不含两列
  { seed(); S.orders.push({ _id: 'IN1', code: 'IN1', mode: 'in', date: Y + '-03-01', voided: false, party: '供', createTime: new Date(Date.now() - 86400000), photos: [], totalWeight: 100, orgUnit: '贸易分公司', items: [{ spec: 'Φ18×9000', weight: 100, pieces: 0, settled: true, costPrice: 3000, costAmount: 300000 }] });
    S.orders.find(o => o._id === 'CK1').saleSettleStatus = 'settled';
    as('o-a'); calls.length = 0; const rf = await mod.main({ type: 'finrecon', orderId: 'CK1' }); const g = rf && rf.ok ? gridsOf(rf) : null;
    if (!g) console.log('    finrecon 返回：' + JSON.stringify(rf).slice(0, 200));
    ok(!!g, '财务对账单（finrecon）能出表');
    ok(/Φ18/.test(txt(g)), '财务对账单确有内容（防空表冒充通过）');
    ok(!/盈利方案|保本方案|净盈亏|RK-A001/.test(txt(g)), '财务对账单不含盈利方案／保本方案（保持纯 FIFO）'); }
  // 5 真 provider（不注入桩）：读计划 decision.offered 的提交时两案；没有计划、账本对不上、规格对不上都留空
  { const mod2 = load('cloudfunctions/export/index.js', Object.assign({ drop: [L.FORMAL_OFF].filter(Boolean) }, R.length ? { replace: R } : {}));
    const off = (spec, ps) => ({ status: 'ok', specs: [{ spec, qtyMilli: 60000, priceFen: 345000, same: false,
      profit: { allocs: [{ code: 'PL-1', milli: 40000 }, { code: 'PL-2', milli: 20000 }], netFen: 555500 }, breakeven: { allocs: [{ code: 'PL-2', milli: 60000 }], netFen: 444400 } }] });
    seed(); S.plans = [{ _id: 'P1', status: 'done', decision: { v: 1, offered: off('Φ18×9000') } }, { _id: 'P2', status: 'done', stockOwner: J, decision: { v: 1, offered: off('Φ18×9000') } }];
    S.orders.find(o => o._id === 'CK1').planId = 'P1';
    S.orders.find(o => o._id === 'CK2').planId = 'P1';   // 计划里只有 Φ18，Φ22 的单规格对不上
    S.orders.find(o => o._id === 'CKJ').planId = 'P1';   // 单据在集采账、计划在山晋账：账本对不上
    as('o-a'); const r = await mod2.main({ type: 'flow', start: Y + '-03-01', end: Y + '-03-31' }); const gs = r && r.ok ? gridsOf(r) : null;
    ok(!!gs, '真 provider：运维能出流水表');
    if (gs) { const g = gs[0], h = hdrOf(g), ip = h.indexOf('盈利方案'), ib = h.indexOf('保本方案');
      const r1 = g.find(x => String(x[1]).indexOf('CK1') >= 0) || [], r2 = g.find(x => String(x[1]).indexOf('CK2') >= 0) || [];
      ok(ip > 0 && r1[ip] === 'PL-1×40.000\nPL-2×20.000\n净盈亏 5,555.00' && r1[ib] === 'PL-2×60.000\n净盈亏 4,444.00', '真 provider：CK1 照计划 offered 出两案（实得：' + JSON.stringify(r1[ip]) + '）');
      ok(r2[ip] === '' && r2[ib] === '', '真 provider：规格对不上的行两格留空，不自己重算');
      ok(!/PL-1/.test(JSON.stringify(gs.slice(1))), '真 provider：账本对不上的集采单不拿山晋计划的两案'); } }
  console.log(bad ? '\n✗ ' + bad + ' 项红 / ' + n : '\n✓ ' + n + ' 项全过。');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
