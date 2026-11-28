// -*- coding: utf-8 -*-
// d7375 · 问1004-86 经营报告 Word 里的批次涨跌节（export/index.js:2471-2486）：d7353 只验批次 Excel，这一节不在内。
//   规矩：前端带来的 key＝batchpnl 那节内容不信，公司级（公司领导、杨晓锋档、运维）按凭证换成服务端算的自营那一节、凭证不对整节丢；分公司领导（有单位范围的 boss）走白名单，整节丢。
//   做法：各身份各调一次 type=report，报告里塞一节 key='batchpnl'、正文写伪造文字「FAKE7777.777」；用真 jszip 解 docx 的 word/document.xml 读回文字。
//   断言：A 杨晓锋档、公司领导、运维（带自己的凭证）：伪造文字被换掉、只含自营哨兵、不含集采／本部哨兵和合计；
//        B 同三人带别人的凭证或不带凭证：整节丢，不含 FAKE，也不含任何哨兵；
//        C 贸易领导、集采领导、本部领导（分公司 boss）：整节丢，带偷来的凭证也一样；D 客户／未登录：拒；E 夹具有效：运维文件确含自营哨兵。
//   反证（D7375_MUT，只在 lab 内改读入的源码文本，不落盘）：M1＝分公司白名单加进 batchpnl；M2＝服务端替换改成原样返回前端那节；M3＝撤 batchVoucher 本人比对（偷凭证）；M4＝凭证不对不丢节而是留前端那节。
//   没验到：只读 document.xml 文字，没验 Word 排版；凭证过期（30 分钟）分支没造。
'use strict';
const MUT = Number(process.env.D7375_MUT || 0);
const EXI = 'cloudfunctions/export/index.js';
const C0 = require('./d7373_zip_real');
const JSZip = C0.realJSZip();
const C = require('./d7351_q1004_39_common');
const SUB = "return bv && bv.doc ? Object.assign({}, bv.doc, { key: 'batchpnl', h: String(sec.h || bv.doc.h || '') }) : null;";
C.installMut({
  1: [[EXI, "'recon', 'points'];", "'recon', 'points', 'batchpnl'];"]],
  2: [[EXI, SUB, 'return sec;']],
  3: [[EXI, "String(v.openid || '') !== String(openid)", 'false']],
  4: [[EXI, SUB, SUB.replace(': null;', ': sec;')]]
}, MUT);
const { L, as, seed, seen, ok, finish, files, bjToday } = C;
const api = L.load('cloudfunctions/api/index.js'), ex = L.load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF].filter(Boolean) });
const FAKE = 'FAKE7777.777';
async function voucherOf(oid) { as(oid); try { const r = await api.main({ action: 'qBatchPnl', _fv: 2, start: '2026-01-01', end: bjToday(), all: true }); return r && r.ok && r.data ? r.data.voucher : ''; } catch (e) { return ''; } }
async function docText(oid, v) {
  as(oid);
  const rep = { title: '经营报告', sub: '', sections: [{ key: 'sum', h: '一、概览', lines: ['概览行'] }, { key: 'batchpnl', h: '九、批次价格涨跌', lines: [{ t: FAKE }] }] };
  let r; try { r = await ex.main({ type: 'report', report: rep, batchVoucher: v || undefined }); } catch (e) { return { r: { ok: false, thrown: String(e.message) }, t: '' }; }
  if (!r || !r.ok || !r.fileID) return { r, t: '' };
  const k = String(r.fileID).replace('cloud://lab/', ''); const buf = files[k]; if (!buf) return { r, t: '', nobuf: true };
  const zip = await JSZip.loadAsync(buf), f = zip.file('word/document.xml');
  const xml = f ? await f.async('string') : '';
  return { r, t: xml.replace(/<[^>]+>/g, '') };
}
const LEAD = [['o-yx', '杨晓锋档'], ['o-gl', '公司领导'], ['o-a', '运维']], BR = [['o-bb', '贸易领导'], ['o-bj', '集采领导'], ['o-bh', '本部领导']];
const clean = t => t.indexOf(FAKE) < 0 && seen(t).length === 0;
const what = t => JSON.stringify(seen(t)) + (t.indexOf(FAKE) >= 0 ? '＋FAKE' : '');
(async () => {
  console.log('\n【d7375】问1004-86 经营报告 Word 批次节' + (MUT ? '（反证 M' + MUT + '）' : ''));
  ok(!!JSZip, 'Z0 真 jszip 载到');
  if (!JSZip) return finish('d7375');
  seed();
  const vs = {};
  for (const [oid] of LEAD) vs[oid] = await voucherOf(oid);
  for (const [oid, nm] of LEAD) ok(!!vs[oid], 'A0 ' + nm + ' 取到凭证');
  let adminTxt = '';
  for (const [oid, nm] of LEAD) {
    const { r, t } = await docText(oid, vs[oid]);
    ok(!!(r && r.ok) && t.indexOf('概览行') >= 0, 'A1 ' + nm + ' 导出成功且读回正文（' + String((r && (r.msg || r.thrown)) || '').slice(0, 20) + '）');
    ok(t.indexOf(FAKE) < 0, 'A2 ' + nm + ' 前端伪造的批次节被服务端换掉');
    ok(seen(t).filter(x => x !== '自营').length === 0, 'A3 ' + nm + ' Word 只含自营、无他家哨兵和合计（出' + what(t) + '）');
    if (oid === 'o-a') adminTxt = t;
    const other = LEAD.filter(x => x[0] !== oid)[0][0];
    const st = await docText(oid, vs[other]); ok(clean(st.t), 'B1 ' + nm + ' 带别人的凭证：整节丢（出' + what(st.t) + '）');
    const nv = await docText(oid, ''); ok(clean(nv.t), 'B2 ' + nm + ' 不带凭证：整节丢（出' + what(nv.t) + '）');
  }
  ok(seen(adminTxt).indexOf('自营') >= 0, 'E 夹具有效：运维 Word 里确有自营哨兵（见' + JSON.stringify(seen(adminTxt)) + '）');
  for (const [oid, nm] of BR) {
    const a = await docText(oid, ''); const b = await docText(oid, vs['o-yx']);
    ok(clean(a.t), 'C1 ' + nm + ' 分公司领导 Word 无批次节（出' + what(a.t) + '）');
    ok(clean(b.t), 'C2 ' + nm + ' 偷杨晓锋档凭证仍无批次节（出' + what(b.t) + '）');
  }
  for (const [oid, nm] of [['o-g', '客户'], ['o-nobody', '未登录']]) { const d = await docText(oid, vs['o-yx']); ok(!(d.r && d.r.ok), 'D ' + nm + ' 导经营报告须拒'); }
  finish('d7375');
})();
