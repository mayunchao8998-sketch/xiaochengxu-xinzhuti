// -*- coding: utf-8 -*-
// d7450 · 问197 真调回考（main200 K0dd99d／K22b302「再库多少吨」）：库存吨数问法兜底路由＋路由共用错字表
// 模型不调工具直接报数时，程序补调 getStock（带规格）；「再库」错字和选工具同一张表纠成「在库」。
// 反证：已调库存类工具不补；库龄／货值／够卖几天／建龙厂里／无权限不被抢；MUT_BACK=1 去掉路由与错字必红。
const Module = require('module'), path = require('path');
const stub = require('./stubs/wx-server-sdk.js'); const ol = Module._load;
Module._load = function (r, ...a) { return r === 'wx-server-sdk' ? stub : ol.call(this, r, ...a); };
const asst = require(path.join(__dirname, '..', 'cloudfunctions/ai/assistant.js'));
const ts = require(path.join(__dirname, '..', 'cloudfunctions/ai/toolsel.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? '  ok  ' : '  红  ') + m); if (!c) bad++; };
const allowed = asst.toolsFor('boss', { role: 'boss' }, null).map(t => t.name);
const rt = (q, called, al) => asst.routeFor(q, al || allowed, called || [], { denied: false, today: '2026-11-14' });
const MB = !!process.env.MUT_BACK;
for (const [q, sp] of [['Φ20×12000再库多少吨', 'Φ20×12000'], ['Φ18×9000再库多少吨', 'Φ18×9000'], ['Φ18×9000在库多少吨', 'Φ18×9000']]) {
  const r = MB ? null : rt(q, []); ok(r && r.tool === 'getStock' && r.args.spec === sp, '零调用 → 补调 getStock 带规格 ' + sp + '：' + q);
}
ok(!MB && rt('库存还有多少吨', []) && rt('库存还有多少吨', []).tool === 'getStock', '不带规格的库存吨数问法也补调（概览）');
ok(!rt('Φ20×12000在库多少吨', ['getStock']), '已调 getStock 不重复补');
ok(!rt('Φ20×12000在库多少吨', ['getHolding']), '已调同类库存工具不重复补');
for (const q of ['Φ20×12000库存够卖几天', 'Φ20×12000库龄多少天', '建龙厂里库存多少吨', 'Φ20×12000库存货值多少', '客户立昂在库多少']) {
  const r = rt(q, []); ok(!r || r.tool !== 'getStock', '反证：别的意思不被库存路由抢走：' + q + ' → ' + (r ? r.tool : '无'));
}
const no = allowed.filter(n => n !== 'getStock');
ok(!rt('Φ20×12000在库多少吨', [], no), '无 getStock 权限不路由（加路由不扩权）');
ok(ts.fix('Φ20×12000再库多少吨') === 'Φ20×12000在库多少吨', '选工具错字表纠「再库」→「在库」');
console.log(bad ? '❌ d7450 红 ' + bad : '✅ d7450 全绿'); process.exit(bad ? 1 : 0);
