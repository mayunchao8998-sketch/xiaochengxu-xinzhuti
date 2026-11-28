// -*- coding: utf-8 -*-
// d7449 · 问1004 后续：getStock 与 getStockValue 描述边界（V592ca5 模型偶尔货值问句仍选 getStock）
// 只核描述层：getStock 写明只有吨数不含金额、货值走 getStockValue；getStockValue 写明货值只在这里。反证 MUT_BACK=1 用改前措辞必红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const Module = require('module'), path = require('path');
const stub = require('./stubs/wx-server-sdk.js'); const ol = Module._load;
Module._load = function (r, ...a) { return r === 'wx-server-sdk' ? stub : ol.call(this, r, ...a); };
const asst = require(path.join(__dirname, '..', 'cloudfunctions/ai/assistant.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? '  ok  ' : '  红  ') + m); if (!c) bad++; };
const T = asst.toolsFor('boss', { role: 'boss' }, null);
const d = n => { const t = T.find(x => x.name === n); return t ? (t.description || (t.function && t.function.description) || '') : ''; };
let gs = d('getStock'), gv = d('getStockValue');
if (process.env.MUT_BACK) { gs = gs.replace(/；只有吨数.*$/, ''); gv = '在库货值＝压了多少钱（先进先出，同看板压款）'; }
ok(/不含金额|没有金额/.test(gs) && /getStockValue/.test(gs), 'getStock 写明只有吨数、货值指向 getStockValue');
ok(/货值只在这里/.test(gv) && /getStock/.test(gv), 'getStockValue 写明货值只在这里、getStock 不含金额');
ok(/值多少钱/.test(gv), 'getStockValue 覆盖「值多少钱」问法');
ok(gs.length + gv.length <= 180, '两条描述合计不膨胀（' + (gs.length + gv.length) + '）');
console.log(bad ? '❌ d7449 红 ' + bad : '✅ d7449 全绿'); process.exit(bad ? 1 : 0);
