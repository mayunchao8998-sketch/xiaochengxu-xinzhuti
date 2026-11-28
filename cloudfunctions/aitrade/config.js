// AI 贸易 · 配置读取与校验（手册 02 §1、§3）：只读不写；缺失 / 读失败 / 无效都按关；null 不补默认。
'use strict';
const store = require('./store');
const ROLE_KEYS = ['boss', 'sales', 'purchase', 'keeper', 'guest', 'admin'];
const MODES = ['rules_only', 'model_assist'];
const isNum = v => typeof v === 'number' && isFinite(v);

async function readOne(coll, id, isTrade) {
  try {
    const rows = isTrade ? (await store.trade(coll).where({ _id: id }).limit(1).get()).data : await store.biz.list(coll, { _id: id }, 1);
    return { state: rows && rows[0] ? 'ok' : 'missing', doc: (rows && rows[0]) || null };
  } catch (e) {
    return { state: Number(e && e.errCode) === -502005 ? 'missing' : 'down', doc: null };
  }
}

// 原 AI 总开关：只认明确 true；缺失 / 读失败按关，不创建不改写
async function legacyGate(role) {
  const c = await readOne('aiconfig', 'CONFIG', false);
  if (c.state === 'down') return 'LEGACY_AI_DOWN';
  if (c.state === 'missing' || c.doc.enabled !== true) return 'LEGACY_AI_OFF';
  if (role === 'guest') {
    if (c.doc.guestEnabled !== true) return 'GUEST_OFF';
    try {
      const sw = (await store.biz.list('switches', { _id: 'guestRead' }, 1))[0] || {};
      if (sw.open === false) return 'GUEST_READ_CLOSED';
    } catch (e) { if (Number(e && e.errCode) !== -502005) return 'GUEST_READ_CLOSED'; }
  }
  return null;
}

function validate(c) {
  if (!c || c.schemaVersion !== 'trade-config-v1' || !isNum(c.rev) || typeof c.enabled !== 'boolean') return false;
  if (!c.roles || typeof c.roles !== 'object' || Array.isArray(c.roles)) return false;
  for (const k of Object.keys(c.roles)) if (ROLE_KEYS.indexOf(k) < 0 || typeof c.roles[k] !== 'boolean') return false;
  if (MODES.indexOf(c.executionMode) < 0) return false;
  if (c.scanIntervalMinutes != null && !(isNum(c.scanIntervalMinutes) && c.scanIntervalMinutes > 0)) return false;
  if (c.sourceMaxRows != null && !(isNum(c.sourceMaxRows) && c.sourceMaxRows > 0)) return false;
  return true;
}
// 新配置：返回 { code } 或 { cfg }
async function tradeGate() {
  const c = await readOne('ai_trade_config', 'CONFIG', true);
  if (c.state === 'down') return { code: 'TRADE_CONFIG_DOWN' };
  if (c.state === 'missing') return { code: 'TRADE_CONFIG_MISSING' };
  if (!validate(c.doc)) return { code: 'TRADE_CONFIG_INVALID' };
  return { cfg: c.doc };
}
const positive = v => isNum(v) && v > 0;
function effectiveMode(cfg) {
  const b = cfg.budget || {};
  return cfg.executionMode === 'model_assist' && positive(b.dailyCalls) && positive(b.dailyTokens) ? 'model_assist' : 'rules_only';
}
const filled = v => typeof v === 'string' && v.trim() !== '';
function policyReady(cfg) { return filled(cfg.policyVersion) && filled(cfg.approvedBy) && filled(cfg.approvedAt); }

// 技术设置只给运维；收件人名单与内部 _id 不下发
function adminView(cfg) {
  const v = JSON.parse(JSON.stringify(cfg));
  delete v._id;
  if (v.notify) delete v.notify.allowUserIds;
  return v;
}
module.exports = { validate: validate, legacyGate: legacyGate, tradeGate: tradeGate, effectiveMode: effectiveMode, policyReady: policyReady, adminView: adminView };
