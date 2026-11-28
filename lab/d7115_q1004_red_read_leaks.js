// -*- coding: utf-8 -*-
// d7115 · 问1004 W3 乙1／乙15 读口跨账：以下断言按正确口径写，现红＝坐实缺陷
//   ① qPublicStock（未登录可调，index.js:18903）与 qGuestQuotes（18460）的「有货规格」按全库聚合、无 stockOwner 收口 → 集采、本部的库存规格混进别账（含贸易领导、业务经理、客户）
//   ② qWenxiStock（12422）库管可调，SA.stockBySpec 全局读 → 集采库管、本部库管读到自营吨数（闻喜库本体不涉及，只断言服务端）
//   ③ qWeeklyReport（贸易领导，bottlenecks.APPROVAL_DELAYED.ref.ids）带出集采、本部计划号与件数 → 贸易领导（无 bookAll）不得有集采、本部任何数
//   ④ qGuestStock 对集采、本部非客户主体回自营库存规格 → 疑似（客户端点，岗位口径要审核裁）
//   反证：D7115_MUT=1 给 actPublicStock 加只留自营规格的收口、=2 给 qWenxiStock 加库管只见本账规格，对应断言转绿（证明断言抓得到、收口可行）
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MUT = Number(process.env.D7115_MUT || 0);
const FA = path.join(ROOT, 'cloudfunctions/api/index.js'); const BAK = fs.readFileSync(FA, 'utf8');
process.on('exit', () => { if (MUT) fs.writeFileSync(FA, BAK); });
function swap(a, b) { if (BAK.indexOf(a) < 0) { console.log('撤修锚点没找到：' + a.slice(0, 40)); process.exit(2); } fs.writeFileSync(FA, BAK.replace(a, b)); }
if (MUT === 1) swap(".filter(r => SA.coilNet(r._id, r.inW, r.outW) > 0.0005)   // 问091-4", ".filter(r => /-12$/.test(String(r._id)))\n    .filter(r => SA.coilNet(r._id, r.inW, r.outW) > 0.0005)   // 问091-4");
if (MUT === 2) swap("  const out = list.map(function (r) {\n    const spec = String(r.first !== undefined ? r.first : (r._id || ''))", "  const out = list.filter(function (r) { const so = consignUnitOf(me); const sp = String(r._id || ''); return me.role !== 'keeper' || (so === '集采分公司' ? /-25$/.test(sp) : so === '物资贸易总部' ? /-28$/.test(sp) : true); }).map(function (r) {\n    const spec = String(r.first !== undefined ? r.first : (r._id || ''))");
const C = require('./d7124_q1004_w3_common.js');
const { L, S, FAM, NAME, TOK, SPEC, SUBJ, reset, ok, finish, call } = C;
const api = L.load('cloudfunctions/api/index.js', {});
const q = async (w, ev) => { const lg = console.log; console.log = () => {}; console.error = () => {}; try { reset(); return await call(api, w, ev); } finally { console.log = lg; } };
const foreignSpecs = own => FAM.filter(f => f !== own).map(f => SPEC[f]);
(async () => {
  console.log('\n【d7115】问1004 读口跨账（现红）' + (MUT ? '（反证 M' + MUT + '）' : ''));
  // ① 有货规格
  for (const w of ['o-sb', 'o-pb', 'o-bb', 'o-sj', 'o-bj', 'o-sh', 'o-bh', 'o-e0', 'o-gs', 'o-jt']) for (const a of ['qPublicStock', 'qGuestQuotes']) {
    const own = SUBJ[w].fam; const r = await q(w, { action: a }); const s = JSON.stringify(r);
    const bad = foreignSpecs(own).filter(sp => s.indexOf(sp) >= 0);
    ok(bad.length === 0, SUBJ[w].n + ' ' + a + ' 不得带别账库存规格（实带 ' + (bad.join(',') || '无') + '）');
  }
  { const r = await q('o-nobody', { action: 'qPublicStock' }); const s = JSON.stringify(r);
    ok(r && r.ok === true && s.indexOf(SPEC['']) >= 0, '正向：未登录 qPublicStock 能看到自营有货规格 ' + SPEC['']);
    ok(s.indexOf(SPEC[C.J]) < 0 && s.indexOf(SPEC[C.H]) < 0, '未登录 qPublicStock 不得带集采、本部库存规格（实带 ' + [C.J, C.H].filter(f => s.indexOf(SPEC[f]) >= 0).map(f => NAME[f]).join(',') + '）'); }
  // ② 闻喜库存查询对库管
  for (const w of ['o-kj', 'o-kh']) {
    const own = SUBJ[w].fam; const r = await q(w, { action: 'qWenxiStock' }); const s = JSON.stringify(r);
    ok(r && r.ok === true && s.indexOf(SPEC[own]) >= 0, '正向：' + SUBJ[w].n + ' qWenxiStock 看得到本账规格 ' + SPEC[own]);
    ok(foreignSpecs(own).every(sp => s.indexOf(sp) < 0), SUBJ[w].n + ' qWenxiStock 不得带别账规格（实带 ' + foreignSpecs(own).filter(sp => s.indexOf(sp) >= 0).join(',') + '）');
  }
  // ③ 周报
  { const r = await q('o-bb', { action: 'qWeeklyReport' }); const s = JSON.stringify(r);
    ok(r && r.ok === true && s.indexOf('ZZS') >= 0, '正向：贸易领导 qWeeklyReport 有自营数据');
    ok(s.indexOf('pZZJ') < 0 && s.indexOf('pZZH') < 0 && s.indexOf('ZZJ') < 0 && s.indexOf('ZZH') < 0, '贸易领导 qWeeklyReport 不得带集采、本部计划号／件数（实带 ' + ['pZZJ', 'pZZH'].filter(t => s.indexOf(t) >= 0).join(',') + '）'); }
  // ④ qGuestStock 对非客户
  for (const w of ['o-sj', 'o-kj', 'o-bj', 'o-sh', 'o-kh', 'o-bh']) {
    const own = SUBJ[w].fam; const r = await q(w, { action: 'qGuestStock' }); const s = JSON.stringify(r);
    ok(s.indexOf(SPEC['']) < 0, SUBJ[w].n + '（非客户）qGuestStock 不得带自营库存规格（疑似；实带 ' + (s.indexOf(SPEC['']) >= 0 ? '自营' : '无') + '）');
  }
  finish('d7115');
})();
