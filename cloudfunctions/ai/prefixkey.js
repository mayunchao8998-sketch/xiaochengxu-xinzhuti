// -*- coding: utf-8 -*-
// 问088 L181：发给模型的前缀（system 和工具定义）要字节稳定，才能一直命中混元的自动缓存。
// 一、sortDeep：工具定义里的 JSON 键序固定（按字典序）。数组顺序不动（顺序本身有语义）。开关 m23.prefix，默认关。
// 二、volatile：前缀文字里不许出现日期、时钟、剩余次数这类每天会变的值（日期、身份早已挪到末尾附加段，见 d2500；这里是演练用的检查器）。
function sortDeep(v) {
  if (Array.isArray(v)) return v.map(sortDeep);
  if (v && typeof v === 'object') { const o = {}; Object.keys(v).sort().forEach(k => { o[k] = sortDeep(v[k]); }); return o; }
  return v;
}
const VOLATILE = [/\d{4}[-/年]\d{1,2}[-/月]\d{1,2}/, /\d{1,2}:\d{2}(:\d{2})?/, /剩余\s*\d|还剩\s*\d|今天是|当前时间|现在是/];
const volatile = text => VOLATILE.some(re => re.test(String(text || '')));
module.exports = { sortDeep, volatile };
