// AI 贸易 · 动作令牌（02 §4）：HMAC 签 {actorUserId,scopeKey,role,action,targetKind,targetId,rev,caseRev,version,generation,expiresAt}，30 分钟。
// 密钥只认新服务环境变量 AI_TRADE_SIGN_KEY，不写配置 / 客户端 / 日志；缺了就拒，不回落旧 AI 密钥。bizKey 由令牌锁定目标 / 版本 / 动作代次，换编号绕不过去重。
'use strict';
const crypto = require('crypto');
const ids = require('./ids');
const { Rej } = require('./errors');
const TTL = 30 * 60000;
function key() {
  const k = process.env.AI_TRADE_SIGN_KEY;
  if (typeof k !== 'string' || k.length < 16) throw new Rej('SIGN_KEY_MISSING', '服务未配置签名，暂不能提交');
  return k;
}
const mac = (body, k) => crypto.createHmac('sha256', k).update(body).digest('hex');
const bizKeyOf = c => ids.sha('bizKey', c.action, c.targetKind, c.targetId, c.version, c.generation);
function issue(actor, t) {
  const k = key();
  const c = { actorUserId: actor.userId, scopeKey: actor.scopeKey, role: actor.role, action: t.action, targetKind: t.targetKind, targetId: t.targetId,
    rev: t.rev, caseRev: t.caseRev, version: t.version, generation: t.generation, expiresAt: Date.now() + TTL };
  const body = Buffer.from(JSON.stringify(c)).toString('base64url');
  return { actionToken: body + '.' + mac(body, k), bizKey: bizKeyOf(c) };
}
function verify(actor, tok, action) {
  const k = key();
  const bad = () => new Rej('TOKEN_INVALID', '操作已失效，请刷新后再试');
  if (typeof tok !== 'string' || tok.length > 2048) throw bad();
  const p = tok.split('.');
  if (p.length !== 2 || !/^[0-9a-f]{64}$/.test(p[1])) throw bad();
  const want = Buffer.from(mac(p[0], k), 'hex'), got = Buffer.from(p[1], 'hex');
  if (!crypto.timingSafeEqual(want, got)) throw bad();
  let c; try { c = JSON.parse(Buffer.from(p[0], 'base64url').toString('utf8')); } catch (e) { throw bad(); }
  if (!c || c.actorUserId !== actor.userId || c.scopeKey !== actor.scopeKey || c.role !== actor.role || c.action !== action) throw bad();
  if (!(Number(c.expiresAt) > Date.now())) throw new Rej('TOKEN_EXPIRED', '操作已过期，请刷新后再试');
  return c;
}
module.exports = { issue: issue, verify: verify, bizKeyOf: bizKeyOf, TTL: TTL };
