// d236 · 2026-09-24 用户原话（闻喜库冻结的例外）：「盘螺 6 闻喜库核对时，要用吨，不是件。盘螺是过磅」
// 按品类判（规格含「盘螺」），不再按「计划有没有件数」：盘螺一律填过磅吨数，实发吨数 = 过磅吨数；过磅 ≠ 计划 → 记差异、转库管核实，不拦；
// 旧前端只传件数 → 回退计划吨数（兼容）；新前端没填过磅吨数 → 拒；螺纹钢不受影响；高线照旧（没件数按吨）；客户存货那条路同样
// 反证（改坏 → 红，复原 → 绿，记在改动清单 §116 / §117 / §118）：S-a 盘螺仍按件换算；S-b 过磅≠计划时拒；S-c 旧前端只传件数时拒；S-d 判盘螺看计划有没有件数；
//   S-e 明填 0 当没填；S-f 折回 items 不清件数；S-g 不先认 cat（裸 Φ6 漏判）
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 30));
const FILES = { bill: ['cloud://b'], stamp: ['cloud://s'], head: ['cloud://h'], tail: ['cloud://t'] };
const COIL = '盘螺Φ6', REB = 'Φ16×9000', HL = '高线Φ8';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'u-w', _openid: 'o-w', name: '承岳库房', role: 'wenxi', status: 'active', phoneVerified: true }, { _id: 'u-k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true }];
  S.orders = [{ _id: 'O1', mode: 'out', voided: false, exported: true, exportTime: new Date(), wxStatus: 'pending', wbRequired: true, date: '2026-09-24', code: 'SJTH-1', party: '西安五创', truck: '晋M1', totalWeight: 42,
    items: [{ spec: COIL, weight: 20, pieces: 10, truck: '晋M1', salePrice: 3300 }, { spec: REB, weight: 20, pieces: 10, truck: '晋M1', salePrice: 3300 }, { spec: HL, weight: 2, pieces: 0, truck: '晋M1', salePrice: 3300 }], logs: [] }];
  S.customer_stock_jobs = [{ _id: 'j1', code: 'KC-1', direction: 'in', status: 'wenxi_pending', exported: true, customerOpenid: 'o-g', companyKey: 'A', company: 'A', truck: '晋A1',
    rows: [{ spec: COIL, pieces: 5, weight: 10 }, { spec: REB, pieces: 5, weight: 10 }], logs: [], createTime: new Date() }];
  S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.customer_stock_ledger = []; S.reqResults = [];
}
const up = (x, fe) => { as('o-w'); return api.main(Object.assign({ action: 'uploadWenxiBill', id: 'O1', truck: '晋M1' }, FILES, x, fe || {})); };
const bill = () => (S.orders[0].wenxiBills || []).filter(b => b.truck === '晋M1').pop() || {};
const rowOf = sp => (bill().rows || []).find(r => r.spec === sp) || {};
(async () => {
  console.log('\n【d236】盘螺按吨（过磅）');
  console.log('\n出库单');
  seed();
  let r = await up({ pieces: [{ spec: REB, pieces: 10 }, { spec: HL, pieces: 0 }], weights: [{ spec: COIL, weight: 19.52 }] });
  ok(r.ok && rowOf(COIL).weight === 19.52 && rowOf(COIL).weightSrc === 'weigh' && rowOf(COIL).pieces === 0, '★ S-1 盘螺计划带件数：只要过磅吨数，实发 = 19.52 吨（不按件重折算），件数记 0（不写假件数）');
  ok(r.ok && bill().mismatch === true && JSON.stringify(S.orders[0]).indexOf('盘螺Φ6：计划 20.000 吨 → 过磅 19.520 吨') >= 0, '★ S-2 过磅 ≠ 计划：记不一致「盘螺Φ6：计划 20.000 吨 → 过磅 19.520 吨」、转库管核实，不拦提交');
  ok(rowOf(REB).weight === 20 && rowOf(REB).pieces === 10, '螺纹钢不受影响（件数 × 件重）');
  ok(rowOf(HL).weight === 2, '高线照旧（没件数按计划吨）');
  seed();
  r = await up({ pieces: [{ spec: REB, pieces: 10 }, { spec: HL, pieces: 0 }], weights: [{ spec: COIL, weight: 20 }] });
  ok(r.ok && bill().mismatch !== true, '过磅 = 计划：不记差异');
  seed();
  r = await up({ pieces: [{ spec: REB, pieces: 10 }, { spec: HL, pieces: 0 }] });
  ok(!r.ok && /以下规格未填过磅吨数：盘螺Φ6/.test(r.msg) && !S.orders[0].wenxiBills, '★ S-4 新前端没填过磅吨数：拒「' + r.msg + '」，单子不动');
  seed(); r = await up({ pieces: [{ spec: REB, pieces: 10 }, { spec: HL, pieces: 0 }], weights: [{ spec: COIL, weight: -3 }] }); ok(!r.ok && /过磅吨数/.test(r.msg), '　S-4 填负数：拒');
  // D23（审核定）：明填 0 允许（整车没装盘螺），记差异「计划 x 吨 → 过磅 0 吨」转库管
  seed(); r = await up({ pieces: [{ spec: REB, pieces: 10 }, { spec: HL, pieces: 0 }], weights: [{ spec: COIL, weight: 0 }] });
  ok(r.ok && rowOf(COIL).weight === 0 && rowOf(COIL).weightSrc === 'weigh' && bill().mismatch === true && JSON.stringify(S.orders[0]).indexOf('盘螺Φ6：计划 20.000 吨 → 过磅 0.000 吨') >= 0, '★ D23 明填 0：收下，记差异「计划 20.000 吨 → 过磅 0.000 吨」转库管');
  seed();
  r = await up({ pieces: [{ spec: COIL, pieces: 10 }, { spec: REB, pieces: 10 }, { spec: HL, pieces: 0 }] }, { _fv: undefined });
  ok(r.ok && rowOf(COIL).weight === 20 && rowOf(COIL).weightSrc === 'plan' && rowOf(COIL).pieces === 0 && bill().mismatch !== true && /旧版未报过磅，按计划吨记/.test(JSON.stringify(S.orders[0].logs)), '★ S-5 / D23 旧前端只传件数：回退计划吨数（兼容），行上 weightSrc:plan、件数 0（不沿用计划件数），不记不一致，日志「旧版未报过磅，按计划吨记」');
  seed();
  r = await up({ pieces: [{ spec: REB, pieces: 10 }, { spec: HL, pieces: 0 }], weights: [{ spec: COIL, weight: 20 }, { spec: REB, weight: 99 }] });
  ok(r.ok && rowOf(REB).weight === 20, 'S-8 螺纹钢带 weights 乱填：不认，照件数算');
  seed();
  r = await up({ pieces: [{ spec: REB, pieces: 10 }, { spec: HL, pieces: 0 }], weights: [{ spec: COIL, weight: 25 }] });
  ok(r.ok && rowOf(COIL).weight === 25 && /过磅 25\.000 吨/.test(JSON.stringify(S.orders[0])), 'S-9 过磅超计划 25%：仍不拦，记不一致');
  seed();
  r = await up({ pieces: [{ spec: REB, pieces: 9 }, { spec: HL, pieces: 0 }], weights: [{ spec: COIL, weight: 20 }] });
  ok(r.ok && bill().mismatch === true && rowOf(REB).pieces === 9, '螺纹钢件数不符照旧记差异');

  // 返修单 4：单行 / 单车过磅合计 > 60 吨拒（录入防呆）；'9.86' 这种数字串收；空串算没填
  seed(); r = await up({ pieces: [{ spec: REB, pieces: 10 }, { spec: HL, pieces: 0 }], weights: [{ spec: COIL, weight: 61 }] });
  ok(!r.ok && r.msg === '单车过磅超过 60 吨，请核对', '★ 返修单 4 过磅 61 吨：拒「' + r.msg + '」');
  seed(); r = await up({ pieces: [{ spec: REB, pieces: 10 }, { spec: HL, pieces: 0 }], weights: [{ spec: COIL, weight: '9.86' }] });
  ok(r.ok && rowOf(COIL).weight === 9.86, '　「9.86」数字串：收');
  seed(); r = await up({ pieces: [{ spec: REB, pieces: 10 }, { spec: HL, pieces: 0 }], weights: [{ spec: COIL, weight: '' }] });
  ok(!r.ok && /未填过磅吨数/.test(r.msg), '　空串：算没填，拒');

  console.log('\n客户存货入库');
  seed();
  as('o-w'); r = await api.main(Object.assign({ action: 'uploadWenxiBill', id: 'cs_j1', pieces: [{ spec: REB, pieces: 5 }], weights: [{ spec: COIL, weight: 9.8 }] }, FILES));
  const J = S.customer_stock_jobs[0], ar = sp => (J.actualRows || []).find(x => x.spec === sp) || {};
  ok(r.ok && ar(COIL).weight === 9.8 && J.mismatch === true && /盘螺Φ6：申请 10\.000 吨 → 过磅 9\.800 吨/.test(J.mismatchText) && /过磅 9\.800 吨/.test(JSON.stringify(J.logs)), '★ 客户存货：盘螺按过磅吨数、记吨数差异、记录写「过磅 x 吨」');
  seed();
  as('o-w'); r = await api.main(Object.assign({ action: 'uploadWenxiBill', id: 'cs_j1', pieces: [{ spec: REB, pieces: 5 }] }, FILES));
  ok(!r.ok && /未填过磅吨数/.test(r.msg), '　新前端没填过磅吨数：拒');
  seed();
  as('o-w'); r = await api.main(Object.assign({ action: 'uploadWenxiBill', id: 'cs_j1', pieces: [{ spec: COIL, pieces: 5 }, { spec: REB, pieces: 5 }], _fv: undefined }, FILES));
  const cj = (S.customer_stock_jobs[0].actualRows || []).find(x => x.spec === COIL) || {};
  ok(r.ok && cj.weight === 10 && cj.weightSrc === 'plan' && cj.pieces === 0 && /旧版未报过磅，按计划吨记/.test(JSON.stringify(S.customer_stock_jobs[0].logs)), '　旧前端只传件数：回退申请吨数，weightSrc:plan，日志写明');
  seed();
  as('o-w'); r = await api.main(Object.assign({ action: 'uploadWenxiBill', id: 'cs_j1', pieces: [{ spec: REB, pieces: 5 }], weights: [{ spec: COIL, weight: 0 }] }, FILES));
  ok(r.ok && S.customer_stock_jobs[0].mismatch === true && /过磅 0\.000 吨/.test(S.customer_stock_jobs[0].mismatchText), '　客户存货明填 0：收下、记差异');

  console.log('\n闻喜库页面');
  seed();
  const sent = [];
  const H = { call: async (a, d) => { if (a === 'uploadWenxiBill') sent.push(d); as('o-w'); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x.ok) throw new Error(x.msg); return x.data; },
    askNotice: async () => true, alert() {}, newReqId: async () => 'r' + '1'.repeat(32) };
  const pg = mkPage('pages/wxtask/index.js', H);
  pg.selectComponent = () => null;
  pg.onLoad && pg.onLoad({}); await new Promise(res => pg.load(res));
  pg.openTruck({ currentTarget: { dataset: { oid: 'O1', truck: '晋M1' } } });
  const rows = (pg.data.cur || {}).rows || [];
  const cr = rows.find(x => x.spec === COIL) || {};
  ok(cr.coil === true && cr.byTon === false && cr.actText === '', '★ 盘螺那行：要填过磅吨数（计划带了件数也不要件数）');
  pg.setData({ 'cur.files': FILES });
  const iR = rows.findIndex(x => x.spec === REB), iC = rows.findIndex(x => x.spec === COIL);
  pg.onActPieces({ currentTarget: { dataset: { i: iR } }, detail: { value: '10' } });
  pg.submit(); await flush();
  ok(sent.length === 0, '　P-6 没填过磅吨数：不发（「每个规格都要填过磅吨数」）');
  pg.onActWeight({ currentTarget: { dataset: { i: iC } }, detail: { value: '0' } });
  const nb0 = sent.length; pg.submit(); await flush(); await flush();
  ok(sent.length === nb0 + 1 && sent[sent.length - 1].weights[0].weight === 0, '★ D23 页面明填 0：放行（整车没装盘螺），只拦空着');
  sent.length = 0; seed(); await new Promise(res => pg.load(res));
  pg.openTruck({ currentTarget: { dataset: { oid: 'O1', truck: '晋M1' } } }); pg.setData({ 'cur.files': FILES });
  pg.onActPieces({ currentTarget: { dataset: { i: iR } }, detail: { value: '10' } });
  pg.onActWeight({ currentTarget: { dataset: { i: iC } }, detail: { value: '19.5' } });
  ok(pg.data.cur.rows[iC].actW === '19.500' && pg.data.cur.rows[iC].diff === true, '　填 19.5：显示 19.500 吨、和计划不同标出来');
  pg.submit(); await flush(); await flush();
  ok(sent.length === 1 && sent[0].weights.length === 1 && sent[0].weights[0].weight === 19.5 && !sent[0].pieces.some(p => p.spec === COIL), '提交：盘螺走 weights（过磅吨数），不带件数');
  const W = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/wxtask/index.wxml'), 'utf8');
  const WS = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/wxtask/index.wxss'), 'utf8');
  // 审核打回（§117）：共用的 .wt-spec / .wt-plan / .wt-actw 一字不动，只给盘螺行（class coil）加
  ok(/\.wt-actrow \.wt-spec\{ flex:0 0 150rpx; \}/.test(WS) && /\.wt-plan\{ flex:0 0 auto; font-size:26rpx; color:var\(--gray\); \}/.test(WS) && /\.wt-actw\{ flex:1 1 0; min-width:0; text-align:right;\n  font-size:26rpx; font-weight:500; color:var\(--in\); \}/.test(WS)
    && /\.wt-actrow\.coil \.wt-actw\{ white-space:nowrap; \}/.test(WS) && /class="wt-actrow \{\{r\.coil \? 'coil' : ''\}\}"/.test(W), 'D23 只动盘螺那一行：共用规格列、计划列、吨数列样式原样，盘螺行（coil）吨数不换行');
  const DW = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/detail/index.wxml'), 'utf8');
  // 2026-10-09 L：「计划 x 吨 · 实发 y 吨」串改数格（计划/实发两格，盘螺只有吨，件数那支不进盘螺分支）
  ok(/<block wx:if="\{\{r\.coil\}\}"><block wx:if="\{\{r\.actW !== ''\}\}">[\s\S]*?\{\{r\.actW\}\}[\s\S]*?<block wx:elif="\{\{r\.act !== ''\}\}">/.test(DW) && /<block wx:if="\{\{item\.coil\}\}"><block wx:if="\{\{item\.aw\}\}">[\s\S]*?\{\{cs\.wLabel\}\}/.test(DW), 'D23 详情里盘螺只写吨（计划 / 客户存货两处）');
  const EX = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/export/index.js'), 'utf8') + ['arrivalList', 'pickupList', 'exportCore'].map(f => fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/dailyExportMail/' + f + '.js'), 'utf8')).join('\n');
  // S-i：件数格必须是空串（写 0 也算错）——每份导出里盘螺那一支都是 ? '' :，且没有别的写法
  // 2026-10-17 审核：X02（22d829ea）各表判盘螺改走同一个 isCoilRow（有 cat 看 cat、没有看规格名含「盘螺」），写法由 indexOf('盘螺') 换成 isCoilRow(it)；口子本身也钉住
  const COILW = /isCoilRow\(it\) \? '' : Number\(it\.pieces \|\| 0\)/g;
  const cnt = (EX.match(COILW) || []).length;
  const coilFn = (EX.match(/function isCoilRow\(it\) \{\n  if \(!it\) return false;\n  return it\.cat \? String\(it\.cat\) === '盘螺' : String\(it\.spec \|\| ''\)\.indexOf\('盘螺'\) >= 0;/g) || []).length;
  ok(cnt === 6 && coilFn >= 4 && !/[^?] Number\(it\.pieces \|\| 0\), n3\(it\.weight\)/.test(EX.replace(COILW, '')), 'D23 / S-i 导出：盘螺那行件数格留空（export、日报三份，共 ' + cnt + ' 处；写 0 也算错）');
  ok(/r\.coil \? '计划 ' \+ r\.planW \+ ' 吨'/.test(W) && /type="digit"[^>]*placeholder="过磅吨数"[^>]*bindinput="onActWeight"/.test(W), 'wxml：盘螺行「计划 x 吨」+「过磅吨数」输入框（digit）');

  console.log('\n口径审查返修（D23）');
  // 1. 折回 items：盘螺明细件数清 0（D-1 / D-2）
  seed();
  r = await up({ pieces: [{ spec: REB, pieces: 10 }, { spec: HL, pieces: 0 }], weights: [{ spec: COIL, weight: 19.52 }] });
  const it1 = (S.orders[0].items || []).find(x => x.spec === COIL) || {};
  ok(r.ok && it1.pieces === 0 && it1.weight === 19.52, '★ 口径 1 / D-1 盘螺折回订单明细：件数 0、吨数 19.52（不再「10 件 · 19.520 吨」）');
  as('o-k'); r = await api.main({ action: 'keeperConfirmBill', id: 'O1' });
  const it1b = (S.orders[0].items || []).find(x => x.spec === COIL) || {};
  ok(r.ok && it1b.weight === 19.52 && it1b.pieces === 0, 'D-1 库管确认：盘螺按过磅吨入账（' + (r.msg || 'ok') + '）');
  // 4. 先认 cat：裸「Φ6」但 cat 是盘螺
  seed();
  S.orders[0].items = [{ spec: 'Φ6', cat: '盘螺', weight: 5, pieces: 3, truck: '晋M1', salePrice: 3300 }];
  r = await up({ pieces: [] });
  ok(!r.ok && /未填过磅吨数：Φ6/.test(r.msg), '★ 口径 4 裸「Φ6」、cat 是盘螺：按盘螺要过磅吨数（' + r.msg + '）');
  r = await up({ pieces: [], weights: [{ spec: 'Φ6', weight: 5.1 }] });
  ok(r.ok && rowOf('Φ6').weight === 5.1 && rowOf('Φ6').pieces === 0, '　报了过磅吨数：按吨收');
  // S-3 客户存货：相等不记差异、负数拒
  seed();
  as('o-w'); r = await api.main(Object.assign({ action: 'uploadWenxiBill', id: 'cs_j1', pieces: [{ spec: REB, pieces: 5 }], weights: [{ spec: COIL, weight: 10 }] }, FILES));
  ok(r.ok && S.customer_stock_jobs[0].mismatch !== true, 'S-3 客户存货过磅 = 申请：不记差异');
  seed();
  as('o-w'); r = await api.main(Object.assign({ action: 'uploadWenxiBill', id: 'cs_j1', pieces: [{ spec: REB, pieces: 5 }], weights: [{ spec: COIL, weight: -1 }] }, FILES));
  ok(!r.ok && /过磅吨数/.test(r.msg), 'S-4 客户存货填负数：拒');
  // S-7 高线多种传法
  for (const [nm, pcs, w] of [['件数 0', [{ spec: HL, pieces: 0 }], null], ['乱填件数 5', [{ spec: HL, pieces: 5 }], null], ['带 weights 9', [{ spec: HL, pieces: 0 }], [{ spec: HL, weight: 9 }]]]) {
    seed();
    r = await up({ pieces: [{ spec: REB, pieces: 10 }].concat(pcs), weights: [{ spec: COIL, weight: 20 }].concat(w || []) });
    ok(r.ok && rowOf(HL).weight === 2, 'S-7 高线' + nm + '：照旧按计划吨 2（不回归）');
  }
  // D-3 客户看：不出「过磅」「不一致」
  seed();
  S.users.push({ _id: 'u-g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: 'A', companyKey: 'A', companyRole: 'owner' });
  as('o-w'); await api.main(Object.assign({ action: 'uploadWenxiBill', id: 'cs_j1', pieces: [{ spec: REB, pieces: 5 }], weights: [{ spec: COIL, weight: 9.8 }] }, FILES));
  as('o-g'); r = await api.main({ action: 'qCustStockDoc', id: 'j1' });
  const g3 = JSON.stringify(r.data || {});
  ok(r.ok && g3.indexOf('过磅') < 0 && g3.indexOf('不一致') < 0 && g3.indexOf('9.8') >= 0, '★ D-3 客户接口：看得到吨数，没有「过磅」「不一致」这类内部说明');
  global.wx.setStorageSync('user_role', 'guest');
  const meG = (await (async () => { as('o-g'); return api.main({ action: 'me' }); })()).data.user;
  const pgG = mkPage('pages/detail/index.js', { me: meG, modal() {}, alert() {}, call: async (a, d) => { as('o-g'); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x.ok) throw new Error(x.msg); return x.data; } });
  pgG.onLoad({ cs: 'j1' }); pgG.onShow(); await flush(); await flush(); await flush();
  const cg = pgG.data.cs || {};
  ok(cg.wLabel === '实收' && (cg.rows || []).some(x => x.coil && x.aw === '9.800'), '★ 口径 2 客户详情：盘螺入库「申请 x 吨 · 实收 y 吨」（不出「过磅」）');
  const DJ = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/detail/index.js'), 'utf8');
  ok(/this\._guest \? \(j\.direction === 'out' \? '实提' : '实收'\) : '过磅'/.test(DJ), '　客户存货出库客户侧写「实提」');
  // 页面 P-2 / P-3 / P-4
  seed();
  S.orders.push({ _id: 'O2', mode: 'out', voided: false, exported: true, exportTime: new Date(), wxStatus: 'pending', wbRequired: true, date: '2026-09-24', code: 'SJTH-2', party: 'x', truck: '晋M2',
    items: [{ spec: COIL, weight: 10, pieces: 0, truck: '晋M2', salePrice: 3300 }], logs: [] });
  global.wx.setStorageSync('user_role', 'wenxi');
  const pw = mkPage('pages/wxtask/index.js', { call: async (a, d) => { as('o-w'); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x.ok) throw new Error(x.msg); return x.data; }, askNotice: async () => true, alert() {}, newReqId: async () => 'r' + '2'.repeat(32) });
  pw.selectComponent = () => null;
  pw.onLoad && pw.onLoad({}); await new Promise(res => pw.load(res));
  pw.openTruck({ currentTarget: { dataset: { oid: 'O1', truck: '晋M1' } } });
  const rb = (pw.data.cur.rows || []).find(x => x.spec === REB) || {}, rh = (pw.data.cur.rows || []).find(x => x.spec === HL) || {};
  ok(!rb.coil && !rb.byTon && rb.planPieces === 10, 'P-2 螺纹钢那行：照旧「计划 10 件」+ 实发件数');
  ok(!rh.coil && rh.byTon === true, 'P-4 高线那行：照旧按吨计、不用填');
  pw.openTruck({ currentTarget: { dataset: { oid: 'O2', truck: '晋M2' } } });
  const r3 = (pw.data.cur.rows || [])[0] || {};
  ok(r3.coil === true && r3.byTon === false, 'P-3 盘螺计划没带件数：同样按过磅吨数（按品类判）');
  // P-7 与冻结快照整份比对：只有实发那一行不同
  const SNAP = fs.readFileSync(path.join(__dirname, '_快照/wxtask-D23前.wxml'), 'utf8').split('\n');
  // 2026-09-24 第 1-2 批 D10（已批例外，设计盯改）：客户存货任务的「异常说明」一栏也是允许差异——先整块去掉再比（只客户存货任务出、60 字、占位只写字段名；preflight【五十四】另核）
  const W0 = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/wxtask/index.wxml'), 'utf8');
  const D10 = /    <!-- 2026-09-24 第 1-2 批 D10（已批例外）[^\n]*\n    <view class="wt-grp" wx:if="\{\{cur\.isCs\}\}">\n\s*<input class="wt-note" maxlength="60"[^\n]*placeholder="异常说明"[^\n]*\n    <\/view>\n/;
  ok(D10.test(W0), 'P-7 前置：D10 那一栏在、形状对（只客户存货任务、60 字、占位只写字段名）');
  // 2026-09-24 第 5 批 F6 2-12（已批例外「锁定行只文字」）：「上传凭证」位置多一行停用车锁定字——同 D10 先去掉再比（preflight【五十四】另核）
  const F6 = /        <view class="wt-lockrow" wx:elif="\{\{t\.stopped\}\}"><text class="wt-donetag">\{\{t\.lockText\}\}<\/text><\/view>\n/;
  ok(F6.test(W0), 'P-7 前置：F6 那一行在、只文字（服务端给字）');
  // 2026-09-24 第 8 批 D16（已批例外「只多认一个参数」）：任务卡 class 多一段扫码命中柔光——还原成原样再比
  const D16 = " {{hl && hl === t._id ? 'todofocus-wrap' : ''}}";
  ok(W0.indexOf(D16) > 0, 'P-7 前置：D16 那一段在（只在扫码命中时加柔光）');
  // 2026-11-14 问1017（已批例外，b1a54d8ea／9361c6ecf）：任务卡和上传半屏各多一行「出货单位」（只显示）——同 D10 先去掉再比；两行必须各在、形状对
  const SHIP1 = '    <view class="wt-meta wt-ship" wx:if="{{t.shipUnit}}">出货单位 <text class="wt-dot {{t.shipDot}}">●</text>{{t.shipUnit}}</view>\n';
  const SHIP2 = '    <view class="wt-sheet-sub" wx:if="{{cur.shipUnit}}">出货单位 <text class="wt-dot {{cur.shipDot}}">●</text>{{cur.shipUnit}}</view>\n';
  ok(W0.split(SHIP1).length === 2 && W0.split(SHIP2).length === 2, 'P-7 前置：问1017 出货单位两行各一处、形状对（只显示）');
  const CURW = W0.replace(D10, '').replace(F6, '').replace(D16, '').replace(SHIP1, '').replace(SHIP2, '').split('\n');
  const rowLine = l => /wt-actrow|wt-plan|wt-actin|待办 D23/.test(l);
  const a7 = SNAP.filter(l => !rowLine(l)).join('\n'), b7 = CURW.filter(l => !rowLine(l)).join('\n');
  ok(a7 === b7 && CURW.length - SNAP.length === 2, '★ P-7 wxtask.wxml 和 D23 前快照整份比：只有实发那一行（行容器 class、计划字、输入框）不同，其余逐字一致');

  console.log(bad ? ('\n❌ d236 有 ' + bad + ' 处不对') : '\n✅ d236 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
