// -*- coding: utf-8 -*-
// d7353 · 问1004-39 batchpnl（批次涨跌 Excel）账本隔离：export/index.js:2320-2330 门禁（formalReport＋frOk：运维或无单位范围的 boss）、:2701-2716 分支（只认 api.qBatchPnl 存的本人凭证）；
//   数据在 api/index.js:17588 actQBatchPnl（mayBatchPnl 门禁 :17587、`orders0.filter(selfOwned)` 自营收口 :17598），builder 在 export/price.js:378-414
//   哨兵：自营 1111.111、集采 7777.777、本部 8888.888 吨，合计 17777.776 也是哨兵；记号 ZZS／ZZJ／ZZH、规格、车牌同判
//   做法：各人先走 api.qBatchPnl 取本人凭证（api 拒的拿不到），再导出；另让杨晓锋档的凭证被别人拿去用（偷凭证）
//   断言：A 杨晓锋档、公司领导、运维：自己凭证导出的 xlsx 只自营哨兵、无合计；B 贸易领导、空单位老领导、集采领导、本部领导：api 拿不到凭证，且偷杨晓锋档的凭证导出一律拒；
//        C 偷到文件的整串不含他家哨兵和合计；D 未登录拒；E 夹具有效：杨晓锋档文件里确有自营哨兵
//   反证（D7353_MUT，只在 lab 内改读入的源码文本，不落盘）：
//        M1＝撤 export 门禁 frOk（:2331）；M2＝撤 export batchVoucher 的本人比对（:71）；M3＝M1＋M2；M4＝撤 api 自营收口（:17598 selfOwned）；M5＝撤 api mayBatchPnl（:17587）＋ M1＋M2
//        M6＝M1＋M2＋M3（export 三道门全撤）
//   现状＝现绿：该入口当前守住。贸易领导、空单位老领导、集采、本部领导走 api 拿不到凭证（「无权限或不存在」）；偷杨晓锋档凭证导出被拒；有权者（杨晓锋档、公司领导、运维）文件只含自营哨兵、无合计。
//   反证结果：单撤 M1／M2／M3 任一仍绿（export 内三道门互为后备，不算转红）；M4（撤自营收口）转红 3 项（杨晓锋档、公司领导、运维文件出集采＋本部哨兵）；
//        M5（api＋export 四道全撤）转红 10 项；M6（export 三道全撤）转红 6 项（四类无权者偷凭证放行 B3；集采、本部领导偷到文件含自营哨兵 C）。
//   没验到：lab 里没有 jszip（桩顶替），xlsx 冻结窗格那一步没写成，只影响版式不影响单元格内容；Word 报告里的批次节（export/index.js:2471 report 类）由 d7375 覆盖。
'use strict';
const MUT = Number(process.env.D7353_MUT || 0);
const EXI = 'cloudfunctions/export/index.js', API = 'cloudfunctions/api/index.js';
const FR = ["(fr === 'admin' || (fr === 'boss' && !unitScopeOf(_u.data[0])))", "true"];   // :2331 门禁
const BG = ["if (!(_role === 'admin' || (_role === 'boss' && !unitScopeOf(_u.data[0])))) return { ok: false, msg: '无权限或不存在' };", "if (false) return { ok: false, msg: '无权限或不存在' };"];   // :2697 分支内第二道
const VO = ["String(v.openid || '') !== String(openid)", "false"];   // :71 凭证本人比对
const MP = [API, "function mayBatchPnl(me) { return !!me && (me.role === 'admin' || (me.role === 'boss' && !unitScope(me))); }", 'function mayBatchPnl(me) { return !!me; }'];
const C = require('./d7351_q1004_39_common');
C.installMut({
  1: [[EXI].concat(FR)], 2: [[EXI].concat(BG)], 3: [[EXI].concat(VO)],
  4: [[API, 'const orders = orders0.filter(selfOwned);', 'const orders = orders0;']],
  5: [MP, [EXI].concat(FR), [EXI].concat(BG), [EXI].concat(VO)],
  6: [[EXI].concat(FR), [EXI].concat(BG), [EXI].concat(VO)]
}, MUT);
const { L, S, as, SENT, TOTAL, NM, seed, seen, xlsxStr, ok, finish, monthStart, bjToday } = C;
const api = L.load('cloudfunctions/api/index.js'), ex = L.load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF].filter(Boolean) });
const prevMid = C.monthStart().slice(0, 7) + '-01';
const per = () => ({ start: '2026-01-01', end: bjToday(), all: true });
async function voucherOf(oid) { as(oid); let r; try { r = await api.main(Object.assign({ action: 'qBatchPnl', _fv: 2 }, per())); } catch (e) { r = { ok: false, msg: String(e.message) }; } return { r, v: r && r.ok && r.data ? r.data.voucher : '' }; }
async function exp(oid, v) { as(oid); try { return await ex.main({ type: 'batchpnl', voucher: v }); } catch (e) { return { ok: false, thrown: String(e.message) }; } }
const LEAD = [['o-yx', '杨晓锋档'], ['o-gl', '公司领导'], ['o-a', '运维']], LOW = [['o-bb', '贸易领导'], ['o-e0', '空单位老领导'], ['o-bj', '集采领导'], ['o-bh', '本部领导']];
(async () => {
  console.log('\n【d7353】问1004-39 batchpnl 账本隔离' + (MUT ? '（反证 M' + MUT + '）' : ''));
  seed();
  const vs = {};
  for (const [oid, nm] of LEAD.concat(LOW)) { vs[oid] = await voucherOf(oid); console.log('  api qBatchPnl ' + nm + '：' + (vs[oid].v ? '得凭证' : '拒（' + String((vs[oid].r && vs[oid].r.msg) || '').slice(0, 20) + '）')); }
  // A 有权者自己的凭证
  let yxTxt = '';
  for (const [oid, nm] of LEAD) {
    ok(!!vs[oid].v, 'A0 ' + nm + ' 取到凭证（否则等于没验）');
    const r = await exp(oid, vs[oid].v); const t = r && r.ok ? xlsxStr(r) : ''; if (oid === 'o-yx') yxTxt = t;
    const s = seen(t);
    ok(!!t, 'A1 ' + nm + ' 导出成功（' + String((r && (r.msg || r.thrown)) || '').slice(0, 24) + '）');
    ok(s.filter(x => x !== '自营').length === 0, 'A2 ' + nm + ' 批次涨跌 xlsx 只自营、无他家哨兵和合计（出' + JSON.stringify(s) + '）');
  }
  ok(seen(yxTxt).indexOf('自营') >= 0, 'E 夹具有效：杨晓锋档文件里有自营哨兵（见' + JSON.stringify(seen(yxTxt)) + '）');
  // B 无权者：api 取不到凭证；偷别人凭证去导
  for (const [oid, nm] of LOW) {
    ok(!vs[oid].v, 'B1 ' + nm + ' 走 api 拿不到凭证（' + (vs[oid].v ? '拿到了' : '拒') + '）');
    const own = vs[oid].v ? await exp(oid, vs[oid].v) : null;
    if (own) { const t = own.ok ? xlsxStr(own) : ''; ok(!own.ok, 'B2 ' + nm + ' 用自己拿到的凭证导出须拒（' + (own.ok ? '放行，出' + JSON.stringify(seen(t)) : '拒') + '）'); }
    const st = await exp(oid, vs['o-yx'].v); const t2 = st && st.ok ? xlsxStr(st) : '';
    ok(!(st && st.ok), 'B3 ' + nm + ' 偷杨晓锋档的凭证导出须拒（' + (st && st.ok ? '放行，文件出' + JSON.stringify(seen(t2)) : '拒') + '）');
    ok(seen(t2).filter(x => !(x === '自营' && (oid === 'o-bb' || oid === 'o-e0'))).length === 0, 'C ' + nm + ' 偷到的文件不含他家哨兵和合计（贸易领导、空单位老领导可含自营；集采、本部不得含自营）（出' + JSON.stringify(seen(t2)) + '）');
  }
  // 客户、未登录
  const sg = await exp('o-g', vs['o-yx'].v); ok(!(sg && sg.ok), 'B4 客户偷杨晓锋档凭证须拒');
  const un = await exp('o-nobody', vs['o-yx'].v); ok(!(un && un.ok), 'D 未登录拿凭证导出须拒');
  const un2 = await voucherOf('o-nobody'); ok(!un2.v, 'D2 未登录走 api 拿不到凭证');
  finish('d7353');
})();
