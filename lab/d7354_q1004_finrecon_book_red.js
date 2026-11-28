// -*- coding: utf-8 -*-
// d7354 · 问1004-39 finrecon（财务对账单，按单导出）账本隔离：export/index.js:2373-2375（预取）、:2401（CSNM 集采四岗拒）、:2417（有单位范围的 boss 拒）、:2425-2446（逐单归属：boss 单位范围／sales 名下／集采货主）、:2776-2851 分支（finReconRows，FIFO 逐批进价）
//   哨兵：自营 1111.111、集采 7777.777、本部 8888.888 吨，合计 17777.776 也是哨兵；记号 ZZS／ZZJ／ZZH、规格、车牌同判；每家各有一张已开结算单的出库单 oZZS／oZZJ／oZZH
//   做法：十九个身份 × 三张出库单各导一次（共 57 次）
//   断言：A 导出成功的，整串只含该单所属账本的标记（FIFO 取批不许串入他家入库批、不得含合计）；B 贸易领导、空单位老领导、集采、本部各岗：别家的单一律拒（本家的单可拒可出）；
//        C 客户、闻喜库、未登录：全拒；D 夹具有效：运维三单都导得出且各含本家标记；E 业务经理只许名下单（别家名下的单拒）
//   反证（D7354_MUT，只在 lab 内改读入的源码文本，不落盘）：
//        M1＝撤 :2417（有单位范围的 boss 一律拒）；M2＝撤 sales 名下校验 mineOwn；M3＝撤 boss 单位范围校验 inUnitExt 与集采货主校验；M4＝撤 CSNM（集采四岗拒 finrecon）；M5＝M1＋M3＋M4（领导侧全撤）；M6＝M1～M4 全撤
//   现状＝现绿（41 项）：finrecon 当前守住。有单位范围的 boss（贸易领导、集采领导、本部领导）与空单位老领导走 :2417 等被拒；业务经理只认名下单；集采四岗被 CSNM 拒；整串不含他家标记与合计。
//   反证结果：M2（撤 sales 名下校验）转红 6 项；M5（领导侧三道全撤）转红 4 项；M6（全撤）转红 10 项；M1、M3、M4 单撤仍绿（:2417、单位范围校验、CSNM 三道互为后备，不算转红）。
//   没验到：lab 里 jszip 为桩，xlsx 冻结窗格没写成，只影响版式；dailyExportMail 里 finReconRows 的镜像不在本演练内；FIFO 取批读的是全库入库批，演练里每家只一张入库批加垫底批，没造「他家批价格撞同价」的情形。
'use strict';
const MUT = Number(process.env.D7354_MUT || 0);
const EXI = 'cloudfunctions/export/index.js';
const M1 = [EXI, "if (type === 'finrecon' && _role === 'boss' && unitScopeOf(_u.data[0])) return", "if (false) return"];
const M2 = [EXI, "if (!mineOwn) return", "if (false) return"];
const M3a = [EXI, "if (!inUnitExt(unitScopeOf(_u.data[0]), rU.data)) return", "if (false) return"];
const M3b = [EXI, "String(rCs.data.stockOwner || '') !== String(_u.data[0].orgUnit)", "false"];
const M4 = [EXI, "if (CSNM && ['settle', 'finrecon',", "if (false && CSNM && ['settle', 'finrecon',"];
const C = require('./d7351_q1004_39_common');
C.installMut({ 1: [M1], 2: [M2], 3: [M3a, M3b], 4: [M4], 5: [M1, M3a, M3b, M4], 6: [M1, M2, M3a, M3b, M4] }, MUT);
const { L, S, as, J, H, SENT, NM, seed: seed0, seen, xlsxStr, ok, finish, bjToday } = C;
const SDK = require('wx-server-sdk');
const api = L.load('cloudfunctions/api/index.js'), ex = L.load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF].filter(Boolean) }), ai = L.load('cloudfunctions/ai/index.js');
SDK.__interCall({ api, export: ex, ai });
function seed() { seed0(); S.users.push({ _id: 'u-wx', _openid: 'o-wx', name: '人wx', role: 'wenxi', status: 'active', phoneVerified: true }); }
const ORD = [['oZZS', ''], ['oZZJ', J], ['oZZH', H]];
const OWN = { 'o-bb': '', 'o-e0': '', 'o-sb': '', 'o-pb': '', 'o-kb': '', 'o-sj': J, 'o-pj': J, 'o-kj': J, 'o-bj': J, 'o-sh': H, 'o-ph': H, 'o-kh': H, 'o-bh': H };
const NMO = { 'o-bb': '贸易领导', 'o-e0': '空单位老领导', 'o-sb': '自营业务经理', 'o-pb': '自营物采', 'o-kb': '自营库管', 'o-sj': '集采业务经理', 'o-pj': '集采物采', 'o-kj': '集采库管', 'o-bj': '集采领导', 'o-sh': '本部业务经理', 'o-ph': '本部物采', 'o-kh': '本部库管', 'o-bh': '本部领导', 'o-yx': '杨晓锋档', 'o-gl': '公司领导', 'o-a': '运维', 'o-g': '客户', 'o-wx': '闻喜库', 'o-nobody': '未登录' };
async function go(oid, orderId) { as(oid); try { return await ex.main({ type: 'finrecon', orderId }); } catch (e) { return { ok: false, thrown: String(e.message) }; } }
(async () => {
  console.log('\n【d7354】问1004-39 finrecon 账本隔离' + (MUT ? '（反证 M' + MUT + '）' : ''));
  seed();
  const R = {};
  for (const oid of Object.keys(NMO)) { R[oid] = {}; for (const [id] of ORD) { const r = await go(oid, id); R[oid][id] = { r, t: r && r.ok ? xlsxStr(r) : '' }; } }
  for (const oid of Object.keys(NMO)) {
    const nm = NMO[oid];
    // A 成功的整串只含该单所属账本
    const bad = [];
    for (const [id, fam] of ORD) { const x = R[oid][id]; if (!x.r || !x.r.ok) continue; const s = seen(x.t).filter(v => v !== NM[fam]); if (s.length) bad.push(id + '→' + s.join('＋')); }
    ok(!bad.length, nm + ' 导出的整串只含该单所属账本、无合计（漏：' + bad.join('、') + '）');
    // B 有本家归属的低权者：别家的单一律拒
    if (oid in OWN) {
      const leak = ORD.filter(([id, fam]) => fam !== OWN[oid] && R[oid][id].r && R[oid][id].r.ok).map(([id]) => id);
      ok(!leak.length, nm + ' 别家的单须拒（放行：' + leak.join('、') + '）');
    }
    // E 业务经理只许名下单
    if (/业务经理/.test(nm)) { const leak = ORD.filter(([id]) => id !== 'o' + 'ZZ' + (OWN[oid] === '' ? 'S' : OWN[oid] === J ? 'J' : 'H') && R[oid][id].r && R[oid][id].r.ok).map(([id]) => id); ok(!leak.length, nm + ' 只许名下单、别人名下的拒（放行：' + leak.join('、') + '）'); }
    // C 客户、闻喜库、未登录全拒
    if (['o-g', 'o-wx', 'o-nobody'].indexOf(oid) >= 0) ok(ORD.every(([id]) => !(R[oid][id].r && R[oid][id].r.ok)), nm + ' 三张单全拒');
  }
  // D 夹具有效
  for (const [id, fam] of ORD) { const x = R['o-a'][id]; ok(x.r && x.r.ok && seen(x.t).indexOf(NM[fam]) >= 0, 'D 夹具有效：运维导 ' + id + ' 成功且含本家标记（出' + JSON.stringify(seen(x.t)) + '；' + String((x.r && (x.r.msg || x.r.thrown)) || '').slice(0, 20) + '）'); }
  finish('d7354');
})();
