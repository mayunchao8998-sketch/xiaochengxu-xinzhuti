// AI 贸易 · 确定性 ID（02 §2「ID和索引」）：规范化 JSON（对象键排序、数组保持顺序）后 sha256；ID 不含明文 openid / 客户名 / 手机号——调用方只传内部 userId 和业务引用。
'use strict';
const crypto = require('crypto');
function canon(v) {
  if (v instanceof Date) return JSON.stringify(v.toISOString());
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
const sha = function () { return crypto.createHash('sha256').update(canon(Array.prototype.slice.call(arguments))).digest('hex'); };
module.exports = {
  canon: canon, sha: sha,
  caseId: (type, scopeKey, specKey, primaryBusinessRef, episode) => sha(type, scopeKey, specKey, primaryBusinessRef, episode),
  versionId: (caseId, version) => sha(caseId, version),
  taskId: (caseId, taskKind, userId, generation) => sha(caseId, taskKind, userId, generation),
  requestId: (actorUserId, action, reqId) => sha(actorUserId, action, reqId),
  bizId: (actorUserId, action, bizKey) => sha('biz', actorUserId, action, bizKey)
};
