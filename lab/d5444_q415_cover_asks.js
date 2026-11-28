// -*- coding: utf-8 -*-
// 问415：多问句每一问有覆盖或明说答不了；漏了由程序补一句「这一问没答上」；判分 cover 同表。
'use strict';
const path = require('path');
const C = require('../cloudfunctions/ai/coverage.js');
const G = require('./aieval/grade276.js');
const fs = require('fs');
let bad = 0; const ck = (ok, m) => { if (!ok) { bad++; console.log('✗ ' + m); } };
const Q = '告诉我 12×12 最近价格走势，并预测未来涨跌';
const T1 = '最近 30 天走势：起 4,180.00，止 4,200.00。';
ck(C.missing(Q, T1).map(x => x.id).join() === '预测', '只答走势＝漏了预测');
ck(C.missing(Q, T1 + '未来涨跌我没法确定，只能参考走势：如果近期不变价，可能小幅波动。').length === 0, '给了方向和条件＝覆盖');
ck(C.missing(Q, T1 + '预测这一块我答不了，没有足够依据。').length === 0, '明说答不了＝交代');
ck(C.missing('12×12 最近价格走势', T1).length === 0, '单问不误报');
ck(C.note(C.missing(Q, T1)).indexOf('没答上') > 0 && !/\d/.test(C.note(C.missing(Q, T1))), '披露句不含数');
ck(C.missing('为什么 12×12 涨了', '12×12 涨了 20 元。').map(x => x.id).join() === '原因', '问为什么只报数＝漏原因');
const g = G.grade({ q: Q, role: '公司领导', exp: { tools: ['getPriceHistory'] } }, { text: T1, calls: [{ name: 'getPriceHistory', args: {} }], toolOut: [] });
ck(g.checks.some(c => c.k === 'cover' && !c.ok), '判分 cover 抓出漏答');
const idx = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/index.js'), 'utf8');
ck(/coverage\.js'\)\.missing\(q0, text\)/.test(idx), 'index.js 已接披露');
const ix = idx.indexOf("coverage.js').missing"), rq = idx.indexOf('asst.reQueryNote(outs, text)');
ck(ix > rq && rq > 0, '披露在 reQueryNote 之后（核数之后补）');
console.log(bad ? '✗ 失败 ' + bad : '✓ 全过');
process.exit(bad ? 1 : 0);
