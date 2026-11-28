// -*- coding: utf-8 -*-
// 问088 L168：记忆的键只允许字母、数字、下划线，拒绝 ..、%2e%2e%2f、斜杠一类。
// 记忆存云库字段（_id），不走文件路径，所以用「键白名单」而不是路径规整。
const KEY_RE = /^[A-Za-z0-9_]{1,64}$/;
const keyOk = id => typeof id === 'string' && KEY_RE.test(id);
module.exports = { keyOk, KEY_RE };
