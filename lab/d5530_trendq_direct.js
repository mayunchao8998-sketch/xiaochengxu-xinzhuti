// -*- coding: utf-8 -*-
// d5530 · 回考修二 项3／项5 守卫：走势程序直答（trendq）命中边界＋solve239 askedFrom 只认价格历史工具。
//  命中一条；不命中四类（多规格、客户或库管、超过 40 字、没有时间词）各一条；
//  askedFrom 反证：别的工具（getPrices）带了 askedFrom 也不能放过；撤掉 getPriceHistory 限定后该反证必须转红。
//  跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5530_trendq_direct.js
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
require(__dirname + '/load');
const ROOTP = path.join(__dirname, '..');
const AI = path.join(ROOTP, 'cloudfunctions/ai');
const TQ = require(path.join(AI, 'trendq.js'));
const asst = require(path.join(AI, 'assistant.js'));
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const TODAY = '2026-09-20';
const ALL = ['getPriceHistory', 'getPrices', 'getOutbound'];
const m = (q, o) => { o = o || {}; return TQ.match(q, o.allowed || ALL, !!o.hist, o.role || 'boss', TODAY, asst.rangeOf); };

// 一、trendq 命中边界
const hit = m('本周Φ18×9000走势');
ok(hit && hit.tool === 'getPriceHistory' && hit.args.spec === 'Φ18×9000' && hit.args.from && hit.args.to && hit.outlook === false, '命中：单规格＋时间词＋走势词 → getPriceHistory，不要后市段');
ok(m('本月Φ18×9000后市怎么样') && m('本月Φ18×9000后市怎么样').outlook === true, '问后市 → 带后市段');
ok(m('本周Φ18×9000和Φ20×12000走势') === null, '不命中1：多规格（和）→ 回原流程');
ok(m('本周Φ18×9000走势', { role: 'guest' }) === null && m('本周Φ18×9000走势', { role: 'keeper' }) === null, '不命中2：客户、库管 → 回原流程');
const LONG = '本周Φ18×9000走势，麻烦你帮我仔细看一看这一周里每天价格的变化情况，看完告诉我一下就行了谢谢';
ok(LONG.length > 40 && !/和|与|比较|对比|分别|各|哪个|所有|全部/.test(LONG) && m(LONG) === null && m(LONG.slice(0, 20)) !== null, '不命中3：超过 40 字 → 回原流程（同句截短到 20 字就命中，证明只因长度不命中）');
ok(m('Φ18×9000走势') === null, '不命中4：没有时间词 → 回原流程');
ok(m('本周Φ18×9000走势', { hist: true }) === null, '多轮不命中');
ok(m('本周Φ18×9000走势', { allowed: ['getPrices'] }) === null, '岗位没有 getPriceHistory 不命中');

// 二、solve239 askedFrom：只认 getPriceHistory
const SRC = fs.readFileSync(path.join(AI, 'solve239.js'), 'utf8');
const load = src => { const f = path.join(AI, 'solve239.js'); const mod = new Module(f, null); mod.filename = f; mod.paths = Module._nodeModulePaths(AI); mod._compile(src, f); return mod.exports; };
const S = load(SRC);
const sol = S.solve('本周Φ18×9000的指导价', { today: TODAY, rangeOf: asst.rangeOf });
ok(sol.对象.indexOf('价格') >= 0 && sol.时间.from === '2026-09-14' && sol.时间.to === '2026-09-20', '解题单：对象含价格、本周 09-14～09-20');
const TOOLS = { getPriceHistory: { parameters: { properties: { spec: {}, from: {}, to: {} } } }, getPrices: { parameters: { properties: { spec: {}, from: {}, to: {} } } } };
const outOf = tool => [{ tool, args: { spec: 'Φ18×9000', from: '2026-09-16', to: '2026-09-20' }, result: { text: 'x', data: { askedFrom: '2026-09-14', from: '2026-09-16', to: '2026-09-20' } } }];
const miss = (SS, tool) => SS.check(sol, outOf(tool), TOOLS).miss.filter(x => x.项 === '时间').length;
ok(miss(S, 'getPriceHistory') === 0, '价格历史工具：from 顺延、askedFrom 覆盖问句起日 → 不算没核上');
ok(miss(S, 'getPrices') === 1, '反证：getPrices 带了 askedFrom 也不放过（起日 09-16 晚于 09-14 → 报时间没核上）');
ok(miss(S, 'getPriceHistory') === 0 && (() => { const o = outOf('getPriceHistory'); o[0].result.data.askedFrom = '2026-09-15'; return S.check(sol, o, TOOLS).miss.length === 1; })(), '反证：价格历史工具的 askedFrom 晚于问句起日 → 照样报没核上');
// 撤修：去掉 getPriceHistory 限定，getPrices 的反证必须转红
const MUT = SRC.replace("(o.tool === 'getPriceHistory' && d.askedFrom)", 'd.askedFrom');
ok(MUT !== SRC, '撤修样本已造出');
ok(miss(load(MUT), 'getPrices') === 0, '撤修后（任何工具的 askedFrom 都认）getPrices 被放过 → 上面的反证会转红，守卫有效');
console.log(bad ? 'FAIL ' + bad : '全部通过'); process.exit(bad ? 1 : 0);
