// -*- coding: utf-8 -*-
// d8063 · 问1179：口径句不再写「寄存货」，改成说清只算本单位这本账（自营账＝山晋国贸）。
// 判：① 自营账提问人、另有集采／本部单：库存类末句「只算山晋国贸这本账，不含未来单」，按单据算的「只算山晋国贸这本账，不含已作废单」；
//   ② 任何一句不含「寄存」二字；③ assistant 里 LIM_STOCK／LIM_ORDER、ledgerdraft 出账稿头、metrics 月末试结口径同样不含「寄存货」；
//   ④ 集采账提问人不带这句（问237 裁5 不变）；⑤ 另有的单不在范围（本规格没有）不出，同问354。
// 反证：把 limnote 里的句子换回「不含寄存货」必红；把 ledgerdraft／assistant／metrics 的文案换回必红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs');
const { load } = require('./load');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const R = path.join(__dirname, '..', 'cloudfunctions/ai');
const today = '2026-11-21';
const mk = (id, mode, date, extra) => Object.assign({ _id: id, mode, date, voided: false, items: [{ spec: 'Φ25×9000', weight: 10 }] }, extra || {});
const rowsAll = [mk('a', 'out', today), mk('b', 'in', '2026-11-30'), mk('c', 'out', today, { stockOwner: '集采分公司' }), mk('d', 'out', today, { voided: true })];
const boss = { role: 'boss', _openid: 'u1', name: '总经理', orgUnit: '公司领导' };
const csBoss = { role: 'boss', _openid: 'u2', orgUnit: '集采分公司' };
const MUTS = {
  limnote: { f: 'limnote.js', replace: [{ from: "const BOOK_NOTE = '只算山晋国贸这本账'", to: "const BOOK_NOTE = '不含寄存货'" }] },
  assistant: { f: 'assistant.js', replace: [{ from: "const LIM_STOCK = '只算本单位这本账，不含未来单'", to: "const LIM_STOCK = '不含寄存货，不含未来单'" }] },
};
async function suite(mut) {
  const g = (rel, o) => { const m = load('cloudfunctions/ai/' + rel, o); return m.exports || m; };
  let ln;
  if (mut === 'limnote') ln = g('limnote.js', { replace: MUTS.limnote.replace }); else ln = g('limnote.js');
  const a = await ln.noteFor('stock', boss, today, null, rowsAll);
  ok(a === '只算山晋国贸这本账，不含未来单', '①库存类末句：「' + a + '」');
  const b = await ln.noteFor('outbound', boss, today, null, rowsAll);
  ok(b === '只算山晋国贸这本账，不含已作废单', '①出库类末句：「' + b + '」');
  ok(!/寄存/.test(a + b), '②两句都不含「寄存」');
  const c = await ln.noteFor('stock', csBoss, today, null, rowsAll);
  ok(!/山晋国贸|只算/.test(c), '④集采账提问人不带这句：「' + c + '」');
  const d = await ln.noteFor('stock', boss, today, { spec: 'Φ99×9000' }, rowsAll);
  ok(!/只算/.test(d), '⑤本规格没有别的账的单，不出：「' + d + '」');
  const src = f => fs.readFileSync(path.join(R, f), 'utf8');
  const asstTxt = mut === 'assistant' ? load('cloudfunctions/ai/assistant.js', { replace: MUTS.assistant.replace }) : null;
  const as = asstTxt ? (asstTxt.exports || asstTxt) : g('assistant.js');
  const lim = as.limitFor('stock', 'boss') + as.limitFor('outbound', 'boss');
  ok(!/寄存/.test(lim) && lim.length > 0, '③assistant 口径句不含「寄存」：「' + lim + '」');
  ok(!/不含寄存货/.test(mut === 'ledger' ? src('ledgerdraft.js').replace('只算山晋国贸这本账', '不含寄存货') : src('ledgerdraft.js')), '③出账稿头不含「不含寄存货」');
  ok(!/寄存货不计/.test(mut === 'metrics' ? src('metrics.js').replace('只算山晋国贸这本账', '寄存货不计') : src('metrics.js')), '③月末试结口径不含「寄存货不计」');
}
(async () => {
  console.log('\n【d8063】问1179 口径句改说账本');
  await suite('');
  const before = K;
  console.log('\n── 撤修反证（每组都应当出现 ❌）──');
  for (const m of ['limnote', 'assistant', 'ledger', 'metrics']) {
    const k0 = K, n0 = N, m0 = M;
    const o = console.log; console.log = () => {};
    try { await suite(m); } finally { console.log = o; }
    const red = K - k0;
    N = n0; M = m0; K = k0;
    ok(red > 0, '反证 ' + m + '：改坏后红 ' + red + ' 项');
  }
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
