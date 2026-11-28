// -*- coding: utf-8 -*-
// 问261-3：回答正文里的计划号、出库单号变成可点链接（端上只负责显示，权限在这里核）。
//   三道门缺一不给：① 号在本次工具结果里出现过（模型自己编的号不链）；② 号属于本人有权看的单据（orders／plans 是调用方按岗位、单位核过的）；
//   ③ 号在回答正文里真的出现。闻喜库岗位一律不出链接；客户岗只链自己的计划，出库单号保持纯文字。
//   批次只有入库日期、没有批次详情页，不出批次链接。
'use strict';
const MAX = 12;

function hay(outs) {
  const parts = [];
  (outs || []).forEach(o => {
    if (!o || o.denied || !o.result) return;
    const r = o.result;
    try { parts.push(String(r.text || ''), JSON.stringify(r.table || []), JSON.stringify(r.data || {})); } catch (e) { /* 取不出就当没出现 */ }
  });
  return parts.join('\n');
}

function has(s, code) {
  const c = String(code || '').trim();
  if (c.length < 6) return false;
  const i = s.indexOf(c);
  if (i < 0) return false;
  for (let k = i; k >= 0; k = s.indexOf(c, k + 1)) {
    const a = s.charAt(k - 1), b = s.charAt(k + c.length);
    if (!/[A-Za-z0-9-]/.test(a) && !/[A-Za-z0-9-]/.test(b)) return true;
  }
  return false;
}

// me：{role}；outs：本轮工具调用记录；text：回答正文；orders／plans：本人可见的单据（{_id, code, ticketNo}／{_id, schemeCode}）
function build(o) {
  o = o || {};
  const role = String((o.me && o.me.role) || '');
  if (role === 'wenxi') return [];
  const text = String(o.text || ''), src = hay(o.outs), out = [], seen = new Set();
  const add = (kind, code, id) => {
    const c = String(code || '').trim(), i = String(id || '');
    if (!c || !i || seen.has(c) || out.length >= MAX) return;
    if (has(text, c) && has(src, c)) { seen.add(c); out.push({ code: c, kind: kind, id: i }); }
  };
  (o.plans || []).forEach(p => p && add('plan', p.schemeCode, p._id));
  if (role !== 'guest') (o.orders || []).forEach(d => { if (!d || d.mode === 'in') return; add('order', d.ticketNo, d._id); add('order', d.code, d._id); });
  return out;
}
module.exports = { build, has };
