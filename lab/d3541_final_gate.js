// -*- coding: utf-8 -*-
// d3541 · 问089-5-06 核数闸两条断言（纯函数 + 源码锚点，不调模型）
//  ① 成品工具轮 noArith 启用，模型自己乘除的派生数判不过；② 两次核数都不过改用骨架答，不再写第三次
// 反证：D3541_MUT=active（active 恒 false）、skel（骨架答带回带数残句）重跑必须变红
// 2026-10-26 全量回红修复：cloudfunctions/ai 下没有 node_modules，wx-server-sdk 走 lab/node_modules（照 d100 先例设 NODE_PATH）；判据一字未改
process.env.NODE_PATH = [require('path').join(__dirname, 'node_modules'), require('path').join(__dirname, 'vendor/node_modules')].join(require('path').delimiter);
require('module').Module._initPaths();
const C = require('./d3540_common');
const MUT = process.env.D3541_MUT || '';
const MUTS = { active: ['return (outs || []).some(', 'return false && (outs || []).some('], skel: ["!/\\d/.test(s) && ", ""] };
const FG = C.load('cloudfunctions/ai/finalgate.js', MUT && MUTS[MUT]);
const asst = require('../cloudfunctions/ai/assistant.js');
const ok = C.ok;
const outs = [{ tool: 'getInventoryValue', result: { text: '在库货值 29.400 万元，合计 98 吨。', data: {} } }];
ok(FG.active(outs, { role: 'boss' }) === true, '有成品句的工具轮启用派生数闸');
ok(FG.active([], { role: 'boss' }) === false, '没有成品句不启用（自由问答口径不变）');
ok(FG.active(outs, { role: 'guest' }) === false, '客户岗本来整体 noArith，这里不重复启用');
ok(FG.active([{ tool: 'x', denied: true, result: { text: '拒' } }], { role: 'boss' }) === false, '被拒的工具结果不算成品句');
// 派生数：29.400/98 = 0.300 吨均价这类模型自己除出来的数，noArith 口径下必须判不过
const src = ['在库货值 29.400 万元，合计 98 吨。'];
const own = '货值 29.400 万元，合计 98 吨，平均每吨 0.300 万元。';
const bad1 = asst.unverifiedNumbers(own, src, [], { noArith: true });
ok(bad1 && bad1.length > 0, '模型自己除出来的 0.300 在 noArith 下判不过');
const good = asst.unverifiedNumbers('货值 29.400 万元，合计 98 吨。', src, [], { noArith: true });
ok(!good || good.length === 0, '原样复述成品数照常通过');
ok(FG.derived(asst.unverifiedNumbers, own, src, {}).length > 0, 'derived 口径同样挑出派生数');
// 骨架答
const sk = FG.skeleton('在库货值 29.400 万元。', '总体平稳。货值约 30 万元。请留意库龄。');
ok(sk.indexOf('在库货值 29.400 万元。') === 0, '骨架答以程序成品句开头');
ok(sk.indexOf('30') < 0, '带数的残句整句丢掉');
ok(/总体平稳/.test(sk) && /请留意库龄/.test(sk), '不带数的残句保留');
ok(FG.skeleton('成品句', '').trim() === '成品句', '没有残句时只剩成品句');
// 源码锚点：index.js 里两次核数都失败走骨架，且没有第三次模型调用
const idx = C.read('cloudfunctions/ai/index.js');
ok(/noArith:\s*guest\s*\|\|\s*FG\.active\(outs,\s*me\)/.test(idx), 'check 里 noArith 并入 FG.active');
ok(/FG\.skeleton\(lastT\.result\.text,\s*kept(?:,\s*viewTable\(lastT\))?\)/.test(idx) && /FG\.skeletonAll\(sameT,\s*kept/.test(idx), '两次不过用 FG.skeleton 成品句骨架（后加第三参 viewTable、多条同类先走 skeletonAll）');
const seg = idx.slice(idx.indexOf('FG.skeleton(lastT'), idx.indexOf('FG.skeleton(lastT') + 300);
ok(!/callModel|llm\.call|chatOnce/.test(seg), '骨架答分支不再调模型');
C.done('d3541');
