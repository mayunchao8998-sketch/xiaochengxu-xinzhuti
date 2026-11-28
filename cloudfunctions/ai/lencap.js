// 清单 19（借鉴 Claude）：按岗位的答案长度上限——程序兜底，不进守则、不加守则字数。
// 现状：守则只建议「查数报行情 150 字上下，写材料可到 400–600 字」，程序没有硬上限。这里只在「查过数」的回答上加硬上限，比建议更严或相等：
//   公司领导／分公司领导 260 字（短）；业务经理 420 字（够写到单号）；库管、物采、运维 360 字；客户 240 字。
// 做法：只删整句，不改任何字、不动任何数；第一句、带「选项：」的行、带待核／无权限／对不上／不能这类诚实声明的句子一律保留；
//       非领导岗位保留带单号的句子（领导岗位不给单号层）。写材料类（没查数）不受限。
'use strict';
const CAP = { boss: 260, sales: 420, keeper: 360, purchase: 360, admin: 360, guest: 240 };
function capOf(role) { return CAP[role] || 0; }
// 问260-8（Claude 品性「简洁」）：问一个数答一行。单数问句＝短问句、问「多少／几」、没有要明细／对比／原因的字眼、只用了一种工具且没被拒；
// 上限 120 字，仍走同一套只删整句的逻辑（首句、待核／无权限声明、非领导岗的单号句照留），不改任何字、不动任何数。
const SINGLE_Q = /(多少|几吨|几个|几车|几单|几笔|多高|多低|是多少)/;
const SINGLE_NOT = /(各|分|明细|列表|清单|对比|比较|趋势|为什么|原因|怎么|如何|哪些|哪个|排名|前\d|top|每|所有|全部|逐|并且|以及|和|跟|还有|同时|分别|、)/i;
const SINGLE_CAP = 120;
function singleCapOf(q, outs) {
  const t = String(q || '').replace(/[\s？?。！!]/g, '');
  if (!t || t.length > 24 || !SINGLE_Q.test(t) || SINGLE_NOT.test(t)) return 0;
  const all = (outs || []).filter(Boolean), names = new Set(all.map(o => o.tool));
  if (!all.length || names.size !== 1 || all.some(o => o.denied)) return 0;   // 同一个工具查了几遍（路由补查）仍算一个
  return SINGLE_CAP;
}
// 问197 纠偏：只检不改——超过上限就返回上限字数，交回混元重写一次压短（revise.js）；程序不再删句
// 问495 d5161 根因：预路由单轮流模型回的是 {"text":…,"table":[…]} 的 JSON 串，键名、引号、括号也被算进字数，一行表就超了单数问句的 120 字。
// 量字只量用户看得见的文字（text ＋表格单元格内容）；不是这种 JSON 的原文照旧按整串量。
function visibleLen(t) {
  const s = String(t || '');
  if (s.charAt(0) !== '{') return s.length;
  let j; try { j = JSON.parse(s); } catch (e) { return s.length; }
  if (!j || typeof j !== 'object' || typeof j.text !== 'string') return s.length;
  let n = j.text.length;
  (function walk(x) { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') Object.keys(x).forEach(k => walk(x[k])); else if (x != null) n += String(x).length; })(j.table);
  return n;
}
function overCap(text, me, o) {
  const t = String(text || '');
  const base = capOf(me && me.role), cap = base ? Math.min(base, (o && o.cap) || base) : 0;
  return (!cap || visibleLen(t) <= cap || !(o && o.looked)) ? 0 : cap;
}
module.exports = { CAP, SINGLE_CAP, capOf, singleCapOf, overCap, visibleLen };
