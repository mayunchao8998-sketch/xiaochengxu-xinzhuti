// -*- coding: utf-8 -*-
// d6003 · 问650 · 导出不带客户行（审核裁定③）
//   1 混着客户岗和员工岗的行 → 导出文件里没有任何客户行（按 role／book／公司哈希三路判）
//   2 就算 role 被改成别的、只剩 book＝guest 或 co 有值，也不导
//   3 员工行照导（对照），skipped.guest 计数对
// 反证：撤掉客户判断 → 1、2 红
// 跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6003_q650_trace_export_guest.js
const H = require('./_q650');
const EX = require('./aieval/trace_export.js');
(async () => {
  const rows = [H.mk({ role: 'sales', id: 'S1' }), H.mk({ role: 'guest', book: 'guest', co: '甲家客户有限公司', id: 'G1' }), H.mk({ role: 'boss', id: 'B1', q: '本月毛利多少' })];
  const g2 = H.mk({ role: 'sales', id: 'G2', co: '乙家客户' }); g2.book = 'guest';
  const g3 = H.mk({ role: 'sales', id: 'G3' }); g3.co = 'abcd1234';
  const g4 = H.mk({ role: 'guest', id: 'G4' });
  const all = rows.concat([g2, g3, g4]);
  const out = EX.exportRows(all, {});
  const lines = Object.keys(out.files).reduce((a, k) => a.concat(out.files[k]), []);
  H.ok(lines.length === 2 && out.skipped.guest === 4, '1 六行里四行客户（role／book／co 三路）全被挡，导出 ' + lines.length + ' 行，skipped.guest＝' + out.skipped.guest);
  H.ok(Object.keys(out.files).indexOf('guest') < 0, '2 没有 guest 文件');
  H.ok(lines.every(l => JSON.parse(l).meta.role !== 'guest'), '3 员工行照导，且无 guest 岗位');
  if (!H.isRevert) H.proof(__filename, [{ file: 'lab/aieval/trace_export.js', from: "const isGuestRow = r => !r || r.role === 'guest' || r.book === 'guest' || !!r.co;", to: "const isGuestRow = r => !r;" }, { file: 'lab/aieval/trace_export.js', from: "if (BOOKS.indexOf(r.book) < 0) { skipped.otherBook++; return; }", to: "" }], '①撤客户判断');
  H.finish();
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(1); });
