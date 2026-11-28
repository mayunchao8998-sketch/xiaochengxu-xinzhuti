// -*- coding: utf-8 -*-
// d4928 · 问372 线上最常问的「入库情况／入库多少车」补进到货的固定路由词表；不能抢走进货价、入库单操作类问句。
// 反证：D4928_MUT=revert 撤回词表，必须有断言变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { load } = require('./load');
const rep = process.env.D4928_MUT === 'revert' ? [{ from: ', /入库(情况|了?几车|了?多少车)/', to: '' }] : [];
const A = load('cloudfunctions/ai/assistant.js', rep.length ? { replace: rep } : undefined), AX = A.exports || A;
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const rt = q => AX.routeFor(q, Object.keys(AX.TOOLS), [], { today: '2026-10-31' });
['10.27 入库情况', '闻喜库入库多少车？', '昨天入库了几车', '今天入库情况'].forEach(q => ok(rt(q) && rt(q).tool === 'getArrivals', '走到货固定路由：' + q));
['20×12 的进货价多少，多会儿进的', '入库单怎么填', '怎么给这批货做入库'].forEach(q => ok(!rt(q) || rt(q).tool !== 'getArrivals', '不抢别的问法：' + q));
process.exit(K ? 1 : 0, console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K));
