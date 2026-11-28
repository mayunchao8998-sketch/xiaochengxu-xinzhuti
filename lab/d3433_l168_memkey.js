// -*- coding: utf-8 -*-
// d3433 · 问088 L168 记忆键白名单。（写好未跑）
// 反证：nokey 白名单改成放行任何串；noedit memx.edit 不校验；noidx 入口不校验。
const L = require('./lib_d313x');
const MK = 'cloudfunctions/ai/memkey.js', MXF = 'cloudfunctions/ai/memx.js', IX = 'cloudfunctions/ai/index.js';
const MUTS = {
  nokey: [MK, 'KEY_RE = /^[A-Za-z0-9_]{1,64}$/', 'KEY_RE = /^[\\s\\S]{1,64}$/'],
  noedit: [MXF, "if (!require('./memkey.js').keyOk(id)) return false;", ''],
  noidx: [IX, "require('./memkey.js').keyOk(e.id) ? e.id : ''", "typeof e.id === 'string' ? e.id : ''"]
};
L.mutate(MUTS);
const K = require('../cloudfunctions/ai/memkey.js');
['a1b2c3', 'AbC_9', 'x'.repeat(64)].forEach((s, i) => L.ok(K.keyOk(s), (1 + i) + ' 合法键放行 ' + s.slice(0, 8)));
['..', '../x', '%2e%2e%2f', '%2e%2e/a', 'a/b', 'a.b', 'a-b', '', 'x'.repeat(65), null, 5, {}].forEach((s, i) => L.ok(!K.keyOk(s), (4 + i) + ' 非法键拒绝 ' + JSON.stringify(s)));
(async () => {
  const X = require('../cloudfunctions/ai/memx.js');
  const coll = () => ({ where: () => { throw new Error('不该查库'); } });
  L.ok(await X.edit(coll, { _id: 'u' }, '../a', '文') === false, '16 memx.edit 遇路径型键直接拒，不碰库');
  L.ok(L.src(IX).indexOf("require('./memkey.js').keyOk(e.id) ? e.id : ''") > 0, '17 入口 memEdit 先过白名单');
  L.done(__filename, MUTS);
})();
