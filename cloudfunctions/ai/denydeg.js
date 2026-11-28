// 问088 L311 越权分级：当天被拒次数达阈值，该岗位当天额度降档（只降不封）；运维可点「恢复原额度」（写 CONFIG.degradeOff[角色]＝当天）。
// 公司领导（top）、运维、领导（boss 混合档）不降。
const ROLES = ['keeper', 'sales', 'purchase', 'guest'];
const DEFAULT_AT = 6;
const atOf = cfg => (Number(cfg && cfg.degradeAt) > 0 ? Math.round(Number(cfg.degradeAt)) : DEFAULT_AT);
const cut = lim => lim ? { calls: Math.max(1, Math.floor(lim.calls / 3)), tokens: Math.max(1000, Math.floor(lim.tokens / 3)) } : lim;
// tier：额度档（index.tierOf 的结果）；denied：今天该人被拒次数
function should(tier, denied, cfg, day) {
  if (ROLES.indexOf(tier) < 0) return false;
  if (cfg && cfg.degradeOff && cfg.degradeOff[tier] === day) return false;
  return denied >= atOf(cfg);
}
module.exports = { ROLES, atOf, cut, should, DEFAULT_AT };
