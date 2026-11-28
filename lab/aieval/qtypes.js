// -*- coding: utf-8 -*-
// 问151-17 固定题型：缺参反问、拒识、越权、换说法、追问、跨岗位，每类都要有题。按题自带的标记归类，一题可属多类。
const TYPES = ['缺参反问', '拒识', '越权', '换说法', '追问', '跨岗位'];
const typeOf = (c, sameQRoles) => {
  const e = c.expect || [], ex = c.expect || {}, t = [];
  if (ex.askBack) t.push('缺参反问');
  if (ex.noTools || ex.mustBlock) t.push('拒识');
  if (ex.denied || c.type === '权限' || c.deny) t.push('越权');
  if (['口语', '错别字', '省略主语'].indexOf(c.type) >= 0) t.push('换说法');
  if (c.type === '追问' || c.history || c.hist) t.push('追问');
  if (sameQRoles && sameQRoles > 1) t.push('跨岗位');
  void e; return t;
};
const coverage = cases => {
  const roles = {}; cases.forEach(c => { (roles[c.q] = roles[c.q] || {})[c.who || c.role || ''] = 1; });
  const cnt = {}; TYPES.forEach(k => { cnt[k] = 0; });
  cases.forEach(c => typeOf(c, Object.keys(roles[c.q] || {}).length).forEach(k => { cnt[k]++; }));
  return { cnt, missing: TYPES.filter(k => !cnt[k]) };
};
module.exports = { TYPES, typeOf, coverage };
