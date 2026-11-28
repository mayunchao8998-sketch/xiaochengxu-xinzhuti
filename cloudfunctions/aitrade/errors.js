// AI 贸易 · 业务拒绝（completion:'rejected'）与「结果未明」（completion:'unknown'）分开：只有 Rej 才算明确拒绝
'use strict';
class Rej extends Error { constructor(code, msg, data) { super(msg || code); this.code = code; this.data = data; } }
const rejected = (code, msg, data) => Object.assign({ ok: false, code: code, msg: msg || '无法处理', completion: 'rejected' }, data !== undefined ? { data: data } : {});
const unknown = (code, msg) => ({ ok: false, code: code, msg: msg || '结果未确认，请稍后查看', completion: 'unknown' });
module.exports = { Rej: Rej, rejected: rejected, unknown: unknown };
