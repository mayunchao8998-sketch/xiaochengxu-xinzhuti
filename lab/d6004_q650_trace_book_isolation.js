// -*- coding: utf-8 -*-
// d6004 · 问650 · 三家各一本账：写入标 book，导出按 book 分文件、互不串（审核裁定②）
//   1 bookOf：点名集采账→集采，本部账→本部，其余自营→山晋，客户→guest
//   2 三本账的行混着导出 → 三个文件，每个文件只含自己那本账的行，不跨账合并
//   3 不认识的 book 不导（宁缺毋乱）
//   4 端到端：员工问一问，写入行 book＝山晋
// 反证：①导出不再按 book 分（全进一个文件）→ 2 红；②bookOf 全返回山晋 → 1 红
// 跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6004_q650_trace_book_isolation.js
const H = require('./_q650');
const T = require(require('path').join(H.AI, 'trace.js'));
const EX = require('./aieval/trace_export.js');
(async () => {
  H.ok(T.bookOf({ role: 'sales' }, '集采分公司', '') === '集采' && T.bookOf({ role: 'sales' }, '', '物资贸易总部') === '本部' && T.bookOf({ role: 'sales' }, '', '') === '山晋' && T.bookOf({ role: 'guest' }, '集采分公司', '') === 'guest' && T.bookOf({ role: 'boss' }, '电商分公司', '') === '山晋', '1 bookOf 四种归属对');
  const rows = [];
  ['山晋', '集采', '本部'].forEach(b => { for (let i = 0; i < 3; i++) rows.push(H.mk({ book: b, role: 'sales', id: b + i, q: '账' + b + '第' + i + '问最近出货', final: b + '账专属答案' + i })); });
  rows.push(H.mk({ book: '别家', role: 'sales', id: 'X1', final: '别家账' }));
  const out = EX.exportRows(rows, {});
  const ks = Object.keys(out.files).sort();
  H.ok(ks.join(',') === ['山晋', '本部', '集采'].sort().join(','), '2 恰好三个文件：' + ks.join('、'));
  H.ok(ks.every(k => out.files[k].length === 3 && out.files[k].every(l => { const o = JSON.parse(l); return o.meta.book === k && !Object.keys(out.files).filter(z => z !== k).some(z => l.indexOf(z + '账专属') >= 0); })), '2 每个文件只含本账 3 行，别账的答案一字不见');
  H.ok(out.skipped.otherBook === 1 && JSON.stringify(out.files).indexOf('别家账') < 0, '3 不认识的 book 不导');
  H.reset({ traceOn: true });
  await H.ask('最近出了多少货', 'o-sA');
  H.ok(H.traces().length === 1 && H.traces()[0].book === '山晋', '4 端到端：自营业务员行 book＝山晋');
  if (!H.isRevert) {
    H.proof(__filename, [{ file: 'lab/aieval/trace_export.js', from: "(files[r.book] = files[r.book] || []).push(JSON.stringify(out));", to: "(files['山晋'] = files['山晋'] || []).push(JSON.stringify(out));" }], '①导出不分账');
    H.proof(__filename, [{ file: 'cloudfunctions/ai/trace.js', from: "if (SHORT[u]) return SHORT[u];", to: "" }], '②bookOf 不认集采本部');
  }
  H.finish();
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(1); });
