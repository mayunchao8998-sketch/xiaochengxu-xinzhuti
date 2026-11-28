'use strict';
// -*- coding: utf-8 -*-
// d5670 · 问449（11-03）集采放开资金、独立账、按单位配置
//   用户令：「直接放开吧」「他们要有自己的台账和库存，和山晋国贸不能用一套库存」「必须数据隔离，是重点。计数规则和利润规则先把口子打开，等他们定了再说」
//   ① 集采四岗调读口：回包带钱、不带 noMoney；② 隔离（验收第一项）：集采只见集采、本部只见本部、各看各的钱，互相、自营都串不了；
//   ③ 配置：NO_MONEY_UNIT 与散在各处的字面判断去掉，去不去钱只看 orgunits.js 的 UNIT_RULES，集采计数、利润规则照本部口径，pending 为空（11-03 问499 去掉「待集采定」标签，无定稿依据）；
//   ④ 去钱机制已删（问1184-03）：两镜像不再导出 unitNoMoney。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5670_q449_consign_money_open.js
const fs = require('fs'), path = require('path');
const C = require('./v15chain');
const { ok, call, seed, finish, as } = C;
const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const JC = '集采分公司', BB = '物资贸易总部';
const SPEC = 'Φ16×12000';
const MONEY = ['salePrice', 'saleAmount', 'costPrice', 'costAmount', 'totalSale', 'totalCost'];
const keysOf = (o, out, d) => { if (d > 8 || o === null || typeof o !== 'object') return out; if (Array.isArray(o)) { o.forEach(x => keysOf(x, out, d + 1)); return out; } Object.keys(o).forEach(k => { out.push(k); keysOf(o[k], out, d + 1); }); return out; };
const moneyHits = r => keysOf(r, [], 0).filter(k => MONEY.indexOf(k) >= 0).length;
(async () => {
  console.log('\n【d5670】集采放开资金 + 隔离 + 单位配置');
  seed(function (X) {
    X.orders = [
      { _id: 'JIN', code: 'RK-JC', mode: 'in', date: '2026-10-01', stockOwner: JC, orgUnit: JC, voided: false, verified: true, truck: 'FAKE_车J',
        items: [{ spec: SPEC, grade: 'HRB400E', weight: 20, pieces: 8, costPrice: 3100, costAmount: 62000 }], totalWeight: 20, totalCost: 62000 },
      { _id: 'JOUT', code: 'CK-JC', mode: 'out', date: '2026-10-05', stockOwner: JC, orgUnit: JC, voided: false, truck: 'FAKE_车K',
        items: [{ spec: SPEC, weight: 5, pieces: 2, salePrice: 3900, saleAmount: 19500, costPrice: 3100, costAmount: 15500 }], totalWeight: 5, totalSale: 19500 },
      { _id: 'BIN', code: 'RK-BB', mode: 'in', date: '2026-10-02', stockOwner: BB, orgUnit: BB, voided: false, items: [{ spec: SPEC, weight: 6, pieces: 3, costPrice: 2800, costAmount: 16800 }], totalWeight: 6, totalCost: 16800 },
      { _id: 'BOUT', code: 'CK-BB', mode: 'out', date: '2026-10-06', stockOwner: BB, orgUnit: BB, voided: false, items: [{ spec: SPEC, weight: 2, pieces: 1, salePrice: 3800, saleAmount: 7600, costPrice: 2800, costAmount: 5600 }], totalWeight: 2, totalSale: 7600 },
      { _id: 'SIN', code: 'RK-SELF', mode: 'in', date: '2026-10-03', orgUnit: '贸易分公司', voided: false, items: [{ spec: SPEC, weight: 9, pieces: 4, costPrice: 3000, costAmount: 27000 }], totalWeight: 9, totalCost: 27000 },
    ];
    const defs = [['JCb', 'boss', JC], ['JCs', 'sales', JC], ['JCp', 'purchase', JC], ['JCk', 'keeper', JC], ['BBb', 'boss', BB], ['BBs', 'sales', BB]];
    defs.forEach(function (d, i) {
      const oid = 'FAKE_' + d[0];
      X.users.push({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (70 + i), role: d[1], status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: d[2] });
      C.ROLE_OF[oid] = d[1]; C.NAME_OF[oid] = 'FAKE_人' + (70 + i);
    });
  });
  // ① 集采放开资金：业务经理、领导读订单带钱，不带 noMoney
  for (const who of ['FAKE_JCs', 'FAKE_JCb']) {
    const r = await call(who, { action: 'qOrders' });
    ok(r.ok === true && r.noMoney !== true && moneyHits(r.data) > 0, who + ' qOrders：集采放开后带钱（资金键 ' + moneyHits(r.data) + '），无 noMoney');
  }
  // ② 隔离：各看各的账、各看各的钱
  const idsOf = r => (r.data || []).map(o => o._id).sort().join(',');
  for (const [who, want] of [['FAKE_JCs', 'JIN,JOUT'], ['FAKE_JCb', 'JIN,JOUT'], ['FAKE_BBs', 'BIN,BOUT'], ['FAKE_BBb', 'BIN,BOUT']]) {
    const r = await call(who, { action: 'qOrders' });
    const got = (r.data || []).map(o => o._id), allow = want.split(',');   // 业务经理还要再按「本人经手」收窄，故只要求：非空、且全在本单位账内；领导要求恰好等于本单位账
    ok(r.ok === true && got.length > 0 && got.every(i => allow.indexOf(i) >= 0) && (/b$/.test(who) ? idsOf(r) === want : true), who + ' qOrders 只见本单位账：' + want + '（实得 ' + idsOf(r) + '）');
  }
  for (const [who, other] of [['FAKE_JCs', 'BIN'], ['FAKE_BBs', 'JIN']]) {
    for (const act of ['qOrderDoc', 'qOrderGross']) {
      let r; try { r = await call(who, { action: act, id: other }); } catch (e) { r = { ok: false }; }
      ok(r.ok !== true || !r.data || JSON.stringify(r.data).indexOf('RK-') < 0, who + ' 直调 ' + act + ' 别家单号 ' + other + '：拿不到（隔离不放松）');
    }
  }
  for (const who of ['FAKE_JCs', 'FAKE_JCb', 'FAKE_BBs', 'FAKE_BBb']) {
    const r = await call(who, { action: 'qOrders' }); const s = JSON.stringify(r);
    ok(s.indexOf('RK-SELF') < 0 && s.indexOf('"SIN"') < 0, who + ' 看不到山晋自营单');
  }
  // ③ 配置：字面判断去掉、UNIT_RULES 在、集采 pending 为空
  const ou = require('../miniprogram/utils/orgunits.js');
  ok(typeof ou.unitNoMoney === 'undefined' && !Object.keys(ou.UNIT_RULES || {}).some(k => (ou.UNIT_RULES[k] || {}).noMoney !== undefined), 'UNIT_RULES：按单位去钱机制已删（无 unitNoMoney、无 noMoney 键），集采、本部都带钱（问1184-03）');
  ok(ou.unitRule(JC, 'countRule') === '本部' && ou.unitRule(JC, 'profitRule') === '本部' && ou.unitRule(JC, 'pending') === '', 'UNIT_RULES：集采计数、利润规则照本部口径，pending 为空（问499 去掉待定标签）');
  ok(['miniprogram/utils/orgunits.js'].concat(['api', 'ai', 'export', 'settle', 'dailyExportMail', 'aitrade/runtime'].map(d => 'cloudfunctions/' + d + '/orgunits.js')).every(f => rd(f).indexOf('待集采定') < 0), '问499：前端与六份云端镜像里都没有「待集采定」字样（撤修反证：任一份写回即红）');
  ok(ou.unitRule(BB, 'pending') === '' , 'UNIT_RULES：本部口径已定，无待定项');
  const src = f => rd('cloudfunctions/' + f).replace(/\/\/[^\n]*/g, '');   // 去行尾注释，只看代码
  ok(!/NO_MONEY_UNIT/.test(src('api/index.js')), 'api：NO_MONEY_UNIT 已去掉');
  const literal = /=== '集采分公司'/;
  // 问1081-26：字面判断不再是「一处都没有」——问1004／问1018／问1081-15 之后，api／ai／export 有三类现行的【寄存账本隔离／授权】判断带这个字面，它们判的是「谁能碰集采那本账」，不是判钱。
  //   改为：这些文件里带字面的代码行必须逐字等于下列现行判断（去注释、压空白后整行相等），多一处少一处、改一个字都红；其余文件仍须零字面；再用行为反证钉死语义（无授权即拒）。
  const squash = t => t.replace(/\s+/g, ' ').trim();
  const litLines = f => src(f).split('\n').filter(l => literal.test(l)).map(squash);
  const EXPECT = {
    'api/index.js': [
      "if (u === '贸易分公司') return so === '集采分公司';",
      "if (u === '贸易分公司') return so === '集采分公司' && !((me.unitStockSubmitUnits || []).indexOf(so) >= 0 || (!write && (me.unitStockReadUnits || []).indexOf(so) >= 0));"
    ],
    'ai/index.js': [
      "if (BG.JC_RE.test(lq) || (lv.unit && lv.unit === '集采分公司')) { ctx.noModel = true; ctx.guardId = 'C348-owner'; return done({ intent: 'unsupported', refused: true, text: require('./tools239.js').REFUSE, quicks: quicksFor(me) }); }"
    ],
    'export/index.js': [
      "if (role === 'keeper' && ku && require('./orgunits.js').canonUnit(ku.orgUnit) === '贸易分公司' && so === '集采分公司' && !((ku.unitStockSubmitUnits || []).indexOf(so) >= 0 || (ku.unitStockReadUnits || []).indexOf(so) >= 0)) return false;",
      "if (role !== 'keeper' && ku && require('./twobooks.js').tradeTwo(ku) && so === '集采分公司') return false;",
      // 问1184-03 分诊：以下四行是问1226 账本闸（选账＝选单位名）与问360 去金额列的单位名判断，不是寄存授权；基线起就多出，随现行逐字补进（行数仍须恰等、逐字相等，只更严不放宽）
      "if (type !== 'unitrecon' && event && (event.unit === '集采分公司' || event.unit === '物资贸易总部' || event.unit === SELF_BOOK)) {",
      "if (type !== 'unitrecon' && !ADMIN_BOOKS && !CSU && event && (event.unit === '集采分公司' || event.unit === '物资贸易总部')) CSU = event.unit;",
      "const bookView = !!event && (event.unit === '集采分公司' || event.unit === '物资贸易总部') && !unitScopeOf(_u.data[0]) && bookAllowOf(_role, _u.data[0], csuOfUser(_u.data[0], _role)).indexOf(event.unit) >= 0;",
      "const isConsignScope = scope === '集采分公司' || scope === '物资贸易总部';"
    ]
  };
  for (const f of ['api/index.js', 'ai/data.js', 'ai/index.js', 'settle/index.js', 'export/index.js', 'aitrade/recipients.js']) {
    const got = litLines(f), exp = (EXPECT[f] || []).map(squash);
    ok(got.length === exp.length && exp.every((l, i) => got[i] === l), f + '：带 === \'集采分公司\' 字面的代码行恰为现行寄存授权判断' + exp.length + ' 行、逐字相等（实际 ' + got.length + ' 行）' + (got.length === exp.length && exp.every((l, i) => got[i] === l) ? '' : ' 实际：' + JSON.stringify(got).slice(0, 300)));
  }
  // 行为反证：直接抽现行函数源码执行——贸易分公司库管没有运维授权读写集采账都拒；只有「读」授权只放读不放写；有「提」授权放读写；本部、自营账不受影响
  {
    const OUm = require('../cloudfunctions/api/orgunits.js');
    const fnSrc = (file, name) => { const t = rd(file), i = t.indexOf('function ' + name + '('); if (i < 0) return null; const j = t.indexOf('\n}\n', i); return t.slice(i, j + 2); };
    const kbd = fnSrc('cloudfunctions/api/index.js', 'keeperBookDenied');
    ok(!!kbd, '行为反证：抽到 api keeperBookDenied 现行源码');
    if (kbd) {
      const K = new Function('OU', kbd + '; return keeperBookDenied;')(OUm);
      const me = ex => Object.assign({ role: 'keeper', orgUnit: '贸易分公司' }, ex || {});
      ok(K(me(), { stockOwner: '集采分公司' }, false) === true && K(me(), { stockOwner: '集采分公司' }, true) === true, '反证：贸易分公司库管没有授权，读写集采账都拒');
      ok(K(me({ unitStockReadUnits: ['集采分公司'] }), { stockOwner: '集采分公司' }, false) === false && K(me({ unitStockReadUnits: ['集采分公司'] }), { stockOwner: '集采分公司' }, true) === true, '反证：只有「读」授权：读放、写仍拒');
      ok(K(me({ unitStockSubmitUnits: ['集采分公司'] }), { stockOwner: '集采分公司' }, true) === false, '反证：有「提」授权：写放行');
      ok(K(me(), { stockOwner: '贸易分公司' }, true) === false && K(me(), { stockOwner: '' }, true) === false, '反证：自营账不受授权闸影响');
      ok(K(me({ orgUnit: '集采分公司' }), { stockOwner: '物资贸易总部' }, false) === true, '反证：集采库管碰别家账仍拒');
    }
    const ik = fnSrc('cloudfunctions/export/index.js', 'inDocOwnerOk');
    ok(!!ik, '行为反证：抽到 export inDocOwnerOk 现行源码');
    if (ik) {
      const I = new Function('require', ik + '; return inDocOwnerOk;')(n => (n === './orgunits.js' ? OUm : require('../cloudfunctions/export/' + n)));
      ok(I({ stockOwner: '集采分公司' }, 'keeper', '', false, { orgUnit: '贸易分公司' }) === false, '反证：导出口贸易分公司库管无授权拿不到集采单');
      ok(I({ stockOwner: '集采分公司' }, 'keeper', '', false, { orgUnit: '贸易分公司', unitStockReadUnits: ['集采分公司'] }) !== false, '反证：导出口有「读」授权放行');
    }
  }
  for (const d of ['ai', 'api', 'export', 'dailyExportMail', 'settle']) ok(rd('cloudfunctions/' + d + '/orgunits.js') === rd('miniprogram/utils/orgunits.js'), d + '/orgunits.js 与前端正本逐字一致');
  ok(!/moneyOff/.test(rd('cloudfunctions/ai/data.js')) && !/unitNoMoney/.test(rd('cloudfunctions/ai/data.js')), 'ai/data.js：moneyOff、unitNoMoney 已删（问1184-03）');
  // ③a 前端 nomoney.js 已整文件删除（问1184-03）
  ok(!require('fs').existsSync(require('path').join(ROOT, 'miniprogram/utils/nomoney.js')), 'miniprogram/utils/nomoney.js 已删除');
  // ③b 隔离审查（问449/451）：指导价表是自营的，集采、本部问 AI 一律拿到空表，不随放开资金而放出
  {
    const src = rd('cloudfunctions/ai/assistant.js');
    ok(/prices: async \(\) => \[\], priceDocs: async \(\) => \[\] \}\)/.test(src) && !/prices: data\.moneyOff\(me\) \?/.test(src) && /orders: await \(typeof env\.ledgerOrders[^\n]*prices: \[\] \};/.test(src), 'ai/assistant.js：ledgerEnv、ledgerOf 对两单位恒给空价格表');
    const bad = src.replace("prices: async () => [], priceDocs: async () => [] })", "prices: env.prices, priceDocs: env.priceDocs })");
    ok(!(/prices: async \(\) => \[\], priceDocs: async \(\) => \[\] \}\)/.test(bad)), '反证：改回按 moneyOff 才清空 → 上一条变红');
  }
  // ④ 反证：按单位去钱机制已删，两镜像都不再导出 unitNoMoney
  const cp = require('child_process');
  const probe = "const ou=require('./miniprogram/utils/orgunits.js');const o2=require('./cloudfunctions/ai/orgunits.js');process.stdout.write(JSON.stringify([typeof ou.unitNoMoney,typeof o2.unitNoMoney]))";
  const rb = cp.spawnSync(process.execPath, ['-e', probe], { cwd: ROOT, encoding: 'utf8', env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }) });
  ok(rb.stdout.trim() === '["undefined","undefined"]', '前端与 AI 镜像都不再导出 unitNoMoney（' + rb.stdout.trim() + '）');
  const d = cp.spawnSync('git', ['-C', ROOT, 'diff', '--stat', '--', 'miniprogram/pages/wxtask', 'miniprogram/utils/role.js'], { encoding: 'utf8' });
  ok(!d.stdout.trim(), '闻喜库 pages/wxtask、ROLE_TABS（utils/role.js）与基线零差异');
  finish('d5670');
})().catch(e => { console.error(e); process.exit(2); });
