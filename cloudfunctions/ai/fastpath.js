// 2026-10-18 清单 8：简单的事不调大模型、同问同数据走缓存。
// 两件事：① 只认几种极简问法（问全部库存、今天的挂牌价、今天到货、我的计划），命中就由程序按本岗位工具直接查、用工具自己的话作答，不进模型；
//        ②（已退役，问614）原来的 60 秒跨问缓存。
// 命中条件很窄：不带规格、客户、日期、数字，不接上文（有 history 不走），问句 ≤ 20 字；其余一律照旧走模型。
const STRIP = /[\s，,。.！!？?、～~]+/g;
// 极简问法正则在路由表 route.js（kind: 'fast'），这里只读表
const RULES = require('./route.js').fastRules();

// 返回 { id, tool, args:{} } 或 null。allowed＝本岗位工具名单；hasHistory＝接着上文问的不走
function match(q, allowed, hasHistory) {
  if (hasHistory) return null;
  const s = String(q == null ? '' : q);
  if (s.length > 20 || /\d/.test(s)) return null;
  const t = s.replace(STRIP, '');
  if (!t) return null;
  for (const r of RULES) {
    if (!r.re.test(t)) continue;
    if (!Array.isArray(allowed) || allowed.indexOf(r.tool) < 0) return null;   // 本岗位没有这个工具：不补不改，交回原流程（该拒的由原流程拒）
    return { id: r.id, tool: r.tool, args: {} };
  }
  return null;
}

// 问614：跨问缓存（keyOf／get／put／clearFor）已退役，不留任何跨问缓存、不设例外 TTL。clear 留作空函数，只为旧演练的 FAST.clear() 调用不报错
function clear() {}

module.exports = { match, clear, RULES };
