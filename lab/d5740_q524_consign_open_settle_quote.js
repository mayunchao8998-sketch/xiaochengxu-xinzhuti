'use strict';
// -*- coding: utf-8 -*-
// d5740 · 问524（用户：功能全开放，只隔数据）：集采照贸易开放的口子——结算单回填／发票核销、对账单、报价清单、仓库占用、已结算单据、入库单／到货通知单导出
//   两侧都验：集采、本部本家都能用、有金额（不带 noMoney）；别家（另一家寄存单位、自营）拿不到本家的数。
//   问753（问524／526／449 本部同集采）：原「本部照旧拒」的断言全部改为严格的新口径（本部能用＋只见本单位＋拿不到集采的数），不是放宽。
//   反证：D5740_MUT=序号　撤掉对应修复必红（退出码 1）。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5740_q524_consign_open_settle_quote.js
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
require('module').Module._initPaths();
process.env.TCB_ENV = 'labenv';
const cp = require('child_process');
const C = require('./v15chain');
const { ok, seed, sentReset, finish, as } = C;
const L = require('./load');
const ROOT = path.join(__dirname, '..');

// ── 反证表：[编号, 文件, 原文, 换成] ──
const MUTS = [
  ['M0 settle 闸对集采、本部照拒', 'settle', "if (_csu) _csScope = _csu;", "if (_csu) return { ok: false, msg: '内部寄存货不核发票、不回填结算价' };"],
  ['M1 settle 对账单仍把本部排除', 'settle', "function stmtFull(u) { return !!u && ((u.role === 'boss'", "function stmtFull(u) { return !!u && (['物资贸易总部'].indexOf(String(u.orgUnit || '')) < 0 || u.role === 'admin') && ((u.role === 'boss'"],
  ['M2 报价清单仍拒集采、本部', 'api', "const qsOwner = consignUnitOf(me);", "const qsOwner = consignUnitOf(me); if (qsOwner) return fail(NOPE_MSG);"],
  ['M3 报价清单读自营账', 'api', 'SA.stockBySpec(db, undefined, qsOwner || undefined)', 'SA.stockBySpec(db)'],
  ['M4 仓库占用仍不放本部', 'api', "[MANUAL_SELF].concat(OU.CONSIGN_UNITS).indexOf(String(me.orgUnit || '')) >= 0", "[MANUAL_SELF, OU.CS_UNIT].indexOf(String(me.orgUnit || '')) >= 0"],
  ['M5 仓库占用集采读自营账（问1203-04 起按账本字段收窄，撤掉收窄）', 'api', "rows = rows.concat((pg.data || []).filter(function (r) { return String((r && r.stockOwner) || '') === csBook; }));", "rows = rows.concat(pg.data || []);"],
  ['M6 已结算单据仍不出本单位寄存单', 'api', "(!!consignUnitOf(me) || !(o.stockOwner && !o.stockHost))", '!(o.stockOwner && !o.stockHost)'],
  ['M7 导出集采、本部领导仍只两张表', 'export', "|| (_r4 === 'boss' && !!CSU && ['inbill', 'arrival'].indexOf(type) >= 0)", ''],
  ['M8 settle 集采扫到自营单', 'settle', 'function docInScope(o, scope) { return scope ? !!(o && String(o.stockOwner || \'\') === scope && !o.stockHost) : !isConsignDoc(o); }', 'function docInScope(o, scope) { return !isConsignDoc(o); }']
];
const MI = process.env.D5740_MUT === undefined ? -1 : Number(process.env.D5740_MUT);
const repl = f => (MI >= 0 && MUTS[MI][1] === f) ? [{ from: MUTS[MI][2], to: MUTS[MI][3] }] : [];
const api = L.load('cloudfunctions/api/index.js', { replace: repl('api') });
const settle = L.load('cloudfunctions/settle/index.js', { replace: repl('settle') });
const call = async (who, ev) => { as(who); return api.main(ev); };
const st = async (who, ev) => { as(who); return settle.main(ev); };

const JC = '集采分公司', BB = '物资贸易总部', TRADE = '贸易分公司';
const SPEC_J = 'Φ16×12000', SPEC_S = 'Φ20×12000';
const GATE = '内部寄存货不核发票、不回填结算价';
const NOT_FULL = '这项对账只给公司级账号';
const msg = r => (r && (r.msg || (r.ok ? 'ok' : ''))) || '';
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

(async () => {
  console.log('\n【d5740】集采照贸易开放的口子' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
  seed(function (X) {
    X.customer_stock_ledger = [{ _id: 'CL1', spec: SPEC_S, weight: 9, pieces: 4, direction: 'in' }];
    X.orders = [
      { _id: 'JIN', code: 'RK-JC', mode: 'in', date: '2026-10-01', stockOwner: JC, orgUnit: JC, voided: false, verified: true, settleStatus: 'settled', truck: 'FAKE_车J',
        items: [{ spec: SPEC_J, grade: 'HRB400E', weight: 20, pieces: 8, settled: true, costPrice: 3100, costAmount: 62000 }], totalWeight: 20, totalCost: 62000 },
      { _id: 'BIN', code: 'RK-BB', mode: 'in', date: '2026-10-02', stockOwner: BB, orgUnit: BB, voided: false, verified: true, settleStatus: 'settled', truck: 'FAKE_车B',
        items: [{ spec: SPEC_J, grade: 'HRB400E', weight: 6, pieces: 3, settled: true, costPrice: 2800, costAmount: 16800 }], totalWeight: 6, totalCost: 16800 },
      { _id: 'SIN', code: 'RK-SELF', mode: 'in', date: '2026-10-03', voided: false, verified: true, settleStatus: 'settled', truck: 'FAKE_车S',
        items: [{ spec: SPEC_S, grade: 'HRB400E', weight: 7, pieces: 3, settled: true, costPrice: 2900, costAmount: 20300 }], totalWeight: 7, totalCost: 20300 }
    ];
    const defs = [['JCp', 'purchase', JC], ['JCs', 'sales', JC], ['JCb', 'boss', JC], ['BBp', 'purchase', BB], ['BBs', 'sales', BB], ['TRs', 'sales', TRADE], ['SFp', 'purchase', TRADE]];
    defs.forEach(function (d, i) {
      const oid = 'FAKE_' + d[0];
      X.users.push({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (80 + i), role: d[1], status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: d[2] });
      C.ROLE_OF[oid] = d[1]; C.NAME_OF[oid] = 'FAKE_人' + (80 + i);
    });
  });
  sentReset();
  let r;

  // 一、结算云函数：结算单回填／发票核销的闸——集采放开，本部照拒
  r = await st('FAKE_JCp', { action: 'parse', fileID: 'cloud://x/none.xlsx' });
  ok(msg(r) !== GATE, '集采物采调结算单识别：不再被「内部寄存货不核发票」闸挡（实得「' + msg(r) + '」）');
  r = await st('FAKE_BBp', { action: 'parse', fileID: 'cloud://x/none.xlsx' });
  ok(msg(r) !== GATE, '本部物采调结算单识别：同集采不再被闸挡（实得「' + msg(r) + '」）');
  r = await st('FAKE_JCp', { action: 'invoiceParse', fileID: 'cloud://x/none.zip' });
  ok(msg(r) !== GATE, '集采物采调发票识别：不再被闸挡（实得「' + msg(r) + '」）');
  r = await st('FAKE_BBp', { action: 'invoiceApply', fileID: 'cloud://x/none.zip' });
  ok(msg(r) !== GATE, '本部物采调发票核销：同集采不再被闸挡（实得「' + msg(r) + '」）');
  // 对账单：公司级闸不再把集采排除；本部照拒
  r = await st('FAKE_JCs', { action: 'stmtSniff', fileID: 'cloud://x/none.xlsx' });
  ok(msg(r) !== NOT_FULL, '集采业务经理对账单识别：不再被「只给公司级账号」挡（实得「' + msg(r) + '」）');
  r = await st('FAKE_BBs', { action: 'stmtSniff', fileID: 'cloud://x/none.xlsx' });
  ok(msg(r) !== NOT_FULL, '本部业务经理对账单识别：同集采不再被「只给公司级账号」挡（实得「' + msg(r) + '」）');
  r = await st('FAKE_SFp', { action: 'stmtSniff', fileID: 'cloud://x/none.xlsx' });
  ok(r && r.ok === false, '反证：自营物采对账单识别仍被拒（岗位硬闸不变，实得「' + msg(r) + '」）');
  r = await st('FAKE_JCb', { action: 'stmtSniff', fileID: 'cloud://x/none.xlsx' });
  ok(msg(r) !== NOT_FULL, '集采领导对账单识别：不再被挡（数据范围在 stmtRun 钉死本单位）');

  // 二、报价清单：集采业务经理有，只按集采账算；本部仍拒
  r = await call('FAKE_JCs', { action: 'qQuoteStock' });
  const specs = ((r && r.data && r.data.rows) || []).map(x => x.spec);
  ok(r && r.ok === true && specs.indexOf(SPEC_J) >= 0 && specs.indexOf(SPEC_S) < 0, '集采业务经理报价清单：只含集采账规格（' + JSON.stringify(specs) + '），不读自营账');
  const rowsJ = ((r && r.data && r.data.rows) || []).filter(x => x.spec === SPEC_J);
  r = await call('FAKE_BBs', { action: 'qQuoteStock', stockOwner: JC, owner: JC, orgUnit: JC });
  const rowsB = ((r && r.data && r.data.rows) || []).filter(x => x.spec === SPEC_J);
  const specsB = ((r && r.data && r.data.rows) || []).map(x => x.spec);
  ok(r && r.ok === true && specsB.indexOf(SPEC_J) >= 0 && specsB.indexOf(SPEC_S) < 0, '本部业务经理报价清单：同集采放开，只含本部账规格（' + JSON.stringify(specsB) + '），不读自营账');
  ok(rowsB.length === 1 && rowsJ.length === 1 && rowsB[0].tons === 6 && rowsJ[0].tons === 20, '本部报价清单：改参数想冒充集采也只给本部自己的量（本部 6 吨，与集采 20 吨的行不同）');
  r = await call('FAKE_TRs', { action: 'qQuoteStock', stockOwner: BB });
  const specsT = ((r && r.data && r.data.rows) || []).map(x => x.spec);
  ok(r && r.ok === true && specsT.indexOf(SPEC_S) >= 0 && specsT.indexOf(SPEC_J) < 0, '反证：贸易业务经理报价清单只含自营账，改参数拿不到本部／集采的数（' + JSON.stringify(specsT) + '）');

  // 三、仓库占用：集采业务经理能进，且不读自营客户存货账
  r = await call('FAKE_JCs', { action: 'qCustHeld' });
  ok(r && r.ok === true && r.data && r.data.weight === 0, '集采业务经理仓库占用：放行，按集采本单位账＝0，不读自营账（实得 ' + JSON.stringify(r && (r.data || r.msg)) + '）');
  r = await call('FAKE_BBs', { action: 'qCustHeld' });
  ok(r && r.ok === true && r.data && r.data.weight === 0, '本部业务经理仓库占用：同集采放行，按本部本单位账＝0，不读自营账（实得 ' + JSON.stringify(r && (r.data || r.msg)) + '）');
  r = await call('FAKE_TRs', { action: 'qCustHeld' });
  ok(r && r.ok === true && r.data && r.data.weight === 9, '贸易业务经理仓库占用：照旧读自营账＝9（两侧对照）');

  // 四、结算页「已结算单据」：集采物采看到本单位寄存单；自营物采看不到集采单；本部物采不出寄存单
  r = await call('FAKE_JCp', { action: 'qSettled' });
  let codes = ((r && r.data) || []).map(o => o.code);
  ok(r && r.ok === true && codes.indexOf('RK-JC') >= 0 && codes.indexOf('RK-BB') < 0 && codes.indexOf('RK-SELF') < 0, '集采物采已结算单据：含集采寄存入库单、不含本部与自营（' + codes.join(',') + '）');
  r = await call('FAKE_SFp', { action: 'qSettled' });
  codes = ((r && r.data) || []).map(o => o.code);
  ok(codes.indexOf('RK-JC') < 0 && codes.indexOf('RK-BB') < 0, '自营物采已结算单据：看不到集采、本部的单（别家仍拿不到）');
  r = await call('FAKE_BBp', { action: 'qSettled' });
  codes = ((r && r.data) || []).map(o => o.code);
  ok(codes.indexOf('RK-BB') >= 0 && codes.indexOf('RK-JC') < 0 && codes.indexOf('RK-SELF') < 0, '本部物采已结算单据：同集采含本部寄存入库单，不含集采与自营（' + codes.join(',') + '）');
  // 集采本家有金额：回包不带 noMoney、进价在
  r = await call('FAKE_JCp', { action: 'qSettled' });
  const jin = ((r && r.data) || []).find(o => o.code === 'RK-JC');
  ok(r && r.noMoney !== true && jin && JSON.stringify(jin).indexOf('costAmount') >= 0, '集采本家已结算单据带金额、回包无 noMoney 标记');

  // 四之二、结算口范围：集采只核本单位寄存单，自营口不含寄存单
  const dJ = { stockOwner: JC }, dB = { stockOwner: BB }, dS = {};
  ok(settle.__docInScope(dJ, JC) === true && settle.__docInScope(dB, JC) === false && settle.__docInScope(dS, JC) === false, '集采口：只认集采寄存单，不认本部寄存单与自营单');
  ok(settle.__docInScope(dS, '') === true && settle.__docInScope(dJ, '') === false && settle.__docInScope(dB, '') === false, '自营口：只认自营单，不认任何寄存单');
  ok(settle.__docInScope(dB, BB) === true && settle.__docInScope(dJ, BB) === false && settle.__docInScope(dS, BB) === false, '本部口：只认本部寄存单，不认集采寄存单与自营单');
  // 五、导出：集采领导入库单、到货通知单放开（货主钉死本单位）；本部领导仍只两张
  const exSrc = rd('cloudfunctions/export/index.js');
  const exSrcM = (MI === 7) ? exSrc.split(MUTS[7][2]).join(MUTS[7][3]) : exSrc;
  ok(exSrcM.indexOf("_r4 === 'boss' && !!CSU && ['inbill', 'arrival']") >= 0, '导出云函数：集采、本部领导可导入库单、到货通知单（源码口子，货主由 CSU 钉死本单位）');
  ok(exSrc.indexOf("_r4 === 'boss' && !!CSU && ['sfc', 'ledger']") >= 0 && exSrc.indexOf("CSU === require('./orgunits.js').CS_UNIT && ['inbill'") < 0, '导出云函数：不再按集采单家放口子（集采、本部同口径）');

  // 六、前端：集采不再被设成「只导入发货表」的受限物采，本部保留
  ['miniprogram/pages/settle/index.js', 'miniprogram/pages/add-tool/logic-settle.js', 'miniprogram/pages/aiask/index.js'].forEach(function (f) {
    const t = rd(f);
    // 2026-11-15 问1081-45（二类）：问1004-35 起单位名不在业务文件里手写，集采改走 bookunits.CS（＝CONSIGN_UNITS[0]＝集采分公司）；判据同，另断言常量确实是集采
    if (/aiask/.test(f)) { ok(/isConsignUnit\(me\.orgUnit\) && me\.orgUnit !== '集采分公司'/.test(t), f + '：受限闸只剩本部（集采放开；问AI 页冻结，仍是手写单位名的旧写法）'); return; }
    ok(/const csu = false;/.test(t) && !/csu = !!me/.test(t.replace(/\/\/.*$/gm, '')), f + '：受限闸撤销（问1297-05 A13：集采、本部三家同一套，都开结算单回填和发票核销）');
  });

  // 反证子进程：撤修必红
  if (MI < 0 && !process.env.D5740_NO_CHILD) {
    console.log('\n── 撤修必红（' + MUTS.length + ' 条）──');
    for (let i = 0; i < MUTS.length; i++) {
      const rr = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D5740_MUT: String(i) }), encoding: 'utf8', timeout: 240000 });
      const reds = (String(rr.stdout || '').match(/❌ /g) || []).length;
      ok(rr.status !== 0 && reds > 0, '反证 ' + MUTS[i][0] + '：变红（退出码 ' + rr.status + '，红 ' + reds + ' 处）');
    }
  }
  finish('d5740');
})().catch(e => { console.error(e); process.exit(2); });
