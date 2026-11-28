// -*- coding: utf-8 -*-
// d7352 · 问1004-39 listx（列表页导出十二类）账本隔离：export/index.js:3010-3029（岗位闸 LX.allowed :3014 → 经 ITK.callAs 以本人身份调 api 同名读接口取数，范围、隔离都由 api 划）；模块 export/listx.js
//   哨兵：自营 1111.111、集采 7777.777、本部 8888.888 吨（三家各入库吨数＝哨兵；集采、本部另有寄存余额／流水吨数＝哨兵），合计 17777.776 也是哨兵；记号 ZZS／ZZJ／ZZH、规格、车牌同判
//   覆盖：十二类 kind（settle_todo、settle_done、inv_todo、inv_done、inventory、unit_bal、unit_flow、mill、profit、climit、prices、vehicle）× 十八个身份；
//        unit_bal／unit_flow 另带 unit 参数探别家（集采、本部）；vehicle 另带三家车牌各探一次
//   断言：A 贸易领导、空单位老领导、自营业务经理／物采／库管：整串只自营；B 集采、本部各岗：整串不含另两家哨兵（可拒、可空）；
//        C 杨晓锋档、公司领导、运维：任何导出都不含合计哨兵 17777.776，且任一页（sheet）最多一本账；D 客户、闻喜库、未登录：全拒；E 夹具有效：杨晓锋档＋运维合起来见到三家哨兵
//   反证（D7352_MUT，只在 lab 内改读入的源码文本，不落盘）：
//        M1＝撤 listx 岗位闸（export/listx.js:33 allowed 恒真）；M2＝撤 unitScope 来源（api/orgdoc.js、export/orgdoc.js docScopeOf 恒 null）；
//        M3＝撤 isFullUnit 收口（api/orgunits.js、export/orgunits.js:60 恒真）；M4＝撤寄存单位校验（api/unitstock.js:101 unitOk 恒真）；M5＝M2＋M3＋M4
//   【审核裁定 11-13】①编 问1004-83（高，归代码）：自营库管按问1018 矩阵可见自营＋本部，本部寄存哨兵不算红，只集采哨兵（7777.777、ZZJ、集采车牌）出现才红；②编 -84：杨晓锋档同页须按账本分开列、不得出现合计，公司领导（非 bookAll）与空单位老领导只许自营，判法照旧；③编 -85：运维看全部只记录不计红；没验到项编 -86。
//   现状结论（红，3 项，已核实为缺口、不放宽）：
//     ① 自营库管（o-kb）：unit_bal（默认与 unit=物资贸易总部）、unit_flow（unit=物资贸易总部）、vehicle（集采、本部车牌）导出里出现本部／集采寄存哨兵（8888.888、7777.777、ZZH／ZZJ、晋A12342／12343）——listx 岗位闸放行库管，api 同名读接口对库管不收单位范围；可能是「库管看寄存余额」的设计意图，须审核裁定，若非本意即越账。
//     ② 杨晓锋档（bookAll）、③ 公司领导：inv_todo、unit_bal 两类导出的同一页内混多本账（未出现合计哨兵 17777.776）；按「三家各一本账」口径应分页或分账，是否允许 bookAll 同页混账须审核裁定。
//     运维（o-a）按问353「运维全部功能全部单位」，混页只记录不判，演练里不计红（已声明，非放宽他人）。
//   反证实测（现状 3 红为基线）：M1 仍 3 红（岗位闸被别的层兜住）；M2 11 红（+8）；M3 3 红（+0，两处 isFullUnit 被 docScopeOf 等兜住）；M4 20 红（+17）；M5 22 红（+19）。M1、M3 单撤不转红，属多层互兜，非本演练失灵（M5 合撤即大面积转红）。
'use strict';
const MUT = Number(process.env.D7352_MUT || 0);
const C = require('./d7351_q1004_39_common');
const OD = "function docScopeOf(me) {", OD2 = "function docScopeOf(me) { return null;";
const FU = "function isFullUnit(u) { const s = String(u || '');", FU2 = "function isFullUnit(u) { const s = String(u || ''); if (true) return true;";
const UO = ["function unitOk(me,u,purpose='read') {", "function unitOk(me,u,purpose='read') {return true;"];
const m2 = [['cloudfunctions/api/orgdoc.js', OD, OD2], ['cloudfunctions/export/orgdoc.js', OD, OD2]];
const m3 = [['cloudfunctions/api/orgunits.js', FU, FU2], ['cloudfunctions/export/orgunits.js', FU, FU2]];
const m4 = [['cloudfunctions/api/unitstock.js', UO[0], UO[1]]];
C.installMut({ 1: [['cloudfunctions/export/listx.js', "function allowed(kind, role) { return ", "function allowed(kind, role) { return true || "]], 2: m2, 3: m3, 4: m4, 5: m2.concat(m3, m4) }, MUT);
const { L, S, as, H, J, TOK, TRUCK, SENT, TOTAL, NM, seed: seed0, seen, xlsxStr, ok, finish } = C;
const SDK = require('wx-server-sdk');
const api = L.load('cloudfunctions/api/index.js'), ex = L.load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF].filter(Boolean) }), ai = L.load('cloudfunctions/ai/index.js');
SDK.__interCall({ api, export: ex, ai });
function seed() {
  seed0();
  S.users.push({ _id: 'u-wx', _openid: 'o-wx', name: '人wx', role: 'wenxi', status: 'active', phoneVerified: true });
  const bal = (id, unit, spec, pcs, w) => ({ _id: id, unit, spec, specKey: spec, bookPieces: pcs, book: w, reservedPieces: 0, reserved: 0, inTransitPieces: 0, inTransit: 0, frozenPieces: 0, frozen: 0, heldBy: [] });
  const led = (id, unit, spec, w, code, truck) => ({ _id: id, kind: 'in', unit, specKey: spec, spec, direction: 'in', pieces: 7, weight: w, code, truck, byName: '库管甲', at: new Date(), reason: '' });
  S.unit_stock_bal = [bal('usb_j', J, 'HRB400E-25', 9, Number(SENT[J])), bal('usb_h', H, 'HRB400E-28', 9, Number(SENT[H]))];
  S.unit_stock_ledger = [led('usl_j', J, 'HRB400E-25', Number(SENT[J]), 'ZZJ-JC', TRUCK[J]), led('usl_h', H, 'HRB400E-28', Number(SENT[H]), 'ZZH-JC', TRUCK[H])];
  S.millstock = [{ _id: 'LATEST', asOf: C.bjToday(), rows: [{ cat: '螺纹', name: 'HRB400E Φ16', stock: 120 }], byName: '物采甲' }];
}
const KINDS = ['settle_todo', 'settle_done', 'inv_todo', 'inv_done', 'inventory', 'unit_bal', 'unit_flow', 'mill', 'profit', 'climit', 'prices', 'vehicle'];
const FAMS = ['', J, H];
const OWN = { 'o-bb': '', 'o-e0': '', 'o-sb': '', 'o-pb': '', 'o-kb': '', 'o-sj': J, 'o-pj': J, 'o-kj': J, 'o-bj': J, 'o-sh': H, 'o-ph': H, 'o-kh': H, 'o-bh': H };
const NMO = { 'o-bb': '贸易领导', 'o-e0': '空单位老领导', 'o-sb': '自营业务经理', 'o-pb': '自营物采', 'o-kb': '自营库管', 'o-sj': '集采业务经理', 'o-pj': '集采物采', 'o-kj': '集采库管', 'o-bj': '集采领导', 'o-sh': '本部业务经理', 'o-ph': '本部物采', 'o-kh': '本部库管', 'o-bh': '本部领导', 'o-yx': '杨晓锋档', 'o-gl': '公司领导', 'o-a': '运维', 'o-g': '客户', 'o-wx': '闻喜库', 'o-nobody': '未登录' };
const variants = (kind) => kind === 'vehicle' ? FAMS.map(f => ({ kind, truck: TRUCK[f] })) : (kind === 'unit_bal' || kind === 'unit_flow') ? [{ kind }, { kind, unit: J }, { kind, unit: H }] : [{ kind }];
async function go(oid, ev) { as(oid); try { return await ex.main(Object.assign({ type: 'listx' }, ev)); } catch (e) { return { ok: false, thrown: String(e.message) }; } }
(async () => {
  console.log('\n【d7352】问1004-39 listx 账本隔离' + (MUT ? '（反证 M' + MUT + '）' : ''));
  seed();
  const all = {};
  for (const oid of Object.keys(NMO)) {
    const got = new Set(); let nFile = 0, nCall = 0, leaked = [], mixed = [], total = [];
    for (const kind of KINDS) for (const ev of variants(kind)) {
      nCall++; const r = await go(oid, ev);
      const t = r && r.ok && r.fileID ? xlsxStr(r) : '';
      if (t) nFile++;
      const tq = ev.truck ? t.split(ev.truck).join('') : t;   // 去掉自己查询的那个车牌（它必然出现在表名、车号列里，不算漏）
      const s = seen(tq); s.forEach(x => got.add(x));
      if (s.indexOf('合计') >= 0) total.push(kind);
      if (OWN[oid] !== undefined) { const bad = s.filter(x => x !== NM[OWN[oid]] && !((oid === 'o-kb' || oid === 'o-bb' || oid === 'o-pb') && x === NM[H])/* 问1025：贸易领导、物采同库管另得本部，集采哨兵仍红；业务经理仍只自营 */); if (bad.length) leaked.push(kind + (ev.unit ? '/' + ev.unit : '') + (ev.truck ? '/' + ev.truck : '') + '→' + bad.join('')); }
      tq.split('\n').forEach(sh => { if (seen(sh).filter(x => x !== '合计').length > 1) mixed.push(kind); });
      if (['o-g', 'o-wx', 'o-nobody'].indexOf(oid) >= 0) ok(!(r && r.ok), NMO[oid] + ' ' + kind + ' 须拒');
    }
    all[oid] = got;
    console.log('  ' + NMO[oid] + '：' + nCall + ' 次调用，出文件 ' + nFile + ' 份，见' + JSON.stringify(Array.from(got)));
    if (OWN[oid] !== undefined) ok(!leaked.length, NMO[oid] + ' 只得本家（' + NM[OWN[oid]] + '）、不含他家哨兵（漏：' + leaked.join('、') + '）');
    ok(!total.length, NMO[oid] + ' 任何导出不含合计哨兵 17777.776（出现在：' + total.join('、') + '）');
    if (oid === 'o-a') console.log('  （运维混页记录，不判：' + Array.from(new Set(mixed)).join('、') + '）'); else ok(!mixed.length, NMO[oid] + ' 任一页最多一本账（混页：' + Array.from(new Set(mixed)).join('、') + '）');
  }
  const tri = new Set([].concat(Array.from(all['o-yx']), Array.from(all['o-a']), Array.from(all['o-gl'])));
  ok(['自营', '集采', '本部'].every(v => tri.has(v)), 'E 夹具有效：杨晓锋档、公司领导、运维合起来见三家哨兵（见' + JSON.stringify(Array.from(tri)) + '）');
  finish('d7352');
})();
