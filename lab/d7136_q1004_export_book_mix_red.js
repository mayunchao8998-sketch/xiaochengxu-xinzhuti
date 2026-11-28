// -*- coding: utf-8 -*-
// d7136_red · 问1004 乙12 W5：贸易分公司领导导入库单／到货通知单带出集采、本部；公司领导／杨晓锋档单页混三家并带合计
//   现红＝坐实缺陷：export/index.js:2407（d5603 对贸易领导开放 inbill／arrival）＋ inDocOwnerOk（boss 一律 true，:1070）→ 贸易领导（无 bookAll）拿到三家入库单
//   正确口径：贸易领导只自营；任何导出不得出现三家合计（一页只能一本账）
//   反证：D7136_MUT=1 撤掉 :2407 对贸易领导的开放（拒）→ 贸易领导两条应转绿；公司领导的混页条不受它影响，仍红
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const MUT = Number(process.env.D7136_MUT || 0);

'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const FA = path.join(ROOT, 'cloudfunctions/export/index.js'); const BAK = fs.readFileSync(FA, 'utf8');
process.on('exit', () => { if (MUT) fs.writeFileSync(FA, BAK); });
function swap(a, b) { if (BAK.indexOf(a) < 0) { console.log('撤修锚点没找到'); process.exit(2); } fs.writeFileSync(FA, BAK.replace(a, b)); }
const BC = "const BOOKCAN = _role === 'admin' || (_role === 'boss' && (String(_uD.orgUnit || '') === require('./orgunits.js').TOP_UNIT || _uD.bookAll === true));";
const MASK = "ADMIN_BOOKS = ADMIN_BOOKS.filter(function (bk) { return bk !== '集采分公司'; });";
// M2：拆掉遮住 BOOKCAN 的那一层（ADMIN_BOOKS 过滤集采），再把 BOOKCAN 放开给所有领导 → 贸易领导必须因 BOOKCAN 单独转红
// M3：只拆遮挡层、BOOKCAN 不动 → 必须仍绿（证明 BOOKCAN 自己守得住）
if (MUT === 2) { if (BAK.indexOf(BC) < 0 || BAK.indexOf(MASK) < 0) { console.log('撤修锚点没找到'); process.exit(2); } fs.writeFileSync(FA, BAK.replace(BC, "const BOOKCAN = _role === 'admin' || _role === 'boss';").replace(MASK, '')); }
if (MUT === 3) { if (BAK.indexOf(MASK) < 0) { console.log('撤修锚点没找到'); process.exit(2); } fs.writeFileSync(FA, BAK.replace(MASK, '')); }
if (MUT === 1) swap("|| (_r4 === 'boss' && unitScopeOf(_u.data[0]) === '贸易分公司' && !CSU && ['inbill', 'arrival'].indexOf(type) >= 0)", "");
const Q = require('./q452_fixture');
const { L, S, as, H, J, reset, TOK, SPEC, TRUCK } = Q;
const XLSX = require('xlsx-js-style');
const files = {};
L.stub.uploadFile = async o => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const mod = L.load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF].filter(Boolean) });
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
function seed() {
  reset();
  S.users.push(U('yx', 'boss', { orgUnit: '贸易分公司', bookAll: true, planUnits: ['物资贸易总部'] }), U('gl', 'boss', { orgUnit: '公司领导' }), U('e0', 'boss', { orgUnit: '' }), U('g', 'guest', { orgUnit: '' }));
  S.orders.forEach(o => { if (o.mode === 'out') { o.saleSettleStatus = 'settled'; o.saleCode = 'SC' + o.code; o.payStatus = 'unpaid'; o.items.forEach(it => { it.salePrice = 3555; it.saleAmount = 3555 * it.weight; }); o.carMedia = { x: { tracks: ['cloud://env.bkt/track/a.jpg'] } }; } });
  S.exports = []; S.binder_marks = []; S.millstock = []; S.ar_entries = []; S.ar_follow = [];
  S.switches = [{ _id: 'formalReport', open: true }];
}
const sheetsOf = r => { const wb = XLSX.read(files[String(r.fileID).replace('cloud://lab/', '')], { type: 'buffer' }); return wb.SheetNames.map(n => n + JSON.stringify(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' }))); };
const FAMS = ['', J, H], NM = { '': '自', [J]: '集', [H]: '本' };
const seenIn = t => FAMS.filter(o => t.indexOf(TOK[o]) >= 0 || t.indexOf(SPEC[o]) >= 0 || t.indexOf(TRUCK[o]) >= 0).map(o => NM[o]).join('');
const MK = { flow: { type: 'flow' }, ledger: { type: 'ledger' }, sfc: { type: 'sfc' }, binder: { type: 'binder', ym: '2026-10' }, inbill: { type: 'inbill' }, arrival: { type: 'arrival' }, pickup: { type: 'pickup' }, unitrecon: { type: 'unitrecon' }, ar_J: { type: 'ar', kind: 'ledger', ownerUnit: J }, ar_H: { type: 'ar', kind: 'ledger', ownerUnit: H } };
async function run(oid, t) { seed(); as(oid); let r; try { r = await mod.main(Object.assign({ start: '2026-10-01', end: '2026-10-31' }, MK[t])); } catch (e) { r = { thrown: e.message }; } return r; }
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('  ✗ ' + m); } }
function finish(n) { console.log(fail ? '❌ ' + n + ' 有 ' + fail + ' 处不对（共 ' + (pass + fail) + ' 项）' : '✅ ' + n + ' 全部通过（' + pass + ' 项）'); process.exit(fail ? 1 : 0); }

(async () => {
  console.log('\n【d7136_red】问1004 导出入库单／到货通知单账本隔离' + (MUT ? '（反证 M' + MUT + '）' : ''));
  for (const t of ['inbill', 'arrival']) {
    const r = await run('o-bb', t); const s = r && r.ok && r.fileID ? seenIn(sheetsOf(r).join('\n')) : '';
    ok(s === '自本', '贸易领导 ' + t + ' 只出自营＋本部、不带集采（问1025；出[' + s + ']）');
  }
  // 任何导出不得三家合计：公司领导／杨晓锋档每一页最多一本账
  for (const [oid, nm] of [['o-gl', '公司领导'], ['o-yx', '杨晓锋档']]) for (const t of ['pickup', 'inbill', 'arrival', 'binder']) {
    const r = await run(oid, t); if (!(r && r.ok && r.fileID)) continue;
    const bad = sheetsOf(r).filter(sh => seenIn(sh).length > 1);
    ok(!bad.length, nm + ' ' + t + ' 每页只一本账（混页 ' + bad.map(sh => seenIn(sh)).join('、') + '）');
  }
  finish('d7136_red');
})();
