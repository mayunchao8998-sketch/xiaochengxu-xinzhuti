'use strict';
// -*- coding: utf-8 -*-
// d5044 · 问363：内部寄存货出库最后必须以闻喜库填的数为准（用户 11-01 原话「包括出库最后必须以闻喜库为准」）
//   场景：集采入库 40 吨；计划 30 吨（3000 件，0.01 吨/件），批准；闻喜库只填 2987 件＝29.870 吨。
//   ① 批准后、闻喜库没填前：不核减（出库 0），按批准的计划数占用 30 吨——「库存在领导审批完才核减」改为「审批完占用、闻喜库填完核减」
//   ② 闻喜库填完：出库＝29.870（库存页、货源页、流水），结存 10.130；占用退出；对账导出＝29.870；AI 本单位吨数版（consignrep）＝29.870
//   ③（问1184-03 已退役：页面 pages/unitstock 随寄存货页删除，断言原文见 docs/问1184-03-演练退役清单-C组.md）出库单闻喜库填了数后用 29.870，没填前仍是申请数 30.000
//   ④ 对照：自营（无货主）出库不受影响，批准即核减的老口径不变
//   反证（D5044_MUT=0..4）：撤回任一层、回到按计划数 30 吨，必红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5044_q363_wenxi_figure.js
const path = require('path'), fs = require('fs'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
require('module').Module._initPaths();
process.env.TCB_ENV = 'labenv';
const cp = require('child_process');
const C = require('./v15chain');
const { S, ok, seed, sentReset, finish, as } = C;
const L = require('./load');
const ROOT = path.join(__dirname, '..');
const MI = process.env.D5044_MUT === undefined ? -1 : Number(process.env.D5044_MUT);
const MUTS = [
  ['M0 库存聚合不管闻喜库填没填（批准即核减）', 'stockagg'],
  ['M1 闻喜库填数不折进单据（仍用计划数）', 'api', 'const w = Number((pc * (planW / planPc)).toFixed(3));', 'const w = Number(planW.toFixed(3));'],
  ['M2 对账导出不管填没填', 'export', 'const wxDone = function (o) {', 'const wxDone = function (o) { return true;'],
  ['M3 AI 吨数版不管填没填', 'consignrep'],
  ['M4 货源页流水不管填没填', 'api', "{ wxStatus: _.in(['kconfirm', 'done']) }, { wbConfirmed: true }])] : [])))", "{ mode: 'out' }])] : [])))"]
];
// M0：把 stockagg 里「内部寄存只认填完的出库」「未填的并进占用」两处拿掉，写成临时副本给 api 用（相对 require 改绝对）
let saTmp = null;
const repApi = [];
if (MI >= 0 && MUTS[MI][1] === 'stockagg') {
  let s = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/stockagg.js'), 'utf8');
  s = s.replace("function outFilledOnly(_, owner) { return isConsignUnit(owner) ? [_.or([{ mode: 'in' }, wxFilled(_)])] : []; }", 'function outFilledOnly(_, owner) { return []; }').replace("if (isConsignUnit(owner)) {   // 问363", 'if (false) {   // 问363');
  s = s.replace(/require\('\.\//g, "require('" + path.join(ROOT, 'cloudfunctions/api') + '/');
  saTmp = path.join(os.tmpdir(), 'd5044_stockagg_mut.js'); fs.writeFileSync(saTmp, s);
  repApi.push({ from: "const SA = require('./stockagg.js');", to: "const SA = require('" + saTmp + "');" });
}
const mrep = f => (MI >= 0 && MUTS[MI][1] === f && MUTS[MI][2]) ? [{ from: MUTS[MI][2], to: MUTS[MI][3] }] : [];
const api = L.load('cloudfunctions/api/index.js', { replace: repApi.concat(mrep('api')) });
const exFn = L.load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF], replace: mrep('export') });
const CR = L.load('cloudfunctions/ai/consignrep.js', { replace: MI === 3 ? [{ from: "const wxFilled = o => o.mode !== 'out' ||", to: 'const wxFilled = o => true || o.mode !== \'out\' ||' }] : [] });
const call = async (who, ev) => { as(who); return api.main(ev); };
const st = async (who, ev) => { as(who); return require('./load').load('cloudfunctions/settle/index.js').main(ev); };
const settle = L.load('cloudfunctions/settle/index.js');
const st2 = async (who, ev) => { as(who); return settle.main(ev); };
const SPEC = 'Φ16×12000', JC = '集采分公司';
const r3 = x => Math.round(Number(x || 0) * 1000) / 1000;
const msg = r => (r && (r.msg || (r.ok ? 'ok' : ''))) || '';
(async () => {
  console.log('\n【d5044】问363 出库以闻喜库为准' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
  seed(function (X) {
    let i = 0;
    for (const [suf, role] of [['s', 'sales'], ['p', 'purchase'], ['k', 'keeper'], ['b', 'boss']]) {
      const oid = 'FAKE_JC' + suf;
      X.users.push({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (80 + i++), role, status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: JC });
      C.ROLE_OF[oid] = role; C.NAME_OF[oid] = X.users[X.users.length - 1].name;
    }
    // 2026-11-07 问716：问597 后集采、本部业务经理只能给名下客户提单、过客户账本闸；夹具补客户档（指定负责业务经理）与足额打款，断言不动
    X.cust_books = (X.cust_books || []).concat([{ _id: 'cb_d5044', ownerUnit: JC, customerKey: 'FAKE_客户甲有限公司', customerName: 'FAKE_客户甲有限公司', limitFen: 1e9, mgrOpenid: 'FAKE_JCs' }]);
    X.cust_pays = (X.cust_pays || []).concat([{ _id: 'cp_d5044', ownerUnit: JC, customerKey: 'FAKE_客户甲有限公司', customerName: 'FAKE_客户甲有限公司', amountFen: 1e9, payDate: '2026-11-01', reqId: 'd5044' }]);
  });
  sentReset();
  let r = await st2('FAKE_JCp', { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: JC, rows: [{ ticketNo: 'FH-D5044-1', date: '2026-10-13', grade: 'HRB400E', spec: SPEC, pieces: 4000, weight: 40, truck: 'FAKE_车入', contractNo: '', handler: '', recvAddr: '', shipTime: '' }] });
  ok(r.ok === true, '集采入库 40 吨　' + msg(r));
  const stock = async () => {
    const x = await call('FAKE_JCk', { action: 'qOwnerStock', owner: JC });
    const a = ((x.data && x.data.specs) || []).find(s => s.spec === SPEC) || { inW: 0, outW: 0, left: 0 };
    return { x, inW: r3(a.inW), outW: r3(a.outW), left: r3(a.left) };
  };
  const ev = { action: 'submitPlan', payTerm: 'cash', salesManager: C.NAME_OF['FAKE_JCs'], customerName: 'FAKE_客户甲有限公司', projectName: 'FAKE_项目5044', address: '山西省运城市', stockOwner: JC,
    trucks: [{ truckNo: 'FAKE_车P5044', driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 3000, weight: 30, quotePrice: 3500 }] }] };
  r = await call('FAKE_JCs', ev);
  if (r && r.nearDup && r.ok === false) r = await call('FAKE_JCs', Object.assign({}, ev, { dupOk: true }));
  ok(r.ok === true, '提计划 30 吨（3000 件）　' + msg(r));
  const pid = r.data && r.data.id;
  r = await call('FAKE_JCb', { action: 'reviewPlan', id: pid, pass: true });
  ok(r.ok === true, '领导批准　' + msg(r));
  const oid = (r.data && (r.data.orderId || (r.data.orderIds || [])[0])) || (S.plans.find(p => String(p._id) === String(pid)) || {}).orderId;
  const ord = () => S.orders.find(o => String(o._id) === String(oid));

  // ① 批准后、闻喜库没填
  let s0 = await stock();
  ok(s0.outW === 0 && s0.left === 40, '① 批准后闻喜库没填：出库 0、结存 40.000，不核减（实际 出 ' + s0.outW + '、结存 ' + s0.left + '）');
  const SAm = require(path.join(ROOT, 'cloudfunctions/api/stockagg.js'));
  const resv = await SAm.reservedBySpec(S.__db || L.stub.database(), undefined, JC).catch(e => ({ __err: String(e) }));
  const rv = resv && resv[Object.keys(resv).find(k => k.indexOf('16') >= 0)];
  ok(rv && r3(rv.w) === 30, '① 批准后闻喜库没填：按计划数占用 30.000 吨（实际 ' + (rv ? rv.w : JSON.stringify(resv)) + '）');
  ok(!(await call('FAKE_JCk', { action: 'qOwnerStock', owner: JC })).data.flow.some(f => f.mode === 'out'), '① 货源页流水：没填的出库单不列');

  // ② 闻喜库填 2987 件
  r = await call('FAKE_JCk', { action: 'markPlanExported', id: oid });
  ok(r.ok === true, '库管导出　' + msg(r));
  r = await call('FAKE_wenxi', { action: 'uploadWenxiBill', id: oid, truck: ord().truck, bill: ['a.jpg'], stamp: ['b.jpg'], head: ['c.jpg'], tail: ['d.jpg'], pieces: [{ spec: SPEC, pieces: 2987 }] });
  ok(r.ok === true, '闻喜库拍四张、填 2987 件　' + msg(r));
  r = await call('FAKE_JCk', { action: 'keeperConfirmBill', id: oid });
  ok(r.ok === true, '库管确认　' + msg(r));
  const wOut = r3((ord().items || []).reduce((a, x) => a + Number(x.weight || 0), 0));
  ok(wOut === 29.87, '② 出库单吨数＝闻喜库填数 29.870（实际 ' + wOut + '）');
  const s1 = await stock();
  ok(s1.outW === 29.87 && s1.left === 10.13, '② 货源库存：出库 29.870、结存 10.130（实际 出 ' + s1.outW + '、结存 ' + s1.left + '）');
  const fl = (s1.x.data.flow || []).filter(f => f.mode === 'out');
  ok(fl.length === 1 && fl[0].weight === 29.87, '② 货源页流水：出库一条 29.870（实际 ' + JSON.stringify(fl.map(f => f.weight)) + '）');
  const resv2 = await SAm.reservedBySpec(S.__db || L.stub.database(), undefined, JC).catch(e => ({}));
  const rv2 = resv2 && resv2[Object.keys(resv2).find(k => k.indexOf('16') >= 0)];
  ok(!rv2 || r3(rv2.w) === 0, '② 填完后占用退出（实际 ' + (rv2 ? rv2.w : 0) + '）');
  // 导出（另放一张闻喜库没填的出库单 12.345 吨：对账不能列）
  S.orders.push(Object.assign({}, JSON.parse(JSON.stringify(ord())), { _id: 'D5044-UNFILLED', code: 'CK-D5044-UF', saleCode: 'XS-D5044-UF', wxStatus: 'pending', wbConfirmed: false, totalWeight: 12.345, items: [{ spec: SPEC, pieces: 1234, weight: 12.345, saleAmount: 43207.5 }] }));   // 问1184-03：集采带钱，导出要认金额
  const XLSX = require('xlsx-js-style'), files = {};
  C.stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
  as('FAKE_JCb');
  const x = await exFn.main({ type: 'unitrecon', start: '2026-10-01', end: '2026-12-31' });
  let cells = [];
  if (x && x.ok) { const k = Object.keys(files).find(f => files[f] && f.indexOf(x.fileName) >= 0); const wb = XLSX.read(files[k], { type: 'buffer' }); cells = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 }).flat(); }
  if (process.env.D5044_DBG) console.log('DBG', JSON.stringify(x).slice(0,300), JSON.stringify(ord().items));
  ok(x && x.ok && cells.some(v => typeof v === 'number' && r3(v) === 29.87) && !cells.some(v => typeof v === 'number' && r3(v) === 30) && !cells.some(v => typeof v === 'number' && r3(v) === 12.345) && JSON.stringify(cells).indexOf('XS-D5044-UF') < 0, '② 对账导出：出库数量＝29.870，没有 30.000，闻喜库没填的单（12.345）不列');
  // AI 本单位吨数版
  const orders = S.orders.filter(o => o.stockOwner === JC);
  const stk = CR.stock(orders, '2099-01-01');
  const fw = CR.flow(orders, '2000-01-01', '2099-01-01');
  ok(stk.length === 1 && stk[0].bal === 10.13 && fw.outW === 29.87, '② 智能体吨数版：结存 10.130、出库 29.870（实际 结存 ' + (stk[0] && stk[0].bal) + '、出库 ' + fw.outW + '）');
  const unfilledOrder = { mode: 'out', voided: false, date: '2026-10-20', items: [{ spec: SPEC, weight: 30 }], wxStatus: 'pending' };
  ok(CR.flow([unfilledOrder], '2000-01-01', '2099-01-01').outW === 0, '② 智能体吨数版：没填的出库单不算出库');

  if (MI < 0 && !process.env.D5044_NO_CHILD) {
    console.log('\n── 撤修必红（' + MUTS.length + ' 条）──');
    for (let i = 0; i < MUTS.length; i++) {
      const rr = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D5044_MUT: String(i) }), encoding: 'utf8', timeout: 240000 });
      const reds = (String(rr.stdout || '').match(/❌ /g) || []).length;
      ok(rr.status !== 0 && reds > 0, '反证 ' + MUTS[i][0] + '：变红（退出码 ' + rr.status + '，红 ' + reds + ' 处）');
    }
  }
  finish('d5044');
})().catch(e => { console.error(e); process.exit(2); });
