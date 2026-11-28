// -*- coding: utf-8 -*-
// d3491 · 问088 L090：磅单类单据（车牌、毛重、皮重、净重、时间），毛重−皮重＝净重校验。
// 纯函数用合成数据直接测；接线用源码静态断言；每条各有撤修反证（改回没修的样子后必须变红）。本文件只写不跑。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./lib_d313x');
L.mutate({
  loose: ['cloudfunctions/ai/weighbill.js', 'kg(out.gross) - kg(out.tare) === kg(out.netWt)', 'Math.abs(kg(out.gross) - kg(out.tare) - kg(out.netWt)) <= 50'],
  nolow: ['cloudfunctions/ai/weighbill.js', "low.push('gross', 'tare', 'netWt');", ''],
  range: ['cloudfunctions/ai/weighbill.js', 'x > 0 && x < 100', 'true'],
  nohook: ['cloudfunctions/ai/doc.js', "WB.check(out).forEach(p => low.add(p));", ''],
  noreg: ['cloudfunctions/ai/doc.js', '  weighBill: WB.KIND', '  weighBill_off: WB.KIND'],
  nodir: ['cloudfunctions/ai/index.js', "weighBill: ['weighbill/']", ''],
  noflat: ['cloudfunctions/ai/doc.js', "'noCheck', 'netOk', 'diffKg', 'timeNoClock'", "'timeNoClock'"],
  noqty: ['cloudfunctions/ai/doc.js', 'price|gross|tare|netWt)$', 'price)$']
});
const doc = require('../cloudfunctions/ai/doc.js');
const WB = require('../cloudfunctions/ai/weighbill.js');
const good = { truck: '晋a 12345', gross: 38.46, tare: 14.2, netWt: 24.26, time: '2026-10-12 08:35' };

// ---------- 注册与提示 ----------
L.ok(doc.KINDS.weighBill && doc.KINDS.weighBill.roles.indexOf('keeper') >= 0 && doc.KINDS.weighBill.roles.indexOf('purchase') >= 0 && doc.KINDS.weighBill.roles.indexOf('sales') < 0, '1 磅单类已登记，库管、物采、管理员可识别，业务岗不可');
L.ok(/车牌|truck/.test(doc.KINDS.weighBill.schema) && /gross/.test(doc.KINDS.weighBill.schema) && /tare/.test(doc.KINDS.weighBill.schema) && /netWt/.test(doc.KINDS.weighBill.schema) && /time/.test(doc.KINDS.weighBill.schema), '2 结构含车牌、毛重、皮重、净重、时间');
L.ok(/公斤/.test(doc.sysPrompt('weighBill')) && !/公斤/.test(doc.sysPrompt('inBill')), '3 磅单提示追加单位换算和「净重不许自己算」，别的单据提示不变');

// ---------- 校验 ----------
const r1 = doc.normalize('weighBill', good);
L.ok(r1.truck === '晋A12345' && r1.gross === 38.46 && r1.tare === 14.2 && r1.netWt === 24.26 && r1.time === '2026-10-12 08:35' && r1.netOk === true && r1.noCheck === false && r1.low.length === 0, '4 毛重−皮重＝净重：车牌去空格转大写，全字段通过，无低置信');
const r2 = doc.normalize('weighBill', Object.assign({}, good, { netWt: 24.3 }));
L.ok(r2.netOk === false && r2.diffKg === -40 && r2.low.indexOf('gross') >= 0 && r2.low.indexOf('tare') >= 0 && r2.low.indexOf('netWt') >= 0 && r2.netWt === 24.3, '5 差 40 公斤：三格都标低置信、值不改、报差额公斤数');
const r2b = doc.normalize('weighBill', Object.assign({}, good, { netWt: 24.261 }));
L.ok(r2b.netOk === false && r2b.diffKg === -1, '6 差 1 公斤也不放行（逐位相等，不留容差）');
const r3 = doc.normalize('weighBill', Object.assign({}, good, { gross: 14.2, tare: 38.46, netWt: -24.26 }));
L.ok(r3.netWt === null && r3.noCheck === true && r3.low.indexOf('netWt') >= 0, '7 净重为负读不出：置空标低置信，不算通过');
const r3b = doc.normalize('weighBill', Object.assign({}, good, { gross: 14.2, tare: 14.2, netWt: 0 }));
L.ok(r3b.netWt === null && r3b.noCheck === true && r3b.netOk === null, '8 净重为 0（毛重＝皮重）读不出来，同样不算通过');
const r4 = doc.normalize('weighBill', Object.assign({}, good, { netWt: null }));
L.ok(r4.noCheck === true && r4.netOk === null && r4.netWt === null && r4.low.indexOf('netWt') >= 0, '9 缺一个数：没法核，标 noCheck，不自动补净重');
const r5 = doc.normalize('weighBill', Object.assign({}, good, { gross: 38460, tare: 14200, netWt: 24260 }));
L.ok(r5.gross === null && r5.tare === null && r5.netWt === null && r5.low.length >= 3, '10 公斤数当吨填（超 100）：全部置空进没把握，不猜单位');
const r6 = doc.normalize('weighBill', Object.assign({}, good, { time: '2026-02-30 08:35' }));
L.ok(r6.time === null && r6.low.indexOf('time') >= 0, '11 不存在的日期置空标低置信');
const r7 = doc.normalize('weighBill', Object.assign({}, good, { time: '2026-10-12' }));
L.ok(r7.time === '2026-10-12' && r7.low.indexOf('time') >= 0, '12 只读到日期没读到时分：保留日期并标低置信');
const r8 = doc.normalize('weighBill', Object.assign({}, good, { gross: '38.460', tare: '14.200', netWt: '24.260' }));
L.ok(r8.netOk === true, '13 字符串小数按数值比');
const r9 = doc.normalize('weighBill', Object.assign({}, good, { _est: ['netWt'] }));
L.ok(r9.netWt === null && r9.noCheck === true && r9.low.indexOf('netWt') >= 0, '14 模型说净重是目测估的：置空，不进数量字段');

// ---------- 摊平、识别提示、接线 ----------
const fl = doc.flatten(r2);
L.ok(fl.netOk === undefined && fl.diffKg === undefined && fl.noCheck === undefined && fl.gross === 38.46, '15 校验标记不进字段比对（flatten 跳过），重量字段照比');
const gk = doc.guessKind(['过磅单', '车牌 晋A12345', '毛重 38.46', '皮重 14.2', '净重 24.26'], ['weighBill', 'outBill', 'inBill']);
L.ok(gk.kind === 'weighBill', '16 自动判类型：有磅单、毛重、皮重、净重字样判为磅单（压过出库单的车牌字样）');
const ai = L.src('cloudfunctions/ai/index.js');
L.ok(/weighBill: \['weighbill\/'\]/.test(ai), '17 上传目录白名单有 weighbill/');
L.done(__filename, { loose: 1, nolow: 1, range: 1, nohook: 1, noreg: 1, nodir: 1, noflat: 1, noqty: 1 });
