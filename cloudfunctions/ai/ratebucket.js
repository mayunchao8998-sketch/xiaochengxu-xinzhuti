// 2026-10-18 问088 L128：每分钟令牌桶——日额度之外挡突发（连点、脚本）。令牌连续补充，不是整点重置。
// 只管单个云函数实例内的突发（冷启动会清空，兜底靠日额度和全局熔断）；放行与否不写库、不占日次数。
const CAP = Number(process.env.AI_RATE_CAP) || 8;   // 桶容量：一口气最多连问 8 次（环境变量只给演练调大用）
const REFILL_MS = 7500;           // 每 7.5 秒补 1 个，持续约 8 次/分钟
const IDLE_MS = 10 * 60 * 1000;   // 桶闲置超过这么久就丢，防表无限长
const buckets = new Map();
function take(key, now) {
  now = now === undefined ? Date.now() : now;
  if (!key) return { ok: true };
  if (buckets.size > 2000) { buckets.forEach((b, k) => { if (now - b.at > IDLE_MS) buckets.delete(k); }); }
  const b = buckets.get(key) || { tokens: CAP, at: now };
  b.tokens = Math.min(CAP, b.tokens + Math.max(0, now - b.at) / REFILL_MS); b.at = Math.max(b.at, now);   // 时钟往回拨时不倒扣
  if (b.tokens < 1) { buckets.set(key, b); return { ok: false, waitMs: Math.ceil((1 - b.tokens) * REFILL_MS) }; }
  b.tokens -= 1; buckets.set(key, b);
  return { ok: true };
}
module.exports = { take, CAP, REFILL_MS, _reset: () => buckets.clear() };
