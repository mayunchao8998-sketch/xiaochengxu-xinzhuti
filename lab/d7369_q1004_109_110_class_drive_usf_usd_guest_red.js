// -*- coding: utf-8 -*-
'use strict';
// d7369 问1004-109／110：①每类通知收件人至少一条端到端驱动（深造数：盖章单、客户存货状态机）；②usf／usd 落地页、cs 客户（guest）岗落他账单号。只录红不修。
//   ①（-109）沿用 d7365 的读文件钩子（notify／sendApproveNotice 入口记发生行号、收件人、参数），真调 api.main，三账各一遍：
//     planSigners        confirmPlan（客户确认计划）            收件人只许本账领导
//     planApprovedAudience reviewPlan 通过（通知业务＋库管）      收件人只许本账业务、本账库管；库管类不带金额
//     keeperAudience     actCannotFixSales（补不了→通知库管）     收件人只许本账库管；不带金额
//     keeperAudience     reviewCustStock 通过（客户存货状态机）   收件人只许自营库管（客户存货只有自营）；不带金额
//     custNoticeTo       reviewCustStock 驳回                    只通知提交客户
//     custChangeReq      applyCustChange 改数量（走领导）         只许本账领导
//     poolSales／业务本人 keeperConfirmBill（盖章单）              只许本账业务；不带金额
//     bossSigners        applyOrgProfile                         只许本账领导
//     断言：收件人在本账允许集内（运维不计）；本账有人真收到；标题、单号、页面哨兵 ⊆ 收件人可见账；库管类参数不带金额（哨兵价、「金额」「¥」）。
//     闻喜库分支（actApplyRetake、actUploadCustStockWenxi 等 role=wenxi 入口）已记 -108，冻结，本件不驱动不计红。
//     未驱动（造数过深或另有事件）：informSigners 的 reqVerifyDecide、odAudience 的 overdueSweep，见回执，不假称覆盖。
//   ②（-110）resolveBiz：usf（更正）、usd（差异）各三账各一张，各岗×各账期望矩阵；cs 客户（guest）岗持他公司、他账单号（cs／plan／order／settle／request／us／usf／usd）必须无权、不泄露。
//   反证（D7369_MUT=n）：1 撤 planSigners planSeeOk；2 撤 bossSigners 过滤；3 usf／usd 读闸恒真；4 cs 撤 guest 公司隔离（coDocOk）。
//   现状：基线 17 红，全是库管类收件人不分账（-100 同源）：reviewPlan 通过 @10709 八项（通知本账业务＋三账库管）、actCannotFixSales @14464 八项、reviewCustStock 通过 @13968 一项（自营客户存货通知到集采、本部库管）。落地页 usf／usd／guest 全绿；库管类无金额全绿。反证 M1 28 红、M2 18 红、M3 68 红、M4 22 红，均多于基线。
const MUT = process.env.D7369_MUT || '';
const R = require('./d7365_q101_rec');
const API = R.API;
R.installRec();
R.installMut({
  1: [[API, 'PS.planSeeOk(u, un, plan); });\n  if (list.length) return list.map', 'true; });\n  if (list.length) return list.map']],
  2: [[API, 'const top = bookU ? all.filter(u => bookReviewerOk(u, unit)) : all.filter(u => OU.isFullUnit(u.orgUnit));', 'const top = all;'], [API, "(OU.isConsignUnit(unit) ? bookReviewerOk(u, unit) : OU.isFullUnit(u.orgUnit)); });", 'true; });']],
  4: [[API, "if (me.role === 'guest' && !coDocOk(me, j, 'customerOpenid')) return false;", '']]
}, MUT === '3' ? '' : MUT);
if (MUT === '3') {   // unitstock.js 是 require 进来的：内存里编译后放进 require 缓存（不写盘）
  const path = require('path'), fs = require('fs'), Module = require('module');
  const file = path.join(__dirname, '..', 'cloudfunctions/api/unitstock.js'), src = fs.readFileSync(file, 'utf8');
  const a = "return ['boss','keeper','admin'].includes(me.role)&&unitOk(me,x.unit);";
  const b = "&&unitOk(me,x.unit)&&(me.role!=='keeper'||own(me,x.proposedBy));";
  if (src.indexOf(a) < 0 || src.indexOf(b) < 0) { console.log('撤修锚点没找到'); process.exit(3); }
  const m = new Module(file, null); m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file));
  m._compile(src.split(a).join('return true;').split(b).join(';'), file); m.loaded = true; require.cache[file] = m;
}
const { L, S, as, J, H, TOK, NM, seed, seen, ok, finish, REC, LEAD, KEEP, SALE, SEES, Q } = R;
const api = L.load(API);
const T = '贸易分公司';
const FAMS = ['', J, H];
const SA = { '': 'o-sb', [J]: 'o-sj', [H]: 'o-sh' }, BO = { '': 'o-bb', [J]: 'o-bj', [H]: 'o-bh' }, KE = { '': 'o-kb', [J]: 'o-kj', [H]: 'o-kh' };
const A = '山西测试甲钢铁有限公司', B = '山西测试乙商贸有限公司';
const MONEY = /3555|3111|3333|1111\.111|7777\.777|8888\.888|17777\.776|金额|¥|元\/吨/;
const fixPlans = () => S.plans.forEach(p => { p.mode = 'direct'; p.rows = [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 1, quotePrice: 3555, pieces: 0, unitPrice: 3555, price: 3555, costPrice: 3111 }]; p.totalWeight = 1; p.projectName = '项目' + p.schemeCode; p.address = '山西省太原市'; p.channel = 'external'; p.payMode = 'prepay'; p.payTerm = 'cash'; });
const BILL = () => S.orders.forEach(o => { if (o.mode === 'out') o.warehouseBills = [{ truck: o.truck, at: new Date(), rows: [{ spec: o.items[0].spec, weight: 4 }] }]; });
const CJ = (id, st, x) => Object.assign({ _id: id, code: 'KH-' + id, customerOpenid: 'o-g1', companyKey: A, company: A, orgUnit: T, direction: 'in', status: st, truck: '晋测·A0001', rows: [{ spec: 'Φ20×12', pieces: 30, weight: 12 }], wenxiBills: [], logs: [], rev: 1, createTime: new Date() }, x || {});
const addG = (id, o, co) => S.users.push({ _id: 'u-' + id, _openid: o, name: '客户' + id, role: 'guest', status: 'active', phoneVerified: true, company: co, companyKey: co, companyRole: 'owner' });
const hit = {};
(async () => {
  console.log('\n【d7369】问1004-109／110 通知分类端到端＋usf／usd／guest 落地页' + (MUT ? '（反证 M' + MUT + '）' : ''));
  // ① 通知
  // 每例：[类, 名, 谁触发, 事件, 造数, 本账允许收件人, 是否库管类（不带金额）, 每账都驱动？]
  const CASES = [
    ['planSigners', 'confirmPlan', ow => SA[ow], ow => ({ action: 'confirmPlan', id: 'p' + TOK[ow], planId: 'p' + TOK[ow], rows: S.plans.find(p => p._id === 'p' + TOK[ow]).rows }), () => { fixPlans(); S.plans.forEach(p => { p.status = 'customer_submitted'; p.payTerm = 'prepay'; p.rows[0].weight = 0.001; p.totalWeight = 0.001; }); }, ow => LEAD[ow], false, FAMS],
    ['planApprovedAudience', 'reviewPlan 通过', ow => BO[ow], ow => ({ action: 'reviewPlan', id: 'p' + TOK[ow], pass: true }), fixPlans, ow => SALE[ow].concat(KEEP[ow]), true, FAMS],
    ['keeperAudience', 'cannotFixSales', ow => SA[ow], ow => ({ action: 'cannotFixSales', id: 'o' + TOK[ow], reason: '补不了' }), () => S.orders.forEach(o => { if (o.mode === 'out') o.salesFix = { status: 'pending', type: 'x' }; }), ow => KEEP[ow], true, FAMS],
    ['keeperAudience(客户存货)', 'reviewCustStock 通过', () => 'o-gl', () => ({ action: 'reviewCustStock', id: 'cs1', pass: true }), () => { addG('g1', 'o-g1', A); S.customer_stock_jobs.push(CJ('cs1', 'pending_approval')); }, () => ['o-kb'], true, ['']],
    ['custNoticeTo', 'reviewCustStock 驳回', () => 'o-gl', () => ({ action: 'reviewCustStock', id: 'cs1', pass: false, note: '数量不对' }), () => { addG('g1', 'o-g1', A); S.customer_stock_jobs.push(CJ('cs1', 'pending_approval')); }, () => ['o-g1'], false, ['']],
    ['custChangeReq', 'applyCustChange 改数量', () => 'o-g1', () => ({ action: 'applyCustChange', id: 'cs2', rows: [{ spec: 'Φ20×12', pieces: 25, weight: 10 }], reason: '少要点' }), () => { addG('g1', 'o-g1', A); S.customer_stock_jobs.push(CJ('cs2', 'keeper_export')); }, () => LEAD[''], false, ['']],
    ['poolSales／业务本人(盖章单)', 'keeperConfirmBill', ow => KE[ow], ow => ({ action: 'keeperConfirmBill', id: 'o' + TOK[ow] }), BILL, ow => SALE[ow], true, FAMS],
    ['bossSigners', 'applyOrgProfile', () => 'o-sb', () => ({ action: 'applyOrgProfile', orgUnit: T }), () => { S.users.find(u => u._openid === 'o-sb').orgUnit = ''; }, () => LEAD[''], false, ['']]
  ];
  let driven = 0;
  for (const [cls, name, who, ev, prep, allow, keeperClass, fams] of CASES) {
    for (const ow of fams) {
      const tag = cls + '／' + name + ' ／' + (fams.length > 1 ? NM[ow] + ' 单' : '自营');
      seed(); prep(ow); REC.length = 0;
      as(who(ow)); let r; try { r = await api.main(ev(ow)); } catch (e) { r = { thrown: String(e && e.message) }; }
      const d = r && r.data !== undefined ? r.data : r;
      ok(d && d.ok !== false && !d.thrown && !d.msg, tag + '：触发成功（实 ' + JSON.stringify(d).slice(0, 80) + '）');
      ok(REC.length > 0, tag + '：真走到了发送入口（防全空假绿）');
      const al = allow(ow);
      let got = false;
      REC.forEach(x => {
        hit[x.line] = cls + '：' + name; driven++;
        const bad = x.to.filter(o => al.indexOf(o) < 0 && o !== 'o-a');
        ok(!bad.length, tag + ' @' + x.line + '：收件人只在本账（含他账：' + bad.join(',') + '）');
        if (x.to.some(o => al.indexOf(o) >= 0)) got = true;
        x.to.forEach(o => {
          const sv = seen(JSON.stringify(x.info)), sees = SEES[o] || [], bd = sv.filter(v => sees.indexOf(v) < 0);
          ok(!bd.length, tag + ' @' + x.line + ' → ' + o + '：标题、单号、页面不带他账哨兵（带 ' + bd.join('＋') + '）');
        });
        if (keeperClass) ok(!MONEY.test(JSON.stringify(x.info) + JSON.stringify(x.b)), tag + ' @' + x.line + '：库管类通知不带金额（命中 ' + ((JSON.stringify(x.info) + JSON.stringify(x.b)).match(MONEY) || [''])[0] + '）');
      });
      ok(got, tag + '：本账的人真在收件人里（防全空假绿；实 ' + REC.map(x => x.to.join(',')).join('｜') + '）');
    }
  }
  console.log('  ℹ 驱动到的发送行号：' + Object.keys(hit).map(k => k + '（' + hit[k] + '）').join('、') + '；共 ' + driven + ' 次发送记录');

  // ② 落地页
  const KEYS = ['ok', 'msg', 'reason', 'currentId', 'parent', 'pending', 'target'];
  const UN = [T, J, H], CN = ['自营', '集采', '本部'];
  const probe = async (who, t, id) => { const r = await Q.call(api, who, { action: 'resolveBiz', bizType: t, bizId: id }); return r && r.data !== undefined ? r.data : r; };
  seed();
  S.unit_stock_fixes = UN.map((u, i) => ({ _id: 'usf_00' + i, code: 'GZ-' + 'SJH'[i], unit: u, orgUnit: u, status: 'proposed', proposedBy: KE[FAMS[i]], proposedIds: [KE[FAMS[i]]], rows: [], logs: [], rev: 1, createTime: new Date() }));
  S.unit_stock_diffs = UN.map((u, i) => ({ _id: 'usd_00' + i, code: 'CY-' + 'SJH'[i], unit: u, orgUnit: u, status: 'review', rows: [], logs: [], rev: 1, createTime: new Date() }));
  const bizOk = (u, kind, i) => {   // 期望：同 unitstock.js readable 的规则、按账
    const sees = SEES[u._openid] || [];
    if (u._openid === 'o-a' || u._openid === 'o-e0') return null;   // 运维全看只记不计；o-e0 无单位领导（unitOk 不过，不属本账）
    if (kind === 'usd' && u._openid === 'o-bb' && u.role === 'boss' && u.orgUnit === '贸易分公司' && UN[i] === H) return true;   // 问1025 贸易两账：贸易领导本部差异单 ok:true（unitstock.js scopeJob 认 authorizedUnits）；集采单仍必须拒
    if (sees.indexOf(CN[i]) < 0) return false;
    if (kind === 'usd') return ['boss', 'keeper', 'admin'].indexOf(u.role) >= 0;
    if (u.role === 'boss') return ['o-gl', 'o-yx'].indexOf(u._openid) >= 0;
    if (u.role === 'keeper') return u._openid === KE[FAMS[i]];
    return false;
  };
  let pos = 0;
  for (const kind of ['usf', 'usd']) {
    for (const u of S.users) {
      for (let i = 0; i < 3; i++) {
        const w = bizOk(u, kind, i); if (w === null) continue;
        const r = await probe(u._openid, kind, kind + '_00' + i), tag = kind + ' ' + CN[i] + '单 ← ' + u._openid + '（' + u.role + '·' + (u.orgUnit || '无') + '）';
        if (w) { if (r && r.ok === true) pos++; else ok(false, tag + '：本账有权者必须 ok:true（防拦多，实 ' + JSON.stringify(r).slice(0, 80) + '）'); }
        else {
          const js = JSON.stringify(r || {});
          ok(r && r.ok === false, tag + '：他账／无权必须 ok:false（实 ok=' + (r && r.ok) + '）');
          ok(!r || !r.currentId, tag + '：无权回包 currentId 必须为空（实 ' + (r && r.currentId) + '）');
          ok(!/GZ-|CY-|usf_00|usd_00/.test(js) && !seen(js).length, tag + '：无权回包不含他账单号、哨兵');
          ok(!Object.keys(r || {}).some(k => KEYS.indexOf(k) < 0), tag + '：无权回包无业务字段（键 ' + Object.keys(r || {}).join(',') + '）');
        }
      }
    }
  }
  ok(pos >= 6, '正向对照：usf／usd 本账有权者真 ok:true ' + pos + ' 次（防全空假绿）');

  // cs 客户（guest）：甲公司客户 o-g1、乙公司客户 o-g2；他公司、他账单号一律无权
  addG('g1', 'o-g1', A); addG('g2', 'o-g2', B);
  S.customer_stock_jobs = [CJ('csA', 'pending_approval'), CJ('csB', 'pending_approval', { customerOpenid: 'o-g2', companyKey: B, company: B }), CJ('csJ', 'pending_approval', { orgUnit: J, customerOpenid: 'o-g2', companyKey: B, company: B })];
  const other = [['cs', 'csB'], ['cs', 'csJ'], ['plan', 'p' + TOK[J]], ['plan', 'p' + TOK[H]], ['order', 'o' + TOK[J]], ['order', 'o' + TOK['']], ['order', 'o' + TOK[H]], ['settle', 'o' + TOK[J]], ['request', 'rq-x'], ['us', 'usj_x'], ['usf', 'usf_001'], ['usd', 'usd_001']];
  S.requests = [{ _id: 'rq-x', type: 'edit', status: 'pending', orgUnit: J, _openid: 'o-sj', orderId: 'o' + TOK[J], reason: '改单', createTime: new Date() }];
  S.unit_stock_jobs = [{ _id: 'usj_x', code: 'DW-RK-J', unit: J, orgUnit: J, direction: 'in', status: 'purchase_check', rows: [], createdBy: 'o-x', rev: 1, logs: [] }];
  for (const [t, id] of other) {
    const r = await probe('o-g1', t, id), js = JSON.stringify(r || {}), tag = 'guest 甲 持他公司／他账 ' + t + ' ' + id;
    ok(r && r.ok === false, tag + '：必须落无权 ok:false（实 ok=' + (r && r.ok) + '）');
    ok(!r || !r.currentId, tag + '：currentId 必须为空（实 ' + (r && r.currentId) + '）');
    ok(!seen(js).length && !/DW-RK|GZ-|CY-|KH-cs|rq-x/.test(js), tag + '：回包不含三家哨兵、他账单号');
    ok(!Object.keys(r || {}).some(k => KEYS.indexOf(k) < 0), tag + '：回包无业务字段（键 ' + Object.keys(r || {}).join(',') + '）');
  }
  const rg = await probe('o-g1', 'cs', 'csA');
  ok(rg && rg.ok === true && rg.currentId === 'csA', 'guest 甲持本公司存货单正向对照：真 ok:true（实 ' + JSON.stringify(rg).slice(0, 80) + '）');
  const rg2 = await probe('o-g2', 'cs', 'csA');
  ok(rg2 && rg2.ok === false && !rg2.currentId, 'guest 乙持甲公司存货单：无权（实 ' + JSON.stringify(rg2).slice(0, 80) + '）');
  finish('d7369');
})();
