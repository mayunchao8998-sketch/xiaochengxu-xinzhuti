// -*- coding: utf-8 -*-
// tools239（问1014「账分开显示、不合计」）：库管问「库存多少」没点单位，三本账各一行、不合计。
// 判错器 bad()：缺任一家标签，或出现三家吨数之和，即判错；反证＝把三家合并的回答喂给 bad() 必须判错。
const C = require('./d7150_q1004_common.js');
const { ok, finish } = C;
const nums = t => (String(t).match(/\d+\.\d{3}/g) || []).map(Number);
function bad(r, per) {
  const t = String(r.text || '');
  if (!/自营/.test(t) || !/集采/.test(t) || !/物资贸易总部|本部/.test(t)) return '缺账本标签';
  const sum = Math.round(per.reduce((a, b) => a + b, 0) * 1000) / 1000;
  if (per.length === 3 && nums(t).some(n => Math.abs(n - sum) < 0.0005) && per.every(p => Math.abs(p - sum) > 0.0005)) return '出现三家合计 ' + sum;
  return '';
}
(async () => {
  C.reset();
  // 问1018：空单位库管三本账；注册贸易的库管只办贸易（自营）和本部两本账，不含集采
  for (const [who, name, n, need] of [['o-kb', '自营库管', 2, ['自营', '本部']], ['o-uk', '空单位库管', 3, ['自营', '集采', '本部']]]) {
    const r = await C.toolCall(who, 'getStock', {});
    const per = ((r.data && r.data.books) || []).map(b => (nums(b.text)[0]) || 0);
    ok(!r.refused && r.data && r.data.noSum === true && r.data.books.length === n, name + '问库存没点单位：' + n + ' 本账各一行（' + String(r.text).replace(/\n/g, '｜').slice(0, 120) + '）');
    const t = String(r.text || '');
    ok(!/合计|总计|共计/.test(t) && (r.table || []).every(x => !/合计|总计|共计/.test(JSON.stringify(x))) && (r.table || []).every(x => x && x['账本']), name + '问1083-11：工具结果本身没有合计／跨账字段，表每行带账本');
    ok(need.every(w => (w === '本部' ? /物资贸易总部|本部/ : new RegExp(w)).test(t)) && (n === 3 || !/集采/.test(t)) && !(n === 3 && bad(r, per)), name + '答案无合计、账本标签齐' + (n === 2 ? '且不含集采' : '') + '：' + (n === 3 ? bad(r, per) : ''));
    ok((r.table || []).every(x => x['账本']), name + '表里每行标账本');
    const r2 = await C.toolCall(who, 'getStock', { unit: '*' });
    ok(r2.data && r2.data.books && r2.data.books.length === n, name + '点「全公司」同样 ' + n + ' 行');
    const rj = await C.toolCall(who, 'getStock', { unit: C.J });
    ok(n === 3 ? C.booksIn(rj).join() === '集采' : C.booksIn(rj).length === 0, name + (n === 3 ? '点集采仍只一本账' : '点集采账拦下'));
    const ro = await C.toolCall(who, 'getRunout', {});
    ok(ro.data && ro.data.noSum === true && ro.data.books.length === n, name + '撑几天同样 ' + n + ' 行');
  }
  // 反证：判错器必须能识别合并答案
  const fake = { text: '自营、集采、本部在库共 30.000 吨。' };
  ok(bad(fake, [10, 10, 10]) !== '', '反证：三家合计的答案判错');
  ok(bad({ text: '在库 10.000 吨' }, [10, 10, 10]) !== '', '反证：缺账本标签判错');
  // 非库管不受影响
  const rb = await C.toolCall('o-gl', 'getStock', {});
  ok(!(rb.data && rb.data.books), '领导问库存不走三行（照旧）');
  finish('d7161');
})();
