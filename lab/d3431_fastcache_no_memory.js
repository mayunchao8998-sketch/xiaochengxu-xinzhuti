// -*- coding: utf-8 -*-
// d3431 · C035 遗留 1c（u1023-misc）：api 删记忆后清不到 ai 快路径缓存——结论是缓存里本来就没有记忆内容，不需要跨云函数清。
// 依据（本演练钉住，将来有人把记忆塞进缓存工具就红）：
//  ① 快路径缓存只缓存 getStock／getPrices／getArrivals／getMyPlans 四个纯查询工具的结果（route.js 的 fast 规则），
//  ② 实现这四个查询的 assistant.js、fastpath.js 不读 ai_memory，记忆只经 memory.js／memx.js 的 blockFor 进模型上下文（走模型的问法，不缓存）；
//  ③ 问614 起跨问缓存整体退役：index.js 不再有 FAST.keyOf／get／put／clearFor／FAST_WRITE_ACTIONS／fastCache，fastpath.js 不再导出缓存接口、不再有缓存表。
// 反证：D3431_MUT=recache 把 FAST.put 写回 askOnce 必红；D3431_MUT=tool 把 route.js 里多加一个缓存工具必红；D3431_MUT=leak 给 assistant.js 塞一句读 ai_memory 必红。
// 末行「共 N 项，通过 M，失败 K」。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const MUT = process.env.D3431_MUT || '';
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const rd = f => fs.readFileSync(path.join(AI, f), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
let route = rd('route.js'), asst = rd('assistant.js');
if (MUT === 'tool') route = route.rg("tool: 'getMyPlans'", "tool: 'getMyPlans' }, { kind: 'fast', id: 'f-x', tool: 'getMemory'");
if (MUT === 'leak') asst += "\nawait coll('ai_memory').get();";
const tools = Array.from(new Set((route.match(/kind: 'fast'[^}]*?tool: '(\w+)'/g) || []).map(x => /tool: '(\w+)'/.exec(x)[1]))).sort();
ok(JSON.stringify(tools) === JSON.stringify(['getArrivals', 'getMyPlans', 'getPrices', 'getStock']), '1 快路径缓存的工具只有四个纯查询：' + tools.join('、'));
ok(!/ai_memory|memx|memory\.js/.test(strip(asst)), '2 assistant.js（四个查询的实现）不碰 ai_memory／memx／memory.js');
ok(!/ai_memory|memx|memory\.js/.test(strip(rd('fastpath.js'))), '2 fastpath.js 不碰 ai_memory');
let idx = strip(rd('index.js'));
if (MUT === 'recache') idx = idx.rg('const askOnce = () => asst.answer(', 'const askOnce = () => FAST.put(1) || asst.answer(');
const aoS = idx.indexOf('const askOnce = '), aoE = idx.indexOf('r = memo[mk] ||');   // 锚点跟新写法：index.js 已把 const r 拆成 let r; try { r = memo[mk]……；两端都必须找到，找不到不许退化成切到文件尾
const askOnce = aoS >= 0 && aoE > aoS ? idx.slice(aoS, aoE) : '';
ok(askOnce.length > 20 && /asst\.answer\(/.test(askOnce) && !/FAST\.|memBlock|MEM\.|ai_memory/.test(askOnce), '2 askOnce 直接走 asst.answer，里面没有 FAST／memBlock／MEM／ai_memory');
const fps = strip(rd('fastpath.js'));
ok(!/new Map\(|cache\.(get|set)|TTL_MS/.test(fps), '3 fastpath.js 没有缓存表、没有 TTL');
ok(!/FAST\.(keyOf|get|put|clearFor)|clearFor\(|FAST_WRITE_ACTIONS|ctx\.fastCache|ctx\.cacheHit/.test(idx), '3 index.js 没有缓存读写、清缓存、FAST_WRITE_ACTIONS、fastCache 残留');
const FP = require(path.join(AI, 'fastpath.js'));
ok(['keyOf', 'get', 'put', 'clearFor', 'size', 'TTL_MS'].every(k => FP[k] === undefined), '3 fastpath 不导出缓存接口');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
