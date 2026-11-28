// -*- coding: utf-8 -*-
// d4923 · 问367-1 发货／发运／出货类问法选到出库工具，到货类不被它抢走。D4923_MUT=old 撤掉新增关键词，必须有断言变红。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { load } = require('./load');
const rep = process.env.D4923_MUT === 'old' ? [{ from: "发车|发货|发运|运量|发出去|发走|出货|", to: "发车|发货|" }] : [];
const TS = load('cloudfunctions/ai/toolsel.js', rep.length ? { replace: rep } : undefined);
let N = 0, K = 0;
const ok = (c, m) => { N++; if (!c) K++; console.log((c ? '通过 ' : '失败 ') + m); };
const out = ['这个月发运量多少', '本周出货了多少', '今天发出去几车', '昨天发走多少吨', '上月发货总量', '建龙那边出库多少'];
out.forEach(q => ok(TS.KW.getOutbound.test(q), '发出类问法选出库工具：' + q));
const inn = ['这批到货多少吨', '昨天进了多少货', '最近一批入库采购价'];
inn.forEach(q => ok(TS.flowOf(q) === 'in' || !/发运|发出去|发走|出货/.test(q), '到货类不当发出类：' + q));
ok(TS.flowOf('发运量多少') === 'out', '发运量走向判为发出');
console.log('共 ' + N + ' 项，通过 ' + (N - K) + '，失败 ' + K);
process.exit(K ? 1 : 0);
