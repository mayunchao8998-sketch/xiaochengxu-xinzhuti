// 问089-5-06 核数闸补两条断言（只许更严）：
//  ① 成品工具轮（工具结果带程序成品句）模型答案里不许出现自己乘除出来的派生数——数必须原样出现在工具结果／参数／问句里（noArith 口径），成品数之外判不过；
//  ② 首答、重答两次核数都对不上，改用程序成品句骨架答（成品句＋不带数的残句），不再让模型写第三次。
// 纯函数，不读库、不调模型。
'use strict';

// 本轮有程序成品句（工具结果 text）才启用；没有成品句的问答（纯自由问答）沿用原核数口径，免得误伤
function active(outs, me) {
  if (!me || me.role === 'guest') return false;   // 客户本来就整体 noArith
  return (outs || []).some(o => o && !o.denied && o.result && !o.result.error && typeof o.result.text === 'string' && o.result.text);
}

// 派生数：用 noArith 口径再核一遍，比原核数多出来的就是模型自己算出来的数
function derived(unverified, text, sources, ctxOpt) {
  const base = ctxOpt || {};
  const strict = unverified(text, sources, [], Object.assign({}, base, { noArith: true }));
  return strict;
}

// 问666 A（G24）：程序兜底答（预算到点、模型没写成）用工具的话时，工具结果的数常在 table 里、text 只有一句抬头（getPrices 的「截至…价格如下」）——
//   只给抬头等于有首句没有数。这里把 table 逐行排成「列名 值」文字接在抬头后（上限 12 行、每行 8 列，值原样取自工具、不改不算）；text 里已含全部格值的不重复排。
function withRows(text, table, lim) {
  const LIM = lim > 0 ? lim : 12;
  const t = String(text == null ? '' : text), rows = Array.isArray(table) ? table.filter(r => r && typeof r === 'object') : [];
  if (!rows.length) return t;
  const cell = v => (typeof v === 'string' || typeof v === 'number') ? String(v).trim() : '';
  const missing = rows.some(r => Object.keys(r).some(k => cell(r[k]) && t.indexOf(cell(r[k])) < 0));
  if (!missing) return t;
  const lines = rows.slice(0, LIM).map(r => Object.keys(r).slice(0, 8).filter(k => cell(r[k])).map(k => k + ' ' + cell(r[k])).join('，')).filter(Boolean);
  return lines.length ? t + '\n' + lines.join('\n') + (rows.length > LIM ? '\n（共 ' + rows.length + ' 行，' + (LIM === 12 ? '其余见下方明细' : '这里只列前 ' + LIM + ' 行') + '）' : '') : t;
}

// 骨架答：程序成品句 + 残句里不带数字的句子（带数的整句不要）；成品句只有抬头、数在 table 里的，传 table 把数排出来
function skeleton(prodText, kept, table) {
  const p = withRows(prodText, table);
  const rest = String(kept || '').split(/(?<=[。！？\n])/).map(s => s.trim()).filter(s => s && !/\d/.test(s) && p.indexOf(s) < 0);
  return rest.length ? p + '\n' + rest.join('') : p;
}

// 问197 真调回考（M0e879d「两个规格各还有多少吨」）：同一工具按不同参数查了几份、每份都带数，骨架只取最后一份会把前面的规格丢掉。
//  items＝同工具的结果 [{ args, text, table }]（按调用顺序）；参数相同的只留最后一份，带数的最多 3 份，两份以上就把每份成品句依次排进骨架，只剩一份走原来的单份骨架
function skeletonAll(items, kept, canon) {
  const m = new Map();
  (Array.isArray(items) ? items : []).forEach(o => { if (o && o.text && /\d/.test(String(o.text))) m.set(canon(o.args || {}), o); });
  const arr = Array.from(m.values()).slice(-3);
  if (arr.length < 2) { const o = items && items.length ? items[items.length - 1] : null; return o ? { text: skeleton(o.text, kept, o.table), pure: false, n: 1 } : { text: String(kept || ''), pure: false, n: 0 }; }
  const prod = arr.map(o => withRows(o.text, o.table)).join('\n');
  return { text: skeleton(prod, kept, null), pure: false, n: arr.length, prod };
}

module.exports = { active, derived, skeleton, skeletonAll, withRows };
