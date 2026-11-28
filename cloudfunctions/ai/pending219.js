// -*- coding: utf-8 -*-
// 问223-6：待查表。线上点踩、点重试、答 0、查不到的提问，自动汇成只读清单给审核每天看。
// 纯函数：读 ailogs 现有记录结构（bad、retryOf、calls[].prompt/output、tools、ok、refused），不新增集合、不写业务数据；不带 openid 与姓名，问句去手机号、车牌、金额。
'use strict';
const ZERO = /(?:^|[^\d.])0(?:\.0+)?\s*(?:吨|车|万元|元)|没有出库|没有成交|没有.{0,6}记录|没查到|查不到|没找到|没有查到/;
const scrub = s => String(s == null ? '' : s).replace(/1[3-9]\d{9}/g, '〔手机〕').replace(/[京津晋冀蒙辽吉黑沪苏浙皖闽赣鲁豫鄂湘粤桂琼渝川贵云藏陕甘青宁新][A-Z][A-Z0-9]{5,6}/g, '〔车牌〕').replace(/\d[\d,]*(?:\.\d+)?\s*(?:万?元)/g, '〔金额〕').slice(0, 80);
function kindsOf(l) {
  const ks = [], c = (l && l.calls && l.calls[l.calls.length - 1]) || {}, out = String(c.output || l.output || '');
  if (l && l.bad) ks.push('点踩');
  if (l && l.retryOf) ks.push('重试');
  if (l && l.ok === true && !l.refused && ZERO.test(out)) ks.push(/没查到|查不到|没找到|没有查到/.test(out) ? '查不到' : '答零');
  return ks;
}
function digest(rows) {
  const items = [];
  (rows || []).forEach(l => {
    if (!l || l.incog === true) return;
    const ks = kindsOf(l); if (!ks.length) return;
    const c = (l.calls && l.calls[0]) || {};
    items.push({ day: String(l.day || ''), role: String(l.role || ''), q: scrub(c.prompt || l.question || ''), kinds: ks, tools: (l.tools || (c.tools) || []).slice ? (l.tools || c.tools || []).slice(0, 4) : [], why: l.bad && l.bad.why ? String(l.bad.why).slice(0, 20) : '' });
  });
  const by = {}; items.forEach(i => i.kinds.forEach(k => { by[k] = (by[k] || 0) + 1; }));
  return { total: items.length, by: by, items: items.slice(0, 100) };
}
module.exports = { digest, kindsOf, scrub };
