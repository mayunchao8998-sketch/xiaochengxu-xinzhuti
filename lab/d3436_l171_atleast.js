// -*- coding: utf-8 -*-
// d3436 · 问088 L171 清旧工具结果设下限：省不到 3000 字不清。（写好未跑）
// 反证：nomin 去掉下限判断（小结果也清）、noconst 阈值改成 0。
const L = require('./lib_d313x');
const CE = 'cloudfunctions/ai/ctxedit.js';
const MUTS = {
  nomin: [CE, 'if (saved < atLeast) return 0;', ''],
  noconst: [CE, 'const AT_LEAST = 3000;', 'const AT_LEAST = 0;']
};
L.mutate(MUTS);
const C = require('../cloudfunctions/ai/ctxedit.js');
const mk = (n, len) => { const m = [{ role: 'user', content: 'q' }]; for (let i = 0; i < n; i++) m.push({ role: 'tool', tool_call_id: 'c' + i, content: 'x'.repeat(len) }); return m; };
L.ok(C.AT_LEAST === 3000, '1 默认下限 3000 字（约 2 千 token）');
let m = mk(5, 300);
L.ok(C.clear(m) === 0 && m.filter(x => x.content === C.STUB).length === 0, '2 旧结果两条共 600 字，省不到下限：不清');
m = mk(5, 2000);
L.ok(C.clear(m) === 2 && m.filter(x => x.content === C.STUB).length === 2, '3 旧结果两条共 4000 字，过下限：清');
L.ok(C.clear(mk(5, 300), { atLeast: 0 }) === 2, '4 下限可传参覆盖');
L.done(__filename, MUTS);
