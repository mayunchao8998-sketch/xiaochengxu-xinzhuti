// -*- coding: utf-8 -*-
'use strict';
// d7363 问1004-39：其余发送点（会签、知会、库管、计划批复、认领池、超时提醒）收件人与发送参数不带他账。只录红不修。
// 取法：vm 载入 api/index.js 取 9 个生成器 + notify；notify 经桩截 subscribeMessage.send 参数，不真发。
// 三账哨兵：自营 1111.111／集采 7777.777／本部 8888.888／合计 17777.776（样本沿用 d7351 公共件）。
// 口径：库管矩阵（问1018）贸易库管见自营+本部不见集采；运维全看不计红；杨晓锋三账分看；其他公司领导、空单位老领导只见自营。
// 现红（22 项）：
//   1. keeperAudience（api/index.js:12143）不分账：集采库管 kj、本部库管 kh 收自营单通知；贸易库管 kb、kh 收集采单通知；kj 收本部单通知。
//   2. planApprovedAudience（:9820）库管部分同样不分账，通知带他账单号与客户名。
//   3. odAudience('keeper')（:12155）同 1；odAudience('purchase') 物采不分账：pb/pj/ph 互收他账待结算超时提醒。
//   4. 发送参数层：上述收件人收到的标题、单号里带他账标记（哨兵位置：notify 的 orderCode/title 参数）。
//   绿：planSigners、bossSigners、informSigners、poolSales 各账收件人干净。
// 反证（D7363_MUT=n）：1 planSigners planSeeOk 撤；2 bossSigners 过滤撤；3 informSigners 过滤撤；4 poolSales 过滤撤；5 全撤。均比基线 22 更红，见回执。
// 杨晓锋正对照：本件把 o-yx 计入领导三账允许集；合计不适用（通知无合计字段）。
// 没验到：约 74 个业务触发点未逐一驱动，只测生成器与 notify 参数；aitrade/notify.js defaultSend、邮件由 d7355 管；真机订阅消息未发。
const MUT = process.env.D7363_MUT || '';
const API = 'cloudfunctions/api/index.js';
const B1 = [API, 'PS.planSeeOk(u, un, plan); });\n  if (list.length) return list.map', 'true; });\n  if (list.length) return list.map'];
const B2 = [API, 'const top = bookU ? all.filter(u => bookReviewerOk(u, unit)) : all.filter(u => OU.isFullUnit(u.orgUnit));', 'const top = all;'];
const B3 = [API, "(OU.isConsignUnit(unit) ? bookReviewerOk(u, unit) : OU.isFullUnit(u.orgUnit)); });", "true; });"];
const B4 = [API, "return u ? all.filter(function (x) { return x.orgUnit === u; }) : all;", "return all;"];
const C = require('./d7351_q1004_39_common');
C.installMut({ 1: [B1], 2: [B2], 3: [B3], 4: [B4], 5: [B1, B2, B3, B4] }, MUT);
const fs = require('fs'), path = require('path'), vm = require('vm'), Module = require('module');
const { setClock } = require('./fixclock');
const { S, H, J, TOK, SPEC, NM, seed, seen, ok, finish } = C;
process.env.NOTICE_APPID = 'wx6522e339a13645ea';   // 源码里的订阅模板表键（公开常量），让 sendOneNotice 走到 subscribeMessage.send；桩只记参数不真发
const stub = require('wx-server-sdk');
function loadInner() {
  const file = path.join(__dirname, '..', API);
  const src = fs.readFileSync(file, 'utf8') + '\n;module.exports.__T = { planSigners: planSigners, bossSigners: bossSigners, informSigners: informSigners, keeperAudience: keeperAudience, planApprovedAudience: planApprovedAudience, poolSales: poolSales, odAudience: odAudience, notify: notify };\n';
  const m = new Module(file, null); m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file)).concat([__dirname + '/node_modules', __dirname + '/vendor/node_modules']);
  const req = id => { if (id === 'wx-server-sdk') return stub; try { return m.require(id); } catch (e) { if (/^[a-z@]/.test(id)) return {}; throw e; } };
  req.resolve = id => Module._resolveFilename(id, m);
  vm.runInThisContext(Module.wrap(src), { filename: file }).call(m.exports, m.exports, req, m, file, path.dirname(file));
  return m.exports;
}
const NOW = Date.parse('2026-11-13T10:00:00+08:00');
const FAMS = ['', J, H];
const UNIT = { '': '贸易分公司', [J]: J, [H]: H };
// 各账单据允许的收件人（运维全看只记不计红）
const LEAD = { '': ['o-bb', 'o-yx', 'o-gl', 'o-e0'], [J]: ['o-bj', 'o-gl'], [H]: ['o-bh', 'o-gl', 'o-yx'] };   // 审批人／知会人，同 bookReviewerOk、planSeeOk 既有口径（同 d7143）
const KEEP = { '': ['o-kb'], [J]: ['o-kj'], [H]: ['o-kb', 'o-kh'] };                                           // 库管矩阵（问1018）：贸易库管见自营＋本部、不见集采
const SALE = { '': ['o-sb'], [J]: ['o-sj'], [H]: ['o-sh'] }, PURC = { '': ['o-pb'], [J]: ['o-pj'], [H]: ['o-ph'] };
// 每个收件人能看的账（内容判据）：领导三家可看（杨晓锋须分账不出合计，合计一律红）
const SEES = { 'o-bb': ['自营'], 'o-e0': ['自营'], 'o-pb': ['自营'], 'o-sb': ['自营'], 'o-kb': ['自营', '本部'], 'o-gl': ['自营', '集采', '本部'], 'o-yx': ['自营', '集采', '本部'], 'o-bj': ['集采'], 'o-kj': ['集采'], 'o-sj': ['集采'], 'o-pj': ['集采'], 'o-bh': ['本部'], 'o-kh': ['本部'], 'o-sh': ['本部'], 'o-ph': ['本部'], 'o-a': ['自营', '集采', '本部'] };
function prep() {
  seed();
  S.plans = FAMS.map(ow => { const t = TOK[ow], p = { _id: 'p' + t, schemeCode: 'PL' + t, status: 'pending', rev: 1, orgUnit: UNIT[ow], customerName: 'CU' + t, salesOpenid: SALE[ow][0], _openid: SALE[ow][0], rows: [{ spec: SPEC[ow], weight: 20 }], createTime: new Date(NOW).toISOString() }; if (ow) p.stockOwner = ow; return p; });
  S.notices = []; S.requests = []; S.reqResults = []; S.counters = []; S.oplogs = []; S.aiconfig = [];
  stub.__clearSent();
}
const ids = rs => Array.from(new Set((rs || []).map(x => String(x.openid)))).sort();
(async () => {
  console.log('\n【d7363】问1004-39 其余发送点的收件人、内容、跳转不带他账' + (MUT ? '（反证 M' + MUT + '）' : ''));
  setClock(new Date(NOW).toISOString());
  const api = loadInner(), T = api.__T;
  prep();
  const planOf = ow => S.plans.find(p => p._id === 'p' + TOK[ow]);
  const ordOf = ow => ({ _id: 'o' + TOK[ow], code: 'CK' + TOK[ow], mode: 'out', orgUnit: UNIT[ow], stockOwner: ow || undefined, salesOpenid: SALE[ow][0] });
  // 生成器表：名称、取收件人、该账允许的人
  const GEN = [
    ['planSigners（api/index.js:1538，计划类会签）', async ow => await T.planSigners('', planOf(ow)), ow => LEAD[ow]],
    ['bossSigners（:1576，申请／超时升级会签）', async ow => await T.bossSigners('', UNIT[ow]), ow => LEAD[ow]],
    ['informSigners(unit)（:1607，事后知会）', async ow => await T.informSigners(ow ? UNIT[ow] : undefined), ow => LEAD[ow]],
    ['planApprovedAudience（:9820，计划批了／驳回／出库通知）', async ow => await T.planApprovedAudience(planOf(ow)), ow => SALE[ow].concat(KEEP[ow])],
    ['keeperAudience（:12143，8 处：6789、12222、14464、14721、14947、14966、14999、15753 等）', async ow => await T.keeperAudience(ordOf(ow)), ow => KEEP[ow]],
    ['poolSales（:3574，计划认领池）', async ow => await T.poolSales(planOf(ow)), ow => SALE[ow]],
    ['odAudience(keeper)（:12155，超时提醒库管）', async ow => await T.odAudience('keeper', 'order', ordOf(ow)), ow => KEEP[ow]],
    ['odAudience(boss)（超时升级领导）', async ow => await T.odAudience('boss', 'order', ordOf(ow)), ow => LEAD[ow]],
    ['odAudience(purchase)（物采待结算超时）', async ow => await T.odAudience('purchase', 'order', ordOf(ow)), ow => PURC[ow]]
  ];
  const redRows = [];
  for (const g of GEN) {
    for (const ow of FAMS) {
      const got = ids(await g[1](ow)), al = g[2](ow);
      ok(got.some(x => al.indexOf(x) >= 0), g[0] + ' ／' + NM[ow] + ' 单：本账的人真在收件人里（实 ' + got.join(',') + '，防全空假绿）');
      const bad = got.filter(x => al.indexOf(x) < 0 && x !== 'o-a');
      ok(!bad.length, g[0] + ' ／' + NM[ow] + ' 单：收件人不含他账的人（含：' + bad.join(',') + '）');
      if (bad.length) redRows.push(g[0].split('（')[0] + '→' + NM[ow] + '单：' + bad.join(','));
    }
  }
  // 发送参数：把真生成器的收件人交给 notify，截 subscribeMessage.send 的参数（桩只记不发）；每条的标题、单号、跳转页里出现的哨兵必须在收件人能看的账之内
  const JOBS = [['planApprovedAudience', async ow => await T.planApprovedAudience(planOf(ow))], ['keeperAudience', async ow => await T.keeperAudience(ordOf(ow))], ['planSigners', async ow => await T.planSigners('', planOf(ow))]];
  let sendN = 0;
  for (const jb of JOBS) {
    for (const ow of FAMS) {
      stub.__clearSent(); S.notices = [];
      const p = planOf(ow), to = await jb[1](ow);
      await T.notify({ t: 'plan', id: String(p._id), ev: 'lab|' + jb[0] + '|' + ow, round: 'r1' }, to, { orderCode: p.schemeCode, result: '已通过', title: (p.customerName + ' 已通过').slice(0, 20), page: 'pages/detail/index?plan=' + p._id });
      const sent = stub.__sent();
      sendN += sent.length;
      ok(sent.length > 0, jb[0] + ' ／' + NM[ow] + ' 单：notify 真截到发送参数（实 ' + sent.length + ' 条，防全空假绿）');
      sent.forEach(m => {
        const a = m.arg || {}, sv = seen(JSON.stringify(a)), sees = SEES[String(a.touser)] || [];
        const bad = sv.filter(v => sees.indexOf(v) < 0);
        ok(!bad.length, '发送参数 ' + jb[0] + ' ／' + NM[ow] + ' 单 → ' + a.touser + '：标题、单号、跳转页不带他账哨兵（带：' + bad.join('＋') + '）');
      });
    }
  }
  console.log('  ℹ 截到发送参数共 ' + sendN + ' 条；全部调用点个数（grep）：api/index.js 内 notify 52、sendApproveNotice 11（+定义 1）、sendOneNotice 直调 1（13794）、noticeLog 2；物理发送原语 2（api/index.js:1935 sendOneNotice、aitrade/notify.js:208 defaultSend）；邮件 2（dailyExportMail/index.js:366、:414，d7355 已管）；settle、ai、export 云函数无发送');
  finish('d7363');
})();
