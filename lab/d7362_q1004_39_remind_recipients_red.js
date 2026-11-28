// -*- coding: utf-8 -*-
'use strict';
// d7362 · 问1004-39 提醒类推送（remind_order／remind_stock／remind_trend 三份规则文件的出口）收件人集合按账本收口
//   三份规则文件 cloudfunctions/api/remind_order.js、remind_stock.js、remind_trend.js 本身是纯函数、不读库、不带收件人；收件人在调用点决定：
//     apwSweep api/index.js:20636（待审批过久→planSigners 1538）、agedSweep :20713（压库，规则 remind_stock 一脉）、oosSweep :20750（缺货信号）、oosOffSweep :20787（缺货解除）、
//     leadStripsFor :20661（页内条，用 remind_stock.js／leadstrip 取数，读接口非推送，一并核内容）；ai/index.js:1597 remindFor／:2917 qRemindTrend 是读接口，不在本份（没验到）。
//   哨兵：自营 1111.111／集采 7777.777／本部 8888.888（吨），合计 17777.776；记号 ZZS／ZZJ／ZZH、规格、车牌同判（common 的 seen）。只截落库的站内行（S.notices），不真发订阅。
//   口径（用户已裁）：库管矩阵（问1018）贸易库管可见自营＋本部、不见集采；运维全看只记不计红；杨晓锋档（bookAll）三家可看但须分账不出合计；其他公司领导、空单位老领导只见自营；
//     审批人按代码里 bookReviewerOk／planSeeOk 既有口径（公司领导单位为各账会签人，杨晓锋 planUnits 含本部不含集采，同 d7143）。
//   断言：每个推送先确认本账的人真收到（防全空假绿）；再断言他账的人一条不收；每条内容不带他家哨兵和合计；页内条同。
//   现红（2 项，坐实）：agedSweep api/index.js:20720-20729 对 keeper 角色不看单位——集采库管（o-kj）、本部库管（o-kh）收到自营规格压库提醒（哨兵位置：站内行 title/sub 里的自营规格 HRB400E-12、库龄）。
//     依据：库管矩阵集采库管不见自营；本部库管能否见自营矩阵未明说，计红但待审核裁（d7141 当年认「库房共用照收」只验了空单位库管）。其余入口现绿：apw 三家审批人、oos、oosOff、页内条均不含他账的人与他家哨兵。
//   反证结果：M1 红 5、M2 红 4、M3 红 4（含基线 2）、M4 红 5、M5 红 2（单撤不转红：price.js:417 stockLayers 另有 stockOwner 排除兜底）、M6 红 8、M7 红 48、M8 红 18。
//   没验到：线上订阅消息到达；ai/index.js 的 remindFor／qRemindTrend 读接口；订阅模板字段；MAIL 类外发（d7355 已管）。
//   反证（D7362_MUT，只在 lab 内改读入的源码文本，不落盘）：M1 撤 agedSweep 对 boss 的单位收口；M2 撤 agedSweep 对集采物采的收口；M3 撤 oosSweep 的物采收口；M4 撤 planSigners 的 planSeeOk；
//     M5 撤 agedSweep 的 selfOwned；M6 撤 aiwatch.oosGroups 的 stockOwner 排除；M7 全撤；M8 撤 agedSweep selfOwned＋price.stockLayers 的 stockOwner 排除（M5 单撤不转红＝price.js:417 兜底）。
const MUT = process.env.D7362_MUT || '';
const API = 'cloudfunctions/api/index.js', AW = 'cloudfunctions/api/aiwatch.js';
const A1 = [API, "      if (role === 'boss' && ['公司领导', '贸易分公司'].indexOf(String(u.orgUnit || '')) < 0) return;\n", ''];
const A2 = [API, "      if (role === 'purchase' && OU.isConsignUnit(String(u.orgUnit || ''))) return;\n", ''];
const A3 = [API, "const buyers = (await activeUsersOfRole('purchase')).filter(function (u) { return !OU.isConsignUnit(String(u.orgUnit || '')); });", "const buyers = (await activeUsersOfRole('purchase'));"];
const A4 = [API, 'PS.planSeeOk(u, un, plan); });\n  if (list.length) return list.map', 'true; });\n  if (list.length) return list.map'];
const A5 = [API, "const orders = (await getAllOrders({ voided: _.neq(true) }, 'date', 'asc')).filter(selfOwned);\n  const prices = PRICE.expandPrices(await getAllPricesRaw());\n  const names = {};", "const orders = (await getAllOrders({ voided: _.neq(true) }, 'date', 'asc'));\n  const prices = PRICE.expandPrices(await getAllPricesRaw());\n  const names = {};"];
const A6 = [AW, "if (!p || p.voided === true || p.stockOwner || p.mode === 'direct' || !OOS_STATUS[p.status]) continue;", "if (!p || p.voided === true || p.mode === 'direct' || !OOS_STATUS[p.status]) continue;"];
const P1 = ['cloudfunctions/api/price.js', "!(String(o.date || '') > cutDay) && !o.stockOwner);", "!(String(o.date || '') > cutDay));"];
const C = require('./d7351_q1004_39_common');
C.installMut({ 1: [A1], 2: [A2], 3: [A3], 4: [A4], 5: [A5], 6: [A6], 7: [A1, A2, A3, A4, A5, A6, P1], 8: [A5, P1] }, MUT);
const fs = require('fs'), path = require('path'), vm = require('vm'), Module = require('module');
const { setClock } = require('./fixclock');
const { S, Q, H, J, TOK, SPEC, SENT, NM, seed, seen, ok, finish } = C;
const stub = require('wx-server-sdk');
function loadInner() {
  const file = path.join(C.ROOT || path.join(__dirname, '..'), API);
  const src = fs.readFileSync(file, 'utf8') + '\n;module.exports.__T = { agedSweep: agedSweep, apwSweep: apwSweep, oosSweep: oosSweep, oosOffSweep: oosOffSweep, leadStripsFor: leadStripsFor };\n';
  const m = new Module(file, null); m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file)).concat([__dirname + '/node_modules', __dirname + '/vendor/node_modules']);
  const req = id => { if (id === 'wx-server-sdk') return stub; try { return m.require(id); } catch (e) { if (/^[a-z@]/.test(id)) return {}; throw e; } };
  req.resolve = id => Module._resolveFilename(id, m);
  vm.runInThisContext(Module.wrap(src), { filename: file }).call(m.exports, m.exports, req, m, file, path.dirname(file));
  return m.exports;
}
const NOW = Date.parse('2026-11-13T10:00:00+08:00'), HR = 3600e3;
const ymd = ago => new Date(NOW + 8 * HR - ago * 24 * HR).toISOString().slice(0, 10);
const FAMS = ['', J, H];
function prep() {
  seed();
  S.orders.forEach(o => { if (o.mode === 'in') { o.date = ymd(80); o.createTime = new Date(ymd(80) + 'T08:00:00+08:00'); } else if (o.mode === 'out') o.date = ymd(70); });
  const day = '2026-11-13';
  S.plans = FAMS.map(ow => { const t = TOK[ow], p = { _id: 'p' + t, schemeCode: 'PL' + t, status: 'pending', rev: 1, orgUnit: ow || '贸易分公司', customerName: 'CU' + t, salesOpenid: ow === J ? 'o-sj' : ow === H ? 'o-sh' : 'o-sb', rows: [{ spec: SPEC[ow], weight: ow === '' ? 3000 : 20 }], createTime: new Date(NOW - 30 * HR).toISOString(), stCode: 'pending_approval', stAt: new Date(NOW - 30 * HR).toISOString() };
    if (ow) p.stockOwner = ow; return p; });
  // 询价当日（oos 要求计划创建日＝今天）：另造一批今日计划，与上面的待审批过久计划分开
  const today = [];
  FAMS.forEach(ow => { ['A', 'B'].forEach(k => { const t = TOK[ow], p = { _id: 'q' + t + k, schemeCode: 'QL' + t + k, status: 'pending', rev: 1, orgUnit: ow || '贸易分公司', customerName: 'CQ' + t + k, salesOpenid: ow === J ? 'o-sj' : ow === H ? 'o-sh' : 'o-sb', rows: [{ spec: SPEC[ow], weight: ow === '' ? 3000 : 20 }], createTime: day + 'T09:00:00+08:00', stCode: 'pending_approval', stAt: day + 'T09:00:00+08:00' };
    if (ow) p.stockOwner = ow; today.push(p); }); });
  S.plans = S.plans.concat(today);
  S.notices = []; S.aiconfig = []; S.requests = []; S.reqResults = []; S.counters = []; S.oplogs = [];
  stub.__clearSent();
}
const rowsOf = kind => S.notices.filter(x => x.aiKind === kind);
const toSet = rs => Array.from(new Set(rs.map(r => r.to))).sort();
const ALLUSERS = () => S.users.map(u => u._openid);
(async () => {
  console.log('\n【d7362】问1004-39 提醒类推送收件人按账本' + (MUT ? '（反证 M' + MUT + '）' : ''));
  setClock(new Date(NOW).toISOString());
  const api = loadInner(), T = api.__T;
  prep();
  // ① 待审批过久（apwSweep）：收件人＝该账的审批人
  const ALLOW_APW = { '': ['o-bb', 'o-yx', 'o-gl', 'o-e0'], [J]: ['o-bj', 'o-gl'], [H]: ['o-bh', 'o-gl', 'o-yx'] };
  await T.apwSweep(NOW);
  const apw = rowsOf('apw');
  ok(apw.length >= 6, 'apw 夹具有效：三家待审批计划都出提醒（实 ' + apw.length + ' 条，防全空假绿）');
  FAMS.forEach(ow => {
    const rs = apw.filter(r => r.bizId === 'p' + TOK[ow]), got = toSet(rs);
    ok(got.some(x => ALLOW_APW[ow].indexOf(x) >= 0), 'apw ' + NM[ow] + ' 计划：本账审批人真收到（实 ' + got.join(',') + '）');
    const bad = got.filter(x => ALLOW_APW[ow].indexOf(x) < 0 && x !== 'o-a');
    ok(!bad.length, 'apw ' + NM[ow] + ' 计划收件人不含他账的人（含：' + bad.join(',') + '）');
    rs.forEach(r => { const sv = seen(JSON.stringify(r)).filter(v => v !== NM[ow]); ok(!sv.length, 'apw ' + NM[ow] + ' 计划提醒内容不带他家与合计（带：' + sv.join('＋') + '）'); });
  });
  // ② 压库（agedSweep）：问1299-05 起三本账各推各的——每条只带本账内容，收件人只收本账的，别账的人 0 条
  prep();
  await T.agedSweep(NOW);
  const aged = rowsOf('aged'), agedTo = toSet(aged);
  const OWN = { '自营': ['o-bb', 'o-pb', 'o-kb'], [NM[J]]: ['o-pj', 'o-kj', 'o-bj'], [NM[H]]: ['o-ph', 'o-kh', 'o-bh'] };
  Object.keys(OWN).forEach(nm => OWN[nm].forEach(id => ok(aged.some(r => r.to === id && seen(JSON.stringify(r)).indexOf(nm) >= 0), 'aged ' + nm + ' 账的人 ' + id + ' 真收到本账压库（防全空假绿）')));
  ['o-gl', 'o-yx'].forEach(id => ok(agedTo.indexOf(id) >= 0, 'aged 公司领导 ' + id + ' 真收到'));
  const NOT_SELF = ['o-sb', 'o-sj', 'o-sh', 'o-g'];
  NOT_SELF.forEach(id => ok(agedTo.indexOf(id) < 0, 'aged 压库不发给不相干的人 ' + id + '（该人收到 ' + aged.filter(r => r.to === id).length + ' 条）'));
  aged.forEach(r => { const sv = seen(JSON.stringify(r)); ok(sv.length === 1, 'aged 每条只带一本账、不带合计 → ' + r.to + '（带：' + sv.join('＋') + '）'); });
  Object.keys(OWN).forEach(nm => aged.filter(r => OWN[nm].indexOf(r.to) >= 0).forEach(r => { const okNm = nm === '自营' ? ['自营', NM[H]] : [nm], sv = seen(JSON.stringify(r)).filter(v => okNm.indexOf(v) < 0); ok(!sv.length, 'aged ' + nm + ' 账的人只收本账内容（贸易员工办自营＋本部） → ' + r.to + '（带：' + sv.join('＋') + '）'); }));
  ok(aged.some(r => seen(JSON.stringify(r)).indexOf('自营') >= 0), 'aged 内容里真出现自营规格（非空转）');
  // ③ 缺货信号（oosSweep）与解除（oosOffSweep）
  prep();
  const rr = await T.oosSweep(NOW); if (process.env.D7362_DBG) console.log('oosSweep ->', JSON.stringify(rr), JSON.stringify(S.notices.slice(0,3)));
  const oos = rowsOf('oos'), oosTo = toSet(oos);
  ok(oosTo.indexOf('o-pb') >= 0 && oosTo.indexOf('o-sb') >= 0, 'oos 自营物采与自营业务经理真收到（实 ' + oosTo.join(',') + '）');
  ['o-pj', 'o-ph', 'o-sj', 'o-sh', 'o-kb', 'o-kj', 'o-kh', 'o-bb', 'o-bj', 'o-bh', 'o-gl', 'o-yx', 'o-e0', 'o-g'].forEach(id => ok(oosTo.indexOf(id) < 0, 'oos 缺货信号不发给 ' + id + '（该人收到 ' + oos.filter(r => r.to === id).length + ' 条）'));
  oos.forEach(r => { const sv = seen(JSON.stringify(r)).filter(v => v !== '自营'); ok(!sv.length, 'oos 内容不带他家与合计 → ' + r.to + '（带：' + sv.join('＋') + '）'); });
  ok(oos.some(r => r.short === true), 'oos 夹具有效：自营计划缺口（short）为真，才有后面的解除信号');
  // 货到：自营再入 9000 吨，解除信号应只发给自营业务经理
  S.orders.push({ _id: 'iBIG', code: 'RKBIG', mode: 'in', date: ymd(0), createTime: new Date(NOW), orgUnit: '贸易分公司', items: [{ spec: SPEC[''], weight: 9000, costPrice: 3111, price: 3333 }], totalWeight: 9000 });
  await T.oosOffSweep(NOW);
  const off = rowsOf('oosOff'), offTo = toSet(off);
  ok(offTo.indexOf('o-sb') >= 0, 'oosOff 自营业务经理真收到解除信号（实 ' + offTo.join(',') + '，防全空假绿）');
  offTo.forEach(id => ok(id === 'o-sb', 'oosOff 解除信号只发自营计划的业务经理（出现 ' + id + '）'));
  off.forEach(r => { const sv = seen(JSON.stringify(r)).filter(v => v !== '自营'); ok(!sv.length, 'oosOff 内容不带他家与合计（带：' + sv.join('＋') + '）'); });
  // ④ remind_stock／remind_trend 的页内条（leadStripsFor）：按岗位出，内容只含自营，不带他家与合计；杨晓锋档同样不得出三家合计
  prep();
  let stripN = 0;
  for (const u of S.users.filter(x => x.role === 'boss' || x.role === 'admin')) {
    const r = await T.leadStripsFor(Object.assign({}, u), ['inventory', 'prices'], {});
    const s = JSON.stringify(r); if (r.length) stripN++;
    const sv = seen(s).filter(v => v !== '自营'); ok(!sv.length, 'strip ' + u._openid + '（' + (u.orgUnit || '空') + '）页内条不带他家与合计（带：' + sv.join('＋') + '）');
  }
  ok(stripN > 0, 'strip 夹具有效：至少一位领导真出页内条（实 ' + stripN + ' 人）');
  finish('d7362');
})();
