// -*- coding: utf-8 -*-
// 2026-10-25 问088补 L330：盯库存默认 48 小时自动结束，到期前 2 小时可续盯。纯函数。
// 服务端给每条规则 expireAt（毫秒）、ended（bool）；没给＝不出时限格（降级成原样）。
const SOON_H = 2;
function view(rule, now) {
  const r = rule || {}, at = Number(r.expireAt);
  if (r.ended === true) return { ended: true, soon: false, left: '', hasLeft: false };
  if (!(at > 0)) return null;
  if (at <= now) return { ended: true, soon: false, left: '', hasLeft: false };
  const h = Math.ceil((at - now) / 3600000);
  return { ended: false, soon: h <= SOON_H, left: String(h), hasLeft: true };
}
// specKey -> 视图（只给有时限信息的）
function viewMap(rules, now) {
  const m = {};
  (Array.isArray(rules) ? rules : []).forEach(function (r) { const v = view(r, now); if (v && r && r.specKey) m[r.specKey] = v; });
  return m;
}
module.exports = { SOON_H, view, viewMap };
