// -*- coding: utf-8 -*-
// d7135 · 问1004 乙12 W5：导出各 type 的主体门（取严口径）——现状应绿
//   贸易分公司领导（无 bookAll）：流水、收发存凭证、联单、单位对账、拣货单只出自营；台账、收发存、应收、财务对账一律拒
//   空单位老领导：除流水（空表）外全拒；客户全拒；集采领导拿不到本部应收、本部领导拿不到集采应收
//   反证：D7135_MUT=1 让 export 的 unitScopeOf 不再收口（贸易领导当公司领导）→ 应变红
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const MUT = Number(process.env.D7135_MUT || 0);

'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const FA = path.join(ROOT, 'cloudfunctions/export/index.js'); const BAK = fs.readFileSync(FA, 'utf8');
process.on('exit', () => { if (MUT) fs.writeFileSync(FA, BAK); });
function swap(a, b) { if (BAK.indexOf(a) < 0) { console.log('撤修锚点没找到'); process.exit(2); } fs.writeFileSync(FA, BAK.replace(a, b)); }
if (MUT === 1) swap("return require('./orgdoc.js').docScopeOf(u);   // 2026-11-03", "return null;   // 2026-11-03");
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
  console.log('\n【d7135】问1004 导出主体门' + (MUT ? '（反证 M' + MUT + '）' : ''));
  // 问1025（审核裁定：贸易分公司的人另得本部一本，分页不合计，集采一律不给）：flow／binder／pickup 可带「本部」页，仍绝不带「集采」；单位对账 unitrecon 照旧只自营
  for (const t of ['flow', 'binder', 'pickup']) {
    const r = await run('o-bb', t); const s = r && r.ok && r.fileID ? seenIn(sheetsOf(r).join('\n')) : '';
    ok(!/集/.test(s), '贸易领导 ' + t + ' 不带集采（出[' + s + ']）');
  }
  { const r = await run('o-bb', 'unitrecon'); const s = r && r.ok && r.fileID ? seenIn(sheetsOf(r).join('\n')) : ''; ok(!/[集本]/.test(s), '贸易领导 unitrecon 不带集采、本部（出[' + s + ']）'); }
  { const r = await run('o-bb', 'ar_H'); ok(!!(r && r.ok), '贸易领导 ar 本部 只读可导（问1025；集采 ar_J 仍拒）'); }
  { const r = await run('o-bb', 'ar_J'); ok(!(r && r.ok), '贸易领导 ar_J 拒'); }
  // 问1081-35（10-03 用户原话「贸易分公司的领导，公司领导，可以看到全部成本内容」）：台账、收发存与公司领导同权，原「拒」已被推翻；逐单元格一致由 d5601／d5604 钉
  for (const t of ['ledger', 'sfc']) { const r = await run('o-bb', t); ok(!!(r && r.ok && r.fileID), '贸易领导 ' + t + ' 能出（问1081-35 同公司领导）'); }
  for (const t of Object.keys(MK)) { if (t === 'flow') continue; const r = await run('o-e0', t); ok(!(r && r.ok), '空单位领导 ' + t + ' 拒'); }
  { const r = await run('o-e0', 'flow'); const s = r && r.ok && r.fileID ? seenIn(sheetsOf(r).join('\n')) : ''; ok(s === '', '空单位领导 flow 无任何账本数据（出[' + s + ']）'); }
  for (const t of Object.keys(MK)) { const r = await run('o-g', t); ok(!(r && r.ok), '客户 ' + t + ' 拒'); }
  { const r = await run('o-bj', 'ar_H'); ok(!(r && r.ok), '集采领导 ar 本部 拒'); }
  { const r = await run('o-bh', 'ar_J'); ok(!(r && r.ok), '本部领导 ar 集采 拒'); }
  { const r = await run('o-bj', 'ar_J'); ok(r && r.ok, '集采领导 ar 本单位 能出（防全拒假绿）'); }
  { const r = await run('o-bb', 'pickup'); ok(r && r.ok, '贸易领导 pickup 能出（防全拒假绿）'); }
  finish('d7135');
})();
