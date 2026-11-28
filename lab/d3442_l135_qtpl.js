// -*- coding: utf-8 -*-
// d3442 · 问088 L135 带规格查询模板。（写好未跑）
// 反证：nocust 客户岗也走、nohist 接上文也走、nonum 带别的数字也走、noallow 不看岗位工具表、nospec 认不出规格也走、noflag 入口不看开关、nofail 失败不留痕、model 留痕带 model 字段。
const L = require('./lib_d313x');
const Q = 'cloudfunctions/ai/qtpl.js', IX = 'cloudfunctions/ai/index.js';
const MUTS = {
  nocust: [Q, "role === '客户' || role === 'guest'", 'false'],
  nohist: [Q, 'if (hasHistory ||', 'if ('],
  nonum: [Q, "if (/\\d/.test(rest)) return null;", ''],
  noallow: [Q, 'allowed.indexOf(t.tool) < 0', 'false'],
  nospec: [Q, 'if (!spec) return null;', ''],
  noflag: [IX, 'ctx.m23 && ctx.m23.qtpl ? require', 'true ? require'],
  nofail: [IX, "ctx.calls.push(require('./qtpl.js').failNote(fp, 'no-result'))", 'null'],
  model: [Q, "return { tplFail:", "return { model: 'x', tplFail:"]
};
L.mutate(MUTS);
const T = require('../cloudfunctions/ai/qtpl.js');
const specOf = q => { const m = String(q || '').match(/[Φφ]?\s*(\d{2})\s*[×xX*乘]\s*(\d{4})/); return m ? 'Φ' + m[1] + '×' + m[2] : ''; };
const AL = ['getStock', 'getRunout'];
let r = T.match('库管', 'Φ16×9000 库存多少', AL, false, specOf);
L.ok(r && r.tool === 'getStock' && r.args.spec === 'Φ16×9000', '1 规格库存命中并原样传规格');
r = T.match('业务员', 'Φ16×9000 还能撑几天', AL, false, specOf);
L.ok(r && r.tool === 'getRunout', '2 撑几天走 getRunout');
L.ok(T.match('客户', 'Φ16×9000 库存多少', AL, false, specOf) === null, '3 客户岗不走');
L.ok(T.match('库管', 'Φ16×9000 库存多少', AL, true, specOf) === null, '4 接上文不走');
L.ok(T.match('库管', 'Φ16×9000 库存多少 14 天', AL, false, specOf) === null, '5 带别的数字不走');
L.ok(T.match('库管', 'Φ16×9000 库存多少', ['getPrices'], false, specOf) === null, '6 本岗位没有该工具不走');
L.ok(T.match('库管', '螺纹库存多少', AL, false, specOf) === null, '7 认不出标准规格不走');
L.ok(T.match('库管', 'Φ16×9000 库存货值多少钱', AL, false, specOf) === null, '8 问货值不抢库存模板');
const f = T.failNote({ id: 'q-stock-spec', tool: 'getStock' }, 'no-result');
L.ok(f.tplFail === 'q-stock-spec' && !('model' in f), '9 失败留痕不带 model，不算花了模型额度');
const ix = L.src(IX);
L.ok(ix.indexOf('ctx.m23 && ctx.m23.qtpl ? require') > 0 && ix.indexOf("failNote(fp, 'no-result')") > 0, '10 入口开关控制且失败留痕');
L.done(__filename, MUTS);
