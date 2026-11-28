// 清单 23（借鉴 Claude）：难题先想再答——混元有快慢两种思考：查数走快，研判、比对、多单核对走慢。
// 本版只做「路由决定」：按问句程序判出 fast／slow，记进留痕（calls[].think）并随 chatTools 的 think 参数传到 raw；
// 仓库内文档、代码、环境变量里都查不到混元「快慢思考」的参数名，所以 raw 的真调用路径不发这个字段（不猜参数名，不碰线上请求体）；
// 参数名确认后，只需在 llm.js raw 里把 opts.think 映射成该参数即可，路由决定不用再改。
// 只用问句本身判断，不读数据、不看身份，没有隔离面。
'use strict';
// 慢思考触发词在路由表 route.js（kind: 'think'），这里只读表
const { SLOW, MULTI_DOC } = require('./route.js');
function decide(q, hasHistory) {
  const t = String(q || '').trim();
  if (MULTI_DOC.test(t)) return { mode: 'slow', why: 'multi-doc' };
  if (SLOW.test(t)) return { mode: 'slow', why: 'analysis' };
  return { mode: 'fast', why: hasHistory ? 'lookup-follow' : 'lookup' };
}
module.exports = { decide, SLOW };
